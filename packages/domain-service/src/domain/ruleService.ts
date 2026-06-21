/**
 * Rule Service — 规则检查服务
 *
 * 加载 JSON 规则定义，结合 Project Model 执行检查，返回结构化违规报告。
 * Rule Engine 逻辑独立于具体 EDA 实现，只依赖标准化的 Project Model。
 */

import type { ProjectModel, RuleDefinition, RuleReport } from '@jlceda-mcp/shared';
import type { RuleEngine } from '../rules/ruleEngine.js';

export class RuleService {
  constructor(private engine: RuleEngine) {}

  /** 运行所有已加载的规则 */
  async runAll(model: ProjectModel): Promise<RuleReport> {
    return this.engine.runAll(model);
  }

  /** 运行指定类别的规则 */
  async runByCategory(model: ProjectModel, category: string): Promise<RuleReport> {
    return this.engine.runByCategory(model, category);
  }

  /** 运行单个专项检查 */
  async runSpecialCheck(model: ProjectModel, checkId: string): Promise<RuleReport> {
    return this.engine.runSpecialCheck(model, checkId);
  }

  /** 获取已加载的规则列表 */
  listRules(): RuleDefinition[] {
    return this.engine.getRules();
  }
}
