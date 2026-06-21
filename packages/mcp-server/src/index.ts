/**
 * MCP Server 入口
 *
 * 进程 A：对外暴露 MCP 协议（stdio），注册 tools/resources/prompts，
 * 通过 DomainClient 调用 Domain Service，执行安全门禁和审计。
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { DomainClient } from './domain-client.js';
import { registerTools } from './mcp/tools.js';
import { PermissionManager } from './safety/permission.js';
import { DryRunInterceptor } from './safety/dryRun.js';
import { AuditLogger } from './safety/auditLog.js';
import { ConfirmationGate } from './safety/confirmation.js';
import { registerResources } from './mcp/resources.js';
import { registerPrompts } from './mcp/prompts.js';

/** MCP Server 配置 */
export interface McpServerConfig {
  /** Domain Service RPC 端口 */
  domainPort?: number;
  /** Domain Service 主机 */
  domainHost?: string;
  /** 是否启用写入工具 */
  writeEnabled?: boolean;
  /** 是否启用高风险工具 */
  highRiskEnabled?: boolean;
}

export async function startServer(config: McpServerConfig = {}): Promise<void> {
  const domainPort = config.domainPort ?? 18766;
  const domainHost = config.domainHost ?? '127.0.0.1';

  // 1. 连接 Domain Service
  const domain = new DomainClient({ host: domainHost, port: domainPort });
  // 尝试连接，失败不阻塞启动（Domain Service 可能稍后启动）
  domain.connect().catch((err) => {
    console.error(`[McpServer] Domain Service 连接失败: ${err.message}（将在请求时重试）`);
  });

  // 2. 初始化安全模块
  const permission = new PermissionManager({
    writeEnabled: config.writeEnabled,
    highRiskEnabled: config.highRiskEnabled,
  });
  const dryRun = new DryRunInterceptor();
  const audit = new AuditLogger();
  const confirmation = new ConfirmationGate(domain);

  // 3. 创建 MCP Server
  const server = new McpServer({
    name: 'jlceda-mcp-server',
    version: '0.1.0',
  });

  // 4. 注册 tools / resources / prompts
  registerTools(server, { domain, permission, dryRun, audit, confirmation });
  registerResources(server, domain);
  registerPrompts(server);

  // 5. 启动 stdio 传输
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('[McpServer] 已启动，通过 stdio 提供 MCP 服务');
  console.error(`[McpServer] 工具权限: 只读=开放, 写入=${config.writeEnabled ? '启用' : '禁用'}, 高风险=${config.highRiskEnabled ? '启用' : '禁用'}`);

  // 6. 优雅退出
  process.on('SIGINT', () => {
    domain.disconnect();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    domain.disconnect();
    process.exit(0);
  });
}

// 启动（从环境变量读取配置）
startServer({
  writeEnabled: process.env.JLCEDA_WRITE_ENABLED === 'true' || process.env.JLCEDA_WRITE_ENABLED === '1',
  highRiskEnabled: process.env.JLCEDA_HIGH_RISK_ENABLED === 'true' || process.env.JLCEDA_HIGH_RISK_ENABLED === '1',
}).catch((err) => {
  console.error(`[McpServer] 启动失败: ${err.message}`);
  process.exit(1);
});
