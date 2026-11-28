import { WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA } from "../../../contracts/generated/foundation/portable-resource-path.generated.js";
import { WAKEFLOW_SHA256_DIGEST_SCHEMA } from "../../../contracts/generated/foundation/sha256-digest.generated.js";
import { WAKEFLOW_UTC_INSTANT_SCHEMA } from "../../../contracts/generated/foundation/utc-instant.generated.js";
import { WAKEFLOW_DECISION_RECORDED_EVENT_DATA_V1_SCHEMA } from "../../../contracts/generated/governance/demand/decision-recorded-event-data-v1.generated.js";
import { WAKEFLOW_DEMAND_CONTINUED_EVENT_DATA_V1_SCHEMA } from "../../../contracts/generated/governance/demand/demand-continued-event-data-v1.generated.js";
import { WAKEFLOW_DEMAND_ESCALATED_EVENT_DATA_V1_SCHEMA } from "../../../contracts/generated/governance/demand/demand-escalated-event-data-v1.generated.js";
import { parseWakeflowDurableIdOfKind, } from "../../../contracts/identity/wakeflow-durable-id.js";
import { parseSha256Digest } from "../../../foundation/crypto/sha256.js";
import { parseJsonValue } from "../../../foundation/data/json-value.js";
import { parsePlainRecord } from "../../../foundation/data/passive-own-data.js";
import { failWith, ModuleError } from "../../../foundation/error/module-error.js";
import { createRuntimeJsonSchemaValidator, } from "../../../foundation/schema/runtime-json-schema.js";
import { parseUtcInstant } from "../../../foundation/time/utc-instant.js";
import { parseDeliveryEnvelope } from "../../delivery/delivery-envelope.js";
import { parseDeliveryOutcome } from "../../delivery/delivery-outcome.js";
import { parseDeliveryRearm } from "../../delivery/delivery-rearm.js";
import { parseManagedEvidenceManifest, } from "../../evidence/managed-evidence-manifest.js";
import { parseDemandCompletion } from "../../lifecycle/demand-completion.js";
import { parseTargetResult, targetResultRecordedEventIdFromResult, } from "../../result/target-result.js";
import { deriveTargetResultCallbackId, parseTargetResultCallbackRecord, parseTargetResultCallbackReissue, parseTargetResultEvidenceResolutions, } from "../../result/target-result-callback.js";
import { parseTargetSessionPromptObservation, } from "../../result/target-session-prompts.js";
import { parseControllerProductDefectRemediationAuthorization, productDefectRemediationAuthorizedEventId, } from "../../review/controller-product-defect-remediation-authorization.js";
import { controllerReviewDecisionEventId, parseControllerReviewDecision, } from "../../review/controller-review-decision.js";
import { parseTaskPackage } from "../../tasking/task-package.js";
class DemandEventSourcingEventError extends ModuleError {
    static code = "wakeflow-demand-event-sourcing-event";
}
const fail = failWith(DemandEventSourcingEventError);
const BASE_FIELDS = Object.freeze([
    "data",
    "demandId",
    "eventId",
    "eventType",
    "recordedAt",
]);
const PUBLISHED_DATA_FIELDS = Object.freeze([
    "authorityDigest",
    "authorityRef",
    "identityDigest",
    "identityRef",
]);
const CANCELLED_DATA_FIELDS = Object.freeze(["reason"]);
const COMPLETED_DATA_FIELDS = Object.freeze(["completion"]);
const ESCALATED_DATA_FIELDS = Object.freeze(["escalation"]);
const DECISION_RECORDED_DATA_FIELDS = Object.freeze(["decision"]);
const CONTINUED_DATA_FIELDS = Object.freeze(["continuation"]);
const CONTINUED_WITH_HISTORY_DATA_FIELDS = Object.freeze([
    "continuation",
    "historicalTestTargetIds",
]);
const LIFECYCLE_DATA_REFERENCES = Object.freeze([
    WAKEFLOW_SHA256_DIGEST_SCHEMA,
    WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA,
    WAKEFLOW_UTC_INSTANT_SCHEMA,
]);
const validateEscalatedData = createRuntimeJsonSchemaValidator(WAKEFLOW_DEMAND_ESCALATED_EVENT_DATA_V1_SCHEMA, LIFECYCLE_DATA_REFERENCES);
const validateDecisionRecordedData = createRuntimeJsonSchemaValidator(WAKEFLOW_DECISION_RECORDED_EVENT_DATA_V1_SCHEMA, LIFECYCLE_DATA_REFERENCES);
const validateContinuedData = createRuntimeJsonSchemaValidator(WAKEFLOW_DEMAND_CONTINUED_EVENT_DATA_V1_SCHEMA, LIFECYCLE_DATA_REFERENCES);
/** 生命周期事件的数据只有 Schema 形状，没有独立领域编解码器；这里按 Schema 严格准入。 */
function lifecycleData(validate, value, path) {
    const json = parseJsonValue(value, path);
    const result = validate(json);
    if (!result.ok)
        fail("lifecycle-data", path);
    return Object.freeze(result.value);
}
const MANAGED_EVIDENCE_RECORDED_DATA_FIELDS = Object.freeze(["manifest"]);
const TARGET_TASK_PLANNED_DATA_FIELDS = Object.freeze(["taskPackage"]);
const DELIVERY_PREPARED_DATA_FIELDS = Object.freeze(["envelope"]);
const DELIVERY_OUTCOME_RECORDED_DATA_FIELDS = Object.freeze(["outcome"]);
const DELIVERY_REARMED_DATA_FIELDS = Object.freeze(["rearm"]);
const TARGET_RESULT_RECORDED_DATA_FIELDS = Object.freeze([
    "callback",
    "evidenceResolution",
    "result",
]);
/** 带着越级观察的同一事件：多一个可选成员。 */
const TARGET_RESULT_RECORDED_OBSERVED_DATA_FIELDS = Object.freeze([
    "callback",
    "evidenceResolution",
    "result",
    "sessionPrompts",
]);
const CALLBACK_REISSUED_DATA_FIELDS = Object.freeze(["reissue"]);
const CONTROLLER_TARGET_REVIEW_DECIDED_DATA_FIELDS = Object.freeze(["decision"]);
const PRODUCT_DEFECT_REMEDIATION_AUTHORIZED_DATA_FIELDS = Object.freeze(["authorization"]);
// biome-ignore lint/suspicious/noControlCharactersInRegex: the pattern exists to reject control characters in record text
const CONTROL_EXCEPT_LF_PATTERN = /\r|[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/u;
function exactRecord(value, fields, path) {
    const record = parsePlainRecord(value, path);
    const keys = Object.keys(record).sort();
    if (keys.length !== fields.length || keys.some((key, index) => key !== fields[index])) {
        fail("input", path);
    }
    return record;
}
function parseId(value, kind, path) {
    return parseWakeflowDurableIdOfKind(value, kind, path);
}
function parseTime(value) {
    return parseUtcInstant(value, "$/recordedAt");
}
function parseDigest(value, path) {
    return parseSha256Digest(value, path);
}
function parseCanonicalReason(value) {
    if (typeof value !== "string" ||
        value.length === 0 ||
        Array.from(value).length > 8192 ||
        !value.isWellFormed() ||
        value.normalize("NFC") !== value ||
        value.trim() !== value ||
        CONTROL_EXCEPT_LF_PATTERN.test(value)) {
        fail("text", "$/data/reason");
    }
    return value;
}
function parseDemandPublishedEvent(record, { eventId, demandId, recordedAt }) {
    const data = exactRecord(record.data, PUBLISHED_DATA_FIELDS, "$/data");
    if (data.identityRef !== "identity.json" || data.authorityRef !== "authority.json") {
        fail("event-type", "$/data");
    }
    return Object.freeze({
        eventId,
        demandId,
        recordedAt,
        eventType: "publication.demand-published",
        data: Object.freeze({
            identityRef: "identity.json",
            identityDigest: parseDigest(data.identityDigest, "$/data/identityDigest"),
            authorityRef: "authority.json",
            authorityDigest: parseDigest(data.authorityDigest, "$/data/authorityDigest"),
        }),
    });
}
function parseDemandCancelledEvent(record, { eventId, demandId, recordedAt }) {
    const data = exactRecord(record.data, CANCELLED_DATA_FIELDS, "$/data");
    return Object.freeze({
        eventId,
        demandId,
        recordedAt,
        eventType: "lifecycle.demand-cancelled",
        data: Object.freeze({ reason: parseCanonicalReason(data.reason) }),
    });
}
function parseDemandCompletedEvent(record, { eventId, demandId, recordedAt }) {
    const data = exactRecord(record.data, COMPLETED_DATA_FIELDS, "$/data");
    const completion = parseDemandCompletion(data.completion);
    if (completion.demandId !== demandId || completion.completedAt !== recordedAt) {
        fail("relation", "$event");
    }
    return Object.freeze({
        eventId,
        demandId,
        recordedAt,
        eventType: "lifecycle.demand-completed",
        data: Object.freeze({ completion }),
    });
}
function parseDemandEscalatedEvent(record, { eventId, demandId, recordedAt }) {
    const data = exactRecord(record.data, ESCALATED_DATA_FIELDS, "$/data");
    const escalation = lifecycleData(validateEscalatedData, data, "$/data").escalation;
    return Object.freeze({
        eventId,
        demandId,
        recordedAt,
        eventType: "lifecycle.demand-escalated",
        data: Object.freeze({ escalation: Object.freeze(escalation) }),
    });
}
function parseDecisionRecordedEvent(record, { eventId, demandId, recordedAt }) {
    const data = exactRecord(record.data, DECISION_RECORDED_DATA_FIELDS, "$/data");
    const decision = lifecycleData(validateDecisionRecordedData, data, "$/data").decision;
    return Object.freeze({
        eventId,
        demandId,
        recordedAt,
        eventType: "lifecycle.decision-recorded",
        data: Object.freeze({ decision: Object.freeze(decision) }),
    });
}
function parseDemandContinuedEvent(record, { eventId, demandId, recordedAt }) {
    const withHistory = typeof record.data === "object" &&
        record.data !== null &&
        Object.hasOwn(record.data, "historicalTestTargetIds");
    const data = exactRecord(record.data, withHistory ? CONTINUED_WITH_HISTORY_DATA_FIELDS : CONTINUED_DATA_FIELDS, "$/data");
    const parsed = lifecycleData(validateContinuedData, data, "$/data");
    const historical = parsed.historicalTestTargetIds;
    return Object.freeze({
        eventId,
        demandId,
        recordedAt,
        eventType: "lifecycle.demand-continued",
        data: Object.freeze({
            continuation: Object.freeze(parsed.continuation),
            ...(historical === undefined
                ? {}
                : {
                    historicalTestTargetIds: Object.freeze(historical.map((id, index) => parseId(id, "target-task", `$/data/historicalTestTargetIds/${index}`))),
                }),
        }),
    });
}
function parseManagedEvidenceRecordedEvent(record, { eventId, demandId, recordedAt }) {
    const data = exactRecord(record.data, MANAGED_EVIDENCE_RECORDED_DATA_FIELDS, "$/data");
    const manifest = parseManagedEvidenceManifest(data.manifest);
    if (manifest.demandId !== demandId || manifest.capturedAt !== recordedAt) {
        fail("relation", "$event");
    }
    return Object.freeze({
        eventId,
        demandId,
        recordedAt,
        eventType: "evidence.managed-evidence-recorded",
        data: Object.freeze({ manifest }),
    });
}
function parseTargetTaskPlannedEvent(record, { eventId, demandId, recordedAt }) {
    const data = exactRecord(record.data, TARGET_TASK_PLANNED_DATA_FIELDS, "$/data");
    const taskPackage = parseTaskPackage(data.taskPackage);
    if (taskPackage.demandId !== demandId || taskPackage.createdAt !== recordedAt) {
        fail("relation", "$event");
    }
    return Object.freeze({
        eventId,
        demandId,
        recordedAt,
        eventType: "tasking.target-task-planned",
        data: Object.freeze({ taskPackage }),
    });
}
function parseDeliveryPreparedEvent(record, { eventId, demandId, recordedAt }) {
    const data = exactRecord(record.data, DELIVERY_PREPARED_DATA_FIELDS, "$/data");
    const envelope = parseDeliveryEnvelope(data.envelope);
    if (envelope.demandId !== demandId || envelope.preparedAt !== recordedAt) {
        fail("relation", "$event");
    }
    return Object.freeze({
        eventId,
        demandId,
        recordedAt,
        eventType: "delivery.delivery-prepared",
        data: Object.freeze({ envelope }),
    });
}
function parseDeliveryOutcomeRecordedEvent(record, { eventId, demandId, recordedAt }) {
    const data = exactRecord(record.data, DELIVERY_OUTCOME_RECORDED_DATA_FIELDS, "$/data");
    const outcome = parseDeliveryOutcome(data.outcome);
    if (outcome.observedAt !== recordedAt)
        fail("relation", "$event");
    return Object.freeze({
        eventId,
        demandId,
        recordedAt,
        eventType: "delivery.delivery-outcome-recorded",
        data: Object.freeze({ outcome }),
    });
}
function parseDeliveryRearmedEvent(record, { eventId, demandId, recordedAt }) {
    const data = exactRecord(record.data, DELIVERY_REARMED_DATA_FIELDS, "$/data");
    const rearm = parseDeliveryRearm(data.rearm);
    if (rearm.rearmedAt !== recordedAt)
        fail("relation", "$event");
    return Object.freeze({
        eventId,
        demandId,
        recordedAt,
        eventType: "delivery.delivery-rearmed",
        data: Object.freeze({ rearm }),
    });
}
function parseTargetResultRecordedEvent(record, { eventId, demandId, recordedAt }) {
    const observed = hasOwnMember(record.data, "sessionPrompts");
    const data = exactRecord(record.data, observed ? TARGET_RESULT_RECORDED_OBSERVED_DATA_FIELDS : TARGET_RESULT_RECORDED_DATA_FIELDS, "$/data");
    // 越级观察的终点必须就是结果导入的时刻，由下面的关系检查保证。
    const sessionPrompts = observed
        ? parseTargetSessionPromptObservation(data.sessionPrompts, "$/data/sessionPrompts")
        : undefined;
    const result = parseTargetResult(data.result);
    const callback = parseTargetResultCallbackRecord(data.callback, "$/data/callback");
    const evidenceResolution = parseTargetResultEvidenceResolutions(data.evidenceResolution, "$/data/evidenceResolution");
    if (result.demandId !== demandId ||
        result.report.reportedAt !== recordedAt ||
        (sessionPrompts !== undefined && sessionPrompts.until !== recordedAt) ||
        targetResultRecordedEventIdFromResult(result) !== eventId ||
        callback.callbackId !== deriveTargetResultCallbackId(result.targetResultId)) {
        fail("relation", "$event");
    }
    return Object.freeze({
        eventId,
        demandId,
        recordedAt,
        eventType: "result.target-result-recorded",
        data: Object.freeze({
            result,
            callback,
            evidenceResolution,
            ...(sessionPrompts === undefined ? {} : { sessionPrompts }),
        }),
    });
}
function hasOwnMember(value, key) {
    return typeof value === "object" && value !== null && Object.hasOwn(value, key);
}
function parseCallbackReissuedEvent(record, { eventId, demandId, recordedAt }) {
    const data = exactRecord(record.data, CALLBACK_REISSUED_DATA_FIELDS, "$/data");
    const reissue = parseTargetResultCallbackReissue(data.reissue, "$/data/reissue");
    if (reissue.issuedAt !== recordedAt ||
        reissue.callbackId !== deriveTargetResultCallbackId(reissue.targetResultId)) {
        fail("relation", "$event");
    }
    return Object.freeze({
        eventId,
        demandId,
        recordedAt,
        eventType: "result.callback-reissued",
        data: Object.freeze({ reissue }),
    });
}
function parseTargetResultDecidedEvent(record, { eventId, demandId, recordedAt }) {
    const data = exactRecord(record.data, CONTROLLER_TARGET_REVIEW_DECIDED_DATA_FIELDS, "$/data");
    const decision = parseControllerReviewDecision(data.decision);
    if (decision.demandId !== demandId ||
        decision.decidedAt !== recordedAt ||
        controllerReviewDecisionEventId(decision) !== eventId) {
        fail("relation", "$event");
    }
    return Object.freeze({
        eventId,
        demandId,
        recordedAt,
        eventType: "review.target-result-decided",
        data: Object.freeze({ decision }),
    });
}
function parseProductDefectRemediationAuthorizedEvent(record, { eventId, demandId, recordedAt }) {
    const data = exactRecord(record.data, PRODUCT_DEFECT_REMEDIATION_AUTHORIZED_DATA_FIELDS, "$/data");
    const authorization = parseControllerProductDefectRemediationAuthorization(data.authorization);
    if (authorization.demandId !== demandId ||
        authorization.authorizedAt !== recordedAt ||
        productDefectRemediationAuthorizedEventId(authorization) !== eventId) {
        fail("relation", "$event");
    }
    return Object.freeze({
        eventId,
        demandId,
        recordedAt,
        eventType: "review.product-defect-remediation-authorized",
        data: Object.freeze({ authorization }),
    });
}
/**
 * 每种事件一个解析函数（open-items L5）：`parseDemandUncommittedEvent` 只解析三个公共字段并分派。键是事件
 * 类型的字面量，分派用 `Object.hasOwn`，原型键不算事件。
 */
const EVENT_PARSERS = Object.freeze({
    "publication.demand-published": parseDemandPublishedEvent,
    "lifecycle.demand-cancelled": parseDemandCancelledEvent,
    "lifecycle.demand-completed": parseDemandCompletedEvent,
    "lifecycle.demand-escalated": parseDemandEscalatedEvent,
    "lifecycle.decision-recorded": parseDecisionRecordedEvent,
    "lifecycle.demand-continued": parseDemandContinuedEvent,
    "evidence.managed-evidence-recorded": parseManagedEvidenceRecordedEvent,
    "tasking.target-task-planned": parseTargetTaskPlannedEvent,
    "delivery.delivery-prepared": parseDeliveryPreparedEvent,
    "delivery.delivery-outcome-recorded": parseDeliveryOutcomeRecordedEvent,
    "delivery.delivery-rearmed": parseDeliveryRearmedEvent,
    "result.target-result-recorded": parseTargetResultRecordedEvent,
    "result.callback-reissued": parseCallbackReissuedEvent,
    "review.target-result-decided": parseTargetResultDecidedEvent,
    "review.product-defect-remediation-authorized": parseProductDefectRemediationAuthorizedEvent,
});
/** 解析字段集合严格受限，且不含任何持久化位置字段的未提交事件。 */
export function parseDemandUncommittedEvent(value) {
    const record = exactRecord(value, BASE_FIELDS, "$event");
    const eventId = parseId(record.eventId, "demand-event", "$/eventId");
    const demandId = parseId(record.demandId, "demand", "$/demandId");
    const recordedAt = parseTime(record.recordedAt);
    const eventType = record.eventType;
    const parser = typeof eventType === "string" && Object.hasOwn(EVENT_PARSERS, eventType)
        ? EVENT_PARSERS[eventType]
        : undefined;
    if (parser === undefined)
        fail("event-type", "$/eventType");
    return parser(record, Object.freeze({ eventId, demandId, recordedAt }));
}
