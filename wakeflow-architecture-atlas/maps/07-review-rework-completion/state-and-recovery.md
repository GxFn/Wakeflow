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
sourcePaths: ["src/capabilities/demand/archive.ts", "src/capabilities/demand/lifecycle-journal.ts", "src/capabilities/demand/lifecycle.ts"]
schemaPaths: ["src/contracts/schemas/governance/lifecycle/demand-lifecycle-journal.schema.json", "src/contracts/schemas/governance/archive/demand-archive-manifest.schema.json", "src/contracts/schemas/governance/demand/demand-continued-event-data-v1.schema.json"]
testPaths: ["tests/capabilities/demand/closing-after-continuation.test.ts", "tests/capabilities/demand/lifecycle-journal-replay.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:33d70f9b1cfce06064dc663d7d9de346104c91b4196705acfc9c5432e172c0ba"
---

# 完成、取消和续接的持久边界

完成与取消先记日志、取得终态归档，再处理认领和活动根。续接从归档恢复，继续追加。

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

## 合同定位

- `src/contracts/schemas/governance/lifecycle/demand-lifecycle-journal.schema.json`
- `src/contracts/schemas/governance/archive/demand-archive-manifest.schema.json`
- `src/contracts/schemas/governance/demand/demand-continued-event-data-v1.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [报告与收尾分别依赖什么](./file-dependencies.md) · [从报告构造控制窗口回调](./runtime-call-flow.md)
