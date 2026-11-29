import { WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA } from "../../../contracts/generated/foundation/portable-resource-path.generated.js";
import { WAKEFLOW_SHA256_DIGEST_SCHEMA } from "../../../contracts/generated/foundation/sha256-digest.generated.js";
import { WAKEFLOW_UTC_INSTANT_SCHEMA } from "../../../contracts/generated/foundation/utc-instant.generated.js";
import { WAKEFLOW_DECISION_RECORDED_EVENT_DATA_V1_SCHEMA } from "../../../contracts/generated/governance/demand/decision-recorded-event-data-v1.generated.js";
import { WAKEFLOW_DEMAND_CONTINUED_EVENT_DATA_V1_SCHEMA } from "../../../contracts/generated/governance/demand/demand-continued-event-data-v1.generated.js";
import { WAKEFLOW_DEMAND_ESCALATED_EVENT_DATA_V1_SCHEMA } from "../../../contracts/generated/governance/demand/demand-escalated-event-data-v1.generated.js";
import { parseJsonValue } from "../../../foundation/data/json-value.js";
import { failWith, ModuleError } from "../../../foundation/error/module-error.js";
import { createRuntimeJsonSchemaValidator, } from "../../../foundation/schema/runtime-json-schema.js";
import { isCanonicalHumanText } from "../../../foundation/text/canonical-text.js";
import { parseDeliveryEnvelope } from "../../delivery/delivery-envelope.js";
import { parseDeliveryOutcome } from "../../delivery/delivery-outcome.js";
import { parseDeliveryRearm } from "../../delivery/delivery-rearm.js";
import { parseManagedEvidenceManifest, } from "../../evidence/managed-evidence-manifest.js";
import { parseDemandCompletion } from "../../lifecycle/demand-completion.js";
import { parseTargetResult, targetResultRecordedEventIdFromResult, } from "../../result/target-result.js";
import { assertTargetResultCallbackRecordRelations, assertTargetResultCallbackReissueRelations, assertTargetResultEvidenceResolutionRelations, decodeTargetResultCallbackRecord, decodeTargetResultCallbackReissue, decodeTargetResultEvidenceResolutions, deriveTargetResultCallbackId, } from "../../result/target-result-callback.js";
import { parseTargetSessionPromptObservation, } from "../../result/target-session-prompts.js";
import { parseControllerProductDefectRemediationAuthorization, productDefectRemediationAuthorizedEventId, } from "../../review/controller-product-defect-remediation-authorization.js";
import { controllerReviewDecisionEventId, parseControllerReviewDecision, } from "../../review/controller-review-decision.js";
import { parseTaskPackage } from "../../tasking/task-package.js";
class DemandEventSourcingEventError extends ModuleError {
    static code = "wakeflow-demand-event-sourcing-event";
}
const fail = failWith(DemandEventSourcingEventError);
const LIFECYCLE_DATA_REFERENCES = Object.freeze([
    WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA,
    WAKEFLOW_SHA256_DIGEST_SCHEMA,
    WAKEFLOW_UTC_INSTANT_SCHEMA,
]);
/** 三种生命周期事件的数据只有 Schema 形状，没有独立的领域编解码器；版本编解码器登记的就是这三个校验器。 */
export const validateDemandEscalatedEventData = createRuntimeJsonSchemaValidator(WAKEFLOW_DEMAND_ESCALATED_EVENT_DATA_V1_SCHEMA, LIFECYCLE_DATA_REFERENCES);
export const validateDecisionRecordedEventData = createRuntimeJsonSchemaValidator(WAKEFLOW_DECISION_RECORDED_EVENT_DATA_V1_SCHEMA, LIFECYCLE_DATA_REFERENCES);
export const validateDemandContinuedEventData = createRuntimeJsonSchemaValidator(WAKEFLOW_DEMAND_CONTINUED_EVENT_DATA_V1_SCHEMA, LIFECYCLE_DATA_REFERENCES);
/** 一份还没有类型的生命周期数据按它的事件 Schema 准入：通过的值就是生成类型，独立并且递归冻结。 */
function admitLifecycleData(validate, value, path) {
    const result = validate(parseJsonValue(value, path));
    if (!result.ok)
        fail("lifecycle-data", path);
    return result.value;
}
/**
 * 升级内容按事件 Schema 准入。评审决定里的升级内容是手写类型（只读数组），事件数据是生成类型（有上限的
 * 元组）：从前者得到后者要有一次 Schema 运行来证明条数，类型推不出来。
 */
export function admitDemandEscalation(value) {
    return admitLifecycleData(validateDemandEscalatedEventData, { escalation: value }, "$/data")
        .escalation;
}
/*
 * 解码函数：每种事件一个，输入是事件数据当前版本的 Schema 认定过的值（来自持久化封装，递归冻结）。标识与
 * 摘要的品牌由 Schema 的模式证明，直接取用；带时刻、路径或数字品牌的记录交给各自的领域解析器。解码函数只建
 * 事件，不查事件自己的关系：`decodeDemandEventSourcingPersistedEvent` 在建出之后查。
 */
export function decodeDemandPublishedEvent(header, data) {
    return Object.freeze({
        ...header,
        eventType: "publication.demand-published",
        data: Object.freeze({
            identityRef: data.identityRef,
            identityDigest: data.identityDigest,
            authorityRef: data.authorityRef,
            authorityDigest: data.authorityDigest,
        }),
    });
}
export function decodeDemandCancelledEvent(header, data) {
    return Object.freeze({
        ...header,
        eventType: "lifecycle.demand-cancelled",
        data: Object.freeze({ reason: data.reason }),
    });
}
export function decodeDemandCompletedEvent(header, data) {
    return Object.freeze({
        ...header,
        eventType: "lifecycle.demand-completed",
        data: Object.freeze({ completion: parseDemandCompletion(data.completion) }),
    });
}
export function decodeDemandEscalatedEvent(header, data) {
    return Object.freeze({
        ...header,
        eventType: "lifecycle.demand-escalated",
        data: Object.freeze({ escalation: data.escalation }),
    });
}
export function decodeDecisionRecordedEvent(header, data) {
    return Object.freeze({
        ...header,
        eventType: "lifecycle.decision-recorded",
        data: Object.freeze({ decision: data.decision }),
    });
}
export function decodeDemandContinuedEvent(header, data) {
    const historical = data.historicalTestTargetIds;
    return Object.freeze({
        ...header,
        eventType: "lifecycle.demand-continued",
        data: Object.freeze({
            continuation: data.continuation,
            ...(historical === undefined ? {} : { historicalTestTargetIds: historical }),
        }),
    });
}
export function decodeManagedEvidenceRecordedEvent(header, data) {
    return Object.freeze({
        ...header,
        eventType: "evidence.managed-evidence-recorded",
        data: Object.freeze({ manifest: parseManagedEvidenceManifest(data.manifest) }),
    });
}
export function decodeTargetTaskPlannedEvent(header, data) {
    return Object.freeze({
        ...header,
        eventType: "tasking.target-task-planned",
        data: Object.freeze({ taskPackage: parseTaskPackage(data.taskPackage) }),
    });
}
export function decodeDeliveryPreparedEvent(header, data) {
    return Object.freeze({
        ...header,
        eventType: "delivery.delivery-prepared",
        data: Object.freeze({ envelope: parseDeliveryEnvelope(data.envelope) }),
    });
}
export function decodeDeliveryOutcomeRecordedEvent(header, data) {
    return Object.freeze({
        ...header,
        eventType: "delivery.delivery-outcome-recorded",
        data: Object.freeze({ outcome: parseDeliveryOutcome(data.outcome) }),
    });
}
export function decodeDeliveryRearmedEvent(header, data) {
    return Object.freeze({
        ...header,
        eventType: "delivery.delivery-rearmed",
        data: Object.freeze({ rearm: parseDeliveryRearm(data.rearm) }),
    });
}
export function decodeTargetResultRecordedEvent(header, data) {
    // 越级观察是版本 2 的可选成员；它的终点必须就是结果导入的时刻，由事件的关系检查保证。
    const sessionPrompts = data.sessionPrompts === undefined
        ? undefined
        : parseTargetSessionPromptObservation(data.sessionPrompts, "$/data/sessionPrompts");
    const result = parseTargetResult(data.result);
    const callback = decodeTargetResultCallbackRecord(data.callback, "$/data/callback");
    const evidenceResolution = decodeTargetResultEvidenceResolutions(data.evidenceResolution, "$/data/evidenceResolution");
    return Object.freeze({
        ...header,
        eventType: "result.target-result-recorded",
        data: Object.freeze({
            result,
            callback,
            evidenceResolution,
            ...(sessionPrompts === undefined ? {} : { sessionPrompts }),
        }),
    });
}
export function decodeCallbackReissuedEvent(header, data) {
    return Object.freeze({
        ...header,
        eventType: "result.callback-reissued",
        data: Object.freeze({
            reissue: decodeTargetResultCallbackReissue(data.reissue, "$/data/reissue"),
        }),
    });
}
export function decodeTargetResultDecidedEvent(header, data) {
    return Object.freeze({
        ...header,
        eventType: "review.target-result-decided",
        data: Object.freeze({ decision: parseControllerReviewDecision(data.decision) }),
    });
}
export function decodeProductDefectRemediationAuthorizedEvent(header, data) {
    return Object.freeze({
        ...header,
        eventType: "review.product-defect-remediation-authorized",
        data: Object.freeze({
            authorization: parseControllerProductDefectRemediationAuthorization(data.authorization),
        }),
    });
}
/** 一种事件的数据与封装头对不上时为真。数据里没有 Demand、时刻或派生身份的事件没有这样的关系。 */
function eventRelationBroken(event) {
    const { eventId, demandId, recordedAt } = event;
    switch (event.eventType) {
        case "lifecycle.demand-completed": {
            const completion = event.data.completion;
            return completion.demandId !== demandId || completion.completedAt !== recordedAt;
        }
        case "evidence.managed-evidence-recorded": {
            const manifest = event.data.manifest;
            return manifest.demandId !== demandId || manifest.capturedAt !== recordedAt;
        }
        case "tasking.target-task-planned": {
            const taskPackage = event.data.taskPackage;
            return taskPackage.demandId !== demandId || taskPackage.createdAt !== recordedAt;
        }
        case "delivery.delivery-prepared": {
            const envelope = event.data.envelope;
            return envelope.demandId !== demandId || envelope.preparedAt !== recordedAt;
        }
        case "delivery.delivery-outcome-recorded":
            return event.data.outcome.observedAt !== recordedAt;
        case "delivery.delivery-rearmed":
            return event.data.rearm.rearmedAt !== recordedAt;
        case "result.target-result-recorded": {
            const { result, callback, sessionPrompts } = event.data;
            return (result.demandId !== demandId ||
                result.report.reportedAt !== recordedAt ||
                (sessionPrompts !== undefined && sessionPrompts.until !== recordedAt) ||
                targetResultRecordedEventIdFromResult(result) !== eventId ||
                callback.callbackId !== deriveTargetResultCallbackId(result.targetResultId));
        }
        case "result.callback-reissued": {
            const reissue = event.data.reissue;
            return (reissue.issuedAt !== recordedAt ||
                reissue.callbackId !== deriveTargetResultCallbackId(reissue.targetResultId));
        }
        case "review.target-result-decided": {
            const decision = event.data.decision;
            return (decision.demandId !== demandId ||
                decision.decidedAt !== recordedAt ||
                controllerReviewDecisionEventId(decision) !== eventId);
        }
        case "review.product-defect-remediation-authorized": {
            const authorization = event.data.authorization;
            return (authorization.demandId !== demandId ||
                authorization.authorizedAt !== recordedAt ||
                productDefectRemediationAuthorizedEventId(authorization) !== eventId);
        }
        case "publication.demand-published":
        case "lifecycle.demand-cancelled":
        case "lifecycle.demand-escalated":
        case "lifecycle.decision-recorded":
        case "lifecycle.demand-continued":
            return false;
        default:
            return unhandledEvent(event);
    }
}
/** 穷尽性守卫：事件联合多出成员时这里编译不过，新事件必须说明自己有没有关系。 */
function unhandledEvent(_event) {
    fail("relation", "$/eventType");
}
/**
 * 事件自己的关系与文本规则（Schema 说不出成员之间的关系，也说不出 NFC）：取消原因是规范文本；数据里带着
 * Demand、时刻或由记录派生的事件身份的，必须与事件头相同；回调身份必须由结果身份派生；回调记录的摘要覆盖
 * 它的 prompt，重发的代际恰好加一，证据解析收据的定位符不重复。解码之后、决策器建出事件时、事件写成持久化
 * 封装之前各查一次，三处是同一个函数。
 */
export function assertDemandEventRelations(event) {
    if (event.eventType === "lifecycle.demand-cancelled" &&
        !isCanonicalHumanText(event.data.reason, 8192)) {
        fail("text", "$/data/reason");
    }
    // 回调记录、重发与证据解析收据自己的关系由它们的模块说出（位置在事件数据之下），先于事件头的关系。
    if (event.eventType === "result.target-result-recorded") {
        assertTargetResultCallbackRecordRelations(event.data.callback, "$/data/callback");
        assertTargetResultEvidenceResolutionRelations(event.data.evidenceResolution, "$/data/evidenceResolution");
    }
    else if (event.eventType === "result.callback-reissued") {
        assertTargetResultCallbackReissueRelations(event.data.reissue, "$/data/reissue");
    }
    if (eventRelationBroken(event))
        fail("relation", "$event");
}
