---
diagramId: "ts-08-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/delivery/service.ts", "src/governance/demand/demand-test-step-views.ts", "src/governance/result/test-step-view.ts", "src/governance/result/test-target-result.ts", "src/governance/testing/test-execution-attempt.ts"]
schemaPaths: ["src/contracts/schemas/governance/testing/test-execution-attempt.schema.json", "src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json", "src/contracts/schemas/governance/tasking/task-package.schema.json"]
testPaths: ["tests/capabilities/result-review/test-review-rerun-scope.test.ts", "tests/capabilities/result-review/test-step-states-retest.test.ts", "tests/governance/demand/demand-test-step-views.test.ts"]
refreshTriggers: ["src/contracts/vocabulary/test-step-vocabulary.ts"]
sourceFingerprint: "sha256:40e0e5f6c373f7a4ba159d691f9fb225114a7bf91df58d047f3e0c3f43ddcdf6"
---

# 一次测试由谁确定范围

工作集同时约束投递、完成报告和评审展示。逻辑尝试有自己的序号，发送换代不会增加测试次数。

```mermaid
flowchart TB
  accTitle: 一次测试由谁确定范围
  accDescr: 工作集同时约束投递、完成报告和评审展示。
  subgraph G0["① 入口"]
    T["授权尝试"]
    I["初次执行"]
    R["再次执行"]
  end
  subgraph G1["② 处理"]
    P["提示范围"]
    A["导入覆盖"]
  end
  subgraph G2["③ 结果"]
    W["工作集"]
    D["全部步骤"]
  end
  T -->|"E-0801-01 首次"| I
  T -->|"E-0801-02 重跑"| R
  P -->|"E-0801-03 限制提示"| W
  A -->|"E-0801-04 复核"| W
  D -->|"E-0801-05 派生"| W
```

### 本图术语说明

合同定义所有要核验的步骤。一次尝试只授权其中一组。换合同与修复产品后复测沿谱系核对，不能凭同名步骤复用结果。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| T | `src/capabilities/delivery/service.ts#testAttemptFor` | 授权尝试 | 按初次或重跑选择尝试记录 |
| I | `src/governance/testing/test-execution-attempt.ts#createInitialTestExecutionAttempt` | 初次执行 | 从冻结合同构造第一轮 |
| R | `src/governance/testing/test-execution-attempt.ts#createRerunTestExecutionAttempt` | 再次执行 | 绑定前次尝试与评审决定 |
| P | `src/capabilities/delivery/service.ts#testContractSection` | 提示范围 | 将工作集写入测试提示 |
| A | `src/governance/result/test-target-result.ts#assertReportMatchesContract` | 导入覆盖 | 检查合同、步骤、工作集及被取代报告 |
| W | `src/governance/result/test-step-view.ts#testAttemptWorkSet` | 工作集 | 决定范围优先，否则取未沿用的条目 |
| D | `src/governance/demand/demand-test-step-views.ts#demandTestStepViews` | 全部步骤 | 从仍有效的历史计算状态和尝试范围 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0801-01` | T → I | 首次 | 从测试包取得初次执行所用合同 | 间接覆盖：`tests/capabilities/result-review/test-step-states-retest.test.ts#attemptRound`，经复测导入检查基线变化后漏报与补跑 |
| `E-0801-02` | T → R | 重跑 | 依据上次测试结果与决定构造新尝试 | 间接覆盖：`tests/capabilities/result-review/test-review-rerun-scope.test.ts#attemptRound`，经重跑决定核对遗漏步骤及已无待跑步骤 |
| `E-0801-03` | P → W | 限制提示 | runOnlyStepIds 采用同一工作集 | 间接覆盖：`tests/capabilities/result-review/test-step-states-retest.test.ts#attemptRound`，经复测导入检查基线变化后漏报与补跑 |
| `E-0801-04` | A → W | 复核 | completed 要覆盖工作集，替代报告还要覆盖被取代报告的步骤 | 间接覆盖：`tests/capabilities/result-review/test-step-states-retest.test.ts#attemptRound`，经复测导入检查基线变化后漏报与补跑 |
| `E-0801-05` | D → W | 派生 | 评审展示取同一范围，整份合同时返回 null | `tests/governance/demand/demand-test-step-views.test.ts#demandTestStepViews`，核实跨代沿用及中间基线变更 |

## 合同定位

- `src/contracts/schemas/governance/testing/test-execution-attempt.schema.json`
- `src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json`
- `src/contracts/schemas/governance/tasking/task-package.schema.json`

[图谱目录](../README.md) · [工作集的三个读者](./file-dependencies.md) · [测试决定如何使用全合同结论](./runtime-call-flow.md) · [有效通过、失败和未决的来源](./step-working-set.md) · [任务规划](../05-tasking-slice/README.md) · [投递与落地](../06-implementation-delivery-review/README.md) · [评审与生命周期](../07-review-rework-completion/README.md)
