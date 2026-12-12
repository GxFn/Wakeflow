---
diagramId: "ts-07-file-dependencies"
viewType: "file-dependency"
truthKind: "current-code"
reviewDepth: "L3"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/demand/archive.ts", "src/capabilities/demand/lifecycle-journal.ts", "src/capabilities/demand/lifecycle.ts", "src/capabilities/result-review/decide.ts", "src/capabilities/result-review/prompt.ts", "src/capabilities/result-review/service.ts", "src/governance/result/target-result-callback.ts"]
schemaPaths: ["src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json", "src/contracts/schemas/governance/lifecycle/demand-lifecycle-journal.schema.json"]
testPaths: ["tests/capabilities/demand/lifecycle-journal-replay.test.ts", "tests/capabilities/result-review/completion-after-replace.test.ts", "tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts", "tests/capabilities/result-review/service-import-and-callback.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:556faa4d06daef17568a020ade02027045bb4eed74c955b5707977f545328a59"
---

# 报告与收尾分别依赖什么

评审切片取决策与回调模块，Demand 生命周期另取日志和归档。

```mermaid
flowchart TB
  accTitle: 报告与收尾分别依赖什么
  accDescr: 评审切片取决策与回调模块，Demand 生命周期另取日志和归档。
  subgraph G0["共享源码"]
    A["[源码] A 导入报告 · service.ts"]
    H["[源码] H [观察]完成 · decide.ts"]
    C["[源码] C 回调提示 · prompt.ts"]
    J["[源码] J [视图]回调状态 · target-result-callback.ts"]
    M["[源码] M 收尾入口 · lifecycle.ts"]
    N["[源码] N [权威]步骤日志 · lifecycle-journal.ts"]
    S["[源码] S 恢复根 · archive.ts"]
  end
  A -->|"E-0702-01 导入"| H
  A -->|"E-0702-02 导入"| C
  A -->|"E-0702-03 导入"| J
  M -->|"E-0702-04 导入"| N
  M -->|"E-0702-05 导入"| S
```

### 本图术语说明

箭头只表示直接模块引用，含类型。节点编号区分同名文件。按本题折叠未展开的公共模块与生成文件，[完整 TS 邻接表](../../plans/review-2026-12-12-1.4.12/import-graph.json)保留其余内部边。测试列说明所用行为入口，导入本身由 SWC 解析。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/result-review/service.ts#decideImport` | 导入报告 | 复验投递、围栏、证据和已报提交 |
| H | `src/capabilities/result-review/decide.ts#deriveTargetCompletion` | 【观察】完成 | 取报告时刻起最早的合格结束记录 |
| C | `src/capabilities/result-review/prompt.ts#renderWakeControllerPrompt` | 回调提示 | 以受限摘要和身份渲染唤醒消息 |
| J | `src/governance/result/target-result-callback.ts#deriveTargetResultCallbackStatus` | 【视图】回调状态 | 从确认、记录与时间推出状态 |
| M | `src/capabilities/demand/lifecycle.ts#applyTerminalLocked` | 收尾入口 | 在锁内重验计划 |
| N | `src/capabilities/demand/lifecycle-journal.ts#writeLifecycleJournal` | 【权威】步骤日志 | 在副作用前写入计划、摘要和核验内容 |
| S | `src/capabilities/demand/archive.ts#restoreDemandRoot` | 恢复根 | 从归档载荷重建工作目录 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0702-01` | A → H | 导入 | 直接引用 `collectEvidenceReferences, deriveAnchorResultBlockers, deriveCallbackLanding, deriveCompletionQuiet, deriveCredentialBlockers, deriveDelegatedItemBlockers, deriveImplementationAllowedDecisions, deriveImplementationDecisionBlockers, derivePrivacyRules, deriveResumptionBlockers, deriveTargetCompletion, deriveTestAllowedDecisions, deriveTestDecisionBlockers, type EvidenceReference, findReviewEscalationEventId, type ImplementationAdmissionView, type ImplementationDecisionType, implementationPhaseForDecision, locateEvidenceReference, planEvidenceLocator, type ReportEvidenceView, type ResumptionSourceView, type ReviewUnitStatus, reportTexts, type SessionRecordView, stringLeavesOf, summarizeResultForCallback, type TargetCompletionView, type TestAdmissionView, testContractDecisionOptions, type TestDecisionType, testPhaseForDecision` | 间接覆盖：`tests/capabilities/result-review/completion-after-replace.test.ts#inspectFixtureReview`，对照旧会话的结束、仅新会话停止及替换后再次报告 |
| `E-0702-02` | A → C | 导入 | 直接引用 `renderWakeControllerPrompt` | 间接覆盖：`tests/capabilities/result-review/service-import-and-callback.test.ts#importFixtureImplementationResult`，通过导入夹具对照旧代围栏、幂等与评审前取代 |
| `E-0702-03` | A → J | 导入 | 直接引用 `deriveTargetResultCallbackId, deriveTargetResultCallbackStatus, createTargetResultCallbackRecord, type TargetResultCallbackRecord, type TargetResultEvidenceResolution` | 间接覆盖：`tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts#inspectFixtureReview`，读取结果与回调后比较允许的决定 |
| `E-0702-04` | M → N | 导入 | 直接引用 `deleteLifecycleJournal, writeLifecycleJournal` | 间接覆盖：`tests/capabilities/demand/lifecycle-journal-replay.test.ts#recoverCompletion`，中断后按旧日志重放，对照损坏日志下的工作区收尾 |
| `E-0702-05` | M → S | 导入 | 直接引用 `archiveManifestIssue, createArchiveManifest, findLatestDemandArchive, listDemandArchiveRefs, mapFoundationError, readArchivePayload, readDemandArchiveAt, readDemandRootSnapshot, readPayloadFiles, restoreDemandRoot, retireDemandRoot, sealDemandArchive, settleAbsentDemandRoot, settleSealedArchive, payloadTexts, type ArchiveManifestBasis, type DemandArchiveManifest, type LocatedArchive, type PayloadFile` | 间接覆盖：`tests/capabilities/demand/lifecycle-journal-replay.test.ts#recoverContinuation`，复验续接在根恢复之前中断的场景 |

## 合同定位

- `src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`
- `src/contracts/schemas/governance/lifecycle/demand-lifecycle-journal.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [从报告构造控制窗口回调](./runtime-call-flow.md)
