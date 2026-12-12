---
diagramId: "ts-17-file-dependencies"
viewType: "file-dependency"
truthKind: "current-code"
reviewDepth: "L3"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["tooling/artifacts/build-plugin-artifacts.ts", "tooling/artifacts/check-plugin-artifacts.ts", "tooling/artifacts/inspect-local-installation.ts", "tooling/artifacts/plugin-dependency-closure.ts", "tooling/artifacts/plugin-metadata.ts"]
schemaPaths: []
testPaths: ["tests/artifacts/immutable-local-installation.test.ts", "tests/artifacts/plugin-artifact-check.test.ts", "tests/artifacts/plugin-artifacts.test.ts"]
refreshTriggers: ["assets/release/version.json"]
sourceFingerprint: "sha256:c47d38a4cde8ba1684526101b264a8d8897500d232ac564e1306b768de59eda6"
---

# 构建、检查和安装预检的直接导入

检查器调用构建器产生比较基线，预检只复用清单验证。

```mermaid
flowchart TB
  accTitle: 构建、检查和安装预检的直接导入
  accDescr: 检查器调用构建器产生比较基线，预检只复用清单验证。
  subgraph G0["工具"]
    I["[工具] I 安装预检 · inspect-local-installation.ts"]
    G["[工具] G 检查入口 · check-plugin-artifacts.ts"]
    A["[工具] A 构建入口 · build-plugin-artifacts.ts"]
    J["[工具] J 版本输入 · plugin-metadata.ts"]
    D["[工具] D 运行依赖 · plugin-dependency-closure.ts"]
  end
  I -->|"E-1702-01 导入"| G
  G -->|"E-1702-02 导入"| A
  A -->|"E-1702-03 导入"| J
  A -->|"E-1702-04 导入"| D
```

### 本图术语说明

箭头只表示直接模块引用，含类型。节点编号区分同名文件。按本题折叠未展开的公共模块与生成文件，[完整 TS 邻接表](../../plans/review-2026-12-12-1.4.12/import-graph.json)保留其余内部边。测试列说明所用行为入口，导入本身由 SWC 解析。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| I | `tooling/artifacts/inspect-local-installation.ts#inspectLocalInstallation` | 安装预检 | 核实候选与目标版本目录，返回处置 |
| G | `tooling/artifacts/check-plugin-artifacts.ts#checkWakeflowPluginArtifacts` | 检查入口 | 重建并比较两个制品及市场条目 |
| A | `tooling/artifacts/build-plugin-artifacts.ts#buildWakeflowPluginArtifacts` | 构建入口 | 读取已编译源码、宿主定义与发布版本 |
| J | `tooling/artifacts/plugin-metadata.ts#readReleaseVersion` | 版本输入 | 从版本文件取得发布版本 |
| D | `tooling/artifacts/plugin-dependency-closure.ts#resolveRuntimeDependencyClosure` | 运行依赖 | 用锁文件与安装内容核实外部包 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1702-01` | I → G | 导入 | 直接引用 `verifyArtifactAgainstManifest` | `tests/artifacts/immutable-local-installation.test.ts#inspectLocalInstallation`，比较新版本、相同版本及不可替换目录 |
| `E-1702-02` | G → A | 导入 | 直接引用 `buildWakeflowPluginArtifacts` | `tests/artifacts/plugin-artifact-check.test.ts#checkWakeflowPluginArtifacts`，经校验比较缺件、多件、变更和市场差异 |
| `E-1702-03` | A → J | 导入 | 直接引用 `parsePluginNodeEngineBounds, PLUGIN_ENGINES_NODE, PLUGIN_NAME, pluginDirectoryName, pluginManifestPath, pluginPackageName, readReleaseVersion, renderPackageJson, renderPluginManifest, type PluginHostId, type ReleaseVersion` | `tests/artifacts/plugin-artifacts.test.ts#buildWakeflowPluginArtifacts`，经构建核对自包含模块、宿主差异和依赖集合 |
| `E-1702-04` | A → D | 导入 | 直接引用 `collectVendoredFiles, resolveRuntimeDependencyClosure, type RuntimeDependencyPackage` | `tests/artifacts/plugin-artifacts.test.ts#buildWakeflowPluginArtifacts`，经构建核对自包含模块、宿主差异和依赖集合 |

[图谱目录](../README.md) · [本专题](./README.md) · [怎样判断制品与源码重建一致](./runtime-call-flow.md)
