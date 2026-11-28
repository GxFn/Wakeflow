import { defineOperationTool } from "../../application/command/tool-definition.js";
import { WINDOW_BINDING_CONTRACT } from "./contract.js";
import { WINDOW_BINDING_SPEC } from "./service.js";

/** Wakeflow Capabilities / Endpoint：本切片的公共工具，每个登记一次（ADR-0013 决定 B）。 */
export const WINDOW_BINDING_TOOL = defineOperationTool(
  WINDOW_BINDING_CONTRACT,
  WINDOW_BINDING_SPEC,
);
