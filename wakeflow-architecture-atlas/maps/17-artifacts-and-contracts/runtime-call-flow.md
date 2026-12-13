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
sourcePaths: ["tooling/artifacts/build-plugin-artifacts.ts", "tooling/artifacts/check-plugin-artifacts.ts", "tooling/artifacts/inspect-local-installation.ts", "tooling/release/check-release-consistency.ts"]
schemaPaths: []
testPaths: ["tests/artifacts/immutable-local-installation.test.ts", "tests/artifacts/plugin-artifact-check.test.ts", "tests/release/check-release-consistency.test.ts"]
refreshTriggers: ["assets/release/version.json", "package.json"]
sourceFingerprint: "sha256:373aecfd5a4f0266d39d65bd48b83b31ae8461db77381a75373772d935c05b63"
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
| `E-1703-01` | G → A | 生成比较项 | 按显式给定的候选目录构建，取得每个宿主对应的候选清单路径 | `tests/artifacts/plugin-artifact-check.test.ts#checkWakeflowPluginArtifacts`，核对重建并比较的成功路径 |
| `E-1703-02` | G → H | 检查已提交目录 | 核对已提交制品与自己的清单，再比较两份清单的原始字节 | `tests/artifacts/plugin-artifact-check.test.ts#verifyArtifactAgainstManifest`，独立构造改内容、增文件、缺文件三个失败分支 |
| `E-1703-03` | G → K | 比较 | 两份市场条目分别与元数据的预期结构比较 | `tests/artifacts/plugin-artifact-check.test.ts#checkMarketplaces`，版本落后、条目缺失或重复均拒绝 |

## 文件、清单和市场条目有三种比较方式

| 对照对象 | 检查内容 | 通过后能得出的结论 |
| --- | --- | --- |
| 制品目录与本目录的清单 | 排除清单文件自身，逐项检查遗漏、多余、字节数、SHA-256 与权限模式 | 这份目录与自己的声明相符 |
| 已提交清单与重建清单 | 直接比较清单文件的原始字节 | 把第一步已核对过的目录关联到这次源码构建。只改清单格式也会产生差异 |
| 两份市场条目与各自的预期对象 | 结构比较，忽略对象键顺序，保留数组顺序、值类型和成员全集 | Claude Code 条目含版本，Codex 条目按无版本的结构核对 |

`tests/artifacts/plugin-artifact-check.test.ts#jsonStructurallyEqual` 中调换对象键序仍相等，调换数组顺序或增加字段就不同。安装预检 `tooling/artifacts/inspect-local-installation.ts#inspectLocalInstallation` 复用第一步。已有同版本目录时还会验证该目录并比较两份清单字节。它只返回预检处置，未执行安装或激活。

发布一致性由 `tooling/release/check-release-consistency.ts#checkWakeflowReleaseConsistency` 另核五个版本来源、引擎、清单资格、主分支清洁度、标签和远端状态。见 `tests/release/check-release-consistency.test.ts#checkWakeflowReleaseConsistency`。

[图谱目录](../README.md) · [本专题](./README.md) · [构建、检查和安装预检的直接导入](./file-dependencies.md)
