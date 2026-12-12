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
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json", "src/contracts/schemas/governance/tasking/task-package.schema.json", "src/contracts/schemas/governance/demand/target-task-planned-event-data-v1.schema.json"]
testPaths: ["tests/capabilities/tasking/decide.test.ts", "tests/capabilities/tasking/service.test.ts", "tests/governance/controller/demand-controller-route-dependency-order.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:265786ce614f0fd3fc3136471d7fc2eb802576c154be57d2ed759ced93389574"
---

# 任务规划与路线读取的依赖

任务切片使用纯决策及投影存储，治理层路线另读规划事实。

```mermaid
flowchart TB
  accTitle: 任务规划与路线读取的依赖
  accDescr: 任务切片使用纯决策及投影存储，治理层路线另读规划事实。
  subgraph G0["共享源码"]
    A["[源码] A 规划入口 · tool.ts"]
    B["[源码] B 追加规格 · service.ts"]
    U["[源码] U 过目条件 · decide.ts"]
    Q["[源码] Q [视图]任务包 · task-package-projection-store.ts"]
    L["[源码] L 路线读取 · demand-controller-route.ts"]
    F["[源码] F 规划事实 · demand-planning-facts.ts"]
  end
  A -->|"E-0502-01 导入"| B
  B -->|"E-0502-02 导入"| U
  B -->|"E-0502-03 导入"| Q
  L -->|"E-0502-04 导入"| F
```

### 本图术语说明

箭头只表示直接模块引用，含类型。节点编号区分同名文件。按本题折叠未展开的公共模块与生成文件，[完整 TS 邻接表](../../plans/review-2026-12-12-1.4.12/import-graph.json)保留其余内部边。测试列说明所用行为入口，导入本身由 SWC 解析。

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
| `E-0502-01` | A → B | 导入 | 直接引用 `PLAN_TARGET_TASK_SPEC` | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，经规划调用核对首次、重放、错误锚点和自动指派 |
| `E-0502-02` | B → U | 导入 | 直接引用 `deriveAnchorReferenceBlockers, deriveContractReplacementStepBlockers, deriveDependencyBlockers, deriveEscalationPlanningBlockers, deriveImplementationBaselines, deriveImplementationPlanningBlockers, deriveImplementationWindow, deriveLineageBlockers, deriveLineageExpectation, derivePlanReview, deriveSectionAnchorBlockers, deriveTestContractCoverageBlockers, deriveTestPlanningBlockers, deriveTestStepReferenceBlockers, deriveTopologyBlockers, type SupplementCriteria` | `tests/capabilities/tasking/decide.test.ts#derivePlanReview`，对照缺失和多余确认 |
| `E-0502-03` | B → Q | 导入 | 直接引用 `type TaskPackageProjectionMaterializationReceipt, TaskPackageProjectionStore` | 间接覆盖：`tests/capabilities/tasking/service.test.ts#TaskPackageProjectionStore`，读回已规划包核对其指派与内容 |
| `E-0502-04` | L → F | 导入 | 直接引用 `type DemandPlanningFacts, plannedTargetOrder, readDemandPlanningFacts` | `tests/governance/controller/demand-controller-route-dependency-order.test.ts#readDemandControllerRoute`，对照两个和三个目标的先后次序及依赖接受前后 |

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`
- `src/contracts/schemas/governance/tasking/task-package.schema.json`
- `src/contracts/schemas/governance/demand/target-task-planned-event-data-v1.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [两种任务包怎样准入](./runtime-call-flow.md)
