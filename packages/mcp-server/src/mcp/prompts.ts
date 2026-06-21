/**
 * MCP Prompts 注册
 *
 * Prompts 提供标准化工作流，约束 AI 在设计/布局/布线/审查/导出时的步骤。
 * 注意: Prompt 是软约束，真正门禁在 Tools 层。
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

export function registerPrompts(server: McpServer): void {
  // 原理图设计流程
  server.prompt(
    'schematic-design-flow',
    '原理图设计标准流程',
    async () => ({
      messages: [{
        role: 'assistant',
        content: {
          type: 'text',
          text: `# 原理图设计流程

请按以下步骤进行原理图设计:

1. **需求拆解**: 理解功能需求，确定需要哪些功能模块（电源、主控、通信、传感器等）
2. **器件选型**: 从器件库选择合适的器件，优先使用推荐器件（resource://library/preferred-components）
3. **创建模块**: 按功能模块组织原理图，每页一个功能模块
4. **连接网络**: 用导线和网络标签连接器件，注意电源和地网络
5. **添加保护和去耦**: 为每个 IC 添加去耦电容，为输入添加保护
6. **运行 ERC**: 调用 run_erc 工具检查电气规则
7. **修正错误**: 根据 ERC 结果修正未连接引脚、冲突等问题

## 注意事项
- 调用 list_schematic_components 确认已有器件
- 调用 find_unconnected_pins 检查遗漏的连接
- 去耦电容规则见 resource://rules/decoupling`,
        },
      }],
    }),
  );

  // PCB 布局流程
  server.prompt(
    'pcb-placement-flow',
    'PCB 布局标准流程',
    async () => ({
      messages: [{
        role: 'assistant',
        content: {
          type: 'text',
          text: `# PCB 布局流程

1. **识别功能模块**: 调用 list_pcb_components 了解器件清单，按功能分组
2. **先放连接器和板框器件**: 接口器件定位决定整体布局
3. **再放电源和主控**: 电源靠近输入，主控居中
4. **关键器件方向**: 晶振靠近 MCU，USB 接口对齐板边
5. **检查去耦距离**: 调用 check_decoupling_caps 验证去耦电容位置
6. **检查器件间距**: 调用 measure_distance 验证关键器件间距

## 设计规则
- 读取 resource://project/current/pcb/design-rules 了解当前规则
- 读取 resource://rules/general-pcb-layout 了解布局规范`,
        },
      }],
    }),
  );

  // PCB 布线流程
  server.prompt(
    'pcb-routing-flow',
    'PCB 布线标准流程',
    async () => ({
      messages: [{
        role: 'assistant',
        content: {
          type: 'text',
          text: `# PCB 布线流程

1. **先电源和地**: 电源走线优先加粗，地用铺铜
2. **再高速和敏感信号**: USB 差分对、晶振、时钟信号
3. **最后普通信号**: 一般信号线

## 每一步检查
- 电源线宽: 调用 check_power_trace_width
- USB 差分对: 调用 check_usb_diff_pair（后续实现）
- 完成后: 调用 run_drc 检查设计规则

## 注意
- 读取 resource://rules/usb-layout 了解 USB 布线规范
- 读取 resource://rules/power-integrity 了解电源规则`,
        },
      }],
    }),
  );

  // 设计审查流程
  server.prompt(
    'pcb-review-flow',
    '设计审查标准流程（AI 专业审查）',
    async () => ({
      messages: [{
        role: 'assistant',
        content: {
          type: 'text',
          text: `# 设计审查流程

按以下步骤对当前工程进行专业审查:

1. **读取工程摘要**: 调用 get_project_summary
2. **读取 ERC/DRC 结果**: 调用 get_erc_result 和 get_drc_result（若未运行则先 run_erc / run_drc）
3. **运行专项检查**:
   - check_decoupling_caps（去耦电容）
   - check_power_trace_width（电源线宽）
4. **按 P0-P3 分类问题**:
   - P0: 硬错误（短路、电源未连接、封装缺失）——必须修复
   - P1: 高优先级（去耦远、线宽不足）——强烈建议修复
   - P2: 优化项（丝印、测试点）
   - P3: 风格偏好
5. **给出风险报告**: 汇总问题、风险等级、修正建议

## 输出格式
\`\`\`
## 设计审查报告
- P0 问题: N 个（必须修复）
- P1 问题: N 个（强烈建议修复）
- P2 优化项: N 个
- 整体评分: XX/100

### 问题清单
| 级别 | 位置 | 问题 | 建议 |
\`\`\``,
        },
      }],
    }),
  );

  // ── 阶段三：设计-检查-修正闭环 ──
  server.prompt(
    'design-check-fix-loop',
    'AI 设计-检查-修正闭环工作流（迭代直到通过或达最大次数）',
    async () => ({
      messages: [{
        role: 'assistant',
        content: {
          type: 'text',
          text: `# 设计-检查-修正闭环工作流

按以下循环迭代，直到 P0 错误为 0 或达到最大迭代次数（建议 5 次）:

## 每次迭代步骤

### 1. 设计/修改
- 使用模块设计工具（design_ldo_power_module / design_power_input_module / design_mcu_minimum_system）
- 或使用原子写入工具（add_decoupling_capacitor / place_component / move_component / rotate_component）
- 先用 dry_run=true 预览，确认无误后再实际执行

### 2. 检查
- 调用 run_erc 检查原理图电气规则
- 调用 run_drc 检查 PCB 设计规则
- 调用专项检查: check_decoupling_caps / check_power_trace_width
- 调用 export_design_report 获取综合报告

### 3. 分析违规
- 读取检查结果中的 violations 列表
- 每个 violation 包含:
  - severity: P0(必须修) / P1(建议修) / P2(优化) / P3(风格)
  - targets: 问题器件位号
  - measuredValue vs expectedValue: 量化对比
  - fixHint: 修正建议

### 4. 修正
- 根据 fixHint 调用对应工具修正
- P0 问题必须修正，P1 强烈建议修正

### 5. 重新检查
- 回到步骤 2，验证修正是否有效
- 若连续 2 次检查结果无变化，停止迭代并报告

## 输出格式
\`\`\`
## 闭环报告
- 迭代次数: N
- 初始 P0: X → 最终 P0: Y
- 修正操作: [列表]
- 剩余问题: [列表]
- 状态: 通过/需人工介入
\`\`\``,
        },
      }],
    }),
  );

  // ── 阶段三：原理图自动设计 ──
  server.prompt(
    'auto-schematic-design',
    '原理图自动设计流程（从需求到完整原理图）',
    async () => ({
      messages: [{
        role: 'assistant',
        content: {
          type: 'text',
          text: `# 原理图自动设计流程

## 1. 需求分析
- 确定功能模块: 电源、主控、通信、传感器、显示等
- 确定电源架构: 输入电压 → LDO/DCDC → 各路供电

## 2. 器件选型
- 调用 search_device 搜索器件（如 "STM32F103"）
- 调用 get_device_detail 获取器件详情
- 读取 resource://library/common-ldo / common-mcu 了解推荐器件

## 3. 模块化设计（按功能分页）
- 电源输入: design_power_input_module（USB-C + ESD + TVS）
- LDO 稳压: design_ldo_power_module（vin=5, vout=3.3）
- MCU 最小系统: design_mcu_minimum_system（mcuPart="STM32F103C8T6"）
- 每个模块先用 dry_run=true 预览

## 4. 连接模块
- 使用 connect_pins 连接各模块的电源和通信信号
- 使用 create_net_label 创建网络标签
- 使用 add_power_port / add_ground_port 添加电源地符号

## 5. 运行 ERC
- 调用 run_erc 检查电气规则
- 调用 find_unconnected_pins 查找未连接引脚
- 修正所有 P0 错误

## 6. 参考资源
- resource://reference/ldo-3v3-supply: LDO 电路模板
- resource://reference/usb-c-5v-input: 电源输入模板
- resource://reference/stm32-minimum-system: MCU 最小系统模板`,
        },
      }],
    }),
  );

  // ── 阶段三：PCB 自动布局布线 ──
  server.prompt(
    'auto-pcb-layout-routing',
    'PCB 自动布局与布线流程',
    async () => ({
      messages: [{
        role: 'assistant',
        content: {
          type: 'text',
          text: `# PCB 自动布局与布线流程

## 1. 读取设计数据
- 调用 list_pcb_components 了解器件清单
- 调用 get_board_outline 获取板框
- 调用 get_design_rules 获取设计规则（最小线宽/间距）

## 2. 布局（按功能模块）
- 先放接口器件（连接器对齐板边）
- 再放电源（LDO 靠近输入，去耦电容靠近 IC 电源脚）
- 再放主控（居中）
- 晶振靠近 MCU
- 使用 move_component / rotate_component 调整位置
- 每次调整后调用 measure_distance 验证间距

## 3. 布线
- 先电源和地: set_net_trace_width 设置电源线宽（≥0.3mm）
- 用 route_net_segment 连接电源走线
- 加过孔 add_via 换层
- 再高速信号: USB 差分对（route_net_segment + set_net_trace_width）
- 最后普通信号

## 4. 检查与修正（闭环）
- 调用 run_drc 检查设计规则
- 调用 check_decoupling_caps 验证去耦电容
- 调用 check_power_trace_width 验证电源线宽
- 根据违规结果修正布局布线
- 循环直到 DRC 通过

## 5. 最终验证
- 调用 score_overall_design 获取综合评分
- 调用 export_design_report 生成报告`,
        },
      }],
    }),
  );
}
