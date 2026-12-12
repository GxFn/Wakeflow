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
sourcePaths: ["src/capabilities/delivery/decide.ts", "src/capabilities/delivery/service.ts", "src/governance/delivery/delivery-outcome.ts", "src/hosts/claude-code/claude-code-host.ts", "src/hosts/codex/codex-host.ts", "src/kernel/prompt-digest.ts"]
schemaPaths: ["src/contracts/schemas/governance/delivery/delivery-envelope.schema.json", "src/contracts/schemas/governance/delivery/delivery-outcome.schema.json", "src/contracts/schemas/governance/delivery/delivery-rearm.schema.json"]
testPaths: ["tests/capabilities/delivery/decide.test.ts", "tests/capabilities/delivery/outcome-race.test.ts", "tests/capabilities/delivery/service.test.ts"]
refreshTriggers: ["src/contracts/vocabulary/wakeflow-target-phases.ts"]
sourceFingerprint: "sha256:27ea67fbd244c99fface2b76babdf2298aa7d2c8895753b4f878673876e971c5"
---

# 谁证明消息已经落地

同一句“已发送”，Claude Code 和 Codex 能给出的结论不同。先看目标会话有没有留下与本次消息相符的提交记录，再看这条路线还接受哪种依据。

```mermaid
flowchart TB
  accTitle: 第一次记发送尝试，会得到哪种结局
  accDescr: 首次普通尝试优先核对会话证据，随后检查发送前失败与可证明落地的发送返回。
  L["查目标会话记录"]
  F["检查发送前失败"]
  S["检查发送返回"]
  A["已落地"]
  R["发送前拒绝"]
  I["仍不确定"]
  L -->|"E-LAND-01 摘要或标识匹配"| A
  L -->|"E-LAND-02 没有匹配记录"| F
  F -->|"E-LAND-03 确定未发出"| R
  F -->|"E-LAND-04 其他尝试"| S
  S -->|"E-LAND-05 支持且已发送并有摘要"| A
  S -->|"E-LAND-06 证据不足"| I
```

### 本图术语说明

这是普通首次尝试的决策顺序，假定观察查询可用。记录缺失与读取失败分开处理。已是 indeterminate 时，再交同样的无证据声明会被拒绝。控制窗口显式解决走下图单独的分支。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| L | `src/kernel/prompt-digest.ts#findPromptLanding` | 查目标会话记录 | 先比提示摘要，找不到再比许可标识 |
| F | `src/capabilities/delivery/decide.ts#deriveDeliveryDisposition` | 检查发送前失败 | 检查尝试是否在触及会话前失败 |
| S | `src/capabilities/delivery/service.ts#decideOutcome` | 检查发送返回 | 选定的传输须支持发送返回作为依据 |
| A | `src/capabilities/delivery/decide.ts#deriveDeliveryDisposition` | 已落地 | accepted，仍待工作报告 |
| R | `src/governance/delivery/delivery-outcome.ts#deliveryClaimHandling` | 发送前拒绝 | rejected-before-send，提交后允许释放声明 |
| I | `src/capabilities/delivery/decide.ts#deriveDeliveryDisposition` | 仍不确定 | indeterminate，保留声明等待证据 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-LAND-01` | L → A | 摘要或标识匹配 | 会话证据优先于发送者描述 | `tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`，比较完整提示与文本更改后的许可身份 |
| `E-LAND-02` | L → F | 没有匹配记录 | 首次普通处置继续读尝试状态 | `tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`，无匹配时按发送事实分流 |
| `E-LAND-03` | F → R | 确定未发出 | 尝试明确为failed-before-send | 间接覆盖：`tests/capabilities/delivery/service.test.ts#recordFixtureDeliveryOutcome`，核对发送前失败与声明释放 |
| `E-LAND-04` | F → S | 其他尝试 | 只有允许send-return的传输能凭发送返回确认 | `tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`，对照同一陈述在两种宿主上的差异 |
| `E-LAND-05` | S → A | 支持且已发送并有摘要 | Codex的sent还须有返回摘要 | `tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`，发送返回得到host-send-return |
| `E-LAND-06` | S → I | 证据不足 | Claude两种传输只有发送声明时仍未确定 | 间接覆盖：`tests/capabilities/delivery/service.test.ts#recordFixtureDeliveryOutcome`，无记录时保留声明，补证后重新判断 |

## 代码从哪里取得这些事实

这里才是调用关系。显式解决只对已经不确定的投递开放，要判为已落地必须点名本次查询中找到的真实记录。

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
