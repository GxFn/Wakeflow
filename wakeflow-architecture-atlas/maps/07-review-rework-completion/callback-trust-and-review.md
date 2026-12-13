---
diagramId: "ts-07-callback-trust-and-review"
viewType: "authority"
truthKind: "current-code"
reviewDepth: "L1"
verifiedAt: "2026-12-13"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/application/observation/cleared-session-chain-read.ts", "src/application/observation/cleared-session-link.ts", "src/application/observation/target-completion-sessions.ts", "src/capabilities/result-review/decide.ts", "src/capabilities/result-review/service.ts", "src/governance/result/target-result-callback.ts", "src/kernel/prompt-digest.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-target-result-review-inspection-result.schema.json", "src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json"]
testPaths: ["tests/application/observation/cleared-session-chain-read.test.ts", "tests/application/observation/target-completion-sessions.test.ts", "tests/capabilities/result-review/completion-after-replace.test.ts", "tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:0352d7e365a69b9cd0b2b053a36f9fb0aa65d0b1ad575d71615782b351a5fa4b"
---

# 工作会话和控制会话证明不同事实

**两种观察有不同的时间起点。** 工作是否结束，从报告时间开始查。提醒是否到达控制窗口，从回调签发时间开始查。两边读取的会话也不一样。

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

**完成**描述报告对应的执行。**回调**提醒控制窗口查看报告。服务在 `loadReviewEvidence` 并行读取两组记录。工作侧选取可采信的会话，控制侧用回调指向的逻辑窗口查当前绑定。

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
| `E-0704-02` | G → H | 认定完成 | 在入选会话中取不早于 reportedAt 的最早合格结束。没有合格记录时，才按替换标记区分 session-replaced 和 pending | 间接覆盖：`tests/capabilities/result-review/completion-after-replace.test.ts#inspectFixtureReview`，对照旧会话的结束、仅新会话停止及替换后再次报告 |
| `E-0704-03` | F → J | 推导状态 | 已有决定优先返回 acknowledged，否则检查签发以来的记录与静默时间 | 间接覆盖：`tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts#inspectFixtureReview`，读取结果与回调后比较允许的决定 |

## 换绑后，哪些会话的结束记录算数

先以报告中的 `outcomeDigest` 找到它使用的那次投递结局，再看结局是否点名了一条可读的提示记录。这个步骤决定能否直接认出落地会话。若它与现在的绑定会话不同，系统才会回查**清空接替链**。

```mermaid
flowchart TB
  accTitle: 选择可以证明工作完成的会话
  accDescr: 有落地会话时按当前绑定和清空链选择记录。缺少落地会话时只按原绑定标识回退。选取范围与是否已换绑分别传给完成判断。
  L["能认出落地会话吗"]
  B["对照当前绑定"]
  C["回查清空接替链"]
  F["检查投递时的绑定标识"]
  O["只读落地会话"]
  T["读取链上全部会话"]
  W["只读当前会话"]
  N["不读取会话"]
  L -->|"E-0754-01 能认出"| B
  L -->|"E-0754-02 缺少或读不到记录"| F
  B -->|"E-0754-03 未绑定或仍是原会话"| O
  B -->|"E-0754-04 绑定到另一会话"| C
  C -->|"E-0754-06 链外或无法断定"| O
  C -->|"E-0754-05 确认接替"| T
  F -->|"E-0754-07 绑定标识相同"| W
  F -->|"E-0754-08 已换绑或没有绑定"| N
```

### 本图术语说明

图中箭头是选择分支。清空接替指同一宿主进程内可由结束、开始事件回溯的会话关系。**读哪些会话**与**是否有证据确认会话被替换**是两个独立输出。图中只画前者，下表后面的判定说明补上后者。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| L | `src/capabilities/result-review/service.ts#landingRecordOf` | 能认出落地会话吗 | 用结局摘要匹配历史，读取被引用的记录 |
| B | `src/application/observation/target-completion-sessions.ts#completionChainEnds` | 对照当前绑定 | 决定是否需要回查清空链 |
| C | `src/application/observation/cleared-session-chain-read.ts#readClearedChainBack` | 回查清空接替链 | 从当前会话回到落地会话，含两端 |
| F | `src/application/observation/target-completion-sessions.ts#targetCompletionSessions` | 检查投递时的绑定标识 | 没有落地会话时只对比绑定标识 |
| O | `src/application/observation/target-completion-sessions.ts#targetCompletionSessions` | 只读落地会话 | 链外与链未知的替换标记不同 |
| T | `src/application/observation/target-completion-sessions.ts#targetCompletionSessions` | 读取链上全部会话 | 采纳清空链给出的会话列表 |
| W | `src/application/observation/target-completion-sessions.ts#targetCompletionSessions` | 只读当前会话 | 绑定仍是原投递使用的绑定 |
| N | `src/application/observation/target-completion-sessions.ts#targetCompletionSessions` | 不读取会话 | 无绑定时保留未知，标识已变时确认替换 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0754-01` | L → B | 能认出 | targetCompletionSources 取得落地会话和当前窗口 | 间接覆盖：`tests/capabilities/result-review/completion-after-replace.test.ts#inspectFixtureReview`，换绑后仍查原会话的停止记录 |
| `E-0754-02` | L → F | 缺少或读不到记录 | 没有被点名的记录或返回不可读时，传入空的落地会话 | 间接覆盖：`tests/capabilities/result-review/completion-after-replace.test.ts#importFixtureImplementationResult`，不确定后导入再换绑，不能借新会话证明完成 |
| `E-0754-03` | B → O | 未绑定或仍是原会话 | 两种情况都无需读链 | `tests/application/observation/target-completion-sessions.test.ts#completionChainEnds`，比较未绑定、同会话和新会话 |
| `E-0754-04` | B → C | 绑定到另一会话 | 同时知道两端且会话不相同时，沿当前会话向前找 | `tests/application/observation/target-completion-sessions.test.ts#completionChainEnds`，核对起点和终点方向 |
| `E-0754-05` | C → T | 确认接替 | 采用完整回溯路径，不把接替标成替换 | `tests/application/observation/cleared-session-chain-read.test.ts#readClearedChainBack`，九次清空后按逆序得到全部会话和原起点 |
| `E-0754-06` | C → O | 链外或无法断定 | 都保留落地会话，只有 off-chain 认定替换 | `tests/application/observation/target-completion-sessions.test.ts#targetCompletionSessions`，比较链外与 unknown 两行的标记 |
| `E-0754-07` | F → W | 绑定标识相同 | 没有落地会话且标识仍相符才取当前会话 | `tests/application/observation/target-completion-sessions.test.ts#targetCompletionSessions`，核对回退时的唯一会话 |
| `E-0754-08` | F → N | 已换绑或没有绑定 | 这两种情况都不从新会话借证据 | `tests/application/observation/target-completion-sessions.test.ts#targetCompletionSessions`，无绑定时替换标记为假，新标识时为真 |

## 新会话停下了，能为旧报告作证吗

Alpha 已经提交报告。控制窗口看到了新会话的结束记录，时间晚于报告。下面只改变一项事实，比较哪些会话能给这份报告作证。

| 对照情境 | 已知事实 | 可以确定什么 | 继续查证 |
| --- | --- | --- | --- |
| 清空后接着做 | 目标投递有落地记录，从新会话沿清空链能回到落地会话，新会话有合格的结束记录。 | **可以确认完成。** 链上的会话都在取证范围内。最早一条不早于报告的合格记录决定完成时刻。 | [读取接替链](callback-trust-and-review.md#E-0754-05) · [取结束记录](callback-trust-and-review.md#E-0704-02) |
| 新会话在链外 | 已证实两边无接替关系，只有新会话结束。 | **旧报告仍缺完成证据。** 只读原会话，状态是 `session-replaced`。控制窗口不能接受这份实现报告。 | [只查原会话](callback-trust-and-review.md#E-0754-06) |
| 接替链读不全 | 两端会话已知，但无法判定接替关系。只有新会话结束。 | **仍是 `pending`。** 同样只读原会话，但 `unknown` 没有证明会话被替换。 | [比较链外与未知](callback-trust-and-review.md#E-0754-06) |
| 原会话也已结束 | 新会话在链外，原会话有不早于报告的 `stop`。 | **原会话的记录有效。** 结果是 `confirmed`，即使此时窗口已经换绑。控制窗口仍要评审实现。 | [确认完成](callback-trust-and-review.md#E-0704-02) |
| 没有落地记录 | 目标在投递不确定时导入报告，随后更换绑定标识。 | **没有可取证的会话。** 新绑定的结束记录不能证明这次工作结束，状态为 `session-replaced`。 | [无落地记录时的选择](callback-trust-and-review.md#E-0754-08) |

对照 `tests/capabilities/result-review/completion-after-replace.test.ts#inspectFixtureReview` 第 93–130 行。第一例取到旧会话的记录，第二例只让新会话结束，接受请求返回 `target-completion-pending`。这两个用例把「谁结束了」和「结束时间是否足够晚」分开核对。

## 最终状态如何判定

1. **先看结束记录。** `src/capabilities/result-review/service.ts#targetCompletionSources` 汇集选中会话的记录。`deriveTargetCompletion` 在不早于报告时刻的 `stop`、`turn-complete` 和 `session-end` 中取最早一条。只要找到就返回 `confirmed`，即使窗口随后已经换绑。
2. **找不到时才看替换标记。** 有落地会话且已证实新绑定在链外，或没有落地会话而绑定标识改变，返回 `session-replaced`。其余情况是 `pending`。回查清空链的开始或结束记录不完整时，链为 `unknown`，不能据此认定替换。
3. **决定只保存已确认的结束记录。** 返工时若实时状态是 `session-replaced`，首次回执显示这个判定。该次决定保存的完成记录为空，同键重放时，`src/capabilities/result-review/service.ts#replayDecision` 按已存记录重建，返回 `pending`。测试 `tests/capabilities/result-review/completion-after-replace.test.ts#IMPLEMENTATION_REVIEW_DECISION_TOOL` 对照了这两个返回值。

## 控制窗口的提醒走另一条路径

回调从 `issuedAt` 起匹配控制窗口的提示摘要或回调标识。已有当前决定时，回调状态优先为 `acknowledged`，落地记录仍可为空。尚无决定时，有匹配为 `landed`。没有匹配且严格超过十分钟为 `silent`，否则为 `pending`。回调重发至多到第四代。目标投递的查询下界则是[信封首次准备时间](../06-implementation-delivery-review/runtime-call-flow.md#三个时间字段各管一件事)。

## 推演 · 换了会话，谁还能证明工作已经结束？

实现报告已经导入。先选取可以查证的会话，再找不早于报告时间的结束记录。清空接替与链路不明的用例只直接断言取证范围和替换标记，最终状态按相同判定函数推演。

| 路线 | 推演情境 | 已知条件 | 依次判定 | 完成判定 | 取证范围 | 替换标记 | 合格结束记录 | 最后确认 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| unrelated | 链外新会话结束 | 能认出落地会话。当前会话不在它的清空接替链上，只有当前会话结束。 | E-0754-01·找到落地会话 E-0754-04·当前会话不同 E-0754-06·链外，只查原会话 E-0704-02·无记录，已替换 | session-replaced | 原会话 | true | 无 | 新会话的结束不能替原报告作证。用例中接受选项不可用，控制窗口仍可要求返工。 |
| landed | 原会话也已结束 | 同样确认新会话在链外，但原会话在交回报告后留下了 Stop。 | E-0754-01·找到落地会话 E-0754-04·当前会话不同 E-0754-06·只查原会话 E-0704-02·读到原会话结束 | confirmed | 原会话 | true | 原会话 | 结束记录优先于替换标记。该用例允许接受，实现是否通过仍由控制窗口判断。 |
| chain | 清空后接替 | 从当前会话能沿清空链回到原会话。只有接替会话在报告后留下合格的结束记录。 | E-0754-01·找到落地会话 E-0754-04·查接替关系 E-0754-05·读取整条链 E-0704-02·读到接替会话结束 | confirmed | 链上所有会话 | false | 接替会话 | 原会话和接替会话都在取证范围。满足时间条件的记录按时间排序，采用最早的一条。 |
| unknown | 接替链不明 | 有落地会话，当前会话不同。链的答案是 unknown，只有新会话结束。 | E-0754-01·找到落地会话 E-0754-04·查接替关系 E-0754-06·关系不明，只查原会话 E-0704-02·无记录，继续等待 | pending | 原会话 | false | 无 | 链不明与链外的取证范围相同，替换标记却不同。没有足够证据认定原会话已被替换。 |
| unbound | 落地记录未点名 | 投递不确定时已导入工作报告，随后绑定标识改变。新会话在报告后结束。 | E-0754-02·缺少落地会话 E-0754-08·绑定标识已变 E-0704-02·无记录，已替换 | session-replaced | 无 | true | 无 | 没有原落地记录，不能向新绑定借用完成证据。该用例的报告已导入，仍不能接受。 |


## 合同定位

- `src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [报告与收尾分别依赖什么](./file-dependencies.md) · [从报告构造控制窗口回调](./runtime-call-flow.md)
