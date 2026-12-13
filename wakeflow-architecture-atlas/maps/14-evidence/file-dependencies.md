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
schemaPaths: ["src/contracts/schemas/governance/demand/managed-evidence-recorded-event-data-v1.schema.json", "src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json", "src/contracts/schemas/governance/evidence/managed-evidence-publication-transaction.schema.json"]
testPaths: ["tests/capabilities/evidence/service.test.ts", "tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:70984c369a80db7fa6cca0995f768fc4abd9a754bc28fc4615a3e2864d34e453"
---

# 捕获、事务和结算的依赖

源文件、暂存内容、已经提交的事件分别能证明什么？证据切片引用捕获计划服务和事务执行服务。后者再引用结算模块，定位已提交的事件、补齐最终记录，或清理尚未提交的过期计划。

```mermaid
flowchart TB
  accTitle: 捕获、事务和结算的依赖
  accDescr: 捕获预览和事务执行分属两个治理模块，事务执行还依赖提交与清理逻辑。
  subgraph ROOTS["证据切片"]
    A["[源码] A 规划入口 · service.ts"]
  end
  subgraph DOMAIN["捕获计划"]
    B["[源码] B 捕获预览 · managed-evidence-capture-planning-service.ts"]
  end
  subgraph SHARED["发布和结算"]
    G["[源码] G 写事务 · managed-evidence-publication-application-service.ts"]
    J["[源码] J 收尾 · managed-evidence-publication-transaction-settlement.ts"]
  end
  A -->|"E-1402-01 导入值"| B
  A -->|"E-1402-02 导入值与类型"| G
  G -->|"E-1402-03 导入值"| J
```

### 本图术语说明

捕获预览和事务执行分属两个治理模块，事务执行还依赖提交与清理逻辑。`ManagedEvidencePublicationApplicationService` 名称中的 ApplicationService 描述它的职责，源码实际位于 `governance`。

图中只保留这条路径涉及的直接引用。图上的**值**包括函数、类和常量，**类型**只参与编译检查。文件箭头不表示调用次序。表中列出导入成员，测试列标明相邻行为的断言。 [完整静态引用](../../plans/review-2026-12-12-1.4.12/import-graph.json)

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/evidence/service.ts#planEvidence` | 规划入口 | 从公共选择生成计划和已记录状态 |
| B | `src/governance/evidence-publication/managed-evidence-capture-planning-service.ts#ManagedEvidenceCapturePlanningService.preview` | 捕获预览 | 校验来源与内容，在构造清单前复核 Demand |
| G | `src/governance/evidence-publication/managed-evidence-publication-application-service.ts#ManagedEvidencePublicationApplicationService.apply` | 写事务 | 先建日志，再物化暂存 |
| J | `src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts#completeManagedEvidencePublicationTransaction` | 收尾 | 复核提交与最终记录，退休日志，再读健康权威 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1402-01` | A → B | 导入值 | 预览从来源与当前工作状态得到捕获计划。值　`ManagedEvidenceCapturePlanningService`、`ManagedEvidenceCapturePlanningServiceError` | 间接覆盖：`tests/capabilities/evidence/service.test.ts#RECORD_EVIDENCE_TOOL`，公共入口比较同内容重放、摘要变化与可引用的成员对 |
| `E-1402-02` | A → G | 导入值与类型 | 应用与恢复都通过治理层的发布服务。值　`ManagedEvidencePublicationApplicationService`、`ManagedEvidencePublicationApplicationServiceError`。类型　`ManagedEvidencePublicationCompletionResult`、`ManagedEvidencePublicationRecoveryResult` | 间接覆盖：`tests/capabilities/evidence/service.test.ts#RECORD_EVIDENCE_TOOL`，公共入口比较同内容重放、摘要变化与可引用的成员对 |
| `E-1402-03` | G → J | 导入值 | 同一结算模块分别提供查提交、追加、向前完成和清退过期事务的函数。值　`appendManagedEvidencePublicationEvent`、`completeManagedEvidencePublicationTransaction`、`findManagedEvidencePublicationCommit`、`loadCurrentManagedEvidencePublicationTransaction`、`loadManagedEvidencePublicationHealthyAuthority`、`loadManagedEvidencePublicationTransactionAuthority`、`ManagedEvidencePublicationTransactionSettlementError`、`retireStaleManagedEvidencePublicationTransaction` | 间接覆盖：`tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService`，比较事件前完整暂存、事件后源改变和过期清退 |

## 合同定位

- `src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json`
- `src/contracts/schemas/governance/evidence/managed-evidence-publication-transaction.schema.json`
- `src/contracts/schemas/governance/demand/managed-evidence-recorded-event-data-v1.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [中断后何时重读来源](./runtime-call-flow.md)
