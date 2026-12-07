import { WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA } from "../../contracts/generated/foundation/portable-resource-path.generated.js";
import { WAKEFLOW_SHA256_DIGEST_SCHEMA } from "../../contracts/generated/foundation/sha256-digest.generated.js";
import { WAKEFLOW_UTC_INSTANT_SCHEMA } from "../../contracts/generated/foundation/utc-instant.generated.js";
import { WAKEFLOW_LEDGER_AUTHORITY_MEMBER_REFERENCE_SCHEMA } from "../../contracts/generated/governance/ledger/ledger-authority-member-reference.generated.js";
import type { WakeflowControllerTestReviewDecision as DecisionWire } from "../../contracts/generated/governance/review/controller-test-review-decision.generated.js";
import { WAKEFLOW_CONTROLLER_TEST_REVIEW_DECISION_SCHEMA } from "../../contracts/generated/governance/review/controller-test-review-decision.generated.js";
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
  type ControllerReviewCallbackLanding,
  type ControllerReviewedTargetResult,
  type ControllerReviewResumption,
  type ControllerReviewResumptionWire,
  type ControllerReviewTargetCompletion,
  type ControllerReviewWaitingOn,
  type ControllerReviewWaitingOnWire,
  type ControllerTestReviewCheck,
  type ControllerTestReviewEscalation,
  type ControllerTestReviewEscalationWire,
  normalizeControllerReviewCallbackLanding,
  normalizeControllerReviewResumption,
  normalizeControllerReviewTargetCompletion,
  normalizeControllerReviewWaitingOn,
  normalizeControllerTestReviewEscalation,
} from "./controller-review-decision-contract.js";

/**
 * Wakeflow Governance / Review：Controller对单个test Target的审查决定。
 *
 * 词汇：accept、request-another-attempt（附 stepIds，只跑失败子集）、blocked、escalate
 * （附分类：product-defect 走授权返工，needs-decision 走用户决策，harness-defect 点名写错的步骤、由用户在
 * Wakeflow 给的换合同与照旧之间选，1.4.11 B4）（ADR-0012 D4）。
 * 分类到决定的准入由切片按逐步记录判定；本记录只约束形状与最小一致性。Result 的
 * 标签与 pass 都不能替代本记录中的独立检查。
 *
 * 1.4.8 的可选成员：检查上的 `stepIds`（它核的是合同里的哪几步；与决定顶层的重跑范围 `stepIds` 是两个
 * 成员）与 `establishedBy`、blocked 决定的 `waitingOn`、续接依据里的 `userAnswer`。它们没写就是缺席
 * （词汇模块说明了为什么不归一成 `null`）；步骤是否属于合同由切片核对。
 */

const DECISION_KIND = "WakeflowControllerTestReviewDecision" as const;
const DECISION_SCHEMA_VERSION = 1 as const;

export type ControllerTestReviewDecisionType =
  | "accept"
  | "request-another-attempt"
  | "blocked"
  | "escalate";

export type ControllerTestConclusion = "satisfied" | "defect-observed" | "inconclusive";

export type ControllerTestEvidenceSufficiency = "sufficient" | "insufficient";

export interface ControllerTestReviewJudgment {
  readonly decision: ControllerTestReviewDecisionType;
  readonly assessment: Readonly<{
    readonly conclusion: ControllerTestConclusion;
    readonly evidenceSufficiency: ControllerTestEvidenceSufficiency;
  }>;
  readonly independentChecks: readonly [
    Readonly<ControllerTestReviewCheck>,
    ...Readonly<ControllerTestReviewCheck>[],
  ];
  readonly rationale: string;
  readonly blockingReasons: readonly string[];
  readonly residualRisks: readonly string[];
  /** request-another-attempt 的重跑范围；其余决定为 null。 */
  readonly stepIds: readonly [string, ...string[]] | null;
  readonly escalation: Readonly<ControllerTestReviewEscalation> | null;
  readonly resumption: Readonly<ControllerReviewResumption> | null;
  /** blocked 决定在等谁；只属于 blocked，没写就是没有记录。 */
  readonly waitingOn?: Readonly<ControllerReviewWaitingOn>;
}

export interface ControllerTestReviewDecision extends ControllerTestReviewJudgment {
  readonly kind: typeof DECISION_KIND;
  readonly schemaVersion: typeof DECISION_SCHEMA_VERSION;
  readonly targetReviewDecisionId: WakeflowDurableId<"target-review-decision">;
  readonly programId: WakeflowDurableId<"program">;
  readonly demandId: WakeflowDurableId<"demand">;
  readonly targetTaskId: WakeflowDurableId<"target-task">;
  readonly controllerWindowId: WakeflowDurableId<"window">;
  readonly reviewed: Readonly<ControllerReviewedTargetResult>;
  readonly testExecution: Readonly<{
    readonly testAttemptId: WakeflowDurableId<"test-attempt">;
  }>;
  readonly callbackLanding: Readonly<ControllerReviewCallbackLanding> | null;
  readonly targetCompletion: Readonly<ControllerReviewTargetCompletion> | null;
  readonly decidedAt: UtcInstant;
  readonly decisionDigest: Sha256Digest;
}

/**
 * 升级、续接与 `waitingOn` 按请求带来的样子交进来，由这里用本记录的 `fail` 归一：Controller 写坏了它们，
 * 是这份决定自己的错误，与别的成员一样（层次计划 §10.2）。
 */
export type CreateControllerTestReviewDecisionInput = Omit<
  ControllerTestReviewDecision,
  | "kind"
  | "schemaVersion"
  | "targetReviewDecisionId"
  | "decidedAt"
  | "decisionDigest"
  | "escalation"
  | "resumption"
  | "waitingOn"
> & {
  readonly escalation: Readonly<ControllerTestReviewEscalationWire> | null;
  readonly resumption: Readonly<ControllerReviewResumptionWire> | null;
  readonly waitingOn?: Readonly<ControllerReviewWaitingOnWire>;
};

export interface CreateControllerTestReviewDecisionOptions {
  readonly clock?: UtcWallClock;
  readonly uuidFactory?: UuidV4Factory;
}

export type ControllerTestReviewDecisionErrorReason = "schema" | "digest" | "text" | "relation";

class ControllerTestReviewDecisionError extends ModuleError<ControllerTestReviewDecisionErrorReason> {
  static override readonly code = "wakeflow-controller-test-review-decision";
}

const fail: Fail<ControllerTestReviewDecisionErrorReason> = failWith(
  ControllerTestReviewDecisionError,
);

const validateWire = createRuntimeJsonSchemaValidator(
  WAKEFLOW_CONTROLLER_TEST_REVIEW_DECISION_SCHEMA,
  [
    WAKEFLOW_LEDGER_AUTHORITY_MEMBER_REFERENCE_SCHEMA,
    WAKEFLOW_TASK_PACKAGE_SCHEMA,
    WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA,
    WAKEFLOW_SHA256_DIGEST_SCHEMA,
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

/** 非空且不重复的步骤列表：决定顶层的重跑范围，与一条检查点名的步骤，用的是同一条规则。 */
function stepIdTuple(values: readonly string[], path: string): readonly [string, ...string[]] {
  const [first, ...rest] = values;
  if (first === undefined || new Set(values).size !== values.length) {
    fail("relation", path);
  }
  return Object.freeze([first, ...rest]);
}

function stepIdList(
  values: readonly string[] | null,
  path: string,
): readonly [string, ...string[]] | null {
  return values === null ? null : stepIdTuple(values, path);
}

/** 一条独立检查：四个必有成员，加上写了才有的 `stepIds` 与 `establishedBy`——没写就不出现这个键。 */
function checkOf(
  check: DecisionWire["independentChecks"][number],
  index: number,
): Readonly<ControllerTestReviewCheck> {
  const path = `$/independentChecks/${index}`;
  return Object.freeze({
    checkId: checkId(check.checkId, `${path}/checkId`),
    method: humanText(check.method, `${path}/method`),
    outcome: check.outcome,
    observation: humanText(check.observation, `${path}/observation`),
    ...(check.stepIds === undefined
      ? {}
      : { stepIds: stepIdTuple(check.stepIds, `${path}/stepIds`) }),
    ...(check.establishedBy === undefined ? {} : { establishedBy: check.establishedBy }),
  });
}

/** 全部独立检查：逐条重建，`checkId` 在一份决定里唯一。 */
function checksOf(
  wire: DecisionWire["independentChecks"],
): ControllerTestReviewJudgment["independentChecks"] {
  const checks = wire.map(checkOf);
  if (new Set(checks.map((check) => check.checkId)).size !== checks.length) {
    fail("relation", "$/independentChecks");
  }
  const [firstCheck, ...otherChecks] = checks;
  if (firstCheck === undefined) fail("schema", "$/independentChecks");
  return Object.freeze([firstCheck, ...otherChecks]);
}

/**
 * 决定与评估、检查、范围、升级的最小一致性（ADR-0012 D4）：
 * accept 要求 satisfied/sufficient、检查全过、无阻塞、有完成证据——不看结果的标签：范围内每一步有记录且
 * 并集通过由切片按逐步记录判定（1.4.11 B7b，此前要求 completed）；
 * request-another-attempt 要求 inconclusive 或 insufficient、带范围；escalate 当且仅当带分类：
 * product-defect 要求 defect-observed/sufficient 且有失败检查，needs-decision 与 harness-defect 不能是 satisfied；
 * blocked 要求阻塞原因；`waitingOn` 只属于 blocked（位置指到它自己）。分类到决定的路由由切片按逐步记录判定。
 */
function assertControllerTestReviewJudgment(
  judgment: Readonly<ControllerTestReviewJudgment>,
  resultOutcome: ControllerReviewedTargetResult["targetResultOutcome"],
  targetCompletion: Readonly<ControllerReviewTargetCompletion> | null,
): void {
  const {
    decision,
    assessment,
    independentChecks: checks,
    blockingReasons,
    stepIds,
    escalation,
  } = judgment;
  const escalates = decision === "escalate";
  if (
    escalates !== (escalation !== null) ||
    (decision === "request-another-attempt") !== (stepIds !== null) ||
    (decision === "accept" &&
      (targetCompletion === null ||
        assessment.conclusion !== "satisfied" ||
        assessment.evidenceSufficiency !== "sufficient" ||
        checks.some((check) => check.outcome !== "passed") ||
        blockingReasons.length !== 0)) ||
    (decision === "request-another-attempt" &&
      ((assessment.conclusion !== "inconclusive" &&
        assessment.evidenceSufficiency !== "insufficient") ||
        !checks.some((check) => check.outcome === "failed" || check.outcome === "inconclusive") ||
        blockingReasons.length !== 0)) ||
    (escalation !== null &&
      escalation.classification === "product-defect" &&
      (resultOutcome === "blocked" ||
        assessment.conclusion !== "defect-observed" ||
        assessment.evidenceSufficiency !== "sufficient" ||
        !checks.some((check) => check.outcome === "failed") ||
        blockingReasons.length !== 0)) ||
    (escalation !== null &&
      escalation.classification !== "product-defect" &&
      assessment.conclusion === "satisfied") ||
    (decision === "blocked" &&
      (blockingReasons.length === 0 ||
        (assessment.conclusion === "satisfied" && assessment.evidenceSufficiency === "sufficient")))
  ) {
    fail("relation", "$/decision");
  }
  if (judgment.waitingOn !== undefined && decision !== "blocked") fail("relation", "$/waitingOn");
}

/** 摘要依据：`waitingOn` 写了才进入（1.4.8），所以不带它的决定的依据与此前逐字节相同。 */
function decisionBasis(
  value: Omit<ControllerTestReviewDecision, "decisionDigest">,
): Omit<ControllerTestReviewDecision, "decisionDigest"> {
  return {
    kind: DECISION_KIND,
    schemaVersion: DECISION_SCHEMA_VERSION,
    targetReviewDecisionId: value.targetReviewDecisionId,
    programId: value.programId,
    demandId: value.demandId,
    targetTaskId: value.targetTaskId,
    controllerWindowId: value.controllerWindowId,
    reviewed: value.reviewed,
    testExecution: value.testExecution,
    decision: value.decision,
    assessment: value.assessment,
    independentChecks: value.independentChecks,
    rationale: value.rationale,
    blockingReasons: value.blockingReasons,
    residualRisks: value.residualRisks,
    stepIds: value.stepIds,
    escalation: value.escalation,
    resumption: value.resumption,
    callbackLanding: value.callbackLanding,
    targetCompletion: value.targetCompletion,
    ...(value.waitingOn === undefined ? {} : { waitingOn: value.waitingOn }),
    decidedAt: value.decidedAt,
  };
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

export function parseControllerTestReviewDecision(
  value: unknown,
): Readonly<ControllerTestReviewDecision> {
  const validated = validateWire(parseJsonValue(value, "$decision"));
  if (!validated.ok) fail("schema", validated.path);
  const wire = validated.value;
  // 检查先于其余成员准入：一份记录有两处毛病时，先报的仍是检查的那一处。
  const independentChecks = checksOf(wire.independentChecks);
  const reviewed = reviewedOf(wire.reviewed);
  const testExecution = Object.freeze({ testAttemptId: wire.testExecution.testAttemptId });
  const targetCompletion = normalizeControllerReviewTargetCompletion(
    wire.targetCompletion,
    "$/targetCompletion",
  );
  const judgment: ControllerTestReviewJudgment = {
    decision: wire.decision,
    assessment: Object.freeze({
      conclusion: wire.assessment.conclusion,
      evidenceSufficiency: wire.assessment.evidenceSufficiency,
    }),
    independentChecks,
    rationale: humanText(wire.rationale, "$/rationale"),
    blockingReasons: textList(wire.blockingReasons, "$/blockingReasons"),
    residualRisks: textList(wire.residualRisks, "$/residualRisks"),
    stepIds: stepIdList(wire.stepIds, "$/stepIds"),
    escalation:
      wire.escalation === null
        ? null
        : normalizeControllerTestReviewEscalation(wire.escalation, "$/escalation", fail),
    resumption:
      wire.resumption === null
        ? null
        : normalizeControllerReviewResumption(wire.resumption, "$/resumption", fail),
    ...(wire.waitingOn === undefined
      ? {}
      : { waitingOn: normalizeControllerReviewWaitingOn(wire.waitingOn, "$/waitingOn", fail) }),
  };
  assertControllerTestReviewJudgment(judgment, reviewed.targetResultOutcome, targetCompletion);
  // decidedAt只保存审计观察；因果顺序由reported Snapshot、stream revision和append CAS证明。
  const basis = decisionBasis({
    kind: DECISION_KIND,
    schemaVersion: DECISION_SCHEMA_VERSION,
    targetReviewDecisionId: wire.targetReviewDecisionId,
    programId: wire.programId,
    demandId: wire.demandId,
    targetTaskId: wire.targetTaskId,
    controllerWindowId: wire.controllerWindowId,
    reviewed,
    testExecution,
    ...judgment,
    callbackLanding: normalizeControllerReviewCallbackLanding(
      wire.callbackLanding,
      "$/callbackLanding",
    ),
    targetCompletion,
    decidedAt: parseUtcInstant(wire.decidedAt, "$/decidedAt"),
  });
  const decisionDigest = wire.decisionDigest;
  if (computeCanonicalJsonSha256Digest(basis) !== decisionDigest) {
    fail("digest", "$/decisionDigest");
  }
  return Object.freeze({ ...basis, decisionDigest });
}

export function createControllerTestReviewDecision(
  input: Readonly<CreateControllerTestReviewDecisionInput>,
  options: CreateControllerTestReviewDecisionOptions = {},
): Readonly<ControllerTestReviewDecision> {
  // 升级、续接与 waitingOn 先归一：写坏了时不消耗 UUID，也不读时钟。
  const escalation =
    input.escalation === null
      ? null
      : normalizeControllerTestReviewEscalation(input.escalation, "$/escalation", fail);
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
    testExecution: input.testExecution,
    decision: input.decision,
    assessment: input.assessment,
    independentChecks: input.independentChecks,
    rationale: input.rationale,
    blockingReasons: input.blockingReasons,
    residualRisks: input.residualRisks,
    stepIds: input.stepIds,
    escalation,
    resumption,
    callbackLanding: input.callbackLanding,
    targetCompletion: input.targetCompletion,
    ...(waitingOn === undefined ? {} : { waitingOn }),
    decidedAt,
  });
  return parseControllerTestReviewDecision({
    ...basis,
    decisionDigest: computeCanonicalJsonSha256Digest(basis),
  });
}
