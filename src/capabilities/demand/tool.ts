import { defineTool } from "../../application/command/tool-definition.js";
import {
  CANCEL_DEMAND_CONTRACT,
  COMPLETE_DEMAND_CONTRACT,
  CONTINUE_DEMAND_CONTRACT,
  CREATE_DEMAND_CONTRACT,
} from "./contract.js";
import {
  executeDemandCancellationRequest,
  executeDemandCompletionRequest,
  executeDemandContinuationRequest,
} from "./lifecycle.js";
import { executeDemandCreationRequest } from "./service.js";

/** Wakeflow Capabilities / Demand：本切片的公共工具，每个登记一次（ADR-0013 决定 B）；发布事务的外壳在批 P 换上。 */
export const CREATE_DEMAND_TOOL = defineTool(CREATE_DEMAND_CONTRACT, executeDemandCreationRequest);
export const COMPLETE_DEMAND_TOOL = defineTool(
  COMPLETE_DEMAND_CONTRACT,
  executeDemandCompletionRequest,
);
export const CANCEL_DEMAND_TOOL = defineTool(
  CANCEL_DEMAND_CONTRACT,
  executeDemandCancellationRequest,
);
export const CONTINUE_DEMAND_TOOL = defineTool(
  CONTINUE_DEMAND_CONTRACT,
  executeDemandContinuationRequest,
);
