/**
 * Command Handlers — 命令分发到 eda.* 扩展 API
 *
 * 每个 handler 接收 RpcRequest，调用对应的扩展 API，返回数据。
 * handler 不直接返回 RpcResponse，只返回 data 或抛错，由上层封装。
 */

import { handleDmt } from './dmt.js';
import { handleSch } from './sch.js';
import { handlePcb } from './pcb.js';
import { handleLib } from './lib.js';
import type { RpcRequest } from '@jlceda-mcp/shared';

/** 命令分发 */
export async function handleCommand(req: RpcRequest): Promise<unknown> {
  const { command } = req;

  // 按前缀分发到对应模块
  if (command.startsWith('dmt.')) return handleDmt(req);
  if (command.startsWith('sch.')) return handleSch(req);
  if (command.startsWith('pcb.')) return handlePcb(req);
  if (command.startsWith('lib.')) return handleLib(req);

  throw new Error(`未支持的命令: ${command}`);
}
