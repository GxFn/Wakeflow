---
diagramId: "ts-14-file-dependencies"
viewType: "file-dependency"
truthKind: "current-code"
reviewDepth: "L3"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/evidence/service.ts", "src/governance/evidence-publication/managed-evidence-capture-planning-service.ts", "src/governance/evidence-publication/managed-evidence-publication-application-service.ts", "src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts"]
schemaPaths: ["src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json", "src/contracts/schemas/governance/evidence/managed-evidence-publication-transaction.schema.json", "src/contracts/schemas/governance/demand/managed-evidence-recorded-event-data-v1.schema.json"]
testPaths: ["tests/capabilities/evidence/service.test.ts", "tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:70984c369a80db7fa6cca0995f768fc4abd9a754bc28fc4615a3e2864d34e453"
---

# 捕获、事务和结算的依赖

能力切片使用两项治理服务，应用服务再取事务结算模块。

```mermaid
flowchart TB
  accTitle: 捕获、事务和结算的依赖
  accDescr: 能力切片使用两项治理服务，应用服务再取事务结算模块。
  subgraph G0["共享源码"]
    A["[源码] A 规划入口 · service.ts"]
    B["[源码] B 捕获预览 · managed-evidence-capture-planning-service.ts"]
    G["[源码] G 写事务 · managed-evidence-publication-application-service.ts"]
    J["[源码] J 收尾 · managed-evidence-publication-transaction-settlement.ts"]
  end
  A -->|"E-1402-01 导入"| B
  A -->|"E-1402-02 导入"| G
  G -->|"E-1402-03 导入"| J
```

### 本图术语说明

箭头只表示直接模块引用，含类型。节点编号区分同名文件。按本题折叠未展开的公共模块与生成文件，[完整 TS 邻接表](../../plans/review-2026-12-12-1.4.12/import-graph.json)保留其余内部边。测试列说明所用行为入口，导入本身由 SWC 解析。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/evidence/service.ts#planEvidence` | 规划入口 | 从公共选择生成计划和已记录状态 |
| B | `src/governance/evidence-publication/managed-evidence-capture-planning-service.ts#ManagedEvidenceCapturePlanningService.preview` | 捕获预览 | 校验来源与内容，在构造清单前复核 Demand |
| G | `src/governance/evidence-publication/managed-evidence-publication-application-service.ts#ManagedEvidencePublicationApplicationService.apply` | 写事务 | 先建日志，再物化暂存 |
| J | `src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts#completeManagedEvidencePublicationTransaction` | 收尾 | 复核提交与最终记录，退休日志，再读健康权威 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1402-01` | A → B | 导入 | 直接引用 `ManagedEvidenceCapturePlanningService, ManagedEvidenceCapturePlanningServiceError` | 间接覆盖：`tests/capabilities/evidence/service.test.ts#RECORD_EVIDENCE_TOOL`，公共入口比较同内容重放、摘要变化与可引用的成员对 |
| `E-1402-02` | A → G | 导入 | 直接引用 `ManagedEvidencePublicationApplicationService, ManagedEvidencePublicationApplicationServiceError, type ManagedEvidencePublicationCompletionResult, type ManagedEvidencePublicationRecoveryResult` | 间接覆盖：`tests/capabilities/evidence/service.test.ts#RECORD_EVIDENCE_TOOL`，公共入口比较同内容重放、摘要变化与可引用的成员对 |
| `E-1402-03` | G → J | 导入 | 直接引用 `appendManagedEvidencePublicationEvent, completeManagedEvidencePublicationTransaction, findManagedEvidencePublicationCommit, loadCurrentManagedEvidencePublicationTransaction, loadManagedEvidencePublicationHealthyAuthority, loadManagedEvidencePublicationTransactionAuthority, ManagedEvidencePublicationTransactionSettlementError, retireStaleManagedEvidencePublicationTransaction` | 间接覆盖：`tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService`，比较事件前完整暂存、事件后源改变和过期清退 |

## 合同定位

- `src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json`
- `src/contracts/schemas/governance/evidence/managed-evidence-publication-transaction.schema.json`
- `src/contracts/schemas/governance/demand/managed-evidence-recorded-event-data-v1.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [中断后何时重读来源](./runtime-call-flow.md)
