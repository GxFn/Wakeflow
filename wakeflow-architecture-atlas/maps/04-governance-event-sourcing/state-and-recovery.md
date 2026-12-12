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
sourcePaths: ["src/governance/demand/demand-append.ts", "src/governance/demand/demand-interruption.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts", "src/governance/demand/event-sourcing/demand-event-stream-commit.ts", "src/governance/demand/event-sourcing/demand-file-event-store.ts"]
schemaPaths: ["src/contracts/schemas/governance/demand/demand-event-sourcing-snapshot.schema.json", "src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json"]
testPaths: ["tests/governance/demand/demand-append.test.ts", "tests/governance/demand/demand-file-event-store.test.ts", "tests/governance/demand/demand-interruption.test.ts", "tests/governance/demand/event-sourcing/demand-event-sourcing-golden-replay.test.ts", "tests/governance/demand/event-sourcing/demand-event-sourcing-snapshot-replay.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:177d1d94e24ed17b74abdb298819f40f41244f55394d533ace53ec00fec86384"
---

# 从可用快照恢复聚合

快照需要匹配提交边界。无可用快照时，仓储从头重放完整提交。

```mermaid
flowchart TB
  accTitle: 从可用快照恢复聚合
  accDescr: 快照需要匹配提交边界。
    M["聚合读取"]
    Y["批次重放"]
    Z["应用一批"]
  M -->|"E-0404-01 读取尾部"| Y
  Y -->|"E-0404-02 逐批应用"| Z
```

### 本图术语说明

snapshotStatus 可为 used、missing 或 invalid。索引辅助定位，提交链承载历史。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| M | `src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts#DemandEventSourcingRepository.load` | 聚合读取 | 优先从可用快照恢复，再重放尾部 |
| Y | `src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts#replayCommits` | 批次重放 | 依序归约提交，校验提交链 |
| Z | `src/governance/demand/event-sourcing/demand-event-stream-commit.ts#applyDemandEventStreamCommit` | 应用一批 | 从提交内事件重建新的聚合 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0404-01` | M → Y | 读取尾部 | 快照可用时从锚定提交之后开始，否则退回全流 | 间接覆盖：`tests/governance/demand/event-sourcing/demand-event-sourcing-snapshot-replay.test.ts#DemandEventSourcingRepository`，逐切点对比快照加尾部与全重放 |
| `E-0404-02` | Y → Z | 逐批应用 | 依次把上一批的聚合传入下一批，不能以索引代替事件 | `tests/governance/demand/event-sourcing/demand-event-sourcing-snapshot-replay.test.ts#applyDemandEventStreamCommit`，用五段历史计算期望聚合 |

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
