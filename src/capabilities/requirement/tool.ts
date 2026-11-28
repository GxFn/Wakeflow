import { definePublicationTool } from "../../application/command/publication-tool.js";
import { defineReadTool } from "../../application/command/tool-definition.js";
import { INSPECT_BOARD_CONTRACT, PUBLISH_REQUIREMENT_CONTRACT } from "./contract.js";
import { INSPECT_BOARD_SPEC, PUBLISH_REQUIREMENT_SPEC } from "./service.js";

/** Wakeflow Capabilities / Requirement：本切片的公共工具，每个登记一次（ADR-0013 决定 B）。 */
export const PUBLISH_REQUIREMENT_TOOL = definePublicationTool(
  PUBLISH_REQUIREMENT_CONTRACT,
  PUBLISH_REQUIREMENT_SPEC,
);
export const INSPECT_BOARD_TOOL = defineReadTool(INSPECT_BOARD_CONTRACT, INSPECT_BOARD_SPEC);
