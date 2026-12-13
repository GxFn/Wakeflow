---
diagramId: "ts-01-readme"
viewType: "architecture"
truthKind: "current-code"
reviewDepth: "L0"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["reader", "maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/tasking/contract.ts", "src/capabilities/tasking/decide.ts", "src/capabilities/tasking/service.ts", "src/capabilities/tasking/tool.ts", "src/contracts/vocabulary/wakeflow-role-tool-access.ts", "src/entrypoints/claude-code-wakeflow-mcp.ts", "src/entrypoints/codex-wakeflow-mcp.ts", "src/entrypoints/wakeflow-public-mcp-catalog.ts", "src/entrypoints/wakeflow-public-mcp-server.ts", "src/entrypoints/wakeflow-public-mcp-tool.ts", "src/hosts/claude-code/claude-code-window-steps.ts", "src/hosts/claude-code/claude-code-window-transport-ports.ts", "src/workspace/host-runtime/wakeflow-window-transport-port.ts", "src/workspace/host/wakeflow-host.ts", "tooling/architecture/layer-map.cjs"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json"]
testPaths: ["tests/capabilities/tasking/service.test.ts", "tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts", "tests/entrypoints/wakeflow-public-mcp-catalog.test.ts", "tests/hosts/claude-code/claude-code-window-presence-steps.test.ts"]
refreshTriggers: [".dependency-cruiser.cjs", "src/contracts/vocabulary/wakeflow-tool-names.ts", "tooling/architecture/layer-map.cjs"]
sourceFingerprint: "sha256:241d0904f4e66ae43b9d2cf17448340b28045d999b59eca40202b25fea9e4364"
---

# 为什么两个宿主共用一套业务规则

同一个规划请求，无论从 Codex 还是 Claude Code 进入，都要经过相同的任务校验。**换宿主会改变窗口怎么打开、怎样证明到达，不能改变一条验收标准由谁接受。**

第一次读可先看[项目总览](../00-project-overview.md)。这里从一份任务向下找负责它的代码。

## 从一个现象找到负责的代码

| 对照情境 | 已知事实 | 可以确定什么 | 继续查证 |
| --- | --- | --- | --- |
| 看不到规划工具 | 服务按产品角色收窄了目录。产品窗口只能看到导入结果和查状态两个工具。 | **看入口层和合同层。** 服务按角色表筛选可见项。一次具体调用还要单独检查权限。 | [启动与调用授权](../09-public-mcp-host-seams/runtime-call-flow.md) · [注册位置](runtime-call-flow.md#E-0103-01) |
| 请求少了字段 | 调用 `wakeflow_plan_target_task`，没有提供必填的 `taskPackage`。 | **看请求合同。** 第 2 层的 Schema 定义必填项，第 8 层的规划工具绑定这份合同。此时还没有可供核对的任务包。 | [规划请求和结果](review-evidence.md) · [工具如何登记](README.md#E-0101-04) |
| 要求编号不存在 | 任务包结构齐全，但 Alpha 的验收锚点写成了 `ac-9`，这份需求中只有 `ac-1` 和 `ac-2`。 | **看能力层的任务规划。** 服务按记录摘要查找需求，逐项核对章节和条目。在追加规划事件之前就会报 `anchor-item-unknown`。 | [怎样构造实现任务](../05-tasking-slice/runtime-call-flow.md#E-0503-01) · [回查原始条目](../00-core-objects.md#E-OBJ-04) |
| 继续工作方式不同 | Claude Code 对同一个“继续”动作，在桌面和 tmux 中给出不同的步骤。 | **看工作区的端口和宿主实现。** tmux 给出助手步骤。桌面先让助手检查并生成文本，再由宿主工具发送。两条路线共用业务规则。 | [tmux 助手](../09-public-mcp-host-seams/window-transports.md#E-0906-03) · [桌面发送](../09-public-mcp-host-seams/window-transports.md#E-0906-04) |

## 先用三个问题理解九层

| 从上到下 | 要找的答案 | 负责的目录 |
| --- | --- | --- |
| 9、8　谁接到请求 | 入口选择宿主，能力切片处理业务。宿主适配器提供不同的窗口操作方式 | `entrypoints`、并列的 `capabilities` 和 `hosts` |
| 7、6、5　谁决定可否推进 | 应用层汇集事实，工作区提供绑定和存储入口，治理规则核对任务与事件 | `application`、`workspace`、`governance` |
| 4 到 1　共同约束是什么 | 配置定义本工作区，内核提供命令机制，合同定义形状，基础层完成读写 | `configuration`、`kernel`、`contracts`、`foundation` |

同一高度表示依赖约束，不意味着运行时要逐层调用。第八层有两个目录，所以十个目录对应九层。宿主读取工作区定义的端口，**不能直接依赖治理、应用和能力层**。规划任务的验收锚点由任务切片核对，宿主无需理解这些规则。

## 从两个入口追到同一份工具目录

**组合根**是服务启动时选定具体实现的地方。两个入口各自带上本宿主实现和另一个宿主的数据，把它们交给同一个服务工厂。下图止于工具注册，收到请求后才执行[调用回调](runtime-call-flow.md)。

```mermaid
flowchart TB
  accTitle: 为什么两个宿主共用一套业务规则
  accDescr: 两个组合根固定本宿主并携带对端数据，服务从同一个目录选择可见工具。
  subgraph G0["① 选宿主"]
    C["Claude 入口"]
    D["Codex 入口"]
  end
  subgraph G1["② 组装服务"]
    M["服务工厂"]
    L["工具目录"]
  end
  subgraph G2["③ 公开工具"]
    P["规划工具"]
    B["协议适配"]
  end
  C -->|"E-0101-01 构造"| M
  D -->|"E-0101-02 构造"| M
  M -->|"E-0101-03 读取工具目录"| L
  L -->|"E-0101-04 登记"| P
  M -->|"E-0101-05 安装"| B
```

### 本图术语说明

MCP 是宿主调用工具的协议。目录包含 21 个工具，图里只展开规划工具。服务把角色能看到的工具清单和每次调用前的权限检查一起交给协议适配器。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| C | `src/entrypoints/claude-code-wakeflow-mcp.ts#createClaudeCodeWakeflowMcpServer` | Claude 入口 | 本宿主运行时与对端数据装配成服务 |
| D | `src/entrypoints/codex-wakeflow-mcp.ts#createCodexWakeflowMcpServer` | Codex 入口 | 固定本宿主，复用同一服务工厂 |
| M | `src/entrypoints/wakeflow-public-mcp-server.ts#createWakeflowMcpServer` | 服务工厂 | 按角色给登记器传可见清单和调用守卫 |
| L | `src/entrypoints/wakeflow-public-mcp-catalog.ts#WAKEFLOW_PUBLIC_TOOLS` | 工具目录 | 将具名工具按登记顺序冻结为数组 |
| P | `src/capabilities/tasking/tool.ts#PLAN_TARGET_TASK_TOOL` | 规划工具 | 合同与规格共同生成一次追加入口 |
| B | `src/entrypoints/wakeflow-public-mcp-tool.ts#registerWakeflowPublicMcpCatalog` | 协议适配 | 把请求交工具，把返回值包装为协议结果 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0101-01` | C → M | 构造 | 传入 Claude Code 运行时，包含工作区可选的两种传输 | `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#createClaudeCodeWakeflowMcpServer`，对比两个组合根列出的工具 |
| `E-0101-02` | D → M | 构造 | Codex 运行时携带 Claude Code 的数据画像 | `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#createCodexWakeflowMcpServer`，比对 Codex 目录 |
| `E-0101-03` | M → L | 读取工具目录 | tools 缺省值为冻结数组，映射的键受 WakeflowToolName 限定 | `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#WAKEFLOW_PUBLIC_TOOLS`，检查唯一名称、成对 Schema 与目录顺序 |
| `E-0101-04` | L → P | 登记 | 名称 wakeflow_plan_target_task 指向规划切片的工具值 | `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#WAKEFLOW_PUBLIC_TOOLS`，检查唯一名称、成对 Schema 与目录顺序 |
| `E-0101-05` | M → B | 安装 | 将目录、宿主运行时、角色清单与调用授权一起交给登记器 | `tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts#registerWakeflowPublicMcpCatalog`，捕获登记回调并核对同名替身收到的运行时、信号与写者戳 |

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json`

## 静态层次与业务职责

| 自底向上 | 可见边界 | 例子 |
| --- | --- | --- |
| 1 foundation | 仅本层 | 根约束、规范 JSON、内核锁 |
| 2 contracts | 加基础层 | 生成合同、身份、工具名与角色词汇 |
| 3 kernel | 加前两层 | 命令外壳、观察文件与共享布局 |
| 4 configuration | 加前三层 | 配置模型、工作区权威 |
| 5 governance | 加前四层 | 账本、任务、事件、重放和业务读取 |
| 6 workspace | 加前五层 | 安装、绑定、宿主端口、投影 |
| 7 application | 加前六层 | 观察组合、命令工厂 |
| 8 capabilities 与 hosts | 能力可见前七层。宿主只见 1–4、6 与本层 | 十个能力切片各自登记，两个宿主实现端口 |
| 9 entrypoints | 组合根可以引用所有层 | MCP、hook 与复合命令 |

`tooling/architecture/layer-map.cjs` 的 LAYER_IMPORTS 决定层方向，SLICE_LEVELS 对五层再分级。能力之间和两宿主之间分别隔离。依赖层与职责交叉，Pod 同时描述检出和窗口，工作声明在治理层，窗口判断在应用层，执行宿主动作的主体在 MCP 服务之外。

`src/contracts/vocabulary/wakeflow-role-tool-access.ts#wakeflowRoleToolAccess` 对 Controller 返回 null。Design、Product、Test 分别列 3、2、3 项。目录收窄与逐次调用校验使用同一归属表。

## 这次定位依据哪些代码

- **工具目录**　`src/entrypoints/wakeflow-public-mcp-server.ts#createWakeflowMcpServer` 传入可见清单与调用守卫。`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#WAKEFLOW_PUBLIC_TOOLS` 核对两宿主的完整目录和各角色的工具名。
- **请求与规则**　`src/capabilities/tasking/contract.ts#PLAN_TARGET_TASK_CONTRACT` 使用成对的请求和结果 Schema。`src/capabilities/tasking/service.ts#buildImplementationPackage` 用需求正文调用 `src/capabilities/tasking/decide.ts#deriveAnchorReferenceBlockers`。未知条目和错误摘要的用例见 `tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`。
- **窗口步骤**　`src/workspace/host-runtime/wakeflow-window-transport-port.ts#WakeflowWindowTransportPort` 定义端口。两种 Claude Code 传输分别接入 `src/hosts/claude-code/claude-code-window-steps.ts#renderClaudeCodeTmuxWindowSteps` 和 `src/hosts/claude-code/claude-code-window-steps.ts#renderClaudeCodeDesktopWindowSteps`。对比见 `tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeDesktopWindowTransportPort`。

[图谱目录](../README.md) · [从组合根到追加外壳的导入](./file-dependencies.md) · [目录注册与调用回调](./runtime-call-flow.md) · [公共工具的合同与证据](./review-evidence.md) · [任务规划](../05-tasking-slice/README.md) · [公共入口与宿主](../09-public-mcp-host-seams/README.md) · [业务接力](../10-end-to-end-business-flow/README.md) · [内核与命令](../11-kernel/README.md)
