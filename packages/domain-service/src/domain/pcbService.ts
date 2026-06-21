/**
 * PCB Service — PCB 领域服务
 */

import type { BridgeServer } from '../bridge/bridgeServer.js';
import { BridgeCommand } from '@jlceda-mcp/shared';

export class PcbService {
  constructor(private bridge: BridgeServer) {}

  /** 列出 PCB 器件 */
  async listComponents() {
    return this.bridge.request(BridgeCommand.LIST_PCB_COMPONENTS);
  }

  /** 获取单个 PCB 器件 */
  async getComponent(ref: string) {
    return this.bridge.request(BridgeCommand.GET_PCB_COMPONENT, { ref });
  }

  /** 列出 PCB 网络 */
  async listNets() {
    return this.bridge.request(BridgeCommand.LIST_PCB_NETS);
  }

  /** 获取 PCB 网络 */
  async getNet(name: string) {
    return this.bridge.request(BridgeCommand.GET_PCB_NET, { name });
  }

  /** 列出走线 */
  async listTracks() {
    return this.bridge.request(BridgeCommand.LIST_PCB_TRACKS);
  }

  /** 列出过孔 */
  async listVias() {
    return this.bridge.request(BridgeCommand.LIST_PCB_VIAS);
  }

  /** 列出图层 */
  async listLayers() {
    return this.bridge.request(BridgeCommand.LIST_PCB_LAYERS);
  }

  /** 获取板框 */
  async getBoardOutline() {
    return this.bridge.request(BridgeCommand.GET_BOARD_OUTLINE);
  }

  /** 获取设计规则 */
  async getDesignRules() {
    return this.bridge.request(BridgeCommand.GET_DESIGN_RULES);
  }

  /** 测量两点距离 */
  async measureDistance(x1: number, y1: number, x2: number, y2: number) {
    return this.bridge.request(BridgeCommand.MEASURE_DISTANCE, { x1, y1, x2, y2 });
  }

  /** 运行 DRC */
  async runDrc() {
    return this.bridge.request(BridgeCommand.RUN_DRC);
  }

  /** 获取 DRC 结果 */
  async getDrcResult() {
    return this.bridge.request(BridgeCommand.GET_DRC_RESULT);
  }
}
