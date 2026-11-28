import {
  WAKEFLOW_PREPARE_DELIVERY_REQUEST_SCHEMA,
  type WakeflowPrepareDeliveryRequestV1,
} from "../../contracts/generated/entrypoints/wakeflow-prepare-delivery-request.generated.js";
import {
  WAKEFLOW_PREPARE_DELIVERY_RESULT_SCHEMA,
  type WakeflowPrepareDeliveryResultV1,
} from "../../contracts/generated/entrypoints/wakeflow-prepare-delivery-result.generated.js";
import {
  WAKEFLOW_REARM_DELIVERY_REQUEST_SCHEMA,
  type WakeflowRearmDeliveryRequestV1,
} from "../../contracts/generated/entrypoints/wakeflow-rearm-delivery-request.generated.js";
import {
  WAKEFLOW_REARM_DELIVERY_RESULT_SCHEMA,
  type WakeflowRearmDeliveryResultV1,
} from "../../contracts/generated/entrypoints/wakeflow-rearm-delivery-result.generated.js";
import {
  WAKEFLOW_RECORD_DELIVERY_OUTCOME_REQUEST_SCHEMA,
  type WakeflowRecordDeliveryOutcomeRequestV1,
} from "../../contracts/generated/entrypoints/wakeflow-record-delivery-outcome-request.generated.js";
import {
  WAKEFLOW_RECORD_DELIVERY_OUTCOME_RESULT_SCHEMA,
  type WakeflowRecordDeliveryOutcomeResultV1,
} from "../../contracts/generated/entrypoints/wakeflow-record-delivery-outcome-result.generated.js";
import { wakeflowToolContract } from "../../kernel/tool-registry.js";

/**
 * Wakeflow Capabilities / Delivery：投递切片的公共合同（能力卡 6，ADR-0009，ADR-0012 D1 D2）。
 *
 * 三个追加型工具：`wakeflow_prepare_delivery`（取得声明、渲染 prompt、签发一次性许可）、
 * `wakeflow_record_delivery_outcome`（按 hook 记录派生处置）、`wakeflow_rearm_delivery`
 * （同信封新代际，上限三次）。宿主效果由 Agent 执行；Wakeflow 只出内容与准入证据。
 */

export const WAKEFLOW_DELIVERY_PUBLIC_SCHEMA_VERSION = 1 as const;

export type PrepareDeliveryRequest = Readonly<WakeflowPrepareDeliveryRequestV1>;
export type PrepareDeliveryResult = Readonly<WakeflowPrepareDeliveryResultV1>;
export type RecordDeliveryOutcomeRequest = Readonly<WakeflowRecordDeliveryOutcomeRequestV1>;
export type RecordDeliveryOutcomeResult = Readonly<WakeflowRecordDeliveryOutcomeResultV1>;
export type RearmDeliveryRequest = Readonly<WakeflowRearmDeliveryRequestV1>;
export type RearmDeliveryResult = Readonly<WakeflowRearmDeliveryResultV1>;

/** 本切片三个工具的合同；登记在 `tool.ts`，请求与结果的类型从两份 Schema 推出。 */
export const PREPARE_DELIVERY_CONTRACT = wakeflowToolContract({
  name: "wakeflow_prepare_delivery",
  title: "Prepare Wakeflow Delivery",
  description:
    "Prepare one delivery for a planned, rework-requested, product-defect-rework-requested, test-another-attempt-requested, or rejected-before-send (rearm-exhausted) target in one call with a client idempotency key: Wakeflow takes the window work claim, renders the prompt skeleton around the Controller's goal, focus, and boundary, appends the envelope with its fence token, and returns the one-shot permit (prompt, host action, fence). Implementation and test targets share this tool. Sending is the Agent host effect; record it with wakeflow_record_delivery_outcome.",
  shape: "append",
  destructive: false,
  requestSchema: WAKEFLOW_PREPARE_DELIVERY_REQUEST_SCHEMA,
  resultSchema: WAKEFLOW_PREPARE_DELIVERY_RESULT_SCHEMA,
});

export const RECORD_DELIVERY_OUTCOME_CONTRACT = wakeflowToolContract({
  name: "wakeflow_record_delivery_outcome",
  title: "Record Wakeflow Delivery Outcome",
  description:
    "Record the outcome of one delivery generation identified by deliveryId and its fence claimDigest. Pass the helper's outcomeFile as outcome, or give attempt and observedAt yourself. Wakeflow derives the disposition from evidence: accepted only from the target session's user-prompt-submit hook record with the envelope's prompt digest, a Codex host send-call return, or a Controller resolution of an indeterminate delivery; rejected-before-send only from a send call that failed without touching the session or a Controller resolution as not landed (the claim is released); everything else stays indeterminate with the claim retained. Call again with a new idempotency key when landing evidence arrives later.",
  shape: "append",
  destructive: true,
  requestSchema: WAKEFLOW_RECORD_DELIVERY_OUTCOME_REQUEST_SCHEMA,
  resultSchema: WAKEFLOW_RECORD_DELIVERY_OUTCOME_RESULT_SCHEMA,
});

export const REARM_DELIVERY_CONTRACT = wakeflowToolContract({
  name: "wakeflow_rearm_delivery",
  title: "Rearm Wakeflow Delivery",
  description:
    "Rearm one delivery. Target mode: a target deliveryId whose current generation is rejected-before-send keeps its envelope and prompt, gets a fresh window work claim and fence, the generation increases by one, and the permit is re-issued; at most three rearms per envelope, then prepare the target again. Callback mode: the callback deliveryId of a result-reported or test-result-reported target has its wake-controller callback permit re-issued against the current Controller binding, with no claim or fence. Never performs the host effect.",
  shape: "append",
  destructive: false,
  requestSchema: WAKEFLOW_REARM_DELIVERY_REQUEST_SCHEMA,
  resultSchema: WAKEFLOW_REARM_DELIVERY_RESULT_SCHEMA,
});
