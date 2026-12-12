---
diagramId: "ts-10-quick-and-follow-up"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/result-review/tool.ts", "src/entrypoints/wakeflow-public-mcp-catalog.ts", "src/entrypoints/wakeflow-public-mcp-follow-up.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-implementation-review-decision-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-implementation-review-decision-result.schema.json"]
testPaths: ["tests/entrypoints/wakeflow-public-mcp-follow-up.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:80c4fb6eb2451502f0eb9eb0201e2fe6ccdf293a46f7ece27f928dbebd8d096c"
---

# 接受之后可以紧接哪一步

实现评审的复合入口先校验组合，接受落账后再执行一个选定步骤。后一步被拒，前一步仍成立。

如果接受 Alpha 后接着规划 Beta，而 Beta 的锚点写错，调用结果会同时表达两件事。Alpha 的接受已被记录，下一份规划被拒绝。修正的是后一步的输入，前一步保留原有证据。

```mermaid
flowchart TB
  accTitle: 接受之后可以紧接哪一步
  accDescr: 实现评审的复合入口先校验组合，接受落账后再执行一个选定步骤。
    W["接受后续步"]
    J["组合检查"]
    G["[智能体]控制者判断"]
    L["规划续步"]
    M["完成续步"]
  W -->|"E-1004-01 先检查"| J
  W -->|"E-1004-02 记录"| G
  W -->|"E-1004-03 规划"| L
  W -->|"E-1004-04 完成"| M
```

### 本图术语说明

thenPlan 指下一次规划，thenComplete 指完成并归档。新的流修订可使规划失败，结果中单列续步处置。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| W | `src/entrypoints/wakeflow-public-mcp-follow-up.ts#withFollowUp` | 接受后续步 | 先记决定，再按请求规划或完成 |
| J | `src/entrypoints/wakeflow-public-mcp-follow-up.ts#assertFollowUp` | 组合检查 | 只准 accept 及互斥选项 |
| G | `src/capabilities/result-review/tool.ts#IMPLEMENTATION_REVIEW_DECISION_TOOL` | 【智能体】控制者判断 | 记录独立评审决定 |
| L | `src/entrypoints/wakeflow-public-mcp-follow-up.ts#planNext` | 规划续步 | 派生幂等键，沿用接受事件修订 |
| M | `src/entrypoints/wakeflow-public-mcp-follow-up.ts#completeNow` | 完成续步 | 预览 ready 且有摘要才应用 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1004-01` | W → J | 先检查 | thenPlan 与 thenComplete 不能同时给，二者都要求 accept | `tests/entrypoints/wakeflow-public-mcp-follow-up.test.ts#withFollowUp`，验证规划拒绝或完成受阻仍保留接受 |
| `E-1004-02` | W → G | 记录 | 通过 decision.run 执行原实现评审 | `tests/entrypoints/wakeflow-public-mcp-follow-up.test.ts#withFollowUp`，验证规划拒绝或完成受阻仍保留接受 |
| `E-1004-03` | W → L | 规划 | 决定键派生规划键，修订取决定事件本身，重放时保持首次请求 | `tests/entrypoints/wakeflow-public-mcp-follow-up.test.ts#withFollowUp`，验证规划拒绝或完成受阻仍保留接受 |
| `E-1004-04` | W → M | 完成 | 先 preview，有阻塞项就交回，只有 ready 且有摘要才 apply | `tests/entrypoints/wakeflow-public-mcp-follow-up.test.ts#withFollowUp`，验证规划拒绝或完成受阻仍保留接受 |

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-implementation-review-decision-request.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-implementation-review-decision-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [快速需求直接复用的工具](./file-dependencies.md) · [快速需求的四步调用](./runtime-call-flow.md)
