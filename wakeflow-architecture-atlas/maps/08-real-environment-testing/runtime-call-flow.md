---
diagramId: "ts-08-runtime-call-flow"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-13"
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

**步骤通过、会话结束、控制窗口接受是三件事。** 下表前四项沿用 `tests/capabilities/result-review/completion-redo.test.ts#decideTest` 的同一组记录，第五项单独比较次数耗尽的用例。时间均为测试时钟。

| 对照情境 | 已知事实 | 可以确定什么 | 继续查证 |
| --- | --- | --- | --- |
| 14:05，仍在等 | 第 2 次只跑第二步，14:01 报告通过。第一步已有有效基线。没有后续活动或结束记录。 | **还不能接受，也不能重做。** 步骤都有效通过，完成状态是 `pending`，静默只有四分钟。此时可选决定只有升级。 | [仍需等待](runtime-call-flow.md#E-REDO-02) |
| 14:11，刚满十分钟 | 同一份报告，仍无新活动，尝试次数有余。 | **可以申请再做一次或升级。** 完成仍是 `pending`，重做范围取上一次工作集，只有第二步。静默本身不产生结束记录。 | [静默已满](runtime-call-flow.md#E-REDO-03) · [确定工作集](runtime-call-flow.md#E-REDO-06) |
| 14:20，确认换绑 | 原会话没有留下合格结束记录，新会话也不在接替链上。步骤都已有效通过。 | **可以申请重做，无需再等。** `session-replaced` 仍会挡住接受。范围还是第二步，多选第一步会被拒。 | [确认替换](runtime-call-flow.md#E-REDO-04) · [换绑取证](../07-review-rework-completion/callback-trust-and-review.md#E-0754-06) |
| 第 3 次有结束记录 | 第二步再次通过，15:01 报告，15:02 留下合格结束记录，第一步仍可沿用。 | **此时才允许接受。** 全合同通过，完成为 `confirmed`。测试随后提交接受决定，目标进入 `test-accepted`。 | [完成已确认](runtime-call-flow.md#E-REDO-01) · [测试决定](../10-end-to-end-business-flow/README.md#E-TEST-04) |
| 次数已用尽 | 另一份合同在第 1 次尝试后已无剩余次数。步骤都通过，但完成状态是 `session-replaced`。 | **只能升级。** 即使工作集明确，重做也被 `attempt-capacity` 拦住。 | [次数用尽](runtime-call-flow.md#E-REDO-05) |

**怎么从断言确认这一点？** `tests/capabilities/result-review/completion-redo.test.ts#inspectFixtureReview` 第 112–136 行先后核对两次 `allowedDecisions`。两次状态都是 `pending`，只有后一次包含重做。第 203–212 行又分别核对允许接受和决定提交后的目标阶段。

`src/capabilities/result-review/decide.ts#deriveCompletionQuiet` 从报告时刻和随后读到的最后一条会话记录中取较晚者。达到十分钟即满足静默条件。多一条活动记录会推后起点，见 `tests/capabilities/result-review/decide.test.ts#deriveCompletionQuiet`。与[投递的静默判断](../06-implementation-delivery-review/runtime-call-flow.md#三个时间字段各管一件事)相比，起点和等号都不同。

## 全部步骤有效通过后，还能选哪些决定

图中只比较控制窗口检查评审单元时看到的选项。若仍有失败或未决步骤，走[常规重跑范围](runtime-call-flow.md#E-0803-03)，不会进入下图的特殊情形。

```mermaid
flowchart TB
  accTitle: 全部步骤通过后，完成记录与剩余次数如何影响选项
  accDescr: 有结束记录可以接受。没有结束记录时，等待未满只能升级，静默已满或确认换绑后再看剩余次数，有余量才能重做上次工作集。
  DONE["全通过，核对完成证据"]
  YES["可以接受"]
  WAIT["暂不能重做"]
  CHECK["检查剩余次数"]
  STOP["已到尝试上限"]
  RUN["可重做上次工作集"]
  DONE -->|"E-REDO-01 已确认"| YES
  DONE -->|"E-REDO-02 等待中且静默不足"| WAIT
  DONE -->|"E-REDO-03 等待中且静默已满"| CHECK
  DONE -->|"E-REDO-04 已确认会话被替换"| CHECK
  CHECK -->|"E-REDO-05 没有余量"| STOP
  CHECK -->|"E-REDO-06 还有余量"| RUN
```

### 本图术语说明

**完成证据**来自工作会话的结束记录。**静默**只影响重做的时机。**余量**取决于合同允许的最多尝试次数和已用次数。图按判定条件分组，实际代码能同时列出多条阻塞原因。各分支都保留升级选项，得到可选项之后还要提交具体决定和判断材料。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| DONE | `src/capabilities/result-review/decide.ts#deriveTestAllowedDecisions` | 全通过，核对完成证据 | 对每种决定计算当前已知的阻塞原因 |
| YES | `src/capabilities/result-review/decide.ts#testDecisionRouteBlockers` | 可以接受 | 完成已确认，全部步骤都有通过依据 |
| WAIT | `src/capabilities/result-review/decide.ts#redoWaits` | 暂不能重做 | 完成仍在等待，静默时间不足 |
| CHECK | `src/capabilities/result-review/decide.ts#rerunBlockers` | 检查剩余次数 | 同时核对完成状态与尝试次数 |
| STOP | `src/capabilities/result-review/decide.ts#rerunBlockers` | 已到尝试上限 | 本例只剩升级，等待不能增加次数 |
| RUN | `src/capabilities/result-review/decide.ts#rerunWork` | 可重做上次工作集 | 上次明确点名的步骤，未限定时取合同全部步骤 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-REDO-01` | DONE → YES | 已确认 | 完成是 confirmed，重做集合为空，控制窗口仍需自行决定是否接受 | `tests/capabilities/result-review/decide.test.ts#deriveTestAllowedDecisions` 第 1040–1045 行核对接受与升级，重做被拒 |
| `E-REDO-02` | DONE → WAIT | 等待中且静默不足 | 所有步骤都已通过，完成仍为 pending。静默不足十分钟时，接受和重做都不可选 | `tests/capabilities/result-review/decide.test.ts#deriveTestDecisionBlockers` 第 1065–1075 行核对重做被 target-completion-pending 阻塞 |
| `E-REDO-03` | DONE → CHECK | 等待中且静默已满 | 从报告与最后活动的较晚时刻起算，满十分钟即可继续核对重做条件 | `tests/capabilities/result-review/decide.test.ts#deriveCompletionQuiet` 第 1089–1099 行核对刚好达到阈值、差一毫秒和新增活动 |
| `E-REDO-04` | DONE → CHECK | 已确认会话被替换 | session-replaced 不要求再等静默，仍缺接受所需的完成记录 | `tests/capabilities/result-review/decide.test.ts#deriveTestAllowedDecisions` 第 1081–1085 行核对可重做或升级 |
| `E-REDO-05` | CHECK → STOP | 没有余量 | 已用次数大于或等于上限时，重做返回 attempt-capacity | `tests/capabilities/result-review/decide.test.ts#deriveTestDecisionBlockers` 第 1034–1039 行即使点对了步骤也只剩升级 |
| `E-REDO-06` | CHECK → RUN | 还有余量 | 没有待补步骤却缺完成证据时，重做只能使用原尝试范围 | `tests/capabilities/result-review/decide.test.ts#deriveTestDecisionBlockers` 第 1024–1035 行核对单步通过、多选和漏选 |

## 什么情况下允许搁置

在 `src/capabilities/result-review/decide.ts#testDecisionRouteBlockers` 的 `blocked` 分支，报告结论为 `blocked` 或至少一步的失败分类为 `environment`，满足任意一项即可通过这一项检查。两者都没有时返回 `blocked-basis`。即使报告写着 `completed`，其中的环境失败仍能支持搁置。

`tests/capabilities/result-review/decide.test.ts#deriveTestDecisionBlockers` 第 850–882 行对照全通过、环境失败及恢复后的重跑。恢复只放开环境分类的限制，已满的尝试次数和产品缺陷不会随之消失。

## 重跑请求必须给出什么

- **范围。** 正常重跑精确覆盖未通过的记录与无依据的漏报项。如果全部有效通过而完成未确认，才改取上一次工作集。点名了范围外的步骤报 `step-scope`，漏掉应跑项报 `step-uncovered`。请求合同对重跑要求提供 `stepIds`。
- **次数与原因。** 已用次数达到合同上限即拒绝。同一步在紧邻的前一次尝试和本次都标为 `flaky` 时不能继续按偶发失败重跑。环境问题要先进入可恢复的评审状态。
- **判断材料。** 评估结论为无法确定或证据不足，独立检查里至少一项失败或未决，阻塞原因列表为空。选择界面给出重跑选项时，尚未收到这些实际材料。见 `src/capabilities/result-review/decide.ts#rerunJudgmentBlockers`。

`tests/capabilities/result-review/test-step-states-stop.test.ts#stoppedRun` 构造连续受阻且后续步骤没有开始的报告，恢复后的范围也须包含未开始项。

## 推演 · 步骤都通过了，为什么还要重做？

比较工作会话的完成状态、静默时长与合同剩余次数。假定每个步骤都有效通过。下面列的是检查评审单元时可选的决定，控制窗口尚未提交决定。时间来自测试夹具，次数用尽一项另用上限为一次的合同。

| 路线 | 推演情境 | 已知条件 | 依次判定 | 可选决定 | 完成状态 | 静默条件 | 重做范围 | 最后确认 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| quiet | 14:11 刚满十分钟 | 第二次只跑第二步。14:01 报告通过，之前的第一步仍有效。其后没有新活动，尚有次数。 | E-REDO-03·静默已满 E-REDO-06·还有次数 | 重做或升级 | pending | 已达到 | 仅第二步 | 允许 request-another-attempt。满十分钟让重做可选，静默本身不能证明会话已经完成。 |
| early | 14:05 还在等 | 同一份报告，目前只过了四分钟，仍然没有合格的结束记录。 | E-REDO-02·静默不足 | 仅升级 | pending | 未达到 | 暂不可申请 | 所有步骤都通过了，但还没有会话结束记录。此时请求重做会得到 target-completion-pending。 |
| replaced | 确认会话被替换 | 报告之后换绑，读到 session-replaced。前一轮只有第二步在工作集里，剩余次数足够。 | E-REDO-04·替换已确认 E-REDO-06·还有次数 | 重做或升级 | session-replaced | 无需等待 | 仅第二步 | 无需等待静默。可以让当前会话重做这次尝试，不能用它的结束事件替旧报告作证。 |
| full | 尝试次数已用尽 | 另一份合同只允许一次尝试。全部通过但完成记录缺失，且工作会话已被替换。 | E-REDO-04·替换已确认 E-REDO-05·已到上限 | 仅升级 | session-replaced | 无需等待 | 次数不足 | 重做被 attempt-capacity 阻止。与静默不足同样只剩升级，等待更久不会增加次数。 |
| confirmed | 结束记录已确认 | 第三次再次跑第二步。15:01 报告，15:02 工作会话结束，第一步仍可沿用。 | E-REDO-01·完成已确认 | 接受或升级 | confirmed | 无需等待 | 无待跑项 | 此时才允许接受。示例在检查后另行提交决定，测试目标随后才进入 test-accepted。 |


## 合同定位

- `src/contracts/schemas/governance/review/controller-test-review-decision.schema.json`
- `src/contracts/schemas/governance/testing/test-execution-attempt.schema.json`

## 停止执行与准入报告

Test 技能的 Stop conditions 要求连续两步因相同分类和同一障碍未通过时停止，产品缺陷不计入。通过或原因变化会重新计数，停止后仍要交代工作集中的每一步。这个判断由执行者根据现场事实作出。

记录合同另由 `src/governance/result/test-target-result-report.ts#createTestTargetResultReport` 处理。它从逐步记录派生整体判定，拒绝重复步骤和悬空证据。blocked 可以是部分结果，completed 还需覆盖工作集。见 `tests/governance/result/test-target-result-report.test.ts#createTestTargetResultReport`。

[图谱目录](../README.md) · [本专题](./README.md) · [工作集的三个读者](./file-dependencies.md)
