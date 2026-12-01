import { WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA } from "../../contracts/generated/foundation/portable-resource-path.generated.js";
import { WAKEFLOW_SHA256_DIGEST_SCHEMA } from "../../contracts/generated/foundation/sha256-digest.generated.js";
import { WAKEFLOW_UTC_INSTANT_SCHEMA } from "../../contracts/generated/foundation/utc-instant.generated.js";
import { WAKEFLOW_LEDGER_AUTHORITY_MEMBER_REFERENCE_SCHEMA } from "../../contracts/generated/governance/ledger/ledger-authority-member-reference.generated.js";
import { WAKEFLOW_CONTROLLER_IMPLEMENTATION_REVIEW_DECISION_SCHEMA } from "../../contracts/generated/governance/review/controller-implementation-review-decision.generated.js";
import { WAKEFLOW_TASK_PACKAGE_SCHEMA } from "../../contracts/generated/governance/tasking/task-package.generated.js";
import { createWakeflowDurableId, } from "../../contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { parseJsonValue } from "../../foundation/data/json-value.js";
import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { createUuidV4 } from "../../foundation/identity/uuid-v4.js";
import { createRuntimeJsonSchemaValidator } from "../../foundation/schema/runtime-json-schema.js";
import { isCanonicalHumanText } from "../../foundation/text/canonical-text.js";
import { parseUtcInstant } from "../../foundation/time/utc-instant.js";
import { readUtcWallClock } from "../../foundation/time/wall-clock.js";
import { parseDemandEventStreamRevision } from "../../contracts/identity/demand-event-stream-position.js";
import { REVIEW_IDENTIFIER_PATTERN } from "../../contracts/vocabulary/review-identifiers.js";
import { normalizeControllerReviewCallbackLanding, normalizeControllerReviewEscalation, normalizeControllerReviewResumption, normalizeControllerReviewTargetCompletion, normalizeControllerReviewWaitingOn, } from "./controller-review-decision-contract.js";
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
const DECISION_KIND = "WakeflowControllerImplementationReviewDecision";
const DECISION_SCHEMA_VERSION = 1;
/** Controller审查决定准入或创建失败时的稳定错误。 */
class ControllerImplementationReviewDecisionError extends ModuleError {
    static code = "wakeflow-controller-implementation-review-decision";
}
const fail = failWith(ControllerImplementationReviewDecisionError);
const validateWire = createRuntimeJsonSchemaValidator(WAKEFLOW_CONTROLLER_IMPLEMENTATION_REVIEW_DECISION_SCHEMA, [
    WAKEFLOW_LEDGER_AUTHORITY_MEMBER_REFERENCE_SCHEMA,
    WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA,
    WAKEFLOW_SHA256_DIGEST_SCHEMA,
    WAKEFLOW_TASK_PACKAGE_SCHEMA,
    WAKEFLOW_UTC_INSTANT_SCHEMA,
]);
function humanText(value, path) {
    if (!isCanonicalHumanText(value, 8192))
        fail("text", path);
    return value;
}
function checkId(value, path) {
    if (typeof value !== "string" || !REVIEW_IDENTIFIER_PATTERN.test(value)) {
        fail("text", path);
    }
    return value;
}
function textList(values, path) {
    const admitted = values.map((value, index) => humanText(value, `${path}/${index}`));
    if (new Set(admitted).size !== admitted.length)
        fail("relation", path);
    return Object.freeze(admitted);
}
/** 非空且不重复的标识列表（检查点名的锚点、决定所依的条目）；重复是这份记录的关系错误。 */
function identifierTuple(values, path) {
    const [first, ...rest] = values;
    if (first === undefined)
        fail("schema", path);
    if (new Set(values).size !== values.length)
        fail("relation", path);
    return Object.freeze([first, ...rest]);
}
/** 一条独立检查：四个必有成员，加上写了才有的 `anchorIds` 与 `establishedBy`——没写就不出现这个键。 */
function checkOf(check, index) {
    const path = `$/independentChecks/${index}`;
    const anchorIds = check.anchorIds === undefined
        ? undefined
        : identifierTuple(check.anchorIds.map((anchorId, position) => checkId(anchorId, `${path}/anchorIds/${position}`)), `${path}/anchorIds`);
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
function checksOf(wire) {
    const checks = wire.map(checkOf);
    if (new Set(checks.map((check) => check.checkId)).size !== checks.length) {
        fail("relation", "$/independentChecks");
    }
    const [firstCheck, ...otherChecks] = checks;
    if (firstCheck === undefined)
        fail("schema", "$/independentChecks");
    return Object.freeze([firstCheck, ...otherChecks]);
}
/**
 * 决定与升级、恢复依据的最小一致性：escalate 当且仅当携带升级内容；accept 必须有目标
 * 会话完成证据；`waitingOn` 只属于 blocked（位置指到它自己）。决定准入的其余规则（结果 completed、
 * 锚点全映射、rework 刹车）由切片与决定器承担。
 */
function assertControllerImplementationReviewJudgment(judgment, targetCompletion) {
    const { decision, assessment, blockingReasons, escalation } = judgment;
    if ((decision === "escalate") !== (escalation !== null) ||
        (decision === "accept" &&
            (targetCompletion === null ||
                assessment.requirementAlignment !== "aligned" ||
                assessment.implementationQuality !== "satisfactory" ||
                blockingReasons.length !== 0)) ||
        (decision === "blocked" && blockingReasons.length === 0)) {
        fail("relation", "$/decision");
    }
    if (judgment.waitingOn !== undefined && decision !== "blocked")
        fail("relation", "$/waitingOn");
}
function decisionBasis(value) {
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
function anchorEvidenceOf(value) {
    if (value === undefined || value === null)
        return null;
    const entries = value.map((entry, index) => {
        const evidenceIds = entry.evidenceIds;
        const [first, ...rest] = evidenceIds;
        if (first === undefined)
            fail("schema", `$/anchorEvidence/${index}/evidenceIds`);
        if (new Set(evidenceIds).size !== evidenceIds.length) {
            fail("relation", `$/anchorEvidence/${index}/evidenceIds`);
        }
        return Object.freeze({
            anchorId: checkId(entry.anchorId, `$/anchorEvidence/${index}/anchorId`),
            evidenceIds: Object.freeze([first, ...rest]),
        });
    });
    if (new Set(entries.map((entry) => entry.anchorId)).size !== entries.length) {
        fail("relation", "$/anchorEvidence");
    }
    return Object.freeze(entries);
}
function reviewedOf(wire) {
    return Object.freeze({
        snapshotDigest: wire.snapshotDigest,
        reviewUnitDigest: wire.reviewUnitDigest,
        stateDigest: wire.stateDigest,
        streamRevision: parseDemandEventStreamRevision(wire.streamRevision, "$/reviewed/streamRevision"),
        taskPackageId: wire.taskPackageId,
        taskPackageDigest: wire.taskPackageDigest,
        targetResultId: wire.targetResultId,
        targetResultDigest: wire.targetResultDigest,
        targetResultOutcome: wire.targetResultOutcome,
        targetResultReportedAt: parseUtcInstant(wire.targetResultReportedAt, "$/reviewed/targetResultReportedAt"),
    });
}
/** 严格解析并复验一份Controller单Target审查决定。 */
export function parseControllerImplementationReviewDecision(value) {
    const validated = validateWire(parseJsonValue(value, "$decision"));
    if (!validated.ok)
        fail("schema", validated.path);
    const wire = validated.value;
    // 检查先于其余成员准入：一份记录有两处毛病时，先报的仍是检查的那一处。
    const independentChecks = checksOf(wire.independentChecks);
    const targetCompletion = normalizeControllerReviewTargetCompletion(wire.targetCompletion, "$/targetCompletion");
    const anchorEvidence = anchorEvidenceOf(wire.anchorEvidence);
    const judgment = {
        decision: wire.decision,
        assessment: Object.freeze({
            requirementAlignment: wire.assessment.requirementAlignment,
            implementationQuality: wire.assessment.implementationQuality,
        }),
        independentChecks,
        rationale: humanText(wire.rationale, "$/rationale"),
        blockingReasons: textList(wire.blockingReasons, "$/blockingReasons"),
        residualRisks: textList(wire.residualRisks, "$/residualRisks"),
        escalation: wire.escalation === null
            ? null
            : normalizeControllerReviewEscalation(wire.escalation, "$/escalation", fail),
        resumption: wire.resumption === null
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
        callbackLanding: normalizeControllerReviewCallbackLanding(wire.callbackLanding, "$/callbackLanding"),
        targetCompletion,
        anchorEvidence,
        decidedAt: parseUtcInstant(wire.decidedAt, "$/decidedAt"),
    });
    // 锚点绑定只属于 accept；needs-review 结果的 accept 没有绑定就没有依据（§13.121 D7）。
    if ((anchorEvidence !== null && basis.decision !== "accept") ||
        (basis.decision === "accept" &&
            basis.reviewed.targetResultOutcome === "needs-review" &&
            anchorEvidence === null)) {
        fail("relation", "$/anchorEvidence");
    }
    const decisionDigest = wire.decisionDigest;
    if (computeCanonicalJsonSha256Digest(basis) !== decisionDigest) {
        fail("digest", "$/decisionDigest");
    }
    return Object.freeze({ ...basis, anchorEvidence, decisionDigest });
}
/** 从Controller陈述、墙上时钟和单个新UUID创建审查决定。 */
export function createControllerImplementationReviewDecision(input, options = {}) {
    // 升级、续接与 waitingOn 先归一：写坏了时不消耗 UUID，也不读时钟。
    const escalation = input.escalation === null
        ? null
        : normalizeControllerReviewEscalation(input.escalation, "$/escalation", fail);
    const resumption = input.resumption === null
        ? null
        : normalizeControllerReviewResumption(input.resumption, "$/resumption", fail);
    const waitingOn = input.waitingOn === undefined
        ? undefined
        : normalizeControllerReviewWaitingOn(input.waitingOn, "$/waitingOn", fail);
    const targetReviewDecisionId = createWakeflowDurableId("target-review-decision", createUuidV4(options.uuidFactory));
    const decidedAt = options.clock === undefined ? readUtcWallClock() : readUtcWallClock(options.clock);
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
