import { defineTool } from "../../application/command/tool-definition.js";
import { RECORD_EVIDENCE_CONTRACT } from "./contract.js";
import { executeRecordEvidenceRequest } from "./service.js";

/** Wakeflow Capabilities / Evidence：本切片的公共工具，登记一次（ADR-0013 决定 B）；发布事务的外壳在批 P 换上。 */
export const RECORD_EVIDENCE_TOOL = defineTool(
  RECORD_EVIDENCE_CONTRACT,
  executeRecordEvidenceRequest,
);
