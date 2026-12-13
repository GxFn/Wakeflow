---
diagramId: "ts-17-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["reader", "maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["tooling/artifacts/build-plugin-artifacts.ts", "tooling/artifacts/plugin-dependency-closure.ts", "tooling/artifacts/plugin-metadata.ts", "tooling/diagnostics/public-summary.ts", "tooling/lab/workflow.ts", "tooling/live/round-check.ts", "tooling/verification/verify.ts"]
schemaPaths: []
testPaths: ["tests/artifacts/plugin-artifacts.test.ts"]
refreshTriggers: ["assets/agent-text/**/*", "assets/release/version.json", "package-lock.json", "src/hosts/*/*agent-text-profile.ts"]
sourceFingerprint: "sha256:8addb2b7ff963555514835502289ce2e3b9625c47135ee144a8c4ddddc25fc8d"
---

# 同一份源码怎样交付给两个宿主

使用者安装的是独立的插件目录。两份插件共享治理规则和合同，各自携带入口、宿主适配器和运行依赖。维护者用来检查源码、创建实验和分析记录的命令留在开发仓库里。

## 先认清三类输入

| 输入 | 如何变成运行文件 | 由什么检查 |
| --- | --- | --- |
| 业务代码与 Schema | 从每个入口追踪编译后的模块，取到它要用的生成合同 | [合同检查](schema-and-validation.md)与候选重建 |
| 两个宿主的差异 | 读宿主配置、钩子、脚本和文本取值，分别装配 | 每个制品都核对文件清单与内容摘要 |
| 发布版本与依赖 | 读唯一版本输入，按锁文件确定外部包 | [制品检查](runtime-call-flow.md)再核对市场条目 |

**模块闭包**就是从指定入口逐层追踪所需引用，直到收齐可达模块。它限定了某个插件必须随附哪些运行文件。

## 装配和输出的顺序

```mermaid
flowchart TB
  accTitle: 同一份源码怎样交付给两个宿主
  accDescr: 构建器为两个宿主分别装配候选，完成后统一替换目标目录。
  subgraph G0["① 读取版本"]
    A["构建入口"]
    J["版本输入"]
    B["装配单宿主"]
  end
  subgraph G1["② 逐宿主收集文件"]
    C["可达模块"]
    D["运行依赖"]
  end
  subgraph G2["③ 替换构建输出"]
    E["随包说明"]
    F["替换输出"]
  end
  A -->|"E-1701-01 读版本"| J
  A -->|"E-1701-02 循环装配"| B
  B -->|"E-1701-03 沿入口追踪"| C
  B -->|"E-1701-04 解析依赖"| D
  B -->|"E-1701-05 渲染"| E
  A -->|"E-1701-06 切换目录"| F
```

### 本图术语说明

候选默认进入构建区，显式的 committed 模式才写插件目录。制品清单列文件身份，不能证明已经安装或当前宿主已经装载。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `tooling/artifacts/build-plugin-artifacts.ts#buildWakeflowPluginArtifacts` | 构建入口 | 读取已编译源码、宿主定义与发布版本 |
| J | `tooling/artifacts/plugin-metadata.ts#readReleaseVersion` | 版本输入 | 从版本文件取得发布版本 |
| B | `tooling/artifacts/build-plugin-artifacts.ts#assembleCandidate` | 装配单宿主 | 汇合模块、文本、钩子、依赖和元数据 |
| C | `tooling/artifacts/build-plugin-artifacts.ts#candidateClosure` | 可达模块 | 按启动模块追踪编译依赖，核查观察器共享边界 |
| D | `tooling/artifacts/plugin-dependency-closure.ts#resolveRuntimeDependencyClosure` | 运行依赖 | 用锁文件与安装内容核实外部包 |
| E | `tooling/artifacts/build-plugin-artifacts.ts#agentTextFiles` | 随包说明 | 解析宿主标记和占位表，渲染逐宿主文本 |
| F | `tooling/artifacts/build-plugin-artifacts.ts#replaceOutputAtomically` | 替换输出 | 两个候选均完成后移动输出目录 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1701-01` | A → J | 读版本 | 发布版本来自 assets/release/version.json | `tests/artifacts/plugin-artifacts.test.ts#buildWakeflowPluginArtifacts`，经构建核对自包含模块、宿主差异和依赖集合 |
| `E-1701-02` | A → B | 循环装配 | 每份宿主定义独立进入临时目录 | `tests/artifacts/plugin-artifacts.test.ts#buildWakeflowPluginArtifacts`，经构建核对自包含模块、宿主差异和依赖集合 |
| `E-1701-03` | B → C | 沿入口追踪 | 分析编译入口，校验观察器可达模块边界 | 间接覆盖：`tests/artifacts/plugin-artifacts.test.ts#buildWakeflowPluginArtifacts`，经构建核对自包含模块、宿主差异和依赖集合 |
| `E-1701-04` | B → D | 解析依赖 | 以外部依赖名收集运行包和允许随包的文件 | 间接覆盖：`tests/artifacts/plugin-artifacts.test.ts#buildWakeflowPluginArtifacts`，经构建核对自包含模块、宿主差异和依赖集合 |
| `E-1701-05` | B → E | 渲染 | 读取共同文本及宿主取值，未登记占位或多余取值均拒绝 | 间接覆盖：`tests/artifacts/plugin-artifacts.test.ts#buildWakeflowPluginArtifacts`，经构建核对自包含模块、宿主差异和依赖集合 |
| `E-1701-06` | A → F | 切换目录 | 写完两份清单才切换输出 | `tests/artifacts/plugin-artifacts.test.ts#buildWakeflowPluginArtifacts`，经构建核对自包含模块、宿主差异和依赖集合 |

本目录只读这些构建与验收路径。验证、实验、导入观察和真实会话分别有自己的证据。下列维护入口不进入插件运行时。

## 什么证据能回答你的问题

| 想确认什么 | 阅读入口 | 该证据能回答到哪里 |
| --- | --- | --- |
| 仓库里的制品是否与源码相符 | [重建与比较](runtime-call-flow.md) | 文件集合、字节和元数据 |
| 安装位置是否可以复用 | [安装预检](installation-and-runtime-identity.md) | 版本目录与清单，不确认宿主实际装载 |
| 业务主线的两个样本来自哪里 | [固定实验](lab-business-scenarios.md) | 新建实验中的执行、复算和归档断言 |
| 哪些步骤需要真实会话 | [实验与原生回执](lab-and-live-tools.md) · [现场判定](rounds-and-metrics.md) | 分开查看合成记录、导入材料和现场采集 |
| 团队能复核什么 | [验证回执](maintainer-verification.md) · [CI 报告](ci-and-model-evidence.md) · [故障摘要](diagnostic-bundles.md) | 从私有来源得到有范围限制的核验结果 |

[图谱目录](../README.md) · [构建、检查和安装预检的直接导入](./file-dependencies.md) · [怎样判断制品与源码重建一致](./runtime-call-flow.md) · [一百份 Schema 的生成边界](./schema-and-validation.md) · [相同版本目录是否可复用](./installation-and-runtime-identity.md) · [验证回执怎样结算](./maintainer-verification.md) · [持续集成报告的证明范围](./ci-and-model-evidence.md) · [实验、原生尝试与导入回执](./lab-and-live-tools.md) · [固定业务实验核对到哪里](./lab-business-scenarios.md) · [故障包如何生成可分享摘要](./diagnostic-bundles.md) · [现场判定与下一步度量](./rounds-and-metrics.md) · [受限审阅副本的四个入口](./review-copy.md) · [九层与组合根](../01-overall-architecture/README.md) · [公共入口与宿主](../09-public-mcp-host-seams/README.md) · [观察与投影](../16-observation/README.md)
