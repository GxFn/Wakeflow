import {
  WAKEFLOW_BOARD_INSPECTION_REQUEST_SCHEMA,
  type WakeflowBoardInspectionRequestV1,
} from "../../contracts/generated/entrypoints/wakeflow-board-inspection-request.generated.js";
import { WAKEFLOW_BOARD_INSPECTION_RESULT_SCHEMA } from "../../contracts/generated/entrypoints/wakeflow-board-inspection-result.generated.js";
import {
  WAKEFLOW_REQUIREMENT_PUBLICATION_REQUEST_SCHEMA,
  type WakeflowRequirementPublicationRequestV1,
} from "../../contracts/generated/entrypoints/wakeflow-requirement-publication-request.generated.js";
import { WAKEFLOW_REQUIREMENT_PUBLICATION_RESULT_SCHEMA } from "../../contracts/generated/entrypoints/wakeflow-requirement-publication-result.generated.js";
import { wakeflowToolContract } from "../../kernel/tool-registry.js";

/**
 * Wakeflow Capabilities / Requirement：需求包的公共合同（能力卡 3，ADR-0011）。
 *
 * 两个工具：`wakeflow_publish_requirement`（效果型：publish、activate、withdraw；
 * preview、apply、recover）与 `wakeflow_inspect_board`（读：list、package）。
 */

export const WAKEFLOW_REQUIREMENT_PUBLIC_SCHEMA_VERSION = 1 as const;

export type RequirementPublicationRequest = Readonly<WakeflowRequirementPublicationRequestV1>;
export type BoardInspectionRequest = Readonly<WakeflowBoardInspectionRequestV1>;

/** 本切片两个工具的合同；登记在 `tool.ts`，请求与结果的类型从两份 Schema 推出。 */
export const PUBLISH_REQUIREMENT_CONTRACT = wakeflowToolContract({
  name: "wakeflow_publish_requirement",
  title: "Publish Wakeflow Requirement Package",
  description:
    "Publish one requirement package as the single handoff. publish: preview reads requirement.md, landing.md, and text attachments from the Design surface, checks the required sections for the demand type, scans privacy, and returns the one-page summary the user confirms (confirmation point 1). After the user's yes, fill the user-confirmation section and preview again with confirmation.confirmedAt: only that preview returns the planDigest apply needs. apply writes the immutable ledger record and puts a pending or parked row on the board in one call; recover re-derives the board row from that record by operationId (the requirementId). activate and withdraw move a package on the board with CAS. Wakeflow never creates a Demand here.",
  shape: "effect",
  destructive: true,
  requestSchema: WAKEFLOW_REQUIREMENT_PUBLICATION_REQUEST_SCHEMA,
  resultSchema: WAKEFLOW_REQUIREMENT_PUBLICATION_RESULT_SCHEMA,
});

export const INSPECT_BOARD_CONTRACT = wakeflowToolContract({
  name: "wakeflow_inspect_board",
  title: "Inspect Wakeflow Requirement Board",
  description:
    "Read the requirement board: list returns published packages sorted by priority, publish time, and id with their claim status and counts per status; package returns one package's claim state plus its record header, member digests, and section anchors for planning references. Reads only; never claims.",
  shape: "read",
  destructive: false,
  requestSchema: WAKEFLOW_BOARD_INSPECTION_REQUEST_SCHEMA,
  resultSchema: WAKEFLOW_BOARD_INSPECTION_RESULT_SCHEMA,
});
