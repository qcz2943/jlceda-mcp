/**
 * Schematic Service — 原理图领域服务
 *
 * 通过 Bridge Client 调用编辑器内扩展 API，返回标准化的 Project Model 数据。
 */

import type { BridgeServer } from '../bridge/bridgeServer.js';
import { BridgeCommand } from '@jlceda-mcp/shared';

export class SchematicService {
  constructor(private bridge: BridgeServer) {}

  /** 列出所有原理图页面 */
  async listPages() {
    const res = await this.bridge.request(BridgeCommand.LIST_SCHEMATIC_PAGES, { page: 'all' });
    return res;
  }

  /** 列出原理图器件 */
  async listComponents(pageId?: string) {
    const res = await this.bridge.request(BridgeCommand.LIST_SCHEMATIC_COMPONENTS, {
      page: pageId ?? 'current',
    });
    return res;
  }

  /** 获取单个器件详情 */
  async getComponent(ref: string, pageId?: string) {
    const res = await this.bridge.request(BridgeCommand.GET_SCHEMATIC_COMPONENT, {
      ref,
      page: pageId ?? 'current',
    });
    return res;
  }

  /** 列出原理图网络 */
  async listNets(pageId?: string) {
    const res = await this.bridge.request(BridgeCommand.LIST_SCHEMATIC_NETS, {
      page: pageId ?? 'all',
    });
    return res;
  }

  /** 获取网络连接 */
  async getNetConnections(netName: string) {
    const res = await this.bridge.request(BridgeCommand.GET_NET_CONNECTIONS, {
      net: netName,
    });
    return res;
  }

  /** 查找未连接的引脚 */
  async findUnconnectedPins(pageId?: string) {
    const res = await this.bridge.request(BridgeCommand.FIND_UNCONNECTED_PINS, {
      page: pageId ?? 'all',
    });
    return res;
  }
}
