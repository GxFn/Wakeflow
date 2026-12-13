---
diagramId: "ts-06-file-dependencies"
viewType: "file-dependency"
truthKind: "current-code"
reviewDepth: "L3"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/delivery/decide.ts", "src/capabilities/delivery/service.ts", "src/governance/delivery/work-claims.ts", "src/kernel/prompt-digest.ts"]
schemaPaths: ["src/contracts/schemas/governance/delivery/delivery-envelope.schema.json", "src/contracts/schemas/governance/delivery/delivery-outcome.schema.json", "src/contracts/schemas/governance/delivery/delivery-rearm.schema.json"]
testPaths: ["tests/capabilities/delivery/claim-after-committed-outcome.test.ts", "tests/capabilities/delivery/decide.test.ts", "tests/capabilities/delivery/service.test.ts"]
refreshTriggers: ["src/contracts/vocabulary/wakeflow-target-phases.ts"]
sourceFingerprint: "sha256:cf83d634b3d9ad125e67f061b274dff4d7064b89991a4d8f82279aa5cac00ba4"
---

# 签发和判定所用的直接依赖

哪部分代码决定“已经送达”？投递服务 `delivery/service.ts` 读取当前绑定和会话记录，再交给 `delivery/decide.ts` 判断。后者使用 `prompt-digest.ts` 匹配提示。窗口占用与释放则由服务直接引用 `work-claims.ts`。

```mermaid
flowchart TB
  accTitle: 签发和判定所用的直接依赖
  accDescr: 服务负责读取和写入，纯决定只接收已经筛选的候选记录。
  subgraph ROOTS["读写事实"]
    A["[源码] A 准备命令 · service.ts"]
  end
  subgraph DOMAIN["工作声明与投递规则"]
    W["[源码] W 窗口占用 · work-claims.ts"]
    J["[源码] J 派生处置 · decide.ts"]
  end
  subgraph SHARED["提示匹配"]
    M["[源码] M 匹配许可 · prompt-digest.ts"]
  end
  A -->|"E-0602-01 导入值与类型"| W
  A -->|"E-0602-02 导入值与类型"| J
  J -->|"E-0602-03 导入值"| M
```

### 本图术语说明

服务负责读取和写入，纯决定只接收已经筛选的候选记录。决定函数的输入同时包含传输能力、尝试状态与当前阶段。提示匹配器只比对提示摘要和许可标识，不能自行选择目标会话或时间下界。

图中只保留这条路径涉及的直接引用。图上的**值**包括函数、类和常量，**类型**只参与编译检查。文件箭头不表示调用次序。表中列出导入成员，测试列标明相邻行为的断言。 [完整静态引用](../../plans/review-2026-12-12-1.4.12/import-graph.json)

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/delivery/service.ts#decidePrepare` | 准备命令 | 检查任务、绑定、宿主资产与窗口切换 |
| W | `src/governance/delivery/work-claims.ts#takeWorkClaim` | 窗口占用 | 建立对应代际的工作声明 |
| J | `src/capabilities/delivery/decide.ts#deriveDeliveryDisposition` | 派生处置 | 返回处置与证据种类或拒绝原因 |
| M | `src/kernel/prompt-digest.ts#findPromptLanding` | 匹配许可 | 摘要命中优先，否则找包含本许可标识的记录 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0602-01` | A → W | 导入值与类型 | 服务检查窗口上是谁的声明，区分申请、精确释放与仅在仍持有时释放。值　`createWorkClaim`、`deriveWorkClaimId`、`inspectWorkClaim`、`MAXIMUM_WORK_CLAIM_GENERATION`、`releaseWorkClaim`、`releaseWorkClaimIfHeld`、`takeWorkClaim`。类型　`WorkClaim` | 间接覆盖：`tests/capabilities/delivery/claim-after-committed-outcome.test.ts#inspectWorkClaim`，观察提交后取消、遗留声明接管和落地后仍被持有 |
| `E-0602-02` | A → J | 导入值与类型 | 准备、记结局和换代共用决定模块，各自读取不同的规则。值　`deriveClaimBlocker`、`deriveDeliveryDisposition`、`derivePrepareBlockers`、`deriveRearmBlockers`、`landingSilenceExceeded`。类型　`HookLandingRecord` | 间接覆盖：`tests/capabilities/delivery/service.test.ts#recordFixtureDeliveryOutcome`，经记录工具验证围栏、首次准备下界、变形提示和发送返回 |
| `E-0602-03` | J → M | 导入值 | 自动匹配先查完整摘要，再查包含本许可标识的记录。值　`findPromptLanding` | `tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`，比较摘要、许可身份、发送前失败与显式解决 |

## 合同定位

- `src/contracts/schemas/governance/delivery/delivery-envelope.schema.json`
- `src/contracts/schemas/governance/delivery/delivery-outcome.schema.json`
- `src/contracts/schemas/governance/delivery/delivery-rearm.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [谁证明消息已经落地](./runtime-call-flow.md)
