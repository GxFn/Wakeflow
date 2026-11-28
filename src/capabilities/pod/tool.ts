import { definePublicationTool } from "../../application/command/publication-tool.js";
import { POD_CONTRACT } from "./contract.js";
import { POD_SPEC } from "./service.js";

/** Wakeflow Capabilities / Pod：本切片的公共工具，每个登记一次（ADR-0013 决定 B）。 */
export const POD_TOOL = definePublicationTool(POD_CONTRACT, POD_SPEC);
