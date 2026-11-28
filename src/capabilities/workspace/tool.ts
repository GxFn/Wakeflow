import { defineTool } from "../../application/command/tool-definition.js";
import { MAINTAIN_WORKSPACE_CONTRACT } from "./contract.js";
import { runMaintenance } from "./maintain-workspace.js";

/** Wakeflow Capabilities / Workspace：本切片的公共工具，登记一次（ADR-0013 决定 B）；发布事务的外壳在批 P 换上。 */
export const MAINTAIN_WORKSPACE_TOOL = defineTool(MAINTAIN_WORKSPACE_CONTRACT, runMaintenance);
