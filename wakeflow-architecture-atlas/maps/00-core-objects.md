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
sourcePaths: ["src/governance/delivery/delivery-envelope.ts", "src/governance/demand/demand-acceptance-coverage.ts", "src/governance/demand/model/demand-aggregate-state-lifecycle.ts", "src/governance/demand/model/demand-identity.ts", "src/governance/evidence/managed-evidence-record-reader.ts", "src/governance/result/target-result.ts", "src/governance/review/controller-implementation-review-decision.ts", "src/governance/tasking/task-package.ts", "src/workspace/window-runtime/wakeflow-window-host-binding.ts", "tooling/lab/synthetic-host.ts", "tooling/lab/workflow-context.ts", "tooling/lab/workflow-demand.ts", "tooling/lab/workflow-target.ts", "tooling/lab/workflow-test.ts", "tooling/lab/workflow.ts"]
schemaPaths: ["src/contracts/schemas/governance/delivery/delivery-envelope.schema.json", "src/contracts/schemas/governance/delivery/delivery-outcome.schema.json", "src/contracts/schemas/governance/demand/demand-identity.schema.json", "src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json", "src/contracts/schemas/governance/ledger/requirement-record.schema.json", "src/contracts/schemas/governance/result/target-result-v2.schema.json", "src/contracts/schemas/governance/review/controller-implementation-review-decision.schema.json", "src/contracts/schemas/governance/tasking/task-package.schema.json"]
testPaths: ["tests/capabilities/delivery/service.test.ts", "tests/capabilities/result-review/service-import-and-callback.test.ts", "tests/capabilities/tasking/service.test.ts", "tests/entrypoints/wakeflow-public-mcp-lifecycle.test.ts", "tests/tooling/lab/workflow-matrix.fixture.ts", "tests/tooling/lab/workflow-matrix.manual.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:d15278a9fd56f439442fe288127efb93d937e2a7d751e3e757b958c152e95c8a"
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

## 三个容易混淆的“完成”

| 读到的字段 | 由谁产生 | 还不能由此断定什么 |
| --- | --- | --- |
| `outcome.disposition = accepted` | 投递工具按落地证据判定 | 产品是否实现正确 |
| `report.outcome = completed` | 目标窗口导入的工作报告 | 控制窗口是否已独立接受 |
| `target.phase = accepted` | 控制窗口记录对实现目标的接受决定 | 其他目标、独立测试和整个 Demand 是否均已完成 |

在这个案例里，Alpha 的验收锚点指向第一条要求。即使它的代码和证据都通过，Beta 也不会因此被接受。真实环境测试模式下，完成时还会按**已接受的测试步骤**检查验收条目的覆盖。

**案例定位**　`tooling/lab/workflow-target.ts#implementLabProduct` 写入逐条结果，`tooling/lab/workflow-test.ts#testLabProducts` 规划两步检查，`src/governance/demand/demand-acceptance-coverage.ts#readDemandAcceptanceCoverage` 选择最终覆盖口径。合成样例及边界见[业务主线](10-end-to-end-business-flow/README.md)。

[上一篇 · 业务主线](10-end-to-end-business-flow/README.md) · [下一篇 · 四个设计取舍](00-design-principles.md) · [对象如何持久化](04-governance-event-sourcing/README.md)
