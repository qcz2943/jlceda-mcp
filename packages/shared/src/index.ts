/**
 * @jlceda-mcp/shared — 跨进程共享类型与协议
 *
 * 三方共享（mcp-server / domain-service / bridge-extension），保证端到端类型安全。
 * 本包只含类型与协议定义，无运行时副作用。
 */

// 通信协议
export * from './protocol.js';

// 工程数据模型
export * from './project-model.js';

// 规则引擎类型
export * from './rule-types.js';
