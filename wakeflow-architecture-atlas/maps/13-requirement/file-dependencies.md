---
diagramId: "ts-13-file-dependencies"
viewType: "file-dependency"
truthKind: "current-code"
reviewDepth: "L3"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/requirement/decide.ts", "src/capabilities/requirement/service.ts", "src/governance/ledger/ledger-authority-store.ts", "src/governance/ledger/ledger-record-publisher.ts", "src/governance/ledger/requirement-board.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json", "src/contracts/schemas/governance/board/requirement-claim-state.schema.json", "src/contracts/schemas/governance/ledger/requirement-record.schema.json"]
testPaths: ["tests/capabilities/requirement/decide.test.ts", "tests/capabilities/requirement/service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:d8ce1069c9afb223e3812b6525321ce1745cab61a12585be2bd41c6aeb256073"
---

# 需求切片到记录发布器

为什么撤回一份已发布的要求后，还能查到原文？需求服务分别引用文档分析、看板和账本模块。状态更新需要看板的来源版本。原文发布使用另一条路径，最终形成一棵可按记录精确回读的文档树。

```mermaid
flowchart TB
  accTitle: 需求切片到记录发布器
  accDescr: 需求服务分别导入内容分析、看板状态和不可变记录存储，记录存储再导入树发布器。
  subgraph ROOTS["发布服务"]
    P["[源码] P [计划]发布预览 · service.ts"]
  end
  subgraph DOMAIN["草稿分析"]
    A["[源码] A 文档分析 · decide.ts"]
  end
  subgraph SHARED["看板状态"]
    I["[源码] I [视图]索引 · requirement-board.ts"]
  end
  subgraph ARCHIVE["不可变账本"]
    L["[源码] L 账本写入 · ledger-authority-store.ts"]
    M["[源码] M [权威]记录树 · ledger-record-publisher.ts"]
  end
  P -->|"E-1302-01 导入值与类型"| A
  P -->|"E-1302-02 导入值与类型"| I
  P -->|"E-1302-03 导入值"| L
  L -->|"E-1302-04 导入值"| M
```

### 本图术语说明

需求服务分别导入内容分析、看板状态和不可变记录存储，记录存储再导入树发布器。`requirement-board.ts` 除了刷新索引，还负责认领状态的读写。`ledger-record-publisher.ts` 只参与账本的发布分支。

图中只保留这条路径涉及的直接引用。图上的**值**包括函数、类和常量，**类型**只参与编译检查。文件箭头不表示调用次序。表中列出导入成员，测试列标明相邻行为的断言。 [完整静态引用](../../plans/review-2026-12-12-1.4.12/import-graph.json)

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| P | `src/capabilities/requirement/service.ts#planPublish` | 【计划】发布预览 | 核对来源窗口、文档、前驱与父包 |
| A | `src/capabilities/requirement/decide.ts#analyzePackageDocuments` | 文档分析 | 解析章节、确认摘要与凭证位置 |
| I | `src/governance/ledger/requirement-board.ts#refreshRequirementBoardIndexQuietly` | 【视图】索引 | 按认领状态刷新看板文件 |
| L | `src/governance/ledger/ledger-authority-store.ts#LedgerAuthorityStore.publish` | 账本写入 | 接收记录与文档字节 |
| M | `src/governance/ledger/ledger-record-publisher.ts#publishLedgerAuthorityRecord` | 【权威】记录树 | 核对已有最终树或发布并读回 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1302-01` | P → A | 导入值与类型 | 分析标题和章节并生成确认摘要，发布效果说明与记录内容分开。值　`analyzePackageDocuments`、`boundSummarySections`、`deriveClaimTransitionBlockers`、`derivePublicationEffects`、`derivePublishAssessment`、`deriveRequirementId`、`privacyBlockers`、`summaryWithDefaultsAndAssumptions`、`supersededDisposition`。类型　`PackageAnalysis`、`PublicationEffect`、`PackageDocumentText`、`RecordSection`、`SummarySection`、`SupplementParentFacts` | `tests/capabilities/requirement/decide.test.ts#analyzePackageDocuments`，对照中英文标题、缺章、可选默认与假设 |
| `E-1302-02` | P → I | 导入值与类型 | 看板模块同时负责认领状态文件和可重新生成的索引。值　`activateRequirementClaim`、`createRequirementClaimState`、`createRequirementClaimStateFile`、`listRequirementClaimStates`、`pendingRequirementWork`、`readRequirementClaimState`、`refreshRequirementBoardIndexQuietly`、`replaceRequirementClaimStateFile`、`SUPERSEDED_BY_REASON_PREFIX`、`withdrawRequirementClaim`。类型　`PendingRequirementWork`、`RequirementClaimState`、`RequirementClaimStateSource` | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，从发布入口对照缺确认、应用、重放与中断恢复 |
| `E-1302-03` | P → L | 导入值 | 服务通过账本存储读取已有记录或发布候选。值　`LedgerAuthorityStore` | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，从发布入口对照缺确认、应用、重放与中断恢复 |
| `E-1302-04` | L → M | 导入值 | 账本存储把记录和成员内容交给树发布器。值　`publishLedgerAuthorityRecord` | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，从发布入口对照缺确认、应用、重放与中断恢复 |

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json`
- `src/contracts/schemas/governance/ledger/requirement-record.schema.json`
- `src/contracts/schemas/governance/board/requirement-claim-state.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [新记录怎样进入账本](./runtime-call-flow.md)
