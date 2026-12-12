---
diagramId: "ts-14-runtime-call-flow"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/governance/evidence-publication/managed-evidence-publication-application-service.ts", "src/governance/evidence-publication/managed-evidence-publication-payload-materializer.ts", "src/governance/evidence-publication/managed-evidence-publication-stage-materializer.ts", "src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts"]
schemaPaths: ["src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json", "src/contracts/schemas/governance/evidence/managed-evidence-publication-transaction.schema.json", "src/contracts/schemas/governance/demand/managed-evidence-recorded-event-data-v1.schema.json"]
testPaths: ["tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:9d2c9eea35977956783e3e34902cbace4e1e6fc19d0d31c2fa3f6fce6a59b0b1"
---

# 中断后何时重读来源

有匹配提交时直接向前完成。没有提交时比较聚合、配置与暂存完整性。

```mermaid
flowchart TB
  accTitle: 中断后何时重读来源
  accDescr: 有匹配提交时直接向前完成。
    R["恢复"]
    H["暂存树"]
    I["[权威]证据事件"]
    J["收尾"]
    T["过期清退"]
    K["不可变记录"]
  R -->|"E-1403-01 已提交"| J
  R -->|"E-1403-02 未提交且过期"| T
  R -->|"E-1403-03 缺少完整暂存"| H
  R -->|"E-1403-04 完整后追加"| I
  J -->|"E-1403-05 发布"| K
```

### 本图术语说明

聚合引用已在却找不到绑定提交时报 recovery-required。最终记录已可见但同步失败时保留日志，恢复补足结算。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| R | `src/governance/evidence-publication/managed-evidence-publication-application-service.ts#ManagedEvidencePublicationApplicationService.recover` | 恢复 | 从唯一日志与事件位置选择方向 |
| H | `src/governance/evidence-publication/managed-evidence-publication-application-service.ts#materializeStage` | 暂存树 | 根据清单准备成员 |
| I | `src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts#appendManagedEvidencePublicationEvent` | 【权威】证据事件 | 执行绑定当前流的证据命令 |
| J | `src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts#completeManagedEvidencePublicationTransaction` | 收尾 | 复核提交与最终记录，退休日志，再读健康权威 |
| T | `src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts#retireStaleManagedEvidencePublicationTransaction` | 过期清退 | 核对无提交，清退暂存再删日志 |
| K | `src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts#publishFinal` | 不可变记录 | 将完整候选发布到最终位置 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1403-01` | R → J | 已提交 | 读到绑定提交就收尾，不重读原文件 | 间接覆盖：`tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService`，比较事件前完整暂存、事件后源改变和过期清退 |
| `E-1403-02` | R → T | 未提交且过期 | 预期聚合不符，或暂存不完整且配置关系改变，清退旧计划 | 间接覆盖：`tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService`，比较事件前完整暂存、事件后源改变和过期清退 |
| `E-1403-03` | R → H | 缺少完整暂存 | 仍满足计划时才重新打开来源并物化 | 间接覆盖：`tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService`，比较事件前完整暂存、事件后源改变和过期清退 |
| `E-1403-04` | R → I | 完整后追加 | 已有完整暂存可跳过重读，即使之后配置变化 | 间接覆盖：`tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService`，比较事件前完整暂存、事件后源改变和过期清退 |
| `E-1403-05` | J → K | 发布 | 再确认提交和事务权威，发布后复读并退休日志 | 间接覆盖：`tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService`，比较事件前完整暂存、事件后源改变和过期清退 |

## 合同定位

- `src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json`
- `src/contracts/schemas/governance/evidence/managed-evidence-publication-transaction.schema.json`
- `src/contracts/schemas/governance/demand/managed-evidence-recorded-event-data-v1.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [捕获、事务和结算的依赖](./file-dependencies.md)
