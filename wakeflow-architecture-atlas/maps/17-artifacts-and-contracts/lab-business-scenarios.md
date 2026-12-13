---
diagramId: "ts-17-lab-business-scenarios"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["tooling/artifacts/smoke-plugin-artifacts.ts", "tooling/lab/lab.ts", "tooling/lab/synthetic-host.ts", "tooling/lab/workflow-context.ts", "tooling/lab/workflow-demand.ts", "tooling/lab/workflow-judgment.ts", "tooling/lab/workflow-pod.ts", "tooling/lab/workflow-target.ts", "tooling/lab/workflow-test.ts", "tooling/lab/workflow.ts"]
schemaPaths: []
testPaths: ["tests/tooling/lab/workflow-matrix.fixture.ts", "tests/tooling/lab/workflow-matrix.manual.ts"]
refreshTriggers: ["package.json", "tests/tooling/lab/workflow-matrix.manual.ts"]
sourceFingerprint: "sha256:40daff44833293b561dc0f230abcce19c0e81cb0fd545dc530c5f4df46806db3"
---

# 固定业务实验核对到哪里

新实验从就绪检查开始，以合成观察登记窗口，比较归档与清理后的核验结果。

[业务主线](../10-end-to-end-business-flow/README.md)里的 Alpha 与 Beta 来自这里。实验在两个新仓库里写入求和函数，运行固定样本，再复算并比较证据。发送与会话停止则由合成钩子记录表示。这正是为什么归档断言可以成立，而窗口运行身份仍显示未验证。

```mermaid
flowchart LR
  accTitle: 固定业务实验核对到哪里
  accDescr: 从左到右看场景驱动调用的服务。普通场景执行产品目标，判断场景走单独分支。仅工作树场景关闭实验组。
    AE["新实验"]
    AG["业务场景"]
    AH["合成宿主"]
    AI["登记实验窗口"]
    AJ["执行产品目标"]
    AK["测试实验"]
    AL["判断实验"]
    AM["完成归档"]
    AN["关闭实验"]
  AE -->|"E-1709-01 驱动"| AG
  AG -->|"E-1709-02 装配"| AH
  AG -->|"E-1709-03 登记"| AI
  AG -->|"E-1709-04 实现"| AJ
  AG -->|"E-1709-05 测试"| AK
  AG -->|"E-1709-06 判断分支"| AL
  AG -->|"E-1709-07 完成"| AM
  AG -->|"E-1709-08 关闭"| AN
```

### 本图术语说明

从左往右读，右侧各项是场景驱动调用的服务。**合成宿主**提供模拟的窗口观察。**实验矩阵**指制品冒烟中登记的五种组合。

| 场景 | 宿主 | 调用分支和收尾 |
| --- | --- | --- |
| 双产品 `dual-product` | Codex、Claude Code | 两个产品各自实现，独立测试后归档，退役合成绑定 |
| 工作树 `worktree` | Codex、Claude Code | Alpha 和 Beta 各用一份新检出，独立测试并归档后关闭实验 Pod |
| 判断 `judgment` | Claude Code | 走升级、搁置和评审分支，核对归档的关注项，退役合成绑定 |

单产品场景也在工具词汇中，未列入这五种组合。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| AE | `tooling/lab/lab.ts#createLab` | 新实验 | 核对新根，初始化后才封存资源 |
| AG | `tooling/lab/workflow.ts#runWorkflowScenario` | 业务场景 | 启动固定合成业务与归档断言 |
| AH | `tooling/lab/synthetic-host.ts#syntheticHost` | 合成宿主 | 从制品加载宿主资料用于模拟观察 |
| AI | `tooling/lab/workflow-pod.ts#registerLabWindows` | 登记实验窗口 | 为场景生成所需绑定 |
| AJ | `tooling/lab/workflow-target.ts#implementLabProduct` | 执行产品目标 | 在实验仓库写入并核查结果 |
| AK | `tooling/lab/workflow-test.ts#testLabProducts` | 测试实验 | 检查实现并导入逐步报告 |
| AL | `tooling/lab/workflow-judgment.ts#walkJudgmentTargets` | 判断实验 | 走升级、搁置、决定及关注项 |
| AM | `tooling/lab/workflow-demand.ts#completeLabDemand` | 完成归档 | 复读归档供核对 |
| AN | `tooling/lab/workflow-pod.ts#closeLabPod` | 关闭实验 | 清理工作树场景的执行组 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1709-01` | AE → AG | 驱动 | 新建并初始化后才进入业务场景 | 间接覆盖：`tests/tooling/lab/workflow-matrix.fixture.ts#runToolingCli`，经冒烟矩阵调用业务场景，复查归档、状态与清理 |
| `E-1709-02` | AG → AH | 装配 | 按制品与宿主加载合成观察能力 | 间接覆盖：`tests/tooling/lab/workflow-matrix.fixture.ts#runToolingCli`，经冒烟矩阵调用业务场景，复查归档、状态与清理 |
| `E-1709-03` | AG → AI | 登记 | 取得场景窗口与产品工作位置 | 间接覆盖：`tests/tooling/lab/workflow-matrix.fixture.ts#runToolingCli`，经冒烟矩阵调用业务场景，复查归档、状态与清理 |
| `E-1709-04` | AG → AJ | 实现 | 普通分支按产品窗口逐个处理 | 间接覆盖：`tests/tooling/lab/workflow-matrix.fixture.ts#runToolingCli`，经冒烟矩阵调用业务场景，复查归档、状态与清理 |
| `E-1709-05` | AG → AK | 测试 | 真实环境测试模式才执行独立测试步骤 | 间接覆盖：`tests/tooling/lab/workflow-matrix.fixture.ts#runToolingCli`，经冒烟矩阵调用业务场景，复查归档、状态与清理 |
| `E-1709-06` | AG → AL | 判断分支 | judgment 使用控制者评审，核对升级、答复和关注项 | 间接覆盖：`tests/tooling/lab/workflow-matrix.fixture.ts#runToolingCli`，经冒烟矩阵调用业务场景，复查归档、状态与清理 |
| `E-1709-07` | AG → AM | 完成 | 核对归档以及绑定尚在时未验证的运行时关联 | 间接覆盖：`tests/tooling/lab/workflow-matrix.fixture.ts#runToolingCli`，经冒烟矩阵调用业务场景，复查归档、状态与清理 |
| `E-1709-08` | AG → AN | 关闭 | worktree 关闭实验 Pod，其他场景退役合成绑定，最后再核验 | 间接覆盖：`tests/tooling/lab/workflow-matrix.fixture.ts#runToolingCli`，经冒烟矩阵调用业务场景，复查归档、状态与清理 |

矩阵入口 `tests/tooling/lab/workflow-matrix.manual.ts#registerWorkflowMatrix` 属于制品冒烟。另有 `tooling/artifacts/smoke-plugin-artifacts.ts#smokeArtifact` 对目录、初始化、对账、观察、Pod 预览和 hook 执行检查。本轮未运行。

[图谱目录](../README.md) · [本专题](./README.md) · [构建、检查和安装预检的直接导入](./file-dependencies.md) · [怎样判断制品与源码重建一致](./runtime-call-flow.md)
