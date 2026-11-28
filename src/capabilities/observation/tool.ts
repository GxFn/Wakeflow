import { defineReadTool } from "../../application/command/tool-definition.js";
import { STATUS_CONTRACT, VERIFY_CONTRACT } from "./contract.js";
import { STATUS_SPEC, VERIFY_SPEC } from "./service.js";

/** Wakeflow Capabilities / Observation：本切片的公共工具，每个登记一次（ADR-0013 决定 B）。 */
export const STATUS_TOOL = defineReadTool(STATUS_CONTRACT, STATUS_SPEC);
export const VERIFY_TOOL = defineReadTool(VERIFY_CONTRACT, VERIFY_SPEC);
