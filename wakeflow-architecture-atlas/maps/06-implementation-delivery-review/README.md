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
sourcePaths: ["src/capabilities/delivery/decide.ts", "src/capabilities/delivery/prompt.ts", "src/capabilities/delivery/service.ts", "src/capabilities/result-review/service.ts", "src/governance/delivery/work-claims.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-prepare-delivery-result.schema.json", "src/contracts/schemas/governance/delivery/delivery-envelope.schema.json"]
testPaths: ["tests/capabilities/delivery/claim-after-committed-outcome.test.ts", "tests/capabilities/delivery/service.test.ts"]
refreshTriggers: ["src/contracts/vocabulary/wakeflow-target-phases.ts"]
sourceFingerprint: "sha256:51ddba3fc2d5d24de7834428ef37e60376c21a3d6e2a83aa10baa1f05dd10914"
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

图中几条线是准备命令调用的检查与构造步骤。检查依赖要早于取得声明，构造信封需要已取得的声明。

```mermaid
flowchart TB
  accTitle: 有了任务包，消息就发出去了吗
  accDescr: 准备先看目标是否可做，再校验窗口与声明。
  subgraph G0["① 检查可否开始"]
    A["准备命令"]
    B["核对目标阶段"]
  end
  subgraph G1["② 占用目标窗口"]
    C["取得声明"]
    W["窗口占用"]
  end
  subgraph G2["③ 固定发送内容"]
    E["[计划]投递信封"]
    P["提交后交出许可"]
  end
  A -->|"E-0601-01 检查阶段与依赖"| B
  A -->|"E-0601-02 检查窗口占用"| C
  C -->|"E-0601-03 申请"| W
  A -->|"E-0601-04 冻结"| E
  E -->|"E-0601-05 随事件提交"| P
```

### 本图术语说明

声明约束窗口上由谁工作，围栏用于核对导入或结局是否属于本次投递。deliveryId 同时用于匹配落地记录。已落地与业务接受分别由结局和评审事件表达。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/delivery/service.ts#decidePrepare` | 准备命令 | 检查任务、绑定、宿主资产与窗口切换 |
| B | `src/capabilities/delivery/decide.ts#derivePrepareBlockers` | 核对目标阶段 | 先查未接受依赖再按阶段判定 |
| C | `src/capabilities/delivery/service.ts#takeClaim` | 取得声明 | 按窗口与目标辨认现有持有者 |
| W | `src/governance/delivery/work-claims.ts#takeWorkClaim` | 窗口占用 | 建立对应代际的工作声明 |
| E | `src/capabilities/delivery/service.ts#createEnvelope` | 【计划】投递信封 | 冻结任务入口、路线、提示及围栏 |
| P | `src/capabilities/delivery/service.ts#PREPARE_DELIVERY_SPEC` | 提交后交出许可 | 在 committed 结算声明并生成可交付许可 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0601-01` | A → B | 检查阶段与依赖 | 依赖尚未接受时逐项列出 dependency-pending | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，规划夹具验证许可、重放及换绑后重新准备 |
| `E-0601-02` | A → C | 检查窗口占用 | 宿主资产和会话切换检查通过后取得声明，新增声明注册失败清理 | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，规划夹具验证许可、重放及换绑后重新准备 |
| `E-0601-03` | C → W | 申请 | 使用工作区根、窗口、目标与围栏核对占用 | 间接覆盖：`tests/capabilities/delivery/claim-after-committed-outcome.test.ts#inspectWorkClaim`，观察提交后取消、遗留声明接管和落地后仍被持有 |
| `E-0601-04` | A → E | 冻结 | 内容包含 claimDigest、路线与可移植提示 | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，规划夹具验证许可、重放及换绑后重新准备 |
| `E-0601-05` | E → P | 随事件提交 | 新提交先 settleClaim，再签发第一代许可，重放走 replayPermit | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，规划夹具验证许可、重放及换绑后重新准备 |

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-prepare-delivery-result.schema.json`
- `src/contracts/schemas/governance/delivery/delivery-envelope.schema.json`

## 发送之后读哪一页

控制窗口执行宿主发送，随后记录尝试。工具会把“接收到什么证据”和“能否再发送”分开回答。

- [什么证据足以证明落地](runtime-call-flow.md)说明三种结局和两个宿主的差别。
- [目标阶段怎样变化](state-and-recovery.md)说明何时可以补证、换代或重新准备。
- [如何知道目标已完成](../07-review-rework-completion/callback-trust-and-review.md)说明目标的完成记录和唤醒控制窗口的回调。

[图谱目录](../README.md) · [签发和判定所用的直接依赖](./file-dependencies.md) · [谁证明消息已经落地](./runtime-call-flow.md) · [发送前拒绝后的两条路径](./state-and-recovery.md) · [任务规划](../05-tasking-slice/README.md) · [评审与生命周期](../07-review-rework-completion/README.md) · [公共入口与宿主](../09-public-mcp-host-seams/README.md) · [执行端点](../12-endpoint/README.md)
