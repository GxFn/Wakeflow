import { defineTool } from "../../application/command/tool-definition.js";
import {
  PREPARE_DELIVERY_CONTRACT,
  REARM_DELIVERY_CONTRACT,
  RECORD_DELIVERY_OUTCOME_CONTRACT,
} from "./contract.js";
import {
  executePrepareDeliveryRequest,
  executeRearmDeliveryRequest,
  executeRecordDeliveryOutcomeRequest,
} from "./service.js";

/** Wakeflow Capabilities / Delivery：本切片的公共工具，每个登记一次（ADR-0013 决定 B）；追加外壳在批 A 换上。 */
export const PREPARE_DELIVERY_TOOL = defineTool(
  PREPARE_DELIVERY_CONTRACT,
  executePrepareDeliveryRequest,
);
export const RECORD_DELIVERY_OUTCOME_TOOL = defineTool(
  RECORD_DELIVERY_OUTCOME_CONTRACT,
  executeRecordDeliveryOutcomeRequest,
);
export const REARM_DELIVERY_TOOL = defineTool(REARM_DELIVERY_CONTRACT, executeRearmDeliveryRequest);
