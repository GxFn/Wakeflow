---
diagramId: "ts-10-runtime-call-flow"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-13"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/delivery/tool.ts", "src/capabilities/tasking/tool.ts", "src/entrypoints/wakeflow-public-mcp-quick-demand.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-quick-demand-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-quick-demand-result.schema.json"]
testPaths: ["tests/entrypoints/wakeflow-caller-pod-replay.test.ts", "tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:942e676920b27a70edfbd3755cc5c1a5745c49011c9a33124c3055c94484763d"
---

# 快速需求的四步调用

应用重算计划摘要，按发布、认领、规划、准备执行，最后停在投递许可。

```mermaid
flowchart TB
  accTitle: 快速需求的四步调用
  accDescr: 应用重算计划摘要，按发布、认领、规划、准备执行，最后停在投递许可。
    Q["快速需求"]
    R["顺序执行"]
    P["发布包装"]
    K["认领包装"]
    C["规划"]
    D["[计划]准备投递"]
  Q -->|"E-1003-01 经应用进入"| R
  R -->|"E-1003-02 预览并发布"| P
  R -->|"E-1003-03 核实认领"| K
  R -->|"E-1003-04 规划"| C
  R -->|"E-1003-05 准备"| D
```

### 本图术语说明

预览只读。已识别的控制者使用自身 Pod，其余取主 Pod。中途普通拒绝在已有成功步骤时返回 stopped 和 stoppedAt。取消、意外失败或尚无成功步骤时直接抛出。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| Q | `src/entrypoints/wakeflow-public-mcp-quick-demand.ts#runQuickDemand` | 快速需求 | 对单仓库请求推导计划和缺省 Pod |
| R | `src/entrypoints/wakeflow-public-mcp-quick-demand.ts#runSteps` | 顺序执行 | 记录已执行步骤、目标和投递 |
| P | `src/entrypoints/wakeflow-public-mcp-quick-demand.ts#publish` | 发布包装 | 调用原发布工具 |
| K | `src/entrypoints/wakeflow-public-mcp-quick-demand.ts#claim` | 认领包装 | 查已有认领或创建 Demand |
| C | `src/capabilities/tasking/tool.ts#PLAN_TARGET_TASK_TOOL` | 规划 | 固定目标和任务合同 |
| D | `src/capabilities/delivery/tool.ts#PREPARE_DELIVERY_TOOL` | 【计划】准备投递 | 返回许可与发送所需数据 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1003-01` | Q → R | 经应用进入 | 请求准入后执行变更守卫，apply 比较摘要才进 runSteps | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts#quickDemand`，通过预览、四步应用和重放验证没有第二份 |
| `E-1003-02` | R → P | 预览并发布 | 重新预览并核对认领状态。应用成功时记下需求包标识和本次发布结果 | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts#quickDemand`，通过预览、四步应用和重放验证没有第二份 |
| `E-1003-03` | R → K | 核实认领 | 已有认领时读取实际 Demand 的 Pod，与计划不同即停止 | 间接覆盖：`tests/entrypoints/wakeflow-caller-pod-replay.test.ts#quickApply`，以跨 Pod 认领与原 Pod 重放比较停止位置 |
| `E-1003-04` | R → C | 规划 | 用计划摘要派生本步的操作键，提交生成的任务包。规划被拒就停止，不进入准备 | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts#quickDemand`，通过预览、四步应用和重放验证没有第二份 |
| `E-1003-05` | R → D | 准备 | 将新目标及准备结果写入进度，不替调用者发送 | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts#quickDemand`，通过预览、四步应用和重放验证没有第二份 |

## 四步之间传递的内容

1. **发布。** 外层先比较快速计划摘要。进入四步后，发布工具还要用带确认信息的文档单独预览，真正发布使用内层返回的计划摘要。
2. **认领。** 看板已有认领时，读取该次工作实际所属的 Pod。与当前计划相符才返回已有身份，否则停止在认领步骤。没有已有认领时才创建 Demand。
3. **规划。** 计划步骤和准备步骤使用不同的幂等键。规划请求给出的预期修订固定为 1，对应刚完成认领。重放依靠[先查键、再比修订](../04-governance-event-sourcing/runtime-call-flow.md)找回旧提交。
4. **准备。** 预期修订取规划返回的 `event.streamRevision`。成功只到 `prepared`，发送和记录结局由后续步骤负责。

`tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts#quickDemand` 中的原样重试依次返回 `current`、`current`、`idempotent`、`idempotent`。同一测试在两次变更检查后让制品过期，随后得到 `stoppedAt = plan`。前两步仍各有回执，规划为 `refused`，准备没有执行。这里没有一次覆盖四个步骤的整体回滚。

## 推演 · 一次确认之后，四步走到了哪里？

单仓需求已通过预览，应用时提交同一份计划和用户确认。按发布、认领、规划、准备的顺序读 `steps`。遇到拒绝时，已提交的操作仍然有效。

| 路线 | 推演情境 | 已知条件 | 依次判定 | status | stoppedAt | 发布与认领 | 规划与准备 | 最后确认 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ready | 首次应用 | 计划有效，仓库和目标窗口都可用。 | E-1003-02·发布需求包 E-1003-03·创建工作 E-1003-04·规划目标 E-1003-05·取得许可 | prepared | null | published / created | committed / committed | 四步已完成，控制窗口取得发送许可。宿主还没有发送消息。 |
| replay | 原样重放 | 四步成功后，再交同一份确认，原工作仍在计划指定的 Pod。 | E-1003-02·沿用需求包 E-1003-03·沿用原工作 E-1003-04·重放规划 E-1003-05·重放准备 | prepared | null | current / current | idempotent / idempotent | 工作和目标标识都与首次一致。仅凭 prepared 看不出这是第一次执行还是重放，要对照 steps。 |
| claimed | 已被其他 Pod 认领 | 前次只完成发布。另一个控制窗口在别的 Pod 认领了这份包，原调用者再试。 | E-1003-02·沿用需求包 E-1003-03·认领被拒 | stopped | claim | current / refused | 都未进入 | 保留已发布的包。返回 package-claim，不借用其他 Pod 的工作，也没有目标和投递许可。 |
| outdated | 规划时制品过期 | 成功后再次提交。发布与认领沿用原记录，执行到规划时变更守卫拒绝。 | E-1003-02·沿用需求包 E-1003-03·沿用原工作 E-1003-04·规划被拒 | stopped | plan | current / current | refused / 未进入 | 本次仍有原工作标识，规划返回 runtime-artifact-outdated。本轮没有准备回执，不能据此抹掉上一轮已提交的事实。 |


## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-quick-demand-request.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-quick-demand-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [快速需求直接复用的工具](./file-dependencies.md)
