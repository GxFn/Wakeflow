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
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json", "src/contracts/schemas/governance/demand/target-task-planned-event-data-v1.schema.json", "src/contracts/schemas/governance/tasking/task-package.schema.json"]
testPaths: ["tests/capabilities/tasking/service.test.ts", "tests/entrypoints/wakeflow-public-mcp-planning-gap.test.ts", "tests/governance/demand/task-package-projection-store.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:8bcfeca29d73ec02d6271861d2e31d6ae560bc722a3e7e4cd4229a91c42179e7"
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
  subgraph G1["② 新请求与已提交请求"]
    D["生成规划命令"]
    P["取已提交的任务包"]
  end
  subgraph G2["③ 供目标窗口读取"]
    Q["[视图]任务包"]
  end
  A -->|"E-0501-01 绑定规划规则"| B
  B -->|"E-0501-02 新请求"| D
  B -->|"E-0501-03 提交或重放"| P
  P -->|"E-0501-04 核对或创建"| Q
```

### 本图术语说明

验收锚点把实现工作指向具体需求记录和条目。包的身份随事件固定，投影按包标识重建。投递另取许可。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/tasking/tool.ts#PLAN_TARGET_TASK_TOOL` | 规划入口 | 绑定规划合同和规划规则 |
| B | `src/capabilities/tasking/service.ts#PLAN_TARGET_TASK_SPEC` | 规划规则 | 首次决策与重放提供不同的包来源 |
| D | `src/capabilities/tasking/service.ts#decidePlan` | 生成规划命令 | 用冻结的包组装规划命令 |
| P | `src/capabilities/tasking/service.ts#planned` | 取已提交的任务包 | 按包标识请求生成或复用投影 |
| Q | `src/governance/demand/task-package-projection-store.ts#TaskPackageProjectionStore.materialize` | 【视图】任务包 | 用规划事件核对和生成任务文件 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0501-01` | A → B | 绑定规划规则 | 工具常量把合同、首次规划规则和重放规则装配到同一入口 | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，首次返回 committed，目标进入 planned |
| `E-0501-02` | B → D | 新请求 | 构包通过后组装规划命令，同时保留本次草稿供提交后使用 | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，虚构锚点和拓扑不符均在追加前拒绝 |
| `E-0501-03` | B → P | 提交或重放 | 新提交用本次草稿，重放从原事件取包。两条路径都调用 planned | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，重放命中原事件，未丢失的文件为 current |
| `E-0501-04` | P → Q | 核对或创建 | 按包标识从事件定位权威内容，再创建或核对文件 | 间接覆盖：`tests/governance/demand/task-package-projection-store.test.ts#materialize`，先移除投影再生成，另写冲突内容后验证原字节未被覆盖 |

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`
- `src/contracts/schemas/governance/tasking/task-package.schema.json`
- `src/contracts/schemas/governance/demand/target-task-planned-event-data-v1.schema.json`

## 同一个调用，为什么有两种状态

| 结果字段 | 第一次规划成功 | 同键原样重放，文件仍在 | 说明 |
| --- | --- | --- | --- |
| `status` | `committed` | `idempotent` | 这次有没有新增规划提交 |
| `taskPackageProjection.disposition` | `created` | `current` | 这次有没有新建任务文件 |

如果规划已经存在，但任务文件缺失，重放可以补建文件。原提交的事件标识保持不变。若同名文件内容冲突，存储拒绝覆盖。这里的两个字段回答不同的问题。见[从事件恢复任务文件](runtime-call-flow.md#提交成功以后任务文件从哪里来)。

[两种任务包的校验](runtime-call-flow.md) · [规划缺口和等待中的依赖](planning-frontier.md) · [怎样取得投递许可](../06-implementation-delivery-review/README.md)

[图谱目录](../README.md) · [任务规划与路线读取的依赖](./file-dependencies.md) · [两种任务包怎样准入](./runtime-call-flow.md) · [缺口怎样进入下一步](./planning-frontier.md) · [事件与权威](../04-governance-event-sourcing/README.md) · [投递与落地](../06-implementation-delivery-review/README.md) · [测试合同](../08-real-environment-testing/README.md) · [观察与投影](../16-observation/README.md)
