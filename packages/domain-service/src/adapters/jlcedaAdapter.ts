/**
 * JLCEDA Adapter — 嘉立创 EDA 原始对象 → Project Model 转换层
 *
 * 屏蔽底层 EDA 对象（SCH_PrimitiveComponent / PCB_PrimitiveComponent / DMT_Project 等）的结构差异，
 * 为 Rule Engine 和 MCP Tools 提供统一的 ProjectModel。
 *
 * 注意: 原始 EDA 对象的具体字段结构由 Bridge Extension 返回，本层做字段映射与归一化。
 *       阶段一先覆盖核心字段，后续随 Bridge handler 完善而增量扩展。
 */

import type {
  ProjectModel,
  SchematicPage,
  SchematicComponent,
  ComponentCategory,
  Pin,
  PinType,
  Net,
  PcbDocument,
  PcbComponent,
  PcbLayer,
  LayerType,
  BomItem,
} from '@jlceda-mcp/shared';

/** Bridge Extension 返回的原始工程摘要 */
export interface RawProjectSummary {
  projectId: string;
  name: string;
  type?: string;
  schematics?: RawSchematicPage[];
  pcb?: RawPcbDocument;
  bom?: RawBomItem[];
}

export interface RawSchematicPage {
  pageId: string;
  name: string;
  index: number;
  components?: RawSchematicComponent[];
  nets?: RawNet[];
}

export interface RawSchematicComponent {
  ref: string;
  value: string;
  symbolId?: string;
  footprintId?: string;
  footprintName?: string;
  pins?: RawPin[];
  attributes?: Record<string, string>;
  pageId?: string;
  x?: number;
  y?: number;
  rotation?: number;
}

export interface RawPin {
  number: string;
  name: string;
  type?: string;
  net?: string;
  x?: number;
  y?: number;
}

export interface RawNet {
  name: string;
  connections?: Array<{ ref: string; pin: string; pageId?: string }>;
  netClass?: string;
}

export interface RawPcbDocument {
  documentId: string;
  name: string;
  boardOutline?: { vertices: Array<{ x: number; y: number }>; thickness?: number; layerCount?: number };
  components?: RawPcbComponent[];
  nets?: Array<{ name: string; netClass?: string; traceWidth?: number }>;
  layers?: RawPcbLayer[];
}

export interface RawPcbComponent {
  ref: string;
  footprintId: string;
  footprintName?: string;
  x: number;
  y: number;
  rotation: number;
  layer?: string;
  locked?: boolean;
  value?: string;
}

export interface RawPcbLayer {
  id: string;
  name: string;
  type?: string;
  visible?: boolean;
  color?: string;
}

export interface RawBomItem {
  refs: string[];
  value: string;
  footprint: string;
  quantity: number;
  lcscPart?: string;
  description?: string;
}

// ── 转换函数 ──

/** 将原始工程摘要转换为 ProjectModel */
export function adaptProjectModel(raw: RawProjectSummary): ProjectModel {
  return {
    projectId: raw.projectId,
    name: raw.name,
    type: adaptProjectType(raw.type),
    schematics: (raw.schematics ?? []).map(adaptSchematicPage),
    pcb: raw.pcb ? adaptPcbDocument(raw.pcb) : undefined,
    bom: raw.bom?.map(adaptBomItem),
  };
}

function adaptProjectType(type?: string): ProjectModel['type'] {
  if (!type) return undefined;
  const t = type.toLowerCase();
  if (t.includes('schematic')) return 'schematic-only';
  if (t.includes('panel')) return 'panel';
  return 'pcb';
}

function adaptSchematicPage(raw: RawSchematicPage): SchematicPage {
  return {
    pageId: raw.pageId,
    name: raw.name,
    index: raw.index,
    components: (raw.components ?? []).map(adaptSchematicComponent),
    nets: (raw.nets ?? []).map(adaptNet),
  };
}

function adaptSchematicComponent(raw: RawSchematicComponent): SchematicComponent {
  return {
    ref: raw.ref,
    value: raw.value,
    category: inferCategory(raw),
    symbolId: raw.symbolId,
    footprintId: raw.footprintId,
    footprintName: raw.footprintName,
    pins: (raw.pins ?? []).map(adaptPin),
    attributes: raw.attributes ?? {},
    pageId: raw.pageId,
    position: raw.x != null && raw.y != null ? { x: raw.x, y: raw.y } : undefined,
    rotation: raw.rotation,
  };
}

function adaptPin(raw: RawPin): Pin {
  return {
    number: raw.number,
    name: raw.name,
    type: adaptPinType(raw.type),
    net: raw.net,
    position: raw.x != null && raw.y != null ? { x: raw.x, y: raw.y } : undefined,
  };
}

function adaptPinType(type?: string): PinType {
  if (!type) return 'unspecified';
  const t = type.toLowerCase();
  if (t.includes('power') || t.includes('vcc') || t.includes('vdd')) return 'power';
  if (t.includes('gnd') || t.includes('ground') || t.includes('vss')) return 'ground';
  if (t.includes('input') || t.includes('in')) return 'input';
  if (t.includes('output') || t.includes('out')) return 'output';
  if (t.includes('bidir') || t.includes('io')) return 'bidirectional';
  if (t.includes('passive')) return 'passive';
  return 'unspecified';
}

function adaptNet(raw: RawNet): Net {
  return {
    name: raw.name,
    connections: raw.connections ?? [],
    netClass: raw.netClass,
  };
}

function adaptPcbDocument(raw: RawPcbDocument): PcbDocument {
  return {
    documentId: raw.documentId,
    name: raw.name,
    boardOutline: raw.boardOutline ?? { vertices: [] },
    components: (raw.components ?? []).map(adaptPcbComponent),
    nets: (raw.nets ?? []).map(n => ({ name: n.name, netClass: n.netClass, traceWidth: n.traceWidth })),
    layers: (raw.layers ?? []).map(adaptPcbLayer),
  };
}

function adaptPcbComponent(raw: RawPcbComponent): PcbComponent {
  return {
    ref: raw.ref,
    footprintId: raw.footprintId,
    footprintName: raw.footprintName,
    x: raw.x,
    y: raw.y,
    rotation: raw.rotation,
    layer: raw.layer === 'bottom' ? 'bottom' : 'top',
    locked: raw.locked ?? false,
    value: raw.value,
  };
}

function adaptPcbLayer(raw: RawPcbLayer): PcbLayer {
  return {
    id: raw.id,
    name: raw.name,
    type: adaptLayerType(raw.type, raw.id),
    visible: raw.visible ?? true,
    color: raw.color,
  };
}

function adaptLayerType(type?: string, id?: string): LayerType {
  const s = (type ?? id ?? '').toLowerCase();
  if (s.includes('top') && s.includes('copper')) return 'top-copper';
  if (s.includes('bottom') && s.includes('copper')) return 'bottom-copper';
  if (s.includes('inner')) return 'inner-copper';
  if (s.includes('silk') && s.includes('top')) return 'top-silkscreen';
  if (s.includes('silk')) return 'bottom-silkscreen';
  if (s.includes('solder') && s.includes('top')) return 'top-solder-mask';
  if (s.includes('solder')) return 'bottom-solder-mask';
  if (s.includes('outline') || s.includes('board')) return 'board-outline';
  if (s.includes('drill')) return 'drill';
  return 'documentation';
}

function adaptBomItem(raw: RawBomItem): BomItem {
  return {
    refs: raw.refs,
    value: raw.value,
    footprint: raw.footprint,
    quantity: raw.quantity,
    lcscPart: raw.lcscPart,
    description: raw.description,
  };
}

/** 根据位号/值推断器件分类 */
export function inferCategory(raw: { ref: string; value?: string; footprintName?: string }): ComponentCategory {
  const ref = raw.ref.toUpperCase();
  // 按位号前缀推断
  if (/^R\d/.test(ref)) return 'resistor';
  if (/^C\d/.test(ref)) return 'capacitor';
  if (/^L\d/.test(ref)) return 'inductor';
  if (/^D\d/.test(ref)) return 'diode';
  if (/^LED\d?/.test(ref)) return 'led';
  if (/^Q\d/.test(ref)) return 'transistor';
  if (/^U\d/.test(ref)) return 'ic';
  if (/^J\d|^CN\d|^P\d/.test(ref)) return 'connector';
  if (/^SW\d|^K\d/.test(ref)) return 'switch';
  if (/^Y\d|^X\d/.test(ref)) return 'crystal';
  if (/^TP\d|^T\d/.test(ref)) return 'testpoint';
  if (/^F\d/.test(ref)) return 'protection';
  if (/^MH\d/.test(ref)) return 'mechanical';
  return 'other';
}
