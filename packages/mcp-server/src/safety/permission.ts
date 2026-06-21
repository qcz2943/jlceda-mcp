/**
 * Permission Manager — 操作分级与权限控制
 *
 * 操作分三级:
 *  - readonly:      只读查询，默认开放
 *  - low-risk-write: 低风险写入（添加器件、修改值），需启用
 *  - high-risk:      高风险操作（删除、覆盖、导出、下单），需确认+审计
 */

/** 操作级别 */
export type OperationLevel = 'readonly' | 'low-risk-write' | 'high-risk';

/** 工具权限配置 */
export interface ToolPermission {
  /** 工具名 */
  toolName: string;
  /** 操作级别 */
  level: OperationLevel;
  /** 是否需要 dry_run 支持 */
  supportsDryRun?: boolean;
}

/** 工具权限表 */
const PERMISSION_TABLE: Record<string, ToolPermission> = {
  // ── 只读（P0 优先实现）──
  get_current_project: { toolName: 'get_current_project', level: 'readonly' },
  get_project_summary: { toolName: 'get_project_summary', level: 'readonly' },
  list_schematic_pages: { toolName: 'list_schematic_pages', level: 'readonly' },
  list_schematic_components: { toolName: 'list_schematic_components', level: 'readonly' },
  list_schematic_nets: { toolName: 'list_schematic_nets', level: 'readonly' },
  get_net_connections: { toolName: 'get_net_connections', level: 'readonly' },
  find_unconnected_pins: { toolName: 'find_unconnected_pins', level: 'readonly' },
  list_pcb_components: { toolName: 'list_pcb_components', level: 'readonly' },
  list_pcb_nets: { toolName: 'list_pcb_nets', level: 'readonly' },
  list_pcb_layers: { toolName: 'list_pcb_layers', level: 'readonly' },
  get_board_outline: { toolName: 'get_board_outline', level: 'readonly' },
  get_design_rules: { toolName: 'get_design_rules', level: 'readonly' },
  measure_distance: { toolName: 'measure_distance', level: 'readonly' },

  // ── 检查（readonly 范畴）──
  run_erc: { toolName: 'run_erc', level: 'readonly' },
  get_erc_result: { toolName: 'get_erc_result', level: 'readonly' },
  run_drc: { toolName: 'run_drc', level: 'readonly' },
  get_drc_result: { toolName: 'get_drc_result', level: 'readonly' },
  check_decoupling_caps: { toolName: 'check_decoupling_caps', level: 'readonly' },
  check_power_trace_width: { toolName: 'check_power_trace_width', level: 'readonly' },
  score_overall_design: { toolName: 'score_overall_design', level: 'readonly' },
  export_design_report: { toolName: 'export_design_report', level: 'readonly' },
  search_device: { toolName: 'search_device', level: 'readonly' },
  get_device_detail: { toolName: 'get_device_detail', level: 'readonly' },

  // ── 低风险写入（阶段二）──
  add_decoupling_capacitor: { toolName: 'add_decoupling_capacitor', level: 'low-risk-write', supportsDryRun: true },
  add_pullup_resistor: { toolName: 'add_pullup_resistor', level: 'low-risk-write', supportsDryRun: true },
  add_test_point: { toolName: 'add_test_point', level: 'low-risk-write', supportsDryRun: true },
  place_component: { toolName: 'place_component', level: 'low-risk-write', supportsDryRun: true },
  move_component: { toolName: 'move_component', level: 'low-risk-write', supportsDryRun: true },
  rotate_component: { toolName: 'rotate_component', level: 'low-risk-write', supportsDryRun: true },

  // ── 模块级自动设计（阶段三，低风险写入）──
  design_ldo_power_module: { toolName: 'design_ldo_power_module', level: 'low-risk-write', supportsDryRun: true },
  design_power_input_module: { toolName: 'design_power_input_module', level: 'low-risk-write', supportsDryRun: true },
  design_mcu_minimum_system: { toolName: 'design_mcu_minimum_system', level: 'low-risk-write', supportsDryRun: true },

  // ── 高风险（阶段二+三）──
  remove_schematic_component: { toolName: 'remove_schematic_component', level: 'high-risk', supportsDryRun: true },
  export_gerber: { toolName: 'export_gerber', level: 'high-risk', supportsDryRun: true },
  save_project_snapshot: { toolName: 'save_project_snapshot', level: 'high-risk', supportsDryRun: true },
  restore_project_snapshot: { toolName: 'restore_project_snapshot', level: 'high-risk', supportsDryRun: true },
  compare_project_snapshot: { toolName: 'compare_project_snapshot', level: 'readonly' },

  // ── 审计（只读）──
  get_audit_log: { toolName: 'get_audit_log', level: 'readonly' },
};

export class PermissionManager {
  /** 是否启用写入工具 */
  private writeEnabled: boolean;
  /** 是否启用高风险工具 */
  private highRiskEnabled: boolean;

  constructor(options: { writeEnabled?: boolean; highRiskEnabled?: boolean } = {}) {
    this.writeEnabled = options.writeEnabled ?? false;
    this.highRiskEnabled = options.highRiskEnabled ?? false;
  }

  /** 查询工具权限 */
  getPermission(toolName: string): ToolPermission | undefined {
    return PERMISSION_TABLE[toolName];
  }

  /** 检查是否允许执行 */
  canExecute(toolName: string): { allowed: boolean; reason?: string } {
    const perm = this.getPermission(toolName);
    if (!perm) {
      return { allowed: false, reason: `工具 ${toolName} 未注册` };
    }
    if (perm.level === 'readonly') {
      return { allowed: true };
    }
    if (perm.level === 'low-risk-write' && !this.writeEnabled) {
      return { allowed: false, reason: '写入工具未启用（需配置 writeEnabled）' };
    }
    if (perm.level === 'high-risk' && !this.highRiskEnabled) {
      return { allowed: false, reason: '高风险工具未启用（需配置 highRiskEnabled）' };
    }
    return { allowed: true };
  }

  /** 是否支持 dry_run */
  supportsDryRun(toolName: string): boolean {
    return this.getPermission(toolName)?.supportsDryRun ?? false;
  }
}
