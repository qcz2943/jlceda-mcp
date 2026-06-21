/**
 * Bridge Safety — 扩展侧安全防护
 *
 * 在扩展层做最后一道防线，限制危险操作，捕获异常返回结构化错误。
 * 即使 MCP Server 的权限控制被绕过，这里仍能拦截。
 */

import type { RpcRequest, RpcResponse, RpcError } from '@jlceda-mcp/shared';
import { RpcErrorCode, okResponse, errorResponse, rpcError } from '@jlceda-mcp/shared';

/** 写入操作列表（扩展侧 dry_run 拦截覆盖） */
const WRITE_COMMANDS = new Set([
  // 高风险
  'sch.removeComponent',
  'pcb.setBoardOutline',
  'pcb.exportGerber',
  'dmt.saveProject',
  'dmt.restoreSnapshot',
  // 低风险写入
  'sch.addComponent',
  'sch.addDecouplingCapacitor',
  'sch.addPullupResistor',
  'sch.addTestPoint',
  'sch.setValue',
  'sch.setDesignator',
  'sch.setFootprint',
  'sch.connectPins',
  'sch.createNetLabel',
  'sch.addPowerPort',
  'sch.addGroundPort',
  'pcb.placeComponent',
  'pcb.moveComponent',
  'pcb.rotateComponent',
  'pcb.routeNetSegment',
  'pcb.addVia',
  'pcb.addCopperPour',
  'pcb.repourCopper',
  'pcb.setNetTraceWidth',
  'pcb.addMountingHole',
  'pcb.addSilkscreenText',
]);

/** 危险操作列表（兼容旧接口，等价于写入操作） */
const DANGEROUS_COMMANDS = WRITE_COMMANDS;

/** 判断是否为危险操作 */
export function isDangerousOperation(command: string): boolean {
  return DANGEROUS_COMMANDS.has(command);
}

/** 安全执行：捕获异常，返回结构化响应 */
export async function safeExecute(
  req: RpcRequest,
  handler: () => Promise<unknown>,
): Promise<RpcResponse> {
  try {
    const data = await handler();
    return okResponse(req.id, data);
  } catch (err) {
    const e = err as Error;
    const error: RpcError = rpcError(
      RpcErrorCode.EDA_API_ERROR,
      e.message || 'EDA API 执行出错',
      { stack: e.stack, command: req.command },
    );
    return errorResponse(req.id, [error]);
  }
}

/** 校验编辑器上下文（确保命令在正确的编辑器类型下执行） */
export function validateEditorContext(command: string): { valid: boolean; reason?: string } {
  const activeEditor = getActiveEditorType();

  // SCH_* 命令需要原理图编辑器激活
  if (command.startsWith('sch.') && !command.startsWith('sch.runErc') && !command.startsWith('sch.getErc')) {
    if (activeEditor !== 'schematic') {
      return { valid: false, reason: `命令 ${command} 需要原理图编辑器激活，当前: ${activeEditor}` };
    }
  }

  // PCB_* 命令需要 PCB 编辑器激活
  if (command.startsWith('pcb.')) {
    if (activeEditor !== 'pcb') {
      return { valid: false, reason: `命令 ${command} 需要 PCB 编辑器激活，当前: ${activeEditor}` };
    }
  }

  return { valid: true };
}

/** 获取当前激活的编辑器类型 */
function getActiveEditorType(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const env = (globalThis as any).eda?.sys_Environment;
    return env?.getActiveEditor?.() ?? 'unknown';
  } catch {
    return 'unknown';
  }
}
