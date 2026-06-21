/**
 * Rule Engine — 规则执行引擎
 *
 * 接收标准化的 Project Model，加载规则定义，执行检查并返回结构化违规报告。
 * 引擎只依赖 Project Model，不直接依赖 EDA API，保证可测试性。
 */

import type {
  ProjectModel,
  RuleDefinition,
  RuleReport,
  RuleViolation,
  Severity,
  SchematicComponent,
} from '@jlceda-mcp/shared';
import { Severity as Sev, SpecialCheckId } from '@jlceda-mcp/shared';
import { RuleLoader } from './ruleLoader.js';

export class RuleEngine {
  private rules: RuleDefinition[];

  constructor(rules?: RuleDefinition[]) {
    this.rules = rules ?? RuleLoader.loadAll();
  }

  /** 获取已加载的规则 */
  getRules(): RuleDefinition[] {
    return [...this.rules];
  }

  /** 运行所有规则 */
  async runAll(model: ProjectModel): Promise<RuleReport> {
    return this.runRules(this.rules, model);
  }

  /** 按类别运行规则 */
  async runByCategory(model: ProjectModel, category: string): Promise<RuleReport> {
    const filtered = this.rules.filter(r => r.category === category);
    return this.runRules(filtered, model);
  }

  /** 运行单个专项检查 */
  async runSpecialCheck(model: ProjectModel, checkId: string): Promise<RuleReport> {
    // 专项检查映射到对应规则类别
    const categoryMap: Record<string, string> = {
      [SpecialCheckId.DECOUPLING_CAPS]: 'power_integrity',
      [SpecialCheckId.POWER_TRACE_WIDTH]: 'power_integrity',
      [SpecialCheckId.CRYSTAL_LAYOUT]: 'layout',
      [SpecialCheckId.USB_DIFF_PAIR]: 'signal_integrity',
      [SpecialCheckId.DIFF_PAIR_LENGTH_MATCH]: 'signal_integrity',
      [SpecialCheckId.I2C_PULLUPS]: 'schematic',
      [SpecialCheckId.SPI_ROUTING]: 'routing',
      [SpecialCheckId.DCDC_HOT_LOOP]: 'power_integrity',
      [SpecialCheckId.SILKSCREEN_OVER_PAD]: 'silkscreen',
      [SpecialCheckId.COMPONENT_TO_BOARD_EDGE]: 'manufacturing',
      [SpecialCheckId.BOM_AVAILABILITY]: 'bom',
      [SpecialCheckId.TEST_POINTS]: 'manufacturing',
      [SpecialCheckId.CONNECTOR_ORIENTATION]: 'layout',
    };
    const category = categoryMap[checkId];
    if (!category) {
      return this.emptyReport();
    }
    const filtered = this.rules.filter(r => r.category === category);
    return this.runRules(filtered, model);
  }

  // ── 内部执行 ──

  private async runRules(rules: RuleDefinition[], model: ProjectModel): Promise<RuleReport> {
    const violations: RuleViolation[] = [];

    for (const rule of rules) {
      const ruleViolations = this.executeRule(rule, model);
      violations.push(...ruleViolations);
    }

    const summary = this.summarize(violations);
    return {
      timestamp: new Date().toISOString(),
      totalRules: rules.length,
      executedRules: rules.length,
      violations,
      summary,
      passed: summary[Sev.P0] === 0,
    };
  }

  /** 执行单条规则（骨架，按规则 target 分发） */
  private executeRule(rule: RuleDefinition, model: ProjectModel): RuleViolation[] {
    switch (rule.target) {
      case 'ic_power_pin':
        return this.checkIcPowerPins(rule, model);
      case 'track':
        return this.checkTracks(rule, model);
      case 'pcb_component':
        return this.checkPcbComponents(rule, model);
      case 'schematic_component':
        return this.checkSchematicComponents(rule, model);
      default:
        // 其他 target 类型后续增量实现
        return [];
    }
  }

  /** 检查 IC 电源引脚（去耦电容规则） */
  private checkIcPowerPins(rule: RuleDefinition, model: ProjectModel): RuleViolation[] {
    const violations: RuleViolation[] = [];
    const icComponents = this.getIcComponents(model);

    for (const ic of icComponents) {
      const powerPins = ic.pins.filter(p => p.type === 'power');
      for (const pin of powerPins) {
        // 阶段一骨架: 检查是否有去耦电容（简化逻辑）
        // 完整实现需结合 PCB 几何位置判断距离
        const hasDecoupling = this.hasNearbyDecouplingCap(ic, model, rule.constraint.maxDistanceMm);
        if (!hasDecoupling && rule.constraint.required) {
          violations.push({
            ruleId: rule.ruleId,
            ruleName: rule.name,
            severity: rule.severity,
            category: rule.category,
            message: rule.message
              .replace('{ref}', ic.ref)
              .replace('{pin}', pin.number)
              .replace('{maxDistanceMm}', String(rule.constraint.maxDistanceMm ?? '')),
            fixHint: rule.fixHint,
            targets: [ic.ref, pin.number],
          });
        }
      }
    }
    return violations;
  }

  /** 检查走线（电源线宽规则） */
  private checkTracks(rule: RuleDefinition, model: ProjectModel): RuleViolation[] {
    const violations: RuleViolation[] = [];
    if (!model.pcb?.tracks) return violations;

    const minWidth = rule.constraint.minTraceWidthMm;
    if (minWidth == null) return violations;

    for (const track of model.pcb.tracks) {
      if (!track.net) continue;
      const isPowerNet = /^(VCC|VDD|3V3|5V|12V|VBUS|VIN|POWER)/i.test(track.net);
      if (isPowerNet && track.width < minWidth) {
        violations.push({
          ruleId: rule.ruleId,
          ruleName: rule.name,
          severity: rule.severity,
          category: rule.category,
          message: rule.message
            .replace('{net}', track.net)
            .replace('{measuredValue}', String(track.width))
            .replace('{minTraceWidthMm}', String(minWidth)),
          fixHint: rule.fixHint,
          location: { x: (track.start.x + track.end.x) / 2, y: (track.start.y + track.end.y) / 2, layer: track.layer },
          targets: [track.net],
          measuredValue: track.width,
          expectedValue: minWidth,
          unit: 'mm',
        });
      }
    }
    return violations;
  }

  private checkPcbComponents(rule: RuleDefinition, model: ProjectModel): RuleViolation[] {
    const violations: RuleViolation[] = [];
    if (!model.pcb?.components) return violations;

    for (const comp of model.pcb.components) {
      // 晶振距离 MCU 检查
      if (rule.target === 'pcb_component' && rule.condition.componentType === 'crystal' && comp.category === 'crystal') {
        const mcu = model.pcb.components.find(c => c.category === 'ic');
        if (mcu) {
          const dist = Math.sqrt((comp.x - mcu.x) ** 2 + (comp.y - mcu.y) ** 2);
          const maxDist = rule.constraint.maxDistanceMm;
          if (maxDist != null && dist > maxDist) {
            violations.push({
              ruleId: rule.ruleId,
              ruleName: rule.name,
              severity: rule.severity,
              category: rule.category,
              message: rule.message
                .replace('{ref}', comp.ref)
                .replace('{measuredValue}', dist.toFixed(2))
                .replace('{maxDistanceMm}', String(maxDist)),
              fixHint: rule.fixHint,
              location: { x: comp.x, y: comp.y, layer: comp.layer },
              targets: [comp.ref, mcu.ref],
              measuredValue: dist,
              expectedValue: maxDist,
              unit: 'mm',
            });
          }
        }
      }

      // 丝印检查（骨架: 检查器件是否有封装名，无封装可能丝印异常）
      if (rule.category === 'silkscreen' && rule.target === 'pcb_component') {
        if (!comp.footprintName) {
          violations.push({
            ruleId: rule.ruleId,
            ruleName: rule.name,
            severity: rule.severity,
            category: rule.category,
            message: rule.message.replace('{ref}', comp.ref),
            fixHint: rule.fixHint,
            location: { x: comp.x, y: comp.y, layer: comp.layer },
            targets: [comp.ref],
          });
        }
      }

      // 器件到板边距离检查
      if (rule.constraint.minDistanceMm != null && model.pcb.boardOutline?.vertices?.length > 0) {
        const distToEdge = this.distanceToBoardEdge(comp.x, comp.y, model.pcb.boardOutline.vertices);
        const minDist = rule.constraint.minDistanceMm;
        if (distToEdge < minDist) {
          violations.push({
            ruleId: rule.ruleId,
            ruleName: rule.name,
            severity: rule.severity,
            category: rule.category,
            message: `器件 ${comp.ref} 距离板边过近（${distToEdge.toFixed(2)}mm < ${minDist}mm）`,
            fixHint: rule.fixHint ?? '将器件移至距板边至少 5mm 处',
            location: { x: comp.x, y: comp.y, layer: comp.layer },
            targets: [comp.ref],
            measuredValue: distToEdge,
            expectedValue: minDist,
            unit: 'mm',
          });
        }
      }
    }
    return violations;
  }

  private checkSchematicComponents(rule: RuleDefinition, model: ProjectModel): RuleViolation[] {
    const violations: RuleViolation[] = [];
    for (const page of model.schematics) {
      for (const comp of page.components) {
        // 检查无值器件
        if (rule.condition.componentType === 'IC' && comp.category === 'ic' && !comp.value) {
          violations.push({
            ruleId: rule.ruleId,
            ruleName: rule.name,
            severity: rule.severity,
            category: rule.category,
            message: `IC ${comp.ref} 缺少值（value）`,
            fixHint: rule.fixHint,
            targets: [comp.ref],
          });
        }
      }
    }
    return violations;
  }

  // ── 辅助 ──

  private getIcComponents(model: ProjectModel): SchematicComponent[] {
    return model.schematics.flatMap(page => page.components.filter(c => c.category === 'ic'));
  }

  /** 判断 IC 是否有附近的去耦电容 */
  private hasNearbyDecouplingCap(ic: SchematicComponent, model: ProjectModel, maxDistance?: number): boolean {
    // 优先用 PCB 几何坐标判断距离（更精确）
    if (model.pcb?.components && maxDistance != null) {
      const pcbIc = model.pcb.components.find(c => c.ref === ic.ref);
      if (pcbIc) {
        return model.pcb.components.some(c =>
          c.category === 'capacitor' &&
          c.ref !== ic.ref &&
          Math.sqrt((c.x - pcbIc.x) ** 2 + (c.y - pcbIc.y) ** 2) <= maxDistance,
        );
      }
    }

    // 回退: 原理图层面判断（同页面是否有电容）
    const page = model.schematics.find(p => p.pageId === ic.pageId);
    if (!page) return false;
    return page.components.some(c => c.category === 'capacitor' && c.ref !== ic.ref);
  }

  /** 计算点到板边的最短距离（mm） */
  private distanceToBoardEdge(x: number, y: number, vertices: Array<{ x: number; y: number }>): number {
    if (vertices.length < 2) return Infinity;
    let minDist = Infinity;
    for (let i = 0; i < vertices.length; i++) {
      const v1 = vertices[i];
      const v2 = vertices[(i + 1) % vertices.length];
      const dist = this.pointToSegmentDistance(x, y, v1.x, v1.y, v2.x, v2.y);
      if (dist < minDist) minDist = dist;
    }
    return minDist;
  }

  /** 点到线段的距离 */
  private pointToSegmentDistance(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.sqrt((px - x1) ** 2 + (py - y1) ** 2);
    let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const cx = x1 + t * dx;
    const cy = y1 + t * dy;
    return Math.sqrt((px - cx) ** 2 + (py - cy) ** 2);
  }

  private summarize(violations: RuleViolation[]): Record<Severity, number> {
    const summary: Record<Severity, number> = {
      [Sev.P0]: 0, [Sev.P1]: 0, [Sev.P2]: 0, [Sev.P3]: 0,
    };
    for (const v of violations) {
      summary[v.severity]++;
    }
    return summary;
  }

  private emptyReport(): RuleReport {
    return {
      timestamp: new Date().toISOString(),
      totalRules: 0,
      executedRules: 0,
      violations: [],
      summary: { [Sev.P0]: 0, [Sev.P1]: 0, [Sev.P2]: 0, [Sev.P3]: 0 },
      passed: true,
    };
  }
}
