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
testPaths: ["tests/capabilities/delivery/service.test.ts", "tests/capabilities/endpoint/service.test.ts", "tests/capabilities/tasking/service.test.ts", "tests/configuration/wakeflow-config.test.ts", "tests/contracts/identity/wakeflow-durable-id.test.ts", "tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts", "tests/entrypoints/wakeflow-public-mcp-catalog.test.ts", "tests/governance/demand/demand-append.test.ts", "tests/hosts/claude-code/claude-code-window-presence-steps.test.ts"]
refreshTriggers: [".dependency-cruiser.cjs", "src/contracts/vocabulary/wakeflow-tool-names.ts", "tooling/architecture/layer-map.cjs"]
sourceFingerprint: "sha256:2b828cbe5fd7f5c24c9f11d676ac298c91293dc49bfc909a72487e0c521506c7"
---

# 从组合根到追加外壳的导入

两个宿主从不同的入口启动。沿图找到 `wakeflow-public-mcp-server.ts`，再看它直接引用的两个文件。

- **工具目录** `wakeflow-public-mcp-catalog.ts` 决定有哪些工具。沿着规划工具 `tasking/tool.ts` 继续看，`demand-append-tool.ts` 负责把合同和业务规则组装成工具，真正执行请求时才进入 `command-shell.ts`。
- **协议适配** `wakeflow-public-mcp-tool.ts` 负责登记和响应调用。它从参数取得工具集合，所以不需要从它再画一条指向规划切片的直接导入。

这解释了两个不同的问题。查“为什么能看到这个工具”沿目录读，查“这个请求怎么执行”转到[目录注册与调用回调](runtime-call-flow.md)。

```mermaid
flowchart TB
  accTitle: 从组合根到追加外壳的导入
  accDescr: 两种宿主入口共享服务与工具目录，规划工具通过应用层工厂接入内核。
  subgraph HOST_ENTRY["①两种宿主入口"]
    C["[源码] C Claude 入口 · claude-code-wakeflow-mcp.ts"]
    D["[源码] D Codex 入口 · codex-wakeflow-mcp.ts"]
  end
  subgraph ROOTS["②服务与工具目录"]
    M["[源码] M 服务工厂 · wakeflow-public-mcp-server.ts"]
    L["[源码] L 工具目录 · wakeflow-public-mcp-catalog.ts"]
    B["[源码] B 协议适配 · wakeflow-public-mcp-tool.ts"]
  end
  subgraph DOMAIN["③规划切片"]
    P["[源码] P 规划工具 · tool.ts"]
  end
  subgraph SHARED["④应用与内核"]
    A["[源码] A 追加工厂 · demand-append-tool.ts"]
    K["[源码] K 命令外壳 · command-shell.ts"]
  end
  C -->|"E-0102-01 导入值"| M
  D -->|"E-0102-02 导入值"| M
  M -->|"E-0102-03 导入值"| L
  M -->|"E-0102-04 导入值"| B
  L -->|"E-0102-05 导入值"| P
  P -->|"E-0102-06 导入值"| A
  A -->|"E-0102-07 导入值与类型"| K
```

### 本图术语说明

两种宿主入口共享服务与工具目录，规划工具通过应用层工厂接入内核。顺着文件名读时，先定位 `tasking/tool.ts`，再核对它导入的 `defineDemandAppendTool`。`command-shell.ts` 同时提供运行时函数和编译期执行选项类型。

图中只保留这条路径涉及的直接引用。图上的**值**包括函数、类和常量，**类型**只参与编译检查。文件箭头不表示调用次序。表中列出导入成员，测试列标明相邻行为的断言。 [完整静态引用](../../plans/review-2026-12-12-1.4.12/import-graph.json)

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
| `E-0102-01` | C → M | 导入值 | Claude Code 的工厂与标准输入输出入口都委托共享模块。值　`createWakeflowMcpServer`、`runWakeflowMcp` | `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#createClaudeCodeWakeflowMcpServer`，对比两个组合根列出的工具 |
| `E-0102-02` | D → M | 导入值 | Codex 的两种入口注入自己的宿主运行时。值　`createWakeflowMcpServer`、`runWakeflowMcp` | `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#createCodexWakeflowMcpServer`，比对 Codex 目录 |
| `E-0102-03` | M → L | 导入值 | 服务工厂的默认工具集合取自这一目录。值　`WAKEFLOW_PUBLIC_TOOLS` | `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#WAKEFLOW_PUBLIC_TOOLS`，检查唯一名称、成对 Schema 与目录顺序 |
| `E-0102-04` | M → B | 导入值 | 注册函数接收可见工具清单与调用守卫。值　`registerWakeflowPublicMcpCatalog` | `tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts#registerWakeflowPublicMcpCatalog`，捕获登记回调并核对同名替身收到的运行时、信号与写者戳 |
| `E-0102-05` | L → P | 导入值 | 目录键 wakeflow_plan_target_task 指向规划工具值。值　`PLAN_TARGET_TASK_TOOL` | `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#WAKEFLOW_PUBLIC_TOOLS`，检查唯一名称、成对 Schema 与目录顺序 |
| `E-0102-06` | P → A | 导入值 | 模块装载时把合同和规格交给工厂，得到可调用的工具。值　`defineDemandAppendTool` | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，经规划夹具检查首次提交与同键重放 |
| `E-0102-07` | A → K | 导入值与类型 | 真正调用工具时才进入命令外壳，执行选项仅是类型约束。值　`runCommandShell`。类型　`CommandExecution` | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，经规划夹具检查首次提交与同键重放 |

## 九层在投递切片中的直接引用

同一个 `tool.ts` 文件名在两个图中代表不同的能力。第一张是规划，第二张是投递。交互图点选文件可查完整路径，下表使用画布上的文件名，图后证据表再按编号定位。

| 从哪里读 | 实际引用 | 能解释什么 |
| --- | --- | --- |
| 应用与治理 | `tool.ts` → `demand-append-tool.ts` → `demand-append.ts` → `error.ts` | 投递使用共用追加协议，拒绝通过内核构造 |
| 路由与身份 | `delivery/service.ts` → `wakeflow-window-route.ts` → `wakeflow-config.ts` | 路由模块只把配置模型当参数类型。配置模块另经 `wakeflow-durable-id.ts` 引用 `uuid-v4.ts` |
| 宿主接入 | `claude-code-host.ts` 和 `demand-append-tool.ts` 都指向 `wakeflow-host.ts` | 宿主按接口实现值，应用层按配置选视图。实际选择发生在 `openDemandAppendScope`，图中没有从宿主到治理的调用 |

运行时另看[投递怎样读取证据](../06-implementation-delivery-review/runtime-call-flow.md)，两套宿主端口见[执行端点依赖](../09-public-mcp-host-seams/file-dependencies.md)。

```mermaid
flowchart TB
  accTitle: 九层在投递切片中的直接引用
  accDescr: 两条投递引用分支合起来覆盖九层，图中有两处纯类型边。
  subgraph ROOTS["工具目录"]
    Z9["[源码] Z9 入口目录 · wakeflow-public-mcp-catalog.ts"]
  end
  subgraph DOMAIN["能力与治理"]
    Z8["[源码] Z8 投递能力 · tool.ts"]
    ZC["[源码] ZC 投递决策 · service.ts"]
    Z5["[源码] Z5 事件追加 · demand-append.ts"]
  end
  subgraph SHARED["应用及共享模块"]
    Z7["[源码] Z7 应用工厂 · demand-append-tool.ts"]
    Z6["[源码] Z6 宿主视图 · wakeflow-host.ts"]
    ZR["[源码] ZR 窗口路由 · wakeflow-window-route.ts"]
    Z4["[源码] Z4 配置模型 · wakeflow-config.ts"]
    Z3["[源码] Z3 内核拒绝 · error.ts"]
    Z2["[源码] Z2 标识解析 · wakeflow-durable-id.ts"]
    Z1["[源码] Z1 基础词法 · uuid-v4.ts"]
  end
  subgraph HOST_IMPL["宿主实现"]
    ZH["[源码] ZH 宿主适配 · claude-code-host.ts"]
  end
  Z9 -->|"E-0151-01 导入值"| Z8
  Z8 -->|"E-0151-02 导入值"| Z7
  Z8 -->|"E-0151-03 导入值"| ZC
  Z7 -->|"E-0151-04 导入值与类型"| Z6
  Z7 -->|"E-0151-05 导入值与类型"| Z5
  Z5 -->|"E-0151-06 导入值"| Z3
  ZC -->|"E-0151-07 导入值与类型"| ZR
  ZR -->|"E-0151-08 仅导入类型"| Z4
  Z4 -->|"E-0151-09 导入值与类型"| Z2
  Z2 -->|"E-0151-10 导入值与类型"| Z1
  ZH -->|"E-0151-11 仅导入类型"| Z6
```

### 本图术语说明

两条投递引用分支合起来覆盖九层，图中有两处纯类型边。Z9 到 Z1 的数字标层号。Z8 与 ZC 在能力层，ZH 在同级的宿主层，ZR 在工作区层。ZH 独立指向 Z6，是另一份实现对同一个接口的依赖。

图上的**值**包括函数、类和常量，**类型**只参与编译检查。文件箭头不表示调用次序。表中列出导入成员，测试列标明相邻行为的断言。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| Z9 | `src/entrypoints/wakeflow-public-mcp-catalog.ts#WAKEFLOW_PUBLIC_TOOLS` | 入口目录 | 选择各切片已登记的工具 |
| Z8 | `src/capabilities/delivery/tool.ts#PREPARE_DELIVERY_TOOL` | 投递能力 | 绑定准备投递的规格 |
| Z7 | `src/application/command/demand-append-tool.ts#defineDemandAppendTool` | 应用工厂 | 承接追加命令 |
| Z6 | `src/workspace/host/wakeflow-host.ts#resolveWakeflowHostView` | 宿主视图 | 选取配置对应的宿主视图 |
| Z5 | `src/governance/demand/demand-append.ts#appendDemandCommand` | 事件追加 | 按预期修订处理领域命令 |
| Z4 | `src/configuration/wakeflow-config.ts#parseWakeflowConfig` | 配置模型 | 从配置文档准入索引输入 |
| Z3 | `src/kernel/error.ts#fail` | 内核拒绝 | 规范错误的构造出口 |
| Z2 | `src/contracts/identity/wakeflow-durable-id.ts#parseWakeflowDurableId` | 标识解析 | 从带有类别前缀的持久标识取出 UUID |
| Z1 | `src/foundation/identity/uuid-v4.ts#parseUuidV4` | 基础词法 | 验证底层标识 |
| ZC | `src/capabilities/delivery/service.ts#decidePrepare` | 投递决策 | 从能力读取路线 |
| ZR | `src/workspace/host/wakeflow-window-route.ts#resolveWakeflowWindowRoute` | 窗口路由 | 结合配置与绑定 |
| ZH | `src/hosts/claude-code/claude-code-host.ts#CLAUDE_CODE_HOST` | 宿主适配 | 实现工作区约定的宿主值 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0151-01` | Z9 → Z8 | 导入值 | 同一模块提供准备、记录结局和换代三个工具值。值　`PREPARE_DELIVERY_TOOL`、`REARM_DELIVERY_TOOL`、`RECORD_DELIVERY_OUTCOME_TOOL` | `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#WAKEFLOW_PUBLIC_TOOLS`，核对目录的工具集合 |
| `E-0151-02` | Z8 → Z7 | 导入值 | 三个投递工具各自使用同一个追加工厂。值　`defineDemandAppendTool` | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，经准备投递走追加与路由 |
| `E-0151-03` | Z8 → ZC | 导入值 | 准备、记结局和换代各有不同的规格对象。值　`PREPARE_DELIVERY_SPEC`、`REARM_DELIVERY_SPEC`、`RECORD_DELIVERY_OUTCOME_SPEC` | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，经准备投递走追加与路由 |
| `E-0151-04` | Z7 → Z6 | 导入值与类型 | 打开作用域时按当前宿主和配置选出传输视图。值　`resolveWakeflowHostView`。类型　`WakeflowHostRuntime`、`WakeflowHostView` | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，经准备投递走追加与路由 |
| `E-0151-05` | Z7 → Z5 | 导入值与类型 | 应用层把命令交给治理层，并在返回时取提交回执。值　`appendDemandCommand`、`closeDemandToolAuthority`、`demandAppendReceipt`、`demandEventLookup`、`openDemandToolAuthority`。类型　`DemandAppendEventType`、`DemandAppendRequest`、`DemandAppendSteps`、`DemandEventLookup` | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，经准备投递走追加与路由 |
| `E-0151-06` | Z5 → Z3 | 导入值 | 幂等键与请求摘要冲突时，治理层经内核构造带字段的拒绝。值　`fail` | 间接覆盖：`tests/governance/demand/demand-append.test.ts#appendDemandCommand`，同键异请求核对 idempotency-mismatch、request-digest 及请求字段 |
| `E-0151-07` | ZC → ZR | 导入值与类型 | 投递服务用同一模块读取绑定、取得路线和观察。值　`readWakeflowSessionRecords`、`readWakeflowWindowBinding`、`readWakeflowWindowBindings`、`resolveWakeflowWindowRoute`。类型　`WakeflowWindowRoute` | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，经准备投递走追加与路由 |
| `E-0151-08` | ZR → Z4 | 仅导入类型 | 路由参数使用配置模型类型，不沿此边加载配置解析器。类型　`WakeflowConfigModel` | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，经工具验证所选路线。类型引用本身由导入声明核对 |
| `E-0151-09` | Z4 → Z2 | 导入值与类型 | 配置先经合同检查，再抽取标识的 UUID 检查跨类别重复。值　`parseWakeflowDurableId`、`WakeflowDurableIdError`。类型　`WakeflowDurableId` | 间接覆盖：`tests/configuration/wakeflow-config.test.ts#parseWakeflowConfig`，把同一 UUID 用于两个类别，断言 identifier-collision |
| `E-0151-10` | Z2 → Z1 | 导入值与类型 | 身份模块复用基础 UUID 的创建、前缀和词法解析。值　`createUuidV4`、`parseUuidV4`、`prefixUuidV4`、`UuidV4Error`。类型　`PrefixedUuidV4`、`UuidV4` | `tests/contracts/identity/wakeflow-durable-id.test.ts#parseWakeflowDurableIdOfKind`，核对词法与类别不匹配 |
| `E-0151-11` | ZH → Z6 | 仅导入类型 | Claude Code 用工作区接口约束宿主值与传输表，运行时的端口实现来自宿主自己的模块。类型　`WakeflowHost`、`WakeflowHostTransport` | 间接覆盖：`tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeDesktopWindowTransportPort`，断言桌面端口的行为。类型关系取自宿主文件的 import type |

## 合同定位

- `src/contracts/schemas/configuration/wakeflow-config.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json`
- `src/contracts/schemas/foundation/uuid-v4.schema.json`
- `src/contracts/schemas/identity/wakeflow-durable-id-kind.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [目录注册与调用回调](./runtime-call-flow.md)
