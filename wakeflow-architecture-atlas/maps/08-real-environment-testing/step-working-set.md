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
sourcePaths: ["src/capabilities/result-review/service.ts", "src/governance/demand/demand-test-step-views.ts", "src/governance/result/test-step-view.ts"]
schemaPaths: ["src/contracts/schemas/governance/testing/test-execution-attempt.schema.json", "src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json", "src/contracts/schemas/governance/tasking/task-package.schema.json"]
testPaths: ["tests/governance/demand/demand-test-step-views.test.ts", "tests/governance/result/test-step-view.test.ts"]
refreshTriggers: ["src/contracts/vocabulary/test-step-vocabulary.ts"]
sourceFingerprint: "sha256:29513740eea3495c0cfe745c4cc643cc66277ba64354323a0ff4ba0363d06075"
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

## 合同定位

- `src/contracts/schemas/governance/testing/test-execution-attempt.schema.json`
- `src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json`
- `src/contracts/schemas/governance/tasking/task-package.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [工作集的三个读者](./file-dependencies.md) · [测试决定如何使用全合同结论](./runtime-call-flow.md)
