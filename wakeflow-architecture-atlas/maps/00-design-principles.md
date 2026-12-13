---
diagramId: "ts-reader-design-principles"
viewType: "recovery"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-13"
baselineCommit: "095d1466"
audience: ["reader", "maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "manual-review"
testEvidence: "anchored"
sourcePaths: ["src/application/command/demand-append-tool.ts", "src/application/observation/active-projection-refresh.ts", "src/application/observation/cleared-session-chain-read.ts", "src/application/observation/target-completion-sessions.ts", "src/capabilities/delivery/decide.ts", "src/capabilities/result-review/decide.ts", "src/governance/demand/demand-append.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts", "src/governance/result/target-result-callback.ts", "src/hosts/claude-code/claude-code-host.ts", "src/hosts/codex/codex-host.ts"]
schemaPaths: ["src/contracts/schemas/governance/delivery/delivery-outcome.schema.json", "src/contracts/schemas/governance/demand/demand-event-sourcing-snapshot.schema.json", "src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json", "src/contracts/schemas/governance/result/target-result-v2.schema.json"]
testPaths: ["tests/application/observation/active-projection-facts.test.ts", "tests/application/observation/target-completion-sessions.test.ts", "tests/capabilities/delivery/decide.test.ts", "tests/capabilities/result-review/completion-after-replace.test.ts", "tests/capabilities/tasking/service.test.ts", "tests/governance/demand/demand-append.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:d50cb4991e9e8baf22097a6a89d4300afe4d96418b0a120a859647ee279ef9e5"
---

# 四个设计取舍如何影响一次交付

回到 Alpha 的任务。消息已经发出，产品窗口提交了报告，控制窗口却没有收到答复。**哪一步已经生效，哪一步还缺证据？** 下面每次只改变一个条件，看结论如何变化。各分支来自实现和测试，双产品实验只走其中的成功路径。

## 1　同样说发送成功，为什么结论不同

以下四种情况都假定首次记录结局，目标会话记录已读全，控制窗口没有显式处置旧结局。服务从[信封首次准备时间](06-implementation-delivery-review/runtime-call-flow.md#三个时间字段各管一件事)起查找匹配的提示。换代不会把查询起点推迟到新许可签发时。没有匹配时，才看发送尝试和宿主接受的证据。

| 对照情境 | 已知事实 | 可以确定什么 | 继续查证 |
| --- | --- | --- | --- |
| 只有发送返回 | Claude Code 返回发送成功，有返回摘要，但目标会话中没有匹配的提示记录。 | **落地仍不确定。** 两条 Claude Code 路线都不把发送返回当作送达证明。此时也不能断定消息未发出。 | [证据不足时的处置](06-implementation-delivery-review/runtime-call-flow.md#E-LAND-06) |
| 改用 Codex | 同样没有匹配的提示记录，Codex 这次发送成功，且有发送返回摘要。 | **投递已送达。** 这条路线接受发送返回作为依据，证据类型为 `host-send-return`。 | [读取返回摘要](06-implementation-delivery-review/runtime-call-flow.md#E-LAND-05) |
| 提示文字变化 | 目标会话的提示摘要对不上，但记录里保留了这次许可的标识。 | **仍能确认送达。** 代码用许可标识认出这次投递，记为 `hook-record-identity`。若另有摘要一致的记录，优先采用它。 | [摘要与许可标识](06-implementation-delivery-review/runtime-call-flow.md#E-LAND-01) |
| 发送前就失败 | 没有匹配的落地记录，宿主调用在触碰目标会话前已失败。 | **这次没有发出。** 工具记录 `rejected-before-send`。结局提交后才允许释放声明。 | [发送前拒绝](06-implementation-delivery-review/runtime-call-flow.md#E-LAND-03) · [换代条件](06-implementation-delivery-review/state-and-recovery.md#发送前被拒还能用原来的信封吗) |

## 2　换了会话，谁能证明原来的工作已结束

假设 Alpha 的报告已经导入，产品窗口随后换了会话。先查这次投递落在哪个会话，再判断新会话和原会话有没有可验证的接替关系。结束记录必须不早于报告时间。

- **旧会话留下了结束记录。** 旧会话的 `stop`、`turn-complete` 或 `session-end` 都能确认完成。控制窗口仍要独立核对报告和证据，再记录决定。
- **新会话与原会话没有接替关系。** 如果只有新会话停下来，这只能说明它结束了自己的一轮。旧报告的完成状态为 `session-replaced`，接受请求被拒。对应测试里，控制窗口记录返工，新会话重新提交并结束后才接受。
- **清空后有可验证的接替链。** 系统从当前会话回查到落地会话，读取链上各会话的记录。链不明时只读落地会话，不能据此认定已替换。详见[完成证据选择图](07-review-rework-completion/callback-trust-and-review.md#换绑后哪些会话的结束记录算数)。

还有一种消息常被混淆。**回调**通知控制窗口有报告可看。回调送达证明的是提醒已到达控制窗口，工作是否完成要看产品窗口一侧的记录。

[对照两边的会话](07-review-rework-completion/callback-trust-and-review.md#E-0704-02) · [由谁记录判断](07-review-rework-completion/README.md)

## 3　规划已经提交，答复却没回来

再往前看一步。规划请求已写进历史，但返回下一步信息时出错。调用方看到的是失败，如果再提交一次，系统怎么认出这件事已经做过？

**幂等键**标识一次操作，**请求摘要**区分内容，**流修订**代表调用方所依据的历史位置。追加命令先查键，再决定是否检查修订。

| 对照情境 | 已知事实 | 可以确定什么 | 继续查证 |
| --- | --- | --- | --- |
| 原样重试 | 同一份工作、同一个键，请求摘要一致，原提交的首个事件也属于当前工具。 | **找回原提交。** 即使历史已推进，提交回执也取自原提交。下一步按本轮取得的进度计算。规划服务测试在提交后制造读取失败，恢复读取后重试，提交数只增加一次。 | [同键重放](00-design-principles.md#E-WHY-02) |
| 同键改内容 | 原键已经对应一条提交，这次传入的请求摘要不同。 | **拒绝复用这个键。** 返回 `idempotency-mismatch`。旧提交保持原样。 | [请求摘要冲突](00-design-principles.md#E-WHY-03) |
| 新键旧修订 | 使用新键，显式给出的修订与当前修订不一致。 | **在业务判断前停止。** 返回 `stream-revision` 和观察到的修订。如果没有传修订，初次检查使用打开工作时的当前值。 | [修订检查](00-design-principles.md#E-WHY-05) |

```mermaid
flowchart TB
  accTitle: 同一个请求重试时会不会多建一个任务
  accDescr: 追加入口先查幂等键。匹配则复用原提交，不匹配则拒绝。新键才检查修订。
  A["查找操作键"]
  B["比较请求内容"]
  C["重放原提交"]
  D["拒绝冲突"]
  E["核对流修订"]
  F["决策并尝试追加"]
  A -->|"E-WHY-01 键已使用"| B
  B -->|"E-WHY-02 相同且事件匹配"| C
  B -->|"E-WHY-03 摘要不同"| D
  A -->|"E-WHY-04 新键"| E
  E -->|"E-WHY-05 修订不符"| D
  E -->|"E-WHY-06 修订匹配"| F
```

### 本图术语说明

**重放**从原提交和事件构造答复。键和摘要都相同但首个事件不属于这个工具时，代码会拒绝并返回 `commit-kind`。图只画追加命令的主要分支。预览与应用使用另一套计划比较，见[命令外壳](11-kernel/README.md)。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/governance/demand/demand-append.ts#appendDemandCommand` | 查找操作键 | 读取已有键绑定的提交 |
| B | `src/governance/demand/demand-append.ts#appendDemandCommand` | 比较请求内容 | 比较当前和原请求的摘要 |
| C | `src/governance/demand/demand-append.ts#replayCommit` | 重放原提交 | 使用原事件和当前聚合重建答复 |
| D | `src/governance/demand/demand-append.ts#appendDemandCommand` | 拒绝冲突 | 拒绝不同请求或不匹配的修订 |
| E | `src/governance/demand/demand-append.ts#appendDemandCommand` | 核对流修订 | 校验本次基线 |
| F | `src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.ts#executeDemandEventSourcingCommand` | 决策并尝试追加 | 仓储在发布时仍检查流尾 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-WHY-01` | A → B | 键已使用 | 先核对原请求摘要 | `tests/governance/demand/demand-append.test.ts#appendDemandCommand`，已绑定键的确认早于过期修订判断 |
| `E-WHY-02` | B → C | 相同且事件匹配 | 返回已提交的事件和提交身份 | `tests/governance/demand/demand-append.test.ts#appendDemandCommand`，已推进的流仍重放原回执 |
| `E-WHY-03` | B → D | 摘要不同 | 返回 idempotency-mismatch | `tests/governance/demand/demand-append.test.ts#appendDemandCommand`，复用键提交异请求被拒 |
| `E-WHY-04` | A → E | 新键 | 打开时读取当前修订 | `tests/governance/demand/demand-append.test.ts#appendDemandCommand`，未传修订时按当前值追加 |
| `E-WHY-05` | E → D | 修订不符 | 返回 stream-revision 及观察到的修订 | `tests/governance/demand/demand-append.test.ts#appendDemandCommand`，在领域决策之前拒绝 |
| `E-WHY-06` | E → F | 修订匹配 | 决策完成后仍有并发检查 | `tests/governance/demand/demand-append.test.ts#appendDemandCommand`，检查竞争提交与补偿路径 |

## 推演 · 重试一次，会不会多出一个任务？

以同一份工作里的实现规划为例。请求已通过外层结构检查。比较的是一次调用对事件流的影响，重放仍可修复投影。新键成功的样例假定没有并发写入。

| 路线 | 推演情境 | 已知条件 | 依次判定 | 调用结果 | 是否进入决策 | 新增提交 | 回执依据 | 最后确认 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| replay | 同键再交 | 原请求已提交，随后事件流又向前推进。操作键、请求摘要和首事件种类都匹配。 | E-WHY-01·找到旧提交 E-WHY-02·重放原回执 | idempotent | 否 | 0 | 原提交与原状态摘要 | 修订已经变化仍能重放。原回执回答当时写了什么，next 依据本轮读到的进度给出。 |
| changed | 沿用键改目标 | 操作键仍绑定原提交，却改变了任务包中的 objective。 | E-WHY-01·找到旧提交 E-WHY-03·拒绝复用 | idempotency-mismatch | 否 | 0 | request-digest | 旧提交不变。即使修订也不匹配，这个分支先返回请求摘要冲突。 |
| stale | 新键带错修订 | 使用新键。请求指定修订 2，打开时实际修订为 1，任务包还有重复的验收锚点。 | E-WHY-04·没有旧提交 E-WHY-05·拒绝过期修订 | concurrency-conflict | 否 | 0 | stream-revision | 先返回观测到的修订 1。此时没有进入规划决策，也不能断定任务包内容已经通过校验。 |
| fresh | 新键首次提交 | 新键、修订匹配、任务包有效，本次追加成功。 | E-WHY-04·没有旧提交 E-WHY-06·执行规划决策 | committed | 是 | 1 | 本次事件与提交 | 目标为 planned，任务包投影已创建。下一步是准备投递，产品窗口还没有收到任务。 |


## 4　页面过期了，如何知道进度

假设 Alpha 已经通过，页面却还显示“等待评审”。记录决定和刷新页面分两步执行。写入成功后才开始刷新，刷新被取消时，已提交的决定仍然生效。

**先查历史，再解释页面。** 有可用的快照时，从快照接着读后面的提交。缺少可用快照时，从头重放。快照缩短读取过程，页面便于人阅读，提交历史保存当时发生了什么。普通加载成功只说明本次读取路径成立。[完整审计](04-governance-event-sourcing/state-and-recovery.md)还会重读快照之前的提交。

| 读者看到的现象 | 先查什么 | 对应设计 |
| --- | --- | --- |
| 状态页还显示旧任务 | 活动根与投影检查 | [事实与页面分开](16-observation/projection-recovery.md) |
| 记录证据后进程退出 | 证据日志和匹配提交 | [已提交就继续完成发布](14-evidence/runtime-call-flow.md) |
| 关闭后仍有步骤日志 | 终态事件、归档、认领是否吻合 | [按持久事实收尾](07-review-rework-completion/state-and-recovery.md) |

### 核对依据

- `src/governance/demand/demand-append.ts#appendDemandCommand` 与 `tests/capabilities/tasking/service.test.ts#planFixtureTargetTask` 对照写入成功、回读失败和原样重试。
- `src/capabilities/result-review/decide.ts#deriveTargetCompletion` 与 `tests/capabilities/result-review/completion-after-replace.test.ts#inspectFixtureReview` 对照新旧会话。
- `src/capabilities/delivery/decide.ts#deriveDeliveryDisposition` 与 `tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition` 对照两种证据来源。
- `src/application/observation/active-projection-refresh.ts#afterMutationRefresh` 与 `tests/application/observation/active-projection-facts.test.ts#afterMutationRefresh` 区分提交前中止和提交后跳过刷新。

[上一篇 · 核心对象](00-core-objects.md) · [从现象找到负责的代码](01-overall-architecture/README.md) · [按问题浏览](README.md)
