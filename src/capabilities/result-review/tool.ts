import { defineReadTool } from "../../application/command/tool-definition.js";
import { INSPECT_TARGET_RESULT_REVIEW_CONTRACT } from "./contract.js";
import { INSPECT_TARGET_RESULT_REVIEW_SPEC } from "./service.js";

/** Wakeflow Capabilities / Result Review：本切片的公共工具，每个登记一次（ADR-0013 决定 B）。 */
export const INSPECT_TARGET_RESULT_REVIEW_TOOL = defineReadTool(
  INSPECT_TARGET_RESULT_REVIEW_CONTRACT,
  INSPECT_TARGET_RESULT_REVIEW_SPEC,
);
