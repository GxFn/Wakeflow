---
diagramId: "ts-06-state-and-recovery"
viewType: "recovery"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-13"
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
| 原绑定，第 3 代 | 发送前拒绝已提交，窗口仍指向原来的会话，声明可取得。 | **同一信封还可换代一次。** 新许可沿用 `deliveryId` 和提示，使用第 4 代的新声明。换代只签发许可，尚未发送。 | [签发下一代](state-and-recovery.md#E-REARM-04) · [换代后的状态](state-and-recovery.md#E-0651-08) |
| 原绑定，第 4 代 | 这份信封的第 4 代也在发送前被拒。 | **换代在上限处停止。** 返回 `rearm-limit:4`。此时阶段检查允许重新准备，通过其余检查后用新投递标识从第 1 代开始。 | [代数用尽](state-and-recovery.md#E-REARM-01) |
| 目的窗口已换绑 | 第 1 代在发送前被拒后，目的窗口换成了新的绑定。 | **旧信封不能改投新会话。** 复验绑定时报 `binding-changed`，不消耗代数。新准备仍须检查占用。 | [换绑后拒绝](state-and-recovery.md#E-REARM-03) · [新准备的检查](README.md#E-0601-02) |
| 只有发送声明 | 首次记录时未找到匹配提示，宿主路线也不接受发送返回，结果是 `indeterminate`。 | **原声明继续保留。** 此时不能按发送前拒绝换代。补到落地记录可确认送达，收到通过围栏检查的结果也能进入评审。 | [证据不足](state-and-recovery.md#E-0651-01) · [导入工作报告](state-and-recovery.md#E-0651-06) |

`src/capabilities/delivery/decide.ts#deriveRearmBlockers` 先判断阶段，再检查代数。`src/capabilities/delivery/service.ts#decideRearm` 随后复验绑定，才计算下一代。对照 `tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery` 第 105–119 行，旧信封换代被拒，新准备返回另一个投递标识，代数为 1。

## 原信封的换代请求停在哪里

以下只看已经记为发送前拒绝的目标，控制窗口提交一次新的换代请求。假定宿主资产可用、会话未切换、声明无冲突，提交也能正常完成。

```mermaid
flowchart TB
  accTitle: 原信封的换代请求停在哪里
  accDescr: 发送前拒绝后先看当前代数。第四代不能继续换代。前三代还要核对窗口绑定，绑定变化时拒绝复用，绑定一致且其余条件满足才签发下一代。
  AGE["检查当前代数"]
  CAP["拒绝再换代"]
  MATCH["核对绑定标识"]
  CHANGED["拒绝复用旧信封"]
  NEXT["签发下一代许可"]
  AGE -->|"E-REARM-01 已到第 4 代"| CAP
  AGE -->|"E-REARM-02 第 1 至 3 代"| MATCH
  MATCH -->|"E-REARM-03 绑定已变"| CHANGED
  MATCH -->|"E-REARM-04 绑定一致"| NEXT
```

### 本图术语说明

**绑定标识**关联窗口和这次登记的会话。**代数**只在同一投递内递增。图中箭头是换代请求的判定分支。两种拒绝都不会自动创建新信封。另一次准备请求通过检查后才有新的投递标识。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| AGE | `src/capabilities/delivery/decide.ts#deriveRearmBlockers` | 检查当前代数 | 已通过阶段检查，用现有代数与换代次数上限比较 |
| CAP | `src/capabilities/delivery/decide.ts#deriveRearmBlockers` | 拒绝再换代 | 返回 rearm-limit，本次不取声明 |
| MATCH | `src/capabilities/delivery/service.ts#decideRearm` | 核对绑定标识 | 读出信封和当前路线，在核对资产后比较绑定 |
| CHANGED | `src/capabilities/delivery/service.ts#decideRearm` | 拒绝复用旧信封 | 返回 binding-changed，代数不增加 |
| NEXT | `src/capabilities/delivery/service.ts#REARM_DELIVERY_SPEC` | 签发下一代许可 | 新声明和围栏随新代数生效，仍需另行发送 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-REARM-01` | AGE → CAP | 已到第 4 代 | 当前代数超过三次换代的上限，第 4 代不能再产生第 5 代 | `tests/capabilities/delivery/decide.test.ts#deriveRearmBlockers` 第 377–379 行断言 rearm-limit:4 |
| `E-REARM-02` | AGE → MATCH | 第 1 至 3 代 | 代数检查通过后读原信封和本次路线，绑定仍须单独核对 | `tests/capabilities/delivery/decide.test.ts#deriveRearmBlockers` 第 375 行断言第三代不受代数限制，绑定另由服务检查 |
| `E-REARM-03` | MATCH → CHANGED | 绑定已变 | 当前绑定标识不等于信封所记的标识，取声明之前即拒绝 | `tests/capabilities/delivery/service.test.ts#rearm` 第 105–119 行断言换代拒绝，另一次新准备使用新的投递标识 |
| `E-REARM-04` | MATCH → NEXT | 绑定一致 | 其余检查通过后，新声明携带原投递标识和加一后的代数。提交后返回新许可 | `tests/capabilities/delivery/service.test.ts#rearm` 第 660–686 行逐代核对投递标识和提示不变、声明标识改变 |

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

## 推演 · 再次申请发送，哪一种会拿到新的许可？

以下比较目标投递已在发送前被拒之后的一次换代请求。使用新操作键，宿主资产已核实，声明可取得。表中只计这次换代的效果，另一次准备新信封的结果写在说明中。

| 路线 | 推演情境 | 已知条件 | 依次判定 | 换代结果 | 信封身份 | 代数变化 | 新许可 | 最后确认 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| same | 原绑定，第 3 代 | 第 3 代被拒，目标仍是投递准备时的会话。 | E-REARM-02·还可换代 E-REARM-04·按原信封签发 | rearmed | 沿用 deliveryId | 3 → 4 | 已签发 | 保留原来的提示与摘要，取得新的工作声明和围栏。控制窗口还得另行发送。 |
| limit | 原绑定，第 4 代 | 同一信封已经换代三次，第 4 代也在发送前被拒。 | E-REARM-01·到达换代上限 | rearm-limit | 原信封不变 | 4 → 4 | 未签发 | 在核对绑定前就因次数用尽停止。用例中另行准备通过后，换成新的投递标识，从第 1 代开始。 |
| changed | 已换绑，第 1 代 | 第 1 代被拒之后，窗口已换成其他会话。 | E-REARM-02·次数有余 E-REARM-03·旧绑定不符 | binding-changed | 原信封不变 | 1 → 1 | 未签发 | 绑定标识不同，在取得声明前停止。用例中另行准备的新信封绑定到新会话，原信封没有被改投。 |


## 合同定位

- `src/contracts/schemas/governance/delivery/delivery-envelope.schema.json`
- `src/contracts/schemas/governance/delivery/delivery-outcome.schema.json`
- `src/contracts/schemas/governance/delivery/delivery-rearm.schema.json`
- `src/contracts/schemas/governance/demand/delivery-outcome-recorded-event-data-v1.schema.json`
- `src/contracts/schemas/governance/demand/delivery-rearmed-event-data-v1.schema.json`
- `src/contracts/schemas/governance/demand/demand-aggregate-state.schema.json`
- `src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [签发和判定所用的直接依赖](./file-dependencies.md) · [谁证明消息已经落地](./runtime-call-flow.md)
