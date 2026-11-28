import { definePublicationTool } from "../../application/command/publication-tool.js";
import { MAINTAIN_WORKSPACE_CONTRACT } from "./contract.js";
import { MAINTAIN_WORKSPACE_SPEC } from "./maintain-workspace.js";

/** Wakeflow Capabilities / Workspace：本切片的公共工具，登记一次（ADR-0013 决定 B）。 */
export const MAINTAIN_WORKSPACE_TOOL = definePublicationTool(
  MAINTAIN_WORKSPACE_CONTRACT,
  MAINTAIN_WORKSPACE_SPEC,
);
