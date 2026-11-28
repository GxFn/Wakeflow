import { defineTool } from "../../application/command/tool-definition.js";
import { PLAN_TARGET_TASK_CONTRACT } from "./contract.js";
import { executeTargetTaskPlanningPublicRequest } from "./service.js";

/** Wakeflow Capabilities / Tasking：本切片的公共工具，每个登记一次（ADR-0013 决定 B）；追加外壳在批 A 换上。 */
export const PLAN_TARGET_TASK_TOOL = defineTool(
  PLAN_TARGET_TASK_CONTRACT,
  executeTargetTaskPlanningPublicRequest,
);
