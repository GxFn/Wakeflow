---
diagramId: "ts-10-file-dependencies"
viewType: "file-dependency"
truthKind: "current-code"
reviewDepth: "L3"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/delivery/tool.ts", "src/capabilities/demand/tool.ts", "src/capabilities/requirement/tool.ts", "src/capabilities/tasking/tool.ts", "src/entrypoints/wakeflow-public-mcp-quick-demand.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-quick-demand-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-quick-demand-result.schema.json"]
testPaths: ["tests/entrypoints/wakeflow-caller-pod-replay.test.ts", "tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:cc3c28586e058e3483d21c2587c61bf775c70bb34944a0a1f680a5481f33677e"
---

# 快速需求直接复用的工具

入口跨切片导入已登记的工具，内层仍执行各自的合同。

```mermaid
flowchart TB
  accTitle: 快速需求直接复用的工具
  accDescr: 入口跨切片导入已登记的工具，内层仍执行各自的合同。
  subgraph G0["共享源码"]
    Q["[源码] Q 快速需求 · wakeflow-public-mcp-quick-demand.ts"]
    A["[源码] A [智能体]设计发布 · tool.ts"]
    B["[源码] B [智能体]控制者认领 · tool.ts"]
    C["[源码] C 规划 · tool.ts"]
    D["[源码] D [计划]准备投递 · tool.ts"]
  end
  Q -->|"E-1002-01 导入"| A
  Q -->|"E-1002-02 导入"| B
  Q -->|"E-1002-03 导入"| C
  Q -->|"E-1002-04 导入"| D
```

### 本图术语说明

箭头只表示直接模块引用，含类型。节点编号区分同名文件。按本题折叠未展开的公共模块与生成文件，[完整 TS 邻接表](../../plans/review-2026-12-12-1.4.12/import-graph.json)保留其余内部边。测试列说明所用行为入口，导入本身由 SWC 解析。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| Q | `src/entrypoints/wakeflow-public-mcp-quick-demand.ts#runQuickDemand` | 快速需求 | 对单仓库请求推导计划和缺省 Pod |
| A | `src/capabilities/requirement/tool.ts#PUBLISH_REQUIREMENT_TOOL` | 【智能体】设计发布 | 交付经确认的需求包 |
| B | `src/capabilities/demand/tool.ts#CREATE_DEMAND_TOOL` | 【智能体】控制者认领 | 创建或复用对应 Pod 的 Demand |
| C | `src/capabilities/tasking/tool.ts#PLAN_TARGET_TASK_TOOL` | 规划 | 固定目标和任务合同 |
| D | `src/capabilities/delivery/tool.ts#PREPARE_DELIVERY_TOOL` | 【计划】准备投递 | 返回许可与发送所需数据 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1002-01` | Q → A | 导入 | 直接引用 `INSPECT_BOARD_TOOL, PUBLISH_REQUIREMENT_TOOL` | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts#quickDemand`，通过预览、四步应用和重放验证没有第二份 |
| `E-1002-02` | Q → B | 导入 | 直接引用 `CREATE_DEMAND_TOOL` | 间接覆盖：`tests/entrypoints/wakeflow-caller-pod-replay.test.ts#quickApply`，以跨 Pod 认领与原 Pod 重放比较停止位置 |
| `E-1002-03` | Q → C | 导入 | 直接引用 `PLAN_TARGET_TASK_TOOL` | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts#quickDemand`，通过预览、四步应用和重放验证没有第二份 |
| `E-1002-04` | Q → D | 导入 | 直接引用 `PREPARE_DELIVERY_TOOL` | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts#quickDemand`，通过预览、四步应用和重放验证没有第二份 |

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-quick-demand-request.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-quick-demand-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [快速需求的四步调用](./runtime-call-flow.md)
