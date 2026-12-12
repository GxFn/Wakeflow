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
schemaPaths: ["src/contracts/schemas/governance/testing/test-execution-attempt.schema.json", "src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json", "src/contracts/schemas/governance/tasking/task-package.schema.json"]
testPaths: ["tests/capabilities/result-review/test-review-rerun-scope.test.ts", "tests/capabilities/result-review/test-step-states-retest.test.ts", "tests/governance/demand/demand-test-step-views.test.ts"]
refreshTriggers: ["src/contracts/vocabulary/test-step-vocabulary.ts"]
sourceFingerprint: "sha256:1332a4fc7a7f23d61f8431ffddfc4889120a9c6ba824696083bd9203c566a7dd"
---

# 工作集的三个读者

投递、结果合同与审计历史共同引用逐步视图模块。

```mermaid
flowchart TB
  accTitle: 工作集的三个读者
  accDescr: 投递、结果合同与审计历史共同引用逐步视图模块。
  subgraph G0["共享源码"]
    P["[源码] P 提示范围 · service.ts"]
    A["[源码] A 导入覆盖 · test-target-result.ts"]
    D["[源码] D 全部步骤 · demand-test-step-views.ts"]
    W["[源码] W 工作集 · test-step-view.ts"]
    V["[源码] V 评审输入 · service.ts"]
  end
  P -->|"E-0802-01 导入"| W
  A -->|"E-0802-02 导入"| W
  D -->|"E-0802-03 导入"| W
  V -->|"E-0802-04 导入"| D
```

### 本图术语说明

箭头只表示直接模块引用，含类型。节点编号区分同名文件。按本题折叠未展开的公共模块与生成文件，[完整 TS 邻接表](../../plans/review-2026-12-12-1.4.12/import-graph.json)保留其余内部边。测试列说明所用行为入口，导入本身由 SWC 解析。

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
| `E-0802-01` | P → W | 导入 | 直接引用 `testAttemptWorkSet` | 间接覆盖：`tests/capabilities/result-review/test-step-states-retest.test.ts#attemptRound`，经复测导入检查基线变化后漏报与补跑 |
| `E-0802-02` | A → W | 导入 | 直接引用 `testAttemptWorkSet` | 间接覆盖：`tests/capabilities/result-review/test-step-states-retest.test.ts#attemptRound`，经复测导入检查基线变化后漏报与补跑 |
| `E-0802-03` | D → W | 导入 | 直接引用 `deriveStepViews, type PriorTestResultView, type StepBaselineView, type StepView, testAttemptWorkSet, unchangedStepIn` | `tests/governance/demand/demand-test-step-views.test.ts#demandTestStepViews`，核实跨代沿用及中间基线变更 |
| `E-0802-04` | V → D | 导入 | 直接引用 `demandTestCarriedSources, demandTestStepViews` | 间接覆盖：`tests/capabilities/result-review/test-review-rerun-scope.test.ts#attemptRound`，经重跑决定核对遗漏步骤及已无待跑步骤 |

## 合同定位

- `src/contracts/schemas/governance/testing/test-execution-attempt.schema.json`
- `src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json`
- `src/contracts/schemas/governance/tasking/task-package.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [测试决定如何使用全合同结论](./runtime-call-flow.md)
