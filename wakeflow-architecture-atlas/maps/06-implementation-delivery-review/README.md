---
diagramId: "ts-06-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/delivery/decide.ts", "src/capabilities/delivery/prompt.ts", "src/capabilities/delivery/service.ts", "src/governance/delivery/work-claims.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-prepare-delivery-result.schema.json", "src/contracts/schemas/governance/delivery/delivery-envelope.schema.json"]
testPaths: ["tests/capabilities/delivery/claim-after-committed-outcome.test.ts", "tests/capabilities/delivery/service.test.ts"]
refreshTriggers: ["src/contracts/vocabulary/wakeflow-target-phases.ts"]
sourceFingerprint: "sha256:ff761c719354ab0125129c899eab432b6f6192ee0de1c873d2821a4e39811853"
---

# 许可只在准备落账后交出

准备先看目标是否可做，再校验窗口与声明。对外返回的许可包含本次投递身份，发送由宿主执行方完成。

```mermaid
flowchart TB
  accTitle: 许可只在准备落账后交出
  accDescr: 准备先看目标是否可做，再校验窗口与声明。
  subgraph G0["① 入口"]
    A["准备命令"]
    B["目标准入"]
  end
  subgraph G1["② 处理"]
    C["取得声明"]
    W["窗口占用"]
  end
  subgraph G2["③ 结果"]
    E["[计划]投递信封"]
    P["已提交准备"]
  end
  A -->|"E-0601-01 先验阶段"| B
  A -->|"E-0601-02 查占用"| C
  C -->|"E-0601-03 申请"| W
  A -->|"E-0601-04 冻结"| E
  E -->|"E-0601-05 随事件提交"| P
```

### 本图术语说明

声明约束窗口上由谁工作，围栏用于拒绝过时的导入或结局。deliveryId 同时用于匹配落地记录。已落地与业务接受分别由结局和评审事件表达。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/delivery/service.ts#decidePrepare` | 准备命令 | 检查任务、绑定、宿主资产与窗口切换 |
| B | `src/capabilities/delivery/decide.ts#derivePrepareBlockers` | 目标准入 | 先查未接受依赖再按阶段判定 |
| C | `src/capabilities/delivery/service.ts#takeClaim` | 取得声明 | 按窗口与目标辨认现有持有者 |
| W | `src/governance/delivery/work-claims.ts#takeWorkClaim` | 窗口占用 | 建立对应代际的工作声明 |
| E | `src/capabilities/delivery/service.ts#createEnvelope` | 【计划】投递信封 | 冻结任务入口、路线、提示及围栏 |
| P | `src/capabilities/delivery/service.ts#PREPARE_DELIVERY_SPEC` | 已提交准备 | 在 committed 结算声明并生成可交付许可 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0601-01` | A → B | 先验阶段 | 依赖尚未接受时逐项列出 dependency-pending | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，规划夹具验证许可、重放及换绑后重新准备 |
| `E-0601-02` | A → C | 查占用 | 宿主资产和会话切换检查通过后取得声明，新增声明注册失败清理 | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，规划夹具验证许可、重放及换绑后重新准备 |
| `E-0601-03` | C → W | 申请 | 使用工作区根、窗口、目标与围栏核对占用 | 间接覆盖：`tests/capabilities/delivery/claim-after-committed-outcome.test.ts#inspectWorkClaim`，观察提交后取消、遗留声明接管和落地后仍被持有 |
| `E-0601-04` | A → E | 冻结 | 内容包含 claimDigest、路线与可移植提示 | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，规划夹具验证许可、重放及换绑后重新准备 |
| `E-0601-05` | E → P | 随事件提交 | 新提交先 settleClaim，再签发第一代许可，重放走 replayPermit | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，规划夹具验证许可、重放及换绑后重新准备 |

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-prepare-delivery-result.schema.json`
- `src/contracts/schemas/governance/delivery/delivery-envelope.schema.json`

[图谱目录](../README.md) · [签发和判定所用的直接依赖](./file-dependencies.md) · [谁证明消息已经落地](./runtime-call-flow.md) · [发送前拒绝后的两条路径](./state-and-recovery.md) · [任务规划](../05-tasking-slice/README.md) · [评审与生命周期](../07-review-rework-completion/README.md) · [公共入口与宿主](../09-public-mcp-host-seams/README.md) · [执行端点](../12-endpoint/README.md)
