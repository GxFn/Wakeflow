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
sourcePaths: ["src/capabilities/result-review/decide.ts", "src/governance/result/test-step-view.ts"]
schemaPaths: ["src/contracts/schemas/governance/review/controller-test-review-decision.schema.json", "src/contracts/schemas/governance/testing/test-execution-attempt.schema.json"]
testPaths: ["tests/capabilities/result-review/completion-redo.test.ts", "tests/capabilities/result-review/test-review-rerun-scope.test.ts", "tests/capabilities/result-review/test-step-states-stop.test.ts"]
refreshTriggers: ["src/contracts/vocabulary/test-step-vocabulary.ts"]
sourceFingerprint: "sha256:f73ad20ca974ef375cceeef609ac7ea464bc12cc7fd6398077870480cb4f5959"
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

[图谱目录](../README.md) · [本专题](./README.md) · [工作集的三个读者](./file-dependencies.md)
