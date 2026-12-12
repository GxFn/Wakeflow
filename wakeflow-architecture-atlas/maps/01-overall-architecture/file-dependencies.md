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
sourcePaths: ["src/application/command/demand-append-tool.ts", "src/capabilities/tasking/tool.ts", "src/entrypoints/claude-code-wakeflow-mcp.ts", "src/entrypoints/codex-wakeflow-mcp.ts", "src/entrypoints/wakeflow-public-mcp-catalog.ts", "src/entrypoints/wakeflow-public-mcp-server.ts", "src/entrypoints/wakeflow-public-mcp-tool.ts", "src/kernel/command-shell.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json"]
testPaths: ["tests/capabilities/tasking/service.test.ts", "tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts", "tests/entrypoints/wakeflow-public-mcp-catalog.test.ts"]
refreshTriggers: ["tooling/architecture/layer-map.cjs", ".dependency-cruiser.cjs", "src/contracts/vocabulary/wakeflow-tool-names.ts"]
sourceFingerprint: "sha256:3daae4e69792cc05696f3cd1bdc60aba24c8bb74e37482c39f90edbba3fa4ff4"
---

# 从组合根到追加外壳的导入

入口直接取共享工厂，目录取规划工具，工厂再引用内核。

```mermaid
flowchart TB
  accTitle: 从组合根到追加外壳的导入
  accDescr: 入口直接取共享工厂，目录取规划工具，工厂再引用内核。
  subgraph G0["共享源码"]
    C["[源码] C Claude · claude-code-wakeflow-mcp.ts"]
    D["[源码] D Codex · codex-wakeflow-mcp.ts"]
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
| C | `src/entrypoints/claude-code-wakeflow-mcp.ts#createClaudeCodeWakeflowMcpServer` | Claude | 入口 本宿主运行时与对端数据装配成服务 |
| D | `src/entrypoints/codex-wakeflow-mcp.ts#createCodexWakeflowMcpServer` | Codex | 入口 固定本宿主，复用同一服务工厂 |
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

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [目录注册与调用回调](./runtime-call-flow.md)
