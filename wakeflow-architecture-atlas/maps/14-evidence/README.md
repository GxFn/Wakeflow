---
diagramId: "ts-14-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/evidence/service.ts", "src/capabilities/result-review/service.ts", "src/governance/evidence-publication/managed-evidence-capture-planning-service.ts", "src/governance/evidence-publication/managed-evidence-publication-application-service.ts", "src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts", "src/governance/evidence/managed-evidence-record-reader.ts"]
schemaPaths: ["src/contracts/schemas/governance/demand/managed-evidence-recorded-event-data-v1.schema.json", "src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json", "src/contracts/schemas/governance/evidence/managed-evidence-publication-transaction.schema.json"]
testPaths: ["tests/capabilities/evidence/service.test.ts", "tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:587bed106782db5fb216a5f16b8918164d54e783d650f909106c5f6899ed22f5"
---

# 从选择来源到可引用记录

捕获计划确定内容身份，应用后由证据事件和最终记录共同支持报告中的引用。

```mermaid
flowchart TB
  accTitle: 从选择来源到可引用记录
  accDescr: 捕获计划确定内容身份，应用后由证据事件和最终记录共同支持报告中的引用。
  subgraph G0["① 入口"]
    A["规划入口"]
    B["捕获预览"]
  end
  subgraph G1["② 处理"]
    F["应用入口"]
    G["写事务"]
  end
  subgraph G2["③ 结果"]
    I["[权威]证据事件"]
    J["收尾"]
  end
  A -->|"E-1401-01 生成计划"| B
  B -->|"E-1401-02 重算"| F
  F -->|"E-1401-03 执行"| G
  G -->|"E-1401-04 追加"| I
  G -->|"E-1401-05 完成"| J
```

### 本图术语说明

载荷是可供报告引用的字节，清单记录来源与摘要。文件引用给出成员与摘要对，目录结果最多展示前三十二对，另报总数与截断。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/evidence/service.ts#planEvidence` | 规划入口 | 从公共选择生成计划和已记录状态 |
| B | `src/governance/evidence-publication/managed-evidence-capture-planning-service.ts#ManagedEvidenceCapturePlanningService.preview` | 捕获预览 | 校验来源与内容，在构造清单前复核 Demand |
| F | `src/capabilities/evidence/service.ts#applyEvidence` | 应用入口 | 已有证据返回原引用，否则交应用服务 |
| G | `src/governance/evidence-publication/managed-evidence-publication-application-service.ts#ManagedEvidencePublicationApplicationService.apply` | 写事务 | 先建日志，再物化暂存 |
| I | `src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts#appendManagedEvidencePublicationEvent` | 【权威】证据事件 | 执行绑定当前流的证据命令 |
| J | `src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts#completeManagedEvidencePublicationTransaction` | 收尾 | 复核提交与最终记录，退休日志，再读健康权威 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1401-01` | A → B | 生成计划 | 工具将选择与 Demand 标识交给捕获服务 | 间接覆盖：`tests/capabilities/evidence/service.test.ts#RECORD_EVIDENCE_TOOL`，公共入口比较同内容重放、摘要变化与可引用的成员对 |
| `E-1401-02` | B → F | 重算 | 应用重新推导计划，同内容已记返回 already-recorded | 间接覆盖：`tests/capabilities/evidence/service.test.ts#RECORD_EVIDENCE_TOOL`，公共入口比较同内容重放、摘要变化与可引用的成员对 |
| `E-1401-03` | F → G | 执行 | 新记录进入发布应用服务 | 间接覆盖：`tests/capabilities/evidence/service.test.ts#RECORD_EVIDENCE_TOOL`，公共入口比较同内容重放、摘要变化与可引用的成员对 |
| `E-1401-04` | G → I | 追加 | 日志与完整暂存先于证据事件 | 间接覆盖：`tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService`，比较事件前完整暂存、事件后源改变和过期清退 |
| `E-1401-05` | G → J | 完成 | 事件后才发布最终记录、删日志并回读 | 间接覆盖：`tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService`，比较事件前完整暂存、事件后源改变和过期清退 |

评审读取 `src/governance/evidence/managed-evidence-record-reader.ts#loadManagedEvidenceRecord` 和 `src/governance/evidence/managed-evidence-record-reader.ts#readManagedEvidencePayloadMember`。结果导入的 `src/capabilities/result-review/service.ts#readEvidenceMember` 对照成员身份和引用。

## 合同定位

- `src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json`
- `src/contracts/schemas/governance/evidence/managed-evidence-publication-transaction.schema.json`
- `src/contracts/schemas/governance/demand/managed-evidence-recorded-event-data-v1.schema.json`

[图谱目录](../README.md) · [捕获、事务和结算的依赖](./file-dependencies.md) · [中断后何时重读来源](./runtime-call-flow.md) · [确认能解除哪些内容阻塞](./privacy-and-source-consistency.md) · [事件与权威](../04-governance-event-sourcing/README.md) · [评审与生命周期](../07-review-rework-completion/README.md) · [内核与命令](../11-kernel/README.md)
