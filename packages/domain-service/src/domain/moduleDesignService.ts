/**
 * Module Design Service — 模块级自动设计
 *
 * 混合方式：tool 提供编排骨架（必选器件+连接），器件选型通过 search_device 动态查询。
 * 支持 dry_run：预览将创建的器件和连接，不实际执行。
 *
 * 三个模块：LDO 电源 / 电源输入 / MCU 最小系统
 */

import type { BridgeServer } from '../bridge/bridgeServer.js';
import { BridgeCommand } from '@jlceda-mcp/shared';

/** 模块设计结果 */
export interface ModuleDesignResult {
  moduleType: string;
  components: Array<{
    ref: string;
    value: string;
    type: string;
    footprint?: string;
  }>;
  connections: Array<{
    from: string;
    to: string;
    net: string;
  }>;
  designNotes: string[];
  dryRun: boolean;
}

export class ModuleDesignService {
  constructor(private bridge: BridgeServer) {}

  /** 设计 LDO 电源模块 */
  async designLdo(vin: number, vout: number, imax: number, dryRun?: boolean): Promise<ModuleDesignResult> {
    const components: ModuleDesignResult['components'] = [];
    const connections: ModuleDesignResult['connections'] = [];
    const notes: string[] = [];

    // 1. 动态选型 LDO IC
    const ldoKeyword = vout === 3.3 ? 'AMS1117-3.3' : `LDO ${vout}V ${imax}A`;
    const searchRes = await this.bridge.request(BridgeCommand.SEARCH_DEVICE, { keyword: ldoKeyword });
    const ldoDevice = searchRes.ok && Array.isArray(searchRes.data) && searchRes.data.length > 0
      ? searchRes.data[0] as { deviceUuid: string; name: string; footprint?: string }
      : null;

    if (ldoDevice) {
      notes.push(`LDO 选型: ${ldoDevice.name}（搜索关键词: ${ldoKeyword}）`);
    } else {
      notes.push(`⚠ 未找到匹配 LDO，使用默认 AMS1117-3.3`);
    }

    // 2. 编排骨架：输入电容 + LDO + 输出电容 + 去耦电容
    components.push({ ref: 'C1', value: '10uF', type: 'capacitor', footprint: '0805' });
    components.push({ ref: 'U1', value: ldoDevice?.name ?? 'AMS1117-3.3', type: 'ic', footprint: ldoDevice?.footprint ?? 'SOT-223' });
    components.push({ ref: 'C2', value: '10uF', type: 'capacitor', footprint: '0805' });
    components.push({ ref: 'C3', value: '100nF', type: 'capacitor', footprint: '0603' });

    // 3. 连接关系
    connections.push({ from: 'C1.1', to: 'U1.IN', net: `VIN_${vin}V` });
    connections.push({ from: 'C1.2', to: 'GND', net: 'GND' });
    connections.push({ from: 'U1.OUT', to: 'C2.1', net: `VOUT_${vout}V` });
    connections.push({ from: 'C2.2', to: 'GND', net: 'GND' });
    connections.push({ from: 'U1.OUT', to: 'C3.1', net: `VOUT_${vout}V` });
    connections.push({ from: 'C3.2', to: 'GND', net: 'GND' });
    connections.push({ from: 'U1.GND', to: 'GND', net: 'GND' });

    notes.push(`输入: ${vin}V, 输出: ${vout}V, 最大电流: ${imax}A`);
    notes.push(`C1=输入电容(10uF), C2=输出电容(10uF), C3=去耦电容(100nF)`);

    if (dryRun) {
      return { moduleType: 'ldo_power', components, connections, designNotes: notes, dryRun: true };
    }

    // 4. 实际执行：按顺序创建器件和连接
    for (const comp of components) {
      await this.bridge.request(BridgeCommand.ADD_SCHEMATIC_COMPONENT, comp);
    }
    for (const conn of connections) {
      await this.bridge.request(BridgeCommand.CONNECT_PINS, conn);
    }

    return { moduleType: 'ldo_power', components, connections, designNotes: notes, dryRun: false };
  }

  /** 设计电源输入模块 */
  async designPowerInput(connectorType: string, dryRun?: boolean): Promise<ModuleDesignResult> {
    const components: ModuleDesignResult['components'] = [];
    const connections: ModuleDesignResult['connections'] = [];
    const notes: string[] = [];

    // 1. 动态选型 USB-C 接口
    const searchRes = await this.bridge.request(BridgeCommand.SEARCH_DEVICE, { keyword: `${connectorType} connector` });
    const connector = searchRes.ok && Array.isArray(searchRes.data) && searchRes.data.length > 0
      ? searchRes.data[0] as { deviceUuid: string; name: string; footprint?: string }
      : null;

    if (connector) {
      notes.push(`接口选型: ${connector.name}`);
    } else {
      notes.push(`⚠ 未找到 ${connectorType} 接口，使用默认 TYPE-C-31-M-12`);
    }

    // 2. 编排骨架：USB-C + ESD 保护 + 滤波电容 + TVS
    components.push({ ref: 'J1', value: connector?.name ?? connectorType, type: 'connector', footprint: connector?.footprint ?? 'TYPE-C-31-M-12' });
    components.push({ ref: 'D1', value: 'ESD9B5.0', type: 'diode', footprint: 'SOD-923' });
    components.push({ ref: 'C1', value: '4.7uF', type: 'capacitor', footprint: '0603' });
    components.push({ ref: 'D2', value: 'SMAJ5.0A', type: 'diode', footprint: 'SMA' });

    // 3. 连接关系
    connections.push({ from: 'J1.VBUS', to: 'D1.A', net: 'VBUS_RAW' });
    connections.push({ from: 'D1.K', to: 'C1.1', net: 'VIN_5V' });
    connections.push({ from: 'C1.2', to: 'GND', net: 'GND' });
    connections.push({ from: 'D2.A', to: 'VIN_5V', net: 'VIN_5V' });
    connections.push({ from: 'D2.K', to: 'GND', net: 'GND' });
    connections.push({ from: 'J1.GND', to: 'GND', net: 'GND' });

    notes.push(`接口: ${connectorType}, ESD保护: D1, 滤波: C1(4.7uF), TVS: D2`);

    if (dryRun) {
      return { moduleType: 'power_input', components, connections, designNotes: notes, dryRun: true };
    }

    for (const comp of components) {
      await this.bridge.request(BridgeCommand.ADD_SCHEMATIC_COMPONENT, comp);
    }
    for (const conn of connections) {
      await this.bridge.request(BridgeCommand.CONNECT_PINS, conn);
    }

    return { moduleType: 'power_input', components, connections, designNotes: notes, dryRun: false };
  }

  /** 设计 MCU 最小系统 */
  async designMcuMinSystem(mcuPart: string, dryRun?: boolean): Promise<ModuleDesignResult> {
    const components: ModuleDesignResult['components'] = [];
    const connections: ModuleDesignResult['connections'] = [];
    const notes: string[] = [];

    // 1. 动态选型 MCU
    const searchRes = await this.bridge.request(BridgeCommand.SEARCH_DEVICE, { keyword: mcuPart });
    const mcu = searchRes.ok && Array.isArray(searchRes.data) && searchRes.data.length > 0
      ? searchRes.data[0] as { deviceUuid: string; name: string; footprint?: string }
      : null;

    if (mcu) {
      notes.push(`MCU 选型: ${mcu.name}`);
    } else {
      notes.push(`⚠ 未找到 ${mcuPart}，请确认型号`);
    }

    // 2. 编排骨架：MCU + 晶振 + 去耦电容 + 复位电路 + BOOT 引脚
    components.push({ ref: 'U1', value: mcu?.name ?? mcuPart, type: 'ic', footprint: mcu?.footprint ?? 'LQFP-48' });
    components.push({ ref: 'Y1', value: '8MHz', type: 'crystal', footprint: '5032' });
    components.push({ ref: 'C1', value: '22pF', type: 'capacitor', footprint: '0603' });
    components.push({ ref: 'C2', value: '22pF', type: 'capacitor', footprint: '0603' });
    components.push({ ref: 'C3', value: '100nF', type: 'capacitor', footprint: '0603' });
    components.push({ ref: 'C4', value: '10uF', type: 'capacitor', footprint: '0805' });
    components.push({ ref: 'R1', value: '10k', type: 'resistor', footprint: '0603' });
    components.push({ ref: 'SW1', value: 'RESET', type: 'switch', footprint: 'TS-1187A' });

    // 3. 连接关系
    connections.push({ from: 'U1.VDD', to: 'C3.1', net: 'VDD_3V3' });
    connections.push({ from: 'C3.2', to: 'GND', net: 'GND' });
    connections.push({ from: 'U1.VDD', to: 'C4.1', net: 'VDD_3V3' });
    connections.push({ from: 'C4.2', to: 'GND', net: 'GND' });
    connections.push({ from: 'U1.GND', to: 'GND', net: 'GND' });
    connections.push({ from: 'U1.OSC_IN', to: 'Y1.1', net: 'OSC_IN' });
    connections.push({ from: 'U1.OSC_OUT', to: 'Y1.2', net: 'OSC_OUT' });
    connections.push({ from: 'Y1.1', to: 'C1.1', net: 'OSC_IN' });
    connections.push({ from: 'C1.2', to: 'GND', net: 'GND' });
    connections.push({ from: 'Y1.2', to: 'C2.1', net: 'OSC_OUT' });
    connections.push({ from: 'C2.2', to: 'GND', net: 'GND' });
    connections.push({ from: 'U1.NRST', to: 'SW1.1', net: 'NRST' });
    connections.push({ from: 'SW1.2', to: 'GND', net: 'GND' });
    connections.push({ from: 'U1.NRST', to: 'R1.1', net: 'NRST' });
    connections.push({ from: 'R1.2', to: 'VDD_3V3', net: 'VDD_3V3' });
    connections.push({ from: 'U1.BOOT0', to: 'GND', net: 'GND' });

    notes.push(`MCU: ${mcuPart}, 晶振: 8MHz, 去耦: C3(100nF)+C4(10uF), 复位: R1(10k)+SW1`);

    if (dryRun) {
      return { moduleType: 'mcu_minimum_system', components, connections, designNotes: notes, dryRun: true };
    }

    for (const comp of components) {
      await this.bridge.request(BridgeCommand.ADD_SCHEMATIC_COMPONENT, comp);
    }
    for (const conn of connections) {
      await this.bridge.request(BridgeCommand.CONNECT_PINS, conn);
    }

    return { moduleType: 'mcu_minimum_system', components, connections, designNotes: notes, dryRun: false };
  }
}
