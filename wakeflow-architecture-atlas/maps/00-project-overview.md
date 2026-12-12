---
diagramId: "ts-reader-project-overview"
viewType: "architecture"
truthKind: "current-code"
reviewDepth: "L0"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["reader", "maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "manual-review"
testEvidence: "anchored"
sourcePaths: ["assets/agent-text/skills/wakeflow-controller/SKILL.md", "assets/agent-text/skills/wakeflow-design/SKILL.md", "assets/agent-text/skills/wakeflow-target/SKILL.md", "assets/agent-text/skills/wakeflow-test/SKILL.md", "src/application/command/demand-append-tool.ts", "src/capabilities/delivery/decide.ts", "src/capabilities/observation/service.ts", "src/capabilities/requirement/service.ts", "src/capabilities/result-review/service.ts", "src/contracts/vocabulary/wakeflow-role-tool-access.ts", "src/contracts/vocabulary/wakeflow-tool-names.ts", "src/entrypoints/wakeflow-hook-observer.ts", "src/entrypoints/wakeflow-public-mcp-server.ts", "src/governance/demand/demand-append.ts", "src/governance/pod/pod-state.ts", "src/workspace/host/wakeflow-window-route.ts", "tooling/lab/synthetic-host.ts", "tooling/lab/workflow-context.ts", "tooling/lab/workflow-demand.ts", "tooling/lab/workflow-target.ts", "tooling/lab/workflow-test.ts", "tooling/lab/workflow.ts"]
schemaPaths: ["src/contracts/schemas/configuration/wakeflow-config.schema.json", "src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json", "src/contracts/schemas/governance/demand/demand-identity.schema.json", "src/contracts/schemas/governance/ledger/requirement-record.schema.json", "src/contracts/schemas/governance/result/target-result-v2.schema.json", "src/contracts/schemas/workspace/window-host-binding.schema.json"]
testPaths: ["tests/artifacts/agent-text-honesty.test.ts", "tests/capabilities/delivery/service.test.ts", "tests/capabilities/requirement/service.test.ts", "tests/capabilities/result-review/service-import-and-callback.test.ts", "tests/entrypoints/wakeflow-hook-observer.test.ts", "tests/entrypoints/wakeflow-public-mcp-lifecycle.test.ts", "tests/governance/demand/demand-append.test.ts", "tests/tooling/lab/workflow-matrix.fixture.ts", "tests/tooling/lab/workflow-matrix.manual.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:9eb33122503599328e30730edd8b4c8a851a5af783b07f8262d06a7f11e49a39"
---

# Wakeflow 怎样组织多个智能体一起工作

Wakeflow 是一个本地工作流插件。多个窗口共同完成一项需求时，它把**要做什么、交给了谁、回报了什么、谁决定接受**连成一份可以回查的记录。

两个仓库都要实现同一个函数。Alpha 提交了结果，Beta 还在工作。此时如果换一个控制窗口，只看最后一句“完成了”，就看不出谁做了什么。Wakeflow 把两份任务、各自的证据和评审决定分别保存，再把它们关联到同一份需求。

## 先认清四种角色

| 窗口 | 读什么 | 交回什么 |
| --- | --- | --- |
| 设计 Design | 用户要求、产品代码与已有需求 | 经过用户确认的需求包，写清验收标准和实施范围 |
| 控制 Controller | 看板、任务进度、报告和证据 | 给每个目标的任务，以及接受、返工、搁置或升级的决定 |
| 产品 Product | 分给本仓库的任务包 | 实现结果，包含逐条验收结论和证据引用 |
| 测试 Test | 需要独立测试时，由控制窗口规划的测试合同 | 逐步记录预期、实际观察、结论和证据 |

**四种角色为什么会有五个窗口？** 在这个案例里，设计、控制、测试各有一个窗口，Alpha 和 Beta 各有一个产品窗口。角色说明分工，窗口对应具体会话。**Pod** 把这组窗口和它们使用的仓库工作目录关联起来。

设计窗口负责把用户要求写清楚，产品窗口只报告自己承担的目标。选择独立测试后，测试窗口还会重新运行样本。控制窗口才能把各方交回的证据放到一起，逐项判断。

## 窗口、插件和宿主分别做什么

```mermaid
flowchart TB
  accTitle: 从用户的要求到可追溯的工作
  accDescr: 用户和四类窗口分工协作。运行时保存可复核的事实，智能体通过宿主执行动作。
  subgraph WHO1["① 用户与四类窗口"]
  U["[人工]用户"]
  D["[智能体]设计"]
  C["[智能体]控制"]
  P["[智能体]产品"]
  T["[智能体]测试"]
  end
  subgraph WHO2["② 谁保存与核对事实"]
  W["[代码]工具服务"]
  A["[权威]工作历史"]
  end
  subgraph WHO3["③ 谁让消息到达"]
  H["[外部效果]宿主"]
  O["[观察]会话记录"]
  end
  U -->|"E-WHO-01 确认摘要"| D
  D -->|"E-WHO-02 交付需求包"| W
  C -->|"E-WHO-03 提交计划与决定"| W
  C -->|"E-WHO-04 按许可发送"| H
  H -->|"E-WHO-05 报告会话事件"| O
  O -->|"E-WHO-06 供工具核对"| W
  P -->|"E-WHO-07 导入实现报告"| W
  T -->|"E-WHO-08 记录测试证据与报告"| W
  W -->|"E-WHO-09 追加业务事实"| A
```

### 本图术语说明

图中按职责读箭头。**窗口**指宿主里持续工作的会话或线程。**宿主**是 Claude Code 或 Codex。**钩子**（hook）把宿主发生的事报告给观察器。图只画主要职责，含测试的任务由控制窗口发往测试窗口。窗口之间的发送次序见下一页。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| U | `assets/agent-text/skills/wakeflow-design/SKILL.md` | [人工]用户 | 说明目标，阅读并确认需求摘要 |
| D | `src/capabilities/requirement/service.ts#planPublish` | [智能体]设计 | 将草稿交给发布服务，取回摘要 |
| C | `assets/agent-text/skills/wakeflow-controller/SKILL.md` | [智能体]控制 | 认领、规划、投递，独立判断结果 |
| W | `src/entrypoints/wakeflow-public-mcp-server.ts#createWakeflowMcpServer` | [代码]工具服务 | 按角色登记可见工具，接受本地调用 |
| H | `src/workspace/host/wakeflow-window-route.ts#resolveWakeflowWindowRoute` | [外部效果]宿主 | 由智能体按当前绑定操作窗口，路线给出到达方式 |
| O | `src/entrypoints/wakeflow-hook-observer.ts#runWakeflowHookObserver` | [观察]会话记录 | 按事件与绑定记录本地观察 |
| P | `assets/agent-text/skills/wakeflow-target/SKILL.md` | 产品窗口 | 读取任务包，执行工作并提交报告 |
| T | `assets/agent-text/skills/wakeflow-test/SKILL.md` | 测试窗口 | 执行测试合同，提供每一步的证据 |
| A | `src/governance/demand/demand-append.ts#appendDemandCommand` | 工作历史 | 用命令产生事件，按提交追加 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-WHO-01` | U → D | 确认摘要 | 确认时间与文档确认章节一同参与发布条件 | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，发布用例先缺确认，后带确认。不验证用户真实对话 |
| `E-WHO-02` | D → W | 交付需求包 | 设计窗口通过发布工具写入需求包 | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，经发布入口验证同内容复用 |
| `E-WHO-03` | C → W | 提交计划与决定 | 控制窗口可以调用规划、投递和评审工具 | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-lifecycle.test.ts#callTool`，由客户端依次准备、导入、读取和记录决定 |
| `E-WHO-04` | C → H | 按许可发送 | 许可给出目标与消息，实际发送是控制窗口的宿主动作 | 未覆盖：原生发送在服务之外，场景只合成宿主观察 |
| `E-WHO-05` | H → O | 报告会话事件 | 宿主钩子提供会话开始、提示提交等事实 | 间接覆盖：`tests/entrypoints/wakeflow-hook-observer.test.ts#runWakeflowHookObserver`，驱动观察入口验证写入与绑定筛选 |
| `E-WHO-06` | O → W | 供工具核对 | 记录结局时查目标会话，投递和控制者评审各有判据 | 间接覆盖：`tests/capabilities/delivery/service.test.ts#recordFixtureDeliveryOutcome`，对比证据缺失与收到匹配记录的结果 |
| `E-WHO-07` | P → W | 导入实现报告 | 以本次投递身份调结果导入工具 | 间接覆盖：`tests/capabilities/result-review/service-import-and-callback.test.ts#importFixtureImplementationResult`，核对原报告的重放和一次更正 |
| `E-WHO-08` | T → W | 记录测试证据与报告 | Test 能调用记录证据和结果导入工具 | 间接覆盖：`tests/artifacts/agent-text-honesty.test.ts#WAKEFLOW_ROLE_TOOL_ACCESS`，对照技能列出的工具与角色归属 |
| `E-WHO-09` | W → A | 追加业务事实 | 任务、投递、评审等追加类操作进入同一条历史 | `tests/governance/demand/demand-append.test.ts#appendDemandCommand`，比较新提交和同键重放 |

## 换一个窗口还能读到什么

| 放在哪里 | 回答的问题 | 继续阅读 |
| --- | --- | --- |
| 工作区配置与绑定 | 哪些仓库和窗口属于这个工作区，当前能送往哪个会话 | [配置](03-configuration-workspace/README.md) · [执行端点](12-endpoint/README.md) |
| 账本与看板 | 用户确认的原文是什么，这份需求现在由谁认领 | [需求包与看板](13-requirement/README.md) |
| 活动 Demand 的提交历史 | 一次有身份的工作推进到了哪一步，哪些决定已经生效 | [事件与重放](04-governance-event-sourcing/README.md) |
| 产品检出、受管证据和归档 | 产品窗口实际改了什么，评审依据在哪里，完成后怎样复查 | [工作树](15-pod/README.md) · [证据](14-evidence/README.md) · [归档](07-review-rework-completion/state-and-recovery.md) |

窗口通过 MCP（模型上下文协议）调用本地工具。运行时检查身份、请求与当前状态，保存记录。智能体负责实际开发、调用宿主发送和作评审判断。**看板上的认领、聊天里的送达、业务上的验收各自有独立的记录。**

控制窗口重启后，可以从 [status 与 verify](16-observation/README.md) 找到活动工作和缺失的证据。要查一次发送为什么没有算作验收，接着读[从发送到接受的九步](10-end-to-end-business-flow/README.md#2-跟着-alpha-的一次投递)。要查一项规则由哪层负责，见[从现象找代码](01-overall-architecture/README.md#从一个现象找到负责的代码)。

[下一篇 · 跟一条需求走到归档](10-end-to-end-business-flow/README.md) · [技术架构](01-overall-architecture/README.md) · [全部专题](README.md)
