---
diagramId: "ts-06-state-and-recovery"
viewType: "recovery"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/delivery/decide.ts", "src/capabilities/delivery/service.ts", "src/capabilities/result-review/service.ts", "src/governance/delivery/delivery-outcome.ts", "src/governance/delivery/delivery-rearm.ts", "src/governance/demand/model/demand-aggregate-state-delivery.ts", "src/governance/demand/model/demand-aggregate-state-result.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-target-result-import-request.schema.json", "src/contracts/schemas/governance/delivery/delivery-envelope.schema.json", "src/contracts/schemas/governance/delivery/delivery-outcome.schema.json", "src/contracts/schemas/governance/delivery/delivery-rearm.schema.json", "src/contracts/schemas/governance/demand/delivery-outcome-recorded-event-data-v1.schema.json", "src/contracts/schemas/governance/demand/delivery-rearmed-event-data-v1.schema.json", "src/contracts/schemas/governance/demand/demand-aggregate-state.schema.json", "src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json", "src/contracts/schemas/governance/result/target-result-v2.schema.json"]
testPaths: ["tests/capabilities/delivery/claim-after-committed-outcome.test.ts", "tests/capabilities/delivery/decide.test.ts", "tests/capabilities/delivery/service.test.ts", "tests/capabilities/result-review/completion-after-replace.test.ts", "tests/capabilities/result-review/service-import-and-callback.test.ts", "tests/governance/demand/demand-aggregate-state.test.ts"]
refreshTriggers: ["src/contracts/vocabulary/wakeflow-target-phases.ts"]
sourceFingerprint: "sha256:374b0a64ca7fb5b553ca08699eefdf6ddbfc1c04257138801e8831756f78a732"
---

# 发送前拒绝后的两条路径

投递的三种结局中，只有发送前拒绝授权释放声明。接下来可以沿用信封换代，或在阶段条件满足时重新准备。两种选择对投递标识和声明的处理不同。

**换代**沿用同一封提示，更新代数与工作声明。**换绑**改变窗口所指的实际会话。旧信封与新绑定不符时，换代被拒。重新准备也要重新检查占用，不能仅凭会话变化夺走仍在进行的工作。

```mermaid
flowchart TB
  accTitle: 发送前拒绝后的两条路径
  accDescr: 只有发送前拒绝授权释放，提交后才清理声明。
    X["提交后结算"]
    F["按围栏释放"]
    Y["换代"]
    Q["换代条件"]
    C["取得声明"]
    V["回调重发"]
  X -->|"E-0604-01 释放"| F
  Y -->|"E-0604-02 查阶段"| Q
  Y -->|"E-0604-03 重新取声明"| C
  Y -->|"E-0604-04 分流回调"| V
```

### 本图术语说明

换代生成新声明和围栏，沿用提示及首次准备时间。换绑后旧信封不能换代，阶段表允许的重新准备仍须通过占用检查。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| X | `src/capabilities/delivery/service.ts#committedOutcome` | 提交后结算 | 按结局决定是否释放 |
| F | `src/capabilities/delivery/service.ts#releaseClaimFor` | 按围栏释放 | 只释放仍由本次投递持有的声明 |
| Y | `src/capabilities/delivery/service.ts#decideRearm` | 换代 | 旧绑定与当前一致才允许复用目标信封 |
| Q | `src/capabilities/delivery/decide.ts#deriveRearmBlockers` | 换代条件 | 发送前拒绝且未达末代 |
| C | `src/capabilities/delivery/service.ts#takeClaim` | 取得声明 | 按窗口与目标辨认现有持有者 |
| V | `src/capabilities/delivery/service.ts#decideCallbackReissue` | 回调重发 | 从结果与控制窗口记录判定可否重发 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0604-01` | X → F | 释放 | 拒绝结局提交后按原围栏清理，缺席或已经易主均保留现状 | 间接覆盖：`tests/capabilities/delivery/claim-after-committed-outcome.test.ts#inspectWorkClaim`，观察提交后取消、遗留声明接管和落地后仍被持有 |
| `E-0604-02` | Y → Q | 查阶段 | 目标投递的现有代数不得超过三，至多产生第四代 | `tests/capabilities/delivery/decide.test.ts#deriveRearmBlockers`，验证阶段与换代上限 |
| `E-0604-03` | Y → C | 重新取声明 | 换代复验资产与原绑定，已提交释放授权可用来结算遗留声明 | 间接覆盖：`tests/capabilities/delivery/claim-after-committed-outcome.test.ts#inspectWorkClaim`，观察提交后取消、遗留声明接管和落地后仍被持有 |
| `E-0604-04` | Y → V | 分流回调 | 命中回调标识时先行转到结果回调路径 | 间接覆盖：`tests/capabilities/result-review/service-import-and-callback.test.ts#rearmCallback`，经回调标识重发，验证静默期、相同键和第四代上限 |

## 发送前被拒，还能用原来的信封吗

Alpha 的第一次投递在发送前被拒。接下来能否复用提示，取决于**这份信封已经用到第几代、目的窗口还是不是原绑定**。下面只比较目标投递，假设依赖已满足、宿主资产已核对，回调重发走另一条路径。

| 对照情境 | 已知事实 | 可以确定什么 | 继续查证 |
| --- | --- | --- | --- |
| 原绑定，第 3 代 | 发送前拒绝已提交，窗口仍指向原来的会话，声明可取得。 | **同一信封还可换代一次。** 新许可沿用 `deliveryId` 和提示，使用第 4 代的新声明。换代只签发许可，尚未发送。 | [换代后的状态](state-and-recovery.md#E-0651-08) |
| 原绑定，第 4 代 | 这份信封的第 4 代也在发送前被拒。 | **换代在上限处停止。** 返回 `rearm-limit:4`。此时阶段检查允许重新准备，通过其余检查后用新投递标识从第 1 代开始。 | [检查代数上限](state-and-recovery.md#E-0604-02) |
| 目的窗口已换绑 | 第 1 代在发送前被拒后，目的窗口换成了新的绑定。 | **旧信封不能改投新会话。** 复验绑定时报 `binding-changed`，不消耗代数。新准备仍须检查占用。 | [重新取声明前的复验](state-and-recovery.md#E-0604-03) · [新准备的检查](README.md#E-0601-02) |
| 只有发送声明 | 首次记录时未找到匹配提示，宿主路线也不接受发送返回，结果是 `indeterminate`。 | **原声明继续保留。** 此时不能按发送前拒绝换代。补到落地记录可确认送达，收到通过围栏检查的结果也能进入评审。 | [证据不足](state-and-recovery.md#E-0651-01) · [导入工作报告](state-and-recovery.md#E-0651-06) |

`src/capabilities/delivery/decide.ts#deriveRearmBlockers` 先判断阶段，再检查代数。`src/capabilities/delivery/service.ts#decideRearm` 随后复验绑定，才计算下一代。对照 `tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery` 第 105–119 行，旧信封换代被拒，新准备返回另一个投递标识，代数为 1。

## 同一份提示，为什么两个入口接受不同的摘要

假定第一代在发送前失败，第二代已经送达。换代保留 `deliveryId` 和提示原文，换掉代数和声明。原文中仍是第一代的声明摘要。

| 消费者 | 拿第一代摘要来做什么 | 判定依据 |
| --- | --- | --- |
| 记录本代投递结局 | 拒绝 `fence-mismatch` | `assertOutcomeRecordable` 先比当前围栏，随后才判断阶段 |
| 导入同一投递的工作报告 | 可以通过围栏检查 | 当前摘要不符时，`assertEarlierGenerationFence` 查**同一投递**的历史结局。陌生摘要仍被拒 |
| 构造持久结果 | 写入第二代的围栏 | `buildResult` 从当前投递取代数、声明和结局摘要，不会把报告带来的早期摘要写回当前围栏 |

对照 `src/capabilities/delivery/service.ts#assertOutcomeRecordable`、`src/capabilities/result-review/service.ts#assertEarlierGenerationFence` 和 `src/capabilities/result-review/service.ts#buildResult`。测试 `tests/capabilities/result-review/service-import-and-callback.test.ts#importFixtureImplementationResult` 先提交陌生摘要，再提交第一代摘要，核对落账结果使用第二代围栏。

## 实现目标的投递阶段

不确定之后可以补出确定结局，也可凭有效围栏导入结果。记录结果后才进入评审。

```mermaid
stateDiagram-v2
  accTitle: 实现目标的投递阶段
  accDescr: 以实现目标为例。发送前拒绝可换代，不确定结局可补证或按有效围栏导入报告，已落地仍需目标回报。
  direction TB
  state "已准备" as SP
  state "不确定" as SI
  state "已落地" as SA
  state "发送前拒绝" as SJ
  state "已报告" as SR
  state "换代后准备" as SN
  SP --> SI: E-0651-01 证据不足
  SP --> SA: E-0651-02 证据成立
  SP --> SJ: E-0651-03 发送前拒绝
  SI --> SA: E-0651-04 补证
  SI --> SJ: E-0651-05 显式解决
  SI --> SR: E-0651-06 导入
  SA --> SR: E-0651-07 导入
  SJ --> SN: E-0651-08 换代
```

### 本图术语说明

本图只列实现目标的主要转换。“换代后准备”与“已准备”对应同一个阶段。首次为第 1 代，同一信封至多换代三次。换绑或换代次数耗尽后，新准备会使用新的投递身份并从第 1 代开始。仍有依赖或声明占用时，阶段允许也不能直接签发。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| SP | `src/governance/demand/model/demand-aggregate-state-delivery.ts#prepareDeliveryInDemandAggregateState` | 已准备 | delivery-prepared 绑定当前信封 |
| SI | `src/governance/demand/model/demand-aggregate-state-delivery.ts#recordDeliveryOutcomeInDemandAggregateState` | 不确定 | host-effect-indeterminate 保留声明 |
| SA | `src/governance/demand/model/demand-aggregate-state-delivery.ts#recordDeliveryOutcomeInDemandAggregateState` | 已落地 | host-effect-accepted 仍待结果 |
| SJ | `src/governance/demand/model/demand-aggregate-state-delivery.ts#recordDeliveryOutcomeInDemandAggregateState` | 发送前拒绝 | host-effect-rejected 允许释放 |
| SR | `src/governance/demand/model/demand-aggregate-state-result.ts#recordTargetResultInDemandAggregateState` | 已报告 | result-reported 等待评审 |
| SN | `src/governance/demand/model/demand-aggregate-state-delivery.ts#rearmDeliveryInDemandAggregateState` | 换代后准备 | delivery-prepared 代数加一 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0651-01` | SP → SI | 证据不足 | 结局为 indeterminate | `tests/governance/demand/demand-aggregate-state.test.ts#recordDeliveryOutcomeInDemandAggregateState`，核对三种阶段及禁止再次记不确定 |
| `E-0651-02` | SP → SA | 证据成立 | 结局为 accepted | `tests/governance/demand/demand-aggregate-state.test.ts#recordDeliveryOutcomeInDemandAggregateState`，核对三种阶段及禁止再次记不确定 |
| `E-0651-03` | SP → SJ | 发送前拒绝 | 结局为 rejected-before-send | `tests/governance/demand/demand-aggregate-state.test.ts#recordDeliveryOutcomeInDemandAggregateState`，核对三种阶段及禁止再次记不确定 |
| `E-0651-04` | SI → SA | 补证 | 落地记录或有效显式解决 | 间接覆盖：`tests/capabilities/delivery/service.test.ts#recordFixtureDeliveryOutcome`，以落地补证与显式解决收敛不确定结局 |
| `E-0651-05` | SI → SJ | 显式解决 | 不能再用普通失败陈述改写不确定 | 间接覆盖：`tests/capabilities/delivery/service.test.ts#recordFixtureDeliveryOutcome`，以落地补证与显式解决收敛不确定结局 |
| `E-0651-06` | SI → SR | 导入 | 结果关系与围栏通过，原结局仍保留在历史里 | 间接覆盖：`tests/capabilities/result-review/completion-after-replace.test.ts#importFixtureImplementationResult`，经不确定结局后的导入检查完成来源 |
| `E-0651-07` | SA → SR | 导入 | 已落地后不能再记发送结局 | `tests/governance/demand/demand-aggregate-state.test.ts#recordTargetResultInDemandAggregateState`，从落地状态归约到结果报告 |
| `E-0651-08` | SJ → SN | 换代 | 同一信封更新当前代际与围栏 | `tests/governance/demand/demand-aggregate-state.test.ts#rearmDeliveryInDemandAggregateState`，比较新围栏和不变的投递身份 |

## 合同定位

- `src/contracts/schemas/governance/delivery/delivery-envelope.schema.json`
- `src/contracts/schemas/governance/delivery/delivery-outcome.schema.json`
- `src/contracts/schemas/governance/delivery/delivery-rearm.schema.json`
- `src/contracts/schemas/governance/demand/delivery-outcome-recorded-event-data-v1.schema.json`
- `src/contracts/schemas/governance/demand/delivery-rearmed-event-data-v1.schema.json`
- `src/contracts/schemas/governance/demand/demand-aggregate-state.schema.json`
- `src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [签发和判定所用的直接依赖](./file-dependencies.md) · [谁证明消息已经落地](./runtime-call-flow.md)
