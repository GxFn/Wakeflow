import type { WakeflowTool } from "../application/command/tool-definition.js";
import {
  PREPARE_DELIVERY_TOOL,
  REARM_DELIVERY_TOOL,
  RECORD_DELIVERY_OUTCOME_TOOL,
} from "../capabilities/delivery/tool.js";
import {
  CANCEL_DEMAND_TOOL,
  COMPLETE_DEMAND_TOOL,
  CONTINUE_DEMAND_TOOL,
  CREATE_DEMAND_TOOL,
} from "../capabilities/demand/tool.js";
import { WINDOW_BINDING_TOOL } from "../capabilities/endpoint/tool.js";
import { RECORD_EVIDENCE_TOOL } from "../capabilities/evidence/tool.js";
import { STATUS_TOOL, VERIFY_TOOL } from "../capabilities/observation/tool.js";
import { POD_TOOL } from "../capabilities/pod/tool.js";
import { INSPECT_BOARD_TOOL, PUBLISH_REQUIREMENT_TOOL } from "../capabilities/requirement/tool.js";
import {
  IMPLEMENTATION_REVIEW_DECISION_TOOL,
  IMPORT_TARGET_RESULT_TOOL,
  INSPECT_TARGET_RESULT_REVIEW_TOOL,
  TEST_REVIEW_DECISION_TOOL,
} from "../capabilities/result-review/tool.js";
import { PLAN_TARGET_TASK_TOOL } from "../capabilities/tasking/tool.js";
import { MAINTAIN_WORKSPACE_TOOL } from "../capabilities/workspace/tool.js";
import type { WakeflowToolName } from "../contracts/vocabulary/wakeflow-tool-names.js";
import { withFollowUp, withWorkspaceNext } from "./wakeflow-public-mcp-follow-up.js";
import { QUICK_DEMAND_TOOL } from "./wakeflow-public-mcp-quick-demand.js";

// 归档之后的 `next` 是工作区的下一步（1.4.13 N，H62）：完成与取消各包一次，接受之后接着完成的那一步用同一个。
const COMPLETE_DEMAND = withWorkspaceNext(COMPLETE_DEMAND_TOOL, STATUS_TOOL);

/**
 * Wakeflow Entrypoint / MCP：公共工具的目录（ADR-0013 决定 B、C；主题 C 批 R）。
 *
 * 每个工具在自己切片的 `tool.ts` 里登记一次；这里只按名字收齐。映射类型让漏掉、多出或名字对不上的工具成为
 * 编译错误；组合工具（快速 Demand、接受之后的续接一步）从切片的 `tool.ts` 取内层工具。边界说明放在 server
 * instructions 与技能里，不再逐个工具重复（ADR-0004）。
 */
const TOOLS_BY_NAME: { readonly [Name in WakeflowToolName]: WakeflowTool<Name> } = {
  wakeflow_maintain_workspace: MAINTAIN_WORKSPACE_TOOL,
  wakeflow_register_window_binding: WINDOW_BINDING_TOOL,
  wakeflow_publish_requirement: PUBLISH_REQUIREMENT_TOOL,
  wakeflow_inspect_board: INSPECT_BOARD_TOOL,
  wakeflow_create_demand: CREATE_DEMAND_TOOL,
  wakeflow_quick_demand: QUICK_DEMAND_TOOL,
  wakeflow_complete_demand: COMPLETE_DEMAND,
  wakeflow_cancel_demand: withWorkspaceNext(CANCEL_DEMAND_TOOL, STATUS_TOOL),
  wakeflow_continue_demand: CONTINUE_DEMAND_TOOL,
  wakeflow_record_evidence: RECORD_EVIDENCE_TOOL,
  wakeflow_plan_target_task: PLAN_TARGET_TASK_TOOL,
  wakeflow_prepare_delivery: PREPARE_DELIVERY_TOOL,
  wakeflow_record_delivery_outcome: RECORD_DELIVERY_OUTCOME_TOOL,
  wakeflow_rearm_delivery: REARM_DELIVERY_TOOL,
  wakeflow_import_target_result: IMPORT_TARGET_RESULT_TOOL,
  wakeflow_inspect_target_result_review: INSPECT_TARGET_RESULT_REVIEW_TOOL,
  // 接受之后紧接着的一步（ADR-0029 决定 9、10）：accept 带着 thenPlan 就接着规划下一份，带着 thenComplete
  // 就接着完成并归档。
  wakeflow_record_implementation_review_decision: withFollowUp(
    IMPLEMENTATION_REVIEW_DECISION_TOOL,
    { plan: PLAN_TARGET_TASK_TOOL, complete: COMPLETE_DEMAND },
  ),
  wakeflow_record_test_review_decision: TEST_REVIEW_DECISION_TOOL,
  wakeflow_pod: POD_TOOL,
  wakeflow_status: STATUS_TOOL,
  wakeflow_verify: VERIFY_TOOL,
};

/** 全部公共工具；`tools/list` 的次序就是上面键的次序（字符串键保持插入次序）。 */
export const WAKEFLOW_PUBLIC_TOOLS: readonly WakeflowTool[] = Object.freeze(
  Object.values(TOOLS_BY_NAME),
);
