---
diagramId: "ts-08-file-dependencies"
viewType: "file-dependency"
truthKind: "current-code"
reviewDepth: "L3"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/delivery/service.ts", "src/capabilities/result-review/service.ts", "src/governance/demand/demand-test-step-views.ts", "src/governance/result/test-step-view.ts", "src/governance/result/test-target-result.ts"]
schemaPaths: ["src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json", "src/contracts/schemas/governance/tasking/task-package.schema.json", "src/contracts/schemas/governance/testing/test-execution-attempt.schema.json"]
testPaths: ["tests/capabilities/result-review/test-review-rerun-scope.test.ts", "tests/capabilities/result-review/test-step-states-retest.test.ts", "tests/governance/demand/demand-test-step-views.test.ts"]
refreshTriggers: ["src/contracts/vocabulary/test-step-vocabulary.ts"]
sourceFingerprint: "sha256:1332a4fc7a7f23d61f8431ffddfc4889120a9c6ba824696083bd9203c566a7dd"
---

# 工作集的三个读者

投递要写清本轮做什么，导入要检查报告是否完整，评审要解释哪一步可以沿用。三个读者如何得出一致的范围？投递服务和测试结果模块直接导入 `testAttemptWorkSet`，评审服务经 `demand-test-step-views.ts` 使用同一规则。

```mermaid
flowchart TB
  accTitle: 工作集的三个读者
  accDescr: 投递和结果合同直接依赖工作集函数，评审服务经逐步视图间接使用它。
  subgraph ROOTS["投递与评审"]
    P["[源码] P 提示范围 · service.ts"]
    V["[源码] V 评审输入 · service.ts"]
  end
  subgraph DOMAIN["结果与尝试"]
    A["[源码] A 导入覆盖 · test-target-result.ts"]
    D["[源码] D 全部步骤 · demand-test-step-views.ts"]
  end
  subgraph SHARED["步骤规则"]
    W["[源码] W 工作集 · test-step-view.ts"]
  end
  P -->|"E-0802-01 导入值"| W
  A -->|"E-0802-02 导入值"| W
  D -->|"E-0802-03 导入值与类型"| W
  V -->|"E-0802-04 导入值"| D
```

### 本图术语说明

投递和结果合同直接依赖工作集函数，评审服务经逐步视图间接使用它。`demand-test-step-views.ts` 还负责从有效历史中找出跨代沿用的依据。

图中只保留这条路径涉及的直接引用。图上的**值**包括函数、类和常量，**类型**只参与编译检查。文件箭头不表示调用次序。表中列出导入成员，测试列标明相邻行为的断言。 [完整静态引用](../../plans/review-2026-12-12-1.4.12/import-graph.json)

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| P | `src/capabilities/delivery/service.ts#testContractSection` | 提示范围 | 将工作集写入测试提示 |
| A | `src/governance/result/test-target-result.ts#assertReportMatchesContract` | 导入覆盖 | 检查合同、步骤、工作集及被取代报告 |
| D | `src/governance/demand/demand-test-step-views.ts#demandTestStepViews` | 全部步骤 | 从仍有效的历史计算状态和尝试范围 |
| W | `src/governance/result/test-step-view.ts#testAttemptWorkSet` | 工作集 | 决定范围优先，否则取未沿用的条目 |
| V | `src/capabilities/result-review/service.ts#testUnitView` | 评审输入 | 组合历史、步骤与完成观察 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0802-01` | P → W | 导入值 | 提示中是否限制只跑指定步骤由工作集决定。值　`testAttemptWorkSet` | 间接覆盖：`tests/capabilities/result-review/test-step-states-retest.test.ts#attemptRound`，经复测导入检查基线变化后漏报与补跑 |
| `E-0802-02` | A → W | 导入值 | 报告声明 completed 时以工作集核对缺项。值　`testAttemptWorkSet` | 间接覆盖：`tests/capabilities/result-review/test-step-states-retest.test.ts#attemptRound`，经复测导入检查基线变化后漏报与补跑 |
| `E-0802-03` | D → W | 导入值与类型 | 历史视图还负责比较前代步骤以及生成合同全集的逐步结论。值　`deriveStepViews`、`testAttemptWorkSet`、`unchangedStepIn`。类型　`PriorTestResultView`、`StepBaselineView`、`StepView` | `tests/governance/demand/demand-test-step-views.test.ts#demandTestStepViews`，核实跨代沿用及中间基线变更 |
| `E-0802-04` | V → D | 导入值 | 评审服务通过历史视图取工作集和沿用来源，供导入与评审分别使用。值　`demandTestCarriedSources`、`demandTestStepViews` | 间接覆盖：`tests/capabilities/result-review/test-review-rerun-scope.test.ts#attemptRound`，经重跑决定核对遗漏步骤及已无待跑步骤 |

## 合同定位

- `src/contracts/schemas/governance/testing/test-execution-attempt.schema.json`
- `src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json`
- `src/contracts/schemas/governance/tasking/task-package.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [测试决定如何使用全合同结论](./runtime-call-flow.md)
