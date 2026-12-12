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

四条文件边对应五个工具值。发布与读取看板来自同一个模块，创建 Demand、规划任务、准备投递来自另外三个模块。**四步是业务进度，四条边是文件关系。** 例如重放时，认领步骤能读到已有认领，并不总会再次调用创建工具。

```mermaid
flowchart TB
  accTitle: 快速需求直接复用的工具
  accDescr: 快速需求在入口层组合已登记的工具，同一需求模块同时导出发布与读取看板两个值。
  subgraph ROOTS["快速需求组合入口"]
    Q["[源码] Q 快速需求 · wakeflow-public-mcp-quick-demand.ts"]
  end
  subgraph DOMAIN["需求与工作"]
    A["[源码] A [智能体]设计发布 · tool.ts"]
    B["[源码] B [智能体]控制者认领 · tool.ts"]
  end
  subgraph SHARED["规划与许可"]
    C["[源码] C 规划 · tool.ts"]
    D["[源码] D [计划]准备投递 · tool.ts"]
  end
  Q -->|"E-1002-01 导入值"| A
  Q -->|"E-1002-02 导入值"| B
  Q -->|"E-1002-03 导入值"| C
  Q -->|"E-1002-04 导入值"| D
```

### 本图术语说明

快速需求在入口层组合已登记的工具，同一需求模块同时导出发布与读取看板两个值。入口调用工具的 run 方法，内层仍执行自己的合同和变更检查。图中没有发送宿主消息的依赖。

图中只保留这条路径涉及的直接引用。图上的**值**包括函数、类和常量，**类型**只参与编译检查。文件箭头不表示调用次序。表中列出导入成员，测试列标明相邻行为的断言。 [完整静态引用](../../plans/review-2026-12-12-1.4.12/import-graph.json)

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
| `E-1002-01` | Q → A | 导入值 | 同一模块提供预览及发布入口，也提供读取已认领包的入口。值　`INSPECT_BOARD_TOOL`、`PUBLISH_REQUIREMENT_TOOL` | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts#quickDemand`，通过预览、四步应用和重放验证没有第二份 |
| `E-1002-02` | Q → B | 导入值 | 没有可复用认领时创建工作，已有认领时另查它所在的 Pod。值　`CREATE_DEMAND_TOOL` | 间接覆盖：`tests/entrypoints/wakeflow-caller-pod-replay.test.ts#quickApply`，以跨 Pod 认领与原 Pod 重放比较停止位置 |
| `E-1002-03` | Q → C | 导入值 | 规划使用由快速计划摘要派生的步骤键。值　`PLAN_TARGET_TASK_TOOL` | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts#quickDemand`，通过预览、四步应用和重放验证没有第二份 |
| `E-1002-04` | Q → D | 导入值 | 准备使用独立的步骤键和本次规划事件修订。值　`PREPARE_DELIVERY_TOOL` | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts#quickDemand`，通过预览、四步应用和重放验证没有第二份 |

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-quick-demand-request.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-quick-demand-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [快速需求的四步调用](./runtime-call-flow.md)
