/**
 * EDA Domain Service — 进程 B 入口
 *
 * 职责:
 *  1. 启动 WebSocket 服务端（等待 Bridge Extension 连入）
 *  2. 启动 RPC 服务端（接收 MCP Server 的命令请求）
 *  3. 将命令分发到各领域服务（Schematic / PCB / Rule / Export）
 *
 * 通信链路:
 *  MCP Server ──TCP RPC──→ Domain Service ──WebSocket(服务端)──→ Bridge Extension(客户端)
 */

import { createServer, type Server } from 'node:net';
import { BridgeServer } from './bridge/bridgeServer.js';
import { SchematicService } from './domain/schematicService.js';
import { PcbService } from './domain/pcbService.js';
import { RuleService } from './domain/ruleService.js';
import { ExportService } from './domain/exportService.js';
import { ProjectModelBuilder } from './domain/projectModel.js';
import { ScoringService } from './domain/scoringService.js';
import { ModuleDesignService } from './domain/moduleDesignService.js';
import { RuleEngine } from './rules/ruleEngine.js';
import {
  type RpcRequest,
  type RpcResponse,
  type ScoreDimension,
  RpcErrorCode,
  BridgeCommand,
  okResponse,
  errorResponse,
  rpcError,
} from '@jlceda-mcp/shared';

/** Domain Service 配置 */
export interface DomainServiceConfig {
  /** Bridge WebSocket 监听端口 */
  bridgePort?: number;
  /** RPC 监听端口（供 MCP Server 连接） */
  rpcPort?: number;
}

export class DomainService {
  private bridge: BridgeServer;
  private schematic: SchematicService;
  private pcb: PcbService;
  private rules: RuleService;
  private exporter: ExportService;
  private engine: RuleEngine;
  private modelBuilder: ProjectModelBuilder;
  private scoring: ScoringService;
  private moduleDesign: ModuleDesignService;
  private rpcServer: Server | null = null;
  private config: Required<DomainServiceConfig>;

  constructor(config: DomainServiceConfig = {}) {
    this.config = {
      bridgePort: config.bridgePort ?? 18765,
      rpcPort: config.rpcPort ?? 18766,
    };
    this.bridge = new BridgeServer({ port: this.config.bridgePort });
    this.engine = new RuleEngine();
    this.modelBuilder = new ProjectModelBuilder(this.bridge);
    this.scoring = new ScoringService();
    this.moduleDesign = new ModuleDesignService(this.bridge);
    this.schematic = new SchematicService(this.bridge);
    this.pcb = new PcbService(this.bridge);
    this.rules = new RuleService(this.engine);
    this.exporter = new ExportService(this.bridge);
  }

  /** 启动服务 */
  async start(): Promise<void> {
    // 启动 WebSocket 服务端（等待 Bridge Extension 连入）
    await this.bridge.start();
    this.bridge.onStateChange((state, info) => {
      console.error(`[DomainService] Bridge 状态: ${state}${info ? ` (工程: ${info.projectId ?? '无'})` : ''}`);
    });

    // 启动 RPC 服务端
    await this.startRpcServer();
    console.error(`[DomainService] 已启动，RPC 端口: ${this.config.rpcPort}, Bridge 端口: ${this.config.bridgePort}`);
  }

  /** 停止服务 */
  stop(): void {
    this.bridge.stop();
    if (this.rpcServer) {
      this.rpcServer.close();
      this.rpcServer = null;
    }
  }

  // ── RPC 服务端 ──

  private async startRpcServer(): Promise<void> {
    return new Promise((resolve) => {
      this.rpcServer = createServer((socket) => {
        let buffer = '';
        socket.on('data', (chunk) => {
          buffer += chunk.toString();
          // 按换行分隔消息（行式 JSON-RPC）
          let idx: number;
          while ((idx = buffer.indexOf('\n')) >= 0) {
            const line = buffer.slice(0, idx).trim();
            buffer = buffer.slice(idx + 1);
            if (line) {
              this.handleRpc(line).then((res) => {
                socket.write(JSON.stringify(res) + '\n');
              });
            }
          }
        });
      });
      this.rpcServer.listen(this.config.rpcPort, '127.0.0.1', () => resolve());
    });
  }

  /** 处理 RPC 请求 */
  private async handleRpc(raw: string): Promise<RpcResponse> {
    let req: RpcRequest;
    try {
      req = JSON.parse(raw);
    } catch {
      return errorResponse('unknown', [rpcError(RpcErrorCode.INVALID_PARAMS, '无效的 JSON')]);
    }

    try {
      const data = await this.dispatch(req);
      return okResponse(req.id, data);
    } catch (err) {
      const e = err as { code?: RpcErrorCode; message: string };
      return errorResponse(req.id, [rpcError(e.code ?? RpcErrorCode.INTERNAL_ERROR, e.message)]);
    }
  }

  /** 命令分发 */
  private async dispatch(req: RpcRequest): Promise<unknown> {
    const { command, params, dry_run } = req;
    const p = (params ?? {}) as Record<string, unknown>;

    // ── 工程管理 ──
    if (command === BridgeCommand.GET_CURRENT_PROJECT) {
      const res = await this.bridge.request(BridgeCommand.GET_CURRENT_PROJECT);
      if (!res.ok) throw this.toError(res);
      return res.data;
    }
    if (command === BridgeCommand.GET_PROJECT_SUMMARY) {
      const res = await this.bridge.request(BridgeCommand.GET_PROJECT_SUMMARY);
      if (!res.ok) throw this.toError(res);
      return res.data;
    }
    if (command === BridgeCommand.LIST_SCHEMATIC_PAGES) {
      return (await this.schematic.listPages()).data;
    }
    if (command === BridgeCommand.LIST_PCB_DOCUMENTS) {
      const res = await this.bridge.request(BridgeCommand.LIST_PCB_DOCUMENTS);
      if (!res.ok) throw this.toError(res);
      return res.data;
    }
    if (command === BridgeCommand.SAVE_PROJECT) {
      const res = await this.bridge.request(BridgeCommand.SAVE_PROJECT);
      if (!res.ok) throw this.toError(res);
      return res.data;
    }

    // ── 原理图读取 ──
    if (command === BridgeCommand.LIST_SCHEMATIC_COMPONENTS) {
      return (await this.schematic.listComponents(p.page as string)).data;
    }
    if (command === BridgeCommand.GET_SCHEMATIC_COMPONENT) {
      return (await this.schematic.getComponent(p.ref as string, p.page as string)).data;
    }
    if (command === BridgeCommand.LIST_SCHEMATIC_NETS) {
      return (await this.schematic.listNets(p.page as string)).data;
    }
    if (command === BridgeCommand.GET_NET_CONNECTIONS) {
      return (await this.schematic.getNetConnections(p.net as string)).data;
    }
    if (command === BridgeCommand.FIND_UNCONNECTED_PINS) {
      return (await this.schematic.findUnconnectedPins(p.page as string)).data;
    }
    if (command === BridgeCommand.GET_COMPONENT_PINS) {
      const res = await this.bridge.request(BridgeCommand.GET_COMPONENT_PINS, { ref: p.ref, page: p.page ?? 'current' });
      if (!res.ok) throw this.toError(res);
      return res.data;
    }
    if (command === BridgeCommand.GET_COMPONENT_ATTRIBUTES) {
      const res = await this.bridge.request(BridgeCommand.GET_COMPONENT_ATTRIBUTES, { ref: p.ref, page: p.page ?? 'current' });
      if (!res.ok) throw this.toError(res);
      return res.data;
    }

    // ── PCB 读取 ──
    if (command === BridgeCommand.LIST_PCB_COMPONENTS) {
      return (await this.pcb.listComponents()).data;
    }
    if (command === BridgeCommand.GET_PCB_COMPONENT) {
      return (await this.pcb.getComponent(p.ref as string)).data;
    }
    if (command === BridgeCommand.LIST_PCB_NETS) {
      return (await this.pcb.listNets()).data;
    }
    if (command === BridgeCommand.GET_PCB_NET) {
      return (await this.pcb.getNet(p.name as string)).data;
    }
    if (command === BridgeCommand.LIST_PCB_TRACKS) {
      return (await this.pcb.listTracks()).data;
    }
    if (command === BridgeCommand.LIST_PCB_VIAS) {
      return (await this.pcb.listVias()).data;
    }
    if (command === BridgeCommand.LIST_PCB_LAYERS) {
      return (await this.pcb.listLayers()).data;
    }
    if (command === BridgeCommand.GET_BOARD_OUTLINE) {
      return (await this.pcb.getBoardOutline()).data;
    }
    if (command === BridgeCommand.GET_DESIGN_RULES) {
      return (await this.pcb.getDesignRules()).data;
    }
    if (command === BridgeCommand.MEASURE_DISTANCE) {
      return (await this.pcb.measureDistance(
        p.x1 as number, p.y1 as number, p.x2 as number, p.y2 as number,
      )).data;
    }

    // ── ERC / DRC ──
    if (command === BridgeCommand.RUN_ERC) {
      return (await this.bridge.request(BridgeCommand.RUN_ERC)).data;
    }
    if (command === BridgeCommand.GET_ERC_RESULT) {
      return (await this.bridge.request(BridgeCommand.GET_ERC_RESULT)).data;
    }
    if (command === BridgeCommand.RUN_DRC) {
      return (await this.pcb.runDrc()).data;
    }
    if (command === BridgeCommand.GET_DRC_RESULT) {
      return (await this.pcb.getDrcResult()).data;
    }

    // ── 规则检查 ──
    if (command === 'rule.runAll') {
      const model = await this.modelBuilder.build();
      return await this.rules.runAll(model);
    }
    if (command === 'rule.runSpecialCheck') {
      const model = await this.modelBuilder.build();
      return await this.rules.runSpecialCheck(model, p.checkId as string);
    }
    if (command === 'rule.list') {
      return this.rules.listRules();
    }

    // ── 评分 ──
    if (command === 'score.overall') {
      const model = await this.modelBuilder.build();
      const report = await this.rules.runAll(model);
      return this.scoring.scoreOverall(model, report);
    }
    if (command === 'score.dimension') {
      const model = await this.modelBuilder.build();
      const report = await this.rules.runAll(model);
      return this.scoring.scoreByDimension(p.dimension as ScoreDimension, model, report);
    }

    // ── 导出 ──
    if (command === BridgeCommand.GENERATE_BOM) {
      return (await this.exporter.generateBom()).data;
    }
    if (command === BridgeCommand.EXPORT_GERBER) {
      return (await this.exporter.exportGerber(p.outputDir as string)).data;
    }
    if (command === BridgeCommand.EXPORT_PICK_PLACE) {
      return (await this.exporter.exportPickPlace(p.outputDir as string)).data;
    }
    if (command === BridgeCommand.EXPORT_SCH_PDF) {
      return (await this.exporter.exportSchematicPdf(p.outputPath as string)).data;
    }
    if (command === BridgeCommand.EXPORT_PCB_PDF) {
      return (await this.exporter.exportPcbPdf(p.outputPath as string)).data;
    }

    // ── 器件库 ──
    if (command === BridgeCommand.SEARCH_DEVICE) {
      const res = await this.bridge.request(BridgeCommand.SEARCH_DEVICE, { keyword: p.keyword });
      if (!res.ok) throw this.toError(res);
      return res.data;
    }
    if (command === BridgeCommand.GET_DEVICE_DETAIL) {
      const res = await this.bridge.request(BridgeCommand.GET_DEVICE_DETAIL, { deviceUuid: p.deviceUuid });
      if (!res.ok) throw this.toError(res);
      return res.data;
    }

    // ── 工程快照（snapshot）──
    if (command === BridgeCommand.SAVE_SNAPSHOT) {
      const res = await this.bridge.request(BridgeCommand.SAVE_SNAPSHOT, { label: p.label });
      if (!res.ok) throw this.toError(res);
      return res.data;
    }
    if (command === BridgeCommand.RESTORE_SNAPSHOT) {
      if (dry_run) return { dryRun: true, command, wouldExecute: true, affectedObjects: ['project'] };
      const res = await this.bridge.request(BridgeCommand.RESTORE_SNAPSHOT, { snapshotId: p.snapshotId });
      if (!res.ok) throw this.toError(res);
      return res.data;
    }
    if (command === BridgeCommand.COMPARE_SNAPSHOT) {
      const res = await this.bridge.request(BridgeCommand.COMPARE_SNAPSHOT, { snapshotId: p.snapshotId });
      if (!res.ok) throw this.toError(res);
      return res.data;
    }

    // ── 原理图写入（阶段二，含 dry_run 拦截）──
    if (command === BridgeCommand.ADD_DECOUPLING_CAPACITOR) {
      if (dry_run) return { dryRun: true, command, wouldExecute: true, affectedObjects: [p.icRef] };
      const res = await this.bridge.request(BridgeCommand.ADD_DECOUPLING_CAPACITOR, { icRef: p.icRef, capValue: p.capValue, position: p.position });
      if (!res.ok) throw this.toError(res);
      return res.data;
    }
    if (command === BridgeCommand.ADD_PULLUP_RESISTOR) {
      if (dry_run) return { dryRun: true, command, wouldExecute: true, affectedObjects: [p.net] };
      const res = await this.bridge.request(BridgeCommand.ADD_PULLUP_RESISTOR, { net: p.net, value: p.value, position: p.position });
      if (!res.ok) throw this.toError(res);
      return res.data;
    }
    if (command === BridgeCommand.ADD_TEST_POINT) {
      if (dry_run) return { dryRun: true, command, wouldExecute: true, affectedObjects: [p.net] };
      const res = await this.bridge.request(BridgeCommand.ADD_TEST_POINT, { net: p.net, position: p.position, type: p.type });
      if (!res.ok) throw this.toError(res);
      return res.data;
    }
    if (command === BridgeCommand.ADD_SCHEMATIC_COMPONENT) {
      if (dry_run) return { dryRun: true, command, wouldExecute: true, affectedObjects: [] };
      const res = await this.bridge.request(BridgeCommand.ADD_SCHEMATIC_COMPONENT, p);
      if (!res.ok) throw this.toError(res);
      return res.data;
    }

    // ── PCB 写入（阶段二，含 dry_run 拦截）──
    if (command === BridgeCommand.PLACE_COMPONENT) {
      if (dry_run) return { dryRun: true, command, wouldExecute: true, affectedObjects: [p.footprintId] };
      const res = await this.bridge.request(BridgeCommand.PLACE_COMPONENT, { footprintId: p.footprintId, x: p.x, y: p.y, rotation: p.rotation, layer: p.layer });
      if (!res.ok) throw this.toError(res);
      return res.data;
    }
    if (command === BridgeCommand.MOVE_COMPONENT) {
      if (dry_run) return { dryRun: true, command, wouldExecute: true, affectedObjects: [p.ref] };
      const res = await this.bridge.request(BridgeCommand.MOVE_COMPONENT, { ref: p.ref, x: p.x, y: p.y });
      if (!res.ok) throw this.toError(res);
      return res.data;
    }
    if (command === BridgeCommand.ROTATE_COMPONENT) {
      if (dry_run) return { dryRun: true, command, wouldExecute: true, affectedObjects: [p.ref] };
      const res = await this.bridge.request(BridgeCommand.ROTATE_COMPONENT, { ref: p.ref, degrees: p.degrees });
      if (!res.ok) throw this.toError(res);
      return res.data;
    }

    // ── sch 连线（阶段三，含 dry_run）──
    if (command === BridgeCommand.CONNECT_PINS) {
      if (dry_run) return { dryRun: true, command, wouldExecute: true, affectedObjects: [p.fromRef, p.toRef] };
      const res = await this.bridge.request(BridgeCommand.CONNECT_PINS, p);
      if (!res.ok) throw this.toError(res);
      return res.data;
    }
    if (command === BridgeCommand.CREATE_NET_LABEL) {
      if (dry_run) return { dryRun: true, command, wouldExecute: true, affectedObjects: [p.netName] };
      const res = await this.bridge.request(BridgeCommand.CREATE_NET_LABEL, p);
      if (!res.ok) throw this.toError(res);
      return res.data;
    }
    if (command === BridgeCommand.ADD_POWER_PORT) {
      if (dry_run) return { dryRun: true, command, wouldExecute: true, affectedObjects: [p.netName] };
      const res = await this.bridge.request(BridgeCommand.ADD_POWER_PORT, p);
      if (!res.ok) throw this.toError(res);
      return res.data;
    }
    if (command === BridgeCommand.ADD_GROUND_PORT) {
      if (dry_run) return { dryRun: true, command, wouldExecute: true, affectedObjects: ['GND'] };
      const res = await this.bridge.request(BridgeCommand.ADD_GROUND_PORT, p);
      if (!res.ok) throw this.toError(res);
      return res.data;
    }

    // ── PCB 布线（阶段三，含 dry_run）──
    if (command === BridgeCommand.ROUTE_NET_SEGMENT) {
      if (dry_run) return { dryRun: true, command, wouldExecute: true, affectedObjects: [p.net] };
      const res = await this.bridge.request(BridgeCommand.ROUTE_NET_SEGMENT, p);
      if (!res.ok) throw this.toError(res);
      return res.data;
    }
    if (command === BridgeCommand.ADD_VIA) {
      if (dry_run) return { dryRun: true, command, wouldExecute: true, affectedObjects: [p.net] };
      const res = await this.bridge.request(BridgeCommand.ADD_VIA, p);
      if (!res.ok) throw this.toError(res);
      return res.data;
    }
    if (command === BridgeCommand.SET_NET_TRACE_WIDTH) {
      if (dry_run) return { dryRun: true, command, wouldExecute: true, affectedObjects: [p.net] };
      const res = await this.bridge.request(BridgeCommand.SET_NET_TRACE_WIDTH, p);
      if (!res.ok) throw this.toError(res);
      return res.data;
    }

    // ── 模块级自动设计（阶段三，含 dry_run）──
    if (command === 'module.designLdo') {
      return await this.moduleDesign.designLdo(p.vin as number, p.vout as number, p.imax as number, dry_run);
    }
    if (command === 'module.designPowerInput') {
      return await this.moduleDesign.designPowerInput(p.connectorType as string, dry_run);
    }
    if (command === 'module.designMcuMinSystem') {
      return await this.moduleDesign.designMcuMinSystem(p.mcuPart as string, dry_run);
    }

    throw rpcError(RpcErrorCode.METHOD_NOT_FOUND, `未知命令: ${command}`);
  }

  /** 将 Bridge 响应错误转为可抛出的错误对象 */
  private toError(res: RpcResponse): { code: RpcErrorCode; message: string } {
    const err = res.errors?.[0];
    return {
      code: err?.code ?? RpcErrorCode.EDA_API_ERROR,
      message: err?.message ?? 'EDA API 执行失败',
    };
  }
}

// ── 启动入口 ──

const service = new DomainService();
service.start().catch((err) => {
  console.error(`[DomainService] 启动失败: ${err.message}`);
  process.exit(1);
});

process.on('SIGINT', () => {
  service.stop();
  process.exit(0);
});
process.on('SIGTERM', () => {
  service.stop();
  process.exit(0);
});
