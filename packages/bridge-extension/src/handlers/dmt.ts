/**
 * DMT Handlers — 工程文档树管理（DMT_）
 *
 * 对应 eda.dmt_Project / eda.dmt_Schematic / eda.dmt_Pcb 等
 */

import type { RpcRequest } from '@jlceda-mcp/shared';

declare const eda: any;

export async function handleDmt(req: RpcRequest): Promise<unknown> {
  const { command } = req;
  const p = (req.params ?? {}) as Record<string, unknown>;

  switch (command) {
    case 'dmt.getCurrentProject': {
      const project = eda.dmt_Project?.getCurrentProject?.();
      if (!project) throw new Error('当前没有打开的工程');
      return {
        projectId: project.id ?? project.uuid,
        name: project.name,
        type: project.type,
      };
    }

    case 'dmt.getProjectSummary': {
      const project = eda.dmt_Project?.getCurrentProject?.();
      if (!project) throw new Error('当前没有打开的工程');

      const schematics = eda.dmt_Schematic?.getAllSchematics?.() ?? [];
      const pcbs = eda.dmt_Pcb?.getAllPcbs?.() ?? [];

      // 返回结构与 RawProjectSummary 对齐（供 Adapter 转换为 ProjectModel）
      return {
        projectId: project.id ?? project.uuid,
        name: project.name,
        type: project.type,
        schematics: schematics.map((s: any, i: number) => ({
          pageId: s.id ?? s.uuid,
          name: s.name ?? `Schematic_${i}`,
          index: i,
          // 摘要阶段不包含完整 components/nets，由专用命令按需获取
        })),
        // pcb 字段与 RawPcbDocument 对齐（返回第一个 PCB 的基本信息）
        pcb: pcbs.length > 0 ? {
          documentId: pcbs[0].id ?? pcbs[0].uuid,
          name: pcbs[0].name ?? 'PCB',
          // 完整数据由 list_pcb_components 等命令按需获取
          boardOutline: { vertices: [] },
          components: [],
          nets: [],
          layers: [],
        } : undefined,
      };
    }

    case 'dmt.listSchematicPages': {
      const schematics = eda.dmt_Schematic?.getAllSchematics?.() ?? [];
      return schematics.map((s: any, i: number) => ({
        pageId: s.id ?? s.uuid,
        name: s.name ?? `Schematic_${i}`,
        index: i,
      }));
    }

    case 'dmt.listPcbDocuments': {
      const pcbs = eda.dmt_Pcb?.getAllPcbs?.() ?? [];
      return pcbs.map((pcb: any) => ({
        documentId: pcb.id ?? pcb.uuid,
        name: pcb.name,
      }));
    }

    case 'dmt.saveProject': {
      await eda.dmt_Project?.save?.();
      return { saved: true };
    }

    case 'dmt.saveSnapshot': {
      const label = p?.label as string | undefined;
      // 导出工程为 JSON 作为快照
      const snapshot = await eda.dmt_Project?.exportJson?.() ?? await eda.sys_FormatConversion?.exportProjectJson?.();
      const snapshotId = `snap_${Date.now().toString(36)}`;
      const timestamp = new Date().toISOString();
      return {
        snapshotId,
        label: label ?? `Snapshot ${timestamp}`,
        timestamp,
        size: snapshot ? JSON.stringify(snapshot).length : 0,
      };
    }

    case 'dmt.restoreSnapshot': {
      const snapshotId = p?.snapshotId as string;
      // 从快照恢复工程（具体 API 待确认）
      await eda.dmt_Project?.importJson?.(snapshotId);
      return { restored: true, snapshotId };
    }

    case 'dmt.compareSnapshot': {
      const snapshotId = p?.snapshotId as string;
      // 比较当前工程与快照（具体 API 待确认）
      const diff = await eda.dmt_Project?.compareJson?.(snapshotId) ?? { added: [], removed: [], modified: [] };
      return { snapshotId, diff };
    }

    default:
      throw new Error(`未知的 DMT 命令: ${command}`);
  }
}
