/**
 * Scoring Service — 设计评分系统
 *
 * 基于 RuleReport 和 ProjectModel 计算各维度分数（0-100）。
 * 评分维度: 原理图质量 / 布局质量 / 布线质量 / 电源完整性 / 可制造性 / BOM 风险 / 综合
 */

import type {
  ProjectModel,
  RuleReport,
  ScoreResult,
  ScoreDimension,
  Severity,
} from '@jlceda-mcp/shared';
import { Severity as Sev, type RuleViolation } from '@jlceda-mcp/shared';

export class ScoringService {
  /** 计算综合评分 */
  scoreOverall(model: ProjectModel, report: RuleReport): ScoreResult {
    const dimensions: ScoreResult[] = [
      this.scoreSchematic(model, report),
      this.scoreLayout(model, report),
      this.scoreRouting(model, report),
      this.scorePowerIntegrity(model, report),
      this.scoreManufacturability(model, report),
      this.scoreBomRisk(model, report),
    ];

    // 综合分 = 各维度加权平均
    const weights: Record<string, number> = {
      schematic_quality: 0.15,
      layout_quality: 0.20,
      routing_quality: 0.20,
      power_integrity: 0.20,
      manufacturability: 0.15,
      bom_risk: 0.10,
    };

    let totalScore = 0;
    const deductions: ScoreResult['deductions'] = [];
    for (const dim of dimensions) {
      const weight = weights[dim.dimension] ?? 0;
      totalScore += dim.score * weight;
      if (dim.deductions) deductions.push(...dim.deductions);
    }

    return {
      dimension: 'overall',
      score: Math.round(totalScore),
      summary: this.overallSummary(totalScore, report),
      deductions,
    };
  }

  /** 原理图质量 */
  scoreSchematic(model: ProjectModel, report: RuleReport): ScoreResult {
    let score = 100;
    const deductions: ScoreResult['deductions'] = [];
    const schViolations = report.violations.filter(v => v.category === 'schematic');

    for (const v of this.bySeverity(schViolations)) {
      const pts = this.deductionPoints(v.severity);
      score -= pts;
      deductions.push({ reason: v.message, points: pts, relatedViolations: [v.ruleId] });
    }

    // 检查无值器件
    const noValue = model.schematics.flatMap(p => p.components).filter(c => !c.value).length;
    if (noValue > 0) {
      score -= Math.min(noValue * 2, 10);
      deductions.push({ reason: `${noValue} 个器件缺少值`, points: Math.min(noValue * 2, 10) });
    }

    return {
      dimension: 'schematic_quality',
      score: Math.max(0, score),
      summary: `原理图质量: ${Math.max(0, score)}/100`,
      deductions,
    };
  }

  /** 布局质量 */
  scoreLayout(_model: ProjectModel, report: RuleReport): ScoreResult {
    let score = 100;
    const deductions: ScoreResult['deductions'] = [];
    const layoutViolations = report.violations.filter(v => v.category === 'layout');

    for (const v of this.bySeverity(layoutViolations)) {
      const pts = this.deductionPoints(v.severity);
      score -= pts;
      deductions.push({ reason: v.message, points: pts, relatedViolations: [v.ruleId] });
    }

    return {
      dimension: 'layout_quality',
      score: Math.max(0, score),
      summary: `布局质量: ${Math.max(0, score)}/100`,
      deductions,
    };
  }

  /** 布线质量 */
  scoreRouting(_model: ProjectModel, report: RuleReport): ScoreResult {
    let score = 100;
    const deductions: ScoreResult['deductions'] = [];
    const routingViolations = report.violations.filter(v => v.category === 'routing' || v.category === 'signal_integrity');

    for (const v of this.bySeverity(routingViolations)) {
      const pts = this.deductionPoints(v.severity);
      score -= pts;
      deductions.push({ reason: v.message, points: pts, relatedViolations: [v.ruleId] });
    }

    return {
      dimension: 'routing_quality',
      score: Math.max(0, score),
      summary: `布线质量: ${Math.max(0, score)}/100`,
      deductions,
    };
  }

  /** 电源完整性 */
  scorePowerIntegrity(_model: ProjectModel, report: RuleReport): ScoreResult {
    let score = 100;
    const deductions: ScoreResult['deductions'] = [];
    const powerViolations = report.violations.filter(v => v.category === 'power_integrity');

    for (const v of this.bySeverity(powerViolations)) {
      const pts = this.deductionPoints(v.severity) * 1.5; // 电源问题扣分加重
      score -= pts;
      deductions.push({ reason: v.message, points: pts, relatedViolations: [v.ruleId] });
    }

    return {
      dimension: 'power_integrity',
      score: Math.max(0, score),
      summary: `电源完整性: ${Math.max(0, score)}/100`,
      deductions,
    };
  }

  /** 可制造性 */
  scoreManufacturability(_model: ProjectModel, report: RuleReport): ScoreResult {
    let score = 100;
    const deductions: ScoreResult['deductions'] = [];
    const mfgViolations = report.violations.filter(v => v.category === 'manufacturing' || v.category === 'silkscreen');

    for (const v of this.bySeverity(mfgViolations)) {
      const pts = this.deductionPoints(v.severity);
      score -= pts;
      deductions.push({ reason: v.message, points: pts, relatedViolations: [v.ruleId] });
    }

    return {
      dimension: 'manufacturability',
      score: Math.max(0, score),
      summary: `可制造性: ${Math.max(0, score)}/100`,
      deductions,
    };
  }

  /** BOM 风险 */
  scoreBomRisk(model: ProjectModel, _report: RuleReport): ScoreResult {
    let score = 100;
    const deductions: ScoreResult['deductions'] = [];

    if (model.bom && model.bom.length > 0) {
      const noLcsc = model.bom.filter(b => !b.lcscPart).length;
      if (noLcsc > 0) {
        score -= Math.min(noLcsc * 3, 20);
        deductions.push({ reason: `${noLcsc} 个器件缺少嘉立创物料编号`, points: Math.min(noLcsc * 3, 20) });
      }
      const outOfStock = model.bom.filter(b => b.inStock === false).length;
      if (outOfStock > 0) {
        score -= Math.min(outOfStock * 5, 30);
        deductions.push({ reason: `${outOfStock} 个器件库存不足`, points: Math.min(outOfStock * 5, 30) });
      }
    }

    return {
      dimension: 'bom_risk',
      score: Math.max(0, score),
      summary: `BOM 风险: ${Math.max(0, score)}/100`,
      deductions,
    };
  }

  /** 按指定维度评分 */
  scoreByDimension(dimension: ScoreDimension, model: ProjectModel, report: RuleReport): ScoreResult {
    switch (dimension) {
      case 'schematic_quality': return this.scoreSchematic(model, report);
      case 'layout_quality': return this.scoreLayout(model, report);
      case 'routing_quality': return this.scoreRouting(model, report);
      case 'power_integrity': return this.scorePowerIntegrity(model, report);
      case 'manufacturability': return this.scoreManufacturability(model, report);
      case 'bom_risk': return this.scoreBomRisk(model, report);
      case 'overall': return this.scoreOverall(model, report);
    }
  }

  // ── 辅助 ──

  private *bySeverity(violations: RuleViolation[]): Iterable<RuleViolation> {
    yield* violations;
  }

  /** 按严重级别确定扣分 */
  private deductionPoints(severity: Severity): number {
    switch (severity) {
      case Sev.P0: return 15;
      case Sev.P1: return 8;
      case Sev.P2: return 3;
      case Sev.P3: return 1;
    }
  }

  private overallSummary(score: number, report: RuleReport): string {
    const p0 = report.summary[Sev.P0];
    const p1 = report.summary[Sev.P1];
    let level: string;
    if (score >= 90) level = '优秀';
    else if (score >= 75) level = '良好';
    else if (score >= 60) level = '合格';
    else level = '需改进';
    return `综合评分: ${Math.round(score)}/100 (${level}) | P0: ${p0}, P1: ${p1}`;
  }
}
