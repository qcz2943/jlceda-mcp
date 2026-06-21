/**
 * Safety 模块 — 安全与权限控制（硬约束地基）
 *
 * 核心原则: Prompt 是软约束，Tools 是硬约束。
 * 真正的门禁在这里实现，不依赖模型自我判断。
 */

export { PermissionManager, type OperationLevel, type ToolPermission } from './permission.js';
export { DryRunInterceptor } from './dryRun.js';
export { AuditLogger, type AuditEntry } from './auditLog.js';
export { ConfirmationGate, type ConfirmationRequirement } from './confirmation.js';
