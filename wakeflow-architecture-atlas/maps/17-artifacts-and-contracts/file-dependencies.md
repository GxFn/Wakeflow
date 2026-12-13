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

安装预检和源码一致性检查为什么会出现在同一张依赖图里？安装预检从 `check-plugin-artifacts.ts` 取的是单份制品的清单验证函数。检查模块里的另一个函数才会调用构建器。沿文件边能走到构建器，不代表预检启动了构建。

```mermaid
flowchart TB
  accTitle: 构建、检查和安装预检的直接导入
  accDescr: 安装预检只引用清单验证，源码一致性检查另有构建和比较分支。
  subgraph ROOTS["安装预检"]
    I["[工具] I 安装预检 · inspect-local-installation.ts"]
  end
  subgraph DOMAIN["检查与构建"]
    G["[工具] G 检查入口 · check-plugin-artifacts.ts"]
    A["[工具] A 构建入口 · build-plugin-artifacts.ts"]
  end
  subgraph SHARED["版本与依赖"]
    J["[工具] J 版本输入 · plugin-metadata.ts"]
    D["[工具] D 运行依赖 · plugin-dependency-closure.ts"]
  end
  I -->|"E-1702-01 导入值"| G
  G -->|"E-1702-02 导入值"| A
  A -->|"E-1702-03 导入值与类型"| J
  A -->|"E-1702-04 导入值与类型"| D
```

### 本图术语说明

安装预检只引用清单验证，源码一致性检查另有构建和比较分支。这里都是维护工具，版本来自发布输入，运行依赖按构建时识别出的外部包计算。

图中只保留这条路径涉及的直接引用。图上的**值**包括函数、类和常量，**类型**只参与编译检查。文件箭头不表示调用次序。表中列出导入成员，测试列标明相邻行为的断言。 [完整静态引用](../../plans/review-2026-12-12-1.4.12/import-graph.json)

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
| `E-1702-01` | I → G | 导入值 | 只取单份制品的清单验证函数。值　`verifyArtifactAgainstManifest` | `tests/artifacts/immutable-local-installation.test.ts#inspectLocalInstallation`，比较新版本、相同版本及不可替换目录 |
| `E-1702-02` | G → A | 导入值 | 源码一致性检查显式指定候选输出目录后重建。值　`buildWakeflowPluginArtifacts` | `tests/artifacts/plugin-artifact-check.test.ts#checkWakeflowPluginArtifacts`，对照重建的候选制品和两份市场条目，断言完整检查成功 |
| `E-1702-03` | A → J | 导入值与类型 | 构建器使用版本输入、引擎约束与宿主元数据生成清单相关文件。值　`parsePluginNodeEngineBounds`、`PLUGIN_ENGINES_NODE`、`PLUGIN_NAME`、`pluginDirectoryName`、`pluginManifestPath`、`pluginPackageName`、`readReleaseVersion`、`renderPackageJson`、`renderPluginManifest`。类型　`PluginHostId`、`ReleaseVersion` | `tests/artifacts/plugin-artifacts.test.ts#buildWakeflowPluginArtifacts`，经构建核对自包含模块、宿主差异和依赖集合 |
| `E-1702-04` | A → D | 导入值与类型 | 构建器先解析外部运行依赖，再收集随制品分发的文件。值　`collectVendoredFiles`、`resolveRuntimeDependencyClosure`。类型　`RuntimeDependencyPackage` | `tests/artifacts/plugin-artifacts.test.ts#buildWakeflowPluginArtifacts`，经构建核对自包含模块、宿主差异和依赖集合 |

[图谱目录](../README.md) · [本专题](./README.md) · [怎样判断制品与源码重建一致](./runtime-call-flow.md)
