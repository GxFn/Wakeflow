---
diagramId: "ts-07-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/result-review/decide.ts", "src/capabilities/result-review/service.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-decider.ts"]
schemaPaths: ["src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json", "src/contracts/schemas/governance/demand/controller-target-review-decided-event-data-v1.schema.json"]
testPaths: ["tests/capabilities/result-review/completion-after-replace.test.ts", "tests/capabilities/result-review/rework-brake.test.ts", "tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts", "tests/capabilities/result-review/service-import-and-callback.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:dda6b1cdc805c2426c9e99b83317335acb4269b3147562697ec9c0c41cad57ba"
---

# 结果何时成为评审输入

导入生成结果和回调，评审读取完成证据。只有后续决定改变评审结论。

```mermaid
flowchart TB
  accTitle: 结果何时成为评审输入
  accDescr: 导入生成结果和回调，评审读取完成证据。
  subgraph G0["① 入口"]
    A["导入报告"]
    B["签发回调"]
    E["结果事件"]
  end
  subgraph G1["② 处理"]
    F["评审读取"]
    G["双路取证"]
  end
  subgraph G2["③ 结果"]
    K["实现评审"]
    L["接受条件"]
  end
  A -->|"E-0701-01 生成"| B
  A -->|"E-0701-02 追加"| E
  E -->|"E-0701-03 读取"| F
  F -->|"E-0701-04 取证"| G
  G -->|"E-0701-05 再取"| K
  K -->|"E-0701-06 检查"| L
```

### 本图术语说明

围栏由投递身份与声明摘要限定。换代沿用提示，旧摘要必须经早期代际核对。首次评审前允许一次指向当前结果的 supersedes，产生新的结果和回调。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/result-review/service.ts#decideImport` | 导入报告 | 复验投递、围栏、证据和已报提交 |
| B | `src/capabilities/result-review/service.ts#issueCallback` | 签发回调 | 取本 Pod 的 Controller 窗口并固定绑定 |
| E | `src/capabilities/result-review/service.ts#IMPORT_TARGET_RESULT_SPEC` | 结果事件 | 合并结果、回调和证据解析收据，提交后释放围栏 |
| F | `src/capabilities/result-review/service.ts#inspectReview` | 评审读取 | 给出评审单元、允许的决定与回调状态 |
| G | `src/capabilities/result-review/service.ts#loadReviewEvidence` | 双路取证 | 分读工作会话与控制会话 |
| K | `src/capabilities/result-review/service.ts#decideImplementation` | 实现评审 | 核对评审单元与控制权，生成决定命令 |
| L | `src/capabilities/result-review/decide.ts#deriveImplementationDecisionBlockers` | 接受条件 | 对照完成事实、独立检查与锚点依据 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0701-01` | A → B | 生成 | 报告工作类型、引用、分支与所报提交先通过检查 | 间接覆盖：`tests/capabilities/result-review/service-import-and-callback.test.ts#importFixtureImplementationResult`，通过导入夹具对照旧代围栏、幂等与评审前取代 |
| `E-0701-02` | A → E | 追加 | 新结果记录随命令提交，同键可重放，提交后按围栏释放 | 间接覆盖：`tests/capabilities/result-review/service-import-and-callback.test.ts#importFixtureImplementationResult`，通过导入夹具对照旧代围栏、幂等与评审前取代 |
| `E-0701-03` | E → F | 读取 | 评审从历史构造单元，结果、决定和当前状态共同限定身份 | 间接覆盖：`tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts#inspectFixtureReview`，读取结果与回调后比较允许的决定 |
| `E-0701-04` | F → G | 取证 | 分别查看完成和回调 | 间接覆盖：`tests/capabilities/result-review/completion-after-replace.test.ts#inspectFixtureReview`，对照旧会话的结束、仅新会话停止及替换后再次报告 |
| `E-0701-05` | G → K | 再取 | 决定命令通过 loadDecisionSources 重读，不能直接复用展示列表 | 间接覆盖：`tests/capabilities/result-review/completion-after-replace.test.ts#inspectFixtureReview`，对照旧会话的结束、仅新会话停止及替换后再次报告 |
| `E-0701-06` | K → L | 检查 | 复验独立检查与锚点依据，另查委托条目和凭证 | 间接覆盖：`tests/capabilities/result-review/rework-brake.test.ts#decideFixtureImplementation`，经决定入口验证第三次返工受阻与答复后恢复 |

实现返工累计两次后，第三次一般返工被 rework-brake 拦住。Controller 可记升级，用户答复记入历史，再带 decision-recorded 的 resumption 恢复判断。见 `src/governance/demand/event-sourcing/demand-event-sourcing-decider.ts#assertReworkBrakeReleased`。

## 合同定位

- `src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`
- `src/contracts/schemas/governance/demand/controller-target-review-decided-event-data-v1.schema.json`

[图谱目录](../README.md) · [报告与收尾分别依赖什么](./file-dependencies.md) · [从报告构造控制窗口回调](./runtime-call-flow.md) · [工作会话和控制会话证明不同事实](./callback-trust-and-review.md) · [完成、取消和续接的持久边界](./state-and-recovery.md) · [投递与落地](../06-implementation-delivery-review/README.md) · [测试合同](../08-real-environment-testing/README.md) · [业务接力](../10-end-to-end-business-flow/README.md) · [受管证据](../14-evidence/README.md)
