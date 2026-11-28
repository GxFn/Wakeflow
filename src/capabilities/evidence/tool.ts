import { definePublicationTool } from "../../application/command/publication-tool.js";
import { RECORD_EVIDENCE_CONTRACT } from "./contract.js";
import { RECORD_EVIDENCE_SPEC } from "./service.js";

/** Wakeflow Capabilities / Evidence：本切片的公共工具，登记一次（ADR-0013 决定 B）。 */
export const RECORD_EVIDENCE_TOOL = definePublicationTool(
  RECORD_EVIDENCE_CONTRACT,
  RECORD_EVIDENCE_SPEC,
);
