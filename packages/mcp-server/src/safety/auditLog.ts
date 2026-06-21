/**
 * Audit Logger — 审计日志
 *
 * 记录每个操作的执行者、命令、参数、结果和时间戳，用于追溯。
 * 审计日志写入 stderr（不影响 MCP 的 stdio 通信），可选持久化到文件。
 */

import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export interface AuditEntry {
  timestamp: string;
  tool: string;
  params: unknown;
  dryRun: boolean;
  success: boolean;
  durationMs: number;
  error?: string;
}

export interface AuditLoggerOptions {
  /** 内存保留最大条数 */
  maxEntries?: number;
  /** 持久化文件路径（不设则仅内存） */
  filePath?: string;
}

export class AuditLogger {
  private entries: AuditEntry[] = [];
  private readonly maxEntries: number;
  private readonly filePath?: string;

  constructor(options: AuditLoggerOptions = {}) {
    this.maxEntries = options.maxEntries ?? 1000;
    this.filePath = options.filePath;
    if (this.filePath) {
      try {
        mkdirSync(dirname(this.filePath), { recursive: true });
      } catch {
        // 目录创建失败不阻塞，降级为仅内存
      }
    }
  }

  /** 记录一条审计日志 */
  log(entry: AuditEntry): void {
    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries.shift();
    }
    // 输出到 stderr（stdout 被 MCP stdio 占用）
    console.error(`[Audit] ${entry.timestamp} | ${entry.tool} | ${entry.success ? 'OK' : 'FAIL'} | ${entry.durationMs}ms${entry.dryRun ? ' | dry_run' : ''}`);

    // 可选：持久化到文件
    if (this.filePath) {
      try {
        appendFileSync(this.filePath, JSON.stringify(entry) + '\n', 'utf-8');
      } catch {
        // 写文件失败不阻塞
      }
    }
  }

  /** 获取所有日志 */
  getEntries(): AuditEntry[] {
    return [...this.entries];
  }

  /** 获取最近 N 条 */
  getRecent(n: number): AuditEntry[] {
    return this.entries.slice(-n);
  }
}
