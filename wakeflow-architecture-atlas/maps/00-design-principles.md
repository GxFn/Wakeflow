---
diagramId: "ts-reader-design-principles"
viewType: "recovery"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["reader", "maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "manual-review"
testEvidence: "anchored"
sourcePaths: ["src/application/observation/active-projection-refresh.ts", "src/capabilities/delivery/decide.ts", "src/capabilities/result-review/decide.ts", "src/governance/demand/demand-append.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts", "src/governance/result/target-result-callback.ts", "src/hosts/claude-code/claude-code-host.ts", "src/hosts/codex/codex-host.ts"]
schemaPaths: ["src/contracts/schemas/governance/delivery/delivery-outcome.schema.json", "src/contracts/schemas/governance/demand/demand-event-sourcing-snapshot.schema.json", "src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json", "src/contracts/schemas/governance/result/target-result-v2.schema.json"]
testPaths: ["tests/application/observation/active-projection-facts.test.ts", "tests/capabilities/delivery/decide.test.ts", "tests/capabilities/result-review/completion-after-replace.test.ts", "tests/governance/demand/demand-append.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:7ef5c08040a8ca610b9fbc414bbfb8ce676cb1884c7e44bc69e4509e1e868c23"
---

# 四个设计取舍如何影响一次交付

设计理由可以从具体的失败情形看出来。以下四个问题都能在现有代码和测试中找到不同输入对应的不同处理。

## 1　谁能确认“做完了”

产品窗口最了解自己做过的事，控制窗口掌握整项需求。两者分开后，报告可以提交，接受仍要经过独立检查。即使回调消息丢失，控制窗口也能从已有结果开始评审。换了会话以后，新会话的一次停止不能证明旧报告已经完成。

[完成与回调的两种观察](07-review-rework-completion/callback-trust-and-review.md) · [由谁记录判断](07-review-rework-completion/README.md)

## 2　消息发出去了，为什么还要记结局

许可写明允许发送的内容和目标。宿主调用返回时，消息是否已经到达仍取决于路线。Claude Code 读取目标会话的提示记录，Codex 还支持有摘要的成功发送返回。证据不够时保留“不确定”，这样就能把**没有看见**和**能够确定未发出**分开处理。

[投递判据](06-implementation-delivery-review/runtime-call-flow.md) · [何时可以换代](06-implementation-delivery-review/state-and-recovery.md)

## 3　任务已经提交，但控制窗口没收到答复

如果按最新进度直接拒绝旧修订，已经成功的调用也无法找回自己的回执。Wakeflow 先看这是不是同一次操作，再决定是否需要对当前状态做新判断。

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
  E -->|"E-WHY-05 基线落后"| D
  E -->|"E-WHY-06 基线匹配"| F
```

### 本图术语说明

**幂等键**标识调用者要办的同一件事。**流修订**是事件历史推进到的位置。图画的是追加类命令的准入条件。预览与应用使用另一套计划比较，见[命令外壳](11-kernel/README.md)。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/governance/demand/demand-append.ts#appendDemandCommand` | 查找操作键 | 读取已有键绑定的提交 |
| B | `src/governance/demand/demand-append.ts#appendDemandCommand` | 比较请求内容 | 比较当前和原请求的摘要 |
| C | `src/governance/demand/demand-append.ts#replayCommit` | 重放原提交 | 使用原事件和当前聚合重建答复 |
| D | `src/governance/demand/demand-append.ts#appendDemandCommand` | 拒绝冲突 | 拒绝不同请求或过期修订 |
| E | `src/governance/demand/demand-append.ts#appendDemandCommand` | 核对流修订 | 校验本次基线 |
| F | `src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.ts#executeDemandEventSourcingCommand` | 决策并尝试追加 | 仓储在发布时仍检查流尾 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-WHY-01` | A → B | 键已使用 | 先核对原请求摘要 | `tests/governance/demand/demand-append.test.ts#appendDemandCommand`，已绑定键的确认早于过期修订判断 |
| `E-WHY-02` | B → C | 相同且事件匹配 | 返回已提交的事件和提交身份 | `tests/governance/demand/demand-append.test.ts#appendDemandCommand`，已推进的流仍重放原回执 |
| `E-WHY-03` | B → D | 摘要不同 | 返回idempotency-mismatch | `tests/governance/demand/demand-append.test.ts#appendDemandCommand`，复用键提交异请求被拒 |
| `E-WHY-04` | A → E | 新键 | 打开时读取当前修订 | `tests/governance/demand/demand-append.test.ts#appendDemandCommand`，未传修订时按当前值追加 |
| `E-WHY-05` | E → D | 基线落后 | 返回stream-revision及观察到的修订 | `tests/governance/demand/demand-append.test.ts#appendDemandCommand`，在领域决策之前拒绝 |
| `E-WHY-06` | E → F | 基线匹配 | 决策完成后仍有并发检查 | `tests/governance/demand/demand-append.test.ts#appendDemandCommand`，检查竞争提交与补偿路径 |

## 4　页面过期了，如何知道进度

活动页面为了快速阅读而生成。成功追加后，如果刷新被取消，已经提交的工作仍然存在。读取时可以从有效快照和之后的提交恢复聚合状态，缺少可用快照时可从头重放。是否可以清掉旧页面，取决于这一次是否看全了活动工作。

| 读者看到的现象 | 先查什么 | 对应设计 |
| --- | --- | --- |
| 状态页还显示旧任务 | 活动根与投影检查 | [事实与页面分开](16-observation/projection-recovery.md) |
| 记录证据后进程退出 | 证据日志和匹配提交 | [已提交就继续完成发布](14-evidence/runtime-call-flow.md) |
| 关闭后仍有步骤日志 | 终态事件、归档、认领是否吻合 | [按持久事实收尾](07-review-rework-completion/state-and-recovery.md) |

### 核对依据

- `src/capabilities/result-review/decide.ts#deriveTargetCompletion` 与 `tests/capabilities/result-review/completion-after-replace.test.ts#inspectFixtureReview` 对照新旧会话。
- `src/capabilities/delivery/decide.ts#deriveDeliveryDisposition` 与 `tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition` 对照两种证据来源。
- `src/application/observation/active-projection-refresh.ts#afterMutationRefresh` 与 `tests/application/observation/active-projection-facts.test.ts#afterMutationRefresh` 区分提交前中止和提交后跳过刷新。

[上一篇 · 核心对象](00-core-objects.md) · [进入九层架构](01-overall-architecture/README.md) · [按问题浏览](README.md)
