/**
 * MCP Tools 定义
 *
 * 按架构蓝图 7 节分组，阶段一先注册只读+检查类工具（P0 优先 20 个）。
 * 每个 tool 通过 DomainClient 调用 Domain Service，由 Domain Service 转发到 Bridge Extension。
 */

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { DomainClient } from '../domain-client.js';
import { BridgeCommand } from '@jlceda-mcp/shared';
import type { PermissionManager } from '../safety/permission.js';
import type { DryRunInterceptor } from '../safety/dryRun.js';
import type { AuditLogger } from '../safety/auditLog.js';
import type { ConfirmationGate } from '../safety/confirmation.js';

export interface ToolContext {
  domain: DomainClient;
  permission: PermissionManager;
  dryRun: DryRunInterceptor;
  audit: AuditLogger;
  confirmation: ConfirmationGate;
}

/** 注册所有工具 */
export function registerTools(server: McpServer, ctx: ToolContext): void {
  // ──────────────────────────────────────────
  // 1. 工程管理（只读）
  // ──────────────────────────────────────────
  server.tool(
    'get_current_project',
    '获取当前打开的嘉立创 EDA 工程基本信息',
    {},
    async () => {
      return await executeTool(ctx, 'get_current_project', BridgeCommand.GET_CURRENT_PROJECT, {});
    },
  );

  server.tool(
    'get_project_summary',
    '获取当前工程的完整摘要（器件数、网络数、PCB 层数、设计规则等）',
    {},
    async () => {
      return await executeTool(ctx, 'get_project_summary', BridgeCommand.GET_PROJECT_SUMMARY, {});
    },
  );

  server.tool(
    'list_schematic_pages',
    '列出当前工程的所有原理图页面',
    {},
    async () => {
      return await executeTool(ctx, 'list_schematic_pages', BridgeCommand.LIST_SCHEMATIC_PAGES, {});
    },
  );

  // ──────────────────────────────────────────
  // 2. 原理图读取（只读）
  // ──────────────────────────────────────────
  server.tool(
    'list_schematic_components',
    '列出原理图器件列表，可指定页面',
    { page: z.string().optional().describe('页面 ID，默认当前页') },
    async ({ page }) => {
      return await executeTool(ctx, 'list_schematic_components', BridgeCommand.LIST_SCHEMATIC_COMPONENTS, { page: page ?? 'current' });
    },
  );

  server.tool(
    'list_schematic_nets',
    '列出原理图所有网络',
    { page: z.string().optional().describe('页面 ID，默认全部页面') },
    async ({ page }) => {
      return await executeTool(ctx, 'list_schematic_nets', BridgeCommand.LIST_SCHEMATIC_NETS, { page: page ?? 'all' });
    },
  );

  server.tool(
    'get_net_connections',
    '获取指定网络的所有连接点',
    { net: z.string().describe('网络名称') },
    async ({ net }) => {
      return await executeTool(ctx, 'get_net_connections', BridgeCommand.GET_NET_CONNECTIONS, { net });
    },
  );

  server.tool(
    'find_unconnected_pins',
    '查找所有未连接的引脚',
    { page: z.string().optional().describe('页面 ID，默认全部页面') },
    async ({ page }) => {
      return await executeTool(ctx, 'find_unconnected_pins', BridgeCommand.FIND_UNCONNECTED_PINS, { page: page ?? 'all' });
    },
  );

  // ──────────────────────────────────────────
  // 3. PCB 读取（只读）
  // ──────────────────────────────────────────
  server.tool(
    'list_pcb_components',
    '列出 PCB 上所有器件',
    {},
    async () => {
      return await executeTool(ctx, 'list_pcb_components', BridgeCommand.LIST_PCB_COMPONENTS, {});
    },
  );

  server.tool(
    'list_pcb_nets',
    '列出 PCB 所有网络',
    {},
    async () => {
      return await executeTool(ctx, 'list_pcb_nets', BridgeCommand.LIST_PCB_NETS, {});
    },
  );

  server.tool(
    'list_pcb_layers',
    '列出 PCB 所有图层',
    {},
    async () => {
      return await executeTool(ctx, 'list_pcb_layers', BridgeCommand.LIST_PCB_LAYERS, {});
    },
  );

  server.tool(
    'get_board_outline',
    '获取 PCB 板框信息（尺寸、顶点）',
    {},
    async () => {
      return await executeTool(ctx, 'get_board_outline', BridgeCommand.GET_BOARD_OUTLINE, {});
    },
  );

  server.tool(
    'get_design_rules',
    '获取当前 PCB 设计规则（线宽、间距、孔径等）',
    {},
    async () => {
      return await executeTool(ctx, 'get_design_rules', BridgeCommand.GET_DESIGN_RULES, {});
    },
  );

  server.tool(
    'measure_distance',
    '测量 PCB 上两点之间的距离（mm）',
    {
      x1: z.number().describe('起点 X 坐标（mm）'),
      y1: z.number().describe('起点 Y 坐标（mm）'),
      x2: z.number().describe('终点 X 坐标（mm）'),
      y2: z.number().describe('终点 Y 坐标（mm）'),
    },
    async ({ x1, y1, x2, y2 }) => {
      return await executeTool(ctx, 'measure_distance', BridgeCommand.MEASURE_DISTANCE, { x1, y1, x2, y2 });
    },
  );

  // ──────────────────────────────────────────
  // 4. ERC / DRC
  // ──────────────────────────────────────────
  server.tool(
    'run_erc',
    '运行原理图 ERC（电气规则检查）',
    {},
    async () => {
      return await executeTool(ctx, 'run_erc', BridgeCommand.RUN_ERC, {});
    },
  );

  server.tool(
    'get_erc_result',
    '获取最近一次 ERC 检查结果',
    {},
    async () => {
      return await executeTool(ctx, 'get_erc_result', BridgeCommand.GET_ERC_RESULT, {});
    },
  );

  server.tool(
    'run_drc',
    '运行 PCB DRC（设计规则检查）',
    {},
    async () => {
      return await executeTool(ctx, 'run_drc', BridgeCommand.RUN_DRC, {});
    },
  );

  server.tool(
    'get_drc_result',
    '获取最近一次 DRC 检查结果',
    {},
    async () => {
      return await executeTool(ctx, 'get_drc_result', BridgeCommand.GET_DRC_RESULT, {});
    },
  );

  // ──────────────────────────────────────────
  // 5. 专项检查（只读，P1）
  // ──────────────────────────────────────────
  server.tool(
    'check_decoupling_caps',
    '检查去耦电容：IC 电源脚附近是否有去耦电容，距离是否合理',
    {},
    async () => {
      return await executeTool(ctx, 'check_decoupling_caps', 'rule.runSpecialCheck', { checkId: 'check_decoupling_caps' });
    },
  );

  server.tool(
    'check_power_trace_width',
    '检查电源走线宽度是否符合要求',
    {},
    async () => {
      return await executeTool(ctx, 'check_power_trace_width', 'rule.runSpecialCheck', { checkId: 'check_power_trace_width' });
    },
  );

  server.tool(
    'export_design_report',
    '生成综合设计审查报告（含 ERC/DRC 结果、专项检查、评分）',
    {},
    async () => {
      return await executeTool(ctx, 'export_design_report', 'rule.runAll', {});
    },
  );

  // ──────────────────────────────────────────
  // 6. 评分（只读）
  // ──────────────────────────────────────────
  server.tool(
    'score_overall_design',
    '对当前设计进行综合评分（0-100），含各维度分数和扣分项',
    {},
    async () => {
      return await executeTool(ctx, 'score_overall_design', 'score.overall', {});
    },
  );

  // ──────────────────────────────────────────
  // 7. 导出（高风险，需确认门禁）
  // ──────────────────────────────────────────
  server.tool(
    'export_gerber',
    '导出 Gerber 制造文件（高风险操作，需满足前置条件）',
    {
      outputDir: z.string().describe('输出目录路径'),
    },
    async ({ outputDir }) => {
      // 确认门禁检查
      if (ctx.confirmation.requiresConfirmation('export_gerber')) {
        const check = await ctx.confirmation.checkPreconditions('export_gerber');
        if (!check.allSatisfied) {
          const failed = check.results.filter(r => !r.satisfied).map(r => r.name).join(', ');
          return {
            content: [{ type: 'text' as const, text: `导出前置条件未满足: ${failed}` }],
            isError: true,
          };
        }
      }
      return await executeTool(ctx, 'export_gerber', BridgeCommand.EXPORT_GERBER, { outputDir });
    },
  );

  // ──────────────────────────────────────────
  // 8. 快照管理（高风险 + 只读）
  // ──────────────────────────────────────────
  server.tool(
    'save_project_snapshot',
    '保存当前工程快照（高风险，用于写入前的安全回退点）',
    {
      label: z.string().optional().describe('快照标签（便于识别）'),
    },
    async ({ label }) => {
      return await executeTool(ctx, 'save_project_snapshot', BridgeCommand.SAVE_SNAPSHOT, { label });
    },
  );

  server.tool(
    'restore_project_snapshot',
    '从快照恢复工程（高风险，会覆盖当前状态）',
    {
      snapshotId: z.string().describe('快照 ID'),
      confirmed: z.boolean().optional().describe('用户确认标志'),
    },
    async ({ snapshotId, confirmed }) => {
      if (!confirmed) {
        return {
          content: [{ type: 'text' as const, text: '恢复快照需要用户确认，请加 confirmed: true 参数重新调用' }],
          isError: true,
        };
      }
      return await executeTool(ctx, 'restore_project_snapshot', BridgeCommand.RESTORE_SNAPSHOT, { snapshotId });
    },
  );

  server.tool(
    'compare_project_snapshot',
    '比较当前工程与快照的差异',
    {
      snapshotId: z.string().describe('快照 ID'),
    },
    async ({ snapshotId }) => {
      return await executeTool(ctx, 'compare_project_snapshot', BridgeCommand.COMPARE_SNAPSHOT, { snapshotId });
    },
  );

  // ──────────────────────────────────────────
  // 9. 审计日志（只读）
  // ──────────────────────────────────────────
  server.tool(
    'get_audit_log',
    '获取最近的审计日志（操作记录）',
    {
      limit: z.number().optional().describe('返回条数，默认 50'),
    },
    async ({ limit }) => {
      const entries = ctx.audit.getRecent(limit ?? 50);
      return {
        content: [{ type: 'text' as const, text: JSON.stringify(entries, null, 2) }],
      };
    },
  );

  // ──────────────────────────────────────────
  // 10. 低风险写入工具（需 writeEnabled）
  // ──────────────────────────────────────────
  server.tool(
    'add_decoupling_capacitor',
    '为指定 IC 添加去耦电容',
    {
      icRef: z.string().describe('IC 位号（如 U1）'),
      capValue: z.string().optional().describe('电容值，默认 100nF'),
      dry_run: z.boolean().optional().describe('仅预览不执行'),
    },
    async ({ icRef, capValue, dry_run }) => {
      return await executeTool(ctx, 'add_decoupling_capacitor', BridgeCommand.ADD_DECOUPLING_CAPACITOR, { icRef, capValue }, dry_run);
    },
  );

  server.tool(
    'add_pullup_resistor',
    '为指定网络添加上拉电阻',
    {
      net: z.string().describe('网络名称'),
      value: z.string().describe('电阻值（如 10k）'),
      dry_run: z.boolean().optional().describe('仅预览不执行'),
    },
    async ({ net, value, dry_run }) => {
      return await executeTool(ctx, 'add_pullup_resistor', BridgeCommand.ADD_PULLUP_RESISTOR, { net, value }, dry_run);
    },
  );

  server.tool(
    'add_test_point',
    '添加测试点',
    {
      net: z.string().describe('网络名称'),
      position: z.object({ x: z.number(), y: z.number() }).describe('坐标'),
      type: z.string().optional().describe('测试点类型'),
      dry_run: z.boolean().optional().describe('仅预览不执行'),
    },
    async ({ net, position, type, dry_run }) => {
      return await executeTool(ctx, 'add_test_point', BridgeCommand.ADD_TEST_POINT, { net, position, type }, dry_run);
    },
  );

  server.tool(
    'place_component',
    '在 PCB 上放置器件',
    {
      footprintId: z.string().describe('封装 ID'),
      x: z.number().describe('X 坐标（mm）'),
      y: z.number().describe('Y 坐标（mm）'),
      rotation: z.number().optional().describe('旋转角度，默认 0'),
      layer: z.enum(['top', 'bottom']).optional().describe('层，默认 top'),
      dry_run: z.boolean().optional().describe('仅预览不执行'),
    },
    async ({ footprintId, x, y, rotation, layer, dry_run }) => {
      return await executeTool(ctx, 'place_component', BridgeCommand.PLACE_COMPONENT, { footprintId, x, y, rotation, layer }, dry_run);
    },
  );

  server.tool(
    'move_component',
    '移动 PCB 器件位置',
    {
      ref: z.string().describe('器件位号'),
      x: z.number().describe('目标 X 坐标（mm）'),
      y: z.number().describe('目标 Y 坐标（mm）'),
      dry_run: z.boolean().optional().describe('仅预览不执行'),
    },
    async ({ ref, x, y, dry_run }) => {
      return await executeTool(ctx, 'move_component', BridgeCommand.MOVE_COMPONENT, { ref, x, y }, dry_run);
    },
  );

  server.tool(
    'rotate_component',
    '旋转 PCB 器件',
    {
      ref: z.string().describe('器件位号'),
      degrees: z.number().describe('旋转角度（度）'),
      dry_run: z.boolean().optional().describe('仅预览不执行'),
    },
    async ({ ref, degrees, dry_run }) => {
      return await executeTool(ctx, 'rotate_component', BridgeCommand.ROTATE_COMPONENT, { ref, degrees }, dry_run);
    },
  );

  // ──────────────────────────────────────────
  // 11. 器件库查询（只读）
  // ──────────────────────────────────────────
  server.tool(
    'search_device',
    '搜索嘉立创器件库',
    {
      keyword: z.string().describe('搜索关键词（如 STM32F103）'),
    },
    async ({ keyword }) => {
      return await executeTool(ctx, 'search_device', BridgeCommand.SEARCH_DEVICE, { keyword });
    },
  );

  server.tool(
    'get_device_detail',
    '获取器件详细信息',
    {
      deviceUuid: z.string().describe('器件 UUID'),
    },
    async ({ deviceUuid }) => {
      return await executeTool(ctx, 'get_device_detail', BridgeCommand.GET_DEVICE_DETAIL, { deviceUuid });
    },
  );

  // ──────────────────────────────────────────
  // 12. 模块级自动设计（低风险写入，含 dry_run）
  // ──────────────────────────────────────────
  server.tool(
    'design_ldo_power_module',
    '设计 LDO 电源模块（输入电容+LDO+输出电容+去耦），动态选型器件',
    {
      vin: z.number().describe('输入电压（V）'),
      vout: z.number().describe('输出电压（V）'),
      imax: z.number().optional().describe('最大电流（A），默认 0.5'),
      dry_run: z.boolean().optional().describe('仅预览不执行'),
    },
    async ({ vin, vout, imax, dry_run }) => {
      return await executeTool(ctx, 'design_ldo_power_module', 'module.designLdo', { vin, vout, imax: imax ?? 0.5 }, dry_run);
    },
  );

  server.tool(
    'design_power_input_module',
    '设计电源输入模块（USB-C+ESD保护+滤波+TVS），动态选型器件',
    {
      connectorType: z.string().optional().describe('接口类型，默认 USB-C'),
      dry_run: z.boolean().optional().describe('仅预览不执行'),
    },
    async ({ connectorType, dry_run }) => {
      return await executeTool(ctx, 'design_power_input_module', 'module.designPowerInput', { connectorType: connectorType ?? 'USB-C' }, dry_run);
    },
  );

  server.tool(
    'design_mcu_minimum_system',
    '设计 MCU 最小系统（MCU+晶振+去耦+复位+BOOT），动态选型器件',
    {
      mcuPart: z.string().describe('MCU 型号（如 STM32F103C8T6）'),
      dry_run: z.boolean().optional().describe('仅预览不执行'),
    },
    async ({ mcuPart, dry_run }) => {
      return await executeTool(ctx, 'design_mcu_minimum_system', 'module.designMcuMinSystem', { mcuPart }, dry_run);
    },
  );
}

// ── 工具执行统一封装（权限检查 + dry_run + 审计）──

async function executeTool(
  ctx: ToolContext,
  toolName: string,
  command: string,
  params: Record<string, unknown>,
  dryRun?: boolean,
) {
  const startTime = Date.now();

  // 1. 权限检查
  const permCheck = ctx.permission.canExecute(toolName);
  if (!permCheck.allowed) {
    return {
      content: [{ type: 'text' as const, text: `权限拒绝: ${permCheck.reason}` }],
      isError: true,
    };
  }

  // 2. dry_run 拦截
  if (dryRun) {
    const intercepted = ctx.dryRun.intercept(command, params, true);
    if (intercepted) {
      ctx.audit.log({
        timestamp: new Date().toISOString(),
        tool: toolName,
        params,
        dryRun: true,
        success: true,
        durationMs: Date.now() - startTime,
      });
      return {
        content: [{ type: 'text' as const, text: JSON.stringify(intercepted.preview, null, 2) }],
      };
    }
  }

  // 3. 执行
  try {
    const res = await ctx.domain.request(command, params, dryRun);
    const durationMs = Date.now() - startTime;

    if (!res.ok) {
      const errMsg = res.errors?.map(e => `${e.code}: ${e.message}`).join('; ') ?? '未知错误';
      ctx.audit.log({ timestamp: new Date().toISOString(), tool: toolName, params, dryRun: !!dryRun, success: false, durationMs, error: errMsg });
      return {
        content: [{ type: 'text' as const, text: `执行失败: ${errMsg}` }],
        isError: true,
      };
    }

    ctx.audit.log({ timestamp: new Date().toISOString(), tool: toolName, params, dryRun: !!dryRun, success: true, durationMs });
    return {
      content: [{ type: 'text' as const, text: JSON.stringify(res.data, null, 2) }],
    };
  } catch (err) {
    const durationMs = Date.now() - startTime;
    const errMsg = (err as Error).message;
    ctx.audit.log({ timestamp: new Date().toISOString(), tool: toolName, params, dryRun: !!dryRun, success: false, durationMs, error: errMsg });
    return {
      content: [{ type: 'text' as const, text: `执行异常: ${errMsg}` }],
      isError: true,
    };
  }
}
