---
diagramId: "ts-01-readme"
viewType: "architecture"
truthKind: "current-code"
reviewDepth: "L0"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/tasking/tool.ts", "src/contracts/vocabulary/wakeflow-role-tool-access.ts", "src/entrypoints/claude-code-wakeflow-mcp.ts", "src/entrypoints/codex-wakeflow-mcp.ts", "src/entrypoints/wakeflow-public-mcp-catalog.ts", "src/entrypoints/wakeflow-public-mcp-server.ts", "src/entrypoints/wakeflow-public-mcp-tool.ts", "src/workspace/host/wakeflow-host.ts", "tooling/architecture/layer-map.cjs"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json"]
testPaths: ["tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts", "tests/entrypoints/wakeflow-public-mcp-catalog.test.ts"]
refreshTriggers: ["tooling/architecture/layer-map.cjs", ".dependency-cruiser.cjs", "src/contracts/vocabulary/wakeflow-tool-names.ts"]
sourceFingerprint: "sha256:404c4cafd805848ba6fac7b300e8f953ecf1329bd607985260eb3275f37b3208"
---

# 九层中的公共工具入口

两个组合根固定本宿主并携带对端数据，服务从同一个目录选择可见工具。图追踪一份规划工具如何进入服务。

```mermaid
flowchart TB
  accTitle: 九层中的公共工具入口
  accDescr: 两个组合根固定本宿主并携带对端数据，服务从同一个目录选择可见工具。
  subgraph G0["① 入口"]
    C["Claude 入口"]
    D["Codex 入口"]
  end
  subgraph G1["② 处理"]
    M["服务工厂"]
    L["工具目录"]
  end
  subgraph G2["③ 结果"]
    P["规划工具"]
    B["协议适配"]
  end
  C -->|"E-0101-01 构造"| M
  D -->|"E-0101-02 构造"| M
  M -->|"E-0101-03 取缺省目录"| L
  L -->|"E-0101-04 登记"| P
  M -->|"E-0101-05 安装"| B
```

### 本图术语说明

MCP 是宿主调用工具的协议。组合根选实现，目录收集值。这里只画装配，逐次调用见下钻。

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
| `E-0101-03` | M → L | 取缺省目录 | tools 缺省值为冻结数组，映射的键受 WakeflowToolName 限定 | `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#WAKEFLOW_PUBLIC_TOOLS`，检查唯一名称、成对 Schema 与目录顺序 |
| `E-0101-04` | L → P | 登记 | 名称 wakeflow_plan_target_task 指向规划切片的工具值 | `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#WAKEFLOW_PUBLIC_TOOLS`，检查唯一名称、成对 Schema 与目录顺序 |
| `E-0101-05` | M → B | 安装 | 将目录、宿主运行时、角色清单与调用授权一起交给登记器 | `tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts#registerWakeflowPublicMcpCatalog`，捕获登记回调并核对同名替身收到的运行时、信号与写者戳 |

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

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json`

[图谱目录](../README.md) · [从组合根到追加外壳的导入](./file-dependencies.md) · [目录注册与调用回调](./runtime-call-flow.md) · [公共工具的合同与证据](./review-evidence.md) · [任务规划](../05-tasking-slice/README.md) · [公共入口与宿主](../09-public-mcp-host-seams/README.md) · [业务接力](../10-end-to-end-business-flow/README.md) · [内核与命令](../11-kernel/README.md)
