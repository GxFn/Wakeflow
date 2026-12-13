---
diagramId: "ts-10-state-and-recovery"
viewType: "state"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-13"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/demand/decide.ts", "src/capabilities/demand/lifecycle.ts", "src/governance/demand/model/demand-aggregate-state-lifecycle.ts"]
schemaPaths: ["src/contracts/schemas/governance/demand/demand-aggregate-state.schema.json", "src/contracts/schemas/governance/demand/demand-continued-event-data-v1.schema.json"]
testPaths: ["tests/governance/demand/demand-aggregate-state.test.ts", "tests/scenarios/wakeflow-scenario-acceptance.chain.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:f5ec15841558ee0eaab1a4576de3e4a103f41478f076f3a1b5f03938d781b938"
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
| `E-1005-04` | S → V | 取消 | 取消后归档结局为 cancelled。续接预览只接受 completed 的归档 | 间接覆盖：`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#CANCEL_DEMAND_CONTRACT`，场景覆盖续接后取消 |

## 推演 · 工作已经收尾，下一轮从哪里开始？

以非调研类工作为例。比较完成、成功续接、新目标规划和取消后的四个观察点。活动根与需求包按事务正常收尾后读取。完成是续接的必要条件，仍需检查原认领、Pod 和其他占用。

| 路线 | 推演情境 | 已知条件 | 依次判定 | lifecycle | 需求包 | 活动根 | 下一步 | 最后确认 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| closed | 完成并归档 | 当前实现和测试都已接受，无待答复问题，完成核验已通过。 | E-1005-01·完成并封存 | completed | archived | 已移除 | 无活动前沿 | 归档保存本轮依据。回执的 next.frontier 为空。只有另行提出并通过续接请求，工作才会再次进入活动状态。 |
| resume | 已续接，未规划 | 完成归档后提出优化，续接通过。还没有规划本轮新目标。 | E-1005-01·原工作完成 E-1005-02·恢复原工作 | active | claimed | 存在 | 规划实现目标 | 仍是同一项工作。planningRequired 为 true。原来通过的测试目标保留为历史，新一轮先规划实现。 |
| replan | 新任务已提交 | 在续接的工作中，用 continuation 谱系规划新的实现目标。 | E-1005-01·原工作完成 E-1005-02·恢复原工作 E-1005-03·规划本轮实现 | active | claimed | 存在 | 准备投递 | 新目标处于 planned，planningRequired 变为 false。这个变化只解除重新规划的要求，后续投递、评审和测试仍未完成。 |
| cancel | 已取消再申请续接 | 从活动状态取消工作并完成收尾。此后又提交续接预览。 | E-1005-04·取消并封存 | cancelled | withdrawn | 已移除 | 续接受阻 | 预览返回 blocked，原因包含 archive-outcome:cancelled。与已完成的工作一样可以没有活动根，但不能凭这份归档续接。 |


对照 `src/capabilities/demand/decide.ts#deriveContinueBlockers` 和 `src/capabilities/demand/lifecycle.ts#planContinue`。预览发现取消归档会加入阻塞项。归约时也要求原状态为 completed。`tests/governance/demand/demand-aggregate-state.test.ts#continueDemandAggregateState` 第 470–475 行核对了续接后必须重新规划的标记。

## 合同定位

- `src/contracts/schemas/governance/demand/demand-aggregate-state.schema.json`
- `src/contracts/schemas/governance/demand/demand-continued-event-data-v1.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [快速需求直接复用的工具](./file-dependencies.md) · [快速需求的四步调用](./runtime-call-flow.md)
