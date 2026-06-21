/**
 * Export Service — 制造文件导出服务
 *
 * 调用 Bridge Extension 执行实际的导出操作。
 * 注意: 高风险导出（如 Gerber）受 MCP Server 安全门禁约束，
 *       此层只负责执行，门禁逻辑在 MCP Server 侧。
 */

import type { BridgeServer } from '../bridge/bridgeServer.js';
import { BridgeCommand } from '@jlceda-mcp/shared';

export class ExportService {
  constructor(private bridge: BridgeServer) {}

  /** 生成 BOM */
  async generateBom() {
    return this.bridge.request(BridgeCommand.GENERATE_BOM);
  }

  /** 导出 Gerber（受安全门禁约束） */
  async exportGerber(outputDir: string) {
    return this.bridge.request(BridgeCommand.EXPORT_GERBER, { outputDir });
  }

  /** 导出贴片坐标文件 */
  async exportPickPlace(outputDir: string) {
    return this.bridge.request(BridgeCommand.EXPORT_PICK_PLACE, { outputDir });
  }

  /** 导出原理图 PDF */
  async exportSchematicPdf(outputPath: string) {
    return this.bridge.request(BridgeCommand.EXPORT_SCH_PDF, { outputPath });
  }

  /** 导出 PCB PDF */
  async exportPcbPdf(outputPath: string) {
    return this.bridge.request(BridgeCommand.EXPORT_PCB_PDF, { outputPath });
  }
}
