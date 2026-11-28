import { defineReadTool, defineTool } from "../../application/command/tool-definition.js";
import { INSPECT_BOARD_CONTRACT, PUBLISH_REQUIREMENT_CONTRACT } from "./contract.js";
import { executeRequirementPublicationRequest, INSPECT_BOARD_SPEC } from "./service.js";

/** Wakeflow Capabilities / Requirement：本切片的公共工具，每个登记一次（ADR-0013 决定 B）；发布事务的外壳在批 P 换上。 */
export const PUBLISH_REQUIREMENT_TOOL = defineTool(
  PUBLISH_REQUIREMENT_CONTRACT,
  executeRequirementPublicationRequest,
);
export const INSPECT_BOARD_TOOL = defineReadTool(INSPECT_BOARD_CONTRACT, INSPECT_BOARD_SPEC);
