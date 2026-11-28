import { defineDemandAppendTool } from "../../application/command/demand-append-tool.js";
import {
  PREPARE_DELIVERY_CONTRACT,
  REARM_DELIVERY_CONTRACT,
  RECORD_DELIVERY_OUTCOME_CONTRACT,
} from "./contract.js";
import {
  PREPARE_DELIVERY_SPEC,
  REARM_DELIVERY_SPEC,
  RECORD_DELIVERY_OUTCOME_SPEC,
} from "./service.js";

/** Wakeflow Capabilities / Delivery：本切片的公共工具，每个登记一次（ADR-0013 决定 B），都是追加工具。 */
export const PREPARE_DELIVERY_TOOL = defineDemandAppendTool(
  PREPARE_DELIVERY_CONTRACT,
  PREPARE_DELIVERY_SPEC,
);
export const RECORD_DELIVERY_OUTCOME_TOOL = defineDemandAppendTool(
  RECORD_DELIVERY_OUTCOME_CONTRACT,
  RECORD_DELIVERY_OUTCOME_SPEC,
);
export const REARM_DELIVERY_TOOL = defineDemandAppendTool(
  REARM_DELIVERY_CONTRACT,
  REARM_DELIVERY_SPEC,
);
