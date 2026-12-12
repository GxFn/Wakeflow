---
diagramId: "ts-04-state-and-recovery"
viewType: "recovery"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/governance/demand/demand-append.ts", "src/governance/demand/demand-interruption.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-snapshot.ts", "src/governance/demand/event-sourcing/demand-event-stream-commit.ts", "src/governance/demand/event-sourcing/demand-file-event-store.ts"]
schemaPaths: ["src/contracts/schemas/governance/demand/demand-event-sourcing-snapshot.schema.json", "src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json"]
testPaths: ["tests/governance/demand/demand-append.test.ts", "tests/governance/demand/demand-event-sourcing-repository.test.ts", "tests/governance/demand/demand-file-event-store.test.ts", "tests/governance/demand/demand-interruption.test.ts", "tests/governance/demand/event-sourcing/demand-event-sourcing-golden-replay.test.ts", "tests/governance/demand/event-sourcing/demand-event-sourcing-snapshot-replay.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:84d7e665d87142df3d3e415437e229234e6e1926f4ea9440efc2da51a3361008"
---

# 快照失效时怎样读回进度

假设只发生了创建和取消两次提交。读到创建后的有效快照，只需重放取消。快照不可用，就从创建读起。两条路径算出的当前状态都应为已取消。若提交链本身损坏，不能靠快照跳过校验。

```mermaid
flowchart TB
  accTitle: 读进度时，快照失效会发生什么
  accDescr: 有可用快照时只重放快照之后的提交。没有可用快照时从第一批重建。
  M["读取当前进度"]
  S["从快照恢复"]
  F["从头读提交"]
  Y["依次重放"]
  Z["更新内存中的状态"]
  M -->|"E-0404-03 找到有效边界"| S
  M -->|"E-0404-04 无可用快照"| F
  S -->|"E-0404-01 只取后续提交"| Y
  F -->|"E-0404-05 从第一批开始"| Y
  Y -->|"E-0404-02 逐批应用"| Z
```

### 本图术语说明

**快照**保存某个提交边界的状态。返回值 used 表示使用了快照，missing 表示缺少快照，invalid 表示有快照问题且退回完整重放。索引帮助查找提交，快照帮助减少读取量，提交历史才是重建依据。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| M | `src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts#DemandEventSourcingRepository.load` | 读取当前进度 | 先读快照目录，按提交序号从新到旧核对候选 |
| S | `src/governance/demand/event-sourcing/demand-event-sourcing-snapshot.ts#restoreDemandEventSourcingSnapshot` | 从快照恢复 | 快照必须与锚定的提交匹配 |
| F | `src/governance/demand/event-sourcing/demand-file-event-store.ts#DemandFileEventStore.readCommits` | 从头读提交 | 读取完整提交链 |
| Y | `src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts#replayCommits` | 依次重放 | 起点是已还原的状态或空状态 |
| Z | `src/governance/demand/event-sourcing/demand-event-stream-commit.ts#applyDemandEventStreamCommit` | 更新内存中的状态 | 校验每一批并归约 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0404-03` | M → S | 找到有效边界 | 校验序号、流修订和上次提交摘要 | 间接覆盖：`tests/governance/demand/demand-event-sourcing-repository.test.ts#DemandEventSourcingRepository`，用第一批快照读取第二批后的进度 |
| `E-0404-04` | M → F | 无可用快照 | 快照缺失或无法恢复时退回全流 | 间接覆盖：`tests/governance/demand/demand-event-sourcing-repository.test.ts#DemandEventSourcingRepository`，暂存残留使快照不可用，仍可从头重建 |
| `E-0404-01` | S → Y | 只取后续提交 | 已包含的批次不再执行 | 间接覆盖：`tests/governance/demand/event-sourcing/demand-event-sourcing-snapshot-replay.test.ts#DemandEventSourcingRepository`，在历史的各切点比较恢复结果 |
| `E-0404-05` | F → Y | 从第一批开始 | 有提交时按顺序从空状态重建 | 间接覆盖：`tests/governance/demand/demand-event-sourcing-repository.test.ts#DemandEventSourcingRepository`，比较完整重放和使用快照得到的摘要 |
| `E-0404-02` | Y → Z | 逐批应用 | 前一批的输出成为下一批的起点 | `tests/governance/demand/event-sourcing/demand-event-sourcing-snapshot-replay.test.ts#applyDemandEventStreamCommit`，对照五段历史的期望聚合 |

## 追加中断的判定

`src/governance/demand/event-sourcing/demand-file-event-store.ts#DemandFileEventStore.recoverAppendCandidates` 先确认所有持有者均为 inactive。单链接且无目标的候选可退休。双链接必须与目标同提交、同节点，否则报 commit-uncertain。同一提交先结算目标，再退休候选。恢复不会把孤立的候选补成提交。

`tests/governance/demand/demand-file-event-store.test.ts#recoverAppendCandidates` 比较只有候选与已经链接两种状态。`tests/governance/demand/event-sourcing/demand-event-sourcing-golden-replay.test.ts#auditTargetResultHistory` 从首批复查旧历史，并由完整历史重建结果评审快照。

## 合同定位

- `src/contracts/schemas/governance/demand/demand-event-sourcing-snapshot.schema.json`
- `src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json`

## 多种残留同时出现

`src/governance/demand/demand-interruption.ts#inspectDemandRecoveryRoute` 先查创建标记，再查打不开的根下是否有追加候选，然后查证据事务文件。三种都没有时才按生命周期日志、活动根、临时树、归档和认领判断收尾路径。测试 `tests/governance/demand/demand-interruption.test.ts#inspectDemandRecoveryRoute` 分别构造同时残留、空候选目录和终态事件已提交的情况。

追加过程中决定或提交失败时，`src/governance/demand/demand-append.ts#appendDemandCommand` 逆序释放已登记的临时持有，保留原始失败。另一个调用以同键同请求先提交时按赢家重放，不走失败补偿。见 `tests/governance/demand/demand-append.test.ts#appendDemandCommand`。

[图谱目录](../README.md) · [本专题](./README.md) · [追加路径的直接依赖](./file-dependencies.md) · [幂等查找先于新命令决策](./runtime-call-flow.md)
