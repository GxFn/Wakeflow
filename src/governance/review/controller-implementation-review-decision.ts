import { WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA } from "../../contracts/generated/foundation/portable-resource-path.generated.js";
import { WAKEFLOW_SHA256_DIGEST_SCHEMA } from "../../contracts/generated/foundation/sha256-digest.generated.js";
import { WAKEFLOW_UTC_INSTANT_SCHEMA } from "../../contracts/generated/foundation/utc-instant.generated.js";
import { WAKEFLOW_LEDGER_AUTHORITY_MEMBER_REFERENCE_SCHEMA } from "../../contracts/generated/governance/ledger/ledger-authority-member-reference.generated.js";
import type { WakeflowControllerImplementationReviewDecision as DecisionWire } from "../../contracts/generated/governance/review/controller-implementation-review-decision.generated.js";
import { WAKEFLOW_CONTROLLER_IMPLEMENTATION_REVIEW_DECISION_SCHEMA } from "../../contracts/generated/governance/review/controller-implementation-review-decision.generated.js";
import { WAKEFLOW_TASK_PACKAGE_SCHEMA } from "../../contracts/generated/governance/tasking/task-package.generated.js";
import {
  createWakeflowDurableId,
  type WakeflowDurableId,
} from "../../contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import { parseJsonValue } from "../../foundation/data/json-value.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import { createUuidV4, type UuidV4Factory } from "../../foundation/identity/uuid-v4.js";
import { createRuntimeJsonSchemaValidator } from "../../foundation/schema/runtime-json-schema.js";
import { isCanonicalHumanText } from "../../foundation/text/canonical-text.js";
import { parseUtcInstant, type UtcInstant } from "../../foundation/time/utc-instant.js";
import { readUtcWallClock, type UtcWallClock } from "../../foundation/time/wall-clock.js";
import { parseDemandEventStreamRevision } from "../../contracts/identity/demand-event-stream-position.js";
import { REVIEW_IDENTIFIER_PATTERN } from "../../contracts/vocabulary/review-identifiers.js";
import {
  type ControllerImplementationReviewCheck,
  type ControllerReviewCallbackLanding,
  type ControllerReviewEscalation,
  type ControllerReviewEscalationWire,
  type ControllerReviewedTargetResult,
  type ControllerReviewResumption,
  type ControllerReviewResumptionWire,
  type ControllerReviewTargetCompletion,
  type ControllerReviewWaitingOn,
  type ControllerReviewWaitingOnWire,
  normalizeControllerReviewCallbackLanding,
  normalizeControllerReviewEscalation,
  normalizeControllerReviewResumption,
  normalizeControllerReviewTargetCompletion,
  normalizeControllerReviewWaitingOn,
} from "./controller-review-decision-contract.js";

/**
 * Wakeflow Governance / Review：Controller对单个implementation Target的审查决定。
 *
 * 本记录保存决定主体、被审查的Snapshot/Result并发基线、Controller独立检查和最终
 * 业务意图（ADR-0012 D5：accept、rework、blocked、escalate）。escalate 携带给用户的
 * 升级内容；blocked 或 escalated 之后的新决定携带 resumption；回调落地与目标会话完成
 * 证据由 Wakeflow 派生写入。它不把Target Report当成事实，也不执行后续重派或宿主效果。
 *
 * 1.4.8 的可选成员：检查上的 `anchorIds` 与 `establishedBy`、blocked 决定的 `waitingOn`、续接依据里的
 * `userAnswer`、决定所依的 `delegatedItems`。它们没写就是缺席（词汇模块说明了为什么不归一成 `null`）；
 * 锚点是否属于任务包、条目是否在需求里由切片核对，这里只保证形状、去重与"`waitingOn` 只属于 blocked"。
 */

const DECISION_KIND = "WakeflowControllerImplementationReviewDecision" as const;
const DECISION_SCHEMA_VERSION = 1 as const;

export type ControllerImplementationReviewDecisionType =
  | "accept"
  | "rework"
  | "blocked"
  | "escalate";

export type ControllerRequirementAlignment = "aligned" | "mismatch" | "unresolved";

export type ControllerImplementationQuality = "satisfactory" | "defective" | "unverified";

/** 不含身份、Review基线和时间的Controller审查判断内容。 */
export interface ControllerImplementationReviewJudgment {
  readonly decision: ControllerImplementationReviewDecisionType;
  readonly assessment: Readonly<{
    readonly requirementAlignment: ControllerRequirementAlignment;
    readonly implementationQuality: ControllerImplementationQuality;
  }>;
  readonly independentChecks: readonly [
    Readonly<ControllerImplementationReviewCheck>,
    ...Readonly<ControllerImplementationReviewCheck>[],
  ];
  readonly rationale: string;
  readonly blockingReasons: readonly string[];
  readonly residualRisks: readonly string[];
  readonly escalation: Readonly<ControllerReviewEscalation> | null;
  readonly resumption: Readonly<ControllerReviewResumption> | null;
  /** blocked 决定在等谁；只属于 blocked，没写就是没有记录。 */
  readonly waitingOn?: Readonly<ControllerReviewWaitingOn>;
  /** 这次决定所依的、源需求里交给 Controller 直接决定的条目（`cd-N`）。 */
  readonly delegatedItems?: readonly [string, ...string[]];
}

/**
 * Controller 自己把一个验收锚点绑到本 Demand 已登记的托管证据上：needs-review 结果被 accept 的依据
 * （§13.121 D7）。覆盖全部锚点、证据存在于本 Demand 由切片核对；这里只保证形状与去重。
 */
export interface ControllerReviewAnchorEvidence {
  readonly anchorId: string;
  readonly evidenceIds: readonly [
    WakeflowDurableId<"evidence">,
    ...WakeflowDurableId<"evidence">[],
  ];
}

export interface ControllerImplementationReviewDecision
  extends ControllerImplementationReviewJudgment {
  readonly kind: typeof DECISION_KIND;
  readonly schemaVersion: typeof DECISION_SCHEMA_VERSION;
  readonly targetReviewDecisionId: WakeflowDurableId<"target-review-decision">;
  readonly programId: WakeflowDurableId<"program">;
  readonly demandId: WakeflowDurableId<"demand">;
  readonly targetTaskId: WakeflowDurableId<"target-task">;
  readonly controllerWindowId: WakeflowDurableId<"window">;
  readonly reviewed: Readonly<ControllerReviewedTargetResult>;
  /** Controller 会话对 wake-controller 回调的落地记录；无记录为 null。 */
  readonly callbackLanding: Readonly<ControllerReviewCallbackLanding> | null;
  /** 目标会话在结果之后的 Stop/turn-complete/session-end 记录；accept 必须具备。 */
  readonly targetCompletion: Readonly<ControllerReviewTargetCompletion> | null;
  /** accept 一个 needs-review 结果时 Controller 的锚点→托管证据绑定；其它情形为 null（§13.121 D7）。 */
  readonly anchorEvidence: readonly Readonly<ControllerReviewAnchorEvidence>[] | null;
  readonly decidedAt: UtcInstant;
  readonly decisionDigest: Sha256Digest;
}

/**
 * 升级、续接与 `waitingOn` 按请求带来的样子交进来，由这里用本记录的 `fail` 归一：Controller 写坏了它们，
 * 是这份决定自己的错误，与别的成员一样（层次计划 §10.2）。
 */
export type CreateControllerImplementationReviewDecisionInput = Omit<
  ControllerImplementationReviewDecision,
  | "kind"
  | "schemaVersion"
  | "targetReviewDecisionId"
  | "decidedAt"
  | "decisionDigest"
  | "escalation"
  | "resumption"
  | "waitingOn"
> & {
  readonly escalation: Readonly<ControllerReviewEscalationWire> | null;
  readonly resumption: Readonly<ControllerReviewResumptionWire> | null;
  readonly waitingOn?: Readonly<ControllerReviewWaitingOnWire>;
};

export interface CreateControllerImplementationReviewDecisionOptions {
  readonly clock?: UtcWallClock;
  readonly uuidFactory?: UuidV4Factory;
}

export type ControllerImplementationReviewDecisionErrorReason =
  | "schema"
  | "digest"
  | "text"
  | "relation";

/** Controller审查决定准入或创建失败时的稳定错误。 */
class ControllerImplementationReviewDecisionError extends ModuleError<ControllerImplementationReviewDecisionErrorReason> {
  static override readonly code = "wakeflow-controller-implementation-review-decision";
}

const fail: Fail<ControllerImplementationReviewDecisionErrorReason> = failWith(
  ControllerImplementationReviewDecisionError,
);

const validateWire = createRuntimeJsonSchemaValidator(
  WAKEFLOW_CONTROLLER_IMPLEMENTATION_REVIEW_DECISION_SCHEMA,
  [
    WAKEFLOW_LEDGER_AUTHORITY_MEMBER_REFERENCE_SCHEMA,
    WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA,
    WAKEFLOW_SHA256_DIGEST_SCHEMA,
    WAKEFLOW_TASK_PACKAGE_SCHEMA,
    WAKEFLOW_UTC_INSTANT_SCHEMA,
  ],
);

function humanText(value: unknown, path: string): string {
  if (!isCanonicalHumanText(value, 8192)) fail("text", path);
  return value;
}

function checkId(value: unknown, path: string): string {
  if (typeof value !== "string" || !REVIEW_IDENTIFIER_PATTERN.test(value)) {
    fail("text", path);
  }
  return value;
}

function textList(values: readonly unknown[], path: string): readonly string[] {
  const admitted = values.map((value, index) => humanText(value, `${path}/${index}`));
  if (new Set(admitted).size !== admitted.length) fail("relation", path);
  return Object.freeze(admitted);
}

/** 非空且不重复的标识列表（检查点名的锚点、决定所依的条目）；重复是这份记录的关系错误。 */
function identifierTuple(values: readonly string[], path: string): readonly [string, ...string[]] {
  const [first, ...rest] = values;
  if (first === undefined) fail("schema", path);
  if (new Set(values).size !== values.length) fail("relation", path);
  return Object.freeze([first, ...rest]);
}

/** 一条独立检查：四个必有成员，加上写了才有的 `anchorIds` 与 `establishedBy`——没写就不出现这个键。 */
function checkOf(
  check: DecisionWire["independentChecks"][number],
  index: number,
): Readonly<ControllerImplementationReviewCheck> {
  const path = `$/independentChecks/${index}`;
  const anchorIds =
    check.anchorIds === undefined
      ? undefined
      : identifierTuple(
          check.anchorIds.map((anchorId, position) =>
            checkId(anchorId, `${path}/anchorIds/${position}`),
          ),
          `${path}/anchorIds`,
        );
  return Object.freeze({
    checkId: checkId(check.checkId, `${path}/checkId`),
    method: humanText(check.method, `${path}/method`),
    outcome: check.outcome,
    observation: humanText(check.observation, `${path}/observation`),
    ...(anchorIds === undefined ? {} : { anchorIds }),
    ...(check.establishedBy === undefined ? {} : { establishedBy: check.establishedBy }),
  });
}

/** 全部独立检查：逐条重建，`checkId` 在一份决定里唯一。 */
function checksOf(
  wire: DecisionWire["independentChecks"],
): ControllerImplementationReviewJudgment["independentChecks"] {
  const checks = wire.map(checkOf);
  if (new Set(checks.map((check) => check.checkId)).size !== checks.length) {
    fail("relation", "$/independentChecks");
  }
  const [firstCheck, ...otherChecks] = checks;
  if (firstCheck === undefined) fail("schema", "$/independentChecks");
  return Object.freeze([firstCheck, ...otherChecks]);
}

/**
 * 决定与升级、恢复依据的最小一致性：escalate 当且仅当携带升级内容；accept 必须有目标
 * 会话完成证据；`waitingOn` 只属于 blocked（位置指到它自己）。决定准入的其余规则（结果 completed、
 * 锚点全映射、rework 刹车）由切片与决定器承担。
 */
function assertControllerImplementationReviewJudgment(
  judgment: Readonly<ControllerImplementationReviewJudgment>,
  targetCompletion: Readonly<ControllerReviewTargetCompletion> | null,
): void {
  const { decision, assessment, blockingReasons, escalation } = judgment;
  if (
    (decision === "escalate") !== (escalation !== null) ||
    (decision === "accept" &&
      (targetCompletion === null ||
        assessment.requirementAlignment !== "aligned" ||
        assessment.implementationQuality !== "satisfactory" ||
        blockingReasons.length !== 0)) ||
    (decision === "blocked" && blockingReasons.length === 0)
  ) {
    fail("relation", "$/decision");
  }
  if (judgment.waitingOn !== undefined && decision !== "blocked") fail("relation", "$/waitingOn");
}

/**
 * 摘要依据：`anchorEvidence` 只在非 null 时进入，存量决定的摘要不变（§13.121 D7）；`waitingOn` 与
 * `delegatedItems` 写了才进入（1.4.8），所以不带它们的决定的依据与此前逐字节相同。
 */
type DecisionBasis = Omit<
  ControllerImplementationReviewDecision,
  "decisionDigest" | "anchorEvidence"
> & {
  readonly anchorEvidence?: readonly Readonly<ControllerReviewAnchorEvidence>[];
};

function decisionBasis(
  value: Omit<ControllerImplementationReviewDecision, "decisionDigest">,
): DecisionBasis {
  return {
    kind: DECISION_KIND,
    schemaVersion: DECISION_SCHEMA_VERSION,
    targetReviewDecisionId: value.targetReviewDecisionId,
    programId: value.programId,
    demandId: value.demandId,
    targetTaskId: value.targetTaskId,
    controllerWindowId: value.controllerWindowId,
    reviewed: value.reviewed,
    decision: value.decision,
    assessment: value.assessment,
    independentChecks: value.independentChecks,
    rationale: value.rationale,
    blockingReasons: value.blockingReasons,
    residualRisks: value.residualRisks,
    escalation: value.escalation,
    resumption: value.resumption,
    callbackLanding: value.callbackLanding,
    targetCompletion: value.targetCompletion,
    ...(value.anchorEvidence === null ? {} : { anchorEvidence: value.anchorEvidence }),
    ...(value.waitingOn === undefined ? {} : { waitingOn: value.waitingOn }),
    ...(value.delegatedItems === undefined ? {} : { delegatedItems: value.delegatedItems }),
    decidedAt: value.decidedAt,
  };
}

function anchorEvidenceOf(
  value: DecisionWire["anchorEvidence"],
): readonly Readonly<ControllerReviewAnchorEvidence>[] | null {
  if (value === undefined || value === null) return null;
  const entries = value.map((entry, index) => {
    const evidenceIds = entry.evidenceIds;
    const [first, ...rest] = evidenceIds;
    if (first === undefined) fail("schema", `$/anchorEvidence/${index}/evidenceIds`);
    if (new Set(evidenceIds).size !== evidenceIds.length) {
      fail("relation", `$/anchorEvidence/${index}/evidenceIds`);
    }
    return Object.freeze({
      anchorId: checkId(entry.anchorId, `$/anchorEvidence/${index}/anchorId`),
      evidenceIds: Object.freeze([first, ...rest] as const),
    });
  });
  if (new Set(entries.map((entry) => entry.anchorId)).size !== entries.length) {
    fail("relation", "$/anchorEvidence");
  }
  return Object.freeze(entries);
}

function reviewedOf(wire: DecisionWire["reviewed"]): Readonly<ControllerReviewedTargetResult> {
  return Object.freeze({
    snapshotDigest: wire.snapshotDigest,
    reviewUnitDigest: wire.reviewUnitDigest,
    stateDigest: wire.stateDigest,
    streamRevision: parseDemandEventStreamRevision(
      wire.streamRevision,
      "$/reviewed/streamRevision",
    ),
    taskPackageId: wire.taskPackageId,
    taskPackageDigest: wire.taskPackageDigest,
    targetResultId: wire.targetResultId,
    targetResultDigest: wire.targetResultDigest,
    targetResultOutcome: wire.targetResultOutcome,
    targetResultReportedAt: parseUtcInstant(
      wire.targetResultReportedAt,
      "$/reviewed/targetResultReportedAt",
    ),
  });
}

/** 严格解析并复验一份Controller单Target审查决定。 */
export function parseControllerImplementationReviewDecision(
  value: unknown,
): Readonly<ControllerImplementationReviewDecision> {
  const validated = validateWire(parseJsonValue(value, "$decision"));
  if (!validated.ok) fail("schema", validated.path);
  const wire = validated.value;
  // 检查先于其余成员准入：一份记录有两处毛病时，先报的仍是检查的那一处。
  const independentChecks = checksOf(wire.independentChecks);
  const targetCompletion = normalizeControllerReviewTargetCompletion(
    wire.targetCompletion,
    "$/targetCompletion",
  );
  const anchorEvidence = anchorEvidenceOf(wire.anchorEvidence);
  const judgment: ControllerImplementationReviewJudgment = {
    decision: wire.decision,
    assessment: Object.freeze({
      requirementAlignment: wire.assessment.requirementAlignment,
      implementationQuality: wire.assessment.implementationQuality,
    }),
    independentChecks,
    rationale: humanText(wire.rationale, "$/rationale"),
    blockingReasons: textList(wire.blockingReasons, "$/blockingReasons"),
    residualRisks: textList(wire.residualRisks, "$/residualRisks"),
    escalation:
      wire.escalation === null
        ? null
        : normalizeControllerReviewEscalation(wire.escalation, "$/escalation", fail),
    resumption:
      wire.resumption === null
        ? null
        : normalizeControllerReviewResumption(wire.resumption, "$/resumption", fail),
    ...(wire.waitingOn === undefined
      ? {}
      : { waitingOn: normalizeControllerReviewWaitingOn(wire.waitingOn, "$/waitingOn", fail) }),
    ...(wire.delegatedItems === undefined
      ? {}
      : { delegatedItems: identifierTuple(wire.delegatedItems, "$/delegatedItems") }),
  };
  assertControllerImplementationReviewJudgment(judgment, targetCompletion);
  const basis = decisionBasis({
    kind: DECISION_KIND,
    schemaVersion: DECISION_SCHEMA_VERSION,
    targetReviewDecisionId: wire.targetReviewDecisionId,
    programId: wire.programId,
    demandId: wire.demandId,
    targetTaskId: wire.targetTaskId,
    controllerWindowId: wire.controllerWindowId,
    reviewed: reviewedOf(wire.reviewed),
    ...judgment,
    callbackLanding: normalizeControllerReviewCallbackLanding(
      wire.callbackLanding,
      "$/callbackLanding",
    ),
    targetCompletion,
    anchorEvidence,
    decidedAt: parseUtcInstant(wire.decidedAt, "$/decidedAt"),
  });
  // 锚点绑定只属于 accept；needs-review 结果的 accept 没有绑定就没有依据（§13.121 D7）。
  if (
    (anchorEvidence !== null && basis.decision !== "accept") ||
    (basis.decision === "accept" &&
      basis.reviewed.targetResultOutcome === "needs-review" &&
      anchorEvidence === null)
  ) {
    fail("relation", "$/anchorEvidence");
  }
  const decisionDigest = wire.decisionDigest;
  if (computeCanonicalJsonSha256Digest(basis) !== decisionDigest) {
    fail("digest", "$/decisionDigest");
  }
  return Object.freeze({ ...basis, anchorEvidence, decisionDigest });
}

/** 从Controller陈述、墙上时钟和单个新UUID创建审查决定。 */
export function createControllerImplementationReviewDecision(
  input: Readonly<CreateControllerImplementationReviewDecisionInput>,
  options: CreateControllerImplementationReviewDecisionOptions = {},
): Readonly<ControllerImplementationReviewDecision> {
  // 升级、续接与 waitingOn 先归一：写坏了时不消耗 UUID，也不读时钟。
  const escalation =
    input.escalation === null
      ? null
      : normalizeControllerReviewEscalation(input.escalation, "$/escalation", fail);
  const resumption =
    input.resumption === null
      ? null
      : normalizeControllerReviewResumption(input.resumption, "$/resumption", fail);
  const waitingOn =
    input.waitingOn === undefined
      ? undefined
      : normalizeControllerReviewWaitingOn(input.waitingOn, "$/waitingOn", fail);
  const targetReviewDecisionId = createWakeflowDurableId(
    "target-review-decision",
    createUuidV4(options.uuidFactory),
  );
  const decidedAt =
    options.clock === undefined ? readUtcWallClock() : readUtcWallClock(options.clock);
  const basis = decisionBasis({
    kind: DECISION_KIND,
    schemaVersion: DECISION_SCHEMA_VERSION,
    targetReviewDecisionId,
    programId: input.programId,
    demandId: input.demandId,
    targetTaskId: input.targetTaskId,
    controllerWindowId: input.controllerWindowId,
    reviewed: input.reviewed,
    decision: input.decision,
    assessment: input.assessment,
    independentChecks: input.independentChecks,
    rationale: input.rationale,
    blockingReasons: input.blockingReasons,
    residualRisks: input.residualRisks,
    escalation,
    resumption,
    callbackLanding: input.callbackLanding,
    targetCompletion: input.targetCompletion,
    anchorEvidence: input.anchorEvidence,
    ...(waitingOn === undefined ? {} : { waitingOn }),
    ...(input.delegatedItems === undefined ? {} : { delegatedItems: input.delegatedItems }),
    decidedAt,
  });
  return parseControllerImplementationReviewDecision({
    ...basis,
    decisionDigest: computeCanonicalJsonSha256Digest(basis),
  });
}
