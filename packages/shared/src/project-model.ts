/**
 * Project Model — 统一工程数据模型
 *
 * 屏蔽嘉立创 EDA 底层对象（SCH_PrimitiveComponent / PCB_PrimitiveComponent 等）的复杂度，
 * 为 Rule Engine 和 MCP Tools 提供稳定、标准化的数据结构。
 *
 * 数据流: EDA API Object → Adapter → Project Model → Rule Engine / MCP Tools / AI
 */

// ──────────────────────────────────────────────
// 工程级
// ──────────────────────────────────────────────

/** 工程模型（顶层） */
export interface ProjectModel {
  /** 工程唯一 ID */
  projectId: string;
  /** 工程名称 */
  name: string;
  /** 工程类型 */
  type?: ProjectType;
  /** 原理图页面列表 */
  schematics: SchematicPage[];
  /** PCB 文档（通常一个工程一个 PCB） */
  pcb?: PcbDocument;
  /** BOM 列表 */
  bom?: BomItem[];
  /** 设计规则集 */
  rules?: DesignRuleSet;
  /** 工程元数据 */
  meta?: ProjectMeta;
}

/** 工程类型 */
export type ProjectType = 'pcb' | 'schematic-only' | 'panel';

/** 工程元数据 */
export interface ProjectMeta {
  /** 创建时间（ISO 字符串） */
  createdAt?: string;
  /** 最后修改时间 */
  updatedAt?: string;
  /** 作者 */
  author?: string;
  /** 版本 */
  version?: string;
  /** 板子尺寸（mm） */
  boardSize?: { width: number; height: number };
  /** 层数 */
  layerCount?: number;
}

// ──────────────────────────────────────────────
// 原理图
// ──────────────────────────────────────────────

/** 原理图页面 */
export interface SchematicPage {
  /** 页面 ID */
  pageId: string;
  /** 页面名称 */
  name: string;
  /** 页面索引 */
  index: number;
  /** 该页的器件列表 */
  components: SchematicComponent[];
  /** 该页的网络列表 */
  nets: Net[];
  /** 图纸尺寸 */
  documentSize?: { width: number; height: number };
}

/** 原理图器件 */
export interface SchematicComponent {
  /** 位号（如 R1, U1, C3） */
  ref: string;
  /** 值（如 10k, 100nF, STM32F103C8T6） */
  value: string;
  /** 器件类型分类 */
  category?: ComponentCategory;
  /** 符号 ID（嘉立创 EDA 内部） */
  symbolId?: string;
  /** 封装 ID */
  footprintId?: string;
  /** 封装名称 */
  footprintName?: string;
  /** 引脚列表 */
  pins: Pin[];
  /** 自定义属性 */
  attributes: Record<string, string>;
  /** 所属页面 ID */
  pageId?: string;
  /** 坐标（原理图坐标，mil） */
  position?: { x: number; y: number };
  /** 旋转角度 */
  rotation?: number;
}

/** 器件分类 */
export type ComponentCategory =
  | 'resistor'
  | 'capacitor'
  | 'inductor'
  | 'diode'
  | 'led'
  | 'transistor'
  | 'ic'
  | 'connector'
  | 'switch'
  | 'crystal'
  | 'power'
  | 'protection'
  | 'mechanical'
  | 'testpoint'
  | 'other';

/** 引脚 */
export interface Pin {
  /** 引脚编号（如 1, 2, A1） */
  number: string;
  /** 引脚名称（如 VCC, GND, RX） */
  name: string;
  /** 引脚类型 */
  type: PinType;
  /** 引脚所属网络名（未连接则为 undefined） */
  net?: string;
  /** 坐标（相对器件原点） */
  position?: { x: number; y: number };
}

/** 引脚电气类型 */
export type PinType =
  | 'power'        // 电源
  | 'ground'       // 地
  | 'input'        // 输入
  | 'output'       // 输出
  | 'bidirectional'// 双向
  | 'passive'      // 无源
  | 'unspecified'; // 未指定

// ──────────────────────────────────────────────
// 网络
// ──────────────────────────────────────────────

/** 网络 */
export interface Net {
  /** 网络名称 */
  name: string;
  /** 连接列表 */
  connections: NetConnection[];
  /** 所属网络类 */
  netClass?: string;
  /** 是否差分对的一部分 */
  differentialPair?: { pairName: string; polarity: 'positive' | 'negative' };
}

/** 网络连接点 */
export interface NetConnection {
  /** 器件位号 */
  ref: string;
  /** 引脚编号 */
  pin: string;
  /** 页面 ID */
  pageId?: string;
}

// ──────────────────────────────────────────────
// PCB
// ──────────────────────────────────────────────

/** PCB 文档 */
export interface PcbDocument {
  /** 文档 ID */
  documentId: string;
  /** 板子名称 */
  name: string;
  /** 板框 */
  boardOutline: BoardOutline;
  /** PCB 器件列表 */
  components: PcbComponent[];
  /** PCB 网络列表 */
  nets: PcbNet[];
  /** 图层列表 */
  layers: PcbLayer[];
  /** 过孔列表 */
  vias?: Via[];
  /** 走线列表 */
  tracks?: Track[];
  /** 覆铜列表 */
  copperPours?: CopperPour[];
  /** 设计规则 */
  designRules?: PcbDesignRules;
}

/** 板框 */
export interface BoardOutline {
  /** 顶点列表（mm，闭合多边形） */
  vertices: Array<{ x: number; y: number }>;
  /** 板厚（mm） */
  thickness?: number;
  /** 板层数 */
  layerCount?: number;
}

/** PCB 器件 */
export interface PcbComponent {
  /** 位号 */
  ref: string;
  /** 封装 ID */
  footprintId: string;
  /** 封装名称 */
  footprintName?: string;
  /** 中心坐标（mm） */
  x: number;
  y: number;
  /** 旋转角度（度） */
  rotation: number;
  /** 所在层 */
  layer: 'top' | 'bottom';
  /** 是否锁定 */
  locked: boolean;
  /** 值 */
  value?: string;
  /** 器件分类（与原理图器件对应） */
  category?: ComponentCategory;
  /** 焊盘列表 */
  pads?: Pad[];
}

/** 焊盘 */
export interface Pad {
  /** 焊盘编号 */
  number: string;
  /** 网络名 */
  net?: string;
  /** 坐标（mm，相对器件原点） */
  x: number;
  y: number;
  /** 焊盘形状 */
  shape: 'circle' | 'rect' | 'oval' | 'octagon';
  /** 焊盘尺寸（mm） */
  width: number;
  height: number;
  /** 焊盘类型 */
  type: 'tht' | 'smd';
  /** 所在层 */
  layer: 'top' | 'bottom' | 'all';
}

/** PCB 网络 */
export interface PcbNet {
  /** 网络名称 */
  name: string;
  /** 网络类 */
  netClass?: string;
  /** 走线宽度（mm） */
  traceWidth?: number;
  /** 是否差分对 */
  differentialPair?: { pairName: string; polarity: 'positive' | 'negative' };
}

/** PCB 图层 */
export interface PcbLayer {
  /** 层 ID */
  id: string;
  /** 层名称 */
  name: string;
  /** 层类型 */
  type: LayerType;
  /** 是否可见 */
  visible: boolean;
  /** 颜色 */
  color?: string;
}

/** 图层类型 */
export type LayerType =
  | 'top-copper'
  | 'inner-copper'
  | 'bottom-copper'
  | 'top-silkscreen'
  | 'bottom-silkscreen'
  | 'top-solder-mask'
  | 'bottom-solder-mask'
  | 'board-outline'
  | 'drill'
  | 'documentation';

/** 过孔 */
export interface Via {
  /** 坐标（mm） */
  x: number;
  y: number;
  /** 外径（mm） */
  outerDiameter: number;
  /** 内径（mm） */
  innerDiameter: number;
  /** 所属网络 */
  net?: string;
  /** 过孔类型 */
  type: 'through' | 'blind' | 'buried';
}

/** 走线 */
export interface Track {
  /** 起点坐标（mm） */
  start: { x: number; y: number };
  /** 终点坐标（mm） */
  end: { x: number; y: number };
  /** 线宽（mm） */
  width: number;
  /** 所在层 */
  layer: string;
  /** 所属网络 */
  net?: string;
}

/** 覆铜 */
export interface CopperPour {
  /** 名称/ID */
  id: string;
  /** 所属网络 */
  net?: string;
  /** 所在层 */
  layer: string;
  /** 是否已灌注 */
  poured: boolean;
  /** 边界顶点 */
  outline: Array<{ x: number; y: number }>;
}

/** PCB 设计规则 */
export interface PcbDesignRules {
  /** 最小线宽（mm） */
  minTraceWidth?: number;
  /** 最小间距（mm） */
  minClearance?: number;
  /** 最小过孔外径（mm） */
  minViaDiameter?: number;
  /** 最小过孔内径（mm） */
  minViaDrill?: number;
  /** 默认线宽（mm） */
  defaultTraceWidth?: number;
  /** 默认间距（mm） */
  defaultClearance?: number;
}

// ──────────────────────────────────────────────
// BOM
// ──────────────────────────────────────────────

/** BOM 条目 */
export interface BomItem {
  /** 位号列表 */
  refs: string[];
  /** 值 */
  value: string;
  /** 封装 */
  footprint: string;
  /** 数量 */
  quantity: number;
  /** 器件分类 */
  category?: ComponentCategory;
  /** 嘉立创物料 LCSC 编号 */
  lcscPart?: string;
  /** 是否库存充足 */
  inStock?: boolean;
  /** 描述 */
  description?: string;
}

// ──────────────────────────────────────────────
// 设计规则集
// ──────────────────────────────────────────────

/** 设计规则集 */
export interface DesignRuleSet {
  /** 规则列表 */
  rules: DesignRule[];
  /** 规则集名称 */
  name?: string;
  /** 来源（如 jlcpcb-basic / custom） */
  source?: string;
}

/** 单条设计规则 */
export interface DesignRule {
  /** 规则 ID */
  ruleId: string;
  /** 规则名称 */
  name: string;
  /** 规则类别 */
  category: string;
  /** 约束值 */
  constraint: Record<string, number | string | boolean>;
}
