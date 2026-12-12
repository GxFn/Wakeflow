---
diagramId: "ts-05-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/application/command/demand-append-tool.ts", "src/capabilities/tasking/service.ts", "src/capabilities/tasking/tool.ts", "src/governance/demand/task-package-projection-store.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json", "src/contracts/schemas/governance/tasking/task-package.schema.json", "src/contracts/schemas/governance/demand/target-task-planned-event-data-v1.schema.json"]
testPaths: ["tests/capabilities/tasking/service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:5d38735e6a2277ff843304d56064ff768f216b0e3dc8434e8381369d72cc6980"
---

# 规划冻结的事实与可重建的文件

首次规划把任务包写入规划事件，同键重放从原事件取包。两路都要取得任务包投影。

```mermaid
flowchart TB
  accTitle: 规划冻结的事实与可重建的文件
  accDescr: 首次规划把任务包写入规划事件，同键重放从原事件取包。
  subgraph G0["① 入口"]
    A["规划入口"]
    B["追加规格"]
  end
  subgraph G1["② 处理"]
    D["构造命令"]
    P["提交或重放"]
  end
  subgraph G2["③ 结果"]
    Q["[视图]任务包"]
  end
  A -->|"E-0501-01 选取规格"| B
  B -->|"E-0501-02 新请求"| D
  B -->|"E-0501-03 提交或重放"| P
  P -->|"E-0501-04 物化"| Q
```

### 本图术语说明

验收锚点把实现工作指向具体需求记录和条目。包的身份随事件固定，投影按包标识重建。投递另取许可。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/tasking/tool.ts#PLAN_TARGET_TASK_TOOL` | 规划入口 | 绑定规划合同和追加规格 |
| B | `src/capabilities/tasking/service.ts#PLAN_TARGET_TASK_SPEC` | 追加规格 | 首次决策与重放提供不同的包来源 |
| D | `src/capabilities/tasking/service.ts#decidePlan` | 构造命令 | 用冻结的包组装规划命令 |
| P | `src/capabilities/tasking/service.ts#planned` | 提交或重放 | 从包标识取投影回执 |
| Q | `src/governance/demand/task-package-projection-store.ts#TaskPackageProjectionStore.materialize` | 【视图】任务包 | 按规划事实物化任务包文件 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0501-01` | A → B | 选取规格 | 通过 defineDemandAppendTool 装配合同与规格 | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，经规划调用核对首次、重放、错误锚点和自动指派 |
| `E-0501-02` | B → D | 新请求 | 通过 decidePlan 生成 tasking.plan-target-task 命令 | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，经规划调用核对首次、重放、错误锚点和自动指派 |
| `E-0501-03` | B → P | 提交或重放 | committed 取本次草稿，replay 取原事件 data.taskPackage | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，经规划调用核对首次、重放、错误锚点和自动指派 |
| `E-0501-04` | P → Q | 物化 | 投影失败按 io-failure 与 projection 报告，已经提交的历史保留 | 间接覆盖：`tests/capabilities/tasking/service.test.ts#TaskPackageProjectionStore`，读回已规划包核对其指派与内容 |

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`
- `src/contracts/schemas/governance/tasking/task-package.schema.json`
- `src/contracts/schemas/governance/demand/target-task-planned-event-data-v1.schema.json`

[图谱目录](../README.md) · [任务规划与路线读取的依赖](./file-dependencies.md) · [两种任务包怎样准入](./runtime-call-flow.md) · [缺口怎样进入下一步](./planning-frontier.md) · [事件与权威](../04-governance-event-sourcing/README.md) · [投递与落地](../06-implementation-delivery-review/README.md) · [测试合同](../08-real-environment-testing/README.md) · [观察与投影](../16-observation/README.md)
