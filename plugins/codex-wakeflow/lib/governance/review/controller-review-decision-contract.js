import { TEST_CONTRACT_KEEP_OPTION, TEST_CONTRACT_REPLACEMENT_OPTION, } from "../../contracts/vocabulary/wakeflow-target-phases.js";
import { isCanonicalHumanText } from "../../foundation/text/canonical-text.js";
import { parseUtcInstant } from "../../foundation/time/utc-instant.js";
/** 使用者回答的上限：与升级备选、`chosenOption` 同一个数；整段贴进来的消息放不下。 */
const USER_ANSWER_MAXIMUM = 1024;
/** 上限按 UTF-16 码元计（`value.length`），不是码点；照原样保留。 */
function reviewText(value, path, fail, maximum = 8192) {
    if (value.length > maximum || !isCanonicalHumanText(value))
        fail("text", path);
    return value;
}
/** 把 Schema 已校验的升级内容冻结为领域值；备选方案至少一个（Schema 上限 4）。 */
export function normalizeControllerReviewEscalation(wire, path, fail) {
    if (wire.options === undefined)
        fail("text", `${path}/options`);
    const options = wire.options.map((option, index) => Object.freeze({
        option: reviewText(option.option, `${path}/options/${index}/option`, fail, 1024),
        impact: reviewText(option.impact, `${path}/options/${index}/impact`, fail, 2048),
    }));
    const [first, ...rest] = options;
    if (first === undefined)
        fail("text", `${path}/options`);
    const admittedOptions = Object.freeze([first, ...rest]);
    return Object.freeze({
        issue: reviewText(wire.issue, `${path}/issue`, fail),
        requirementRefs: Object.freeze(wire.requirementRefs.map((reference) => Object.freeze({
            recordDigest: reference.recordDigest,
            sectionAnchor: reference.sectionAnchor,
        }))),
        evidence: Object.freeze(wire.evidence.map((entry) => Object.freeze({ kind: entry.kind, id: entry.id, digest: entry.digest }))),
        options: admittedOptions,
        recommendation: reviewText(wire.recommendation, `${path}/recommendation`, fail, 4096),
    });
}
export function normalizeControllerReviewResumption(wire, path, fail) {
    return Object.freeze({
        previousDecisionId: wire.previousDecisionId,
        basis: wire.basis.kind === "condition-cleared"
            ? Object.freeze({
                kind: "condition-cleared",
                // 没写就是缺席：不带回答的续接与 1.4.8 之前的记录是同一个值。
                ...(wire.basis.userAnswer === undefined
                    ? {}
                    : {
                        userAnswer: reviewText(wire.basis.userAnswer, `${path}/basis/userAnswer`, fail, USER_ANSWER_MAXIMUM),
                    }),
            })
            : Object.freeze({
                kind: "decision-recorded",
                escalationEventId: wire.basis.escalationEventId,
            }),
        summary: reviewText(wire.summary, `${path}/summary`, fail),
    });
}
/**
 * 把 `waitingOn` 冻结为领域值：等使用者必须带问题，等条件不能带问题。位置指到 `question`，因为要改的
 * 就是它。
 */
export function normalizeControllerReviewWaitingOn(wire, path, fail) {
    if (wire.party === "user") {
        if (wire.question === undefined)
            fail("text", `${path}/question`);
        return Object.freeze({
            party: "user",
            question: reviewText(wire.question, `${path}/question`, fail),
        });
    }
    if (wire.question !== undefined)
        fail("text", `${path}/question`);
    return Object.freeze({ party: "condition" });
}
export function normalizeControllerReviewCallbackLanding(wire, path) {
    if (wire === null)
        return null;
    return Object.freeze({
        recordId: wire.recordId,
        landedAt: parseUtcInstant(wire.landedAt, `${path}/landedAt`),
    });
}
export function normalizeControllerReviewTargetCompletion(wire, path) {
    if (wire === null)
        return null;
    return Object.freeze({
        recordId: wire.recordId,
        event: wire.event,
        observedAt: parseUtcInstant(wire.observedAt, `${path}/observedAt`),
    });
}
/** 合同替换的两个选项必须恰是 Wakeflow 的两个记号，按"换、照旧"的次序；影响说明是自由文本。 */
function assertTestContractOptions(userDecision, path, fail) {
    const [replace, keep, ...rest] = userDecision.options;
    if (replace?.option !== TEST_CONTRACT_REPLACEMENT_OPTION ||
        keep?.option !== TEST_CONTRACT_KEEP_OPTION ||
        rest.length !== 0) {
        fail("text", `${path}/userDecision/options`);
    }
}
/** `harness-defect` 点名的步骤：非空、不重复（是不是这份结果里能点名的步骤由切片核对）。 */
function namedStepIds(values, path, fail) {
    const [first, ...rest] = values ?? [];
    if (first === undefined || new Set(values).size !== rest.length + 1) {
        fail("text", `${path}/stepIds`);
    }
    return Object.freeze([first, ...rest]);
}
export function normalizeControllerTestReviewEscalation(wire, path, fail) {
    if (wire.classification === "needs-decision" || wire.classification === "harness-defect") {
        if (wire.userDecision === undefined || wire.remediation !== undefined) {
            fail("text", `${path}/userDecision`);
        }
        const userDecision = normalizeControllerReviewEscalation(wire.userDecision, `${path}/userDecision`, fail);
        if (wire.classification === "needs-decision") {
            if (wire.stepIds !== undefined)
                fail("text", `${path}/stepIds`);
            return Object.freeze({ classification: "needs-decision", userDecision });
        }
        const stepIds = namedStepIds(wire.stepIds, path, fail);
        assertTestContractOptions(userDecision, path, fail);
        return Object.freeze({ classification: "harness-defect", stepIds, userDecision });
    }
    const remediation = wire.remediation;
    if (remediation === undefined || wire.userDecision !== undefined || wire.stepIds !== undefined) {
        fail("text", `${path}/remediation`);
    }
    const targets = remediation.affectedTargets.map((target, index) => {
        const targetPath = `${path}/remediation/affectedTargets/${index}`;
        const [firstStep, ...otherSteps] = target.failedStepIds;
        if (firstStep === undefined)
            fail("text", `${targetPath}/failedStepIds`);
        const failedStepIds = Object.freeze([firstStep, ...otherSteps]);
        return Object.freeze({
            targetTaskId: target.targetTaskId,
            failedStepIds,
            correctionObjective: reviewText(target.correctionObjective, `${targetPath}/correctionObjective`, fail),
        });
    });
    const [firstTarget, ...otherTargets] = targets;
    if (firstTarget === undefined)
        fail("text", `${path}/remediation/affectedTargets`);
    const affectedTargets = Object.freeze([firstTarget, ...otherTargets]);
    return Object.freeze({
        classification: "product-defect",
        remediation: Object.freeze({
            affectedTargets,
            authorizationRationale: reviewText(remediation.authorizationRationale, `${path}/remediation/authorizationRationale`, fail),
        }),
    });
}
