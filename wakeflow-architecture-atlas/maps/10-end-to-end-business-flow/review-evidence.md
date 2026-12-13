---
diagramId: "ts-10-review-evidence"
viewType: "evidence"
truthKind: "current-code"
reviewDepth: "L5"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/delivery/tool.ts", "src/capabilities/result-review/tool.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-record-delivery-outcome-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-result-import-request.schema.json"]
testPaths: ["tests/scenarios/wakeflow-scenario-acceptance-claude-code-desktop.test.ts", "tests/scenarios/wakeflow-scenario-acceptance.chain.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:5dfef8c84e00759973abdb0d4b5865e24d801a1d71a2fa55da32b8f2dd295881"
---

# 怎样读场景证据

当前场景入口只登记 Claude Code 桌面组合。公开调用与测试注入的观察分别定位。

```mermaid
flowchart TB
  accTitle: 怎样读场景证据
  accDescr: 当前场景入口只登记 Claude Code 桌面组合。
    D["[计划]准备投递"]
    E["[观察]记录结局"]
    F["目标回报"]
  D -->|"E-1006-01 使用许可"| E
  E -->|"E-1006-02 提交报告"| F
```

### 本图术语说明

场景夹具模拟观察和执行结果。本轮只读场景源码，未执行场景或任何真实宿主会话。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| D | `src/capabilities/delivery/tool.ts#PREPARE_DELIVERY_TOOL` | 【计划】准备投递 | 返回许可与发送所需数据 |
| E | `src/capabilities/delivery/tool.ts#RECORD_DELIVERY_OUTCOME_TOOL` | 【观察】记录结局 | 对宿主执行的证据作处置 |
| F | `src/capabilities/result-review/tool.ts#IMPORT_TARGET_RESULT_TOOL` | 目标回报 | 按投递围栏导入报告及证据 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1006-01` | D → E | 使用许可 | 场景驱动器提供宿主记录，比较处置 | 间接覆盖：`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#RECORD_DELIVERY_OUTCOME_CONTRACT`，场景驱动许可、观察与结局 |
| `E-1006-02` | E → F | 提交报告 | 目标与评审步骤各经公开合同执行 | 间接覆盖：`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#IMPLEMENTATION_REVIEW_DECISION_CONTRACT`，场景通过公开命令回报和决定 |

`tests/scenarios/wakeflow-scenario-acceptance-claude-code-desktop.test.ts#registerScenarioAcceptance` 注册顺序场景。驱动器经 `tests/scenarios/wakeflow-scenario-acceptance.chain.ts#runWakeflowHookObserver` 写入观察。Codex 和 tmux 的端口证据见第九组。

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-record-delivery-outcome-request.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-target-result-import-request.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [快速需求直接复用的工具](./file-dependencies.md) · [快速需求的四步调用](./runtime-call-flow.md)
