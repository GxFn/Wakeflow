---
diagramId: "ts-06-runtime-call-flow"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/delivery/decide.ts", "src/capabilities/delivery/service.ts", "src/kernel/prompt-digest.ts"]
schemaPaths: ["src/contracts/schemas/governance/delivery/delivery-envelope.schema.json", "src/contracts/schemas/governance/delivery/delivery-outcome.schema.json", "src/contracts/schemas/governance/delivery/delivery-rearm.schema.json"]
testPaths: ["tests/capabilities/delivery/decide.test.ts", "tests/capabilities/delivery/outcome-race.test.ts", "tests/capabilities/delivery/service.test.ts"]
refreshTriggers: ["src/contracts/vocabulary/wakeflow-target-phases.ts"]
sourceFingerprint: "sha256:8c1ec40d56078c57ff2d81ae3d7271cc1ef2994a1f940ca3ef8e3fedb9915549"
---

# 谁证明消息已经落地

普通判定先匹配绑定会话的提交记录，再检查发送前失败或支持发送返回的传输。显式解决有自己的入口。

```mermaid
flowchart TB
  accTitle: 谁证明消息已经落地
  accDescr: 普通判定先匹配绑定会话的提交记录，再检查发送前失败或支持发送返回的传输。
    O["记录结局"]
    S["观察目标"]
    D["提取输入"]
    J["派生处置"]
    M["匹配许可"]
    R["显式解决"]
  O -->|"E-0603-01 取证"| S
  S -->|"E-0603-02 交给判定"| D
  D -->|"E-0603-03 传入证据"| J
  J -->|"E-0603-04 自动匹配"| M
  J -->|"E-0603-05 优先处理"| R
```

### 本图术语说明

Claude 两种传输仅凭 sent 仍为 indeterminate。Codex 的 sent 加 evidenceDigest 可得 host-send-return。明确发送前失败在无匹配且并非已不确定时为 rejected-before-send。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| O | `src/capabilities/delivery/service.ts#decideOutcomeRecord` | 记录结局 | 验证围栏、当前绑定和阶段 |
| S | `src/capabilities/delivery/service.ts#observedOutcomeDecision` | 观察目标 | 取目标会话自 preparedAt 以来的记录 |
| D | `src/capabilities/delivery/service.ts#decideOutcome` | 提取输入 | 过滤 user-prompt-submit，检查点名的记录 |
| J | `src/capabilities/delivery/decide.ts#deriveDeliveryDisposition` | 派生处置 | 返回处置与证据种类或拒绝原因 |
| M | `src/kernel/prompt-digest.ts#findPromptLanding` | 匹配许可 | 摘要命中优先，否则找包含本许可标识的记录 |
| R | `src/capabilities/delivery/decide.ts#resolutionDecision` | 显式解决 | 仅从不确定处置进入，接受须查到指定记录 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0603-01` | O → S | 取证 | 绑定变化则拒绝，不能借新会话给旧信封作证 | 间接覆盖：`tests/capabilities/delivery/service.test.ts#recordFixtureDeliveryOutcome`，经记录工具验证围栏、首次准备下界、变形提示和发送返回 |
| `E-0603-02` | S → D | 交给判定 | 查不到完整观察时仅允许能独立成立的发送返回或显式解决 | 间接覆盖：`tests/capabilities/delivery/service.test.ts#recordFixtureDeliveryOutcome`，经记录工具验证围栏、首次准备下界、变形提示和发送返回 |
| `E-0603-03` | D → J | 传入证据 | sendReturnProvesLanding 由传输的 landingEvidence 决定 | 间接覆盖：`tests/capabilities/delivery/service.test.ts#recordFixtureDeliveryOutcome`，经记录工具验证围栏、首次准备下界、变形提示和发送返回 |
| `E-0603-04` | J → M | 自动匹配 | 匹配文本用 hook-record，文本不同而标识相符用 hook-record-identity | `tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`，比较摘要、许可身份、发送前失败与显式解决 |
| `E-0603-05` | J → R | 优先处理 | 有 resolution 就走此分支，指定接受必须查到目标会话中点名的记录 | `tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`，比较摘要、许可身份、发送前失败与显式解决 |

进入不确定后再次缺证据会被拒绝。静默超时来自本代首次 indeterminate 事件的 recordedAt，严格超过十分钟才算超时。自动落地查询的下界始终是信封 preparedAt。

`tests/capabilities/delivery/outcome-race.test.ts#recordFixtureDeliveryOutcome` 验证同键并发的后来者取已存处置。

## 合同定位

- `src/contracts/schemas/governance/delivery/delivery-envelope.schema.json`
- `src/contracts/schemas/governance/delivery/delivery-outcome.schema.json`
- `src/contracts/schemas/governance/delivery/delivery-rearm.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [签发和判定所用的直接依赖](./file-dependencies.md)
