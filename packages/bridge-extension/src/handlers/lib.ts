/**
 * LIB Handlers — 器件库（LIB_）
 *
 * 对应 eda.lib_Device / eda.lib_Symbol / eda.lib_Footprint 等
 */

import type { RpcRequest } from '@jlceda-mcp/shared';

declare const eda: any;

export async function handleLib(req: RpcRequest): Promise<unknown> {
  const { command, params } = req;
  const p = (params ?? {}) as Record<string, unknown>;

  switch (command) {
    case 'lib.searchDevice': {
      const keyword = p.keyword as string;
      const results = await eda.lib_Device?.search?.(keyword) ?? [];
      return results.map((d: any) => ({
        deviceUuid: d.uuid ?? d.id,
        name: d.name,
        lcscPart: d.lcscPart,
        description: d.description,
        footprint: d.footprint,
      }));
    }

    case 'lib.getDeviceDetail': {
      const deviceUuid = p.deviceUuid as string;
      const device = await eda.lib_Device?.getDetail?.(deviceUuid);
      if (!device) throw new Error(`未找到器件: ${deviceUuid}`);
      return {
        deviceUuid: device.uuid ?? device.id,
        name: device.name,
        lcscPart: device.lcscPart,
        description: device.description,
        symbol: device.symbol,
        footprint: device.footprint,
        dataSheet: device.dataSheet,
        attributes: device.attributes ?? {},
      };
    }

    default:
      throw new Error(`未知的 LIB 命令: ${command}`);
  }
}
