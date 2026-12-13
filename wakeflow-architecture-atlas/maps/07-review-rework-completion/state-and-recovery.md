---
diagramId: "ts-07-state-and-recovery"
viewType: "recovery"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/demand/archive.ts", "src/capabilities/demand/lifecycle-journal.ts", "src/capabilities/demand/lifecycle.ts", "src/capabilities/result-review/decide.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-decider.ts", "src/governance/demand/model/demand-aggregate-state-delivery.ts", "src/governance/demand/model/demand-aggregate-state-result.ts", "src/governance/demand/model/demand-aggregate-state-review.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-demand-continuation-request.schema.json", "src/contracts/schemas/governance/archive/demand-archive-manifest.schema.json", "src/contracts/schemas/governance/demand/decision-recorded-event-data-v1.schema.json", "src/contracts/schemas/governance/demand/demand-aggregate-state.schema.json", "src/contracts/schemas/governance/demand/demand-continued-event-data-v1.schema.json", "src/contracts/schemas/governance/lifecycle/demand-lifecycle-journal.schema.json", "src/contracts/schemas/governance/review/controller-implementation-review-decision.schema.json"]
testPaths: ["tests/capabilities/demand/closing-after-continuation.test.ts", "tests/capabilities/demand/lifecycle-journal-replay.test.ts", "tests/capabilities/result-review/rework-brake.test.ts", "tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts", "tests/governance/demand/demand-aggregate-state.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:3cc4994674c09dfa49d013f6ddc5d4f1efa39fd097e108bf8d610fd3e9cffe4e"
---

# 完成、取消和续接的持久边界

完成与取消先记日志、取得终态归档，再处理认领和活动根。续接从归档恢复，继续追加。

**先区分目标和整项工作。** 下图是整项工作的归档和续接，第二张图是单个实现目标的评审状态。一个目标接受后，其他目标仍能继续。取消可以归档，但取消归档没有继续这条转换。

```mermaid
flowchart TB
  accTitle: 完成、取消和续接的持久边界
  accDescr: 完成与取消先记日志、取得终态归档，再处理认领和活动根。
    M["收尾入口"]
    N["[权威]步骤日志"]
    O["封档"]
    P["收尾完成"]
    Q["退休根"]
    R["续接"]
    S["恢复根"]
  M -->|"E-0705-01 留计划"| N
  M -->|"E-0705-02 取得归档"| O
  M -->|"E-0705-03 继续收尾"| P
  P -->|"E-0705-04 退休"| Q
  R -->|"E-0705-05 留续接计划"| N
  R -->|"E-0705-06 还原根"| S
```

### 本图术语说明

步骤日志绑定计划。recover 按残留分类选择原计划重放或从工作区事实收尾，包已被外来撤回时不能继续当作原认领。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| M | `src/capabilities/demand/lifecycle.ts#applyTerminalLocked` | 收尾入口 | 在锁内重验计划 |
| N | `src/capabilities/demand/lifecycle-journal.ts#writeLifecycleJournal` | 【权威】步骤日志 | 在副作用前写入计划、摘要和核验内容 |
| O | `src/capabilities/demand/lifecycle.ts#settleTerminalAndArchive` | 封档 | 取同计划归档或追加终态事件再封存 |
| P | `src/capabilities/demand/lifecycle.ts#finishTerminalSteps` | 收尾完成 | 结算认领与声明，退休活动根并刷新页面 |
| Q | `src/capabilities/demand/archive.ts#retireDemandRoot` | 退休根 | 按载荷摘要移出活动位置 |
| R | `src/capabilities/demand/lifecycle.ts#applyContinueLocked` | 续接 | 复验归档并按计划恢复活动根 |
| S | `src/capabilities/demand/archive.ts#restoreDemandRoot` | 恢复根 | 从归档载荷重建工作目录 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0705-01` | M → N | 留计划 | apply 先检查当前基线，再写计划与 verify | 间接覆盖：`tests/capabilities/demand/lifecycle-journal-replay.test.ts#recoverCompletion`，中断后按旧日志重放，对照损坏日志下的工作区收尾 |
| `E-0705-02` | M → O | 取得归档 | 已有同计划封档先结算，否则找回或追加终态事件后封存 | 间接覆盖：`tests/capabilities/demand/lifecycle-journal-replay.test.ts#recoverCompletion`，中断后按旧日志重放，对照损坏日志下的工作区收尾 |
| `E-0705-03` | M → P | 继续收尾 | 传入归档回执，依次处理原包、补充包及声明 | 间接覆盖：`tests/capabilities/demand/lifecycle-journal-replay.test.ts#recoverCompletion`，中断后按旧日志重放，对照损坏日志下的工作区收尾 |
| `E-0705-04` | P → Q | 退休 | 根退出后刷新派生页面，最后删除日志 | 间接覆盖：`tests/capabilities/demand/lifecycle-journal-replay.test.ts#recoverCompletion`，中断后按旧日志重放，对照损坏日志下的工作区收尾 |
| `E-0705-05` | R → N | 留续接计划 | 写入续接计划，verify 为空 | 间接覆盖：`tests/capabilities/demand/lifecycle-journal-replay.test.ts#recoverContinuation`，复验续接在根恢复之前中断的场景 |
| `E-0705-06` | R → S | 还原根 | 复读归档载荷、恢复活动根后追加续接，重认原包和已附包并认领新增补充包 | 间接覆盖：`tests/capabilities/demand/lifecycle-journal-replay.test.ts#recoverContinuation`，复验续接在根恢复之前中断的场景 |

续接既有归档和回答待决问题走不同分支。再次关闭时仅计上次收尾后新增的答复，见 `tests/capabilities/demand/closing-after-continuation.test.ts#answer`。

## 一次实现评审可以留下哪些持久状态

初次决定对准同一份报告。搁置与升级可以恢复评审，返工会产生新的投递。

```mermaid
stateDiagram-v2
  accTitle: 一次实现评审可以留下哪些持久状态
  accDescr: 实现报告可进入接受、搁置、升级或返工。搁置与升级带恢复依据再评审，返工另发任务。
  direction TB
  state "已回报" as RA
  state "搁置" as RB
  state "升级" as RC
  state "接受" as RD
  state "返工" as RE
  state "再投递" as RF
  RA --> RB: E-0751-01 记搁置
  RA --> RC: E-0751-02 记升级
  RA --> RD: E-0751-03 记接受
  RA --> RE: E-0751-04 记返工
  RB --> RD: E-0751-05 条件解除
  RC --> RD: E-0751-06 回答后恢复
  RE --> RF: E-0751-07 重新准备
```

### 本图术语说明

恢复分支各画一次接受示例。重审引用前一决定和当前结果，不能把旧的评审单元摘要用于新报告。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| RA | `src/governance/demand/model/demand-aggregate-state-result.ts#recordTargetResultInDemandAggregateState` | 已回报 | result-reported 对应当前结果 |
| RB | `src/governance/demand/model/demand-aggregate-state-review.ts#decideTargetResultReviewInDemandAggregateState` | 搁置 | review-blocked 等条件解除 |
| RC | `src/governance/demand/model/demand-aggregate-state-review.ts#decideTargetResultReviewInDemandAggregateState` | 升级 | escalated 等决定 |
| RD | `src/governance/demand/model/demand-aggregate-state-review.ts#decideTargetResultReviewInDemandAggregateState` | 接受 | accepted 记录本目标的决定 |
| RE | `src/governance/demand/model/demand-aggregate-state-review.ts#decideTargetResultReviewInDemandAggregateState` | 返工 | rework-requested 累加返工计数 |
| RF | `src/governance/demand/model/demand-aggregate-state-delivery.ts#prepareDeliveryInDemandAggregateState` | 再投递 | delivery-prepared 带返工依据 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0751-01` | RA → RB | 记搁置 | blocked 可以记录待回答问题 | 间接覆盖：`tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts#decideFixtureImplementation`，检查搁置、回答、接受、返工和升级后的新评审单元 |
| `E-0751-02` | RA → RC | 记升级 | 同批追加升级事实，等待用户回答 | 间接覆盖：`tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts#decideFixtureImplementation`，检查搁置、回答、接受、返工和升级后的新评审单元 |
| `E-0751-03` | RA → RD | 记接受 | 先检查报告身份、完成与独立依据 | 间接覆盖：`tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts#decideFixtureImplementation`，检查搁置、回答、接受、返工和升级后的新评审单元 |
| `E-0751-04` | RA → RE | 记返工 | 到达次数守卫时被拒 | 间接覆盖：`tests/capabilities/result-review/rework-brake.test.ts#decideFixtureImplementation`，验证第三次返工停止与回答后带恢复依据接受 |
| `E-0751-05` | RB → RD | 条件解除 | 示例为带 condition-cleared 的接受，等待用户时还要回应原问题 | 间接覆盖：`tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts#decideFixtureImplementation`，检查搁置、回答、接受、返工和升级后的新评审单元 |
| `E-0751-06` | RC → RD | 回答后恢复 | 以 decision-recorded 为恢复依据再决定 | 间接覆盖：`tests/capabilities/result-review/rework-brake.test.ts#decideFixtureImplementation`，验证第三次返工停止与回答后带恢复依据接受 |
| `E-0751-07` | RE → RF | 重新准备 | 用当前返工决定约束纠正内容 | `tests/governance/demand/demand-aggregate-state.test.ts#prepareDeliveryInDemandAggregateState`，比较无返工依据和有返工依据的准备 |

## 合同定位

- `src/contracts/schemas/governance/archive/demand-archive-manifest.schema.json`
- `src/contracts/schemas/governance/demand/decision-recorded-event-data-v1.schema.json`
- `src/contracts/schemas/governance/demand/demand-aggregate-state.schema.json`
- `src/contracts/schemas/governance/demand/demand-continued-event-data-v1.schema.json`
- `src/contracts/schemas/governance/lifecycle/demand-lifecycle-journal.schema.json`
- `src/contracts/schemas/governance/review/controller-implementation-review-decision.schema.json`

## 同一工具下的两类续接

`wakeflow_continue_demand` 的 continue 取完成归档，谱系有 optimization、requirement-supplement 与 verified-bug。补充需求还绑定等候并入的包。record-decision 面向等待中的升级，回答写进当前事件流。前者走 `src/capabilities/demand/lifecycle.ts#applyContinueLocked`，后者走 `src/capabilities/demand/lifecycle.ts#applyDecision`。recover 的 operationId 按 Demand 标识解析。请求合同为 `src/contracts/schemas/entrypoints/wakeflow-demand-continuation-request.schema.json`。

[图谱目录](../README.md) · [本专题](./README.md) · [报告与收尾分别依赖什么](./file-dependencies.md) · [从报告构造控制窗口回调](./runtime-call-flow.md)
