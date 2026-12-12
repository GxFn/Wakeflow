---
diagramId: "ts-08-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["reader", "maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/delivery/service.ts", "src/capabilities/result-review/decide.ts", "src/contracts/vocabulary/test-step-vocabulary.ts", "src/governance/demand/demand-test-step-views.ts", "src/governance/result/test-step-view.ts", "src/governance/result/test-target-result.ts", "src/governance/testing/test-execution-attempt.ts"]
schemaPaths: ["src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json", "src/contracts/schemas/governance/tasking/task-package.schema.json", "src/contracts/schemas/governance/testing/test-execution-attempt.schema.json"]
testPaths: ["tests/capabilities/result-review/service-test-review.test.ts", "tests/capabilities/result-review/test-review-rerun-scope.test.ts", "tests/capabilities/result-review/test-step-states-retest.test.ts", "tests/governance/demand/demand-test-step-views.test.ts", "tests/governance/result/test-step-view.test.ts"]
refreshTriggers: ["src/contracts/vocabulary/test-step-vocabulary.ts"]
sourceFingerprint: "sha256:9af160aeb11f55b58bc80286d338926a6c020fb49c059451c15238bc22fecce3"
---

# 这次测试到底要跑哪几步

测试合同描述所有要验证的步骤。**工作集**是这一次尝试要执行和报告的那部分。投递提示、报告导入和评审展示必须对这份范围有相同理解。

假设一份允许重跑的合同有两步。第一步已经有效通过，第二步因偶发问题失败。若评审允许重跑、还剩次数且没有连续同一步偶发失败，本次只需要重跑第二步。最后作判断时，控制窗口仍然读两步的证据。

| 谁在问 | 用到的事实 | 读者看到什么 |
| --- | --- | --- |
| 负责发送的控制窗口 | 本次尝试、上轮决定和可沿用的通过 | 提示说明只跑哪些步骤。整份合同时不再列子集 |
| 导入结果的工具 | 工作集与报告中实际列出的步骤 | 声称 completed 时必须覆盖工作集。更正还要覆盖被替换报告的步骤 |
| 独立评审者 | 合同全集、最新报告和能沿用的来源 | 每一步分别为有效通过、失败或未决，最后再汇总 |

## 范围如何传给三个读者

第一次尝试和评审要求的重跑走两条路径。两者都会交给相同的范围计算函数。

```mermaid
flowchart TB
  accTitle: 一次尝试怎样确定工作集
  accDescr: 首次尝试与重跑分别提供范围来源。投递、导入、评审使用同一计算规则。
  subgraph WG1["① 选择尝试"]
  T["本次测试尝试"]
  I["初次尝试"]
  R["按决定重跑"]
  end
  subgraph WG2["② 计算范围"]
  W["本次工作集"]
  end
  subgraph WG3["③ 读取同一范围"]
  P["投递提示"]
  A["报告导入"]
  D["评审展示"]
  end
  T -->|"E-0801-01 首次"| I
  T -->|"E-0801-02 重跑"| R
  I -->|"E-0801-06 排除可沿用项"| W
  R -->|"E-0801-07 取决定范围"| W
  W -->|"E-0801-03 限定步骤"| P
  W -->|"E-0801-04 核对覆盖"| A
  W -->|"E-0801-05 展示范围"| D
```

### 本图术语说明

箭头是输入与读者的关系。三个读者按同一规则各自计算范围。发送同一信封时换一代许可，不会增加测试尝试次数。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| T | `src/capabilities/delivery/service.ts#testAttemptFor` | 本次测试尝试 | 选择初次或重跑的尝试记录 |
| I | `src/governance/testing/test-execution-attempt.ts#createInitialTestExecutionAttempt` | 初次尝试 | 初次尝试没有重跑决定指定的子集 |
| R | `src/governance/testing/test-execution-attempt.ts#createRerunTestExecutionAttempt` | 按决定重跑 | 保留来源决定与范围 |
| W | `src/governance/result/test-step-view.ts#testAttemptWorkSet` | 本次工作集 | 决定给定范围优先，否则排除跨代沿用的步骤 |
| P | `src/capabilities/delivery/service.ts#testContractSection` | 投递提示 | 提示告诉执行者要跑哪些步骤 |
| A | `src/governance/result/test-target-result.ts#assertReportMatchesContract` | 报告导入 | 要求完成报告覆盖应执行的步骤 |
| D | `src/governance/demand/demand-test-step-views.ts#demandTestStepViews` | 评审展示 | 给出本次范围和全合同逐步视图 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0801-01` | T → I | 首次 | 冻结初次尝试的合同 | 间接覆盖：`tests/capabilities/result-review/test-step-states-retest.test.ts#attemptRound`，经复测测试核对新一代的执行范围 |
| `E-0801-02` | T → R | 重跑 | 重跑授权来自上轮结果和决定 | 间接覆盖：`tests/capabilities/result-review/service-test-review.test.ts#testDecision`，从偶发失败进入补跑 |
| `E-0801-06` | I → W | 排除可沿用项 | prepareSources将初次尝试和可沿用来源交给提示计算 | 间接覆盖：`tests/governance/demand/demand-test-step-views.test.ts#testAttemptWorkSet`，核对基线变化后的全量工作集 |
| `E-0801-07` | R → W | 取决定范围 | 使用rerunSource.stepIds | `tests/governance/result/test-step-view.test.ts#testAttemptWorkSet`，验证点名范围优先 |
| `E-0801-03` | W → P | 限定步骤 | 提示的runOnlyStepIds取该函数返回值 | 间接覆盖：`tests/capabilities/result-review/test-step-states-retest.test.ts#attemptRound`，投递的提示只要求执行缺失的一步 |
| `E-0801-04` | W → A | 核对覆盖 | 完成报告要覆盖本次工作集 | 间接覆盖：`tests/capabilities/result-review/test-step-states-retest.test.ts#attemptRound`，复测基线变更后检查漏报 |
| `E-0801-05` | W → D | 展示范围 | 整份合同时范围用null表达 | `tests/governance/demand/demand-test-step-views.test.ts#demandTestStepViews`，比较跨代来源与当前工作集 |

## 合同定位

- `src/contracts/schemas/governance/testing/test-execution-attempt.schema.json`
- `src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json`
- `src/contracts/schemas/governance/tasking/task-package.schema.json`

## 什么时候不能沿用

修复产品改变了实现基线，先前的通过不会替新产品作证。如果只替换了合同的一步，还要逐项比较验收引用、步骤文字、环境与设置策略。原报告已被取代的部分不能作为有效来源。

[逐步判断和缺陷分流](step-working-set.md) · [重跑与接受的条件](runtime-call-flow.md) · [从双产品实验看两步独立验证](../10-end-to-end-business-flow/README.md)

[图谱目录](../README.md) · [工作集的三个读者](./file-dependencies.md) · [测试决定如何使用全合同结论](./runtime-call-flow.md) · [有效通过、失败和未决的来源](./step-working-set.md) · [任务规划](../05-tasking-slice/README.md) · [投递与落地](../06-implementation-delivery-review/README.md) · [评审与生命周期](../07-review-rework-completion/README.md)
