---
diagramId: "ts-08-runtime-call-flow"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["assets/agent-text/skills/wakeflow-test/SKILL.md", "src/application/observation/window-judgment.ts", "src/capabilities/result-review/decide.ts", "src/capabilities/result-review/service.ts", "src/governance/result/test-step-view.ts", "src/governance/result/test-target-result-report.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-test-review-decision-request.schema.json", "src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json", "src/contracts/schemas/governance/review/controller-test-review-decision.schema.json", "src/contracts/schemas/governance/testing/test-execution-attempt.schema.json"]
testPaths: ["tests/capabilities/result-review/completion-redo.test.ts", "tests/capabilities/result-review/decide.test.ts", "tests/capabilities/result-review/test-review-rerun-scope.test.ts", "tests/capabilities/result-review/test-step-states-stop.test.ts", "tests/governance/result/test-step-view.test.ts", "tests/governance/result/test-target-result-report.test.ts"]
refreshTriggers: ["src/contracts/vocabulary/test-step-vocabulary.ts"]
sourceFingerprint: "sha256:09032e8eaecc4194b929874b24c36ee2f86b3699eccd616c87c0163b853590e2"
---

# 测试决定如何使用全合同结论

本轮只要求复测第二步，报告说第二步通过了。控制窗口仍需回答两个问题。第一步是否还有有效的通过依据？出具这份报告的工作是否已结束？前者决定合同整体结论，后者决定能否记录接受。

```mermaid
flowchart TB
  accTitle: 测试决定如何使用全合同结论
  accDescr: 接受要求逐步并集通过、没有未决项且完成观察已确认。
    B["决定分流"]
    U["汇总结论"]
    C["重跑准入"]
    F["重跑范围"]
  B -->|"E-0803-01 接受检查"| U
  B -->|"E-0803-02 请求再跑"| C
  C -->|"E-0803-03 算范围"| F
```

### 本图术语说明

harness-defect、flaky、missing-evidence 允许进入重跑检查。连续同一步 flaky 被挡，environment 须先恢复。产品缺陷走受影响实现目标的修复授权。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| B | `src/capabilities/result-review/decide.ts#testDecisionRouteBlockers` | 决定分流 | 区分接受、重跑、受阻和升级 |
| U | `src/governance/result/test-step-view.ts#deriveUnionVerdict` | 汇总结论 | 在合同全集上按结论优先级判定 |
| C | `src/capabilities/result-review/decide.ts#rerunBlockers` | 重跑准入 | 核对次数、分类、范围及判断 |
| F | `src/capabilities/result-review/decide.ts#rerunWork` | 重跑范围 | 失败与未决，或上一轮的工作集 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0803-01` | B → U | 接受检查 | 优先返回 fail，再看 blocked。还有未通过且无基线的步骤时为 cannot-conclude，否则为 pass | `tests/governance/result/test-step-view.test.ts#deriveUnionVerdict`，分别构造全通过、缺项、失败和阻塞，比较整体结论 |
| `E-0803-02` | B → C | 请求再跑 | request-another-attempt 检查上限及失败分类 | 间接覆盖：`tests/capabilities/result-review/completion-redo.test.ts#decideTest`，通过重做决定比较静默、完成缺席与次数用尽 |
| `E-0803-03` | C → F | 算范围 | 通常精确覆盖失败与未决，多选报 step-scope，漏选报 step-uncovered | 间接覆盖：`tests/capabilities/result-review/test-review-rerun-scope.test.ts#attemptRound`，经重跑决定核对遗漏步骤及已无待跑步骤 |

## 通过了为什么还会再做一次

下面取自 `tests/capabilities/result-review/completion-redo.test.ts#decideTest`。第 2 次尝试只跑第二步。报告时间为 14:01，第二步通过，第一步已有有效基线。假定之后没有其他活动，且仍有尝试次数。

| 观察点 | 完成状态 | 可进入的分支 |
| --- | --- | --- |
| 14:05，仍未收到结束记录 | `pending` | 该用例只列出升级。接受与重做均因缺少完成证据被拒 |
| 14:11，静默刚满十分钟 | 仍为 `pending` | 可请求再做一次或升级。重做范围仍只有第二步 |
| 随后换绑，确认原会话被替换 | `session-replaced` | 不再要求等满静默期。不能直接接受，仍须用新的尝试留下完成记录 |
| 新一次报告通过并有合格结束记录 | `confirmed` | 在其他条件满足时可接受，没有待重跑项 |

`src/capabilities/result-review/decide.ts#deriveCompletionQuiet` 从报告时刻和随后读到的最后一条会话记录中取较晚者。达到十分钟即满足静默条件。多一条活动记录会推后起点，见 `tests/capabilities/result-review/decide.test.ts#deriveCompletionQuiet`。与[投递的静默判断](../06-implementation-delivery-review/runtime-call-flow.md#三个时间字段各管一件事)相比，起点和等号都不同。

## 重跑请求必须给出什么

- **范围。** 正常重跑精确覆盖未通过的记录与无依据的漏报项。如果全部有效通过而完成未确认，才改取上一次工作集。点名了范围外的步骤报 `step-scope`，漏掉应跑项报 `step-uncovered`。请求合同对重跑要求提供 `stepIds`。
- **次数与原因。** 已用次数达到合同上限即拒绝。同一步在紧邻的前一次尝试和本次都标为 `flaky` 时不能继续按偶发失败重跑。环境问题要先进入可恢复的评审状态。
- **判断材料。** 评估结论为无法确定或证据不足，独立检查里至少一项失败或未决，阻塞原因列表为空。选择界面给出重跑选项时，尚未收到这些实际材料。见 `src/capabilities/result-review/decide.ts#rerunJudgmentBlockers`。

`tests/capabilities/result-review/test-step-states-stop.test.ts#stoppedRun` 构造连续受阻且后续步骤没有开始的报告，恢复后的范围也须包含未开始项。

## 合同定位

- `src/contracts/schemas/governance/review/controller-test-review-decision.schema.json`
- `src/contracts/schemas/governance/testing/test-execution-attempt.schema.json`

## 停止执行与准入报告

Test 技能的 Stop conditions 要求连续两步因相同分类和同一障碍未通过时停止，产品缺陷不计入。通过或原因变化会重新计数，停止后仍要交代工作集中的每一步。这个判断由执行者根据现场事实作出。

记录合同另由 `src/governance/result/test-target-result-report.ts#createTestTargetResultReport` 处理。它从逐步记录派生整体判定，拒绝重复步骤和悬空证据。blocked 可以是部分结果，completed 还需覆盖工作集。见 `tests/governance/result/test-target-result-report.test.ts#createTestTargetResultReport`。

[图谱目录](../README.md) · [本专题](./README.md) · [工作集的三个读者](./file-dependencies.md)
