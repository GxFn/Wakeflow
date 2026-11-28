import { defineTool } from "../../application/command/tool-definition.js";
import { POD_CONTRACT } from "./contract.js";
import { executePodRequest } from "./service.js";

/** Wakeflow Capabilities / Pod：本切片的公共工具，每个登记一次（ADR-0013 决定 B）。 */
export const POD_TOOL = defineTool(POD_CONTRACT, executePodRequest);
