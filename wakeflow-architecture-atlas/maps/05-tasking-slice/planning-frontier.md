---
diagramId: "ts-05-planning-frontier"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/governance/controller/demand-controller-route.ts", "src/governance/demand/demand-planning-facts.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json", "src/contracts/schemas/governance/tasking/task-package.schema.json"]
testPaths: ["tests/entrypoints/wakeflow-public-mcp-planning-gap.test.ts", "tests/governance/controller/demand-controller-route-dependency-order.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:81b2403b68a59db73479a8f85c7ea9b64c2b11a16ef07356d5a32d21de6131e4"
---

# 缺口怎样进入下一步

规划缺口是验收全集减去有效实现包已锚定的条目。它与最终接受覆盖分开计算。

假设 Beta 声明依赖 Alpha。即使 Beta 的任务已存在，只要 Alpha 尚未接受，Beta 的投递就有 `dependency-pending`。如果 Alpha 被另一份任务取代，原依赖也不会自动改到新任务。读取路线时会指出被替代的关系。

```mermaid
flowchart TB
  accTitle: 缺口怎样进入下一步
  accDescr: 规划缺口是验收全集减去有效实现包已锚定的条目。
    L["路线读取"]
    F["规划事实"]
    G["计算差集"]
    R["责任路线"]
  L -->|"E-0504-01 读取"| F
  F -->|"E-0504-02 推导"| G
  L -->|"E-0504-03 组合"| R
```

### 本图术语说明

前沿是当前可辨认的工作项。依赖被取代时 dependency-superseded 点出替代目标。可推进的目标排在补规划之前，状态页最多列前二十条缺口。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| L | `src/governance/controller/demand-controller-route.ts#readDemandControllerRoute` | 路线读取 | 复用审计得到的包和评审快照 |
| F | `src/governance/demand/demand-planning-facts.ts#readDemandPlanningFacts` | 规划事实 | 读取原包及补充包的验收全集 |
| G | `src/governance/demand/demand-planning-facts.ts#deriveDemandPlanningFacts` | 计算差集 | 忽略测试目标和被取代目标，提取有效依赖 |
| R | `src/governance/controller/demand-controller-route.ts#buildDemandControllerRoute` | 责任路线 | 生成排序后的前沿与阻塞 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0504-01` | L → F | 读取 | 审计包与当前聚合来自同次路线读取，research 跳过验收全集 | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-planning-gap.test.ts#callTool`，经 status 对照只锚一项、补齐和超过二十项的显示 |
| `E-0504-02` | F → G | 推导 | 用 requirementRef 定位所属包，按全集次序保留未锚项 | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-planning-gap.test.ts#callTool`，经 status 对照只锚一项、补齐和超过二十项的显示 |
| `E-0504-03` | L → R | 组合 | 使用规划次序排列目标，未接受的依赖列 dependency-pending | `tests/governance/controller/demand-controller-route-dependency-order.test.ts#readDemandControllerRoute`，对照两个和三个目标的先后次序及依赖接受前后 |

无法读取规划事实时返回 planning-facts-unreadable 并指向 verify。回答升级的入口与其他目标的工作同时保留。

## 合同定位

- `src/contracts/schemas/governance/tasking/task-package.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [任务规划与路线读取的依赖](./file-dependencies.md) · [两种任务包怎样准入](./runtime-call-flow.md)
