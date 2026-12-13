---
diagramId: "ts-14-privacy-and-source-consistency"
viewType: "authority"
truthKind: "current-code"
reviewDepth: "L1"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/governance/evidence-publication/managed-evidence-capture-planning-service.ts", "src/governance/evidence-publication/managed-evidence-commit-recording.ts", "src/governance/evidence/managed-evidence-commit-observation.ts", "src/kernel/privacy-scan.ts"]
schemaPaths: ["src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json", "src/contracts/schemas/entrypoints/wakeflow-record-evidence-request.schema.json"]
testPaths: ["tests/capabilities/result-review/reported-commit-evidence.test.ts", "tests/governance/evidence-publication/managed-evidence-capture-planning-service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:b870cceda3c1dae0b20fac463a881c885f33a7e9a0149ba0db8fd07139f88cec"
---

# 确认能解除哪些内容阻塞

文件与目录取实际字节，观察、链接和提交形成引用投影。凭证发现不能通过确认消除。

```mermaid
flowchart TB
  accTitle: 确认能解除哪些内容阻塞
  accDescr: 文件与目录取实际字节，观察、链接和提交形成引用投影。
    B["捕获预览"]
    C["来源分派"]
    D["公开阻塞"]
    E["[计划]清单"]
  B -->|"E-1404-01 读取"| C
  B -->|"E-1404-02 核对"| D
  B -->|"E-1404-03 固定"| E
```

### 本图术语说明

opaque 表示无法当作普通文本审查。提交投影记录观察到的树、改动路径和补丁摘要，链接保存引用。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| B | `src/governance/evidence-publication/managed-evidence-capture-planning-service.ts#ManagedEvidenceCapturePlanningService.preview` | 捕获预览 | 校验来源与内容，在构造清单前复核 Demand |
| C | `src/governance/evidence-publication/managed-evidence-capture-planning-service.ts#captureSelectedSource` | 来源分派 | 选择路径、观察、链接或提交 |
| D | `src/governance/evidence-publication/managed-evidence-capture-planning-service.ts#deriveManagedEvidenceContentBlockers` | 公开阻塞 | 凭证始终阻塞，其他不透明成员看内容策略 |
| E | `src/governance/evidence-publication/managed-evidence-capture-planning-service.ts#createManifest` | 【计划】清单 | 固定来源、载荷、复核事实与摘要 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1404-01` | B → C | 读取 | 单文件稳定读，目录在逐文件检查前后重算树身份 | 间接覆盖：`tests/governance/evidence-publication/managed-evidence-capture-planning-service.test.ts#ManagedEvidenceCapturePlanningService`，覆盖真实文件、目录、引用投影及确认仍拒绝凭证 |
| `E-1404-02` | B → D | 核对 | 逐项列出 credentialFindings，reject 还阻塞 opaqueFileRefs | 间接覆盖：`tests/governance/evidence-publication/managed-evidence-capture-planning-service.test.ts#ManagedEvidenceCapturePlanningService`，覆盖真实文件、目录、引用投影及确认仍拒绝凭证 |
| `E-1404-03` | B → E | 固定 | 重新核对配置与聚合后写入计划清单，确认只针对不透明内容 | 间接覆盖：`tests/governance/evidence-publication/managed-evidence-capture-planning-service.test.ts#ManagedEvidenceCapturePlanningService`，覆盖真实文件、目录、引用投影及确认仍拒绝凭证 |

结果导入另有提交证据路径。能观察仓库而提交不存在时拒绝导入，仓库不可观察时评审显示未核实。每次最多记录八个提交，个别记录失败不会阻止后续项。见 `tests/capabilities/result-review/reported-commit-evidence.test.ts#importFixtureImplementationResult`。

## 合同定位

- `src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-record-evidence-request.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [捕获、事务和结算的依赖](./file-dependencies.md) · [中断后何时重读来源](./runtime-call-flow.md)
