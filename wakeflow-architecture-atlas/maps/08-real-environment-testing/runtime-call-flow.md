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
sourcePaths: ["assets/agent-text/skills/wakeflow-test/SKILL.md", "src/capabilities/result-review/decide.ts", "src/governance/result/test-step-view.ts", "src/governance/result/test-target-result-report.ts"]
schemaPaths: ["src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json", "src/contracts/schemas/governance/review/controller-test-review-decision.schema.json", "src/contracts/schemas/governance/testing/test-execution-attempt.schema.json"]
testPaths: ["tests/capabilities/result-review/completion-redo.test.ts", "tests/capabilities/result-review/test-review-rerun-scope.test.ts", "tests/capabilities/result-review/test-step-states-stop.test.ts", "tests/governance/result/test-target-result-report.test.ts"]
refreshTriggers: ["src/contracts/vocabulary/test-step-vocabulary.ts"]
sourceFingerprint: "sha256:8edb4f434408d9d3356b1fe84ec456dac10f6a62184b3623e23e119311e1b0d2"
---

# 测试决定如何使用全合同结论

接受要求逐步并集通过、没有未决项且完成观察已确认。重跑有独立的范围与次数条件。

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
| U | `src/governance/result/test-step-view.ts#deriveUnionVerdict` | 汇总结论 | 在合同全集上按顺序判定 |
| C | `src/capabilities/result-review/decide.ts#rerunBlockers` | 重跑准入 | 核对次数、分类、范围及判断 |
| F | `src/capabilities/result-review/decide.ts#rerunWork` | 重跑范围 | 失败与未决，或上一轮的工作集 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0803-01` | B → U | 接受检查 | 依次优先 fail、blocked、cannot-conclude，余下为 pass | 间接覆盖：`tests/capabilities/result-review/test-review-rerun-scope.test.ts#attemptRound`，经重跑决定核对遗漏步骤及已无待跑步骤 |
| `E-0803-02` | B → C | 请求再跑 | request-another-attempt 检查上限及失败分类 | 间接覆盖：`tests/capabilities/result-review/completion-redo.test.ts#decideTest`，通过重做决定比较静默、完成缺席与次数用尽 |
| `E-0803-03` | C → F | 算范围 | 通常精确覆盖失败与未决，多选报 step-scope，漏选报 step-uncovered | 间接覆盖：`tests/capabilities/result-review/test-review-rerun-scope.test.ts#attemptRound`，经重跑决定核对遗漏步骤及已无待跑步骤 |

若全部通过但完成未确认，沿用上一轮工作集。pending 要等到足够静默，session-replaced 无此等待，次数上限仍适用。

`tests/capabilities/result-review/test-step-states-stop.test.ts#stoppedRun` 构造连续受阻且后续步骤没有开始的报告，恢复后的范围也须包含未开始项。

## 合同定位

- `src/contracts/schemas/governance/review/controller-test-review-decision.schema.json`
- `src/contracts/schemas/governance/testing/test-execution-attempt.schema.json`

## 停止执行与准入报告

Test 技能的 Stop conditions 要求连续两步因相同分类和同一障碍未通过时停止，产品缺陷不计入。通过或原因变化会重新计数，停止后仍要交代工作集中的每一步。这个判断由执行者根据现场事实作出。

记录合同另由 `src/governance/result/test-target-result-report.ts#createTestTargetResultReport` 处理。它从逐步记录派生整体判定，拒绝重复步骤和悬空证据。blocked 可以是部分结果，completed 还需覆盖工作集。见 `tests/governance/result/test-target-result-report.test.ts#createTestTargetResultReport`。

[图谱目录](../README.md) · [本专题](./README.md) · [工作集的三个读者](./file-dependencies.md)
