---
diagramId: "ts-07-callback-trust-and-review"
viewType: "authority"
truthKind: "current-code"
reviewDepth: "L1"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/application/observation/target-completion-sessions.ts", "src/capabilities/result-review/decide.ts", "src/capabilities/result-review/service.ts", "src/governance/result/target-result-callback.ts", "src/kernel/prompt-digest.ts"]
schemaPaths: ["src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json"]
testPaths: ["tests/capabilities/result-review/completion-after-replace.test.ts", "tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:ea25706a2b761994c295ac7f38d75096e7b3bb4b4be63c5ce937f3582b873ce0"
---

# 工作会话和控制会话证明不同事实

工作会话的完成、控制会话的消息落地、Controller 已记决定分别有独立来源。

例如产品窗口交了报告，控制窗口收到回调，但原产品会话还没有完成记录。这时回调可以是 landed，而完成仍是 pending。反过来，即使回调没有送达，控制窗口也能从已有报告开始检查。

```mermaid
flowchart TB
  accTitle: 工作会话和控制会话证明不同事实
  accDescr: 工作会话的完成、控制会话的消息落地、Controller 已记决定分别有独立来源。
    F["评审读取"]
    G["双路取证"]
    H["[观察]完成"]
    J["[视图]回调状态"]
  F -->|"E-0704-01 加载"| G
  G -->|"E-0704-02 认定完成"| H
  F -->|"E-0704-03 推导状态"| J
```

### 本图术语说明

落地会话自己的 stop、turn-complete 或 session-end 可供完成确认。新绑定的停止不能补旧报告，没有合格记录时区分 pending 与 session-replaced。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| F | `src/capabilities/result-review/service.ts#inspectReview` | 评审读取 | 给出评审单元、允许的决定与回调状态 |
| G | `src/capabilities/result-review/service.ts#loadReviewEvidence` | 双路取证 | 分读工作会话与控制会话 |
| H | `src/capabilities/result-review/decide.ts#deriveTargetCompletion` | 【观察】完成 | 取报告时刻起最早的合格结束记录 |
| J | `src/governance/result/target-result-callback.ts#deriveTargetResultCallbackStatus` | 【视图】回调状态 | 从确认、记录与时间推出状态 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0704-01` | F → G | 加载 | 从当前结果和控制窗口分头取证 | 间接覆盖：`tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts#inspectFixtureReview`，读取结果与回调后比较允许的决定 |
| `E-0704-02` | G → H | 认定完成 | 读取落地会话所属的记录，取 reportedAt 之后含该时刻的合格结束 | 间接覆盖：`tests/capabilities/result-review/completion-after-replace.test.ts#inspectFixtureReview`，对照旧会话的结束、仅新会话停止及替换后再次报告 |
| `E-0704-03` | F → J | 推导状态 | 已有决定优先返回 acknowledged，否则检查签发以来的记录与静默时间 | 间接覆盖：`tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts#inspectFixtureReview`，读取结果与回调后比较允许的决定 |

回调落地按 Controller 的 user-prompt-submit 记录匹配摘要或回调标识。未确认时有匹配为 landed，未匹配按时间分 pending 与 silent。即使没有落地记录，记下决定后仍为 acknowledged。静默重发最多到第四代。

## 合同定位

- `src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [报告与收尾分别依赖什么](./file-dependencies.md) · [从报告构造控制窗口回调](./runtime-call-flow.md)
