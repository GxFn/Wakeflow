---
diagramId: "ts-17-diagnostic-bundles"
viewType: "evidence"
truthKind: "current-code"
reviewDepth: "L5"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["tooling/diagnostics/bundle.ts", "tooling/diagnostics/public-summary.ts", "tooling/verification/record-io.ts"]
schemaPaths: []
testPaths: ["tests/tooling/diagnostics/bundle.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:6bb6a2968c31e617a906d3a5fcd2bc15be6a1b3f2d745a8e2cdb66cca0a1fe75"
---

# 故障包如何生成可分享摘要

采集封存明确选定的副本和探针。导出先复验私有包，再用封闭结构生成摘要。

```mermaid
flowchart TB
  accTitle: 故障包如何生成可分享摘要
  accDescr: 采集封存明确选定的副本和探针。
    AT["私有采集"]
    AS["钉住源文件"]
    AU["包读取"]
    AV["分享投影"]
    AW["摘要准入"]
  AT -->|"E-1710-01 读来源"| AS
  AT -->|"E-1710-02 封存后复验"| AU
  AV -->|"E-1710-03 先核对"| AU
  AV -->|"E-1710-04 校验"| AW
```

### 本图术语说明

采集完整度、诊断状态和分享完整性分别报告。缺源、来源变动及不完整探针不能由文件内自称已验证的字段补足。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| AT | `tooling/diagnostics/bundle.ts#collectDiagnosticBundle` | 私有采集 | 复制指定输入，复核探针和来源 |
| AS | `tooling/verification/record-io.ts#readObservedFile` | 钉住源文件 | 按预算读取源字节和身份 |
| AU | `tooling/diagnostics/bundle.ts#readDiagnosticBundle` | 包读取 | 复验封存、成员、原始副本和探针 |
| AV | `tooling/diagnostics/public-summary.ts#exportDiagnosticSummary` | 分享投影 | 选取受限字段并写独立报告 |
| AW | `tooling/diagnostics/public-summary.ts#validateSummary` | 摘要准入 | 检查封闭形状、计数与规范摘要 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1710-01` | AT → AS | 读来源 | 经 copySources 读取，复查时比较来源身份和字节 | `tests/tooling/diagnostics/bundle.test.ts#collectDiagnosticBundle`，覆盖来源变化、封存失败和探针缺失 |
| `E-1710-02` | AT → AU | 封存后复验 | ready 文件、探针、成员与摘要需互相对应 | `tests/tooling/diagnostics/bundle.test.ts#collectDiagnosticBundle`，覆盖来源变化、封存失败和探针缺失 |
| `E-1710-03` | AV → AU | 先核对 | 摘要只从已核对的私有材料取允许字段 | `tests/tooling/diagnostics/bundle.test.ts#exportDiagnosticSummary`，比较可分享字段与对私有值的排除 |
| `E-1710-04` | AV → AW | 校验 | 投影按规范摘要和字段关系再准入，单独查看也经同一函数 | 间接覆盖：`tests/tooling/diagnostics/bundle.test.ts#inspectDiagnosticSummary`，拒绝多余字段、错误数量和伪造验证声明 |

独立查看入口 `tooling/diagnostics/public-summary.ts#inspectDiagnosticSummary` 只读已导出的摘要，测试还覆盖重算摘要后仍夹带额外字段的拒绝。

[图谱目录](../README.md) · [本专题](./README.md) · [构建、检查和安装预检的直接导入](./file-dependencies.md) · [怎样判断制品与源码重建一致](./runtime-call-flow.md)
