/**
 * Bridge Server — Domain Service 侧的 WebSocket 服务端
 *
 * 职责:
 *  - 在 127.0.0.1:18765 启动 WebSocket 服务端
 *  - 等待编辑器内 Bridge Extension 作为客户端连入
 *  - 向已连接的 Extension 发送命令请求并等待响应
 *  - 管理连接生命周期
 *
 * 为什么是 Server 而非 Client:
 *  嘉立创 EDA 扩展运行在编辑器前端 JS 环境（浏览器/Electron 渲染进程），
 *  原生 WebSocket 只能做客户端，无法 listen。
 *  Domain Service 是 Node.js 进程，可以用 ws 库启动服务端。
 *  因此方向必须是: Domain Service 做 Server，Extension 做 Client。
 */

import { WebSocketServer, WebSocket } from 'ws';
import {
  type RpcRequest,
  type RpcResponse,
  type RpcError,
  type BridgeConnectionState,
  type BridgeStatusNotification,
  RpcErrorCode,
  generateRequestId,
  rpcError,
} from '@jlceda-mcp/shared';

/** Bridge Server 配置 */
export interface BridgeServerOptions {
  /** 监听端口 */
  port?: number;
  /** 监听地址 */
  host?: string;
  /** 请求超时（ms） */
  requestTimeout?: number;
}

/** 连接状态变更回调 */
export type StateChangeHandler = (
  state: BridgeConnectionState,
  info?: BridgeStatusNotification['editorInfo'],
) => void;

const DEFAULT_OPTIONS: Required<BridgeServerOptions> = {
  port: 18765,
  host: '127.0.0.1',
  requestTimeout: 15000,
};

export class BridgeServer {
  private wss: WebSocketServer | null = null;
  private client: WebSocket | null = null;
  private readonly options: Required<BridgeServerOptions>;
  private state: BridgeConnectionState = 'disconnected';
  private pendingRequests = new Map<
    string,
    {
      resolve: (res: RpcResponse) => void;
      reject: (err: RpcError) => void;
      timer: NodeJS.Timeout;
    }
  >();
  private stateHandlers: StateChangeHandler[] = [];

  constructor(options: BridgeServerOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  /** 启动 WebSocket 服务端 */
  start(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.setState('connecting');

      this.wss = new WebSocketServer({
        port: this.options.port,
        host: this.options.host,
      });

      this.wss.on('listening', () => {
        console.error(`[BridgeServer] WebSocket 服务端已启动: ws://${this.options.host}:${this.options.port}`);
        this.setState('disconnected'); // 等待 Extension 连入
        resolve();
      });

      this.wss.on('connection', (ws, req) => {
        // 只接受一个客户端连接（Bridge Extension）
        if (this.client && this.client.readyState === WebSocket.OPEN) {
          console.error('[BridgeServer] 已有连接，拒绝新连接');
          ws.close();
          return;
        }
        this.client = ws;
        this.setState('connected');
        console.error(`[BridgeServer] Bridge Extension 已连接 (${req.socket.remoteAddress})`);

        ws.on('message', (data) => this.handleMessage(data));
        ws.on('close', () => this.handleClientClose());
        ws.on('error', (err) => {
          console.error(`[BridgeServer] 客户端错误: ${err.message}`);
        });
      });

      this.wss.on('error', (err) => {
        console.error(`[BridgeServer] 服务端错误: ${err.message}`);
        if (this.state === 'connecting') {
          this.setState('error');
          reject(err);
        }
      });
    });
  }

  /** 停止服务端 */
  stop(): void {
    this.rejectAllPending(
      rpcError(RpcErrorCode.BRIDGE_NOT_CONNECTED, 'Bridge Server 已停止'),
    );
    if (this.client) {
      this.client.close();
      this.client = null;
    }
    if (this.wss) {
      this.wss.close();
      this.wss = null;
    }
    this.setState('disconnected');
  }

  /** 发送命令到 Bridge Extension 并等待响应 */
  request<P, T>(command: string, params?: P, dryRun?: boolean): Promise<RpcResponse<T>> {
    if (!this.client || this.client.readyState !== WebSocket.OPEN) {
      return Promise.reject(
        rpcError(
          RpcErrorCode.BRIDGE_NOT_CONNECTED,
          'Bridge Extension 未连接，请确保嘉立创 EDA 已打开且桥接扩展已加载',
        ),
      );
    }

    const id = generateRequestId();
    const req: RpcRequest<P> = { id, command, params, dry_run: dryRun };

    return new Promise<RpcResponse<T>>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(
          rpcError(
            RpcErrorCode.TIMEOUT,
            `Bridge 请求超时: ${command} (${this.options.requestTimeout}ms)`,
          ),
        );
      }, this.options.requestTimeout);

      this.pendingRequests.set(id, {
        resolve: resolve as (res: RpcResponse) => void,
        reject,
        timer,
      });

      this.client!.send(JSON.stringify(req), (err) => {
        if (err) {
          this.pendingRequests.delete(id);
          clearTimeout(timer);
          reject(rpcError(RpcErrorCode.INTERNAL_ERROR, `发送失败: ${err.message}`));
        }
      });
    });
  }

  /** 注册连接状态变更处理器 */
  onStateChange(handler: StateChangeHandler): void {
    this.stateHandlers.push(handler);
  }

  /** 当前连接状态 */
  getState(): BridgeConnectionState {
    return this.state;
  }

  /** 是否有 Extension 已连接 */
  isConnected(): boolean {
    return this.state === 'connected' && this.client !== null;
  }

  // ── 内部处理 ──

  private handleMessage(data: WebSocket.RawData): void {
    let msg: unknown;
    try {
      msg = JSON.parse(data.toString());
    } catch {
      return;
    }

    // 状态通知
    if (this.isStatusNotification(msg)) {
      const notif = msg as BridgeStatusNotification;
      this.stateHandlers.forEach((h) => h(this.state, notif.editorInfo));
      return;
    }

    // 响应
    if (this.isResponse(msg)) {
      const res = msg as RpcResponse;
      const pending = this.pendingRequests.get(res.id);
      if (pending) {
        clearTimeout(pending.timer);
        this.pendingRequests.delete(res.id);
        pending.resolve(res);
      }
    }
  }

  private handleClientClose(): void {
    this.client = null;
    this.rejectAllPending(
      rpcError(RpcErrorCode.BRIDGE_NOT_CONNECTED, 'Bridge Extension 连接已断开'),
    );
    this.setState('disconnected');
    console.error('[BridgeServer] Bridge Extension 已断开');
  }

  private setState(state: BridgeConnectionState): void {
    if (this.state === state) return;
    this.state = state;
    this.stateHandlers.forEach((h) => h(state));
  }

  private rejectAllPending(error: RpcError): void {
    for (const [id, pending] of this.pendingRequests) {
      clearTimeout(pending.timer);
      pending.reject(error);
      this.pendingRequests.delete(id);
    }
  }

  private isResponse(msg: unknown): msg is RpcResponse {
    return typeof msg === 'object' && msg !== null && 'id' in msg && 'ok' in msg;
  }

  private isStatusNotification(msg: unknown): msg is BridgeStatusNotification {
    return (
      typeof msg === 'object' &&
      msg !== null &&
      'type' in msg &&
      (msg as { type: string }).type === 'bridge.status'
    );
  }
}
