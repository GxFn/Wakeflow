---
diagramId: "ts-10-state-and-recovery"
viewType: "state"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/demand/lifecycle.ts", "src/governance/demand/model/demand-aggregate-state-lifecycle.ts"]
schemaPaths: ["src/contracts/schemas/governance/demand/demand-aggregate-state.schema.json", "src/contracts/schemas/governance/demand/demand-continued-event-data-v1.schema.json"]
testPaths: ["tests/scenarios/wakeflow-scenario-acceptance.chain.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:6d8bff7c550c59b1cdb55055f74a1a1e07bd23117c6bed10f22387b7b0b3caae"
---

# 归档后如何再回到活动状态

只有 completed 支持从归档续接，取消不提供这条转换。

例如双产品任务已经完成，后来又补了一条新的验收要求。续接会记住旧归档和它结束时的流修订，恢复同一项工作的活动目录。原来接受的任务不自动证明新要求，必须先规划新目标。

下面的“续接待规划”仍属于活动状态，是把附带条件单独画出来。图中省略重新规划之前也可取消的路径。

```mermaid
stateDiagram-v2
  accTitle: 归档后如何再回到活动状态
  accDescr: 任务完成后可以从归档续接。续接的工作回到活动状态，先满足重新规划要求。取消后没有续接路径。
  direction LR
  state "活动" as S
  state "已完成" as T
  state "续接待规划" as U
  state "已取消" as V
  S --> T: E-1005-01 完成条件满足
  T --> U: E-1005-02 续接
  U --> S: E-1005-03 重新规划
  S --> V: E-1005-04 取消
```

### 本图术语说明

lifecycle 只有 active、completed、cancelled。续接待规划是 active 上的附加事实。归档、重建根与日志收尾见第七组。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| S | `src/governance/demand/model/demand-aggregate-state-lifecycle.ts#planTargetTaskInDemandAggregateState` | 活动 | 聚合接受规划事件 |
| T | `src/governance/demand/model/demand-aggregate-state-lifecycle.ts#completeDemandAggregateState` | 已完成 | 终态事件记录完成 |
| U | `src/governance/demand/model/demand-aggregate-state-lifecycle.ts#continueDemandAggregateState` | 续接待规划 | 恢复 active 并置 planningRequired |
| V | `src/governance/demand/model/demand-aggregate-state-lifecycle.ts#cancelDemandAggregateState` | 已取消 | 取消事件写入 cancelled |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1005-01` | S → T | 完成条件满足 | 追加 demand-completed，规划要求必须已经解除 | 间接覆盖：`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#COMPLETE_DEMAND_CONTRACT`，场景覆盖完成归档和继续 |
| `E-1005-02` | T → U | 续接 | demand-continued 携带归档摘要和前次修订，回到 active | 间接覆盖：`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#COMPLETE_DEMAND_CONTRACT`，场景覆盖完成归档和继续 |
| `E-1005-03` | U → S | 重新规划 | 新实现规划解除 planningRequired | 间接覆盖：`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#COMPLETE_DEMAND_CONTRACT`，场景覆盖完成归档和继续 |
| `E-1005-04` | S → V | 取消 | 活动状态可以按取消事件终止 | 间接覆盖：`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#CANCEL_DEMAND_CONTRACT`，场景覆盖续接后取消 |

## 合同定位

- `src/contracts/schemas/governance/demand/demand-aggregate-state.schema.json`
- `src/contracts/schemas/governance/demand/demand-continued-event-data-v1.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [快速需求直接复用的工具](./file-dependencies.md) · [快速需求的四步调用](./runtime-call-flow.md)
