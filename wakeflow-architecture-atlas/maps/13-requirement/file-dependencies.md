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
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json", "src/contracts/schemas/governance/ledger/requirement-record.schema.json", "src/contracts/schemas/governance/board/requirement-claim-state.schema.json"]
testPaths: ["tests/capabilities/requirement/decide.test.ts", "tests/capabilities/requirement/service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:d8ce1069c9afb223e3812b6525321ce1745cab61a12585be2bd41c6aeb256073"
---

# 需求切片到记录发布器

同一服务分别使用纯分析、认领板和不可变记录存储。

```mermaid
flowchart TB
  accTitle: 需求切片到记录发布器
  accDescr: 同一服务分别使用纯分析、认领板和不可变记录存储。
  subgraph G0["共享源码"]
    P["[源码] P [计划]发布预览 · service.ts"]
    A["[源码] A 文档分析 · decide.ts"]
    I["[源码] I [视图]索引 · requirement-board.ts"]
    L["[源码] L 账本写入 · ledger-authority-store.ts"]
    M["[源码] M [权威]记录树 · ledger-record-publisher.ts"]
  end
  P -->|"E-1302-01 导入"| A
  P -->|"E-1302-02 导入"| I
  P -->|"E-1302-03 导入"| L
  L -->|"E-1302-04 导入"| M
```

### 本图术语说明

箭头只表示直接模块引用，含类型。节点编号区分同名文件。按本题折叠未展开的公共模块与生成文件，[完整 TS 邻接表](../../plans/review-2026-12-12-1.4.12/import-graph.json)保留其余内部边。测试列说明所用行为入口，导入本身由 SWC 解析。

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
| `E-1302-01` | P → A | 导入 | 直接引用 `analyzePackageDocuments, boundSummarySections, deriveClaimTransitionBlockers, derivePublicationEffects, derivePublishAssessment, deriveRequirementId, type PackageAnalysis, type PublicationEffect, type PackageDocumentText, privacyBlockers, type RecordSection, type SummarySection, type SupplementParentFacts, summaryWithDefaultsAndAssumptions, supersededDisposition` | `tests/capabilities/requirement/decide.test.ts#analyzePackageDocuments`，对照中英文标题、缺章、可选默认与假设 |
| `E-1302-02` | P → I | 导入 | 直接引用 `activateRequirementClaim, createRequirementClaimState, createRequirementClaimStateFile, listRequirementClaimStates, type PendingRequirementWork, pendingRequirementWork, type RequirementClaimState, type RequirementClaimStateSource, readRequirementClaimState, refreshRequirementBoardIndexQuietly, replaceRequirementClaimStateFile, SUPERSEDED_BY_REASON_PREFIX, withdrawRequirementClaim` | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，从发布入口对照缺确认、应用、重放与中断恢复 |
| `E-1302-03` | P → L | 导入 | 直接引用 `LedgerAuthorityStore` | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，从发布入口对照缺确认、应用、重放与中断恢复 |
| `E-1302-04` | L → M | 导入 | 直接引用 `publishLedgerAuthorityRecord` | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，从发布入口对照缺确认、应用、重放与中断恢复 |

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json`
- `src/contracts/schemas/governance/ledger/requirement-record.schema.json`
- `src/contracts/schemas/governance/board/requirement-claim-state.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [新记录怎样进入账本](./runtime-call-flow.md)
