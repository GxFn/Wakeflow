import { defineReadTool, defineTool } from "../../application/command/tool-definition.js";
import {
  IMPLEMENTATION_REVIEW_DECISION_CONTRACT,
  IMPORT_TARGET_RESULT_CONTRACT,
  INSPECT_TARGET_RESULT_REVIEW_CONTRACT,
  TEST_REVIEW_DECISION_CONTRACT,
} from "./contract.js";
import {
  executeImplementationReviewDecisionRequest,
  executeTargetResultImportRequest,
  executeTestReviewDecisionRequest,
  INSPECT_TARGET_RESULT_REVIEW_SPEC,
} from "./service.js";

/** Wakeflow Capabilities / Result Review：本切片的公共工具，每个登记一次（ADR-0013 决定 B）；追加外壳在批 A 换上。 */
export const IMPORT_TARGET_RESULT_TOOL = defineTool(
  IMPORT_TARGET_RESULT_CONTRACT,
  executeTargetResultImportRequest,
);
export const INSPECT_TARGET_RESULT_REVIEW_TOOL = defineReadTool(
  INSPECT_TARGET_RESULT_REVIEW_CONTRACT,
  INSPECT_TARGET_RESULT_REVIEW_SPEC,
);
export const IMPLEMENTATION_REVIEW_DECISION_TOOL = defineTool(
  IMPLEMENTATION_REVIEW_DECISION_CONTRACT,
  executeImplementationReviewDecisionRequest,
);
export const TEST_REVIEW_DECISION_TOOL = defineTool(
  TEST_REVIEW_DECISION_CONTRACT,
  executeTestReviewDecisionRequest,
);
