/**
 * Domain Client — MCP Server 调用 Domain Service 的 RPC 客户端
 *
 * 通信: 本地 TCP（JSON-RPC over 行式 JSON），连接 Domain Service 的 RPC 端口（默认 18766）
 */

import { createConnection, type Socket } from 'node:net';
import { type RpcRequest, type RpcResponse, type RpcError, RpcErrorCode, generateRequestId, rpcError } from '@jlceda-mcp/shared';

export interface DomainClientOptions {
  host?: string;
  port?: number;
  requestTimeout?: number;
}

const DEFAULTS: Required<DomainClientOptions> = {
  host: '127.0.0.1',
  port: 18766,
  requestTimeout: 30000,
};

export class DomainClient {
  private socket: Socket | null = null;
  private options: Required<DomainClientOptions>;
  private buffer = '';
  private pending = new Map<string, {
    resolve: (res: RpcResponse) => void;
    reject: (err: RpcError) => void;
    timer: NodeJS.Timeout;
  }>();

  constructor(options: DomainClientOptions = {}) {
    this.options = { ...DEFAULTS, ...options };
  }

  /** 连接 Domain Service */
  async connect(): Promise<void> {
    return new Promise((resolve) => {
      const socket = createConnection(this.options.port, this.options.host, () => {
        resolve();
      });
      socket.on('error', (err) => {
        if (this.pending.size > 0) {
          this.rejectAll(rpcError(RpcErrorCode.INTERNAL_ERROR, `Domain Service 连接错误: ${err.message}`));
        }
      });
      socket.on('data', (chunk) => this.handleData(chunk));
      socket.on('close', () => {
        this.rejectAll(rpcError(RpcErrorCode.INTERNAL_ERROR, 'Domain Service 连接已关闭'));
        this.socket = null;
      });
      this.socket = socket;
    });
  }

  /** 是否已连接 */
  isConnected(): boolean {
    return this.socket !== null && !this.socket.destroyed;
  }

  /** 发送命令到 Domain Service（断线时自动重连一次） */
  async request<P, T>(command: string, params?: P, dryRun?: boolean): Promise<RpcResponse<T>> {
    // 如果未连接，尝试重连
    if (!this.isConnected()) {
      try {
        await this.connect();
      } catch {
        return Promise.reject(rpcError(RpcErrorCode.INTERNAL_ERROR, 'Domain Service 未连接且重连失败'));
      }
    }
    return this.sendRequest<P, T>(command, params, dryRun);
  }

  /** 实际发送请求 */
  private sendRequest<P, T>(command: string, params?: P, dryRun?: boolean): Promise<RpcResponse<T>> {
    if (!this.isConnected()) {
      return Promise.reject(rpcError(RpcErrorCode.INTERNAL_ERROR, 'Domain Service 未连接'));
    }
    const id = generateRequestId();
    const req: RpcRequest<P> = { id, command, params, dry_run: dryRun };

    return new Promise<RpcResponse<T>>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(rpcError(RpcErrorCode.TIMEOUT, `Domain Service 请求超时: ${command}`));
      }, this.options.requestTimeout);

      this.pending.set(id, {
        resolve: resolve as (res: RpcResponse) => void,
        reject,
        timer,
      });

      this.socket!.write(JSON.stringify(req) + '\n', (err) => {
        if (err) {
          this.pending.delete(id);
          clearTimeout(timer);
          reject(rpcError(RpcErrorCode.INTERNAL_ERROR, `发送失败: ${err.message}`));
        }
      });
    });
  }

  /** 断开连接 */
  disconnect(): void {
    this.rejectAll(rpcError(RpcErrorCode.INTERNAL_ERROR, '主动断开'));
    if (this.socket) {
      this.socket.destroy();
      this.socket = null;
    }
  }

  private handleData(chunk: Buffer): void {
    this.buffer += chunk.toString();
    let idx: number;
    while ((idx = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, idx).trim();
      this.buffer = this.buffer.slice(idx + 1);
      if (!line) continue;
      try {
        const res = JSON.parse(line) as RpcResponse;
        const pending = this.pending.get(res.id);
        if (pending) {
          clearTimeout(pending.timer);
          this.pending.delete(res.id);
          pending.resolve(res);
        }
      } catch {
        // 忽略非 JSON 行
      }
    }
  }

  private rejectAll(error: RpcError): void {
    for (const [id, pending] of this.pending) {
      clearTimeout(pending.timer);
      pending.reject(error);
      this.pending.delete(id);
    }
  }
}
