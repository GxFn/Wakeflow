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
sourcePaths: ["src/capabilities/tasking/decide.ts", "src/capabilities/tasking/service.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts", "src/governance/demand/task-package-projection-store.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json", "src/contracts/schemas/governance/demand/target-task-planned-event-data-v1.schema.json", "src/contracts/schemas/governance/tasking/task-package.schema.json"]
testPaths: ["tests/capabilities/tasking/decide.test.ts", "tests/capabilities/tasking/escalation-planning.test.ts", "tests/capabilities/tasking/service.test.ts", "tests/governance/demand/task-package-projection-store.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:991d3b9f56bcfaace5eed4602494bd44b6da18dc7649082a3fa1e7071507b733"
---

# 两种任务包怎样准入

同一个规划工具接收两种草稿。实现任务回答“谁去改哪一个仓库”，测试任务回答“要拿哪批已接受的实现验证哪些要求”。两者在 `buildPackage` 按 `workType` 分开。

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

## 同一个字段，在两种任务中的约束

| 检查项 | 实现任务 | 测试任务 |
| --- | --- | --- |
| 计划确认 | 原包或任一补充包要求用户过目时必须带确认时间。控制者自行过目时拒绝多余确认 | 提交计划确认时间会被拒绝 |
| 指派 | 指定仓库。若省略窗口，由当前 Pod 中以该仓库为根的产品窗口补齐。显式提供的窗口也要符合拓扑 | 取当前 Pod 的测试窗口，执行环境由该次工作的测试决定提供 |
| 验收引用 | 每个锚点按原包或补充包的记录摘要、验收章节和条目标识核对。单份实现包可以只负责部分条目 | 按顺序生成 `ts-1` 等步骤标识，先核对每一步的引用，再核对整份合同是否覆盖要求 |
| 与旧目标的关系 | 已有同仓库目标时按旧目标阶段检查取代或续接 | 复测有指定前代。合同替换还要核对允许改变的步骤 |

第一关之前还有工作类型限制。研究类工作拒绝实现规划，`controller-only` 模式拒绝测试规划。见 `src/capabilities/tasking/service.ts#buildImplementationPackage`、`src/capabilities/tasking/service.ts#buildTestPackage` 以及 `tests/capabilities/tasking/service.test.ts#planFixtureTargetTask` 中的两类任务断言。

## 提交成功以后，任务文件从哪里来

1. **定位事件。** `src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts#DemandEventSourcingRepository.findTargetTaskPlannedEvent` 先读当前聚合，再按事件类型索引和索引后的尾部定位唯一的规划事件。索引不可用时回退到完整读取。事件中的包还要与目标摘要和当前修订相符。
2. **只创建，不覆盖。** `src/governance/demand/task-package-projection-store.ts#TaskPackageProjectionStore.materialize` 按包标识计算路径，尝试原子创建。已有同名文件时会回读并核对内容。若另一创建者正在清理双链接暂存，只对已有文件的 `recovery-required` 做有界重读。
3. **区分两个摘要。** `taskPackageDigest` 描述包的业务内容，`documentDigest` 来自投影文件。返回的 `resourceRef` 给出投影路径。字段由 `src/capabilities/tasking/service.ts#plannedBody` 组装。

**一条失败响应不足以断定没有提交。** 投影模块失败时，规划服务报告 `io-failure/projection`。另一类失败发生在投影之后，计算 `next` 读不到评审快照时报告 `io-failure/result-review-snapshot`。后者的测试在追加后破坏读取条件，恢复后原样重试，确认提交只增加一条。对应 `tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`。文件缺失、并发创建和冲突文件的断言分别见 `tests/governance/demand/task-package-projection-store.test.ts#materialize`。

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`
- `src/contracts/schemas/governance/tasking/task-package.schema.json`
- `src/contracts/schemas/governance/demand/target-task-planned-event-data-v1.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [任务规划与路线读取的依赖](./file-dependencies.md)
