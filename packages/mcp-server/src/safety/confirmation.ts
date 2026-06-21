/**
 * Confirmation Gate — 高风险操作用户确认门禁
 *
 * 高风险操作（导出 Gerber、删除器件等）执行前必须满足前置条件。
 * 例如 export_gerber 要求: 工程已保存 + ERC 完成 + DRC 完成 + P0=0 + 用户确认。
 */

import type { DomainClient } from '../domain-client.js';
import { BridgeCommand } from '@jlceda-mcp/shared';

/** 确认要求 */
export interface ConfirmationRequirement {
  /** 工具名 */
  toolName: string;
  /** 需要满足的前置条件 */
  preconditions?: PreconditionCheck[];
  /** 是否需要用户显式确认 */
  requiresUserConfirmation: boolean;
}

/** 前置条件检查 */
export interface PreconditionCheck {
  name: string;
  check: (domain: DomainClient) => Promise<{ satisfied: boolean; detail?: string }>;
}

/** 高风险工具的确认要求表 */
const CONFIRMATION_TABLE: Record<string, ConfirmationRequirement> = {
  export_gerber: {
    toolName: 'export_gerber',
    requiresUserConfirmation: true,
    preconditions: [
      {
        name: '工程已保存',
        check: async (_domain) => {
          // 阶段一骨架: 默认满足，后续接入实际保存状态检查
          return { satisfied: true };
        },
      },
      {
        name: 'ERC 已完成',
        check: async (domain) => {
          const res = await domain.request(BridgeCommand.GET_ERC_RESULT);
          return { satisfied: res.ok, detail: res.ok ? undefined : 'ERC 结果不可用' };
        },
      },
      {
        name: 'DRC 已完成',
        check: async (domain) => {
          const res = await domain.request(BridgeCommand.GET_DRC_RESULT);
          return { satisfied: res.ok, detail: res.ok ? undefined : 'DRC 结果不可用' };
        },
      },
      {
        name: 'P0 错误数为 0',
        check: async (domain) => {
          // 运行规则检查，解析 P0 违规数
          try {
            const res = await domain.request('rule.runAll');
            if (res.ok && res.data) {
              const summary = (res.data as { summary?: Record<string, number> }).summary;
              const p0Count = summary?.P0 ?? 0;
              return { satisfied: p0Count === 0, detail: p0Count > 0 ? `存在 ${p0Count} 个 P0 错误` : undefined };
            }
            return { satisfied: false, detail: '无法获取规则检查结果' };
          } catch {
            return { satisfied: false, detail: '规则检查执行失败' };
          }
        },
      },
    ],
  },
  restore_project_snapshot: {
    toolName: 'restore_project_snapshot',
    requiresUserConfirmation: true,
    preconditions: [],
  },
};

export class ConfirmationGate {
  constructor(private domain: DomainClient) {}

  /** 检查工具是否需要确认 */
  requiresConfirmation(toolName: string): boolean {
    return CONFIRMATION_TABLE[toolName] !== undefined;
  }

  /** 检查前置条件 */
  async checkPreconditions(toolName: string): Promise<{
    allSatisfied: boolean;
    results: Array<{ name: string; satisfied: boolean; detail?: string }>;
  }> {
    const req = CONFIRMATION_TABLE[toolName];
    if (!req?.preconditions) return { allSatisfied: true, results: [] };

    const results: Array<{ name: string; satisfied: boolean; detail?: string }> = [];
    for (const pc of req.preconditions) {
      const r = await pc.check(this.domain);
      results.push({ name: pc.name, satisfied: r.satisfied, detail: r.detail });
    }

    return {
      allSatisfied: results.every(r => r.satisfied),
      results,
    };
  }

  /** 获取确认要求描述（供 AI 和用户了解门禁） */
  getRequirement(toolName: string): ConfirmationRequirement | undefined {
    return CONFIRMATION_TABLE[toolName];
  }
}
