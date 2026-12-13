---
diagramId: "ts-06-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["reader", "maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/application/command/demand-append-tool.ts", "src/capabilities/delivery/decide.ts", "src/capabilities/delivery/prompt.ts", "src/capabilities/delivery/service.ts", "src/capabilities/result-review/service.ts", "src/governance/delivery/work-claims.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-prepare-delivery-result.schema.json", "src/contracts/schemas/governance/delivery/delivery-envelope.schema.json"]
testPaths: ["tests/capabilities/delivery/claim-after-committed-outcome.test.ts", "tests/capabilities/delivery/decide.test.ts", "tests/capabilities/delivery/host-assets.test.ts", "tests/capabilities/delivery/prepare-claim-race.test.ts", "tests/capabilities/delivery/service.test.ts"]
refreshTriggers: ["src/contracts/vocabulary/wakeflow-target-phases.ts"]
sourceFingerprint: "sha256:8444485fe4521696b74f00e96cfdb8b4d99ef1c54e1719339a66a053223ec06e"
---

# 有了任务包，消息就发出去了吗

还没有。规划只固定任务内容。控制窗口请求准备投递时，Wakeflow 先核对目标和执行位置，再为这次投递占用窗口。**只有准备事件提交后，控制窗口才拿到可供发送的许可。**

例如 Alpha 的窗口正在处理上一次工作。再准备一份新任务时，即使目录和任务包都正确，已有的工作声明仍会挡住冲突的请求。

| 交给谁 | 记录 | 用来防止什么 |
| --- | --- | --- |
| 目标窗口 | 任务包和投递提示 | 把别的任务、仓库或验收要求混入本次工作 |
| 发送的智能体 | 许可中的消息与目标绑定 | 在未取得本次许可时把计划当成发送事实 |
| 结局和报告的接收方 | 投递标识、声明摘要及代际关系，合称围栏 | 把无关窗口或已失效工作的回报写进当前目标 |

## 准备阶段做哪些检查

两次准备几乎同时开始。第一个请求已经取得声明，但还没有提交。Wakeflow 怎样避免把别人的工作当作遗留物清掉？关键是把**算出本次声明**和**替换旧声明**分开。下面跟踪准备命令和提交回调各自调用的函数。

```mermaid
flowchart TB
  accTitle: 有了任务包，消息就发出去了吗
  accDescr: 首次准备先判断阶段和依赖，再计算声明，最后把提示和路线固定在信封中。存在待回收声明时不提前替换文件。
  A["准备命令"]
  B["① 核对目标阶段"]
  C["② 计算或取得声明"]
  W["写入声明"]
  E["③ 构造投递信封"]
  A -->|"E-0601-01 校验"| B
  A -->|"E-0601-02 检查占用"| C
  C -->|"E-0601-03 无待回收项"| W
  A -->|"E-0601-04 冻结内容"| E
```

### 本图术语说明

**声明**记录谁占用窗口。**围栏**包含声明标识、摘要等字段。普通申请先写入声明并重读绑定摘要。遇到可以回收的旧声明时，先在内存算出新声明，提交前不替换旧文件。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/delivery/service.ts#decidePrepare` | 准备命令 | 检查任务、绑定、宿主资产与窗口切换 |
| B | `src/capabilities/delivery/decide.ts#derivePrepareBlockers` | 核对目标阶段 | 先查未接受依赖再按阶段判定 |
| C | `src/capabilities/delivery/service.ts#takeClaim` | 计算或取得声明 | 按窗口与目标辨认现有持有者 |
| W | `src/governance/delivery/work-claims.ts#takeWorkClaim` | 写入声明 | 建立对应代际的工作声明 |
| E | `src/capabilities/delivery/service.ts#createEnvelope` | 构造投递信封 | 冻结任务入口、路线、提示及围栏 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0601-01` | A → B | 校验 | 有未接受的依赖时优先列出 dependency-pending，之后才看阶段和升级条件 | 间接覆盖：`tests/capabilities/delivery/decide.test.ts#derivePrepareBlockers`，对比阶段、待回答目标和依赖 |
| `E-0601-02` | A → C | 检查占用 | 宿主资产和会话切换检查在取声明之前。新建声明会登记失败清理动作 | 间接覆盖：`tests/capabilities/delivery/host-assets.test.ts#PREPARE_DELIVERY_TOOL`，资产漂移、会话切换时拒绝交出许可 |
| `E-0601-03` | C → W | 无待回收项 | 申请后复读绑定摘要，发生变化时仅释放本次新建的声明 | 间接覆盖：`tests/capabilities/delivery/claim-after-committed-outcome.test.ts#inspectWorkClaim`，观察提交后取消、遗留声明接管和落地后仍被持有 |
| `E-0601-04` | A → E | 冻结内容 | 用任务、路线、已计算的声明和提示构造信封，准备时的代际为 1 | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，规划夹具验证许可、重放及换绑后重新准备 |

## 两个请求同时准备同一目标

假定 A、B 用**不同幂等键**从同一修订开始。A 已在窗口留下声明，但准备事件还没写入历史。B 从自己加载的目标清单找不到 A 的投递。此时 B 只计算新声明，先留着 A 的文件。

| 谁先提交 | 提交之后发生什么 | 最终持有者 |
| --- | --- | --- |
| A 先 | B 的预期修订不再匹配。B 没有新建磁盘声明，失败路径不会删除 A 的声明 | A |
| B 先 | B 的提交确定了新的围栏，随后精确替换 A 的声明。A 的失败清理只针对 A 自己的声明 | B |

这是 `tests/capabilities/delivery/prepare-claim-race.test.ts#gateAppends` 控制的两种交错。普通的跨 Demand 占用会阻塞。同一 Demand 内，已提交结局授权释放且围栏仍相符的遗留声明也能进入延后回收分支。详见 `src/capabilities/delivery/decide.ts#deriveClaimBlocker`。

## 同一个许可，首次返回和重放走哪条路径

```mermaid
flowchart LR
  accTitle: 首次提交与重放如何交出投递许可
  accDescr: 规格在新请求上调用准备函数并在提交后延后回收。重放重建许可。两条路径都生成提示文件。
    P["投递规格"]
    A["准备命令"]
    H["延后回收"]
    W["写入声明"]
    R["重建原许可"]
    T["生成提示文件"]
  P -->|"E-0601-09 新请求"| A
  P -->|"E-0601-05 新提交"| H
  H -->|"E-0601-06 再申请"| W
  P -->|"E-0601-07 重放"| R
  P -->|"E-0601-08 收尾"| T
```

### 本图术语说明

**规格**指传给追加框架的业务回调。新请求调用 `decide`，提交后才执行 `committed`。同键重放转到 `replay`，不会重新申请窗口声明。两条路径成功后都执行 `settle` 生成提示文件。回调调度见 `src/application/command/demand-append-tool.ts#defineDemandAppendTool`。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| P | `src/capabilities/delivery/service.ts#PREPARE_DELIVERY_SPEC` | 投递规格 | 登记 decide、committed、replay 和 settle 回调 |
| A | `src/capabilities/delivery/service.ts#decidePrepare` | 准备命令 | 检查任务、绑定、宿主资产与窗口切换 |
| H | `src/capabilities/delivery/service.ts#settleClaim` | 延后回收 | 若有待回收声明，释放旧声明并取得本次声明 |
| W | `src/governance/delivery/work-claims.ts#takeWorkClaim` | 写入声明 | 建立对应代际的工作声明 |
| R | `src/capabilities/delivery/service.ts#replayPermit` | 重建原许可 | 复核现在的路由，围栏取原签发事件 |
| T | `src/capabilities/delivery/service.ts#materializedPermit` | 生成提示文件 | 以投递标识和已冻结提示准备文件 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0601-09` | P → A | 新请求 | 追加入口未命中旧提交且修订匹配，才执行 decide 回调 | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，首次得到第一代，原样重放沿用投递标识和声明摘要 |
| `E-0601-05` | P → H | 新提交 | committed 先调用 settleClaim，只有延后回收时才触碰旧声明 | 间接覆盖：`tests/capabilities/delivery/prepare-claim-race.test.ts#gateAppends`，在仓储追加前暂停，分别让两个竞争请求先提交 |
| `E-0601-06` | H → W | 再申请 | 精确释放旧声明，原持有者已回滚的 claim-absent 可以继续，然后申请本次声明 | 间接覆盖：`tests/capabilities/delivery/prepare-claim-race.test.ts#inspectWorkClaim`，核对提交前仍是旧声明，提交后窗口属于成功的一方 |
| `E-0601-07` | P → R | 重放 | 重读绑定，复核资产与会话切换，沿用原签发时刻及围栏 | 间接覆盖：`tests/capabilities/delivery/host-assets.test.ts#PREPARE_DELIVERY_TOOL`，替换绑定后重放旧准备被拒为 binding-changed |
| `E-0601-08` | P → T | 收尾 | settle 调用提示文件生成逻辑，许可返回相对路径 promptRef | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，读取提示文件逐字对比许可内容 |

**同一个键并不保证旧许可一定能交回。** 重放仍要检查当前绑定、宿主资产和会话切换。绑定标识已变时返回 `binding-changed`。因此可以保留第一次提交的历史，同时不把旧提示交给新会话。见 `tests/capabilities/delivery/host-assets.test.ts#PREPARE_DELIVERY_TOOL`。

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-prepare-delivery-result.schema.json`
- `src/contracts/schemas/governance/delivery/delivery-envelope.schema.json`

## 发送之后读哪一页

控制窗口执行宿主发送，随后记录尝试。工具会把“接收到什么证据”和“能否再发送”分开回答。

- [什么证据足以证明落地](runtime-call-flow.md)说明三种结局和两个宿主的差别。
- [目标阶段怎样变化](state-and-recovery.md)说明何时可以补证、换代或重新准备。
- [如何知道目标已完成](../07-review-rework-completion/callback-trust-and-review.md)说明目标的完成记录和唤醒控制窗口的回调。

[图谱目录](../README.md) · [签发和判定所用的直接依赖](./file-dependencies.md) · [谁证明消息已经落地](./runtime-call-flow.md) · [发送前拒绝后的两条路径](./state-and-recovery.md) · [任务规划](../05-tasking-slice/README.md) · [评审与生命周期](../07-review-rework-completion/README.md) · [公共入口与宿主](../09-public-mcp-host-seams/README.md) · [执行端点](../12-endpoint/README.md)
