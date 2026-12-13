---
diagramId: "ts-14-runtime-call-flow"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-13"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/governance/evidence-publication/managed-evidence-publication-application-service.ts", "src/governance/evidence-publication/managed-evidence-publication-payload-materializer.ts", "src/governance/evidence-publication/managed-evidence-publication-stage-materializer.ts", "src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts"]
schemaPaths: ["src/contracts/schemas/governance/demand/managed-evidence-recorded-event-data-v1.schema.json", "src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json", "src/contracts/schemas/governance/evidence/managed-evidence-publication-transaction.schema.json"]
testPaths: ["tests/capabilities/evidence/evidence-crash-recovery.load.test.ts", "tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:281244eb030d5a9428e938108ab8babbaa1faecc43c45e0c21667d4be3d87497"
---

# 中断后何时重读来源

先查事件有没有提交，再看暂存是否完整。**已有提交**和**尚未提交但暂存完整、基线仍有效**两种情况都无需重读源文件。只有后者还要追加事件。

```mermaid
flowchart TB
  accTitle: 中断之后，是补齐证据还是清理旧计划
  accDescr: 若已提交则继续收尾。未提交时先排除过期计划，补齐所需暂存，再追加并进入同一收尾过程。
  R["查找匹配提交"]
  B["比较原计划基线"]
  H["重读并补足暂存"]
  I["追加证据事件"]
  J["复核同一提交"]
  T["清退旧计划"]
  K["发布最终记录"]
  Z["退休事务日志"]
  R -->|"E-1403-01 已有匹配提交"| J
  R -->|"E-1403-06 未提交"| B
  B -->|"E-1403-02 已过期"| T
  B -->|"E-1403-03 有效但不完整"| H
  B -->|"E-1403-04 有效且暂存完整"| I
  H -->|"E-1403-07 补齐后追加"| I
  I -->|"E-1403-08 追加成功"| J
  J -->|"E-1403-05 发布"| K
  K -->|"E-1403-09 验证后清理"| Z
```

### 本图术语说明

图从读到有效日志开始，箭头按恢复分支和处理次序阅读。实际分派由 recover 负责，查提交函数只返回查找结果。**暂存**是按原计划准备好、还未成为最终记录的内容。**清退**只适用于未提交且已过期的计划。若聚合已引用证据却找不到对应提交，服务报 recovery-required，不能自行回滚。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| R | `src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts#findManagedEvidencePublicationCommit` | 查找匹配提交 | 用原日志定位要提交的事件 |
| B | `src/governance/evidence-publication/managed-evidence-publication-application-service.ts#ManagedEvidencePublicationApplicationService.recover` | 比较原计划基线 | 比较聚合及所需配置 |
| H | `src/governance/evidence-publication/managed-evidence-publication-application-service.ts#materializeStage` | 重读并补足暂存 | 仅在仍有效且暂存不完整时执行 |
| I | `src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts#appendManagedEvidencePublicationEvent` | 追加证据事件 | 以原事务给定的预期状态追加 |
| J | `src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts#completeManagedEvidencePublicationTransaction` | 复核同一提交 | 已有提交与新追加的提交都由此完成 |
| T | `src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts#retireStaleManagedEvidencePublicationTransaction` | 清退旧计划 | 再验无提交，清退暂存并移除日志 |
| K | `src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts#publishFinal` | 发布最终记录 | 发布或结算同一份最终内容 |
| Z | `src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts#retireJournal` | 退休事务日志 | 最终记录复验通过后移除原日志 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1403-01` | R → J | 已有匹配提交 | 复用匹配的提交，跳过重读和追加，仍须完成发布与复验 | 间接覆盖：`tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService`，提交后改变来源，恢复仍完成原记录 |
| `E-1403-06` | R → B | 未提交 | 未找到匹配提交，聚合中也没有与此矛盾的证据引用 | 间接覆盖：`tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService`，比较未提交时完整与部分暂存 |
| `E-1403-02` | B → T | 已过期 | 聚合已变，或暂存不完整且配置关系已变 | 间接覆盖：`tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService`，检查比较失败时清退部分暂存 |
| `E-1403-03` | B → H | 有效但不完整 | 只在此路径重新打开捕获所需的来源 | 间接覆盖：`tests/capabilities/evidence/evidence-crash-recovery.load.test.ts#followStatus`，逐个中断点按状态入口恢复 |
| `E-1403-04` | B → I | 有效且暂存完整 | 使用已有内容，跳过重读 | 间接覆盖：`tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService`，完整暂存不受之后的来源变化影响 |
| `E-1403-07` | H → I | 补齐后追加 | 物化成功后按原计划提交 | 间接覆盖：`tests/capabilities/evidence/evidence-crash-recovery.load.test.ts#RECORD_EVIDENCE_TOOL`，经写入中断实验检查可恢复性 |
| `E-1403-08` | I → J | 追加成功 | 追加的事件与日志对应后，进入与已有提交相同的收尾流程 | 间接覆盖：`tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService`，检查日志、暂存、事件和最终记录顺序 |
| `E-1403-05` | J → K | 发布 | 核对匹配提交和事务摘要后才发布。最终目录已存在时仍要完成同步 | 间接覆盖：`tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService`，核对已提交后向前发布 |
| `E-1403-09` | K → Z | 验证后清理 | 发布成功后，复验物理状态为 final 且事务摘要一致，再移除日志。同步失败时保留日志 | 间接覆盖：`tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService`，复验同步失败后再次恢复 |

## 恢复时重读哪些事实

**暂存完整能省掉重读来源，不能省掉对工作历史的检查。** 下面按 `ManagedEvidencePublicationApplicationService.recover` 的判断顺序列出结果。无日志时还要读取健康状态，成功才返回 `healthy`。

| 已有事务的状态 | 还要比什么 | 处理 |
| --- | --- | --- |
| 聚合已有相应证据引用，找不到事务绑定的提交 | 两份事实不一致 | 拒绝为 `recovery-required`，不清退 |
| 找到匹配提交 | 发布前后分别比事务摘要，发布后还要确认最终目录状态 | 继续完成，不再打开原始来源 |
| 没有提交，聚合已变 | 期望流修订、状态摘要、末事件标识和末事件摘要四项中至少一项不同 | 按过期事务清退，清退前再次排除已有引用或提交 |
| 聚合仍匹配，暂存完整 | 可以复用已封存的内容，不再要求原捕获时的配置关系仍相同 | 追加事件并完成发布 |
| 聚合仍匹配，暂存不完整 | 再比配置摘要、程序标识、控制窗口标识 | 不匹配则清退，匹配才按捕获方式补足暂存 |

恢复入口仍核对本轮打开的配置快照是否保持当前。它和上表中“与捕获时的配置是否相同”是两个检查。前者见 `src/governance/evidence-publication/managed-evidence-publication-application-service.ts#ManagedEvidencePublicationApplicationService.recover`，后者见同文件的 `sameConfigRelation`。

**最终目录已经可见，为什么日志还在？** `tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService` 模拟最终同步失败，目录可见但事务仍需恢复。再次执行时补同步、验证最终记录，之后才移除日志。另一用例删除来源并改变呈现语言，完整暂存仍可提交。

## 推演 · 发布中断后，还要重读源文件吗？

事务日志可读，且属于当前工作。先查事件是否提交，再确认暂存是否完整。下方展示发布服务内部的恢复结果，公开工具另行转换结果名称。

| 路线 | 推演情境 | 已知条件 | 依次判定 | 服务处置 | 重读原来源 | 本次追加 | 日志结局 | 最后确认 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| staged | 暂存已完整 | 事件未提交，工作聚合仍匹配。原文件已删除，配置的显示语言也已改变。 | E-1403-06·未找到提交 E-1403-04·复用完整暂存 E-1403-08·追加事件 E-1403-05·发布记录 E-1403-09·核验并清理 | completed | 跳过 | 一次 | 已清理 | 已有完整暂存可以继续。它省去了重读来源的步骤，工作聚合的基线仍须核对。 |
| committed | 事件已提交 | 找到与本事务匹配的提交，尚需发布最终目录，原文件已删除。 | E-1403-01·沿用匹配提交 E-1403-05·发布记录 E-1403-09·核验并清理 | completed | 跳过 | 零次 | 已清理 | 沿用原提交向前完成。最终记录可读，工作历史里仍只有一份对应证据。 |
| stale | 工作已被取消 | 事件未提交，暂存只写了一部分。取消事件已经改变工作聚合。 | E-1403-06·未找到提交 E-1403-02·清退旧事务 | retired-stale | 跳过 | 零次 | 已清理 | 保留工作已取消的事实。再次确认没有该证据引用和匹配提交后，才清理过期候选与日志。 |
| sync | 最终目录可见 | 事件已提交，最终目录已经可见，但上次同步失败，日志还在。 | E-1403-01·沿用匹配提交 E-1403-05·补做同步 E-1403-09·核验并清理 | completed | 跳过 | 零次 | 同步后清理 | 恢复复用原提交。测试先看到目录和日志共存，再确认同步次数增加、日志消失、证据数量仍为一。 |
| partial | 暂存缺少材料 | 尚未提交，工作和配置均未改变。捕获的是受管路径，来源可用，补齐与后续写入均成功。 | E-1403-06·未找到提交 E-1403-03·重读来源 E-1403-07·补齐暂存 E-1403-08·追加事件 E-1403-05·发布记录 E-1403-09·核验并清理 | completed | 需要 | 一次 | 已清理 | 按源码推演。崩溃恢复测试只核对公开工具允许的收尾结果，没有逐次断言重读动作，也没有单独证明这条路径。 |


## 合同定位

- `src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json`
- `src/contracts/schemas/governance/evidence/managed-evidence-publication-transaction.schema.json`
- `src/contracts/schemas/governance/demand/managed-evidence-recorded-event-data-v1.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [捕获、事务和结算的依赖](./file-dependencies.md)
