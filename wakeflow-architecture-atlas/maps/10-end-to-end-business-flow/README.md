---
diagramId: "ts-10-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/delivery/tool.ts", "src/capabilities/demand/tool.ts", "src/capabilities/requirement/tool.ts", "src/capabilities/result-review/tool.ts", "src/capabilities/tasking/tool.ts"]
schemaPaths: ["src/contracts/schemas/governance/ledger/requirement-record.schema.json", "src/contracts/schemas/governance/tasking/task-package.schema.json", "src/contracts/schemas/governance/delivery/delivery-outcome.schema.json", "src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json", "src/contracts/schemas/governance/lifecycle/demand-completion.schema.json"]
testPaths: ["tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts", "tests/scenarios/wakeflow-scenario-acceptance.chain.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:e9a4bc28536ba67ad1a2148551afc58f2a77c5eecb102783ce3418da9ac6c60d"
---

# 一条实现需求怎样交回控制者

图选取一条顺利交接的实现路径。每次由角色调用下一项工具，交接的是证据和标识。

```mermaid
flowchart TB
  accTitle: 一条实现需求怎样交回控制者
  accDescr: 图选取一条顺利交接的实现路径。
  subgraph G0["① 入口"]
    A["[智能体]设计发布"]
    B["[智能体]控制者认领"]
    C["规划"]
  end
  subgraph G1["② 处理"]
    D["[计划]准备投递"]
    E["[观察]记录结局"]
    F["目标回报"]
  end
  subgraph G2["③ 结果"]
    G["[智能体]控制者判断"]
    H["关闭"]
  end
  A -->|"E-1001-01 提供需求包"| B
  B -->|"E-1001-02 交付权威"| C
  C -->|"E-1001-03 交付目标"| D
  D -->|"E-1001-04 回报宿主效果"| E
  E -->|"E-1001-05 交给目标"| F
  F -->|"E-1001-06 唤醒并复核"| G
  G -->|"E-1001-07 检查完成"| H
```

### 本图术语说明

这是跨角色工作次序。状态、核验、受管证据可在对应阶段单独调用。真实环境模式在实现之后还有 Test 规划、执行和独立测试决定。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/requirement/tool.ts#PUBLISH_REQUIREMENT_TOOL` | 【智能体】设计发布 | 交付经确认的需求包 |
| B | `src/capabilities/demand/tool.ts#CREATE_DEMAND_TOOL` | 【智能体】控制者认领 | 创建或复用对应 Pod 的 Demand |
| C | `src/capabilities/tasking/tool.ts#PLAN_TARGET_TASK_TOOL` | 规划 | 固定目标和任务合同 |
| D | `src/capabilities/delivery/tool.ts#PREPARE_DELIVERY_TOOL` | 【计划】准备投递 | 返回许可与发送所需数据 |
| E | `src/capabilities/delivery/tool.ts#RECORD_DELIVERY_OUTCOME_TOOL` | 【观察】记录结局 | 对宿主执行的证据作处置 |
| F | `src/capabilities/result-review/tool.ts#IMPORT_TARGET_RESULT_TOOL` | 目标回报 | 按投递围栏导入报告及证据 |
| G | `src/capabilities/result-review/tool.ts#IMPLEMENTATION_REVIEW_DECISION_TOOL` | 【智能体】控制者判断 | 记录独立评审决定 |
| H | `src/capabilities/demand/tool.ts#COMPLETE_DEMAND_TOOL` | 关闭 | 完成条件满足时封档 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1001-01` | A → B | 提供需求包 | 确认发布后控制者选包与 Pod | 间接覆盖：`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#CREATE_DEMAND_CONTRACT`，经桌面场景按合同创建并规划 |
| `E-1001-02` | B → C | 交付权威 | 规划引用选定账本成员和验收条目 | 间接覆盖：`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#CREATE_DEMAND_CONTRACT`，经桌面场景按合同创建并规划 |
| `E-1001-03` | C → D | 交付目标 | 目标任务可准备时签发许可 | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts#quickDemand`，通过预览、四步应用和重放验证没有第二份 |
| `E-1001-04` | D → E | 回报宿主效果 | 智能体执行发送后提供观察，代码按许可证据判断 | 间接覆盖：`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#RECORD_DELIVERY_OUTCOME_CONTRACT`，场景驱动许可、观察与结局 |
| `E-1001-05` | E → F | 交给目标 | 图选已落地分支，目标以投递身份和声明摘要报告 | 间接覆盖：`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#RECORD_DELIVERY_OUTCOME_CONTRACT`，场景驱动许可、观察与结局 |
| `E-1001-06` | F → G | 唤醒并复核 | 控制者读取评审单元与完成证据，选择接受或其他决定 | 间接覆盖：`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#IMPLEMENTATION_REVIEW_DECISION_CONTRACT`，场景通过公开命令回报和决定 |
| `E-1001-07` | G → H | 检查完成 | 所有必需实现、测试和覆盖条件通过后预览并应用 | 间接覆盖：`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#COMPLETE_DEMAND_CONTRACT`，场景覆盖完成归档和继续 |

控制者可选择返工、受阻或升级。升级写入待回答事实，由用户给出答复，记录决定后按原评审单元的恢复依据再评审。其他独立目标仍按自身前沿推进。

## 合同定位

- `src/contracts/schemas/governance/ledger/requirement-record.schema.json`
- `src/contracts/schemas/governance/tasking/task-package.schema.json`
- `src/contracts/schemas/governance/delivery/delivery-outcome.schema.json`
- `src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`
- `src/contracts/schemas/governance/lifecycle/demand-completion.schema.json`

[图谱目录](../README.md) · [快速需求直接复用的工具](./file-dependencies.md) · [快速需求的四步调用](./runtime-call-flow.md) · [接受之后可以紧接哪一步](./quick-and-follow-up.md) · [归档后如何再回到活动状态](./state-and-recovery.md) · [怎样读场景证据](./review-evidence.md) · [事件与权威](../04-governance-event-sourcing/README.md) · [任务规划](../05-tasking-slice/README.md) · [投递与落地](../06-implementation-delivery-review/README.md) · [评审与生命周期](../07-review-rework-completion/README.md) · [测试合同](../08-real-environment-testing/README.md) · [需求与看板](../13-requirement/README.md)
