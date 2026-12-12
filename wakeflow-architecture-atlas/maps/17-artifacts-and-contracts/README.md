---
diagramId: "ts-17-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["tooling/artifacts/build-plugin-artifacts.ts", "tooling/artifacts/plugin-dependency-closure.ts", "tooling/artifacts/plugin-metadata.ts"]
schemaPaths: []
testPaths: ["tests/artifacts/plugin-artifacts.test.ts"]
refreshTriggers: ["assets/release/version.json", "assets/agent-text/**/*", "package-lock.json", "src/hosts/*/*agent-text-profile.ts"]
sourceFingerprint: "sha256:c77458318505c13ba8b5140ddf2b98c7085efe07df763e50f3305883d3ff4047"
---

# 两个宿主制品从哪些输入生成

构建器为两个宿主分别装配候选，完成后统一替换目标目录。运行时工具与维护工具分别编译。

```mermaid
flowchart TB
  accTitle: 两个宿主制品从哪些输入生成
  accDescr: 构建器为两个宿主分别装配候选，完成后统一替换目标目录。
  subgraph G0["① 入口"]
    A["构建入口"]
    J["版本输入"]
    B["装配单宿主"]
  end
  subgraph G1["② 处理"]
    C["入口闭包"]
    D["运行依赖"]
  end
  subgraph G2["③ 结果"]
    E["出厂文本"]
    F["替换输出"]
  end
  A -->|"E-1701-01 读版本"| J
  A -->|"E-1701-02 循环装配"| B
  B -->|"E-1701-03 取闭包"| C
  B -->|"E-1701-04 解析依赖"| D
  B -->|"E-1701-05 渲染"| E
  A -->|"E-1701-06 发布目录"| F
```

### 本图术语说明

候选默认进入构建区，显式的 committed 模式才写插件目录。制品清单列文件身份，不能证明已经安装或当前宿主已经装载。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `tooling/artifacts/build-plugin-artifacts.ts#buildWakeflowPluginArtifacts` | 构建入口 | 读取已编译源码、宿主定义与发布版本 |
| J | `tooling/artifacts/plugin-metadata.ts#readReleaseVersion` | 版本输入 | 从版本文件取得发布版本 |
| B | `tooling/artifacts/build-plugin-artifacts.ts#assembleCandidate` | 装配单宿主 | 汇合模块、文本、钩子、依赖和元数据 |
| C | `tooling/artifacts/build-plugin-artifacts.ts#candidateClosure` | 入口闭包 | 按启动模块追踪编译依赖，核查观察器共享边界 |
| D | `tooling/artifacts/plugin-dependency-closure.ts#resolveRuntimeDependencyClosure` | 运行依赖 | 用锁文件与安装内容核实外部包 |
| E | `tooling/artifacts/build-plugin-artifacts.ts#agentTextFiles` | 出厂文本 | 解析宿主标记和占位表，渲染逐宿主文本 |
| F | `tooling/artifacts/build-plugin-artifacts.ts#replaceOutputAtomically` | 替换输出 | 两个候选均完成后移动输出目录 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1701-01` | A → J | 读版本 | 发布版本来自 assets/release/version.json | `tests/artifacts/plugin-artifacts.test.ts#buildWakeflowPluginArtifacts`，经构建核对自包含模块、宿主差异和依赖集合 |
| `E-1701-02` | A → B | 循环装配 | 每份宿主定义独立进入临时目录 | `tests/artifacts/plugin-artifacts.test.ts#buildWakeflowPluginArtifacts`，经构建核对自包含模块、宿主差异和依赖集合 |
| `E-1701-03` | B → C | 取闭包 | 分析编译入口，校验观察器可达模块边界 | 间接覆盖：`tests/artifacts/plugin-artifacts.test.ts#buildWakeflowPluginArtifacts`，经构建核对自包含模块、宿主差异和依赖集合 |
| `E-1701-04` | B → D | 解析依赖 | 以外部依赖名收集运行包和允许随包的文件 | 间接覆盖：`tests/artifacts/plugin-artifacts.test.ts#buildWakeflowPluginArtifacts`，经构建核对自包含模块、宿主差异和依赖集合 |
| `E-1701-05` | B → E | 渲染 | 读取共同文本及宿主取值，未登记占位或多余取值均拒绝 | 间接覆盖：`tests/artifacts/plugin-artifacts.test.ts#buildWakeflowPluginArtifacts`，经构建核对自包含模块、宿主差异和依赖集合 |
| `E-1701-06` | A → F | 发布目录 | 写完两份清单才切换输出 | `tests/artifacts/plugin-artifacts.test.ts#buildWakeflowPluginArtifacts`，经构建核对自包含模块、宿主差异和依赖集合 |

本目录只读这些构建与验收路径。验证、实验、导入观察和真实会话分别有自己的证据。下列维护入口不进入插件运行时。

[图谱目录](../README.md) · [构建、检查和安装预检的直接导入](./file-dependencies.md) · [怎样判断制品与源码重建一致](./runtime-call-flow.md) · [一百份 Schema 的生成边界](./schema-and-validation.md) · [相同版本目录是否可复用](./installation-and-runtime-identity.md) · [验证回执怎样结算](./maintainer-verification.md) · [持续集成报告的证明范围](./ci-and-model-evidence.md) · [实验、原生尝试与导入回执](./lab-and-live-tools.md) · [固定业务实验核对到哪里](./lab-business-scenarios.md) · [故障包如何生成可分享摘要](./diagnostic-bundles.md) · [现场判定与下一步度量](./rounds-and-metrics.md) · [受限审阅副本的四个入口](./review-copy.md) · [九层与组合根](../01-overall-architecture/README.md) · [公共入口与宿主](../09-public-mcp-host-seams/README.md) · [观察与投影](../16-observation/README.md)
