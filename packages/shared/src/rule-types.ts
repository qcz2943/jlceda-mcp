/**
 * Rule Engine 类型定义
 *
 * 规则系统独立于 MCP Server，由 Domain Service 内的 Rule Engine 执行。
 * 规则以 JSON 定义，可测量、可判断、可定位、可修正。
 *
 * 数据流: Project Model → 规则匹配 → 测量 → 判断 → 结构化结果 → 修正建议
 */

// ──────────────────────────────────────────────
// 严重级别
// ──────────────────────────────────────────────

/** 规则严重级别 */
export enum Severity {
  /** 硬错误，必须修复 */
  P0 = 'P0',
  /** 高优先级问题，强烈建议修复 */
  P1 = 'P1',
  /** 普通优化项 */
  P2 = 'P2',
  /** 风格偏好 */
  P3 = 'P3',
}

/** 严重级别含义说明 */
export const SeverityLabel: Record<Severity, string> = {
  [Severity.P0]: '硬错误，必须修复',
  [Severity.P1]: '高优先级问题，强烈建议修复',
  [Severity.P2]: '普通优化项',
  [Severity.P3]: '风格偏好',
};

// ──────────────────────────────────────────────
// 规则定义
// ──────────────────────────────────────────────

/** 规则类别 */
export type RuleCategory =
  | 'power_integrity'   // 电源完整性
  | 'signal_integrity'  // 信号完整性
  | 'manufacturing'     // 可制造性
  | 'design_rule'       // 设计规则
  | 'schematic'         // 原理图
  | 'layout'            // 布局
  | 'routing'           // 布线
  | 'silkscreen'        // 丝印
  | 'bom'               // BOM
  | 'general';          // 通用

/** 规则目标对象类型 */
export type RuleTarget =
  | 'ic_power_pin'       // IC 电源引脚
  | 'ic_all'             // 所有 IC
  | 'net'                // 网络
  | 'component'          // 器件
  | 'pad'                // 焊盘
  | 'via'                // 过孔
  | 'track'              // 走线
  | 'copper_pour'        // 覆铜
  | 'board_outline'      // 板框
  | 'pcb_component'      // PCB 器件
  | 'schematic_component'// 原理图器件
  | 'all';               // 全部

/** 规则条件（匹配目标对象） */
export interface RuleCondition {
  /** 器件类型 */
  componentType?: string;
  /** 引脚类型 */
  pinType?: string;
  /** 网络名模式（正则） */
  netNamePattern?: string;
  /** 网络类 */
  netClass?: string;
  /** 封装模式 */
  footprintPattern?: string;
  /** 自定义条件 */
  custom?: string;
}

/** 规则约束 */
export interface RuleConstraint {
  /** 最大距离（mm） */
  maxDistanceMm?: number;
  /** 最小距离（mm） */
  minDistanceMm?: number;
  /** 最小线宽（mm） */
  minTraceWidthMm?: number;
  /** 最大线宽（mm） */
  maxTraceWidthMm?: number;
  /** 最小间距（mm） */
  minClearanceMm?: number;
  /** 差分对长度差（mm） */
  maxLengthMismatchMm?: number;
  /** 是否必须有 */
  required?: boolean;
  /** 数量约束 */
  minCount?: number;
  maxCount?: number;
  /** 自定义约束 */
  custom?: Record<string, number | string | boolean>;
}

/** 规则定义（JSON 可序列化） */
export interface RuleDefinition {
  /** 规则 ID（唯一） */
  ruleId: string;
  /** 规则名称 */
  name: string;
  /** 规则类别 */
  category: RuleCategory;
  /** 严重级别 */
  severity: Severity;
  /** 目标对象类型 */
  target: RuleTarget;
  /** 匹配条件 */
  condition: RuleCondition;
  /** 约束值 */
  constraint: RuleConstraint;
  /** 违规消息模板 */
  message: string;
  /** 修正建议 */
  fixHint?: string;
  /** 是否启用 */
  enabled?: boolean;
  /** 规则版本 */
  version?: string;
  /** 标签 */
  tags?: string[];
}

// ──────────────────────────────────────────────
// 规则检查结果
// ──────────────────────────────────────────────

/** 规则违规 */
export interface RuleViolation {
  /** 触发该违规的规则 ID */
  ruleId: string;
  /** 规则名称 */
  ruleName: string;
  /** 严重级别 */
  severity: Severity;
  /** 规则类别 */
  category: RuleCategory;
  /** 违规消息（已填充上下文） */
  message: string;
  /** 修正建议 */
  fixHint?: string;
  /** 违规位置（PCB 坐标，mm） */
  location?: { x: number; y: number; layer?: string };
  /** 相关对象（器件位号、网络名等） */
  targets?: string[];
  /** 测量值（如实际距离） */
  measuredValue?: number;
  /** 约束值（如要求距离） */
  expectedValue?: number;
  /** 单位 */
  unit?: string;
}

/** 规则检查报告 */
export interface RuleReport {
  /** 检查时间（ISO 字符串） */
  timestamp: string;
  /** 检查的规则总数 */
  totalRules: number;
  /** 执行的规则数 */
  executedRules: number;
  /** 违规列表 */
  violations: RuleViolation[];
  /** 按严重级别统计 */
  summary: Record<Severity, number>;
  /** 是否通过（P0 违规数为 0） */
  passed: boolean;
}

// ──────────────────────────────────────────────
// 专项检查工具标识
// 对应架构蓝图 7.7 节的 13 个专项检查
// ──────────────────────────────────────────────

export const SpecialCheckId = {
  DECOUPLING_CAPS: 'check_decoupling_caps',
  POWER_TRACE_WIDTH: 'check_power_trace_width',
  CRYSTAL_LAYOUT: 'check_crystal_layout',
  USB_DIFF_PAIR: 'check_usb_diff_pair',
  DIFF_PAIR_LENGTH_MATCH: 'check_diff_pair_length_match',
  I2C_PULLUPS: 'check_i2c_pullups',
  SPI_ROUTING: 'check_spi_routing',
  DCDC_HOT_LOOP: 'check_dcdc_hot_loop',
  SILKSCREEN_OVER_PAD: 'check_silkscreen_over_pad',
  COMPONENT_TO_BOARD_EDGE: 'check_component_to_board_edge',
  BOM_AVAILABILITY: 'check_bom_availability',
  TEST_POINTS: 'check_test_points',
  CONNECTOR_ORIENTATION: 'check_connector_orientation',
} as const;

export type SpecialCheckIdType =
  (typeof SpecialCheckId)[keyof typeof SpecialCheckId];

// ──────────────────────────────────────────────
// 评分
// ──────────────────────────────────────────────

/** 设计评分维度 */
export type ScoreDimension =
  | 'schematic_quality'    // 原理图质量
  | 'layout_quality'       // 布局质量
  | 'routing_quality'      // 布线质量
  | 'power_integrity'      // 电源完整性
  | 'manufacturability'    // 可制造性
  | 'bom_risk'             // BOM 风险
  | 'overall';             // 综合

/** 评分结果 */
export interface ScoreResult {
  /** 评分维度 */
  dimension: ScoreDimension;
  /** 分数（0-100） */
  score: number;
  /** 评分说明 */
  summary: string;
  /** 扣分项 */
  deductions?: Array<{
    reason: string;
    points: number;
    relatedViolations?: string[];
  }>;
}
