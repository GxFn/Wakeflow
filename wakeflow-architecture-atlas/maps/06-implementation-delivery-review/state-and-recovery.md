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
sourcePaths: ["src/capabilities/delivery/decide.ts", "src/capabilities/delivery/service.ts", "src/governance/delivery/delivery-outcome.ts", "src/governance/delivery/delivery-rearm.ts"]
schemaPaths: ["src/contracts/schemas/governance/delivery/delivery-envelope.schema.json", "src/contracts/schemas/governance/delivery/delivery-outcome.schema.json", "src/contracts/schemas/governance/delivery/delivery-rearm.schema.json"]
testPaths: ["tests/capabilities/delivery/claim-after-committed-outcome.test.ts", "tests/capabilities/delivery/decide.test.ts"]
refreshTriggers: ["src/contracts/vocabulary/wakeflow-target-phases.ts"]
sourceFingerprint: "sha256:84a3d147dbfdc57ad578fe1e35fc664b6ef48198ec5ff7d9175eff6fa3a3a3d7"
---

# 发送前拒绝后的两条路径

只有发送前拒绝授权释放，提交后才清理声明。换代保持信封，换绑或耗尽换代后重新准备受阶段表约束。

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
| `E-0604-04` | Y → V | 分流回调 | 命中回调标识时先行转到结果回调路径 | 未覆盖：此处引用目标投递用例，回调由评审专题单列 |

已落地而仍有持有者的声明不能仅凭换绑回收。accepted 与 indeterminate 均为 retain，rejected-before-send 才是 release-authorized。

## 合同定位

- `src/contracts/schemas/governance/delivery/delivery-envelope.schema.json`
- `src/contracts/schemas/governance/delivery/delivery-outcome.schema.json`
- `src/contracts/schemas/governance/delivery/delivery-rearm.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [签发和判定所用的直接依赖](./file-dependencies.md) · [谁证明消息已经落地](./runtime-call-flow.md)
