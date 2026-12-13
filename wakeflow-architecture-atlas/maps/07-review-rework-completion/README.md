---
diagramId: "ts-07-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["reader", "maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/application/observation/target-completion-sessions.ts", "src/capabilities/result-review/decide.ts", "src/capabilities/result-review/service.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-decider.ts", "src/governance/demand/model/demand-aggregate-state-review.ts", "src/governance/result/target-result-callback.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-implementation-review-decision-request.schema.json", "src/contracts/schemas/governance/demand/controller-target-review-decided-event-data-v1.schema.json", "src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json"]
testPaths: ["tests/capabilities/result-review/completion-after-replace.test.ts", "tests/capabilities/result-review/rework-brake.test.ts", "tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts", "tests/capabilities/result-review/service-import-and-callback.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:58d92735788a79fef075cf72a23bdb3ccccd0ab03e62541b59ffa372bc3f445c"
---

# 窗口说做完了，谁来决定接受

目标窗口负责报告自己的工作。控制窗口读报告、检查证据并作决定。**报告内容、会话完成和业务接受来自三处不同的记录。** 同一次提交产生的回调可以提醒控制窗口，但回调送达本身不能批准结果。

| 要确认的事实 | 从哪里读 | 读不到时 |
| --- | --- | --- |
| 它交了什么 | 结果事件、验收锚点和证据引用 | 还没有可评审的这份结果 |
| 报告对应的工作是否结束 | 从报告时刻起，在落地会话、可证实的清空接替链或仍匹配的绑定中查结束记录 | 先分清缺少证据和已证实换绑 |
| 控制者作了什么决定 | 绑定当前评审单元的决定事件 | 查看允许的决定，不能从回调状态猜出接受 |

## 从导入到评审

一次评审所针对的报告、任务和已有决定共同构成评审单元。读取时给出的摘要标识这个单元。记决定时重新检查，可以发现目标刚刚提交了更正的报告。

```mermaid
flowchart TB
  accTitle: 窗口说做完了，谁来决定接受
  accDescr: 导入生成结果和回调，评审读取完成证据。
  subgraph G0["① 固定本次报告"]
    A["导入报告"]
    B["签发回调"]
    E["结果事件"]
  end
  subgraph G1["② 核对两类证据"]
    F["评审读取"]
    G["读完成与回调记录"]
  end
  subgraph G2["③ 记录独立判断"]
    K["提交实现决定"]
    L["接受条件"]
  end
  A -->|"E-0701-01 生成"| B
  A -->|"E-0701-02 追加"| E
  E -->|"E-0701-03 读取"| F
  F -->|"E-0701-04 取证"| G
  K -->|"E-0701-05 经决定入口重读"| G
  K -->|"E-0701-06 检查"| L
```

### 本图术语说明

前半图按报告的生产与消费关系读。后半图里，展示评审单元的 F 和写入决定的 K 都要向 G 取证。展示结果不会触发写入。围栏由投递身份与声明摘要限定。换代沿用提示，旧摘要必须经早期代际核对。首次评审前允许一次指向当前结果的 supersedes，产生新的结果和回调。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/result-review/service.ts#decideImport` | 导入报告 | 复验投递、围栏、证据和已报提交 |
| B | `src/capabilities/result-review/service.ts#issueCallback` | 签发回调 | 取本 Pod 的 Controller 窗口并固定绑定 |
| E | `src/capabilities/result-review/service.ts#IMPORT_TARGET_RESULT_SPEC` | 结果事件 | 合并结果、回调和证据解析收据，提交后释放围栏 |
| F | `src/capabilities/result-review/service.ts#inspectReview` | 评审读取 | 给出评审单元、允许的决定与回调状态 |
| G | `src/capabilities/result-review/service.ts#loadReviewEvidence` | 读完成与回调记录 | 分读工作会话与控制会话 |
| K | `src/capabilities/result-review/service.ts#decideImplementation` | 提交实现决定 | 核对评审单元与控制权，生成决定命令 |
| L | `src/capabilities/result-review/decide.ts#deriveImplementationDecisionBlockers` | 接受条件 | 对照完成事实、独立检查与锚点依据 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0701-01` | A → B | 生成 | 报告工作类型、引用、分支与所报提交先通过检查 | 间接覆盖：`tests/capabilities/result-review/service-import-and-callback.test.ts#importFixtureImplementationResult`，通过导入夹具对照旧代围栏、幂等与评审前取代 |
| `E-0701-02` | A → E | 追加 | 新结果记录随命令提交，同键可重放，提交后按围栏释放 | 间接覆盖：`tests/capabilities/result-review/service-import-and-callback.test.ts#importFixtureImplementationResult`，通过导入夹具对照旧代围栏、幂等与评审前取代 |
| `E-0701-03` | E → F | 读取 | 评审从历史构造单元，结果、决定和当前状态共同限定身份 | 间接覆盖：`tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts#inspectFixtureReview`，读取结果与回调后比较允许的决定 |
| `E-0701-04` | F → G | 取证 | 分别查看完成和回调 | 间接覆盖：`tests/capabilities/result-review/completion-after-replace.test.ts#inspectFixtureReview`，对照旧会话的结束、仅新会话停止及替换后再次报告 |
| `E-0701-05` | K → G | 经决定入口重读 | 决定命令通过 loadDecisionSources 重读，不能直接复用展示列表 | 间接覆盖：`tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts#IMPLEMENTATION_REVIEW_DECISION_TOOL`，额外登记证据后评审摘要仍相同，不传旧的流修订可以提交决定 |
| `E-0701-06` | K → L | 检查 | 复验独立检查与锚点依据，另查委托条目和凭证 | 间接覆盖：`tests/capabilities/result-review/rework-brake.test.ts#decideFixtureImplementation`，经决定入口验证第三次返工受阻与答复后恢复 |

实现返工累计两次后，第三次直接要求返工会被 rework-brake 拦住。Controller 可记升级，用户答复记入历史，再带 decision-recorded 的 resumption 恢复判断。见 `src/governance/demand/event-sourcing/demand-event-sourcing-decider.ts#assertReworkBrakeReleased`。

## 读到可选决定，为什么提交时还会被拒

`allowedDecisions` 由读取时能看到的事实推导。真正提交要重新读取历史，核对评审对象，并检查这次提交的材料。

| 变化 | 写入时核对什么 | 后果 |
| --- | --- | --- |
| 控制窗口另记一条证据 | `reviewUnitDigest` 仍指向同一份任务、结果与决定历史 | 省略预期流修订时可以按当前修订提交。显式传旧修订仍会被拒 |
| 目标在决定前更正报告 | 先按目标结果标识查当前结果，再比较评审单元摘要 | 按原结果标识找不到当前目标时，报 `result-unknown`。结果仍在、摘要不符时报 `review-unit-stale` |
| 报告是 `needs-review` | 展示时先看是否已有受管证据。提交接受时逐个核对验收锚点与证据标识 | 只要遗漏一个锚点或引用未登记的证据，接受就会被拒。还需确认工作完成 |
| 报告是 `completed` | 接受时可不另交锚点证据映射。主动提供时仍核对锚点和证据是否存在 | 目标的完成记录与控制窗口自己的检查仍须满足条件 |

具体顺序见 `src/capabilities/result-review/service.ts#loadDecisionSources`、`src/capabilities/result-review/decide.ts#deriveImplementationAllowedDecisions`。对照 `tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts#IMPLEMENTATION_REVIEW_DECISION_TOOL` 中的过期摘要、评审后新增证据与逐锚点绑定断言。

## 合同定位

- `src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`
- `src/contracts/schemas/governance/demand/controller-target-review-decided-event-data-v1.schema.json`

## 决定之后还有哪些路

| 控制窗口选择 | 后续动作与保留的依据 |
| --- | --- |
| 接受 | 目标进入已接受。其他目标、测试合同和整项覆盖仍各自检查 |
| 返工 | 保存需要修正的事项，下一次投递携带原决定的依据 |
| 搁置 | 记录阻塞原因。解除条件后指向原决定再评审，需要用户回答时一并带回回答 |
| 升级 | 同批记录等待用户的事实，收到并记录答复后再恢复这项评审 |

[哪些会话能证明完成](callback-trust-and-review.md) · [决定、退出与恢复路径](state-and-recovery.md) · [接受后紧接的操作](../10-end-to-end-business-flow/quick-and-follow-up.md)

[图谱目录](../README.md) · [报告与收尾分别依赖什么](./file-dependencies.md) · [从报告构造控制窗口回调](./runtime-call-flow.md) · [工作会话和控制会话证明不同事实](./callback-trust-and-review.md) · [完成、取消和续接的持久边界](./state-and-recovery.md) · [投递与落地](../06-implementation-delivery-review/README.md) · [测试合同](../08-real-environment-testing/README.md) · [业务接力](../10-end-to-end-business-flow/README.md) · [受管证据](../14-evidence/README.md)
