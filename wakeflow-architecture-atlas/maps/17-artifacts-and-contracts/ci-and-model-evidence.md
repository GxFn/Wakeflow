---
diagramId: "ts-17-ci-and-model-evidence"
viewType: "evidence"
truthKind: "current-code"
reviewDepth: "L5"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["tooling/testing/model-options.ts", "tooling/verification/export-ci.ts", "tooling/verification/verify.ts"]
schemaPaths: []
testPaths: ["tests/tooling/verification/verify.test.ts"]
refreshTriggers: [".github/workflows/verify.yml", "tests/tooling/verification/ci-workflow.test.ts"]
sourceFingerprint: "sha256:ae3d83310a97d029786c86d53d2a4da99ca7056820b154288f540317b9ef31a7"
---

# 持续集成报告的证明范围

完整验证在执行前锁定模型测试参数，导出只接受与回执相符的摘要和证据。

```mermaid
flowchart TB
  accTitle: 持续集成报告的证明范围
  accDescr: 完整验证在执行前锁定模型测试参数，导出只接受与回执相符的摘要和证据。
    W["维护验证"]
    AA["模型参数门"]
    AB["导出报告"]
    AC["完整性"]
    AD["校验报告"]
  W -->|"E-1707-01 检查参数"| AA
  W -->|"E-1707-02 交付摘要"| AB
  AB -->|"E-1707-03 分档验证"| AC
  AB -->|"E-1707-04 交付报告"| AD
```

### 本图术语说明

持续集成简称 CI。报告的字节完整性与执行来源分开，失败回执也可导出。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| W | `tooling/verification/verify.ts#verifyRepository` | 维护验证 | 选择验证档位，记录运行与最终状态 |
| AA | `tooling/testing/model-options.ts#requireStandardModelOptions` | 模型参数门 | 完整门拒绝自定义模型测试参数 |
| AB | `tooling/verification/export-ci.ts#exportCiVerification` | 导出报告 | 复核输入回执，投影有限字段 |
| AC | `tooling/verification/export-ci.ts#completenessRule` | 完整性 | 判定各档需要的阶段和测试材料 |
| AD | `tooling/verification/export-ci.ts#verifyCiBundle` | 校验报告 | 按文件集合和摘要判定完整性 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1707-01` | W → AA | 检查参数 | gate 在取输入前拒绝自定义参数，quick 可记录自定义取值 | `tests/tooling/verification/verify.test.ts#verifyRepository`，对比取消、输入变化、固定环境与缺少测试证据 |
| `E-1707-02` | W → AB | 交付摘要 | 导出按摘要中的相对位置核验私有回执及记录 | `tests/tooling/verification/verify.test.ts#exportCiVerification`，对比合格回执与未选中测试的 quick 回执 |
| `E-1707-03` | AB → AC | 分档验证 | quick 选中零测试时要求静态阶段且无测试记录 | `tests/tooling/verification/verify.test.ts#exportCiVerification`，对比合格回执与未选中测试的 quick 回执 |
| `E-1707-04` | AB → AD | 交付报告 | 复验文件集合和摘要，改动报告会失败 | `tests/tooling/verification/verify.test.ts#verifyCiBundle`，篡改导出字节后复核失败 |

工作流在 macOS 上分别跑 gate、artifact 和 handoff，gate 还有 Node 24 下界组合。报告、清单与模型反例列在上传路径。版本标签触发独立发布检查。模型选项的缺省种子为 20261003，缺省次数 200。

[图谱目录](../README.md) · [本专题](./README.md) · [构建、检查和安装预检的直接导入](./file-dependencies.md) · [怎样判断制品与源码重建一致](./runtime-call-flow.md)
