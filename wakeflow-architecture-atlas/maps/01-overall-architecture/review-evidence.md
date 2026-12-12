---
diagramId: "ts-01-review-evidence"
viewType: "authority"
truthKind: "current-code"
reviewDepth: "L5"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/delivery/contract.ts", "src/capabilities/demand/contract.ts", "src/capabilities/demand/lifecycle.ts", "src/capabilities/demand/service.ts", "src/capabilities/endpoint/contract.ts", "src/capabilities/endpoint/service.ts", "src/capabilities/evidence/contract.ts", "src/capabilities/evidence/service.ts", "src/capabilities/observation/contract.ts", "src/capabilities/pod/contract.ts", "src/capabilities/requirement/contract.ts", "src/capabilities/result-review/contract.ts", "src/capabilities/tasking/contract.ts", "src/capabilities/tasking/tool.ts", "src/capabilities/workspace/contract.ts", "src/contracts/vocabulary/wakeflow-tool-names.ts", "src/entrypoints/wakeflow-public-mcp-catalog.ts", "src/entrypoints/wakeflow-public-mcp-follow-up.ts", "src/entrypoints/wakeflow-public-mcp-quick-demand-contract.ts", "src/entrypoints/wakeflow-public-mcp-tool.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-board-inspection-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-board-inspection-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-demand-cancellation-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-demand-cancellation-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-demand-completion-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-demand-completion-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-demand-continuation-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-demand-continuation-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-demand-publication-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-demand-publication-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-implementation-review-decision-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-implementation-review-decision-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-maintenance-public-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-pod-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-pod-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-prepare-delivery-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-prepare-delivery-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-quick-demand-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-quick-demand-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-rearm-delivery-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-rearm-delivery-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-record-delivery-outcome-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-record-delivery-outcome-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-record-evidence-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-record-evidence-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-requirement-publication-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-status-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-result-import-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-result-import-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-result-review-inspection-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-result-review-inspection-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-test-review-decision-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-test-review-decision-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-verify-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-verify-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json"]
testPaths: ["tests/capabilities/demand/service.test.ts", "tests/capabilities/tasking/service.test.ts", "tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts", "tests/entrypoints/wakeflow-public-mcp-catalog.test.ts"]
refreshTriggers: ["tooling/architecture/layer-map.cjs", ".dependency-cruiser.cjs", "src/contracts/vocabulary/wakeflow-tool-names.ts"]
sourceFingerprint: "sha256:ad6561e0377948a40d7ac20feb7427fec126065e870dd4fc3e3d3c4cfa92b644"
---

# 公共工具的合同与证据

工具目录拥有登记次序，各切片的合同限定请求和结果。目录测试与替身测试分别核对这两层接线。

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

替身是测试提供的 run 实现。下游是否追加取决于真实合同和命令，见 05。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| L | `src/entrypoints/wakeflow-public-mcp-catalog.ts#WAKEFLOW_PUBLIC_TOOLS` | 工具目录 | 将具名工具按登记顺序冻结为数组 |
| B | `src/entrypoints/wakeflow-public-mcp-tool.ts#registerWakeflowPublicMcpCatalog` | 协议适配 | 把请求交工具，把返回值包装为协议结果 |
| P | `src/capabilities/tasking/tool.ts#PLAN_TARGET_TASK_TOOL` | 规划工具 | 合同与规格共同生成一次追加入口 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0104-01` | L → B | 检查绑定 | 测试逐项捕获 registerTool 并驱动替身 | `tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts#registerWakeflowPublicMcpCatalog`，捕获登记回调并核对同名替身收到的运行时、信号与写者戳 |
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

read、append、effect 是目录注解所用的调用形状。登记窗口的合同声明 append，inspect 分支仍以 read 打开。快速需求在入口组合四个工具。实现评审工具由目录加上接受后续步。

发布事务中允许不带预览摘要直接应用的有创建 Demand、完成 Demand 和记录证据。创建时认领已有包，完成时仍执行核验。取消、续接和普通需求发布不取这个入口。

`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#WAKEFLOW_PUBLIC_TOOLS` 比较登记顺序、名称与成对合同。`tests/capabilities/demand/service.test.ts#COMPLETE_DEMAND_TOOL` 核对完成可以就地规划、取消仍需预览。

[图谱目录](../README.md) · [本专题](./README.md) · [从组合根到追加外壳的导入](./file-dependencies.md) · [目录注册与调用回调](./runtime-call-flow.md)
