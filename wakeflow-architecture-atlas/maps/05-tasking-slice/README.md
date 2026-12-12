---
diagramId: "ts-05-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["reader", "maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/application/command/demand-append-tool.ts", "src/capabilities/tasking/decide.ts", "src/capabilities/tasking/service.ts", "src/capabilities/tasking/tool.ts", "src/governance/demand/demand-acceptance-coverage.ts", "src/governance/demand/demand-planning-facts.ts", "src/governance/demand/task-package-projection-store.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json", "src/contracts/schemas/governance/demand/target-task-planned-event-data-v1.schema.json", "src/contracts/schemas/governance/tasking/task-package.schema.json"]
testPaths: ["tests/capabilities/tasking/service.test.ts", "tests/entrypoints/wakeflow-public-mcp-planning-gap.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:045e1794105ded119eb4ec1b5e10d8db92874a69c300759862afc18552b5d26b"
---

# 一条验收要求怎样变成一份任务

控制窗口把需求拆成目标。每个目标的任务包要写明做什么、允许改哪里、怎样证明做完，并指出它对应的需求记录和条目。**写好任务包确定了工作范围，真正发送还需要投递许可。**

以[两个仓库的求和任务](../10-end-to-end-business-flow/README.md)为例，Alpha 的包引用第一条，Beta 的包引用第二条。只规划 Alpha 时，第二条仍是规划缺口。两个包都建好后，规划缺口可以为空，但两份工作还要分别完成和评审。

| 决策 | 控制窗口提供 | Wakeflow 检查或推导 |
| --- | --- | --- |
| 规划实现 | 仓库、目标、边界、验收锚点和依赖 | 确认锚点存在，核对仓库与所属 Pod，需要时推导产品窗口 |
| 规划测试 | 测试问题、步骤、设置策略和次数限制 | 读取环境与已接受的实现版本，检查条目覆盖 |
| 再给同一仓库派任务 | 说明与先前目标的关系 | 按旧目标状态检查应取代还是续接，保留旧包的历史 |

## 为什么任务文件可以再生成

规划事件中保存完整任务包。供窗口读取的任务文件是它的投影，也就是按记录生成的副本。

```mermaid
flowchart TB
  accTitle: 一条验收要求怎样变成一份任务
  accDescr: 首次规划把任务包写入规划事件，同键重放从原事件取包。
  subgraph G0["① 受理任务"]
    A["规划入口"]
    B["规划规则"]
  end
  subgraph G1["② 追加规划事件"]
    D["生成规划命令"]
    P["提交或重放"]
  end
  subgraph G2["③ 供目标窗口读取"]
    Q["[视图]任务包"]
  end
  A -->|"E-0501-01 绑定规划规则"| B
  B -->|"E-0501-02 新请求"| D
  B -->|"E-0501-03 提交或重放"| P
  P -->|"E-0501-04 写入任务文件"| Q
```

### 本图术语说明

验收锚点把实现工作指向具体需求记录和条目。包的身份随事件固定，投影按包标识重建。投递另取许可。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/tasking/tool.ts#PLAN_TARGET_TASK_TOOL` | 规划入口 | 绑定规划合同和规划规则 |
| B | `src/capabilities/tasking/service.ts#PLAN_TARGET_TASK_SPEC` | 规划规则 | 首次决策与重放提供不同的包来源 |
| D | `src/capabilities/tasking/service.ts#decidePlan` | 生成规划命令 | 用冻结的包组装规划命令 |
| P | `src/capabilities/tasking/service.ts#planned` | 提交或重放 | 从包标识取投影回执 |
| Q | `src/governance/demand/task-package-projection-store.ts#TaskPackageProjectionStore.materialize` | 【视图】任务包 | 按规划事实写入任务文件任务包文件 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0501-01` | A → B | 绑定规划规则 | 通过 defineDemandAppendTool 装配合同与规格 | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，经规划调用核对首次、重放、错误锚点和自动指派 |
| `E-0501-02` | B → D | 新请求 | 通过 decidePlan 生成 tasking.plan-target-task 命令 | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，经规划调用核对首次、重放、错误锚点和自动指派 |
| `E-0501-03` | B → P | 提交或重放 | committed 取本次草稿，replay 取原事件 data.taskPackage | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，经规划调用核对首次、重放、错误锚点和自动指派 |
| `E-0501-04` | P → Q | 写入任务文件 | 投影失败按 io-failure 与 projection 报告，已经提交的历史保留 | 间接覆盖：`tests/capabilities/tasking/service.test.ts#TaskPackageProjectionStore`，读回已规划包核对其指派与内容 |

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`
- `src/contracts/schemas/governance/tasking/task-package.schema.json`
- `src/contracts/schemas/governance/demand/target-task-planned-event-data-v1.schema.json`

同一个操作重试时，已有提交可以提供原包，服务用相同标识重建投影。读取失败不能靠重新写一份不同的任务绕过原决定。

[两种任务包的校验](runtime-call-flow.md) · [规划缺口和等待中的依赖](planning-frontier.md) · [怎样取得投递许可](../06-implementation-delivery-review/README.md)

[图谱目录](../README.md) · [任务规划与路线读取的依赖](./file-dependencies.md) · [两种任务包怎样准入](./runtime-call-flow.md) · [缺口怎样进入下一步](./planning-frontier.md) · [事件与权威](../04-governance-event-sourcing/README.md) · [投递与落地](../06-implementation-delivery-review/README.md) · [测试合同](../08-real-environment-testing/README.md) · [观察与投影](../16-observation/README.md)
