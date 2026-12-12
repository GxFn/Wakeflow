---
diagramId: "ts-17-runtime-call-flow"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["tooling/artifacts/build-plugin-artifacts.ts", "tooling/artifacts/check-plugin-artifacts.ts", "tooling/release/check-release-consistency.ts"]
schemaPaths: []
testPaths: ["tests/artifacts/plugin-artifact-check.test.ts", "tests/release/check-release-consistency.test.ts"]
refreshTriggers: ["assets/release/version.json", "package.json"]
sourceFingerprint: "sha256:ea294184e24713ee2f505e36d4a3b81c2270569c565bffce19495eaf90aec6b1"
---

# 怎样判断制品与源码重建一致

检查先在候选目录重建，再检查受管目录及市场元数据。

```mermaid
flowchart TB
  accTitle: 怎样判断制品与源码重建一致
  accDescr: 检查先在候选目录重建，再检查受管目录及市场元数据。
    G["检查入口"]
    A["构建入口"]
    H["清单验证"]
    K["市场核对"]
  G -->|"E-1703-01 生成比较项"| A
  G -->|"E-1703-02 检查已提交目录"| H
  G -->|"E-1703-03 比较"| K
```

### 本图术语说明

清单检验和发布一致性分开。运行时文件清单相符不代表已打标签或远端门已通过。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| G | `tooling/artifacts/check-plugin-artifacts.ts#checkWakeflowPluginArtifacts` | 检查入口 | 重建并比较两个制品及市场条目 |
| A | `tooling/artifacts/build-plugin-artifacts.ts#buildWakeflowPluginArtifacts` | 构建入口 | 读取已编译源码、宿主定义与发布版本 |
| H | `tooling/artifacts/check-plugin-artifacts.ts#verifyArtifactAgainstManifest` | 清单验证 | 校验文件集合、字节和摘要 |
| K | `tooling/artifacts/check-plugin-artifacts.ts#checkMarketplaces` | 市场核对 | 与两种宿主的预期结构比较 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1703-01` | G → A | 生成比较项 | 显式传入独立候选输出 | `tests/artifacts/plugin-artifact-check.test.ts#checkWakeflowPluginArtifacts`，经校验比较缺件、多件、变更和市场差异 |
| `E-1703-02` | G → H | 检查已提交目录 | 缺失、多余或摘要漂移分别失败，随后对照候选清单 | `tests/artifacts/plugin-artifact-check.test.ts#verifyArtifactAgainstManifest`，对照实际文件和清单 |
| `E-1703-03` | G → K | 比较 | 两宿主市场目录逐项比较预期结构，键序独立 | `tests/artifacts/plugin-artifact-check.test.ts#checkWakeflowPluginArtifacts`，经校验比较缺件、多件、变更和市场差异 |

发布一致性由 `tooling/release/check-release-consistency.ts#checkWakeflowReleaseConsistency` 另核五个版本来源、引擎、清单资格、主分支清洁度、标签和远端状态。见 `tests/release/check-release-consistency.test.ts#checkWakeflowReleaseConsistency`。

[图谱目录](../README.md) · [本专题](./README.md) · [构建、检查和安装预检的直接导入](./file-dependencies.md)
