---
diagramId: "ts-10-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["reader", "maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["assets/agent-text/skills/wakeflow-controller/SKILL.md", "assets/agent-text/skills/wakeflow-design/SKILL.md", "assets/agent-text/skills/wakeflow-target/SKILL.md", "assets/agent-text/skills/wakeflow-test/SKILL.md", "src/capabilities/delivery/decide.ts", "src/capabilities/delivery/service.ts", "src/capabilities/delivery/tool.ts", "src/capabilities/demand/lifecycle.ts", "src/capabilities/demand/service.ts", "src/capabilities/demand/tool.ts", "src/capabilities/requirement/service.ts", "src/capabilities/requirement/tool.ts", "src/capabilities/result-review/decide.ts", "src/capabilities/result-review/service.ts", "src/capabilities/result-review/tool.ts", "src/capabilities/tasking/tool.ts", "src/contracts/vocabulary/wakeflow-role-tool-access.ts", "src/entrypoints/wakeflow-hook-observer.ts", "src/entrypoints/wakeflow-public-mcp-quick-demand.ts", "src/governance/demand/demand-acceptance-coverage.ts", "tooling/lab/synthetic-host.ts", "tooling/lab/workflow-context.ts", "tooling/lab/workflow-demand.ts", "tooling/lab/workflow-target.ts", "tooling/lab/workflow-test.ts", "tooling/lab/workflow.ts"]
schemaPaths: ["src/contracts/schemas/governance/archive/demand-archive-manifest.schema.json", "src/contracts/schemas/governance/board/requirement-claim-state.schema.json", "src/contracts/schemas/governance/delivery/delivery-envelope.schema.json", "src/contracts/schemas/governance/delivery/delivery-outcome.schema.json", "src/contracts/schemas/governance/demand/demand-identity.schema.json", "src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json", "src/contracts/schemas/governance/ledger/requirement-record.schema.json", "src/contracts/schemas/governance/lifecycle/demand-completion.schema.json", "src/contracts/schemas/governance/review/controller-implementation-review-decision.schema.json", "src/contracts/schemas/governance/review/controller-test-review-decision.schema.json", "src/contracts/schemas/governance/tasking/task-package.schema.json"]
testPaths: ["tests/capabilities/delivery/service.test.ts", "tests/capabilities/requirement/service.test.ts", "tests/entrypoints/wakeflow-hook-observer.test.ts", "tests/entrypoints/wakeflow-public-mcp-lifecycle.test.ts", "tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts", "tests/scenarios/wakeflow-scenario-acceptance.chain.ts", "tests/tooling/lab/workflow-matrix.fixture.ts", "tests/tooling/lab/workflow-matrix.manual.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:5ef9612621c0bc2055bf39776e75d61266d5a1089b95b00f37cc7457a1ca35c6"
---

# 跟一条需求走到归档

Alpha 的消息送达了。随后产品窗口说“做完了”。**这两条记录都还不能证明实现通过验收。** 跟着一项跨仓库的需求，看控制窗口怎样一步步取得足够的依据。

两个仓库都要实现 `summarize`，返回一组数的数量与总和。这里沿用仓库内置的双产品实验（`dual-product`）。实验用合成事件代表宿主观察，下文按源码和断言讲解，未实际运行。

## 1　先约定怎样算做完

设计窗口把两条要求写进需求包，用户看过摘要后确认。控制窗口认领需求包，生成一个 Demand，也就是这一次有独立历史的工作。每份产品任务都带着自己要回答的那条要求。

| 验收条目 | 产品仓库 | 输入样本 | 预期 |
| --- | --- | --- | --- |
| `ac-1` | Alpha | 1、2、3 | 3 个数，总和 6 |
| `ac-2` | Beta | −2、5、8 | 3 个数，总和 11 |

```mermaid
sequenceDiagram
  accTitle: 把两个要求变成可分别评审的任务
  accDescr: 设计窗口发布已确认的需求。控制窗口认领后按仓库分别规划目标。
  participant U as 用户
  participant D as 设计窗口
  participant W as Wakeflow
  participant C as 控制窗口
  D->>U: E-CLAIM-01 展示两项验收要求
  U->>D: E-CLAIM-02 确认内容
  D->>W: E-CLAIM-03 发布需求包
  C->>W: E-CLAIM-04 认领并创建工作
  C->>W: E-CLAIM-05 规划当前仓库的目标
```

### 本图术语说明

自上向下读时序。**验收锚点**把任务要验证的结论指向需求中的具体条目。图中是角色分工，合成实验以构造的确认字段代替真实对话。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| U | `assets/agent-text/skills/wakeflow-design/SKILL.md` | 用户 | 阅读摘要并确认工作范围 |
| D | `src/capabilities/requirement/service.ts#planPublish` | 设计窗口 | 提交正式需求文档和实施说明 |
| W | `src/capabilities/demand/service.ts#CREATE_DEMAND_SPEC` | Wakeflow | 建立身份，记录认领，保存后续规划 |
| C | `src/capabilities/tasking/tool.ts#PLAN_TARGET_TASK_TOOL` | 控制窗口 | 给每个目标指定仓库和验收锚点 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-CLAIM-01` | D → U | 展示两项验收要求 | 设计窗口展示验收要求。Alpha 和 Beta 各有一条，用户能分别核对输入和预期。 | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，用缺确认请求读取摘要 |
| `E-CLAIM-02` | U → D | 确认内容 | 用户确认范围。设计窗口提交确认时间，实验用构造的确认字段代表这一步。 | 未覆盖：确认由用户作出，自动用例只提供输入 |
| `E-CLAIM-03` | D → W | 发布需求包 | 发布后，看板上出现一份待认领的需求包。到这里还没有产品任务。见 `src/capabilities/requirement/service.ts#PUBLISH_REQUIREMENT_SPEC`。 | 间接覆盖：`tests/tooling/lab/workflow-matrix.fixture.ts#runToolingCli`，通过publishLabDemand检查本例上板 |
| `E-CLAIM-04` | C → W | 认领并创建工作 | 控制窗口选择需求包，创建一次有独立标识的工作。认领记录将二者关联起来。见 `src/capabilities/demand/service.ts#CREATE_DEMAND_SPEC`。 | 间接覆盖：`tests/tooling/lab/workflow-matrix.fixture.ts#runToolingCli`，实验核对认领回执指向原需求 |
| `E-CLAIM-05` | C → W | 规划当前仓库的目标 | 先规划 Alpha，任务指向第一条验收要求。Beta 稍后另行规划，指向第二条。见 `src/capabilities/tasking/tool.ts#PLAN_TARGET_TASK_TOOL`。 | 间接覆盖：`tests/tooling/lab/workflow-matrix.fixture.ts#runToolingCli`，通过implementLabProduct检查目标生成 |

## 2　跟着 Alpha 的一次投递

先看 Alpha。控制窗口拿到许可后，通过宿主把消息发给产品窗口。读图时留意第 6 步和第 9 步，分别看清是谁确认了什么。

```mermaid
sequenceDiagram
  accTitle: 发送、落地和接受分别发生在何时
  accDescr: 控制窗口按许可发送，宿主提供观察，产品窗口回报，控制窗口复核并决定。
  participant C as 控制窗口
  participant W as Wakeflow
  participant H as 宿主
  participant P as 产品窗口
  C->>W: E-SEND-01 申请投递
  W-->>C: E-SEND-02 签发许可
  C->>H: E-SEND-03 按许可发送
  H->>P: E-SEND-04 目标收到提示
  H->>W: E-SEND-05 记录收到的提示
  C->>W: E-SEND-06 提交发送情况
  P->>W: E-SEND-07 导入报告与证据
  C->>W: E-SEND-08 读取结果与完成证据
  C->>W: E-SEND-09 记录接受决定
```

### 本图术语说明

**落地**指此次消息确实到达目标会话。这里用 Claude Code 的成功路径说明，实验用合成记录替代外部动作。第 7、8 步之间还发生两件事，工作会话结束这一轮，控制窗口收到提醒。两者各有[独立的观察记录](../07-review-rework-completion/callback-trust-and-review.md)。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| C | `assets/agent-text/skills/wakeflow-controller/SKILL.md` | 控制窗口 | 按许可执行宿主动作，读取评审单元并记录决定 |
| W | `src/capabilities/delivery/service.ts#PREPARE_DELIVERY_SPEC` | Wakeflow | 记录准备，检查落地证据并接收报告 |
| H | `src/entrypoints/wakeflow-hook-observer.ts#runWakeflowHookObserver` | 宿主 | 提供消息通道与会话事件。符号指观察接收端 |
| P | `src/capabilities/result-review/service.ts#IMPORT_TARGET_RESULT_SPEC` | 产品窗口 | 在指定检出工作，导入报告与证据引用 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-SEND-01` | C → W | 申请投递 | 控制窗口指定 Alpha 的目标、工作重点和边界，申请一次发送许可。见 `tooling/lab/workflow-target.ts#deliverLabTarget` 第 137 行。 | 间接覆盖：`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#prepareDelivery`，场景核对准备提交 |
| `E-SEND-02` | W → C | 签发许可 | 许可带有要发的提示和工作声明摘要。现在可以发送，尚无送达证据。见 `src/capabilities/delivery/service.ts#PREPARE_DELIVERY_SPEC`。 | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，核对首次签发和重放 |
| `E-SEND-03` | C → H | 按许可发送 | 控制窗口的智能体按许可调用宿主。合成实验跳过了这次原生发送。 | 未覆盖：测试驱动替代外部发送，未运行原生宿主 |
| `E-SEND-04` | H → P | 目标收到提示 | 在这条成功路径里，Alpha 所绑定的会话收到了本次任务的提示。 | 间接覆盖：`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#landPrompt`，用目标会话的合成提示事件表示收到 |
| `E-SEND-05` | H → W | 记录收到的提示 | 观察器记录目标会话收到的提示，给下一步判定投递提供依据。见 `src/entrypoints/wakeflow-hook-observer.ts#runWakeflowHookObserver`。 | 间接覆盖：`tests/entrypoints/wakeflow-hook-observer.test.ts#runWakeflowHookObserver`，检查绑定和事件匹配 |
| `E-SEND-06` | C → W | 提交发送情况 | 本例的提示与许可匹配，投递结局为 accepted。此时还没有 Alpha 的工作报告。见 `src/capabilities/delivery/service.ts#RECORD_DELIVERY_OUTCOME_SPEC`。 | 间接覆盖：`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#acceptImplementation`，此分支先有提示记录再调用recordOutcome |
| `E-SEND-07` | P → W | 导入报告与证据 | Alpha 报告样本有 3 个数、总和为 6，并带回可核对的证据引用。报告已导入，评审尚未完成。见 `src/capabilities/result-review/service.ts#IMPORT_TARGET_RESULT_SPEC`。 | 间接覆盖：`tests/tooling/lab/workflow-matrix.fixture.ts#runToolingCli`，通过importLabResult校验结果和回调目标 |
| `E-SEND-08` | C → W | 读取结果与完成证据 | 控制窗口读取报告、工作会话的结束记录和回调状态，取得当前评审单元的摘要。见 `src/capabilities/result-review/service.ts#INSPECT_TARGET_RESULT_REVIEW_SPEC`。 | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-lifecycle.test.ts#callTool`，核对评审单元指向导入结果 |
| `E-SEND-09` | C → W | 记录接受决定 | 控制窗口复算样本并核对证据，用本次评审摘要提交接受决定。此时 Alpha 的实现才通过。见 `src/capabilities/result-review/service.ts#IMPLEMENTATION_REVIEW_DECISION_SPEC`。 | 间接覆盖：`tests/tooling/lab/workflow-matrix.fixture.ts#runToolingCli`，实验核对实现目标进入accepted |

## 同一个 accepted，在哪一步改变了含义

第 6 步的主语是投递，第 9 步的主语是 Alpha 这个实现目标。中间还差一份报告、工作会话结束的证据和控制窗口的独立复核。时序图里的同一条泳道代表一个参与者，每次交接使用的入口见该步的代码依据。

| 实验中读取的字段 | 能确认的事实 | 看哪一步 |
| --- | --- | --- |
| `outcome.disposition` | 目标收到提示。实验用合成记录代替宿主发送，回读仍是 `pending` | [第 6 步](README.md#E-SEND-06) · `tooling/lab/workflow-target.ts#deliverLabTarget` 第 150–169 行 |
| `imported.status` | `committed` 表示报告写入。实验随后才补入工作会话结束和控制窗口收到回调的记录 | [第 7 步](README.md#E-SEND-07) · `tooling/lab/workflow-target.ts#importLabResult` 第 194–218 行 |
| `decided.target.phase` | 控制窗口复算样本、核对摘要，提交独立评审后才有实现目标的 `accepted` | [第 9 步](README.md#E-SEND-09) · `tooling/lab/workflow-target.ts#implementLabProduct` 第 323–341 行 |

[切换四种返回结果](../00-core-objects.md#两次-accepted-分别接受了什么) · [如果提交后换了会话](../07-review-rework-completion/callback-trust-and-review.md#新会话停下了能为旧报告作证吗)

Alpha 通过后，实验才规划 Beta 的目标并重复这段交接。Beta 的输入有一个负数，控制窗口复算的总和是 11。两个仓库各有一份评审决定。

| 路径发生变化时 | 读哪份事实 | 下一步 |
| --- | --- | --- |
| 发了消息却没有匹配的观察 | 当前投递的结局和工作声明 | 先[确认落地依据](../06-implementation-delivery-review/runtime-call-flow.md)，不能据此认定发送前失败 |
| 结果与验收标准不符 | 本次报告及独立检查 | 控制窗口可[记录返工](../07-review-rework-completion/state-and-recovery.md)，下一次投递带上纠正要求 |
| 有问题必须由用户决定 | 升级事件与待回答项 | 记录答复后恢复评审，其他独立目标按各自条件推进 |

## 3　为什么还要测一次

两个实现都通过后，控制窗口还要回答另一个问题。**两条用户要求是否都经过独立测试？** 本例采用真实环境测试模式，完成检查按已接受的测试目标计算覆盖范围。测试合同的第一步检查 Alpha，第二步检查 Beta，每一步都单独保存证据。

```mermaid
sequenceDiagram
  accTitle: 两个实现都已接受后怎样完成整项工作
  accDescr: 测试窗口独立核对两个样本并提交报告，控制窗口检查后记录测试决定，最后取回归档。
  participant C as 控制窗口
  participant W as Wakeflow
  participant T as 测试窗口
  C->>W: E-TEST-01 规划两步测试
  C->>T: E-TEST-02 经宿主投递测试任务
  T->>W: E-TEST-03 导入两步的观察和证据
  C->>W: E-TEST-04 复核并接受测试
  C->>W: E-TEST-05 申请完成并归档
  W-->>C: E-TEST-06 返回归档引用
```

### 本图术语说明

**测试合同**列出本次要核对的对象、步骤和停止条件。**归档**保留这次工作的结束事实与依据。本例要求独立测试，控制者自行检查的模式没有这一步。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| C | `tooling/lab/workflow-test.ts#testLabProducts` | 控制窗口 | 规划测试步骤，独立核对证据并作出测试决定 |
| W | `src/capabilities/demand/lifecycle.ts#COMPLETE_DEMAND_SPEC` | Wakeflow | 检查完成条件并结算归档 |
| T | `tooling/lab/workflow-test.ts#testLabProducts` | 测试窗口 | 运行每个步骤并保存证据。实验函数同时模拟测试和控制角色 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-TEST-01` | C → W | 规划两步测试 | 控制窗口把两条验收要求写成两步测试，分别指向 Alpha 和 Beta。见 `tooling/lab/workflow-test.ts#testLabProducts` 第 40 行。 | 间接覆盖：`tests/tooling/lab/workflow-matrix.fixture.ts#runToolingCli`，通过双产品实验核对独立测试 |
| `E-TEST-02` | C → T | 经宿主投递测试任务 | 测试目标也要取得投递许可。图中把上一段的申请、发送和落地核对合在这一步。见 `tooling/lab/workflow-target.ts#deliverLabTarget`。 | 间接覆盖：`tests/tooling/lab/workflow-matrix.fixture.ts#runToolingCli`，通过deliverLabTarget生成合成观察 |
| `E-TEST-03` | T → W | 导入两步的观察和证据 | 测试窗口分别复算 6 和 11。两步各有独立的观察和证据，一起进入测试报告。见 `tooling/lab/workflow-test.ts#testLabProducts` 第 95 行。 | 间接覆盖：`tests/tooling/lab/workflow-matrix.fixture.ts#runToolingCli`，实验核对每一步的test-step依据 |
| `E-TEST-04` | C → W | 复核并接受测试 | 控制窗口核对样本和测试文件摘要，接受测试结果。此时测试目标进入 test-accepted。见 `src/capabilities/result-review/service.ts#TEST_REVIEW_DECISION_SPEC`。 | 间接覆盖：`tests/tooling/lab/workflow-matrix.fixture.ts#runToolingCli`，驱动检查测试目标为test-accepted |
| `E-TEST-05` | C → W | 申请完成并归档 | 完成工具核对验收覆盖及其余完成条件。条件满足后，记录终态并封存归档。见 `src/capabilities/demand/lifecycle.ts#COMPLETE_DEMAND_SPEC`。 | 间接覆盖：`tests/tooling/lab/workflow-matrix.fixture.ts#runToolingCli`，读取归档清单并核对看板状态 |
| `E-TEST-06` | W → C | 返回归档引用 | 实验从完成回执得到归档引用，随后按同一个 Demand 查询，确认已经没有活动路线。见 `tooling/lab/workflow-demand.ts#completeLabDemand` 第 112–133 行。 | 间接覆盖：`tests/tooling/lab/workflow-matrix.fixture.ts#runToolingCli`，复核归档并比较恢复后的终态事件身份 |

## 4　事后怎样复查

按原 Demand 查询 `wakeflow_status`，本例返回归档信息，活动路线为空。看板中的需求包已归档。实验还以相同的工作标识调用完成恢复，核对终态事件和归档清单摘要没有改变。

归档里的两条验收结论由 `tooling/lab/workflow-test.ts#assertCriteriaMetByTestSteps` 核对。原始步骤见 `tooling/lab/workflow.ts#runWorkflowScenario`、`tooling/lab/workflow-demand.ts#publishLabDemand`、`tooling/lab/workflow-target.ts#implementLabProduct`、`tooling/lab/workflow-test.ts#testLabProducts` 与 `tooling/lab/workflow-demand.ts#completeLabDemand`。普通宿主的责任顺序另见 `tests/scenarios/wakeflow-scenario-acceptance.chain.ts#acceptImplementation`。实验断言覆盖范围见[场景证据](review-evidence.md)。

**另一条入口**　单仓库、一个实现目标、控制者自行检查且 Pod 空闲时，[快速需求](runtime-call-flow.md)可以把发布、认领、规划与准备合成一次调用。它停在许可交出这一步。

[上一篇 · 认识项目](../00-project-overview.md) · [下一篇 · 核心对象](../00-core-objects.md)

[图谱目录](../README.md) · [快速需求直接复用的工具](./file-dependencies.md) · [快速需求的四步调用](./runtime-call-flow.md) · [接受之后可以紧接哪一步](./quick-and-follow-up.md) · [归档后如何再回到活动状态](./state-and-recovery.md) · [怎样读场景证据](./review-evidence.md) · [事件与权威](../04-governance-event-sourcing/README.md) · [任务规划](../05-tasking-slice/README.md) · [投递与落地](../06-implementation-delivery-review/README.md) · [评审与生命周期](../07-review-rework-completion/README.md) · [测试合同](../08-real-environment-testing/README.md) · [需求与看板](../13-requirement/README.md)
