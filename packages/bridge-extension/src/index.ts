/**
 * JLCEDA MCP Bridge Extension — 扩展入口
 *
 * 运行在嘉立创 EDA 专业版编辑器内，通过 eda.sys_WebSocket 连接 Domain Service。
 *
 * 通信方向:
 *  Domain Service（Node.js 进程）启动 WS 服务端监听 127.0.0.1:18765
 *  本扩展通过 eda.sys_WebSocket.register() 连入，接收命令，调用 eda.* API，回传结果
 *
 * 重要:
 *  - 扩展运行时没有标准 WebSocket，必须用 eda.sys_WebSocket
 *  - 需要在 extension.json 中启用"外部交互权限"（external interactions）
 *  - 独立脚本无法使用此 API，必须是正式扩展包（.eext）
 */

import { handleCommand } from './handlers/index.js';
import { safeExecute, isDangerousOperation } from './safety.js';
import type { RpcRequest, RpcResponse } from '@jlceda-mcp/shared';

// 扩展运行时提供的全局 eda 对象
declare const eda: any;

/** WebSocket 连接 ID（自定义，用于 sys_WebSocket 的 register/send/close） */
const WS_ID = 'mcp-bridge';

/** Domain Service 的 WebSocket 服务端地址 */
const BRIDGE_URL = 'ws://127.0.0.1:18765';

/** 重连间隔（ms） */
const RECONNECT_INTERVAL = 3000;

/** 是否已启动 */
let running = false;
/** 是否已连接 */
let connected = false;
/** 重连定时器 */
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * 扩展入口：注册菜单回调并自动启动连接
 */
export function activate(): void {
  startBridge();
}

/** 切换连接（菜单回调） */
export function toggleConnection(): void {
  if (running) {
    stopBridge();
  } else {
    startBridge();
  }
}

/** 显示状态（菜单回调） */
export function showStatus(): void {
  const status = running ? '运行中' : '已停止';
  const conn = connected ? '已连接' : '连接中/断开';
  eda.sys_ToastMessage?.showMessage?.(
    `MCP Bridge: ${status} (${conn})`,
    1, // INFO
  );
}

/** 启动 Bridge — 通过 sys_WebSocket 连接 Domain Service */
function startBridge(): void {
  if (running) return;
  running = true;
  connect();
  eda.sys_ToastMessage?.showMessage?.('MCP Bridge 已启动，正在连接 Domain Service...', 1);
}

/** 连接 Domain Service 的 WS 服务端 */
function connect(): void {
  try {
    // 使用 eda.sys_WebSocket.register API
    // register(id, serviceUri, receiveMessageCallFn, connectedCallFn, protocols)
    eda.sys_WebSocket.register(
      WS_ID,
      BRIDGE_URL,
      // 接收到消息的回调
      (event: MessageEvent) => {
        handleIncomingMessage(event.data as string);
      },
      // 连接建立的回调
      () => {
        connected = true;
        console.log('[MCP Bridge] 已连接 Domain Service');
        sendStatusNotification('connected');
      },
    );
  } catch (err) {
    console.error(`[MCP Bridge] 连接失败: ${(err as Error).message}`);
    console.error('[MCP Bridge] 请确保已启用扩展的外部交互权限');
    scheduleReconnect();
  }
}

/** 定时重连 */
function scheduleReconnect(): void {
  if (!running || reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (running) {
      connect();
    }
  }, RECONNECT_INTERVAL);
}

/** 处理收到的命令 */
async function handleIncomingMessage(raw: string): Promise<void> {
  let req: RpcRequest;
  try {
    req = JSON.parse(raw);
  } catch {
    sendResponse({ id: 'unknown', ok: false, errors: [{ code: -32602, message: '无效 JSON' }] });
    return;
  }

  // 危险操作的 dry_run 拦截
  if (isDangerousOperation(req.command) && req.dry_run) {
    sendResponse({
      id: req.id,
      ok: true,
      data: { dryRun: true, command: req.command, message: 'dry_run: 危险操作未执行' },
    });
    return;
  }

  // 执行命令并返回结构化响应
  const res = await safeExecute(req, () => handleCommand(req));
  sendResponse(res);
}

/** 发送响应到 Domain Service */
function sendResponse(res: RpcResponse): void {
  try {
    eda.sys_WebSocket.send(WS_ID, JSON.stringify(res));
  } catch (err) {
    console.error(`[MCP Bridge] 发送失败: ${(err as Error).message}`);
  }
}

/** 发送状态通知 */
function sendStatusNotification(state: string): void {
  const notif = {
    type: 'bridge.status',
    state,
    editorInfo: getEditorInfo(),
  };
  try {
    eda.sys_WebSocket.send(WS_ID, JSON.stringify(notif));
  } catch {
    // 忽略发送失败
  }
}

/** 获取编辑器信息 */
function getEditorInfo(): Record<string, unknown> {
  try {
    const env = eda.sys_Environment;
    return {
      version: env?.getVersion?.() ?? 'unknown',
      activeEditor: env?.getActiveEditor?.() ?? 'unknown',
      projectId: eda.dmt_Project?.getCurrentProject?.()?.id,
    };
  } catch {
    return {};
  }
}

/** 停止 Bridge */
function stopBridge(): void {
  running = false;
  connected = false;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  try {
    eda.sys_WebSocket.close(WS_ID);
  } catch {}
  eda.sys_ToastMessage?.showMessage?.('MCP Bridge 已停止', 1);
}

// 启动扩展
activate();
