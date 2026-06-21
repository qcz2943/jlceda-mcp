/**
 * PCB Handlers — PCB（PCB_）
 *
 * 对应 eda.pcb_PrimitiveComponent / eda.pcb_Net / eda.pcb_Drc / eda.pcb_Layer 等
 */

import type { RpcRequest } from '@jlceda-mcp/shared';

declare const eda: any;

export async function handlePcb(req: RpcRequest): Promise<unknown> {
  const { command, params } = req;
  const p = (params ?? {}) as Record<string, unknown>;

  switch (command) {
    case 'pcb.listComponents': {
      const components = eda.pcb_PrimitiveComponent?.getAll?.() ?? [];
      return components.map((comp: any) => ({
        ref: comp.ref ?? comp.designator,
        footprintId: comp.footprintId,
        footprintName: comp.footprintName,
        x: comp.x,
        y: comp.y,
        rotation: comp.rotation,
        layer: comp.layer,
        locked: comp.locked ?? false,
        value: comp.value,
      }));
    }

    case 'pcb.getComponent': {
      const ref = p.ref as string;
      const comp = eda.pcb_PrimitiveComponent?.getByRef?.(ref);
      if (!comp) throw new Error(`未找到 PCB 器件: ${ref}`);
      return {
        ref: comp.ref ?? comp.designator,
        footprintId: comp.footprintId,
        footprintName: comp.footprintName,
        x: comp.x,
        y: comp.y,
        rotation: comp.rotation,
        layer: comp.layer,
        locked: comp.locked ?? false,
      };
    }

    case 'pcb.getComponentPosition': {
      const ref = p.ref as string;
      const comp = eda.pcb_PrimitiveComponent?.getByRef?.(ref);
      if (!comp) throw new Error(`未找到 PCB 器件: ${ref}`);
      return {
        ref: comp.ref ?? comp.designator,
        x: comp.x,
        y: comp.y,
        rotation: comp.rotation,
        layer: comp.layer,
        locked: comp.locked ?? false,
      };
    }

    case 'pcb.listNets': {
      const nets = eda.pcb_Net?.getAll?.() ?? [];
      return nets.map((net: any) => ({
        name: net.name,
        netClass: net.netClass,
        traceWidth: net.traceWidth,
      }));
    }

    case 'pcb.getNet': {
      const name = p.name as string;
      const net = eda.pcb_Net?.getByName?.(name);
      if (!net) throw new Error(`未找到网络: ${name}`);
      return {
        name: net.name,
        netClass: net.netClass,
        traceWidth: net.traceWidth,
      };
    }

    case 'pcb.listTracks': {
      const tracks = eda.pcb_PrimitiveLine?.getAll?.() ?? eda.pcb_PrimitivePolyline?.getAll?.() ?? [];
      return tracks.map((t: any) => ({
        start: { x: t.x1 ?? t.startX, y: t.y1 ?? t.startY },
        end: { x: t.x2 ?? t.endX, y: t.y2 ?? t.endY },
        width: t.width,
        layer: t.layer,
        net: t.net,
      }));
    }

    case 'pcb.listVias': {
      const vias = eda.pcb_PrimitiveVia?.getAll?.() ?? [];
      return vias.map((v: any) => ({
        x: v.x,
        y: v.y,
        outerDiameter: v.outerDiameter ?? v.diameter,
        innerDiameter: v.innerDiameter ?? v.drill,
        net: v.net,
        type: v.type ?? 'through',
      }));
    }

    case 'pcb.listLayers': {
      const layers = eda.pcb_Layer?.getAll?.() ?? [];
      return layers.map((l: any) => ({
        id: l.id,
        name: l.name,
        type: l.type,
        visible: l.visible ?? true,
        color: l.color,
      }));
    }

    case 'pcb.getBoardOutline': {
      const outline = eda.pcb_Document?.getBoardOutline?.();
      return outline ?? { vertices: [] };
    }

    case 'pcb.getDesignRules': {
      const rules = eda.pcb_Document?.getDesignRules?.();
      return rules ?? {};
    }

    case 'pcb.measureDistance': {
      const x1 = p.x1 as number;
      const y1 = p.y1 as number;
      const x2 = p.x2 as number;
      const y2 = p.y2 as number;
      const dx = x2 - x1;
      const dy = y2 - y1;
      return {
        distance: Math.sqrt(dx * dx + dy * dy),
        unit: 'mm',
      };
    }

    case 'pcb.runDrc': {
      const result = await eda.pcb_Drc?.run?.();
      return { run: true, result };
    }

    case 'pcb.getDrcResult': {
      const result = eda.pcb_Drc?.getLatestResult?.();
      return result ?? { errors: [], warnings: [] };
    }

    case 'pcb.exportGerber': {
      const outputDir = p.outputDir as string;
      await eda.pcb_ManufactureData?.exportGerber?.(outputDir);
      return { exported: true, dir: outputDir };
    }

    case 'pcb.exportPickPlace': {
      const outputDir = p.outputDir as string;
      await eda.pcb_ManufactureData?.exportPickPlace?.(outputDir);
      return { exported: true, dir: outputDir };
    }

    case 'pcb.exportPdf': {
      const outputPath = p.outputPath as string;
      await eda.pcb_Document?.exportPdf?.(outputPath);
      return { exported: true, path: outputPath };
    }

    // ── 写入操作（阶段二）──
    case 'pcb.placeComponent': {
      const footprintId = p.footprintId as string;
      const x = p.x as number;
      const y = p.y as number;
      const rotation = (p.rotation as number) ?? 0;
      const layer = (p.layer as string) ?? 'top';
      const result = await eda.pcb_PrimitiveComponent?.place?.({ footprintId, x, y, rotation, layer });
      return { placed: true, footprintId, x, y, rotation, layer, ref: result?.ref ?? result?.designator };
    }

    case 'pcb.moveComponent': {
      const ref = p.ref as string;
      const x = p.x as number;
      const y = p.y as number;
      await eda.pcb_PrimitiveComponent?.move?.({ ref, x, y });
      return { moved: true, ref, x, y };
    }

    case 'pcb.rotateComponent': {
      const ref = p.ref as string;
      const degrees = p.degrees as number;
      await eda.pcb_PrimitiveComponent?.rotate?.({ ref, degrees });
      return { rotated: true, ref, degrees };
    }

    case 'pcb.routeNetSegment': {
      // 待 EDA API 确认: 布线（两点之间走线）
      const net = p.net as string;
      const layer = p.layer as string;
      const points = p.points as Array<{ x: number; y: number }>;
      const width = (p.width as number) ?? 0.2;
      await eda.pcb_PrimitiveLine?.create?.({ net, layer, points, width });
      return { routed: true, net, layer, segmentCount: points.length - 1 };
    }

    case 'pcb.addVia': {
      // 待 EDA API 确认: 添加过孔
      const x = p.x as number;
      const y = p.y as number;
      const net = p.net as string;
      const outerDiameter = (p.outerDiameter as number) ?? 0.6;
      const innerDiameter = (p.innerDiameter as number) ?? 0.3;
      await eda.pcb_PrimitiveVia?.create?.({ x, y, net, outerDiameter, innerDiameter });
      return { created: true, x, y, net };
    }

    case 'pcb.setNetTraceWidth': {
      // 待 EDA API 确认: 设置网络走线宽度
      const net = p.net as string;
      const width = p.width as number;
      await eda.pcb_Net?.setTraceWidth?.(net, width);
      return { updated: true, net, width };
    }

    case 'pcb.addCopperPour':
    case 'pcb.repourCopper':
    case 'pcb.addMountingHole':
    case 'pcb.addSilkscreenText':
    case 'pcb.setBoardOutline':
    case 'pcb.lockComponent':
    case 'pcb.unlockComponent':
      throw new Error(`${command} 尚未实现（后续阶段）`);

    default:
      throw new Error(`未知的 PCB 命令: ${command}`);
  }
}
