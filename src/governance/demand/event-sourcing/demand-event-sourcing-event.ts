import { WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA } from "../../../contracts/generated/foundation/portable-resource-path.generated.js";
import { WAKEFLOW_SHA256_DIGEST_SCHEMA } from "../../../contracts/generated/foundation/sha256-digest.generated.js";
import { WAKEFLOW_UTC_INSTANT_SCHEMA } from "../../../contracts/generated/foundation/utc-instant.generated.js";
import type { WakeflowCallbackReissuedEventDataV1 } from "../../../contracts/generated/governance/demand/callback-reissued-event-data-v1.generated.js";
import type { WakeflowControllerTargetReviewDecidedEventDataV1 } from "../../../contracts/generated/governance/demand/controller-target-review-decided-event-data-v1.generated.js";
import type { WakeflowDecisionRecordedEventDataV1 } from "../../../contracts/generated/governance/demand/decision-recorded-event-data-v1.generated.js";
import { WAKEFLOW_DECISION_RECORDED_EVENT_DATA_V1_SCHEMA } from "../../../contracts/generated/governance/demand/decision-recorded-event-data-v1.generated.js";
import type { WakeflowDeliveryOutcomeRecordedEventDataV1 } from "../../../contracts/generated/governance/demand/delivery-outcome-recorded-event-data-v1.generated.js";
import type { WakeflowDeliveryPreparedEventDataV1 } from "../../../contracts/generated/governance/demand/delivery-prepared-event-data-v1.generated.js";
import type { WakeflowDeliveryRearmedEventDataV1 } from "../../../contracts/generated/governance/demand/delivery-rearmed-event-data-v1.generated.js";
import type { WakeflowDemandCancelledEventDataV1 } from "../../../contracts/generated/governance/demand/demand-cancelled-event-data-v1.generated.js";
import type { WakeflowDemandCompletedEventDataV1 } from "../../../contracts/generated/governance/demand/demand-completed-event-data-v1.generated.js";
import type { WakeflowDemandContinuedEventDataV1 } from "../../../contracts/generated/governance/demand/demand-continued-event-data-v1.generated.js";
import { WAKEFLOW_DEMAND_CONTINUED_EVENT_DATA_V1_SCHEMA } from "../../../contracts/generated/governance/demand/demand-continued-event-data-v1.generated.js";
import type { WakeflowDemandEscalatedEventDataV1 } from "../../../contracts/generated/governance/demand/demand-escalated-event-data-v1.generated.js";
import { WAKEFLOW_DEMAND_ESCALATED_EVENT_DATA_V1_SCHEMA } from "../../../contracts/generated/governance/demand/demand-escalated-event-data-v1.generated.js";
import type { WakeflowDemandPublishedEventDataV1 } from "../../../contracts/generated/governance/demand/demand-published-event-data-v1.generated.js";
import type { WakeflowManagedEvidenceRecordedEventDataV1 } from "../../../contracts/generated/governance/demand/managed-evidence-recorded-event-data-v1.generated.js";
import type { WakeflowProductDefectRemediationAuthorizedEventDataV1 } from "../../../contracts/generated/governance/demand/product-defect-remediation-authorized-event-data-v1.generated.js";
import type { WakeflowTargetResultRecordedEventDataV2 } from "../../../contracts/generated/governance/demand/target-result-recorded-event-data-v2.generated.js";
import type { WakeflowTargetTaskPlannedEventDataV1 } from "../../../contracts/generated/governance/demand/target-task-planned-event-data-v1.generated.js";
import type { WakeflowDurableId } from "../../../contracts/identity/wakeflow-durable-id.js";
import type { Sha256Digest } from "../../../foundation/crypto/sha256.js";
import { parseJsonValue } from "../../../foundation/data/json-value.js";
import { type Fail, failWith, ModuleError } from "../../../foundation/error/module-error.js";
import {
  createRuntimeJsonSchemaValidator,
  type RuntimeJsonSchemaValidator,
} from "../../../foundation/schema/runtime-json-schema.js";
import { isCanonicalHumanText } from "../../../foundation/text/canonical-text.js";
import type { UtcInstant } from "../../../foundation/time/utc-instant.js";
import { type DeliveryEnvelope, parseDeliveryEnvelope } from "../../delivery/delivery-envelope.js";
import { type DeliveryOutcome, parseDeliveryOutcome } from "../../delivery/delivery-outcome.js";
import { type DeliveryRearm, parseDeliveryRearm } from "../../delivery/delivery-rearm.js";
import {
  type ManagedEvidenceManifest,
  parseManagedEvidenceManifest,
} from "../../evidence/managed-evidence-manifest.js";
import { type DemandCompletion, parseDemandCompletion } from "../../lifecycle/demand-completion.js";
import {
  parseTargetResult,
  type TargetResult,
  targetResultRecordedEventIdFromResult,
} from "../../result/target-result.js";
import {
  assertTargetResultCallbackRecordRelations,
  assertTargetResultCallbackReissueRelations,
  assertTargetResultEvidenceResolutionRelations,
  decodeTargetResultCallbackRecord,
  decodeTargetResultCallbackReissue,
  decodeTargetResultEvidenceResolutions,
  deriveTargetResultCallbackId,
  type TargetResultCallbackRecord,
  type TargetResultCallbackReissue,
  type TargetResultEvidenceResolution,
} from "../../result/target-result-callback.js";
import {
  parseTargetSessionPromptObservation,
  type TargetSessionPromptObservation,
} from "../../result/target-session-prompts.js";
import {
  type ControllerProductDefectRemediationAuthorization,
  parseControllerProductDefectRemediationAuthorization,
  productDefectRemediationAuthorizedEventId,
} from "../../review/controller-product-defect-remediation-authorization.js";
import {
  type ControllerReviewDecision,
  controllerReviewDecisionEventId,
  parseControllerReviewDecision,
} from "../../review/controller-review-decision.js";
import { parseTaskPackage, type TaskPackage } from "../../tasking/task-package.js";

/**
 * Wakeflow Governance / Demand Event Sourcing：尚未进入事件存储的领域事件。
 *
 * 当前未提交事件只描述已经发生的业务事实、稳定身份和记录时间。它不携带持久化
 * `eventVersion`、事件流修订号、提交序号、前序提交或结果状态摘要。版本编解码器
 * 负责当前内存模型与磁盘版本之间的转换。
 *
 * 事件在内存里是有类型的值（open-items L27）。从未知值到事件只有一步：读盘时的解码。版本编解码器先用事件
 * 数据当前版本的 Schema 认定数据，这里的解码函数再由那份带类型的数据建出事件；Schema 证明不了的东西（时刻要
 * 查日历、路径要查 NFC、数字的含义、成员之间的关系）仍由各领域解析器在这一步查。决策器直接写带类型的字面量。
 * 事件自己的关系——数据里的 Demand、时刻、由记录派生的事件身份与封装头对得上——写在 `assertDemandEventRelations`
 * 一处：解码之后查一次，决策器建出事件时查一次，事件写成持久化封装之前再查一次。
 */

export interface DemandPublishedUncommittedEvent {
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly demandId: WakeflowDurableId<"demand">;
  readonly recordedAt: UtcInstant;
  readonly eventType: "publication.demand-published";
  readonly data: Readonly<{
    readonly identityRef: "identity.json";
    readonly identityDigest: Sha256Digest;
    readonly authorityRef: "authority.json";
    readonly authorityDigest: Sha256Digest;
  }>;
}

export interface DemandCancelledUncommittedEvent {
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly demandId: WakeflowDurableId<"demand">;
  readonly recordedAt: UtcInstant;
  readonly eventType: "lifecycle.demand-cancelled";
  readonly data: Readonly<{
    readonly reason: string;
  }>;
}

export interface DemandCompletedUncommittedEvent {
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly demandId: WakeflowDurableId<"demand">;
  readonly recordedAt: UtcInstant;
  readonly eventType: "lifecycle.demand-completed";
  readonly data: Readonly<{
    readonly completion: Readonly<DemandCompletion>;
  }>;
}

/** 升级：问题、需求章节引用、证据、备选方案、建议与来源（ADR-0012 D5）。 */
export type DemandEscalation = Readonly<WakeflowDemandEscalatedEventDataV1["escalation"]>;
export type DemandDecisionRecord = Readonly<WakeflowDecisionRecordedEventDataV1["decision"]>;
export type DemandContinuation = Readonly<WakeflowDemandContinuedEventDataV1["continuation"]>;

export interface DemandEscalatedUncommittedEvent {
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly demandId: WakeflowDurableId<"demand">;
  readonly recordedAt: UtcInstant;
  readonly eventType: "lifecycle.demand-escalated";
  readonly data: Readonly<{
    readonly escalation: DemandEscalation;
  }>;
}

export interface DecisionRecordedUncommittedEvent {
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly demandId: WakeflowDurableId<"demand">;
  readonly recordedAt: UtcInstant;
  readonly eventType: "lifecycle.decision-recorded";
  readonly data: Readonly<{
    readonly decision: DemandDecisionRecord;
  }>;
}

export interface DemandContinuedUncommittedEvent {
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly demandId: WakeflowDurableId<"demand">;
  readonly recordedAt: UtcInstant;
  readonly eventType: "lifecycle.demand-continued";
  readonly data: Readonly<{
    readonly continuation: DemandContinuation;
    /** 续接前已有的 test 目标；早期事件没有该字段，重放保持当时的状态。 */
    readonly historicalTestTargetIds?: readonly WakeflowDurableId<"target-task">[];
  }>;
}

export interface ManagedEvidenceRecordedUncommittedEvent {
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly demandId: WakeflowDurableId<"demand">;
  readonly recordedAt: UtcInstant;
  readonly eventType: "evidence.managed-evidence-recorded";
  readonly data: Readonly<{
    readonly manifest: Readonly<ManagedEvidenceManifest>;
  }>;
}

export interface TargetTaskPlannedUncommittedEvent {
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly demandId: WakeflowDurableId<"demand">;
  readonly recordedAt: UtcInstant;
  readonly eventType: "tasking.target-task-planned";
  readonly data: Readonly<{
    readonly taskPackage: Readonly<TaskPackage>;
  }>;
}

export interface DeliveryPreparedUncommittedEvent {
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly demandId: WakeflowDurableId<"demand">;
  readonly recordedAt: UtcInstant;
  readonly eventType: "delivery.delivery-prepared";
  readonly data: Readonly<{
    readonly envelope: Readonly<DeliveryEnvelope>;
  }>;
}

export interface DeliveryOutcomeRecordedUncommittedEvent {
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly demandId: WakeflowDurableId<"demand">;
  readonly recordedAt: UtcInstant;
  readonly eventType: "delivery.delivery-outcome-recorded";
  readonly data: Readonly<{
    readonly outcome: Readonly<DeliveryOutcome>;
  }>;
}

export interface DeliveryRearmedUncommittedEvent {
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly demandId: WakeflowDurableId<"demand">;
  readonly recordedAt: UtcInstant;
  readonly eventType: "delivery.delivery-rearmed";
  readonly data: Readonly<{
    readonly rearm: Readonly<DeliveryRearm>;
  }>;
}

export interface TargetResultRecordedUncommittedEvent {
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly demandId: WakeflowDurableId<"demand">;
  readonly recordedAt: UtcInstant;
  readonly eventType: "result.target-result-recorded";
  readonly data: Readonly<{
    readonly result: Readonly<TargetResult>;
    /** 导入时签发的 wake-controller 回调记录（§13.87 D1）。 */
    readonly callback: Readonly<TargetResultCallbackRecord>;
    /** 证据定位符的解析收据（§13.87 D3）。 */
    readonly evidenceResolution: readonly Readonly<TargetResultEvidenceResolution>[];
    /**
     * 导入那一刻 Wakeflow 对目标会话的观察（open-items H13，1.4 第 4 段）：落地到导入之间提交过的 prompt
     * 的归类计数。事件数据版本 2 的可选成员；1.4 之前的事件没有它，读回即缺席（未观察过）。
     */
    readonly sessionPrompts?: Readonly<TargetSessionPromptObservation>;
  }>;
}

export interface CallbackReissuedUncommittedEvent {
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly demandId: WakeflowDurableId<"demand">;
  readonly recordedAt: UtcInstant;
  readonly eventType: "result.callback-reissued";
  readonly data: Readonly<{
    readonly reissue: Readonly<TargetResultCallbackReissue>;
  }>;
}

export interface ControllerTargetReviewDecidedUncommittedEvent {
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly demandId: WakeflowDurableId<"demand">;
  readonly recordedAt: UtcInstant;
  readonly eventType: "review.target-result-decided";
  readonly data: Readonly<{
    readonly decision: Readonly<ControllerReviewDecision>;
  }>;
}

export interface ProductDefectRemediationAuthorizedUncommittedEvent {
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly demandId: WakeflowDurableId<"demand">;
  readonly recordedAt: UtcInstant;
  readonly eventType: "review.product-defect-remediation-authorized";
  readonly data: Readonly<{
    readonly authorization: Readonly<ControllerProductDefectRemediationAuthorization>;
  }>;
}

export type DemandUncommittedEvent =
  | DemandPublishedUncommittedEvent
  | DemandCancelledUncommittedEvent
  | DemandCompletedUncommittedEvent
  | DemandEscalatedUncommittedEvent
  | DecisionRecordedUncommittedEvent
  | DemandContinuedUncommittedEvent
  | ManagedEvidenceRecordedUncommittedEvent
  | TargetTaskPlannedUncommittedEvent
  | DeliveryPreparedUncommittedEvent
  | DeliveryOutcomeRecordedUncommittedEvent
  | DeliveryRearmedUncommittedEvent
  | TargetResultRecordedUncommittedEvent
  | CallbackReissuedUncommittedEvent
  | ControllerTargetReviewDecidedUncommittedEvent
  | ProductDefectRemediationAuthorizedUncommittedEvent;

export type DemandEventSourcingEventErrorReason = "text" | "lifecycle-data" | "relation";

class DemandEventSourcingEventError extends ModuleError<DemandEventSourcingEventErrorReason> {
  static override readonly code = "wakeflow-demand-event-sourcing-event";
}

const fail: Fail<DemandEventSourcingEventErrorReason> = failWith(DemandEventSourcingEventError);

const LIFECYCLE_DATA_REFERENCES = Object.freeze([
  WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA,
  WAKEFLOW_SHA256_DIGEST_SCHEMA,
  WAKEFLOW_UTC_INSTANT_SCHEMA,
]);

/** 三种生命周期事件的数据只有 Schema 形状，没有独立的领域编解码器；版本编解码器登记的就是这三个校验器。 */
export const validateDemandEscalatedEventData = createRuntimeJsonSchemaValidator(
  WAKEFLOW_DEMAND_ESCALATED_EVENT_DATA_V1_SCHEMA,
  LIFECYCLE_DATA_REFERENCES,
);
export const validateDecisionRecordedEventData = createRuntimeJsonSchemaValidator(
  WAKEFLOW_DECISION_RECORDED_EVENT_DATA_V1_SCHEMA,
  LIFECYCLE_DATA_REFERENCES,
);
export const validateDemandContinuedEventData = createRuntimeJsonSchemaValidator(
  WAKEFLOW_DEMAND_CONTINUED_EVENT_DATA_V1_SCHEMA,
  LIFECYCLE_DATA_REFERENCES,
);

/** 一份还没有类型的生命周期数据按它的事件 Schema 准入：通过的值就是生成类型，独立并且递归冻结。 */
function admitLifecycleData<Data>(
  validate: RuntimeJsonSchemaValidator<Data>,
  value: unknown,
  path: string,
): Readonly<Data> {
  const result = validate(parseJsonValue(value, path));
  if (!result.ok) fail("lifecycle-data", path);
  return result.value;
}

/**
 * 升级内容按事件 Schema 准入。评审决定里的升级内容是手写类型（只读数组），事件数据是生成类型（有上限的
 * 元组）：从前者得到后者要有一次 Schema 运行来证明条数，类型推不出来。
 */
export function admitDemandEscalation(value: unknown): DemandEscalation {
  return admitLifecycleData(validateDemandEscalatedEventData, { escalation: value }, "$/data")
    .escalation;
}

/**
 * 每个事件共有的三个字段：解码时来自持久化封装，已由封装的解析认定。解码函数把它展开在事件的最前面，所以
 * 交来的头恰好是这三个键、按这个顺序（版本编解码器的 `headerOf` 是唯一的来源）。
 */
export type DemandEventHeader = Pick<DemandUncommittedEvent, "eventId" | "demandId" | "recordedAt">;

/** 一种事件的形状：分派之后各段拿到的就是自己那一种。 */
type EventOf<Type extends DemandUncommittedEvent["eventType"]> = Extract<
  DemandUncommittedEvent,
  { readonly eventType: Type }
>;

/*
 * 解码函数：每种事件一个，输入是事件数据当前版本的 Schema 认定过的值（来自持久化封装，递归冻结）。标识与
 * 摘要的品牌由 Schema 的模式证明，直接取用；带时刻、路径或数字品牌的记录交给各自的领域解析器。解码函数只建
 * 事件，不查事件自己的关系：`decodeDemandEventSourcingPersistedEvent` 在建出之后查。
 */

export function decodeDemandPublishedEvent(
  header: Readonly<DemandEventHeader>,
  data: Readonly<WakeflowDemandPublishedEventDataV1>,
): Readonly<EventOf<"publication.demand-published">> {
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

export function decodeDemandCancelledEvent(
  header: Readonly<DemandEventHeader>,
  data: Readonly<WakeflowDemandCancelledEventDataV1>,
): Readonly<EventOf<"lifecycle.demand-cancelled">> {
  return Object.freeze({
    ...header,
    eventType: "lifecycle.demand-cancelled",
    data: Object.freeze({ reason: data.reason }),
  });
}

export function decodeDemandCompletedEvent(
  header: Readonly<DemandEventHeader>,
  data: Readonly<WakeflowDemandCompletedEventDataV1>,
): Readonly<EventOf<"lifecycle.demand-completed">> {
  return Object.freeze({
    ...header,
    eventType: "lifecycle.demand-completed",
    data: Object.freeze({ completion: parseDemandCompletion(data.completion) }),
  });
}

export function decodeDemandEscalatedEvent(
  header: Readonly<DemandEventHeader>,
  data: Readonly<WakeflowDemandEscalatedEventDataV1>,
): Readonly<EventOf<"lifecycle.demand-escalated">> {
  return Object.freeze({
    ...header,
    eventType: "lifecycle.demand-escalated",
    data: Object.freeze({ escalation: data.escalation }),
  });
}

export function decodeDecisionRecordedEvent(
  header: Readonly<DemandEventHeader>,
  data: Readonly<WakeflowDecisionRecordedEventDataV1>,
): Readonly<EventOf<"lifecycle.decision-recorded">> {
  return Object.freeze({
    ...header,
    eventType: "lifecycle.decision-recorded",
    data: Object.freeze({ decision: data.decision }),
  });
}

export function decodeDemandContinuedEvent(
  header: Readonly<DemandEventHeader>,
  data: Readonly<WakeflowDemandContinuedEventDataV1>,
): Readonly<EventOf<"lifecycle.demand-continued">> {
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

export function decodeManagedEvidenceRecordedEvent(
  header: Readonly<DemandEventHeader>,
  data: Readonly<WakeflowManagedEvidenceRecordedEventDataV1>,
): Readonly<EventOf<"evidence.managed-evidence-recorded">> {
  return Object.freeze({
    ...header,
    eventType: "evidence.managed-evidence-recorded",
    data: Object.freeze({ manifest: parseManagedEvidenceManifest(data.manifest) }),
  });
}

export function decodeTargetTaskPlannedEvent(
  header: Readonly<DemandEventHeader>,
  data: Readonly<WakeflowTargetTaskPlannedEventDataV1>,
): Readonly<EventOf<"tasking.target-task-planned">> {
  return Object.freeze({
    ...header,
    eventType: "tasking.target-task-planned",
    data: Object.freeze({ taskPackage: parseTaskPackage(data.taskPackage) }),
  });
}

export function decodeDeliveryPreparedEvent(
  header: Readonly<DemandEventHeader>,
  data: Readonly<WakeflowDeliveryPreparedEventDataV1>,
): Readonly<EventOf<"delivery.delivery-prepared">> {
  return Object.freeze({
    ...header,
    eventType: "delivery.delivery-prepared",
    data: Object.freeze({ envelope: parseDeliveryEnvelope(data.envelope) }),
  });
}

export function decodeDeliveryOutcomeRecordedEvent(
  header: Readonly<DemandEventHeader>,
  data: Readonly<WakeflowDeliveryOutcomeRecordedEventDataV1>,
): Readonly<EventOf<"delivery.delivery-outcome-recorded">> {
  return Object.freeze({
    ...header,
    eventType: "delivery.delivery-outcome-recorded",
    data: Object.freeze({ outcome: parseDeliveryOutcome(data.outcome) }),
  });
}

export function decodeDeliveryRearmedEvent(
  header: Readonly<DemandEventHeader>,
  data: Readonly<WakeflowDeliveryRearmedEventDataV1>,
): Readonly<EventOf<"delivery.delivery-rearmed">> {
  return Object.freeze({
    ...header,
    eventType: "delivery.delivery-rearmed",
    data: Object.freeze({ rearm: parseDeliveryRearm(data.rearm) }),
  });
}

export function decodeTargetResultRecordedEvent(
  header: Readonly<DemandEventHeader>,
  data: Readonly<WakeflowTargetResultRecordedEventDataV2>,
): Readonly<EventOf<"result.target-result-recorded">> {
  // 越级观察是版本 2 的可选成员；它的终点必须就是结果导入的时刻，由事件的关系检查保证。
  const sessionPrompts =
    data.sessionPrompts === undefined
      ? undefined
      : parseTargetSessionPromptObservation(data.sessionPrompts, "$/data/sessionPrompts");
  const result = parseTargetResult(data.result);
  const callback = decodeTargetResultCallbackRecord(data.callback, "$/data/callback");
  const evidenceResolution = decodeTargetResultEvidenceResolutions(
    data.evidenceResolution,
    "$/data/evidenceResolution",
  );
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

export function decodeCallbackReissuedEvent(
  header: Readonly<DemandEventHeader>,
  data: Readonly<WakeflowCallbackReissuedEventDataV1>,
): Readonly<EventOf<"result.callback-reissued">> {
  return Object.freeze({
    ...header,
    eventType: "result.callback-reissued",
    data: Object.freeze({
      reissue: decodeTargetResultCallbackReissue(data.reissue, "$/data/reissue"),
    }),
  });
}

export function decodeTargetResultDecidedEvent(
  header: Readonly<DemandEventHeader>,
  data: Readonly<WakeflowControllerTargetReviewDecidedEventDataV1>,
): Readonly<EventOf<"review.target-result-decided">> {
  return Object.freeze({
    ...header,
    eventType: "review.target-result-decided",
    data: Object.freeze({ decision: parseControllerReviewDecision(data.decision) }),
  });
}

export function decodeProductDefectRemediationAuthorizedEvent(
  header: Readonly<DemandEventHeader>,
  data: Readonly<WakeflowProductDefectRemediationAuthorizedEventDataV1>,
): Readonly<EventOf<"review.product-defect-remediation-authorized">> {
  return Object.freeze({
    ...header,
    eventType: "review.product-defect-remediation-authorized",
    data: Object.freeze({
      authorization: parseControllerProductDefectRemediationAuthorization(data.authorization),
    }),
  });
}

/** 一种事件的数据与封装头对不上时为真。数据里没有 Demand、时刻或派生身份的事件没有这样的关系。 */
function eventRelationBroken(event: Readonly<DemandUncommittedEvent>): boolean {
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
      return (
        result.demandId !== demandId ||
        result.report.reportedAt !== recordedAt ||
        (sessionPrompts !== undefined && sessionPrompts.until !== recordedAt) ||
        targetResultRecordedEventIdFromResult(result) !== eventId ||
        callback.callbackId !== deriveTargetResultCallbackId(result.targetResultId)
      );
    }
    case "result.callback-reissued": {
      const reissue = event.data.reissue;
      return (
        reissue.issuedAt !== recordedAt ||
        reissue.callbackId !== deriveTargetResultCallbackId(reissue.targetResultId)
      );
    }
    case "review.target-result-decided": {
      const decision = event.data.decision;
      return (
        decision.demandId !== demandId ||
        decision.decidedAt !== recordedAt ||
        controllerReviewDecisionEventId(decision) !== eventId
      );
    }
    case "review.product-defect-remediation-authorized": {
      const authorization = event.data.authorization;
      return (
        authorization.demandId !== demandId ||
        authorization.authorizedAt !== recordedAt ||
        productDefectRemediationAuthorizedEventId(authorization) !== eventId
      );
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
function unhandledEvent(_event: never): never {
  fail("relation", "$/eventType");
}

/**
 * 事件自己的关系与文本规则（Schema 说不出成员之间的关系，也说不出 NFC）：取消原因是规范文本；数据里带着
 * Demand、时刻或由记录派生的事件身份的，必须与事件头相同；回调身份必须由结果身份派生；回调记录的摘要覆盖
 * 它的 prompt，重发的代际恰好加一，证据解析收据的定位符不重复。解码之后、决策器建出事件时、事件写成持久化
 * 封装之前各查一次，三处是同一个函数。
 */
export function assertDemandEventRelations(event: Readonly<DemandUncommittedEvent>): void {
  if (
    event.eventType === "lifecycle.demand-cancelled" &&
    !isCanonicalHumanText(event.data.reason, 8192)
  ) {
    fail("text", "$/data/reason");
  }
  // 回调记录、重发与证据解析收据自己的关系由它们的模块说出（位置在事件数据之下），先于事件头的关系。
  if (event.eventType === "result.target-result-recorded") {
    assertTargetResultCallbackRecordRelations(event.data.callback, "$/data/callback");
    assertTargetResultEvidenceResolutionRelations(
      event.data.evidenceResolution,
      "$/data/evidenceResolution",
    );
  } else if (event.eventType === "result.callback-reissued") {
    assertTargetResultCallbackReissueRelations(event.data.reissue, "$/data/reissue");
  }
  if (eventRelationBroken(event)) fail("relation", "$event");
}
