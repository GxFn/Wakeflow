---
diagramId: "ts-05-runtime-call-flow"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/tasking/decide.ts", "src/capabilities/tasking/service.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json", "src/contracts/schemas/governance/tasking/task-package.schema.json", "src/contracts/schemas/governance/demand/target-task-planned-event-data-v1.schema.json"]
testPaths: ["tests/capabilities/tasking/decide.test.ts", "tests/capabilities/tasking/escalation-planning.test.ts", "tests/capabilities/tasking/service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:0af5648dcad7c1ff837c729f9138c79284cbd5de207aad7ea9154717882042d5"
---

# 两种任务包怎样准入

实现包按用户过目条件与仓库拓扑检查，测试包按实现基线和测试合同检查。

```mermaid
flowchart TB
  accTitle: 两种任务包怎样准入
  accDescr: 实现包按用户过目条件与仓库拓扑检查，测试包按实现基线和测试合同检查。
    D["构造命令"]
    M["工作类型"]
    I["实现合同"]
    T["测试合同"]
    U["过目条件"]
    V["测试准入"]
  D -->|"E-0503-01 构包"| M
  M -->|"E-0503-02 实现分支"| I
  M -->|"E-0503-03 测试分支"| T
  I -->|"E-0503-04 检查过目"| U
  T -->|"E-0503-05 检查模式"| V
```

### 本图术语说明

lineage 表示同仓库与先前目标的关系。首次无谱系，未接受目标走取代，已接受目标走续接。dependsOn 只能指向本 Demand 已规划的实现目标。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| D | `src/capabilities/tasking/service.ts#decidePlan` | 构造命令 | 用冻结的包组装规划命令 |
| M | `src/capabilities/tasking/service.ts#buildPackage` | 工作类型 | 按 workType 路由 |
| I | `src/capabilities/tasking/service.ts#buildImplementationPackage` | 实现合同 | 校验验收锚点、指派、谱系与依赖 |
| T | `src/capabilities/tasking/service.ts#buildTestPackage` | 测试合同 | 取环境、基线及测试步骤并检查容量 |
| U | `src/capabilities/tasking/decide.ts#derivePlanReview` | 过目条件 | user 需要确认时间，controller 拒绝多余确认 |
| V | `src/capabilities/tasking/decide.ts#deriveTestPlanningBlockers` | 测试准入 | 检查测试模式、实现接受和已有测试 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0503-01` | D → M | 构包 | 决策先等待 buildPackage | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，经规划调用核对首次、重放、错误锚点和自动指派 |
| `E-0503-02` | M → I | 实现分支 | 未给窗口时取本 Pod 内以指定仓库为根的产品窗口 | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，经规划调用核对首次、重放、错误锚点和自动指派 |
| `E-0503-03` | M → T | 测试分支 | 对比步骤引用、覆盖和替换范围，冻结前检查投递容量 | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，经规划调用核对首次、重放、错误锚点和自动指派 |
| `E-0503-04` | I → U | 检查过目 | 原包或任一补充包要求用户过目即要求 confirmedAt | `tests/capabilities/tasking/decide.test.ts#derivePlanReview`，对照缺失和多余确认 |
| `E-0503-05` | T → V | 检查模式 | controller-only 拒绝测试任务，已有未终结测试目标也受限 | `tests/capabilities/tasking/decide.test.ts#deriveTestPlanningBlockers`，区分实现未接受及未终结测试目标 |

等待升级答复时，取代或依赖该实现目标的规划被拒。独立仓库仍可规划。见 `tests/capabilities/tasking/escalation-planning.test.ts#readDemandControllerRoute`。

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`
- `src/contracts/schemas/governance/tasking/task-package.schema.json`
- `src/contracts/schemas/governance/demand/target-task-planned-event-data-v1.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [任务规划与路线读取的依赖](./file-dependencies.md)
