import { definePublicationTool } from "../../application/command/publication-tool.js";
import {
  CANCEL_DEMAND_CONTRACT,
  COMPLETE_DEMAND_CONTRACT,
  CONTINUE_DEMAND_CONTRACT,
  CREATE_DEMAND_CONTRACT,
} from "./contract.js";
import { CANCEL_DEMAND_SPEC, COMPLETE_DEMAND_SPEC, CONTINUE_DEMAND_SPEC } from "./lifecycle.js";
import { CREATE_DEMAND_SPEC } from "./service.js";

/** Wakeflow Capabilities / Demand：本切片的公共工具，每个登记一次（ADR-0013 决定 B）。 */
export const CREATE_DEMAND_TOOL = definePublicationTool(CREATE_DEMAND_CONTRACT, CREATE_DEMAND_SPEC);
export const COMPLETE_DEMAND_TOOL = definePublicationTool(
  COMPLETE_DEMAND_CONTRACT,
  COMPLETE_DEMAND_SPEC,
);
export const CANCEL_DEMAND_TOOL = definePublicationTool(CANCEL_DEMAND_CONTRACT, CANCEL_DEMAND_SPEC);
export const CONTINUE_DEMAND_TOOL = definePublicationTool(
  CONTINUE_DEMAND_CONTRACT,
  CONTINUE_DEMAND_SPEC,
);
