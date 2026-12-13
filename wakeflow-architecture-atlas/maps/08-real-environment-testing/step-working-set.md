---
diagramId: "ts-08-step-working-set"
viewType: "authority"
truthKind: "current-code"
reviewDepth: "L1"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/result-review/service.ts", "src/capabilities/tasking/service.ts", "src/governance/demand/demand-test-step-views.ts", "src/governance/demand/model/demand-aggregate-state-lifecycle.ts", "src/governance/demand/model/demand-aggregate-state-review.ts", "src/governance/result/test-step-view.ts", "src/governance/result/test-target-result.ts"]
schemaPaths: ["src/contracts/schemas/governance/demand/decision-recorded-event-data-v1.schema.json", "src/contracts/schemas/governance/demand/product-defect-remediation-authorized-event-data-v1.schema.json", "src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json", "src/contracts/schemas/governance/review/controller-test-review-decision.schema.json", "src/contracts/schemas/governance/tasking/task-package.schema.json", "src/contracts/schemas/governance/testing/test-execution-attempt.schema.json"]
testPaths: ["tests/capabilities/result-review/service-test-contract-replacement.test.ts", "tests/capabilities/result-review/service-test-review.test.ts", "tests/capabilities/result-review/test-step-states-replacement.test.ts", "tests/capabilities/result-review/test-step-states-retest.test.ts", "tests/governance/demand/demand-test-step-views.test.ts", "tests/governance/result/test-step-view.test.ts"]
refreshTriggers: ["src/contracts/vocabulary/test-step-vocabulary.ts"]
sourceFingerprint: "sha256:6cfcc9ccdccb67fb97ea274991623c48ed2eb2cf33e1e4db3e9b64073751a013"
---

# 有效通过、失败和未决的来源

当前范围内的记录优先。重跑点名却漏报时为未决，更早的通过不能填补这一项。

```mermaid
flowchart TB
  accTitle: 有效通过、失败和未决的来源
  accDescr: 当前范围内的记录优先。
    V["评审输入"]
    D["全部步骤"]
    L["谱系来源"]
    S["逐步结论"]
  V -->|"E-0804-01 读取"| D
  D -->|"E-0804-02 追溯"| L
  D -->|"E-0804-03 合成"| S
```

### 本图术语说明

同目标最近一份失败会截断更早的通过。谱系中还需同一验收条目和逐字相同的 given、when、then。沿用来源保留原报告的观察与证据。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| V | `src/capabilities/result-review/service.ts#testUnitView` | 评审输入 | 组合历史、步骤与完成观察 |
| D | `src/governance/demand/demand-test-step-views.ts#demandTestStepViews` | 全部步骤 | 从仍有效的历史计算状态和尝试范围 |
| L | `src/governance/demand/demand-test-step-views.ts#lineageCarriedSources` | 谱系来源 | 沿复测关系找前代最近有效结果 |
| S | `src/governance/result/test-step-view.ts#deriveStepViews` | 逐步结论 | 当前报告、同目标历史与沿用来源合成视图 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0804-01` | V → D | 读取 | 评审以审计历史和本次报告取得全部步骤 | `tests/governance/demand/demand-test-step-views.test.ts#demandTestStepViews`，核实跨代沿用及中间基线变更 |
| `E-0804-02` | D → L | 追溯 | 剔除被取代的结果，比较实现基线、环境记录与成员引用以及 setupPolicy | `tests/governance/demand/demand-test-step-views.test.ts#demandTestStepViews`，核实跨代沿用及中间基线变更 |
| `E-0804-03` | D → S | 合成 | 未被点名且没有本轮记录时先查同目标最近一次有记录的尝试，再查谱系 | `tests/governance/result/test-step-view.test.ts#deriveStepViews`，比较最近失败、当前记录与更早通过 |

当前 verdict 为 pass，或 verdict 为空而 baseline 有值，均属有效通过。有记录而未通过属失败，两者都为空属未决。若只改一步措辞，则该步不能沿用。实现基线、环境或设置策略变化阻断整段沿用。

## 一步没写，能否用上次的通过

| 本次情况 | 如何取证 |
| --- | --- |
| 本轮有记录且步骤在范围内 | 用本次记录。即便原来可以沿用，重新执行观察到的失败也会覆盖旧通过 |
| 重跑决定明确点名，本轮却没有记录 | 保留未决。不能拿同一目标更早的通过来填空 |
| 本轮没有点名重跑这一步 | 倒序找同目标最近一份记了它的报告。最近一次没通过就停止，更早的通过和前代来源都不会再生效 |
| 同目标没有任何一次记录过它 | 才看能否沿用前代通过。被更正取代的报告不参与查找 |

**跨代比较分两层。** `src/governance/demand/demand-test-step-views.ts#linkUnchanged` 比较按目标标识排序的实现基线、环境记录摘要与成员路径、设置策略。整组相符之后，`src/governance/result/test-step-view.ts#unchangedStepIn` 以需求记录摘要和条目标识找到相应步骤，再逐字比较 `given`、`when`、`then`。只比较步骤号会把不同需求包中的同名条目混在一起。

**允许报告与必须报告也有区别。** 首次尝试可以主动重测原来能沿用的步骤。重跑只能报告决定范围内的步骤。`completed` 必须覆盖工作集。更正报告还必须重新列出原报告列过的所有步骤，即使某一步原本可以沿用。见 `src/governance/result/test-target-result.ts#assertReportMatchesContract` 与 `tests/capabilities/result-review/test-step-states-replacement.test.ts#supersedeAndInspect` 的更正漏项断言。

## 缺陷升级怎样生成后继复测

产品缺陷与合同错误分别以修复授权和用户决定收尾。

```mermaid
flowchart TB
  accTitle: 缺陷升级怎样生成后继复测
  accDescr: 产品缺陷与合同错误分别以修复授权和用户决定收尾。
    TA["测试评审"]
    TB["产品修复"]
    TC["合同缺陷"]
    TD["替换合同"]
    TE["保留合同"]
    TF["后继复测"]
  TA -->|"E-0851-01 产品缺陷"| TB
  TA -->|"E-0851-02 合同错误"| TC
  TC -->|"E-0851-03 决定替换"| TD
  TC -->|"E-0851-04 决定保留"| TE
  TD -->|"E-0851-05 规划"| TF
  TB -->|"E-0851-06 修复后规划"| TF
```

### 本图术语说明

普通 needs-decision 升级即使答复文本恰与替换选项相同，也不授予替换许可。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| TA | `src/governance/demand/model/demand-aggregate-state-review.ts#decideTargetResultReviewInDemandAggregateState` | 测试评审 | 以当前目标结果与尝试进行决定 |
| TB | `src/governance/demand/model/demand-aggregate-state-review.ts#authorizeProductDefectRemediationInDemandAggregateState` | 产品修复 | 授权涉及缺陷步骤的实现目标返工 |
| TC | `src/governance/demand/model/demand-aggregate-state-review.ts#decideTargetResultReviewInDemandAggregateState` | 合同缺陷 | test-harness-defect 等待用户选择 |
| TD | `src/governance/demand/model/demand-aggregate-state-lifecycle.ts#recordDecisionInDemandAggregateState` | 替换合同 | test-contract-replaced 并建立待复测依据 |
| TE | `src/governance/demand/model/demand-aggregate-state-lifecycle.ts#recordDecisionInDemandAggregateState` | 保留合同 | 消除等待，恢复对原结果的评审 |
| TF | `src/capabilities/tasking/service.ts#buildTestPackage` | 后继复测 | 校验谱系和冻结合同 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0851-01` | TA → TB | 产品缺陷 | 只授权缺陷涉及的实现步骤，目标进入修复返工 | 间接覆盖：`tests/capabilities/result-review/service-test-review.test.ts#testDecision`，验证产品缺陷升级同批给出修复授权 |
| `E-0851-02` | TA → TC | 合同错误 | 记录升级并展示两个选项 | 间接覆盖：`tests/capabilities/result-review/service-test-contract-replacement.test.ts#TEST_REVIEW_DECISION_TOOL`，验证两个固定选项与照旧后的尝试上限 |
| `E-0851-03` | TC → TD | 决定替换 | replace-test-contract 结束旧代并授权替换 | 间接覆盖：`tests/capabilities/result-review/service-test-contract-replacement.test.ts#TEST_REVIEW_DECISION_TOOL`，验证两个固定选项与照旧后的尝试上限 |
| `E-0851-04` | TC → TE | 决定保留 | keep-test-contract 结束等待，尝试上限仍生效 | 间接覆盖：`tests/capabilities/result-review/service-test-contract-replacement.test.ts#TEST_REVIEW_DECISION_TOOL`，验证两个固定选项与照旧后的尝试上限 |
| `E-0851-05` | TD → TF | 规划 | 只有点名的步骤可以改，其余逐字比对 | 间接覆盖：`tests/capabilities/result-review/service-test-contract-replacement.test.ts#planFixtureTestTask`，对照未点名步骤逐字保持及下一代接受 |
| `E-0851-06` | TB → TF | 修复后规划 | 以新的实现基线复测，不能沿用原产品的通过 | 间接覆盖：`tests/capabilities/result-review/test-step-states-retest.test.ts#planFixtureTestTask`，在修复并重验实现之后再规划复测 |

## 合同定位

- `src/contracts/schemas/governance/demand/decision-recorded-event-data-v1.schema.json`
- `src/contracts/schemas/governance/demand/product-defect-remediation-authorized-event-data-v1.schema.json`
- `src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json`
- `src/contracts/schemas/governance/review/controller-test-review-decision.schema.json`
- `src/contracts/schemas/governance/tasking/task-package.schema.json`
- `src/contracts/schemas/governance/testing/test-execution-attempt.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [工作集的三个读者](./file-dependencies.md) · [测试决定如何使用全合同结论](./runtime-call-flow.md)
