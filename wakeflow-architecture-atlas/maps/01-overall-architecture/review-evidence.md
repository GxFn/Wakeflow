---
diagramId: "ts-01-review-evidence"
viewType: "authority"
truthKind: "current-code"
reviewDepth: "L5"
verifiedAt: "2026-12-13"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/delivery/contract.ts", "src/capabilities/delivery/decide.ts", "src/capabilities/delivery/service.ts", "src/capabilities/demand/contract.ts", "src/capabilities/demand/lifecycle.ts", "src/capabilities/demand/service.ts", "src/capabilities/endpoint/contract.ts", "src/capabilities/endpoint/service.ts", "src/capabilities/evidence/contract.ts", "src/capabilities/evidence/service.ts", "src/capabilities/observation/contract.ts", "src/capabilities/observation/service.ts", "src/capabilities/pod/contract.ts", "src/capabilities/pod/service.ts", "src/capabilities/requirement/contract.ts", "src/capabilities/requirement/service.ts", "src/capabilities/result-review/contract.ts", "src/capabilities/result-review/decide.ts", "src/capabilities/result-review/service.ts", "src/capabilities/tasking/contract.ts", "src/capabilities/tasking/tool.ts", "src/capabilities/workspace/contract.ts", "src/capabilities/workspace/maintain-workspace.ts", "src/contracts/vocabulary/wakeflow-role-tool-access.ts", "src/contracts/vocabulary/wakeflow-tool-names.ts", "src/entrypoints/wakeflow-caller-role-gate.ts", "src/entrypoints/wakeflow-public-mcp-catalog.ts", "src/entrypoints/wakeflow-public-mcp-follow-up.ts", "src/entrypoints/wakeflow-public-mcp-quick-demand-contract.ts", "src/entrypoints/wakeflow-public-mcp-quick-demand.ts", "src/entrypoints/wakeflow-public-mcp-server.ts", "src/entrypoints/wakeflow-public-mcp-tool.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-board-inspection-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-board-inspection-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-demand-cancellation-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-demand-cancellation-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-demand-completion-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-demand-completion-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-demand-continuation-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-demand-continuation-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-demand-publication-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-demand-publication-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-implementation-review-decision-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-implementation-review-decision-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-maintenance-public-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-pod-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-pod-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-prepare-delivery-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-prepare-delivery-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-quick-demand-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-quick-demand-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-rearm-delivery-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-rearm-delivery-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-record-delivery-outcome-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-record-delivery-outcome-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-record-evidence-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-record-evidence-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-requirement-publication-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-status-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-result-import-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-result-import-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-result-review-inspection-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-result-review-inspection-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-test-review-decision-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-test-review-decision-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-verify-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-verify-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json"]
testPaths: ["tests/capabilities/demand/service.test.ts", "tests/capabilities/result-review/decide.test.ts", "tests/capabilities/tasking/service.test.ts", "tests/entrypoints/wakeflow-caller-role-gate.test.ts", "tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts", "tests/entrypoints/wakeflow-public-mcp-catalog.test.ts"]
refreshTriggers: [".dependency-cruiser.cjs", "src/contracts/vocabulary/wakeflow-tool-names.ts", "tooling/architecture/layer-map.cjs"]
sourceFingerprint: "sha256:af7b5900a17b5123e277221dac1d8c3105a5803a04c6114403e0c8172df856d9"
---

# 公共工具的合同与证据

完整目录里有 **21 个工具**。要核对“看得到工具”“请求交给了正确的工具”“业务确实写入”这三句话，需要三种不同的证据。

```mermaid
flowchart TB
  accTitle: 公共工具的合同与证据
  accDescr: 目录测试核对名字与顺序，替身测试核对运行时传递。
    L["工具目录"]
    B["协议适配"]
    P["规划工具"]
  L -->|"E-0104-01 检查绑定"| B
  L -->|"E-0104-02 另验实际规划"| P
```

### 本图术语说明

两条箭头表示测试范围。**替身**是测试提供的 `run` 函数，收下参数后主动抛错。它能让每个登记回调都走到错误出口，实际规划与重放由[规划切片测试](../05-tasking-slice/README.md)另验。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| L | `src/entrypoints/wakeflow-public-mcp-catalog.ts#WAKEFLOW_PUBLIC_TOOLS` | 工具目录 | 将具名工具按登记顺序冻结为数组 |
| B | `src/entrypoints/wakeflow-public-mcp-tool.ts#registerWakeflowPublicMcpCatalog` | 协议适配 | 把请求交工具，把返回值包装为协议结果 |
| P | `src/capabilities/tasking/tool.ts#PLAN_TARGET_TASK_TOOL` | 规划工具 | 合同与规格共同生成一次追加入口 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0104-01` | L → B | 检查绑定 | 测试逐项捕获 registerTool 并驱动替身 | `tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts#registerWakeflowPublicMcpCatalog`，断言 21 项均无 outputSchema，逐项核对宿主、信号、空写者戳和 unexpected 错误信封 |
| `E-0104-02` | L → P | 另验实际规划 | 规划夹具针对提交与重放，目录替身没有执行追加 | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，经规划夹具检查首次提交与同键重放 |

本次只阅读根测试。两个宿主的登录、会话效果、插件安装与远端运行均未验证，缺少本轮执行记录。

## 公共目录、合同和读者

目录顺序与 `src/contracts/vocabulary/wakeflow-tool-names.ts#WAKEFLOW_TOOL_NAMES` 对照。表中每一行的请求与结果都位于 `src/contracts/schemas/entrypoints/`，以同一词干分别接 `-request.schema.json` 和 `-result.schema.json`。完整工具集合不等于每个连接的可见子集。

| 工具与下钻 | 声明形状 | 登记合同 | Schema 词干 |
| --- | --- | --- | --- |
| [`wakeflow_maintain_workspace`](../03-configuration-workspace/README.md) | `effect` | `src/capabilities/workspace/contract.ts#MAINTAIN_WORKSPACE_CONTRACT` | `wakeflow-maintenance-public` |
| [`wakeflow_register_window_binding`](../12-endpoint/README.md) | `append` | `src/capabilities/endpoint/contract.ts#WINDOW_BINDING_CONTRACT` | `wakeflow-window-host-binding-registration` |
| [`wakeflow_publish_requirement`](../13-requirement/README.md) | `effect` | `src/capabilities/requirement/contract.ts#PUBLISH_REQUIREMENT_CONTRACT` | `wakeflow-requirement-publication` |
| [`wakeflow_inspect_board`](../13-requirement/README.md) | `read` | `src/capabilities/requirement/contract.ts#INSPECT_BOARD_CONTRACT` | `wakeflow-board-inspection` |
| [`wakeflow_create_demand`](../04-governance-event-sourcing/README.md) | `effect` | `src/capabilities/demand/contract.ts#CREATE_DEMAND_CONTRACT` | `wakeflow-demand-publication` |
| [`wakeflow_quick_demand`](../10-end-to-end-business-flow/README.md) | `effect` | `src/entrypoints/wakeflow-public-mcp-quick-demand-contract.ts#QUICK_DEMAND_CONTRACT` | `wakeflow-quick-demand` |
| [`wakeflow_complete_demand`](../07-review-rework-completion/README.md) | `effect` | `src/capabilities/demand/contract.ts#COMPLETE_DEMAND_CONTRACT` | `wakeflow-demand-completion` |
| [`wakeflow_cancel_demand`](../07-review-rework-completion/README.md) | `effect` | `src/capabilities/demand/contract.ts#CANCEL_DEMAND_CONTRACT` | `wakeflow-demand-cancellation` |
| [`wakeflow_continue_demand`](../07-review-rework-completion/README.md) | `effect` | `src/capabilities/demand/contract.ts#CONTINUE_DEMAND_CONTRACT` | `wakeflow-demand-continuation` |
| [`wakeflow_record_evidence`](../14-evidence/README.md) | `effect` | `src/capabilities/evidence/contract.ts#RECORD_EVIDENCE_CONTRACT` | `wakeflow-record-evidence` |
| [`wakeflow_plan_target_task`](../05-tasking-slice/README.md) | `append` | `src/capabilities/tasking/contract.ts#PLAN_TARGET_TASK_CONTRACT` | `wakeflow-target-task-planning` |
| [`wakeflow_prepare_delivery`](../06-implementation-delivery-review/README.md) | `append` | `src/capabilities/delivery/contract.ts#PREPARE_DELIVERY_CONTRACT` | `wakeflow-prepare-delivery` |
| [`wakeflow_record_delivery_outcome`](../06-implementation-delivery-review/README.md) | `append` | `src/capabilities/delivery/contract.ts#RECORD_DELIVERY_OUTCOME_CONTRACT` | `wakeflow-record-delivery-outcome` |
| [`wakeflow_rearm_delivery`](../06-implementation-delivery-review/README.md) | `append` | `src/capabilities/delivery/contract.ts#REARM_DELIVERY_CONTRACT` | `wakeflow-rearm-delivery` |
| [`wakeflow_import_target_result`](../07-review-rework-completion/README.md) | `append` | `src/capabilities/result-review/contract.ts#IMPORT_TARGET_RESULT_CONTRACT` | `wakeflow-target-result-import` |
| [`wakeflow_inspect_target_result_review`](../07-review-rework-completion/README.md) | `read` | `src/capabilities/result-review/contract.ts#INSPECT_TARGET_RESULT_REVIEW_CONTRACT` | `wakeflow-target-result-review-inspection` |
| [`wakeflow_record_implementation_review_decision`](../07-review-rework-completion/README.md) | `append` | `src/capabilities/result-review/contract.ts#IMPLEMENTATION_REVIEW_DECISION_CONTRACT` | `wakeflow-implementation-review-decision` |
| [`wakeflow_record_test_review_decision`](../08-real-environment-testing/README.md) | `append` | `src/capabilities/result-review/contract.ts#TEST_REVIEW_DECISION_CONTRACT` | `wakeflow-test-review-decision` |
| [`wakeflow_pod`](../15-pod/README.md) | `effect` | `src/capabilities/pod/contract.ts#POD_CONTRACT` | `wakeflow-pod` |
| [`wakeflow_status`](../16-observation/README.md) | `read` | `src/capabilities/observation/contract.ts#STATUS_CONTRACT` | `wakeflow-status` |
| [`wakeflow_verify`](../16-observation/README.md) | `read` | `src/capabilities/observation/contract.ts#VERIFY_CONTRACT` | `wakeflow-verify` |

## 换一个窗口能看到哪些工具

以服务启动时成功识别的角色为准。控制窗口保留完整目录，其余角色取下表中的子集。启动位置不足以唯一确定角色时也保留完整目录。一次请求进来后，服务会按请求根与执行目录[再次核对权限](../09-public-mcp-host-seams/runtime-call-flow.md#E-0903-03)。能在列表里看到工具，只证明它已登记。

| 目录角色 | 可见工具 |
| --- | --- |
| 控制 | 全部 |
| 设计 | `wakeflow_inspect_board`、`wakeflow_publish_requirement`、`wakeflow_status` |
| 产品 | `wakeflow_import_target_result`、`wakeflow_status` |
| 测试 | `wakeflow_import_target_result`、`wakeflow_record_evidence`、`wakeflow_status` |

对照 `src/contracts/vocabulary/wakeflow-role-tool-access.ts#WAKEFLOW_ROLE_TOOL_ACCESS` 与 `src/entrypoints/wakeflow-caller-role-gate.ts#createWakeflowCallerRoleGate`。测试 `tests/entrypoints/wakeflow-caller-role-gate.test.ts#createWakeflowCallerRoleGate` 第 99–122 行逐角色比较可调用集合。第 234–294 行的协议入口用例还核对了越权拒绝时工具执行器与写入前守卫的调用次数都为零。

## 按任务查工具和返回值

下表列举读者需要区分的操作和观察点。操作列也包含工作类型、确认阶段等阅读视角，不能直接把它们都当作请求字段。入口声明、请求与结果 Schema 的对应关系见[公共目录](review-evidence.md#公共目录合同和读者)。右侧链接指向当前操作的相关机制，测试覆盖范围按该条证据解读。

| 工具名 | 用途 | 操作或视角 | 核对输入 | 读取结果 | 相关依据 |
| --- | --- | --- | --- | --- | --- |
| `wakeflow_maintain_workspace` | 维护工作区 | preview | action 选初始化、重配、协调或分离，并给出 request。 | 核对 status 和 planDigest。计划中的窗口启动意图仍需宿主执行。 | [E-0301-01](../03-configuration-workspace/README.md#E-0301-01) |
| `wakeflow_maintain_workspace` | 维护工作区 | apply | 带回同一 action、request 和预览的 planDigest。 | 重算计划，摘要不符即拒绝。执行情况查 stepReceipts，重复应用会开启新事务。 | [E-0301-04](../03-configuration-workspace/README.md#E-0301-04) |
| `wakeflow_maintain_workspace` | 维护工作区 | recover | 按 operationId 找到中断的维护。 | 读取原意图，按原操作续做。恢复不分配新的操作号。 | [E-0301-06](../03-configuration-workspace/README.md#E-0301-06) |
| `wakeflow_register_window_binding` | 窗口绑定 | inspect | 用 windowId 查询逻辑窗口。 | 只读当前绑定、声明、位置和判断。目录标记为 append，这个操作走只读范围。 | [E-EP-01](../12-endpoint/README.md#E-EP-01) |
| `wakeflow_register_window_binding` | 窗口绑定 | register | 给出 windowId 和会话观察。 | 核对会话开始记录。返回 registered 或已登记的重放结果，未替宿主创建窗口。 | [E-EP-05](../12-endpoint/README.md#E-EP-05) |
| `wakeflow_register_window_binding` | 窗口绑定 | replace | 旧绑定标识、摘要与新的会话观察必须对上。 | 更新绑定。旧绑定已经改变时拒绝覆盖。 | [E-EP-06](../12-endpoint/README.md#E-EP-06) |
| `wakeflow_register_window_binding` | 窗口绑定 | relocate | 同一会话的窗格换位置，带旧绑定标识、摘要和观察。 | 在支持移位的传输中更新定位器，绑定仍指向同一会话。 | [E-EP-07](../12-endpoint/README.md#E-EP-07) |
| `wakeflow_register_window_binding` | 窗口绑定 | decommission | 窗口关闭后交回 closure 和原绑定依据。 | 校验关闭证据后移除绑定。关闭动作在宿主上完成。 | [E-EP-08](../12-endpoint/README.md#E-EP-08) |
| `wakeflow_register_window_binding` | 窗口绑定 | release-claim | 给出 expectedClaimDigest 和用于核对占用的 evidence。 | 校验声明归属、摘要与存活依据，成功时返回 claim-released。 | [E-EP-03](../12-endpoint/README.md#E-EP-03) |
| `wakeflow_publish_requirement` | 发布需求包 | publish | 按 package 准备需求正文、落地说明和用户确认。 | 发布后核对包的认领状态。刚上板可以是 pending 或 parked。 | [E-1301-02](../13-requirement/README.md#E-1301-02) |
| `wakeflow_publish_requirement` | 发布需求包 | activate | 按 requirementId 与 expectedStateDigest 定位原先搁置的包。 | 激活后清除搁置条件，进入待认领状态。 | [E-1351-01](../13-requirement/README.md#E-1351-01) |
| `wakeflow_publish_requirement` | 发布需求包 | withdraw | 带原状态摘要与撤回理由 reason。 | 本例撤回搁置的需求包，撤回后不再等待触发。 | [E-1351-05](../13-requirement/README.md#E-1351-05) |
| `wakeflow_publish_requirement` | 发布需求包 | recover | 按 operationId 查发布记录。 | 账本已发布时可补认领状态。只有暂存材料时不能据此认定发布成功。 | [E-1301-03](../13-requirement/README.md#E-1301-03) |
| `wakeflow_inspect_board` | 查看看板 | list | 按列表视图查看已发布的需求包。 | 看 counts、totalMatched 与 truncated。查询不会认领需求，派生页面也不决定认领状态。 | [E-1301-06](../13-requirement/README.md#E-1301-06) |
| `wakeflow_inspect_board` | 查看看板 | package | 按 requirementId 查单个包。 | package 给出认领状态，record 提供原始记录及成员依据。 | [E-1301-06](../13-requirement/README.md#E-1301-06) |
| `wakeflow_create_demand` | 认领并创建 | 认领 | 用 requirementId 指定待认领包，提供 demand。 | 创建和认领在同一发布事务中收尾，查看 disposition 与 publication。 | [E-0401-04](../04-governance-event-sourcing/README.md#E-0401-04) |
| `wakeflow_quick_demand` | 快速需求 | preview | 提供单一仓库、标题和请求，核对生成的摘要。 | 预览不写入。带确认与计划摘要的应用请求还会重算计划。 | [E-1003-01](../10-end-to-end-business-flow/runtime-call-flow.md#E-1003-01) |
| `wakeflow_quick_demand` | 快速需求 | apply | 带 confirmation 和 planDigest 继续。 | prepared 只到投递准备。若返回 stopped，按 stoppedAt 和 steps 核对已完成部分。 | [E-1003-05](../10-end-to-end-business-flow/runtime-call-flow.md#E-1003-05) |
| `wakeflow_complete_demand` | 完成归档 | 完成 | 给出 demandId。完成检查要核对验收覆盖与其他守卫。 | 查看 disposition、archive 和 package。完成事件与封存后的收尾分别查证。 | [E-0705-02](../07-review-rework-completion/state-and-recovery.md#E-0705-02) |
| `wakeflow_cancel_demand` | 取消工作 | 取消 | 给出 demandId 和 reason，先预览取消条件。 | 活动需求取消后有自己的终态事件，归档保留历史。 | [E-1005-04](../10-end-to-end-business-flow/state-and-recovery.md#E-1005-04) |
| `wakeflow_continue_demand` | 续接与回答 | continue | 指定已完成的需求与 continuation。 | 从归档恢复活动根并追加续接。原来的完成记录仍在，下一轮需规划。 | [E-0705-06](../07-review-rework-completion/state-and-recovery.md#E-0705-06) |
| `wakeflow_continue_demand` | 续接与回答 | record-decision | 提交对待决问题的 decision。 | 记录用户答复。目标还需要依据答复恢复评审。 | [E-0751-06](../07-review-rework-completion/state-and-recovery.md#E-0751-06) |
| `wakeflow_record_evidence` | 记录证据 | 记录 | 指定 demandId 和 selection。 | 重新核对内容，已记录的相同内容可返回 already-recorded。 | [E-1401-02](../14-evidence/README.md#E-1401-02) |
| `wakeflow_record_evidence` | 记录证据 | recover | 以 demandId 查找该项工作的发布日志。 | 已有匹配提交时继续发布与清理，先确认事件和记录再读回。 | [E-1403-01](../14-evidence/runtime-call-flow.md#E-1403-01) |
| `wakeflow_plan_target_task` | 规划任务 | 实现目标 | 在 taskPackage 中指定要实现的范围和验收锚点。 | 规划提交后核对 taskPackageProjection。拿到任务包还没有投递许可。 | [E-0503-02](../05-tasking-slice/runtime-call-flow.md#E-0503-02) |
| `wakeflow_plan_target_task` | 规划任务 | 测试目标 | 用测试任务包声明步骤、环境与设置策略。 | 先核对测试模式，再由合同决定测试范围。 | [E-0503-03](../05-tasking-slice/runtime-call-flow.md#E-0503-03) |
| `wakeflow_prepare_delivery` | 准备投递 | 签发许可 | 指定 targetTaskId 和 authored 工作说明。 | 检查 delivery 和 permit。签发许可时尚无送达证明。 | [E-SEND-02](../10-end-to-end-business-flow/README.md#E-SEND-02) |
| `wakeflow_record_delivery_outcome` | 记录投递结局 | 首次记录 | 按 deliveryId、claimDigest 提交发送事实。 | 判定看 outcome.disposition，证据看 evidenceKind。记录成功仍可能是 indeterminate。 | [E-0603-03](../06-implementation-delivery-review/runtime-call-flow.md#E-0603-03) |
| `wakeflow_record_delivery_outcome` | 记录投递结局 | 补充证据 | 当前结局不确定，后续找到匹配提示，用新操作键重新记录。 | 核对新结局和目标阶段。确认落地后仍要等工作报告。 | [E-0651-04](../06-implementation-delivery-review/state-and-recovery.md#E-0651-04) |
| `wakeflow_record_delivery_outcome` | 记录投递结局 | 显式解决 | 控制窗口对不确定结局提交 resolution。 | 明确接受时须引用能读到的匹配提示记录。单独的回读声明不够。 | [E-0603-05](../06-implementation-delivery-review/runtime-call-flow.md#E-0603-05) |
| `wakeflow_rearm_delivery` | 重新签发 | 目标 | 按 deliveryId 找原信封，核对拒绝阶段、代数和绑定。 | 签发新围栏并增加代数，投递标识和提示不变。 | [E-REARM-04](../06-implementation-delivery-review/state-and-recovery.md#E-REARM-04) |
| `wakeflow_rearm_delivery` | 重新签发 | 回调 | 提供结果回调对应的投递标识。 | 转入回调重发，分别检查静默条件与代数上限。 | [E-0604-04](../06-implementation-delivery-review/state-and-recovery.md#E-0604-04) |
| `wakeflow_import_target_result` | 导入工作报告 | 导入 | 用 deliveryId、claimDigest 和 report 关联投递与证据。 | 查看 result 和 callback。报告写入之后，控制窗口仍要独立评审。 | [E-0701-02](../07-review-rework-completion/README.md#E-0701-02) |
| `wakeflow_inspect_target_result_review` | 检查评审单元 | full | 指定 demandId 和 targetTaskId。默认返回完整任务包。 | reviewUnit 包含当前依据、完成观察和可选决定。查询本身不记录决定。 | [E-0701-03](../07-review-rework-completion/README.md#E-0701-03) |
| `wakeflow_inspect_target_result_review` | 检查评审单元 | summary | 指定 detail 为 summary。 | 任务包缩成身份、目标、锚点等摘要。送达控制窗口的回调与工作结束分开读取。 | [E-0701-04](../07-review-rework-completion/README.md#E-0701-04) |
| `wakeflow_record_implementation_review_decision` | 实现评审 | accept | 按 targetResultId 和 reviewUnitDigest 提交判断及独立检查。 | 实现目标进入 accepted。单个目标的通过不能直接证明整个需求已经归档。 | [E-0751-03](../07-review-rework-completion/state-and-recovery.md#E-0751-03) |
| `wakeflow_record_implementation_review_decision` | 实现评审 | rework | 给出需要纠正的失败检查。 | 返工受次数限制，下一份投递会受当前返工决定约束。 | [E-0751-04](../07-review-rework-completion/state-and-recovery.md#E-0751-04) |
| `wakeflow_record_implementation_review_decision` | 实现评审 | blocked | 记录受阻原因和等待条件。 | 保留等待事项，条件解除后要再提交评审决定。 | [E-0751-01](../07-review-rework-completion/state-and-recovery.md#E-0751-01) |
| `wakeflow_record_implementation_review_decision` | 实现评审 | escalate | 给出问题、选项与建议。 | 记录升级并等待用户答复。 | [E-0751-02](../07-review-rework-completion/state-and-recovery.md#E-0751-02) |
| `wakeflow_record_implementation_review_decision` | 实现评审 | thenPlan | 仅在 accept 时附带下一份规划，不能同时给 thenComplete。 | 先记接受决定，后续规划有独立结果。续步失败不会抹掉接受。 | [E-1004-03](../10-end-to-end-business-flow/quick-and-follow-up.md#E-1004-03) |
| `wakeflow_record_implementation_review_decision` | 实现评审 | thenComplete | 仅在 accept 时附带完成请求。 | 接受后再预览完成条件。若完成受阻，仍保留接受决定。 | [E-1004-04](../10-end-to-end-business-flow/quick-and-follow-up.md#E-1004-04) |
| `wakeflow_record_test_review_decision` | 测试评审 | accept | 检查合同全部步骤及工作会话的完成记录。 | 所有步骤均有效通过且完成已确认，才具备接受条件。 | [E-0803-01](../08-real-environment-testing/runtime-call-flow.md#E-0803-01) |
| `wakeflow_record_test_review_decision` | 测试评审 | request-another-attempt | 用 stepIds 点名重跑范围。 | 核对剩余次数。步骤都通过却缺完成记录时，另有重做条件。 | [E-0803-03](../08-real-environment-testing/runtime-call-flow.md#E-0803-03) |
| `wakeflow_record_test_review_decision` | 测试评审 | blocked | 报告为 blocked，或至少一步归为 environment。 | 搁置后要核对恢复条件。环境恢复后仍要检查步骤范围和尝试次数。 | [阻塞条件](../08-real-environment-testing/runtime-call-flow.md#什么情况下允许搁置) |
| `wakeflow_record_test_review_decision` | 测试评审 | escalate | 区分产品缺陷、测试合同问题和需要用户判断的问题。 | 产品缺陷走修复授权，合同缺陷另由用户决定是否替换。 | [E-0851-01](../08-real-environment-testing/step-working-set.md#E-0851-01) |
| `wakeflow_pod` | 隔离环境 | create | 用 intent 指定要建立的隔离环境。 | 检查派生窗口和工作树意图。是否已就绪还要核对绑定和检出。 | [E-1501-05](../15-pod/README.md#E-1501-05) |
| `wakeflow_pod` | 隔离环境 | close-request | 先核对归档与分支处置。 | 登记 closing，窗口定义仍保留。 | [E-1503-03](../15-pod/runtime-call-flow.md#E-1503-03) |
| `wakeflow_pod` | 隔离环境 | close-complete | 检查窗口已退役且工作树已移除。 | 通过检查才从配置移除，宿主绑定仍在或检出无法核实时会停止。 | [E-1503-04](../15-pod/runtime-call-flow.md#E-1503-04) |
| `wakeflow_pod` | 隔离环境 | recover | 按 podId 核对配置和清理回执。 | 配置已无这个 Pod 时可以清理遗留回执。 | [E-1503-08](../15-pod/runtime-call-flow.md#E-1503-08) |
| `wakeflow_status` | 查看进度 | 工作区 | 用 root 读取工作区概况。 | 查看 overall、domains 和 next。空列表还要区分该域是否可用。 | [E-1601-03](../16-observation/README.md#E-1601-03) |
| `wakeflow_status` | 查看进度 | 下一步 | 按当前工作与调用者环境查看候选动作。 | next 是当前观察下的一步，不能用作提交回执。 | [E-1601-05](../16-observation/README.md#E-1601-05) |
| `wakeflow_verify` | 严格核验 | 工作区 | 提供 root 读取门禁报告。 | 看 ok、summary 和 gates。只核验，不执行修复。 | [E-1601-06](../16-observation/README.md#E-1601-06) |
| `wakeflow_verify` | 严格核验 | 单项工作 | 额外指定 demandId。 | 另看 demand 中的单项报告，和工作区汇总分开核对。 | [E-1603-02](../16-observation/runtime-call-flow.md#E-1603-02) |

## 工具形状、执行模式与写入结果

| 目录形状 | 工具数 | 对照一个实际入口 |
| --- | ---: | --- |
| `read` | 4 | 状态、核验、看板、评审读取。公开调用仍会尝试记录用量 |
| `append` | 8 | 规划任务走事件追加。窗口登记也声明为 append，但 `src/capabilities/endpoint/service.ts#WINDOW_BINDING_SPEC` 对 inspect 选择 read，其他操作用 shared |
| `effect` | 9 | 快速需求在入口组合多个工具。它的四个业务步骤还会在认领阶段读取看板，见[组合入口依赖](../10-end-to-end-business-flow/file-dependencies.md) |

目录形状描述工具如何登记。哪一个分支会写入，由各工具的实际操作和模式选择决定。

发布事务中允许不带预览摘要直接应用的有创建 Demand、完成 Demand 和记录证据。创建时认领已有包，完成时仍执行核验。取消、续接和普通需求发布不取这个入口。

`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#WAKEFLOW_PUBLIC_TOOLS` 比较登记顺序、名称与成对合同。`tests/capabilities/demand/service.test.ts#COMPLETE_DEMAND_TOOL` 核对完成可以就地规划、取消仍需预览。

[图谱目录](../README.md) · [本专题](./README.md) · [从组合根到追加外壳的导入](./file-dependencies.md) · [目录注册与调用回调](./runtime-call-flow.md)
