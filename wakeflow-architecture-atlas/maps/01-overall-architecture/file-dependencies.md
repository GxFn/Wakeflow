---
diagramId: "ts-01-file-dependencies"
viewType: "file-dependency"
truthKind: "current-code"
reviewDepth: "L3"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/application/command/demand-append-tool.ts", "src/capabilities/delivery/service.ts", "src/capabilities/delivery/tool.ts", "src/capabilities/tasking/tool.ts", "src/configuration/wakeflow-config.ts", "src/contracts/identity/wakeflow-durable-id.ts", "src/entrypoints/claude-code-wakeflow-mcp.ts", "src/entrypoints/codex-wakeflow-mcp.ts", "src/entrypoints/wakeflow-public-mcp-catalog.ts", "src/entrypoints/wakeflow-public-mcp-server.ts", "src/entrypoints/wakeflow-public-mcp-tool.ts", "src/foundation/identity/uuid-v4.ts", "src/governance/demand/demand-append.ts", "src/hosts/claude-code/claude-code-host.ts", "src/kernel/command-shell.ts", "src/kernel/error.ts", "src/workspace/host/wakeflow-host.ts", "src/workspace/host/wakeflow-window-route.ts"]
schemaPaths: ["src/contracts/schemas/configuration/wakeflow-config.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json", "src/contracts/schemas/foundation/uuid-v4.schema.json", "src/contracts/schemas/identity/wakeflow-durable-id-kind.schema.json"]
testPaths: ["tests/capabilities/delivery/service.test.ts", "tests/capabilities/endpoint/service.test.ts", "tests/capabilities/tasking/service.test.ts", "tests/contracts/identity/wakeflow-durable-id.test.ts", "tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts", "tests/entrypoints/wakeflow-public-mcp-catalog.test.ts"]
refreshTriggers: [".dependency-cruiser.cjs", "src/contracts/vocabulary/wakeflow-tool-names.ts", "tooling/architecture/layer-map.cjs"]
sourceFingerprint: "sha256:30a30f854b18b957cbfd54fdc08853f5a6a0695110a756ff8d1e3d8b04fbc85f"
---

# 从组合根到追加外壳的导入

入口直接取共享工厂，目录取规划工具，工厂再引用内核。

```mermaid
flowchart TB
  accTitle: 从组合根到追加外壳的导入
  accDescr: 入口直接取共享工厂，目录取规划工具，工厂再引用内核。
  subgraph G0["共享源码"]
    C["[源码] C Claude 入口 · claude-code-wakeflow-mcp.ts"]
    D["[源码] D Codex 入口 · codex-wakeflow-mcp.ts"]
    M["[源码] M 服务工厂 · wakeflow-public-mcp-server.ts"]
    L["[源码] L 工具目录 · wakeflow-public-mcp-catalog.ts"]
    B["[源码] B 协议适配 · wakeflow-public-mcp-tool.ts"]
    P["[源码] P 规划工具 · tool.ts"]
    A["[源码] A 追加工厂 · demand-append-tool.ts"]
    K["[源码] K 命令外壳 · command-shell.ts"]
  end
  C -->|"E-0102-01 导入"| M
  D -->|"E-0102-02 导入"| M
  M -->|"E-0102-03 导入"| L
  M -->|"E-0102-04 导入"| B
  L -->|"E-0102-05 导入"| P
  P -->|"E-0102-06 导入"| A
  A -->|"E-0102-07 导入"| K
```

### 本图术语说明

箭头只表示直接模块引用，含类型。节点编号区分同名文件。按本题折叠未展开的公共模块与生成文件，[完整 TS 邻接表](../../plans/review-2026-12-12-1.4.12/import-graph.json)保留其余内部边。测试列说明所用行为入口，导入本身由 SWC 解析。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| C | `src/entrypoints/claude-code-wakeflow-mcp.ts#createClaudeCodeWakeflowMcpServer` | Claude 入口 | 本宿主运行时与对端数据装配成服务 |
| D | `src/entrypoints/codex-wakeflow-mcp.ts#createCodexWakeflowMcpServer` | Codex 入口 | 固定本宿主，复用同一服务工厂 |
| M | `src/entrypoints/wakeflow-public-mcp-server.ts#createWakeflowMcpServer` | 服务工厂 | 按角色给登记器传可见清单和调用守卫 |
| L | `src/entrypoints/wakeflow-public-mcp-catalog.ts#WAKEFLOW_PUBLIC_TOOLS` | 工具目录 | 将具名工具按登记顺序冻结为数组 |
| B | `src/entrypoints/wakeflow-public-mcp-tool.ts#registerWakeflowPublicMcpCatalog` | 协议适配 | 把请求交工具，把返回值包装为协议结果 |
| P | `src/capabilities/tasking/tool.ts#PLAN_TARGET_TASK_TOOL` | 规划工具 | 合同与规格共同生成一次追加入口 |
| A | `src/application/command/demand-append-tool.ts#defineDemandAppendTool` | 追加工厂 | 共享作用域下解析、追加、结算并派生下一步 |
| K | `src/kernel/command-shell.ts#runCommandShell` | 命令外壳 | 接受原始输入，管理作用域与清理 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0102-01` | C → M | 导入 | 直接引用 `createWakeflowMcpServer, runWakeflowMcp` | `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#createClaudeCodeWakeflowMcpServer`，对比两个组合根列出的工具 |
| `E-0102-02` | D → M | 导入 | 直接引用 `createWakeflowMcpServer, runWakeflowMcp` | `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#createCodexWakeflowMcpServer`，比对 Codex 目录 |
| `E-0102-03` | M → L | 导入 | 直接引用 `WAKEFLOW_PUBLIC_TOOLS` | `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#WAKEFLOW_PUBLIC_TOOLS`，检查唯一名称、成对 Schema 与目录顺序 |
| `E-0102-04` | M → B | 导入 | 直接引用 `registerWakeflowPublicMcpCatalog` | `tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts#registerWakeflowPublicMcpCatalog`，捕获登记回调并核对同名替身收到的运行时、信号与写者戳 |
| `E-0102-05` | L → P | 导入 | 直接引用 `PLAN_TARGET_TASK_TOOL` | `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#WAKEFLOW_PUBLIC_TOOLS`，检查唯一名称、成对 Schema 与目录顺序 |
| `E-0102-06` | P → A | 导入 | 直接引用 `defineDemandAppendTool` | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，经规划夹具检查首次提交与同键重放 |
| `E-0102-07` | A → K | 导入 | 直接引用 `type CommandExecution, runCommandShell` | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，经规划夹具检查首次提交与同键重放 |

## 九层在投递切片中的直接引用

以准备投递为入口，向下追踪两支引用。宿主和能力都可引用工作区，宿主不接触治理层。

```mermaid
flowchart TB
  accTitle: 九层在投递切片中的直接引用
  accDescr: 以准备投递为入口，向下追踪两支引用。
  subgraph G0["共享源码"]
    Z9["[源码] Z9 入口目录 · wakeflow-public-mcp-catalog.ts"]
    Z8["[源码] Z8 投递能力 · tool.ts"]
    Z7["[源码] Z7 应用工厂 · demand-append-tool.ts"]
    Z6["[源码] Z6 宿主视图 · wakeflow-host.ts"]
    Z5["[源码] Z5 事件追加 · demand-append.ts"]
    Z4["[源码] Z4 配置模型 · wakeflow-config.ts"]
    Z3["[源码] Z3 内核拒绝 · error.ts"]
    Z2["[源码] Z2 合同身份 · wakeflow-durable-id.ts"]
    Z1["[源码] Z1 基础词法 · uuid-v4.ts"]
    ZC["[源码] ZC 投递决策 · service.ts"]
    ZR["[源码] ZR 窗口路由 · wakeflow-window-route.ts"]
  end
  subgraph G1["宿主适配"]
    ZH["[源码] ZH 宿主适配 · claude-code-host.ts"]
  end
  Z9 -->|"E-0151-01 导入"| Z8
  Z8 -->|"E-0151-02 导入"| Z7
  Z8 -->|"E-0151-03 导入"| ZC
  Z7 -->|"E-0151-04 导入"| Z6
  Z7 -->|"E-0151-05 导入"| Z5
  Z5 -->|"E-0151-06 导入"| Z3
  ZC -->|"E-0151-07 导入"| ZR
  ZR -->|"E-0151-08 导入类型"| Z4
  Z4 -->|"E-0151-09 导入"| Z2
  Z2 -->|"E-0151-10 导入"| Z1
  ZH -->|"E-0151-11 导入类型"| Z6
```

### 本图术语说明

箭头只表示直接模块引用，含类型。节点编号区分同名文件。按本题折叠未展开的公共模块与生成文件，[完整 TS 邻接表](../../plans/review-2026-12-12-1.4.12/import-graph.json)保留其余内部边。测试列说明所用行为入口，导入本身由 SWC 解析。

Z9 到 Z1 的数字对应九个技术层级。ZC 与 ZH 并列第八层，ZR 属第六层。引入类型只形成编译期约束。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| Z9 | `src/entrypoints/wakeflow-public-mcp-catalog.ts#WAKEFLOW_PUBLIC_TOOLS` | 入口目录 | 选择各切片已登记的工具 |
| Z8 | `src/capabilities/delivery/tool.ts#PREPARE_DELIVERY_TOOL` | 投递能力 | 绑定准备投递的规格 |
| Z7 | `src/application/command/demand-append-tool.ts#defineDemandAppendTool` | 应用工厂 | 承接追加命令 |
| Z6 | `src/workspace/host/wakeflow-host.ts#resolveWakeflowHostView` | 宿主视图 | 选取配置对应的宿主视图 |
| Z5 | `src/governance/demand/demand-append.ts#appendDemandCommand` | 事件追加 | 按预期修订处理领域命令 |
| Z4 | `src/configuration/wakeflow-config.ts#parseWakeflowConfig` | 配置模型 | 从配置文档准入索引输入 |
| Z3 | `src/kernel/error.ts#fail` | 内核拒绝 | 规范错误的构造出口 |
| Z2 | `src/contracts/identity/wakeflow-durable-id.ts#parseWakeflowDurableIdOfKind` | 合同身份 | 解析有类别的耐久标识 |
| Z1 | `src/foundation/identity/uuid-v4.ts#parseUuidV4` | 基础词法 | 验证底层标识 |
| ZC | `src/capabilities/delivery/service.ts#decidePrepare` | 投递决策 | 从能力读取路线 |
| ZR | `src/workspace/host/wakeflow-window-route.ts#resolveWakeflowWindowRoute` | 窗口路由 | 结合配置与绑定 |
| ZH | `src/hosts/claude-code/claude-code-host.ts#CLAUDE_CODE_HOST` | 宿主适配 | 实现工作区约定的宿主值 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0151-01` | Z9 → Z8 | 导入 | 直接引用 `PREPARE_DELIVERY_TOOL, REARM_DELIVERY_TOOL, RECORD_DELIVERY_OUTCOME_TOOL` | `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#WAKEFLOW_PUBLIC_TOOLS`，核对目录的工具集合 |
| `E-0151-02` | Z8 → Z7 | 导入 | 直接引用 `defineDemandAppendTool` | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，经准备投递走追加与路由 |
| `E-0151-03` | Z8 → ZC | 导入 | 直接引用 `PREPARE_DELIVERY_SPEC, REARM_DELIVERY_SPEC, RECORD_DELIVERY_OUTCOME_SPEC` | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，经准备投递走追加与路由 |
| `E-0151-04` | Z7 → Z6 | 导入 | 直接引用 `resolveWakeflowHostView, type WakeflowHostRuntime, type WakeflowHostView` | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，经准备投递走追加与路由 |
| `E-0151-05` | Z7 → Z5 | 导入 | 直接引用 `appendDemandCommand, closeDemandToolAuthority, type DemandAppendEventType, type DemandAppendRequest, type DemandAppendSteps, type DemandEventLookup, demandAppendReceipt, demandEventLookup, openDemandToolAuthority` | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，经准备投递走追加与路由 |
| `E-0151-06` | Z5 → Z3 | 导入 | 直接引用 `fail` | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，经准备投递走追加与路由 |
| `E-0151-07` | ZC → ZR | 导入 | 直接引用 `readWakeflowSessionRecords, readWakeflowWindowBinding, readWakeflowWindowBindings, resolveWakeflowWindowRoute, type WakeflowWindowRoute` | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，经准备投递走追加与路由 |
| `E-0151-08` | ZR → Z4 | 导入类型 | 直接引用 `type WakeflowConfigModel` | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，经准备投递走追加与路由 |
| `E-0151-09` | Z4 → Z2 | 导入 | 直接引用 `parseWakeflowDurableId, type WakeflowDurableId, WakeflowDurableIdError` | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，经准备投递走追加与路由 |
| `E-0151-10` | Z2 → Z1 | 导入 | 直接引用 `createUuidV4, type PrefixedUuidV4, parseUuidV4, prefixUuidV4, type UuidV4, UuidV4Error` | `tests/contracts/identity/wakeflow-durable-id.test.ts#parseWakeflowDurableIdOfKind`，核对词法与类别不匹配 |
| `E-0151-11` | ZH → Z6 | 导入类型 | 直接引用 `type WakeflowHost, WakeflowHostTransport` | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，从登记入口读取宿主视图 |

## 合同定位

- `src/contracts/schemas/configuration/wakeflow-config.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json`
- `src/contracts/schemas/foundation/uuid-v4.schema.json`
- `src/contracts/schemas/identity/wakeflow-durable-id-kind.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [目录注册与调用回调](./runtime-call-flow.md)
