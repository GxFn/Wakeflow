/**
 * Wakeflow Contracts / Vocabulary：公共工具名的唯一清单（ADR-0013 决定 C，主题 C 批 N）。
 *
 * 顺序就是 `tools/list` 的顺序（由目录的摘要固定）。每一层读的是它的闭合联合类型：`next` 的前沿表、
 * 角色的工具归属与各结果的 `suggestedTool` 都只能点名这里列出的工具。数组本身不导出：生产代码只需要类型。
 */
const WAKEFLOW_TOOL_NAMES = [
  "wakeflow_maintain_workspace",
  "wakeflow_register_window_binding",
  "wakeflow_publish_requirement",
  "wakeflow_inspect_board",
  "wakeflow_create_demand",
  "wakeflow_quick_demand",
  "wakeflow_complete_demand",
  "wakeflow_cancel_demand",
  "wakeflow_continue_demand",
  "wakeflow_record_evidence",
  "wakeflow_plan_target_task",
  "wakeflow_prepare_delivery",
  "wakeflow_record_delivery_outcome",
  "wakeflow_rearm_delivery",
  "wakeflow_import_target_result",
  "wakeflow_inspect_target_result_review",
  "wakeflow_record_implementation_review_decision",
  "wakeflow_record_test_review_decision",
  "wakeflow_pod",
  "wakeflow_status",
  "wakeflow_verify",
] as const;

export type WakeflowToolName = (typeof WAKEFLOW_TOOL_NAMES)[number];
