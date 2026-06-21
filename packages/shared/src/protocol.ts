/**
 * 跨进程通信协议定义
 *
 * 通信链路:
 *   MCP Server ──RPC──→ Domain Service ──WebSocket──→ Bridge Extension
 *
 * 三方共享同一套消息格式与命令枚举，保证端到端类型安全。
 */

// ──────────────────────────────────────────────
// 通用 JSON-RPC 消息格式
// ──────────────────────────────────────────────

/** 请求消息（MCP Server → Domain Service → Bridge Extension） */
export interface RpcRequest<P = unknown> {
  /** 请求 ID，用于匹配响应 */
  id: string;
  /** 要执行的命令名，对应 BridgeCommand 或 DomainCommand */
  command: string;
  /** 命令参数 */
  params?: P;
  /** 是否仅预演（不实际执行写操作） */
  dry_run?: boolean;
}

/** 响应消息 */
export interface RpcResponse<T = unknown> {
  /** 对应请求的 ID */
  id: string;
  /** 是否成功 */
  ok: boolean;
  /** 成功时的返回数据 */
  data?: T;
  /** 非致命警告列表 */
  warnings?: string[];
  /** 失败时的错误列表 */
  errors?: RpcError[];
}

/** 结构化错误 */
export interface RpcError {
  /** 错误码 */
  code: RpcErrorCode;
  /** 错误消息 */
  message: string;
  /** 附加数据（如堆栈、上下文） */
  detail?: unknown;
}

/** 错误码枚举 */
export enum RpcErrorCode {
  /** 命令不存在或未注册 */
  METHOD_NOT_FOUND = -32601,
  /** 参数校验失败 */
  INVALID_PARAMS = -32602,
  /** 内部错误 */
  INTERNAL_ERROR = -32603,
  /** Bridge 未连接（编辑器未打开或扩展未加载） */
  BRIDGE_NOT_CONNECTED = -32001,
  /** 编辑器上下文不满足（如 SCH_* 命令在 PCB 激活时调用） */
  INVALID_EDITOR_CONTEXT = -32002,
  /** 操作被权限系统拒绝 */
  PERMISSION_DENIED = -32003,
  /** 操作需要用户确认 */
  CONFIRMATION_REQUIRED = -32004,
  /** 操作超时 */
  TIMEOUT = -32005,
  /** 扩展 API 执行出错 */
  EDA_API_ERROR = -32006,
}

// ──────────────────────────────────────────────
// Bridge Extension 命令枚举
// Domain Service → Bridge Extension 的命令
// 这些命令直接映射到 eda.* 扩展 API
// ──────────────────────────────────────────────

export const BridgeCommand = {
  // ── 工程管理（DMT_）──
  GET_CURRENT_PROJECT: 'dmt.getCurrentProject',
  GET_PROJECT_SUMMARY: 'dmt.getProjectSummary',
  LIST_SCHEMATIC_PAGES: 'dmt.listSchematicPages',
  LIST_PCB_DOCUMENTS: 'dmt.listPcbDocuments',

  // ── 工程快照（snapshot）──
  SAVE_SNAPSHOT: 'dmt.saveSnapshot',
  RESTORE_SNAPSHOT: 'dmt.restoreSnapshot',
  COMPARE_SNAPSHOT: 'dmt.compareSnapshot',

  // ── 原理图读取（SCH_）──
  LIST_SCHEMATIC_COMPONENTS: 'sch.listComponents',
  GET_SCHEMATIC_COMPONENT: 'sch.getComponent',
  LIST_SCHEMATIC_NETS: 'sch.listNets',
  GET_NET_CONNECTIONS: 'sch.getNetConnections',
  FIND_UNCONNECTED_PINS: 'sch.findUnconnectedPins',
  GET_COMPONENT_PINS: 'sch.getComponentPins',
  GET_COMPONENT_ATTRIBUTES: 'sch.getComponentAttributes',

  // ── PCB 读取（PCB_）──
  LIST_PCB_COMPONENTS: 'pcb.listComponents',
  GET_PCB_COMPONENT: 'pcb.getComponent',
  LIST_PCB_NETS: 'pcb.listNets',
  GET_PCB_NET: 'pcb.getNet',
  LIST_PCB_TRACKS: 'pcb.listTracks',
  LIST_PCB_VIAS: 'pcb.listVias',
  LIST_PCB_LAYERS: 'pcb.listLayers',
  GET_BOARD_OUTLINE: 'pcb.getBoardOutline',
  GET_DESIGN_RULES: 'pcb.getDesignRules',
  GET_COMPONENT_POSITION: 'pcb.getComponentPosition',
  MEASURE_DISTANCE: 'pcb.measureDistance',

  // ── ERC / DRC（SCH_Drc / PCB_Drc）──
  RUN_ERC: 'sch.runErc',
  GET_ERC_RESULT: 'sch.getErcResult',
  RUN_DRC: 'pcb.runDrc',
  GET_DRC_RESULT: 'pcb.getDrcResult',

  // ── 制造数据（SCH_ManufactureData / PCB_ManufactureData）──
  GENERATE_BOM: 'sch.generateBom',
  EXPORT_GERBER: 'pcb.exportGerber',
  EXPORT_PICK_PLACE: 'pcb.exportPickPlace',
  EXPORT_SCH_PDF: 'sch.exportPdf',
  EXPORT_PCB_PDF: 'pcb.exportPdf',

  // ── 器件库（LIB_）──
  SEARCH_DEVICE: 'lib.searchDevice',
  GET_DEVICE_DETAIL: 'lib.getDeviceDetail',

  // ── 工程快照 ──
  SAVE_PROJECT: 'dmt.saveProject',

  // ── 原理图写入（SCH_，阶段二）──
  ADD_SCHEMATIC_COMPONENT: 'sch.addComponent',
  REMOVE_SCHEMATIC_COMPONENT: 'sch.removeComponent',
  SET_COMPONENT_VALUE: 'sch.setValue',
  SET_COMPONENT_DESIGNATOR: 'sch.setDesignator',
  SET_COMPONENT_FOOTPRINT: 'sch.setFootprint',
  CONNECT_PINS: 'sch.connectPins',
  CREATE_NET_LABEL: 'sch.createNetLabel',
  ADD_POWER_PORT: 'sch.addPowerPort',
  ADD_GROUND_PORT: 'sch.addGroundPort',
  ADD_DECOUPLING_CAPACITOR: 'sch.addDecouplingCapacitor',
  ADD_PULLUP_RESISTOR: 'sch.addPullupResistor',
  ADD_TEST_POINT: 'sch.addTestPoint',

  // ── PCB 写入（PCB_，阶段二）──
  SET_BOARD_OUTLINE: 'pcb.setBoardOutline',
  PLACE_COMPONENT: 'pcb.placeComponent',
  ROTATE_COMPONENT: 'pcb.rotateComponent',
  MOVE_COMPONENT: 'pcb.moveComponent',
  LOCK_COMPONENT: 'pcb.lockComponent',
  UNLOCK_COMPONENT: 'pcb.unlockComponent',
  ROUTE_NET_SEGMENT: 'pcb.routeNetSegment',
  SET_NET_TRACE_WIDTH: 'pcb.setNetTraceWidth',
  ADD_VIA: 'pcb.addVia',
  ADD_COPPER_POUR: 'pcb.addCopperPour',
  REPOUR_COPPER: 'pcb.repourCopper',
  ADD_MOUNTING_HOLE: 'pcb.addMountingHole',
  ADD_SILKSCREEN_TEXT: 'pcb.addSilkscreenText',
} as const;

export type BridgeCommandType = (typeof BridgeCommand)[keyof typeof BridgeCommand];

// ──────────────────────────────────────────────
// 连接状态
// ──────────────────────────────────────────────

/** Bridge 连接状态 */
export type BridgeConnectionState =
  | 'disconnected'  // 未连接
  | 'connecting'    // 连接中
  | 'connected'     // 已连接
  | 'error';        // 连接出错

/** Bridge 状态通知（Bridge → Domain Service） */
export interface BridgeStatusNotification {
  type: 'bridge.status';
  state: BridgeConnectionState;
  /** 编辑器信息 */
  editorInfo?: {
    version?: string;
    /** 当前激活的编辑器类型 */
    activeEditor?: 'home' | 'schematic' | 'pcb' | 'panel';
    /** 当前工程 ID */
    projectId?: string;
  };
}

// ──────────────────────────────────────────────
// 工具函数
// ──────────────────────────────────────────────

/** 构造成功响应 */
export function okResponse<T>(id: string, data: T, warnings?: string[]): RpcResponse<T> {
  return { id, ok: true, data, warnings };
}

/** 构造失败响应 */
export function errorResponse(id: string, errors: RpcError[]): RpcResponse {
  return { id, ok: false, errors };
}

/** 构造单个错误 */
export function rpcError(code: RpcErrorCode, message: string, detail?: unknown): RpcError {
  return { code, message, detail };
}

/** 生成请求 ID */
export function generateRequestId(): string {
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
