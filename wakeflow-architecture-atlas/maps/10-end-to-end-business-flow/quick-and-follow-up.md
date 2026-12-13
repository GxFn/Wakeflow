---
diagramId: "ts-10-quick-and-follow-up"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-13"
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
| `E-1004-02` | W → G | 记录 | 调用 decision.run 记录或重放评审决定，返回后才发起后续调用 | `tests/entrypoints/wakeflow-public-mcp-follow-up.test.ts#withFollowUp`，验证规划拒绝或完成受阻仍保留接受 |
| `E-1004-03` | W → L | 规划 | 从决定键派生规划键，沿用决定事件的修订。规划被拒时保留原决定和 next | `tests/entrypoints/wakeflow-public-mcp-follow-up.test.ts#withFollowUp`，验证规划拒绝或完成受阻仍保留接受 |
| `E-1004-04` | W → M | 完成 | 先 preview，有阻塞项就交回，只有 ready 且有摘要才 apply | `tests/entrypoints/wakeflow-public-mcp-follow-up.test.ts#withFollowUp`，验证规划拒绝或完成受阻仍保留接受 |

## 推演 · 后续规划被拒，接受决定还算数吗？

先检查请求组合，再记评审决定，最后尝试规划或完成。先读外层 `status`，再看 `thenPlan.status` 或 `thenComplete.status`。组合无效会直接抛错，此时只列错误码。调用取消和意外错误仍会抛出。

| 路线 | 推演情境 | 已知条件 | 依次判定 | status 或错误码 | target.phase | 续步状态或拒因 | next 来自 | 最后确认 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| rejected | 规划被拒 | 决定是 accept，附带 thenPlan。下一份任务包没有声明接续哪个目标。 | E-1004-01·组合有效 E-1004-02·接受已提交 E-1004-03·下一份规划被拒 | committed | accepted | thenPlan.status = refused | 评审决定 | 接受已经提交。规划缺少续接关系，thenPlan.error.reason 为 lineage-continuation-required。结果里没有 planning，next 仍取自接受决定。 |
| conflict | 两项一起给 | 同时提供 thenPlan 和 thenComplete。 | E-1004-01·两项互斥 | invalid-request | 无回执 | then-plan-and-then-complete | 无回执 | 请求在组合检查处停止。两个后续动作互斥，程序还没有调用记录评审决定的工具。 |
| wrong | 返工也带规划 | 决定改为 rework，仍然附带 thenPlan。 | E-1004-01·必须先接受 | invalid-request | 无回执 | then-plan-requires-accept | 无回执 | 只有 accept 可以附带下一份规划。请求被拒，测试核对了调用前后的事件流修订相同。 |
| planned | 继续规划 | 接受原实现，下一份任务正确声明了续接关系，规划通过。 | E-1004-01·组合有效 E-1004-02·接受已提交 E-1004-03·规划已提交 | committed | accepted | thenPlan.status = planned | 新规划 | 决定和规划各有一次提交。返回的 next 取自规划结果，指向新目标的投递准备。 |
| again | 重放两步 | 前一次决定与规划均已提交，再交同一键和请求体。 | E-1004-01·组合有效 E-1004-02·重放决定 E-1004-03·重放规划 | idempotent | accepted | thenPlan.status = planned | 新规划 | thenPlan.status 仍是 planned。内层 thenPlan.planning.status 为 idempotent，表明规划也在重放，本次没有再推进修订。 |
| blocked | 完成受阻 | 接受原实现，附带 thenComplete，但还剩一条验收要求没有被已接受的锚点覆盖。 | E-1004-01·组合有效 E-1004-02·接受已提交 E-1004-04·完成预览受阻 | committed | accepted | thenComplete.status = blocked | 评审决定 | 返回阻塞项，没有进入完成应用。整项需求仍在进行，当前目标的接受已经写入。 |
| done | 完成并归档 | 接受原实现，所有条目已覆盖，完成预览就绪且有计划摘要。 | E-1004-01·组合有效 E-1004-02·接受已提交 E-1004-04·按预览完成 | committed | accepted | thenComplete.status = completed | 完成回执 | 同一次调用取得完成回执。核对内层 completion 的工作标识和结局，下一步取自完成结果。 |


## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-implementation-review-decision-request.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-implementation-review-decision-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [快速需求直接复用的工具](./file-dependencies.md) · [快速需求的四步调用](./runtime-call-flow.md)
