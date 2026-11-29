import { WAKEFLOW_GIT_OBJECT_ID_SCHEMA } from "../../../contracts/generated/foundation/git-object-id.generated.js";
import { WAKEFLOW_LOADED_ARTIFACT_TREE_MANIFEST_SCHEMA } from "../../../contracts/generated/foundation/loaded-artifact-tree-manifest.generated.js";
import { WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA } from "../../../contracts/generated/foundation/portable-resource-path.generated.js";
import { WAKEFLOW_SHA256_DIGEST_SCHEMA } from "../../../contracts/generated/foundation/sha256-digest.generated.js";
import { WAKEFLOW_UTC_INSTANT_SCHEMA } from "../../../contracts/generated/foundation/utc-instant.generated.js";
import { WAKEFLOW_DELIVERY_ENVELOPE_SCHEMA } from "../../../contracts/generated/governance/delivery/delivery-envelope.generated.js";
import { WAKEFLOW_DELIVERY_OUTCOME_SCHEMA } from "../../../contracts/generated/governance/delivery/delivery-outcome.generated.js";
import { WAKEFLOW_DELIVERY_REARM_SCHEMA } from "../../../contracts/generated/governance/delivery/delivery-rearm.generated.js";
import { WAKEFLOW_CALLBACK_REISSUED_EVENT_DATA_V1_SCHEMA } from "../../../contracts/generated/governance/demand/callback-reissued-event-data-v1.generated.js";
import { WAKEFLOW_CONTROLLER_TARGET_REVIEW_DECIDED_EVENT_DATA_V1_SCHEMA } from "../../../contracts/generated/governance/demand/controller-target-review-decided-event-data-v1.generated.js";
import { WAKEFLOW_DELIVERY_OUTCOME_RECORDED_EVENT_DATA_V1_SCHEMA } from "../../../contracts/generated/governance/demand/delivery-outcome-recorded-event-data-v1.generated.js";
import { WAKEFLOW_DELIVERY_PREPARED_EVENT_DATA_V1_SCHEMA } from "../../../contracts/generated/governance/demand/delivery-prepared-event-data-v1.generated.js";
import { WAKEFLOW_DELIVERY_REARMED_EVENT_DATA_V1_SCHEMA } from "../../../contracts/generated/governance/demand/delivery-rearmed-event-data-v1.generated.js";
import { WAKEFLOW_DEMAND_CANCELLED_EVENT_DATA_V1_SCHEMA } from "../../../contracts/generated/governance/demand/demand-cancelled-event-data-v1.generated.js";
import { WAKEFLOW_DEMAND_COMPLETED_EVENT_DATA_V1_SCHEMA } from "../../../contracts/generated/governance/demand/demand-completed-event-data-v1.generated.js";
import { WAKEFLOW_DEMAND_PUBLISHED_EVENT_DATA_V1_SCHEMA } from "../../../contracts/generated/governance/demand/demand-published-event-data-v1.generated.js";
import { WAKEFLOW_MANAGED_EVIDENCE_RECORDED_EVENT_DATA_V1_SCHEMA } from "../../../contracts/generated/governance/demand/managed-evidence-recorded-event-data-v1.generated.js";
import { WAKEFLOW_PRODUCT_DEFECT_REMEDIATION_AUTHORIZED_EVENT_DATA_V1_SCHEMA } from "../../../contracts/generated/governance/demand/product-defect-remediation-authorized-event-data-v1.generated.js";
import { WAKEFLOW_TARGET_RESULT_RECORDED_EVENT_DATA_V1_SCHEMA } from "../../../contracts/generated/governance/demand/target-result-recorded-event-data-v1.generated.js";
import { WAKEFLOW_TARGET_RESULT_RECORDED_EVENT_DATA_V2_SCHEMA } from "../../../contracts/generated/governance/demand/target-result-recorded-event-data-v2.generated.js";
import { WAKEFLOW_TARGET_TASK_PLANNED_EVENT_DATA_V1_SCHEMA } from "../../../contracts/generated/governance/demand/target-task-planned-event-data-v1.generated.js";
import { WAKEFLOW_MANAGED_EVIDENCE_MANIFEST_SCHEMA } from "../../../contracts/generated/governance/evidence/managed-evidence-manifest.generated.js";
import { WAKEFLOW_LEDGER_AUTHORITY_MEMBER_REFERENCE_SCHEMA } from "../../../contracts/generated/governance/ledger/ledger-authority-member-reference.generated.js";
import { WAKEFLOW_DEMAND_COMPLETION_SCHEMA } from "../../../contracts/generated/governance/lifecycle/demand-completion.generated.js";
import { WAKEFLOW_IMPLEMENTATION_TARGET_RESULT_REPORT_SCHEMA } from "../../../contracts/generated/governance/result/implementation-target-result-report.generated.js";
import { WAKEFLOW_IMPLEMENTATION_TARGET_RESULT_REPORT_V2_SCHEMA } from "../../../contracts/generated/governance/result/implementation-target-result-report-v2.generated.js";
import { WAKEFLOW_TARGET_RESULT_SCHEMA } from "../../../contracts/generated/governance/result/target-result.generated.js";
import { WAKEFLOW_TARGET_RESULT_V2_SCHEMA } from "../../../contracts/generated/governance/result/target-result-v2.generated.js";
import { WAKEFLOW_TEST_TARGET_RESULT_REPORT_SCHEMA } from "../../../contracts/generated/governance/result/test-target-result-report.generated.js";
import { WAKEFLOW_TEST_TARGET_RESULT_REPORT_V2_SCHEMA } from "../../../contracts/generated/governance/result/test-target-result-report-v2.generated.js";
import { WAKEFLOW_CONTROLLER_IMPLEMENTATION_REVIEW_DECISION_SCHEMA } from "../../../contracts/generated/governance/review/controller-implementation-review-decision.generated.js";
import { WAKEFLOW_CONTROLLER_PRODUCT_DEFECT_REMEDIATION_AUTHORIZATION_SCHEMA } from "../../../contracts/generated/governance/review/controller-product-defect-remediation-authorization.generated.js";
import { WAKEFLOW_CONTROLLER_TEST_REVIEW_DECISION_SCHEMA } from "../../../contracts/generated/governance/review/controller-test-review-decision.generated.js";
import { WAKEFLOW_TASK_PACKAGE_SCHEMA } from "../../../contracts/generated/governance/tasking/task-package.generated.js";
import { WAKEFLOW_TEST_EXECUTION_ATTEMPT_SCHEMA } from "../../../contracts/generated/governance/testing/test-execution-attempt.generated.js";
import { WAKEFLOW_WINDOW_HOST_BINDING_SCHEMA } from "../../../contracts/generated/workspace/window-host-binding.generated.js";
import type { JsonObject, JsonValue } from "../../../foundation/data/json-value.js";
import {
  type EventSourcingVersionEvolutionDefinition,
  EventSourcingVersionEvolutionError,
  EventSourcingVersionEvolutionRegistry,
  type EventSourcingVersionValidator,
} from "../../../foundation/event-sourcing/event-sourcing-version-evolution.js";
import { createRuntimeJsonSchemaValidator } from "../../../foundation/schema/runtime-json-schema.js";
import {
  assertDemandEventRelations,
  type DemandEventHeader,
  type DemandUncommittedEvent,
  decodeCallbackReissuedEvent,
  decodeDecisionRecordedEvent,
  decodeDeliveryOutcomeRecordedEvent,
  decodeDeliveryPreparedEvent,
  decodeDeliveryRearmedEvent,
  decodeDemandCancelledEvent,
  decodeDemandCompletedEvent,
  decodeDemandContinuedEvent,
  decodeDemandEscalatedEvent,
  decodeDemandPublishedEvent,
  decodeManagedEvidenceRecordedEvent,
  decodeProductDefectRemediationAuthorizedEvent,
  decodeTargetResultDecidedEvent,
  decodeTargetResultRecordedEvent,
  decodeTargetTaskPlannedEvent,
  validateDecisionRecordedEventData,
  validateDemandContinuedEventData,
  validateDemandEscalatedEventData,
} from "./demand-event-sourcing-event.js";
import {
  type DemandEventSourcingPersistedEventEnvelope,
  parseDemandEventSourcingPersistedEventData,
} from "./demand-event-sourcing-persisted-event-envelope.js";

/** Demand 事件溯源各事件家族的持久化版本编解码器和当前版本写入器。 */

export const DEMAND_EVENT_SOURCING_EVENT_TYPES = Object.freeze([
  "delivery.delivery-outcome-recorded",
  "delivery.delivery-prepared",
  "delivery.delivery-rearmed",
  "evidence.managed-evidence-recorded",
  "lifecycle.decision-recorded",
  "lifecycle.demand-cancelled",
  "lifecycle.demand-completed",
  "lifecycle.demand-continued",
  "lifecycle.demand-escalated",
  "publication.demand-published",
  "result.callback-reissued",
  "result.target-result-recorded",
  "review.product-defect-remediation-authorized",
  "review.target-result-decided",
  "tasking.target-task-planned",
] as const satisfies readonly DemandEventSourcingCurrentEventType[]);

/**
 * 当前事件类型就是归约器事件联合的类型标签：版本表与注册表以它为编译期穷尽性来源；
 * 类型数组只保证是其子集，缺项由 state-version 快照测试发现。
 */
type DemandEventSourcingCurrentEventType = DemandUncommittedEvent["eventType"];

export const DEMAND_EVENT_SOURCING_CURRENT_EVENT_VERSIONS = Object.freeze({
  "delivery.delivery-outcome-recorded": 1,
  "delivery.delivery-prepared": 1,
  "delivery.delivery-rearmed": 1,
  "evidence.managed-evidence-recorded": 1,
  "lifecycle.decision-recorded": 1,
  "lifecycle.demand-cancelled": 1,
  "lifecycle.demand-completed": 1,
  "lifecycle.demand-continued": 1,
  "lifecycle.demand-escalated": 1,
  "publication.demand-published": 1,
  "result.callback-reissued": 1,
  // ADR-0030：报告升到记录版本 2 的那一次；1.4 里不再对这个事件做第二次形状改动。
  "result.target-result-recorded": 2,
  "review.product-defect-remediation-authorized": 1,
  "review.target-result-decided": 1,
  "tasking.target-task-planned": 1,
} as const satisfies Readonly<Record<DemandEventSourcingCurrentEventType, number>>);

interface EncodedCurrentDemandEventVersion {
  readonly eventType: DemandEventSourcingCurrentEventType;
  readonly eventVersion: number;
  readonly data: Readonly<JsonObject>;
}

const validatePublishedV1 = createRuntimeJsonSchemaValidator(
  WAKEFLOW_DEMAND_PUBLISHED_EVENT_DATA_V1_SCHEMA,
  [WAKEFLOW_SHA256_DIGEST_SCHEMA],
);
const validateManagedEvidenceRecordedV1 = createRuntimeJsonSchemaValidator(
  WAKEFLOW_MANAGED_EVIDENCE_RECORDED_EVENT_DATA_V1_SCHEMA,
  [
    WAKEFLOW_MANAGED_EVIDENCE_MANIFEST_SCHEMA,
    WAKEFLOW_LOADED_ARTIFACT_TREE_MANIFEST_SCHEMA,
    WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA,
    WAKEFLOW_SHA256_DIGEST_SCHEMA,
    WAKEFLOW_UTC_INSTANT_SCHEMA,
  ],
);
const validateCancelledV1 = createRuntimeJsonSchemaValidator(
  WAKEFLOW_DEMAND_CANCELLED_EVENT_DATA_V1_SCHEMA,
);
const validateCompletedV1 = createRuntimeJsonSchemaValidator(
  WAKEFLOW_DEMAND_COMPLETED_EVENT_DATA_V1_SCHEMA,
  [
    WAKEFLOW_DEMAND_COMPLETION_SCHEMA,
    WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA,
    WAKEFLOW_SHA256_DIGEST_SCHEMA,
    WAKEFLOW_UTC_INSTANT_SCHEMA,
  ],
);
const validateTargetTaskPlannedV1 = createRuntimeJsonSchemaValidator(
  WAKEFLOW_TARGET_TASK_PLANNED_EVENT_DATA_V1_SCHEMA,
  [
    WAKEFLOW_TASK_PACKAGE_SCHEMA,
    WAKEFLOW_LEDGER_AUTHORITY_MEMBER_REFERENCE_SCHEMA,
    WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA,
    WAKEFLOW_SHA256_DIGEST_SCHEMA,
    WAKEFLOW_UTC_INSTANT_SCHEMA,
  ],
);
const validateDeliveryPreparedV1 = createRuntimeJsonSchemaValidator(
  WAKEFLOW_DELIVERY_PREPARED_EVENT_DATA_V1_SCHEMA,
  [
    WAKEFLOW_DELIVERY_ENVELOPE_SCHEMA,
    WAKEFLOW_DELIVERY_OUTCOME_SCHEMA,
    WAKEFLOW_DELIVERY_REARM_SCHEMA,
    WAKEFLOW_TASK_PACKAGE_SCHEMA,
    WAKEFLOW_TEST_EXECUTION_ATTEMPT_SCHEMA,
    WAKEFLOW_LEDGER_AUTHORITY_MEMBER_REFERENCE_SCHEMA,
    WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA,
    WAKEFLOW_SHA256_DIGEST_SCHEMA,
    WAKEFLOW_UTC_INSTANT_SCHEMA,
    WAKEFLOW_WINDOW_HOST_BINDING_SCHEMA,
  ],
);
const validateDeliveryOutcomeRecordedV1 = createRuntimeJsonSchemaValidator(
  WAKEFLOW_DELIVERY_OUTCOME_RECORDED_EVENT_DATA_V1_SCHEMA,
  [
    WAKEFLOW_DELIVERY_ENVELOPE_SCHEMA,
    WAKEFLOW_DELIVERY_OUTCOME_SCHEMA,
    WAKEFLOW_DELIVERY_REARM_SCHEMA,
    WAKEFLOW_TASK_PACKAGE_SCHEMA,
    WAKEFLOW_TEST_EXECUTION_ATTEMPT_SCHEMA,
    WAKEFLOW_LEDGER_AUTHORITY_MEMBER_REFERENCE_SCHEMA,
    WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA,
    WAKEFLOW_SHA256_DIGEST_SCHEMA,
    WAKEFLOW_UTC_INSTANT_SCHEMA,
    WAKEFLOW_WINDOW_HOST_BINDING_SCHEMA,
  ],
);
const validateDeliveryRearmedV1 = createRuntimeJsonSchemaValidator(
  WAKEFLOW_DELIVERY_REARMED_EVENT_DATA_V1_SCHEMA,
  [
    WAKEFLOW_DELIVERY_ENVELOPE_SCHEMA,
    WAKEFLOW_DELIVERY_OUTCOME_SCHEMA,
    WAKEFLOW_DELIVERY_REARM_SCHEMA,
    WAKEFLOW_TASK_PACKAGE_SCHEMA,
    WAKEFLOW_TEST_EXECUTION_ATTEMPT_SCHEMA,
    WAKEFLOW_LEDGER_AUTHORITY_MEMBER_REFERENCE_SCHEMA,
    WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA,
    WAKEFLOW_SHA256_DIGEST_SCHEMA,
    WAKEFLOW_UTC_INSTANT_SCHEMA,
    WAKEFLOW_WINDOW_HOST_BINDING_SCHEMA,
  ],
);
const validateTargetResultRecordedV1 = createRuntimeJsonSchemaValidator(
  WAKEFLOW_TARGET_RESULT_RECORDED_EVENT_DATA_V1_SCHEMA,
  [
    WAKEFLOW_TARGET_RESULT_SCHEMA,
    WAKEFLOW_IMPLEMENTATION_TARGET_RESULT_REPORT_SCHEMA,
    WAKEFLOW_TEST_TARGET_RESULT_REPORT_SCHEMA,
    WAKEFLOW_GIT_OBJECT_ID_SCHEMA,
    WAKEFLOW_TASK_PACKAGE_SCHEMA,
    WAKEFLOW_LEDGER_AUTHORITY_MEMBER_REFERENCE_SCHEMA,
    WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA,
    WAKEFLOW_SHA256_DIGEST_SCHEMA,
    WAKEFLOW_UTC_INSTANT_SCHEMA,
    WAKEFLOW_WINDOW_HOST_BINDING_SCHEMA,
  ],
);
const validateControllerTargetReviewDecidedV1 = createRuntimeJsonSchemaValidator(
  WAKEFLOW_CONTROLLER_TARGET_REVIEW_DECIDED_EVENT_DATA_V1_SCHEMA,
  [
    WAKEFLOW_CONTROLLER_IMPLEMENTATION_REVIEW_DECISION_SCHEMA,
    WAKEFLOW_CONTROLLER_TEST_REVIEW_DECISION_SCHEMA,
    WAKEFLOW_TASK_PACKAGE_SCHEMA,
    WAKEFLOW_LEDGER_AUTHORITY_MEMBER_REFERENCE_SCHEMA,
    WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA,
    WAKEFLOW_SHA256_DIGEST_SCHEMA,
    WAKEFLOW_UTC_INSTANT_SCHEMA,
  ],
);
const validateCallbackReissuedV1 = createRuntimeJsonSchemaValidator(
  WAKEFLOW_CALLBACK_REISSUED_EVENT_DATA_V1_SCHEMA,
  [WAKEFLOW_SHA256_DIGEST_SCHEMA, WAKEFLOW_UTC_INSTANT_SCHEMA],
);
const validateProductDefectRemediationAuthorizedV1 = createRuntimeJsonSchemaValidator(
  WAKEFLOW_PRODUCT_DEFECT_REMEDIATION_AUTHORIZED_EVENT_DATA_V1_SCHEMA,
  [
    WAKEFLOW_CONTROLLER_PRODUCT_DEFECT_REMEDIATION_AUTHORIZATION_SCHEMA,
    WAKEFLOW_SHA256_DIGEST_SCHEMA,
    WAKEFLOW_UTC_INSTANT_SCHEMA,
  ],
);

const validateTargetResultRecordedV2 = createRuntimeJsonSchemaValidator(
  WAKEFLOW_TARGET_RESULT_RECORDED_EVENT_DATA_V2_SCHEMA,
  [
    WAKEFLOW_TARGET_RESULT_V2_SCHEMA,
    WAKEFLOW_IMPLEMENTATION_TARGET_RESULT_REPORT_SCHEMA,
    WAKEFLOW_IMPLEMENTATION_TARGET_RESULT_REPORT_V2_SCHEMA,
    WAKEFLOW_TEST_TARGET_RESULT_REPORT_SCHEMA,
    WAKEFLOW_TEST_TARGET_RESULT_REPORT_V2_SCHEMA,
    WAKEFLOW_GIT_OBJECT_ID_SCHEMA,
    WAKEFLOW_TASK_PACKAGE_SCHEMA,
    WAKEFLOW_LEDGER_AUTHORITY_MEMBER_REFERENCE_SCHEMA,
    WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA,
    WAKEFLOW_SHA256_DIGEST_SCHEMA,
    WAKEFLOW_UTC_INSTANT_SCHEMA,
    WAKEFLOW_WINDOW_HOST_BINDING_SCHEMA,
  ],
);

/**
 * `result.target-result-recorded` 的第一步升级（ADR-0030 决定 4）：版本 1 → 版本 2。
 *
 * 版本 2 的事件数据允许报告是记录版本 2（带逐条锚点的结论与任务包之外收到的指示）。版本 1 的事件里报告
 * 一律是记录版本 1；升级不动它的任何字节：报告的摘要、结果的摘要、评审单元与决定里引用它们的摘要都是在
 * 原来的字节上算出来的，替旧报告补成员就得重算这一串摘要，等于改写历史。"未记录"由报告自己的记录版本
 * 表达——读它的代码看到版本 1 就知道那两项没有记录，不补造结论。
 */
function upcastTargetResultRecordedV1(value: Readonly<JsonValue>): Readonly<JsonValue> {
  return value;
}

/** 事件头（来自持久化封装）。 */
function headerOf(
  envelope: Readonly<DemandEventSourcingPersistedEventEnvelope>,
): Readonly<DemandEventHeader> {
  return Object.freeze({
    eventId: envelope.eventId,
    demandId: envelope.demandId,
    recordedAt: envelope.recordedAt,
  });
}

/**
 * 一个事件家族：受支持的持久化版本、当前版本的校验器，以及"把持久化数据演进到当前版本、再建出当前事件"的
 * 解码。各家族当前版本的数据类型不同，这里把它们收成同一个签名，按事件类型查表不需要强转。
 */
interface DemandEventFamily {
  readonly currentVersion: number;
  readonly supportedVersions: readonly number[];
  readonly validateCurrent: EventSourcingVersionValidator<unknown>;
  readonly decode: (
    envelope: Readonly<DemandEventSourcingPersistedEventEnvelope>,
  ) => Readonly<DemandUncommittedEvent>;
}

function eventFamily<Current>(
  definition: EventSourcingVersionEvolutionDefinition<Current>,
  decode: (
    header: Readonly<DemandEventHeader>,
    data: Readonly<Current>,
  ) => Readonly<DemandUncommittedEvent>,
): Readonly<DemandEventFamily> {
  const registry = new EventSourcingVersionEvolutionRegistry(definition);
  return Object.freeze({
    currentVersion: definition.currentVersion,
    supportedVersions: registry.supportedVersions,
    validateCurrent: definition.current,
    decode: (envelope: Readonly<DemandEventSourcingPersistedEventEnvelope>) =>
      decode(headerOf(envelope), registry.evolve(envelope.eventVersion, envelope.data)),
  });
}

/** 只有一个持久化版本的家族：当前版本就是版本 1。 */
function singleVersion<Current>(
  eventType: DemandEventSourcingCurrentEventType,
  current: EventSourcingVersionValidator<Current>,
): EventSourcingVersionEvolutionDefinition<Current> {
  return {
    currentVersion: DEMAND_EVENT_SOURCING_CURRENT_EVENT_VERSIONS[eventType],
    current,
    history: [],
    steps: [],
  };
}

const EVENT_FAMILIES = Object.freeze({
  "delivery.delivery-outcome-recorded": eventFamily(
    singleVersion("delivery.delivery-outcome-recorded", validateDeliveryOutcomeRecordedV1),
    decodeDeliveryOutcomeRecordedEvent,
  ),
  "delivery.delivery-prepared": eventFamily(
    singleVersion("delivery.delivery-prepared", validateDeliveryPreparedV1),
    decodeDeliveryPreparedEvent,
  ),
  "delivery.delivery-rearmed": eventFamily(
    singleVersion("delivery.delivery-rearmed", validateDeliveryRearmedV1),
    decodeDeliveryRearmedEvent,
  ),
  "evidence.managed-evidence-recorded": eventFamily(
    singleVersion("evidence.managed-evidence-recorded", validateManagedEvidenceRecordedV1),
    decodeManagedEvidenceRecordedEvent,
  ),
  "lifecycle.decision-recorded": eventFamily(
    singleVersion("lifecycle.decision-recorded", validateDecisionRecordedEventData),
    decodeDecisionRecordedEvent,
  ),
  "lifecycle.demand-cancelled": eventFamily(
    singleVersion("lifecycle.demand-cancelled", validateCancelledV1),
    decodeDemandCancelledEvent,
  ),
  "lifecycle.demand-completed": eventFamily(
    singleVersion("lifecycle.demand-completed", validateCompletedV1),
    decodeDemandCompletedEvent,
  ),
  "lifecycle.demand-continued": eventFamily(
    singleVersion("lifecycle.demand-continued", validateDemandContinuedEventData),
    decodeDemandContinuedEvent,
  ),
  "lifecycle.demand-escalated": eventFamily(
    singleVersion("lifecycle.demand-escalated", validateDemandEscalatedEventData),
    decodeDemandEscalatedEvent,
  ),
  "publication.demand-published": eventFamily(
    singleVersion("publication.demand-published", validatePublishedV1),
    decodeDemandPublishedEvent,
  ),
  "result.callback-reissued": eventFamily(
    singleVersion("result.callback-reissued", validateCallbackReissuedV1),
    decodeCallbackReissuedEvent,
  ),
  "result.target-result-recorded": eventFamily(
    {
      currentVersion: DEMAND_EVENT_SOURCING_CURRENT_EVENT_VERSIONS["result.target-result-recorded"],
      current: validateTargetResultRecordedV2,
      history: [{ version: 1, validate: validateTargetResultRecordedV1 }],
      steps: [{ fromVersion: 1, toVersion: 2, upcast: upcastTargetResultRecordedV1 }],
    },
    decodeTargetResultRecordedEvent,
  ),
  "review.product-defect-remediation-authorized": eventFamily(
    singleVersion(
      "review.product-defect-remediation-authorized",
      validateProductDefectRemediationAuthorizedV1,
    ),
    decodeProductDefectRemediationAuthorizedEvent,
  ),
  "review.target-result-decided": eventFamily(
    singleVersion("review.target-result-decided", validateControllerTargetReviewDecidedV1),
    decodeTargetResultDecidedEvent,
  ),
  "tasking.target-task-planned": eventFamily(
    singleVersion("tasking.target-task-planned", validateTargetTaskPlannedV1),
    decodeTargetTaskPlannedEvent,
  ),
} as const satisfies Readonly<Record<DemandEventSourcingCurrentEventType, DemandEventFamily>>);

export const DEMAND_EVENT_SOURCING_SUPPORTED_EVENT_VERSIONS = Object.freeze({
  "delivery.delivery-outcome-recorded":
    EVENT_FAMILIES["delivery.delivery-outcome-recorded"].supportedVersions,
  "delivery.delivery-prepared": EVENT_FAMILIES["delivery.delivery-prepared"].supportedVersions,
  "delivery.delivery-rearmed": EVENT_FAMILIES["delivery.delivery-rearmed"].supportedVersions,
  "evidence.managed-evidence-recorded":
    EVENT_FAMILIES["evidence.managed-evidence-recorded"].supportedVersions,
  "lifecycle.decision-recorded": EVENT_FAMILIES["lifecycle.decision-recorded"].supportedVersions,
  "lifecycle.demand-cancelled": EVENT_FAMILIES["lifecycle.demand-cancelled"].supportedVersions,
  "lifecycle.demand-completed": EVENT_FAMILIES["lifecycle.demand-completed"].supportedVersions,
  "lifecycle.demand-continued": EVENT_FAMILIES["lifecycle.demand-continued"].supportedVersions,
  "lifecycle.demand-escalated": EVENT_FAMILIES["lifecycle.demand-escalated"].supportedVersions,
  "publication.demand-published": EVENT_FAMILIES["publication.demand-published"].supportedVersions,
  "result.callback-reissued": EVENT_FAMILIES["result.callback-reissued"].supportedVersions,
  "result.target-result-recorded":
    EVENT_FAMILIES["result.target-result-recorded"].supportedVersions,
  "review.product-defect-remediation-authorized":
    EVENT_FAMILIES["review.product-defect-remediation-authorized"].supportedVersions,
  "review.target-result-decided": EVENT_FAMILIES["review.target-result-decided"].supportedVersions,
  "tasking.target-task-planned": EVENT_FAMILIES["tasking.target-task-planned"].supportedVersions,
} as const satisfies Readonly<Record<DemandEventSourcingCurrentEventType, readonly number[]>>);

function isDemandEventSourcingCurrentEventType(
  value: string,
): value is DemandEventSourcingCurrentEventType {
  return Object.hasOwn(EVENT_FAMILIES, value);
}

/**
 * 读盘时的解码，也是从未知数据到事件的唯一一步：封装里的数据由它的版本的 Schema 认定、逐级演进到当前版本，
 * 由当前版本的 Schema 认定之后建出带类型的事件，再查事件自己的关系。
 */
export function decodeDemandEventSourcingPersistedEvent(
  envelope: Readonly<DemandEventSourcingPersistedEventEnvelope>,
): Readonly<DemandUncommittedEvent> {
  if (!isDemandEventSourcingCurrentEventType(envelope.eventType)) {
    throw new EventSourcingVersionEvolutionError("unsupported-version", "$/eventType");
  }
  const event = EVENT_FAMILIES[envelope.eventType].decode(envelope);
  assertDemandEventRelations(event);
  return event;
}

/**
 * 当前版本写入器永远只编码事件家族登记的最新持久化版本。事件数据在这里成为一份独立、递归冻结的 JSON 快照，
 * 并由当前版本的 Schema 认定一次：手写的事件类型证明不了生成类型的全部约束（只读数组、有上限的元组），而写进
 * 只追加的历史里的字节改不回来。
 */
export function encodeCurrentDemandEventVersion(
  event: Readonly<DemandUncommittedEvent>,
): Readonly<EncodedCurrentDemandEventVersion> {
  const family = EVENT_FAMILIES[event.eventType];
  const data = parseDemandEventSourcingPersistedEventData(event.data, "$data");
  const admitted = family.validateCurrent(data);
  if (!admitted.ok) {
    throw new EventSourcingVersionEvolutionError("codec", `$data${admitted.path.slice(1)}`);
  }
  return Object.freeze({
    eventType: event.eventType,
    eventVersion: family.currentVersion,
    data,
  });
}
