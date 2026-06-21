/**
 * SCH Handlers — 原理图（SCH_）
 *
 * 对应 eda.sch_PrimitiveComponent / eda.sch_Net / eda.sch_Drc 等
 */

import type { RpcRequest } from '@jlceda-mcp/shared';

declare const eda: any;

export async function handleSch(req: RpcRequest): Promise<unknown> {
  const { command, params } = req;
  const p = (params ?? {}) as Record<string, unknown>;

  switch (command) {
    case 'sch.listComponents': {
      // 获取当前原理图所有器件
      const components = eda.sch_PrimitiveComponent?.getAll?.() ?? [];
      return components.map((comp: any) => ({
        ref: comp.ref ?? comp.designator,
        value: comp.value ?? '',
        symbolId: comp.symbolId,
        footprintId: comp.footprintId,
        footprintName: comp.footprintName,
        attributes: comp.attributes ?? {},
        x: comp.x,
        y: comp.y,
        rotation: comp.rotation,
      }));
    }

    case 'sch.getComponent': {
      const ref = p.ref as string;
      const comp = eda.sch_PrimitiveComponent?.getByRef?.(ref);
      if (!comp) throw new Error(`未找到器件: ${ref}`);
      return {
        ref: comp.ref ?? comp.designator,
        value: comp.value ?? '',
        symbolId: comp.symbolId,
        footprintId: comp.footprintId,
        footprintName: comp.footprintName,
        pins: comp.pins ?? [],
        attributes: comp.attributes ?? {},
      };
    }

    case 'sch.getComponentPins': {
      const ref = p.ref as string;
      const comp = eda.sch_PrimitiveComponent?.getByRef?.(ref);
      if (!comp) throw new Error(`未找到器件: ${ref}`);
      return (comp.pins ?? []).map((pin: any) => ({
        number: pin.number,
        name: pin.name,
        type: pin.type ?? 'unspecified',
        net: pin.net,
        x: pin.x,
        y: pin.y,
      }));
    }

    case 'sch.getComponentAttributes': {
      const ref = p.ref as string;
      const comp = eda.sch_PrimitiveComponent?.getByRef?.(ref);
      if (!comp) throw new Error(`未找到器件: ${ref}`);
      return comp.attributes ?? {};
    }

    case 'sch.listNets': {
      const nets = eda.sch_Net?.getAll?.() ?? [];
      return nets.map((net: any) => ({
        name: net.name,
        netClass: net.netClass,
        connections: net.connections ?? [],
      }));
    }

    case 'sch.getNetConnections': {
      const netName = p.net as string;
      const net = eda.sch_Net?.getByName?.(netName);
      if (!net) throw new Error(`未找到网络: ${netName}`);
      return {
        name: net.name,
        connections: net.connections ?? [],
      };
    }

    case 'sch.findUnconnectedPins': {
      // 查找未连接的引脚
      const components = eda.sch_PrimitiveComponent?.getAll?.() ?? [];
      const unconnected: Array<{ ref: string; pin: string; pinName: string }> = [];
      for (const comp of components) {
        const pins = comp.pins ?? [];
        for (const pin of pins) {
          if (!pin.net && pin.type !== 'passive' && pin.type !== 'unspecified') {
            unconnected.push({
              ref: comp.ref ?? comp.designator,
              pin: pin.number,
              pinName: pin.name,
            });
          }
        }
      }
      return unconnected;
    }

    case 'sch.runErc': {
      // 运行 ERC
      const result = await eda.sch_Drc?.run?.();
      return { run: true, result };
    }

    case 'sch.getErcResult': {
      // 获取最近一次 ERC 结果
      const result = eda.sch_Drc?.getLatestResult?.();
      return result ?? { errors: [], warnings: [] };
    }

    case 'sch.generateBom': {
      const bom = eda.sch_ManufactureData?.getBom?.();
      return bom ?? [];
    }

    case 'sch.exportPdf': {
      const outputPath = p.outputPath as string;
      await eda.sch_Document?.exportPdf?.(outputPath);
      return { exported: true, path: outputPath };
    }

    // ── 写入操作（阶段二）──
    case 'sch.addComponent': {
      const result = await eda.sch_PrimitiveComponent?.create?.(p);
      return { created: true, ref: result?.ref ?? result?.designator };
    }

    case 'sch.addDecouplingCapacitor': {
      const icRef = p.icRef as string;
      const capValue = (p.capValue as string) ?? '100nF';
      // 在 IC 电源引脚旁添加去耦电容
      const result = await eda.sch_PrimitiveComponent?.addDecouplingCapacitor?.({
        icRef,
        value: capValue,
      }) ?? await eda.sch_PrimitiveComponent?.create?.({
        type: 'capacitor',
        value: capValue,
        nearRef: icRef,
      });
      return { created: true, icRef, capValue, ref: result?.ref ?? result?.designator };
    }

    case 'sch.addPullupResistor': {
      const net = p.net as string;
      const value = p.value as string;
      const result = await eda.sch_PrimitiveComponent?.create?.({
        type: 'resistor',
        value,
        net,
      });
      return { created: true, net, value, ref: result?.ref ?? result?.designator };
    }

    case 'sch.addTestPoint': {
      const net = p.net as string;
      const result = await eda.sch_PrimitiveComponent?.create?.({
        type: 'testpoint',
        net,
      });
      return { created: true, net, ref: result?.ref ?? result?.designator };
    }

    case 'sch.setValue': {
      // 待 EDA API 确认: eda.sch_PrimitiveComponent.setValue
      const ref = p.ref as string;
      const value = p.value as string;
      await eda.sch_PrimitiveComponent?.setValue?.(ref, value);
      return { updated: true, ref, value };
    }

    case 'sch.setDesignator': {
      const ref = p.ref as string;
      const designator = p.designator as string;
      await eda.sch_PrimitiveComponent?.setDesignator?.(ref, designator);
      return { updated: true, ref, designator };
    }

    case 'sch.setFootprint': {
      const ref = p.ref as string;
      const footprintId = p.footprintId as string;
      await eda.sch_PrimitiveComponent?.setFootprint?.(ref, footprintId);
      return { updated: true, ref, footprintId };
    }

    case 'sch.connectPins': {
      // 待 EDA API 确认: 连接两个引脚，创建导线
      const fromRef = p.fromRef as string;
      const fromPin = p.fromPin as string;
      const toRef = p.toRef as string;
      const toPin = p.toPin as string;
      await eda.sch_PrimitiveWire?.connect?.({ fromRef, fromPin, toRef, toPin });
      return { connected: true, from: `${fromRef}.${fromPin}`, to: `${toRef}.${toPin}` };
    }

    case 'sch.createNetLabel': {
      // 待 EDA API 确认: 创建网络标签
      const netName = p.netName as string;
      const x = p.x as number;
      const y = p.y as number;
      await eda.sch_PrimitiveAttribute?.createNetLabel?.(netName, x, y);
      return { created: true, netName };
    }

    case 'sch.addPowerPort': {
      // 待 EDA API 确认: 添加电源端口符号
      const netName = p.netName as string;
      const x = p.x as number;
      const y = p.y as number;
      await eda.sch_PrimitiveComponent?.createPowerPort?.(netName, x, y);
      return { created: true, netName, type: 'power' };
    }

    case 'sch.addGroundPort': {
      // 待 EDA API 确认: 添加地端口符号
      const x = p.x as number;
      const y = p.y as number;
      await eda.sch_PrimitiveComponent?.createPowerPort?.('GND', x, y);
      return { created: true, netName: 'GND', type: 'ground' };
    }

    case 'sch.removeComponent':
      throw new Error('sch.removeComponent 尚未实现（后续阶段）');

    default:
      throw new Error(`未知的 SCH 命令: ${command}`);
  }
}
