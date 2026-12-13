---
diagramId: "ts-06-runtime-call-flow"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-13"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/delivery/decide.ts", "src/capabilities/delivery/service.ts", "src/entrypoints/wakeflow-hook-observer.ts", "src/governance/delivery/delivery-envelope.ts", "src/governance/delivery/delivery-outcome.ts", "src/hosts/claude-code/claude-code-host.ts", "src/hosts/codex/codex-host.ts", "src/kernel/hook-observations.ts", "src/kernel/prompt-digest.ts", "src/workspace/host/wakeflow-window-route.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-record-delivery-outcome-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-record-delivery-outcome-result.schema.json", "src/contracts/schemas/governance/delivery/delivery-envelope.schema.json", "src/contracts/schemas/governance/delivery/delivery-outcome.schema.json", "src/contracts/schemas/governance/delivery/delivery-rearm.schema.json"]
testPaths: ["tests/capabilities/delivery/decide.test.ts", "tests/capabilities/delivery/outcome-race.test.ts", "tests/capabilities/delivery/service.test.ts", "tests/entrypoints/wakeflow-hook-observer.test.ts", "tests/kernel/prompt-digest.test.ts"]
refreshTriggers: ["src/contracts/vocabulary/wakeflow-target-phases.ts"]
sourceFingerprint: "sha256:fee8ac1a35023baa7e0d4f587f31f9499dbdee41696a0d8a6e22974df0af2ed1"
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

第一张图的箭头表示**判断次序**。它只覆盖首次记录、没有显式解决且会话查询完整的情况。先在全部候选中找摘要一致的记录，没有才查许可标识。即使最先读到的是修改过文字的那条，只要其后有完整匹配，代码就优先选完整匹配。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| L | `src/kernel/prompt-digest.ts#findPromptLanding` | 查目标会话记录 | 先比提示摘要，找不到再比许可标识 |
| F | `src/capabilities/delivery/decide.ts#deriveDeliveryDisposition` | 检查发送前失败 | 检查尝试是否在触及会话前失败 |
| S | `src/capabilities/delivery/decide.ts#deriveDeliveryDisposition` | 检查发送返回 | 选定的传输须支持发送返回作为依据 |
| A | `src/capabilities/delivery/decide.ts#deriveDeliveryDisposition` | 已落地 | accepted，仍待工作报告 |
| R | `src/governance/delivery/delivery-outcome.ts#deliveryClaimHandling` | 发送前拒绝 | rejected-before-send，提交后允许释放声明 |
| I | `src/capabilities/delivery/decide.ts#deriveDeliveryDisposition` | 仍不确定 | indeterminate，保留声明等待证据 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-LAND-01` | L → A | 摘要或标识匹配 | 会话证据优先于发送者描述 | `tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`，比较完整提示与文本更改后的许可身份 |
| `E-LAND-02` | L → F | 没有匹配记录 | 首次普通处置继续读尝试状态 | `tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`，无匹配时按发送事实分流 |
| `E-LAND-03` | F → R | 确定未发出 | 尝试明确为 `failed-before-send` | 间接覆盖：`tests/capabilities/delivery/service.test.ts#recordFixtureDeliveryOutcome`，核对发送前失败与声明释放 |
| `E-LAND-04` | F → S | 其他尝试 | 只有允许 `send-return` 的传输能凭发送返回确认 | `tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`，对照同一陈述在两种宿主上的差异 |
| `E-LAND-05` | S → A | 支持且已发送并有摘要 | Codex 的 `sent` 还须有返回摘要 | `tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`，发送返回得到 `host-send-return` |
| `E-LAND-06` | S → I | 证据不足 | 仅有发送声明，或路线不接受发送返回，首次结局仍为不确定 | `tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`，同一发送摘要在会话型路线得出 indeterminate，线程型路线缺少返回摘要时也不能确认 |

**只改一个条件。** 在 `tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition` 第 101–118 行，两个输入都有 `sent` 和同一份发送摘要。支持发送返回的路线得到 `accepted` 和 `host-send-return`，另一条得到 `indeterminate`。移除返回摘要后，前者也回到不确定。服务层另由 `tests/capabilities/delivery/service.test.ts#recordFixtureDeliveryOutcome` 核对保留声明和补证。

## 跟着 Alpha 判断一次投递

同一份实现任务已经准备好，窗口绑定和声明摘要都相符。下面分别推演**首次记录结局**，不带控制窗口的显式处置。除了最后一行，目标提示记录均已读全，结局提交成功。只读代码和测试用例，不向真实会话发送消息。

| 路线 | 投递情境 | 这次读到什么 | 依次判定 | 投递结局 | 依据种类 | 目标阶段 | 声明处置 | 可以确认的最后一步 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| claude | Claude 仅有返回 | 返回 `sent` 和摘要，目标会话里没有匹配的提示。 | E-LAND-02 E-LAND-04 E-LAND-06 | indeterminate | agent-declaration | host-effect-indeterminate | retain | 发送情况已记录。桌面与 tmux 都还缺目标会话的证据，无法断定提示没发出。 |
| codex | Codex 仅有返回 | 同样是 `sent` 和摘要，同样没有匹配提示。只切换宿主路线。 | E-LAND-02 E-LAND-04 E-LAND-05 | accepted | host-send-return | host-effect-accepted | retain | 这条路线允许凭宿主返回确认送达。Alpha 的实现还需要另交报告。 |
| missing | Codex 缺摘要 | 仍是 Codex 的 `sent`，但 `attempt.evidenceDigest` 缺席，也没有匹配提示。 | E-LAND-02 E-LAND-04 E-LAND-06 | indeterminate | agent-declaration | host-effect-indeterminate | retain | 缺少返回摘要，发送声明不足以确认送达。单独回读成功也不能补齐这一项。 |
| digest | 提示原样到达 | 目标会话有完整摘要匹配的提示。另一条改过文字的记录更早出现。 | E-LAND-01 | accepted | hook-record | host-effect-accepted | retain | 优先采用完整摘要匹配的记录，后面的发送返回判断无需执行。 |
| identity | 宿主改写提示 | 没有完整摘要匹配，但一条目标提示保留了本次投递的许可标识。 | E-LAND-01 | accepted | hook-record-identity | host-effect-accepted | retain | 许可标识确认了送达。原文与实收文本的长度仍可不同。 |
| failed | 发送前失败 | 没有匹配提示。发送调用在触及目标会话前失败，状态为 `failed-before-send`。 | E-LAND-02 E-LAND-03 | rejected-before-send | agent-declaration | host-effect-rejected | release-authorized | 该次尝试没有发出。先提交拒绝结局，再按原声明围栏清理。下一代仍须另行签发。 |
| incomplete | 记录没读全 | 读取超出上限，没有独立成立的宿主回执，也没有显式解决。 | E-0603-01 E-0603-02 | 未写入 | 无回执 | delivery-prepared | 原声明不变 | 返回 `observation-query-incomplete`。没有追加结局，不能把查询失败当作已记录的不确定。 |

**核对哪份回执？** 成功记录时，`status` 为 `recorded`。表中四列依次对应 `outcome.disposition`、`outcome.evidenceKind`、`target.phase`、`outcome.claimHandling`。查询失败一行描述原状态，工具没有返回这些成功字段。测试目标的阶段另带 `test-` 前缀。参见 `src/capabilities/delivery/service.ts#outcomeBody` 与 `src/contracts/schemas/entrypoints/wakeflow-record-delivery-outcome-result.schema.json`。

**判定函数里也有一个容易读错的字段。** `src/capabilities/delivery/decide.ts#deriveDeliveryDisposition` 返回的 `accepted: true` 只表示允许记录本次判定。包括发送前失败和仍不确定在内，三种结局都能得到这个布尔值。送达看 `disposition`，实现验收再看[评审后的目标阶段](../10-end-to-end-business-flow/README.md#E-SEND-09)。

## 提示被宿主改了，还能认出来吗

| 目标会话实际记录到的内容 | 参与匹配的字段 | 本例会走的分支 |
| --- | --- | --- |
| 只多了首尾空白，或半角 `@` 被改为全角 `＠` | 去除首尾空白并折回半角后，对 UTF-8 字节计算 SHA-256 | 摘要仍相等，按 `hook-record` 确认 |
| 正文改变，但保留完整的许可标识行 | 在没有完整摘要匹配时检查这次投递的标识 | 按 `hook-record-identity` 确认 |
| 正文已变，标识只嵌在另一行文字中 | 标识抽取按去除两端空白后的整行匹配 | 这条记录不能证明送达，继续检查其他依据 |

宿主先按自己的规则解开外层包装。`src/entrypoints/wakeflow-hook-observer.ts#promptFacts` 分别提取标识、字符数和摘要。文本去除首尾空白后为空或超过 65,536 个 UTF-16 码元时，摘要为空。许可标识独立提取，按出现次序去重，最多保留四个。对应 `src/kernel/prompt-digest.ts#computePromptDigest`、`src/kernel/prompt-digest.ts#extractPromptPermitIds` 和 `tests/kernel/prompt-digest.test.ts#findPromptLanding`。

## 没有匹配与没有读全

| 会话读取结果 | 尝试或解决输入 | 服务如何处理 |
| --- | --- | --- |
| 已读全，首次没有匹配 | 只有发送陈述，路线不接受发送返回 | 记录 `indeterminate`，保留声明 |
| 未读全或候选不可读 | 只有发送陈述，或声称发送前失败 | 抛回原查询错误。没有形成可以据此释放声明的结局 |
| 未读全或候选不可读 | 路线支持返回证明，发送状态为 `sent` 且有摘要 | 空记录集仍能得出 `host-send-return`，可确认落地 |
| 已在不确定阶段 | 控制窗口明确解决为未发出，并给出理由 | 无需找到提示记录，可记录发送前拒绝。显式接受则必须查到所引用的提示记录 |

代码只对 `observation-query-incomplete` 和 `observation-query-unavailable` 尝试用空记录集再判断。此时只接受能够独立成立的发送返回或控制者解决。读回字段 `readback` 提供旁证，单独的 `confirmed` 不会把结局改成已落地。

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

Claude Code 的两种传输仅凭 `sent` 仍为 `indeterminate`。Codex 的 `sent` 加 `evidenceDigest` 可得 `host-send-return`。明确发送前失败在无匹配且并非已不确定时为 `rejected-before-send`。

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
| `E-0603-01` | O → S | 取证 | 先检查投递阶段、当前围栏和绑定标识，换绑时在读记录前拒绝 | 间接覆盖：`tests/capabilities/delivery/service.test.ts#recordFixtureDeliveryOutcome`，经记录工具验证围栏、首次准备下界、变形提示和发送返回 |
| `E-0603-02` | S → D | 交给判定 | 查询不完整且没有独立依据时重新抛出原错误 | 间接覆盖：`tests/capabilities/delivery/service.test.ts#recordFixtureDeliveryOutcome`，分别制造 incomplete、unavailable 和带发送返回的场景 |
| `E-0603-03` | D → J | 传入证据 | 只保留用户提示提交记录，按传输的 landingEvidence 指定发送返回能否作证 | 间接覆盖：`tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`，同样的 sent 和摘要在两类传输上得出不同结局 |
| `E-0603-04` | J → M | 自动匹配 | 匹配文本用 hook-record，文本不同而标识相符用 hook-record-identity | `tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`，比较摘要、许可身份、发送前失败与显式解决 |
| `E-0603-05` | J → R | 优先处理 | 有 resolution 就走此分支，指定接受必须查到目标会话中点名的记录 | `tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`，比较摘要、许可身份、发送前失败与显式解决 |

## 三个时间字段各管一件事

- **查哪段记录。** `observedOutcomeDecision` 从信封的 `preparedAt` 开始读。换代沿用原信封，所以首次准备之后、第二代签发之前的提示也可被第二代认领。早于首次准备的提示不入选。
- **从哪一刻开始算静默。** `silenceExceededFor` 找本代第一条 `indeterminate` 事件的 `recordedAt`，不继承上一代的计时。
- **与哪个时刻比较。** 重新判定仍缺落地证据时，用本次上报的 `observedAt` 比较。正好十分钟不算超时。严格超过十分钟才在 `landing-evidence-missing` 后增加 `landing-silence-exceeded`。这次请求被拒，不会自动写入发送前拒绝。

`tests/capabilities/delivery/service.test.ts#recordFixtureDeliveryOutcome` 分别构造跨代提示、两代各自的不确定记录和不完整查询。阈值边界见 `tests/capabilities/delivery/decide.test.ts#landingSilenceExceeded`。

**跨代的测试断言。** 在同一份测试里，首次准备在 12:05，12:04:30 的匹配记录被排除。第一代记为发送前拒绝后，同一提示在 12:07 到达。第二代随后签发，12:21 记结局时使用第二代的围栏，返回第二代 `accepted` 和 12:07 那条记录的引用。这些是测试构造的时刻。

## 哪些信息真的被保留下来

提供 `attempt.sendReturn` 时，`src/capabilities/delivery/service.ts#normalizeOutcomeAttempt` 对规范 JSON 执行大小检查并计算 SHA-256。若同时提供摘要，两者必须相符。只提供 `evidenceDigest` 时，代码沿用传入值。结局保存摘要，无法从该摘要还原宿主返回内容。

观察也可从文件引用读入。首次写入前，服务核对文件、合并请求并重新走合同校验。回放已提交结局时直接读事件，不再依赖那个文件。原结局若允许释放声明，还会尝试补做精确释放。见 `src/capabilities/delivery/service.ts#resolveOutcomeObservation` 和 `src/capabilities/delivery/service.ts#replayOutcome`。

`tests/capabilities/delivery/outcome-race.test.ts#recordFixtureDeliveryOutcome` 验证同键并发的后来者取已存处置。

## 合同定位

- `src/contracts/schemas/governance/delivery/delivery-envelope.schema.json`
- `src/contracts/schemas/governance/delivery/delivery-outcome.schema.json`
- `src/contracts/schemas/governance/delivery/delivery-rearm.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [签发和判定所用的直接依赖](./file-dependencies.md)
