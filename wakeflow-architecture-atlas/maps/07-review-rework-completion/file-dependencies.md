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

报告导入和需求归档使用两组依赖。`result-review/service.ts` 负责构造回调、读取完成证据、判断评审条件。`lifecycle.ts` 负责生命周期日志与归档操作。两者都依赖已提交历史，但一次结果导入并不会直接执行归档。

```mermaid
flowchart TB
  accTitle: 报告与收尾分别依赖什么
  accDescr: 结果服务依赖判断与回调模块，生命周期服务依赖日志与归档。
  subgraph ROOTS["结果导入与检查"]
    A["[源码] A 导入报告 · service.ts"]
  end
  subgraph DOMAIN["决定与回调"]
    H["[源码] H [观察]完成 · decide.ts"]
    C["[源码] C 回调提示 · prompt.ts"]
    J["[源码] J [视图]回调状态 · target-result-callback.ts"]
  end
  subgraph SHARED["生命周期与归档"]
    M["[源码] M 收尾入口 · lifecycle.ts"]
    N["[源码] N [权威]步骤日志 · lifecycle-journal.ts"]
    S["[源码] S 恢复根 · archive.ts"]
  end
  A -->|"E-0702-01 导入值与类型"| H
  A -->|"E-0702-02 导入值"| C
  A -->|"E-0702-03 导入值与类型"| J
  M -->|"E-0702-04 导入值"| N
  M -->|"E-0702-05 导入值与类型"| S
```

### 本图术语说明

结果服务依赖判断与回调模块，生命周期服务依赖日志与归档。判断模块同时服务评审读取和决定写入。归档模块提供封存、恢复、移除等不同阶段使用的函数。

图中只保留这条路径涉及的直接引用。图上的**值**包括函数、类和常量，**类型**只参与编译检查。文件箭头不表示调用次序。表中列出导入成员，测试列标明相邻行为的断言。 [完整静态引用](../../plans/review-2026-12-12-1.4.12/import-graph.json)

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
| `E-0702-01` | A → H | 导入值与类型 | 结果服务在读取时推导候选决定，提交时带上请求里的实际检查再判断。值　`collectEvidenceReferences`、`deriveAnchorResultBlockers`、`deriveCallbackLanding`、`deriveCompletionQuiet`、`deriveCredentialBlockers`、`deriveDelegatedItemBlockers`、`deriveImplementationAllowedDecisions`、`deriveImplementationDecisionBlockers`、`derivePrivacyRules`、`deriveResumptionBlockers`、`deriveTargetCompletion`、`deriveTestAllowedDecisions`、`deriveTestDecisionBlockers`、`findReviewEscalationEventId`、`implementationPhaseForDecision`、`locateEvidenceReference`、`planEvidenceLocator`、`reportTexts`、`stringLeavesOf`、`summarizeResultForCallback`、`testContractDecisionOptions`、`testPhaseForDecision`。类型　`EvidenceReference`、`ImplementationAdmissionView`、`ImplementationDecisionType`、`ReportEvidenceView`、`ResumptionSourceView`、`ReviewUnitStatus`、`SessionRecordView`、`TargetCompletionView`、`TestAdmissionView`、`TestDecisionType` | 间接覆盖：`tests/capabilities/result-review/completion-after-replace.test.ts#inspectFixtureReview`，对照旧会话的结束、仅新会话停止及替换后再次报告 |
| `E-0702-02` | A → C | 导入值 | 回调提示的文本由模板渲染，目标地址由服务从工作区读取。值　`renderWakeControllerPrompt` | 间接覆盖：`tests/capabilities/result-review/service-import-and-callback.test.ts#importFixtureImplementationResult`，通过导入夹具对照旧代围栏、幂等与评审前取代 |
| `E-0702-03` | A → J | 导入值与类型 | 签发回调使用创建函数，读取评审单元使用状态推导函数。值　`deriveTargetResultCallbackId`、`deriveTargetResultCallbackStatus`、`createTargetResultCallbackRecord`。类型　`TargetResultCallbackRecord`、`TargetResultEvidenceResolution` | 间接覆盖：`tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts#inspectFixtureReview`，读取结果与回调后比较允许的决定 |
| `E-0702-04` | M → N | 导入值 | 完成、取消与续接围绕日志写入和移除安排恢复。值　`deleteLifecycleJournal`、`writeLifecycleJournal` | 间接覆盖：`tests/capabilities/demand/lifecycle-journal-replay.test.ts#recoverCompletion`，中断后按旧日志重放，对照损坏日志下的工作区收尾 |
| `E-0702-05` | M → S | 导入值与类型 | 封存归档与从归档恢复活动根在不同分支使用同一模块。值　`archiveManifestIssue`、`createArchiveManifest`、`findLatestDemandArchive`、`listDemandArchiveRefs`、`mapFoundationError`、`readArchivePayload`、`readDemandArchiveAt`、`readDemandRootSnapshot`、`readPayloadFiles`、`restoreDemandRoot`、`retireDemandRoot`、`sealDemandArchive`、`settleAbsentDemandRoot`、`settleSealedArchive`、`payloadTexts`。类型　`ArchiveManifestBasis`、`DemandArchiveManifest`、`LocatedArchive`、`PayloadFile` | 间接覆盖：`tests/capabilities/demand/lifecycle-journal-replay.test.ts#recoverContinuation`，复验续接在根恢复之前中断的场景 |

## 合同定位

- `src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`
- `src/contracts/schemas/governance/lifecycle/demand-lifecycle-journal.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [从报告构造控制窗口回调](./runtime-call-flow.md)
