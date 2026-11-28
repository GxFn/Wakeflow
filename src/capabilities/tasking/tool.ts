import { defineDemandAppendTool } from "../../application/command/demand-append-tool.js";
import { PLAN_TARGET_TASK_CONTRACT } from "./contract.js";
import { PLAN_TARGET_TASK_SPEC } from "./service.js";

/** Wakeflow Capabilities / Tasking：本切片的公共工具，登记一次（ADR-0013 决定 B），是追加工具。 */
export const PLAN_TARGET_TASK_TOOL = defineDemandAppendTool(
  PLAN_TARGET_TASK_CONTRACT,
  PLAN_TARGET_TASK_SPEC,
);
