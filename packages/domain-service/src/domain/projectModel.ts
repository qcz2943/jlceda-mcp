/**
 * Project Model Builder — 分步获取完整工程数据，组装 ProjectModel
 *
 * 解决问题: getProjectSummary 只返回页面摘要（无 components/nets），
 * 但 Rule Engine 需要完整的 ProjectModel（含 components/nets/tracks）才能检查。
 *
 * 方案: 分步调用多个 Bridge 命令，组装完整 ProjectModel。
 */

import type {
  ProjectModel,
  SchematicPage,
  SchematicComponent,
  Net,
  PcbDocument,
  PcbComponent,
  PcbNet,
  PcbLayer,
  Track,
  Via,
  BomItem,
} from '@jlceda-mcp/shared';
import { BridgeCommand } from '@jlceda-mcp/shared';
import { inferCategory, type RawProjectSummary, type RawSchematicComponent, type RawNet, type RawPcbComponent } from '../adapters/jlcedaAdapter.js';
import type { BridgeServer } from '../bridge/bridgeServer.js';

export class ProjectModelBuilder {
  constructor(private bridge: BridgeServer) {}

  /** 分步获取完整工程数据，组装 ProjectModel */
  async build(): Promise<ProjectModel> {
    // 1. 获取工程摘要（页面列表 + PCB 基本信息）
    const summaryRes = await this.bridge.request<unknown, RawProjectSummary>(BridgeCommand.GET_PROJECT_SUMMARY);
    if (!summaryRes.ok || !summaryRes.data) {
      throw new Error(summaryRes.errors?.[0]?.message ?? '获取工程摘要失败');
    }
    const summary = summaryRes.data;

    // 2. 对每个原理图页面，获取 components 和 nets
    const schematics: SchematicPage[] = [];
    for (const page of summary.schematics ?? []) {
      const [componentsRes, netsRes] = await Promise.all([
        this.bridge.request(BridgeCommand.LIST_SCHEMATIC_COMPONENTS, { page: page.pageId }),
        this.bridge.request(BridgeCommand.LIST_SCHEMATIC_NETS, { page: page.pageId }),
      ]);

      schematics.push({
        pageId: page.pageId,
        name: page.name,
        index: page.index,
        components: componentsRes.ok ? (componentsRes.data as RawSchematicComponent[]).map(this.adaptSchComponent) : [],
        nets: netsRes.ok ? (netsRes.data as RawNet[]).map(this.adaptNet) : [],
      });
    }

    // 3. 获取 PCB 完整数据（如果有 PCB）
    let pcb: PcbDocument | undefined;
    if (summary.pcb) {
      pcb = await this.buildPcbDocument(summary.pcb.documentId, summary.pcb.name);
    }

    // 4. 获取 BOM（如果有）
    let bom: BomItem[] | undefined;
    const bomRes = await this.bridge.request(BridgeCommand.GENERATE_BOM);
    if (bomRes.ok && bomRes.data) {
      bom = bomRes.data as BomItem[];
    }

    return {
      projectId: summary.projectId,
      name: summary.name,
      type: summary.type as ProjectModel['type'],
      schematics,
      pcb,
      bom,
    };
  }

  /** 构建 PCB 文档（分步获取器件/网络/图层/走线/过孔） */
  private async buildPcbDocument(documentId: string, name: string): Promise<PcbDocument> {
    const [componentsRes, netsRes, layersRes, tracksRes, viasRes, outlineRes] = await Promise.all([
      this.bridge.request(BridgeCommand.LIST_PCB_COMPONENTS),
      this.bridge.request(BridgeCommand.LIST_PCB_NETS),
      this.bridge.request(BridgeCommand.LIST_PCB_LAYERS),
      this.bridge.request(BridgeCommand.LIST_PCB_TRACKS).catch(() => null),
      this.bridge.request(BridgeCommand.LIST_PCB_VIAS).catch(() => null),
      this.bridge.request(BridgeCommand.GET_BOARD_OUTLINE),
    ]);

    const components: PcbComponent[] = componentsRes.ok && componentsRes.data
      ? (componentsRes.data as RawPcbComponent[]).map(c => ({
          ref: c.ref,
          footprintId: c.footprintId,
          footprintName: c.footprintName,
          x: c.x,
          y: c.y,
          rotation: c.rotation,
          layer: c.layer === 'bottom' ? 'bottom' as const : 'top' as const,
          locked: c.locked ?? false,
          value: c.value,
          category: inferCategory({ ref: c.ref, value: c.value, footprintName: c.footprintName }),
        }))
      : [];

    const nets: PcbNet[] = netsRes.ok && netsRes.data
      ? (netsRes.data as Array<{ name: string; netClass?: string; traceWidth?: number }>).map(n => ({
          name: n.name,
          netClass: n.netClass,
          traceWidth: n.traceWidth,
        }))
      : [];

    const layers: PcbLayer[] = layersRes.ok && layersRes.data
      ? (layersRes.data as Array<{ id: string; name: string; type?: string; visible?: boolean; color?: string }>).map(l => ({
          id: l.id,
          name: l.name,
          type: 'documentation' as const, // 简化，后续完善
          visible: l.visible ?? true,
          color: l.color,
        }))
      : [];

    const tracks: Track[] | undefined = tracksRes?.ok && tracksRes.data
      ? (tracksRes.data as Array<{ startX: number; startY: number; endX: number; endY: number; width: number; layer: string; net?: string }>).map(t => ({
          start: { x: t.startX, y: t.startY },
          end: { x: t.endX, y: t.endY },
          width: t.width,
          layer: t.layer,
          net: t.net,
        }))
      : undefined;

    const vias: Via[] | undefined = viasRes?.ok && viasRes.data
      ? (viasRes.data as Array<{ x: number; y: number; outerDiameter: number; innerDiameter: number; net?: string; type?: string }>).map(v => ({
          x: v.x,
          y: v.y,
          outerDiameter: v.outerDiameter,
          innerDiameter: v.innerDiameter,
          net: v.net,
          type: (v.type === 'blind' ? 'blind' : v.type === 'buried' ? 'buried' : 'through') as Via['type'],
        }))
      : undefined;

    const outline = outlineRes.ok && outlineRes.data
      ? outlineRes.data as { vertices: Array<{ x: number; y: number }>; thickness?: number; layerCount?: number }
      : { vertices: [] };

    return {
      documentId,
      name,
      boardOutline: outline,
      components,
      nets,
      layers,
      tracks,
      vias,
    };
  }

  /** 转换原理图器件 */
  private adaptSchComponent(raw: RawSchematicComponent): SchematicComponent {
    return {
      ref: raw.ref,
      value: raw.value,
      category: inferCategory({ ref: raw.ref, value: raw.value, footprintName: raw.footprintName }),
      symbolId: raw.symbolId,
      footprintId: raw.footprintId,
      footprintName: raw.footprintName,
      pins: (raw.pins ?? []).map(p => ({
        number: p.number,
        name: p.name,
        type: (p.type ?? 'unspecified') as SchematicComponent['pins'][number]['type'],
        net: p.net,
        position: p.x != null && p.y != null ? { x: p.x, y: p.y } : undefined,
      })),
      attributes: raw.attributes ?? {},
      pageId: raw.pageId,
      position: raw.x != null && raw.y != null ? { x: raw.x, y: raw.y } : undefined,
      rotation: raw.rotation,
    };
  }

  /** 转换网络 */
  private adaptNet(raw: RawNet): Net {
    return {
      name: raw.name,
      connections: raw.connections ?? [],
      netClass: raw.netClass,
    };
  }
}
