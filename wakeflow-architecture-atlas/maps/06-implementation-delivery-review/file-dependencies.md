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

服务接入工作声明，纯决策从内核取得提示匹配器。

```mermaid
flowchart TB
  accTitle: 签发和判定所用的直接依赖
  accDescr: 服务接入工作声明，纯决策从内核取得提示匹配器。
  subgraph G0["共享源码"]
    A["[源码] A 准备命令 · service.ts"]
    W["[源码] W 窗口占用 · work-claims.ts"]
    J["[源码] J 派生处置 · decide.ts"]
    M["[源码] M 匹配许可 · prompt-digest.ts"]
  end
  A -->|"E-0602-01 导入"| W
  A -->|"E-0602-02 导入"| J
  J -->|"E-0602-03 导入"| M
```

### 本图术语说明

箭头只表示直接模块引用，含类型。节点编号区分同名文件。按本题折叠未展开的公共模块与生成文件，[完整 TS 邻接表](../../plans/review-2026-12-12-1.4.12/import-graph.json)保留其余内部边。测试列说明所用行为入口，导入本身由 SWC 解析。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/delivery/service.ts#decidePrepare` | 准备命令 | 检查任务、绑定、宿主资产与窗口切换 |
| W | `src/governance/delivery/work-claims.ts#takeWorkClaim` | 窗口占用 | 建立对应代际的工作声明 |
| J | `src/capabilities/delivery/decide.ts#deriveDeliveryDisposition` | 派生处置 | 返回处置与证据种类或拒绝原因 |
| M | `src/kernel/prompt-digest.ts#findPromptLanding` | 匹配许可 | 摘要命中优先，否则找包含本许可标识的记录 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0602-01` | A → W | 导入 | 直接引用 `createWorkClaim, deriveWorkClaimId, inspectWorkClaim, MAXIMUM_WORK_CLAIM_GENERATION, releaseWorkClaim, releaseWorkClaimIfHeld, takeWorkClaim, type WorkClaim` | 间接覆盖：`tests/capabilities/delivery/claim-after-committed-outcome.test.ts#inspectWorkClaim`，观察提交后取消、遗留声明接管和落地后仍被持有 |
| `E-0602-02` | A → J | 导入 | 直接引用 `deriveClaimBlocker, deriveDeliveryDisposition, derivePrepareBlockers, deriveRearmBlockers, type HookLandingRecord, landingSilenceExceeded` | 间接覆盖：`tests/capabilities/delivery/service.test.ts#recordFixtureDeliveryOutcome`，经记录工具验证围栏、首次准备下界、变形提示和发送返回 |
| `E-0602-03` | J → M | 导入 | 直接引用 `findPromptLanding` | `tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`，比较摘要、许可身份、发送前失败与显式解决 |

## 合同定位

- `src/contracts/schemas/governance/delivery/delivery-envelope.schema.json`
- `src/contracts/schemas/governance/delivery/delivery-outcome.schema.json`
- `src/contracts/schemas/governance/delivery/delivery-rearm.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [谁证明消息已经落地](./runtime-call-flow.md)
