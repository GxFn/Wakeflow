---
diagramId: "ts-reader-core-objects"
viewType: "authority"
truthKind: "current-code"
reviewDepth: "L1"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["reader", "maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "manual-review"
testEvidence: "anchored"
sourcePaths: ["src/contracts/vocabulary/wakeflow-target-phases.ts", "src/governance/delivery/delivery-envelope.ts", "src/governance/demand/demand-acceptance-coverage.ts", "src/governance/demand/model/demand-aggregate-state-lifecycle.ts", "src/governance/demand/model/demand-identity.ts", "src/governance/evidence/managed-evidence-record-reader.ts", "src/governance/result/target-result.ts", "src/governance/review/controller-implementation-review-decision.ts", "src/governance/tasking/task-package.ts", "src/workspace/window-runtime/wakeflow-window-host-binding.ts", "tooling/lab/synthetic-host.ts", "tooling/lab/workflow-context.ts", "tooling/lab/workflow-demand.ts", "tooling/lab/workflow-target.ts", "tooling/lab/workflow-test.ts", "tooling/lab/workflow.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-target-result-import-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-result-import-result.schema.json", "src/contracts/schemas/governance/delivery/delivery-envelope.schema.json", "src/contracts/schemas/governance/delivery/delivery-outcome.schema.json", "src/contracts/schemas/governance/demand/demand-identity.schema.json", "src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json", "src/contracts/schemas/governance/ledger/requirement-record.schema.json", "src/contracts/schemas/governance/result/target-result-v2.schema.json", "src/contracts/schemas/governance/review/controller-implementation-review-decision.schema.json", "src/contracts/schemas/governance/tasking/task-package.schema.json"]
testPaths: ["tests/capabilities/delivery/service.test.ts", "tests/capabilities/result-review/service-import-and-callback.test.ts", "tests/capabilities/tasking/service.test.ts", "tests/entrypoints/wakeflow-public-mcp-lifecycle.test.ts", "tests/tooling/lab/workflow-matrix.fixture.ts", "tests/tooling/lab/workflow-matrix.manual.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:e24bbecdbc910f368e027f16bc113bafa6a0ae803c529742997956298c63ffaf"
---

# 一份需求、一次工作和多个目标

需求包说明要满足哪些条件。控制窗口认领它，建立一次有独立身份和历史的工作，代码称为 **Demand**。同一个 Demand 可以包含多个目标，每个目标有自己的任务包和评审结果。

## 用两个仓库区分这些对象

| 对象 | 两个仓库求和的例子 | 什么改变时需要区分它 |
| --- | --- | --- |
| 需求包 | 两个验收条目，分别要求 Alpha 和 Beta 得出正确计数与总和 | 确认原文与看板状态分别保存，认领不修改原文 |
| Demand | 把两项实现和独立测试放入同一条历史 | 续接已完成的工作会引用上次归档，沿用原身份 |
| 目标与任务包 | Alpha、Beta 各有一份实现任务，之后另有一份测试任务 | 目标有阶段，已规划任务包的内容固定。替换任务要表达新旧关系 |
| 窗口与绑定 | 产品窗口负责一个仓库，绑定指向这一次实际会话 | 同一个逻辑窗口换会话时，绑定代际改变 |
| 投递与结果 | 给 Alpha 的消息带有投递许可，Alpha 报告计数 3、总和 6 | 发送换代、报告更正和任务返工分别有不同的身份规则 |

```mermaid
flowchart TB
  accTitle: 从一个结果反查用户的验收要求
  accDescr: 由报告的身份找到投递和任务，再由任务锚点找到原需求条目。每个箭头都表示引用。
  R["评审决定"]
  T["目标结果"]
  D["投递信封"]
  P["任务包"]
  A["需求条目"]
  E["受管证据"]
  R -->|"E-OBJ-01 针对哪份结果"| T
  T -->|"E-OBJ-02 哪次投递"| D
  D -->|"E-OBJ-03 执行哪份任务"| P
  P -->|"E-OBJ-04 对应哪条要求"| A
  T -->|"E-OBJ-05 凭什么复核"| E
```

### 本图术语说明

图从决定往回读。**摘要**是精确内容的指纹。**引用**指出对象或成员的位置，两者一起说明“我检查的正是这一份”。这里画的是对象关系，实际执行次序见业务主线。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| R | `src/governance/review/controller-implementation-review-decision.ts#createControllerImplementationReviewDecision` | 评审决定 | 保存被评结果的身份、摘要与评审依据 |
| T | `src/governance/result/target-result.ts#TargetResultDeliveryBinding` | 目标结果 | 报告关联到投递、声明、任务包及其摘要 |
| D | `src/governance/delivery/delivery-envelope.ts#assertDeliveryEnvelopeMatchesTaskPackage` | 投递信封 | 固定任务包入口、路由和原始围栏 |
| P | `src/governance/tasking/task-package.ts#createTaskPackage` | 任务包 | 用验收锚点引用需求条目 |
| A | `src/governance/demand/demand-acceptance-coverage.ts#coveredCriterionLabel` | 需求条目 | 按需求记录摘要与条目标识查找 |
| E | `src/governance/evidence/managed-evidence-record-reader.ts#readManagedEvidencePayloadMember` | 受管证据 | 读取清单中指定成员的字节 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-OBJ-01` | R → T | 针对哪份结果 | reviewed指定所评结果，替换结果会改变评审对象 | 间接覆盖：`tests/capabilities/result-review/service-import-and-callback.test.ts#importFixtureImplementationResult`，核对更正后旧结果的决定不再适用 |
| `E-OBJ-02` | T → D | 哪次投递 | deliveryId定位信封，结果还带代际和声明摘要 | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-lifecycle.test.ts#callTool`，从投递许可一路到导入与评审 |
| `E-OBJ-03` | D → P | 执行哪份任务 | 任务包引用和摘要必须与目标一致 | 间接覆盖：`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`，经准备工具核对许可内容 |
| `E-OBJ-04` | P → A | 对应哪条要求 | 实现包的验收锚点持有requirementRef | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，检查虚构条目与错误记录摘要的拒绝 |
| `E-OBJ-05` | T → E | 凭什么复核 | 报告用成员引用和摘要指向证据，导入时核对 | 间接覆盖：`tests/tooling/lab/workflow-matrix.fixture.ts#runToolingCli`，经实验驱动复算样本与证据摘要 |

## 两次 `accepted` 分别接受了什么

只看一个单词，会把送达和验收混在一起。下表从每次工具调用**返回的最外层对象**开始读。换一个时刻，同一份工作能得出的结论就不同。

| 对照情境 | 已知事实 | 可以确定什么 | 继续查证 |
| --- | --- | --- | --- |
| 消息送达 | 记录投递结局后，`outcome.disposition` 是 `accepted`。 | **Alpha 收到了任务。** 目标阶段是 `host-effect-accepted`，还没有实现验收结论。 | [第 6 步 · 核对落地](10-end-to-end-business-flow/README.md#E-SEND-06) |
| 报告导入 | 导入成功，`result.report.outcome` 是 `completed`。 | **产品窗口报告自己做完了。** 控制窗口此时有了可以检查的结果和证据。 | [第 7 步 · 导入报告](10-end-to-end-business-flow/README.md#E-SEND-07) |
| 实现通过 | 提交实现评审决定后，`target.phase` 是 `accepted`。 | **控制窗口接受了 Alpha 的实现。** 它只覆盖第一条要求，Beta 仍需自己的决定。 | [第 9 步 · 接受实现](10-end-to-end-business-flow/README.md#E-SEND-09) |
| 测试通过 | 两个仓库都完成了独立检查，测试决定返回的 `target.phase` 是 `test-accepted`。 | **测试目标已被接受。** 本例还要通过完成检查才能归档。 | [测试决定](10-end-to-end-business-flow/README.md#E-TEST-04) · [完成与归档](10-end-to-end-business-flow/README.md#E-TEST-05) |

实际字段可以在 `tests/entrypoints/wakeflow-public-mcp-lifecycle.test.ts#callTool` 中核对。导入请求将报告内容放在 `report.content` 内，返回结果将其放在 `result.report` 内。

### 从 Beta 的 11 查回去

11 是一次运行的输出。要知道它为什么算达标，沿图上两条线分别查。

1. **查要求**　从评审决定找到报告，再经投递信封找到任务包。任务中的 `requirementRef` 同时指明需求记录的摘要、验收章节和条目 `ac-2`。这个条目对应 Beta，输入是 −2、5、8。
2. **查证据**　从同一报告找到证据成员，按摘要核对内容。实验重新执行该样本，核对数量 3、总和 11，确认记录的文件与复算结果一致。

**案例定位**　`tooling/lab/workflow-target.ts#implementLabProduct` 写入逐条结果，`tooling/lab/workflow-test.ts#testLabProducts` 规划两步检查，`src/governance/demand/demand-acceptance-coverage.ts#readDemandAcceptanceCoverage` 选择最终覆盖口径。合成样例及边界见[业务主线](10-end-to-end-business-flow/README.md)。

[上一篇 · 业务主线](10-end-to-end-business-flow/README.md) · [下一篇 · 四个设计取舍](00-design-principles.md) · [对象如何持久化](04-governance-event-sourcing/README.md)
