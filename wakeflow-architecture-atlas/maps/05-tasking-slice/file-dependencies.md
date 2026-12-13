---
diagramId: "ts-05-file-dependencies"
viewType: "file-dependency"
truthKind: "current-code"
reviewDepth: "L3"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/tasking/decide.ts", "src/capabilities/tasking/service.ts", "src/capabilities/tasking/tool.ts", "src/governance/controller/demand-controller-route.ts", "src/governance/demand/demand-planning-facts.ts", "src/governance/demand/task-package-projection-store.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json", "src/contracts/schemas/governance/demand/target-task-planned-event-data-v1.schema.json", "src/contracts/schemas/governance/tasking/task-package.schema.json"]
testPaths: ["tests/capabilities/tasking/decide.test.ts", "tests/capabilities/tasking/service.test.ts", "tests/governance/controller/demand-controller-route-dependency-order.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:265786ce614f0fd3fc3136471d7fc2eb802576c154be57d2ed759ced93389574"
---

# 任务规划与路线读取的依赖

有两种代码会关心任务包。规划服务 `tasking/service.ts` 使用规则模块和投影存储，处理新任务与重放。控制路线 `demand-controller-route.ts` 从规划事实读取目标次序和验收缺口。这两组读写有共同的业务对象，图上却没有从投影文件到路线的箭头。

```mermaid
flowchart TB
  accTitle: 任务规划与路线读取的依赖
  accDescr: 规划服务和控制路线从不同模块取得任务包与规划事实。
  subgraph ROOTS["规划工具"]
    A["[源码] A 规划入口 · tool.ts"]
    B["[源码] B 追加规格 · service.ts"]
  end
  subgraph DOMAIN["切片规则"]
    U["[源码] U 过目条件 · decide.ts"]
  end
  subgraph SHARED["事件投影与路线"]
    Q["[源码] Q [视图]任务包 · task-package-projection-store.ts"]
    L["[源码] L 路线读取 · demand-controller-route.ts"]
    F["[源码] F 规划事实 · demand-planning-facts.ts"]
  end
  A -->|"E-0502-01 导入值"| B
  B -->|"E-0502-02 导入值与类型"| U
  B -->|"E-0502-03 导入值与类型"| Q
  L -->|"E-0502-04 导入值与类型"| F
```

### 本图术语说明

规划服务和控制路线从不同模块取得任务包与规划事实。这里的投影是按已提交内容生成的文件。路线从审计结果取包，另从账本读验收要求。文档中的成员表列出整个模块的直接依赖，单次请求只进入一种工作类型的分支。

图中只保留这条路径涉及的直接引用。图上的**值**包括函数、类和常量，**类型**只参与编译检查。文件箭头不表示调用次序。表中列出导入成员，测试列标明相邻行为的断言。 [完整静态引用](../../plans/review-2026-12-12-1.4.12/import-graph.json)

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/tasking/tool.ts#PLAN_TARGET_TASK_TOOL` | 规划入口 | 绑定规划合同和追加规格 |
| B | `src/capabilities/tasking/service.ts#PLAN_TARGET_TASK_SPEC` | 追加规格 | 首次决策与重放提供不同的包来源 |
| U | `src/capabilities/tasking/decide.ts#derivePlanReview` | 过目条件 | user 需要确认时间，controller 拒绝多余确认 |
| Q | `src/governance/demand/task-package-projection-store.ts#TaskPackageProjectionStore.materialize` | 【视图】任务包 | 按规划事实物化任务包文件 |
| L | `src/governance/controller/demand-controller-route.ts#readDemandControllerRoute` | 路线读取 | 复用审计得到的包和评审快照 |
| F | `src/governance/demand/demand-planning-facts.ts#readDemandPlanningFacts` | 规划事实 | 读取原包及补充包的验收全集 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0502-01` | A → B | 导入值 | 入口把规划规格交给共享的追加工厂。值　`PLAN_TARGET_TASK_SPEC` | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，经规划调用核对首次、重放、错误锚点和自动指派 |
| `E-0502-02` | B → U | 导入值与类型 | 实现任务与测试任务都从这里取规则，各自核对不同的字段。值　`deriveAnchorReferenceBlockers`、`deriveContractReplacementStepBlockers`、`deriveDependencyBlockers`、`deriveEscalationPlanningBlockers`、`deriveImplementationBaselines`、`deriveImplementationPlanningBlockers`、`deriveImplementationWindow`、`deriveLineageBlockers`、`deriveLineageExpectation`、`derivePlanReview`、`deriveSectionAnchorBlockers`、`deriveTestContractCoverageBlockers`、`deriveTestPlanningBlockers`、`deriveTestStepReferenceBlockers`、`deriveTopologyBlockers`。类型　`SupplementCriteria` | `tests/capabilities/tasking/decide.test.ts#derivePlanReview`，对照缺失和多余确认 |
| `E-0502-03` | B → Q | 导入值与类型 | 投影存储在提交和重放两个回调中共用，返回值包含文件位置与摘要。值　`TaskPackageProjectionStore`。类型　`TaskPackageProjectionMaterializationReceipt` | 间接覆盖：`tests/capabilities/tasking/service.test.ts#TaskPackageProjectionStore`，读回已规划包核对其指派与内容 |
| `E-0502-04` | L → F | 导入值与类型 | 控制路线取规划事实，并使用规划次序排列目标。值　`plannedTargetOrder`、`readDemandPlanningFacts`。类型　`DemandPlanningFacts` | `tests/governance/controller/demand-controller-route-dependency-order.test.ts#readDemandControllerRoute`，对照两个和三个目标的先后次序及依赖接受前后 |

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`
- `src/contracts/schemas/governance/tasking/task-package.schema.json`
- `src/contracts/schemas/governance/demand/target-task-planned-event-data-v1.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [两种任务包怎样准入](./runtime-call-flow.md)
