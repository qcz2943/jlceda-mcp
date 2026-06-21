/**
 * MCP Resources 注册
 *
 * Resources 提供专业上下文（工程状态、规则库、器件库），约束强度中等。
 * AI 通过读取 resources 理解当前工程和设计约束。
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { DomainClient } from '../domain-client.js';
import { BridgeCommand } from '@jlceda-mcp/shared';

/** 规则文档（静态） */
const RULE_DOCS: Record<string, string> = {
  'general-pcb-layout': `# 通用 PCB 布局规则

- 器件方向尽量一致，便于贴片
- 去耦电容靠近 IC 电源脚（≤3mm）
- 高速信号远离板边（≥2mm）
- 模拟与数字区域分开
- 电源走线优先加粗`,
  'power-integrity': `# 电源完整性规则

- 每个 IC 电源脚必须有去耦电容
- 电源走线宽度 ≥ 0.3mm（按载流量计算）
- 电源完整性优先使用铺铜
- LDO 输入输出电容靠近引脚`,
  'decoupling': `# 去耦电容规则

- 100nF 去耦电容距离 IC 电源脚 ≤ 3mm
- 高频 IC 建议 100nF + 10nF 并联
- 大电流 IC 需增加 10uF 储能电容`,
  'usb-layout': `# USB 布局规则

- USB D+/D- 差分对等长（长度差 ≤ 5mil）
- 差分对阻抗 90Ω
- USB 走线远离时钟和高速信号`,
  'manufacturing/jlcpcb-basic': `# 嘉立创制造能力

- 最小线宽: 6mil (0.15mm)
- 最小间距: 6mil (0.15mm)
- 最小孔径: 0.3mm
- 板厚: 0.4-3.2mm
- 层数: 1-6 层`,
  'dfm': `# 可制造性设计 (DFM)

- 丝印不上焊盘
- 器件离板边 ≥ 5mm
- 过孔不重叠
- 走线不交叉`,
  'test-point': `# 测试点规则

- 关键信号需有测试点
- 测试点间距 ≥ 2.54mm
- 测试点不在器件下方`,
};

/** 参考设计模板 */
const REFERENCE_DESIGNS: Record<string, string> = {
  'ldo-3v3-supply': `# LDO 3.3V 电源电路参考设计

## 器件清单
| 位号 | 值 | 封装 | 说明 |
|------|-----|------|------|
| U1 | AMS1117-3.3 | SOT-223 | LDO 稳压器 |
| C1 | 10uF | 0805 | 输入电容 |
| C2 | 10uF | 0805 | 输出电容 |
| C3 | 100nF | 0603 | 去耦电容 |

## 连接关系
- VIN → C1.1 → U1.IN
- U1.OUT → C2.1 → VOUT_3V3
- U1.OUT → C3.1 → VOUT_3V3
- C1.2 / C2.2 / C3.2 / U1.GND → GND

## 使用工具
design_ldo_power_module(vin=5, vout=3.3, imax=0.5)`,

  'usb-c-5v-input': `# USB-C 5V 电源输入参考设计

## 器件清单
| 位号 | 值 | 封装 | 说明 |
|------|-----|------|------|
| J1 | TYPE-C-31-M-12 | TYPE-C | USB-C 接口 |
| D1 | ESD9B5.0 | SOD-923 | ESD 保护 |
| C1 | 4.7uF | 0603 | 滤波电容 |
| D2 | SMAJ5.0A | SMA | TVS 二极管 |

## 连接关系
- J1.VBUS → D1.A → D1.K → C1.1 → VIN_5V
- D2 保护 VIN_5V 到 GND
- J1.GND → GND

## 使用工具
design_power_input_module(connectorType="USB-C")`,

  'stm32-minimum-system': `# STM32 最小系统参考设计

## 器件清单
| 位号 | 值 | 封装 | 说明 |
|------|-----|------|------|
| U1 | STM32F103C8T6 | LQFP-48 | MCU |
| Y1 | 8MHz | 5032 | 晶振 |
| C1/C2 | 22pF | 0603 | 晶振负载电容 |
| C3 | 100nF | 0603 | 去耦电容 |
| C4 | 10uF | 0805 | 储能电容 |
| R1 | 10k | 0603 | 复位上拉 |
| SW1 | RESET | TS-1187A | 复位按键 |

## 关键连接
- VDD → C3(100nF) + C4(10uF) → GND
- OSC_IN/OUT → Y1 + C1/C2
- NRST → R1(10k上拉) + SW1(到GND)
- BOOT0 → GND

## 使用工具
design_mcu_minimum_system(mcuPart="STM32F103C8T6")`,

  'esp32-minimum-system': `# ESP32 最小系统参考设计

## 器件清单
| 位号 | 值 | 说明 |
|------|-----|------|
| U1 | ESP32-WROOM-32 | WiFi/BT 模组 |
| C1 | 10uF | 电源滤波 |
| C2 | 100nF | 去耦 |
| R1 | 10k | EN 上拉 |
| C3 | 1uF | EN 复位延时 |
| SW1 | RESET | 复位按键 |

## 注意事项
- ESP32 内置晶振，无需外部晶振
- EN 引脚需 10k 上拉 + 1uF 延时电容
- GPIO0 需 BOOT 模式下拉`,

  'buck-converter-layout': `# Buck 降压布局参考设计

## 器件清单
| 位号 | 值 | 说明 |
|------|-----|------|
| U1 | MP2315 | Buck 降压 IC |
| L1 | 2.2uH | 功率电感 |
| C1 | 22uF | 输入电容 |
| C2 | 22uF | 输出电容 |
| C3 | 100nF | 旁路电容 |

## 布局要点
- 输入电容 C1 尽量靠近 IC VIN 引脚
- 电感 L1 尽量靠近 SW 引脚，缩短热回路
- 输出电容 C2 靠近电感输出端
- 反馈分压电阻远离噪声源`,
};

/** 推荐器件库 */
const LIBRARY_DOCS: Record<string, string> = {
  'preferred-components': `# 推荐器件清单

## 电源
- LDO: AMS1117-3.3 / ME6211 / RT9013
- Buck: MP2315 / TPS54331
- 接口: USB-C (TYPE-C-31-M-12)

## MCU
- STM32: STM32F103C8T6 / STM32F407VET6
- ESP32: ESP32-WROOM-32 / ESP32-C3
- 国产: CH32V203 / GD32F103

## 被动
- 电容: 100nF(0603) / 10uF(0805) / 22pF(0603)
- 电阻: 10k/4.7k/100R(0603)`,
  'common-ldo': `# 常用 LDO 器件

| 型号 | 输入范围 | 输出 | 电流 | 封装 |
|------|----------|------|------|------|
| AMS1117-3.3 | 4.5-12V | 3.3V | 1A | SOT-223 |
| ME6211C33 | 2-6V | 3.3V | 500mA | SOT-23-5 |
| RT9013-33 | 2.5-5.5V | 3.3V | 500mA | SOT-23-5 |
| HT7333 | 2-12V | 3.3V | 250mA | SOT-89 |`,
  'common-mcu': `# 常用 MCU 器件

| 型号 | 内核 | Flash | RAM | 封装 |
|------|------|-------|-----|------|
| STM32F103C8T6 | Cortex-M3 | 64KB | 20KB | LQFP-48 |
| STM32F407VET6 | Cortex-M4 | 512KB | 192KB | LQFP-100 |
| ESP32-WROOM-32 | Xtensa | 4MB | 520KB | 模组 |
| CH32V203 | RISC-V | 64KB | 20KB | LQFP-48 |`,
  'common-connectors': `# 常用连接器

| 型号 | 类型 | 引脚 | 说明 |
|------|------|------|------|
| TYPE-C-31-M-12 | USB-C | 16 | USB 2.0 全速 |
| 2.54-2P | 排针 | 2 | 电源输入 |
| 1.27-10P | SWD | 10 | 调试接口 |
| XH2.54-2P | XH | 2 | 电池接口 |`,
};

export function registerResources(server: McpServer, domain: DomainClient): void {
  // ── 工程状态 Resources ──
  server.resource(
    'project-summary',
    'resource://project/current/summary',
    async (uri) => {
      const res = await domain.request(BridgeCommand.GET_PROJECT_SUMMARY);
      return {
        contents: [{
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(res, null, 2),
        }],
      };
    },
  );

  server.resource(
    'schematic-components',
    'resource://project/current/schematic/components',
    async (uri) => {
      const res = await domain.request(BridgeCommand.LIST_SCHEMATIC_COMPONENTS, { page: 'all' });
      return {
        contents: [{
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(res, null, 2),
        }],
      };
    },
  );

  server.resource(
    'schematic-nets',
    'resource://project/current/schematic/nets',
    async (uri) => {
      const res = await domain.request(BridgeCommand.LIST_SCHEMATIC_NETS, { page: 'all' });
      return {
        contents: [{
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(res, null, 2),
        }],
      };
    },
  );

  server.resource(
    'pcb-components',
    'resource://project/current/pcb/components',
    async (uri) => {
      const res = await domain.request(BridgeCommand.LIST_PCB_COMPONENTS);
      return {
        contents: [{
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(res, null, 2),
        }],
      };
    },
  );

  server.resource(
    'pcb-layers',
    'resource://project/current/pcb/layers',
    async (uri) => {
      const res = await domain.request(BridgeCommand.LIST_PCB_LAYERS);
      return {
        contents: [{
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(res, null, 2),
        }],
      };
    },
  );

  server.resource(
    'design-rules',
    'resource://project/current/pcb/design-rules',
    async (uri) => {
      const res = await domain.request(BridgeCommand.GET_DESIGN_RULES);
      return {
        contents: [{
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(res, null, 2),
        }],
      };
    },
  );

  server.resource(
    'drc-latest',
    'resource://project/current/drc/latest',
    async (uri) => {
      const res = await domain.request(BridgeCommand.GET_DRC_RESULT);
      return {
        contents: [{
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(res, null, 2),
        }],
      };
    },
  );

  server.resource(
    'erc-latest',
    'resource://project/current/erc/latest',
    async (uri) => {
      const res = await domain.request(BridgeCommand.GET_ERC_RESULT);
      return {
        contents: [{
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(res, null, 2),
        }],
      };
    },
  );

  // ── 专业规则 Resources（静态文档）──
  for (const [ruleKey, content] of Object.entries(RULE_DOCS)) {
    server.resource(
      `rule-${ruleKey}`,
      `resource://rules/${ruleKey}`,
      async (uri) => ({
        contents: [{ uri: uri.href, mimeType: 'text/markdown', text: content }],
      }),
    );
  }

  // ── 参考设计 Resources（静态模板）──
  for (const [refKey, content] of Object.entries(REFERENCE_DESIGNS)) {
    server.resource(
      `reference-${refKey}`,
      `resource://reference/${refKey}`,
      async (uri) => ({
        contents: [{ uri: uri.href, mimeType: 'text/markdown', text: content }],
      }),
    );
  }

  // ── 推荐器件库 Resources（静态文档）──
  for (const [libKey, content] of Object.entries(LIBRARY_DOCS)) {
    server.resource(
      `library-${libKey}`,
      `resource://library/${libKey}`,
      async (uri) => ({
        contents: [{ uri: uri.href, mimeType: 'text/markdown', text: content }],
      }),
    );
  }
}
