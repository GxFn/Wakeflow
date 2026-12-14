import { WINDOW_STALL_QUIET_MILLISECONDS } from "../../application/observation/window-judgment.js";
import { parseWakeflowDurableIdOfKind, WakeflowDurableIdError, } from "../../contracts/identity/wakeflow-durable-id.js";
import { isContractReplacementNameable, RERUNNABLE_TEST_FAILURE_CLASSIFICATIONS, } from "../../contracts/vocabulary/test-step-vocabulary.js";
import { TEST_CONTRACT_KEEP_OPTION, TEST_CONTRACT_REPLACEMENT_OPTION, } from "../../contracts/vocabulary/wakeflow-target-phases.js";
import { truncateToCodePoints } from "../../foundation/text/bounded-text.js";
import { DEMAND_REWORK_ESCALATION_THRESHOLD } from "../../governance/demand/event-sourcing/demand-event-sourcing-decider.js";
import { deriveUnionVerdict, undecidedStepIds, } from "../../governance/result/test-step-view.js";
import { scanPrivacy } from "../../kernel/privacy-scan.js";
import { findPromptLanding } from "../../kernel/prompt-digest.js";
/**
 * Wakeflow Capabilities / Result Review：结果导入与评审的纯决定（能力卡 7 修订，§13.87 D2 D3 D6 D7）。
 *
 * 这里没有 I/O：证据定位符只解析成"该读哪份受管证据的哪个成员"的计划，隐私扫描只收集
 * 命中类别，完成证据与回调落地由记录列表派生，允许的决定与决定的阻塞项由分类路由表派生；
 * 测试的逐步视图（一步的三种状态，1.4.12 E1）与并集判定在治理层的 `result/test-step-view`（1.4.8 挪下去，判断函数
 * 也读它）。
 */
const MANAGED_EVIDENCE_LOCATOR_ROOT = "artifacts/managed-evidence";
/**
 * 定位符只解析同 Demand 受管证据记录内的路径：`<root>/<evidenceId>/manifest.json` 或
 * `<root>/<evidenceId>/payload/<member>`；其余返回 null。表驱动：slice 8 只加根与种类。
 */
export function planEvidenceLocator(ref) {
    const prefix = `${MANAGED_EVIDENCE_LOCATOR_ROOT}/`;
    if (!ref.startsWith(prefix))
        return null;
    const rest = ref.slice(prefix.length);
    const slash = rest.indexOf("/");
    if (slash <= 0)
        return null;
    let evidenceId;
    try {
        evidenceId = parseWakeflowDurableIdOfKind(rest.slice(0, slash), "evidence");
    }
    catch (error) {
        if (error instanceof WakeflowDurableIdError)
            return null;
        throw error;
    }
    const member = rest.slice(slash + 1);
    if (member === "manifest.json") {
        return Object.freeze({ evidenceId, member: "manifest" });
    }
    if (member.startsWith("payload/") && member.length > "payload/".length) {
        return Object.freeze({
            evidenceId,
            member: "payload",
            memberRef: member.slice("payload/".length),
        });
    }
    return null;
}
/**
 * 报告里出现的每个 `{ref, digest}` 只解析一次；同一 ref 不同摘要视为两条（第二条必然不符）。
 * 同一 `{ref, digest}` 带了不同种类时每个种类各留一条，让每个种类都与所引记录比对：
 * 两个不同种类至多一个相符，preview 必然阻塞，所以通过时仍是每个引用一条解析。
 */
export function collectEvidenceReferences(report) {
    const indexesByKey = new Map();
    const references = [];
    const add = (reference) => {
        const key = `${reference.ref}\u0000${reference.digest}`;
        const kind = reference.kind ?? null;
        const indexes = indexesByKey.get(key) ?? [];
        if (indexes.some((index) => references[index]?.kind === kind))
            return;
        const untyped = indexes.find((index) => references[index]?.kind === null);
        if (indexes.length > 0 && (kind === null || untyped !== undefined)) {
            // 不带种类的引用由已有条目覆盖；已有条目不带种类时补上这个种类。
            if (kind !== null && untyped !== undefined) {
                references[untyped] = Object.freeze({ ref: reference.ref, digest: reference.digest, kind });
            }
            return;
        }
        indexesByKey.set(key, [...indexes, references.length]);
        references.push(Object.freeze({ ref: reference.ref, digest: reference.digest, kind }));
    };
    for (const locator of report.evidenceLocators)
        add(locator);
    for (const anchor of report.anchorEvidence ?? []) {
        for (const reference of anchor.evidenceRefs)
            add(reference);
    }
    for (const step of report.steps ?? [])
        add(step.evidence);
    return Object.freeze(references);
}
const REPORT_CONTENT_PATH = "$request.report.content";
/**
 * 一条收集后的证据引用在报告里第一次出现的位置，按收集顺序查找：定位符要连种类一起相同，
 * 锚点与步骤引用不带种类。导入拒绝把路径指到这里，目标窗口据此改那一条（gate-log §13.134，
 * 收 §13.133 I8）；形如 `$request.report.content.steps[2].evidence`。
 */
export function locateEvidenceReference(report, reference) {
    const same = (candidate) => candidate.ref === reference.ref && candidate.digest === reference.digest;
    const locatorIndex = report.evidenceLocators.findIndex((locator) => same(locator) && (locator.kind ?? null) === reference.kind);
    if (locatorIndex !== -1)
        return `${REPORT_CONTENT_PATH}.evidenceLocators[${locatorIndex}]`;
    for (const [anchorIndex, anchor] of (report.anchorEvidence ?? []).entries()) {
        const refIndex = anchor.evidenceRefs.findIndex(same);
        if (refIndex !== -1) {
            return `${REPORT_CONTENT_PATH}.anchorEvidence[${anchorIndex}].evidenceRefs[${refIndex}]`;
        }
    }
    const stepIndex = (report.steps ?? []).findIndex((step) => same(step.evidence));
    return stepIndex === -1
        ? REPORT_CONTENT_PATH
        : `${REPORT_CONTENT_PATH}.steps[${stepIndex}].evidence`;
}
/**
 * 报告的自由文本：摘要、验证、风险、逐步观察与建议动作，以及记录版本 2 的逐条锚点观察与任务包之外的指示；
 * 锚点与定位符是引用不是文本。
 */
export function reportTexts(report) {
    return Object.freeze([
        report.summary,
        ...report.verification,
        ...report.risks,
        ...(report.steps ?? []).flatMap((step) => step.failure === undefined
            ? [step.observed]
            : [step.observed, step.failure.recommendedAction]),
        ...(report.anchorResults ?? []).map((entry) => entry.observed),
        ...(report.outsideInstructions ?? []).map((entry) => entry.summary),
    ]);
}
/**
 * 逐条锚点的结论要与任务包的验收锚点一一对应（ADR-0030 决定 2）：缺的、多出的各点名，没有问题返回空。
 * 每个锚点重复给出的情况由报告自己的解析拒绝。
 */
export function deriveAnchorResultBlockers(expectedAnchorIds, answeredAnchorIds) {
    return Object.freeze([
        ...expectedAnchorIds
            .filter((anchorId) => !answeredAnchorIds.includes(anchorId))
            .map((anchorId) => `anchor-result-missing:${anchorId}`),
        ...answeredAnchorIds
            .filter((anchorId) => !expectedAnchorIds.includes(anchorId))
            .map((anchorId) => `anchor-result-unknown:${anchorId}`),
    ]);
}
/** Controller 写进事件流的决定文本只拒凭证类命中（复审 G3）：rationale、阻塞理由、残余风险、升级的问题/选项/建议。 */
export function deriveCredentialBlockers(texts) {
    return Object.freeze(derivePrivacyRules(texts).map((kind) => `privacy:${kind}`));
}
/** 递归收集一个请求值里的全部字符串叶子：决定请求的文本字段随 schema 演进，扫描不挑字段名。 */
export function stringLeavesOf(value, limit = 4096) {
    const leaves = [];
    const visit = (node) => {
        if (leaves.length >= limit)
            return;
        if (typeof node === "string")
            leaves.push(node);
        else if (Array.isArray(node))
            for (const entry of node)
                visit(entry);
        else if (node !== null && typeof node === "object") {
            for (const entry of Object.values(node))
                visit(entry);
        }
    };
    visit(value);
    return Object.freeze(leaves);
}
/** 隐私扫描（只有凭证类，ADR-0031）只返回命中的规则类别（去重、稳定排序），从不返回命中的文本。 */
export function derivePrivacyRules(texts) {
    const kinds = new Set();
    for (const text of texts) {
        for (const finding of scanPrivacy(text))
            kinds.add(finding.kind);
    }
    return Object.freeze([...kinds].sort());
}
/**
 * 完成证据：读的那些会话在 `reportedAt` 之后按时间的第一条一轮结束（Stop 或 turn-complete，§13.87 D2）或会话结束
 * （`session-end`，任何结束原因，清空也算：会话自己结束了，1.4.12 E1c）。
 */
const TARGET_COMPLETION_EVENTS = new Set(["stop", "turn-complete", "session-end"]);
function isTargetCompletionRecord(entry) {
    return TARGET_COMPLETION_EVENTS.has(entry.event);
}
export function deriveTargetCompletion(records, reportedAt, sessionReplaced = false) {
    const reported = Date.parse(reportedAt);
    const record = records
        .filter(isTargetCompletionRecord)
        .filter((entry) => Date.parse(entry.recordedAt) >= reported)
        .sort((left, right) => Date.parse(left.recordedAt) - Date.parse(right.recordedAt))[0];
    if (record === undefined) {
        return Object.freeze({ status: sessionReplaced ? "session-replaced" : "pending" });
    }
    return Object.freeze({
        status: "confirmed",
        recordId: record.recordId,
        event: record.event,
        observedAt: record.recordedAt,
    });
}
/**
 * 读的那些会话在报告之后静够了（1.4.12 E1c）：报告与它之后的最后一条记录离现在至少窗口判断的 `stalled` 那段静
 * （`WINDOW_STALL_QUIET_MILLISECONDS`：长于一轮正常回答的停顿）。每次读与准入时按时钟推出，不存、不设定时器；
 * `pending` 里再做一遍等到这时才准入。
 *
 * 来源是 `resume` 的开始记录不算（1.4.13 N，登记 H60）：那是 Controller 把同一段对话接回来，不是窗口在干活——
 * 窗口真接着干活时一轮总从一条提示记录开始，它与通知照旧把起点往后挪。别的开始记录照旧算：`compact` 说明一轮
 * 还在跑；没有来源的（Codex 不报，旧记录没有）按原来的口径算，所以 Codex 上的接回照旧重新起算。
 */
export function deriveCompletionQuiet(records, reportedAt, now) {
    const latest = Math.max(Date.parse(reportedAt), ...records
        .filter((entry) => !(entry.event === "session-start" && entry.startSource === "resume"))
        .map((entry) => Date.parse(entry.recordedAt)));
    return Date.parse(now) - latest >= WINDOW_STALL_QUIET_MILLISECONDS;
}
/**
 * 回调落地：Controller 会话在签发之后的 `user-prompt-submit` 记录，摘要与回调许可相符，或带着回调
 * 许可的标识（文本被宿主改动，ADR-0027 决定 5）；按时间取最早的一条，摘要相符的优先。
 */
export function deriveCallbackLanding(records, permit, issuedAt) {
    const issued = Date.parse(issuedAt);
    const candidates = [...records]
        .filter((entry) => entry.event === "user-prompt-submit" && Date.parse(entry.recordedAt) >= issued)
        .sort((left, right) => Date.parse(left.recordedAt) - Date.parse(right.recordedAt));
    const record = findPromptLanding(candidates, permit)?.record;
    return record === undefined
        ? null
        : Object.freeze({ recordId: record.recordId, landedAt: record.recordedAt });
}
/**
 * 结束等待的决定：对被搁置的结果下结论（接受、打回、再跑一次）。再搁置一次（使用者还没答，或问题变了）
 * 与升级（回答会经记录决定进来）都不结束等待，所以不要求回答。
 */
const WAIT_ENDING_DECISIONS = new Set([
    "accept",
    "rework",
    "request-another-attempt",
]);
/**
 * blocked 或 escalated 之后的再决定必须带 resumption 指向当前决定，且升级已被回答（D4）。当前的 blocked
 * 决定写明在等使用者时，结束等待的决定还必须带上使用者的回答（`resumption-user-answer-missing`，1.4.8）：
 * 这条规则只对写了 `waitingOn` 的记录生效，从不写它的会话照旧。
 */
export function deriveResumptionBlockers(source, resumption, decision) {
    if (source.status === "reported") {
        return Object.freeze(resumption === undefined ? [] : ["resumption-unexpected"]);
    }
    if (resumption === undefined)
        return Object.freeze(["resumption-missing"]);
    const blockers = [];
    if (resumption.previousDecisionId !== source.currentDecisionId) {
        blockers.push("resumption-previous-decision");
    }
    const expectedBasis = source.status === "review-blocked" ? "condition-cleared" : "decision-recorded";
    if (resumption.basis.kind !== expectedBasis) {
        blockers.push(`resumption-basis:${resumption.basis.kind}`);
    }
    else if (resumption.basis.kind === "decision-recorded") {
        if (resumption.basis.escalationEventId !== source.escalationEventId) {
            blockers.push("resumption-escalation-event");
        }
        if (!source.escalationAnswered)
            blockers.push("awaiting-decision");
    }
    else if (source.waitingOnUser &&
        WAIT_ENDING_DECISIONS.has(decision) &&
        resumption.basis.userAnswer === undefined) {
        blockers.push("resumption-user-answer-missing");
    }
    return Object.freeze(blockers);
}
/**
 * 一条检查点名的条目必须是这个任务包里有的（1.4.8）：实现检查点名验收锚点，测试检查点名合同步骤。
 * 每个不认识的条目报一次；检查之间没有规则，三条检查核同一个锚点照样记得下。
 */
function unknownReferenceBlockers(blocker, known, references) {
    const unknown = new Set();
    for (const ids of references) {
        for (const id of ids ?? [])
            if (!known.includes(id))
                unknown.add(id);
    }
    return [...unknown].map((id) => `${blocker}:${id}`);
}
/**
 * 决定所依的条目必须是源需求里交给 Controller 直接决定的事项（`cd-N`，1.4.8）；需求没有那一节时每一条
 * 都不认识。决定是否守在那一条的字面之内仍是 Controller 的判断，这里不核对。
 */
export function deriveDelegatedItemBlockers(knownItemIds, delegatedItems) {
    return Object.freeze(delegatedItems
        .filter((itemId) => !knownItemIds.includes(itemId))
        .map((itemId) => `delegated-items:unknown-item:${itemId}`));
}
/**
 * needs-review 结果的 accept 依据（§13.121 D7）：Controller 把每个验收锚点绑到本 Demand 已登记的
 * 托管证据。未给出绑定（允许集推导）时只看证据是否存在；给出时逐锚点、逐证据核对。
 */
function deriveAnchorEvidenceBlockers(view, anchorEvidence) {
    if (view.managedEvidenceIds.length === 0)
        return ["anchor-evidence:no-managed-evidence"];
    if (anchorEvidence === undefined)
        return [];
    if (anchorEvidence === null || anchorEvidence.length === 0)
        return ["anchor-evidence:missing"];
    const blockers = [];
    const claimed = new Set(anchorEvidence.map((entry) => entry.anchorId));
    for (const anchorId of view.acceptanceAnchorIds) {
        if (!claimed.has(anchorId))
            blockers.push(`anchor-evidence:uncovered:${anchorId}`);
    }
    return [...blockers, ...unknownBindingBlockers(view, anchorEvidence)];
}
/**
 * 绑定里点名的锚点与证据都得存在：不是任务包验收锚点的锚点、不是本 Demand 已登记的托管证据的 id。completed 的
 * 结果不要求绑定，带了绑定也照样核对（L08 D2：悬空的 id 不进记录）。
 */
function unknownBindingBlockers(view, anchorEvidence) {
    const blockers = [];
    const known = new Set(view.managedEvidenceIds);
    for (const entry of anchorEvidence) {
        if (!view.acceptanceAnchorIds.includes(entry.anchorId)) {
            blockers.push(`anchor-evidence:unknown-anchor:${entry.anchorId}`);
        }
        for (const evidenceId of entry.evidenceIds) {
            if (!known.has(evidenceId))
                blockers.push(`anchor-evidence:unknown-evidence:${evidenceId}`);
        }
    }
    return blockers;
}
/** accept 的依据：completed 的结果（带了绑定也核对它点名的 id），或 needs-review 加上 Controller 的绑定。 */
function acceptGroundingBlockers(view, anchorEvidence) {
    if (view.outcome === "needs-review")
        return deriveAnchorEvidenceBlockers(view, anchorEvidence);
    if (view.outcome !== "completed")
        return [`outcome:${view.outcome}`];
    return anchorEvidence === undefined || anchorEvidence === null
        ? []
        : unknownBindingBlockers(view, anchorEvidence);
}
/**
 * 实现决定的机器阻塞项：accept 要求完成证据已确认，且结果是 completed，或是 needs-review 而
 * Controller 的 anchorEvidence 把每个验收锚点绑到本 Demand 已登记的托管证据（§13.121 D7）；rework
 * 在给出独立检查时至少一条 failed——failed 的检查就是返工投递交给目标的整改项，全部 passed 的
 * rework 永远投不出去，所以在记录时就拒绝；同一目标的第 `DEMAND_REWORK_ESCALATION_THRESHOLD` 次
 * rework 被刹车拒绝（`rework-brake:<reworkCount>`，W21 修法 B）——Controller 改记 escalate 交用户
 * 决定，用户回答后恢复的单元放行一次 rework；其余由 Controller 判断。任何一种决定里，检查点名的锚点
 * 都必须是任务包的验收锚点（`check-anchors:unknown-anchor:<anchorId>`，1.4.8）。
 */
export function deriveImplementationDecisionBlockers(decision, view, independentChecks, anchorEvidence) {
    const blockers = [];
    if (decision === "accept") {
        blockers.push(...acceptGroundingBlockers(view, anchorEvidence));
        if (view.targetCompletion.status !== "confirmed")
            blockers.push("target-completion-pending");
    }
    if (decision === "rework") {
        if (independentChecks !== undefined &&
            !independentChecks.some((check) => check.outcome === "failed")) {
            blockers.push("rework-checks:no-failed");
        }
        if (view.reworkCount >= DEMAND_REWORK_ESCALATION_THRESHOLD - 1 && !view.escalationAnswered) {
            blockers.push(`rework-brake:${view.reworkCount}`);
        }
    }
    // 排在后面：已有的阻塞项照旧是拒绝的原因，点名了不认识的锚点时它跟在 details 里（单独出现时才是原因）。
    blockers.push(...unknownReferenceBlockers("check-anchors:unknown-anchor", view.acceptanceAnchorIds, (independentChecks ?? []).map((check) => check.anchorIds)));
    return Object.freeze(blockers);
}
export function deriveImplementationAllowedDecisions(view) {
    const decisions = ["accept", "rework", "blocked", "escalate"];
    return Object.freeze(decisions.filter((decision) => deriveImplementationDecisionBlockers(decision, view).length === 0));
}
/** 有记录且未通过的步骤：分类规则（可重跑分类、连续 flaky）只对它们生效。 */
function failedViews(views) {
    return views.filter((view) => view.verdict !== null && view.verdict !== "pass");
}
/**
 * 不是有效通过的步骤：失败的，加上未决的（没有记录，也没有有效通过的来源，1.4.12 E1）——needs-review 报告可以漏报，
 * 漏报的步骤既不算通过也接受不了，只能点名补跑（W23）。重跑范围必须恰好覆盖它们，下一次尝试的工作集就是它们——
 * 每一步都通过而完成记录没确认时除外：那时再做一遍这次尝试（`rerunWork`，1.4.12 E1c）。
 */
function pendingViews(views) {
    return views.filter((view) => view.verdict === null ? view.baseline === null : view.verdict !== "pass");
}
/**
 * 重跑要再跑的步骤：通常是不是有效通过的那些。每一步都是有效通过、完成记录却没有确认（`pending` 或
 * `session-replaced`）时，窗口现在的会话把这次尝试再做一遍（1.4.12 E1c）：恰为这次尝试的工作集（没有时是合同的
 * 每一步），只在这个状态里代替 `no-pending-step` 与 `step-scope`；新的尝试有它自己的完成记录，容量照旧。确认之后
 * 是空的（`no-pending-step`）。
 */
function rerunWork(view, pending) {
    if (pending.length > 0 || view.targetCompletion.status === "confirmed") {
        return pending.map((step) => step.stepId);
    }
    return view.attemptStepIds ?? view.steps.map((step) => step.stepId);
}
/**
 * 再做一遍还得等：`pending` 里读的会话还没静够（`completionQuiet`），窗口也许还在这一轮里，它的一轮结束随时会来；
 * 这时拒绝的原因与接受一样是 `target-completion-pending`，允许集与这一批之前相同。`session-replaced` 不等：那条
 * 记录来不了。
 */
function redoWaits(view, pending) {
    return (pending.length === 0 && view.targetCompletion.status === "pending" && !view.completionQuiet);
}
/**
 * 记录的判断关系（`controller-test-review-decision.ts`）在这里逐项点名拒绝，不落成记录的关系错误（1.4.12 E1c）：
 * 判断要 `inconclusive` 或 `insufficient`，带了检查要至少一条失败或未决，阻塞原因要空着。
 */
function rerunJudgmentBlockers(request) {
    const { assessment, independentChecks: checks, blockingReasons } = request;
    const blockers = [];
    if (assessment !== undefined &&
        assessment.conclusion !== "inconclusive" &&
        assessment.evidenceSufficiency !== "insufficient") {
        blockers.push("rerun-assessment:not-inconclusive-or-insufficient");
    }
    if (checks !== undefined &&
        !checks.some((check) => check.outcome === "failed" || check.outcome === "inconclusive")) {
        blockers.push("rerun-checks:no-failed-or-inconclusive");
    }
    if (blockingReasons !== undefined && blockingReasons.length > 0) {
        blockers.push("rerun-blocking-reasons:not-empty");
    }
    return blockers;
}
function rerunBlockers(request, view) {
    const blockers = [];
    const failed = failedViews(view.steps);
    const pending = pendingViews(view.steps);
    const work = rerunWork(view, pending);
    if (redoWaits(view, pending))
        blockers.push("target-completion-pending");
    else if (work.length === 0)
        blockers.push("no-pending-step");
    if (view.attemptCount >= view.maxAttempts)
        blockers.push(`attempt-capacity:${view.attemptCount}`);
    for (const step of failed) {
        const classification = step.failure?.classification;
        const rerunnable = classification !== undefined &&
            (RERUNNABLE_TEST_FAILURE_CLASSIFICATIONS.includes(classification) ||
                (classification === "environment" && view.resumed));
        if (!rerunnable) {
            blockers.push(`classification:${step.stepId}:${classification ?? "none"}`);
        }
        else if (classification === "flaky" && view.previouslyFlakyStepIds.includes(step.stepId)) {
            blockers.push(`flaky-repeat:${step.stepId}`);
        }
    }
    blockers.push(...rerunScopeBlockers(request.stepIds, work));
    blockers.push(...rerunJudgmentBlockers(request));
    return blockers;
}
/**
 * 重跑范围只能点名要再跑的步骤（别的 `step-scope`），且必须覆盖它们全部（`step-uncovered`）：通常是不是有效通过的
 * 步骤，范围外的失败或未决步骤下一轮没有判定，也就没有出路；再做一遍时是这次尝试的工作集。
 */
function rerunScopeBlockers(stepIds, work) {
    if (stepIds === undefined)
        return [];
    const workIds = new Set(work);
    const scoped = new Set(stepIds);
    return [
        ...stepIds.filter((stepId) => !workIds.has(stepId)).map((stepId) => `step-scope:${stepId}`),
        ...[...workIds]
            .filter((stepId) => !scoped.has(stepId))
            .map((stepId) => `step-uncovered:${stepId}`),
    ];
}
/** 本次结果里判为产品缺陷的失败步骤：缺陷修复授权只取它们，合同替换遇到它们先走缺陷修复。 */
function productDefectStepIds(view) {
    return view.steps
        .filter((step) => step.verdict === "fail" && step.failure?.classification === "product-defect")
        .map((step) => step.stepId);
}
/**
 * `escalate{harness-defect}` 的阻塞项（1.4.11 B4）：必须点名步骤（`harness-steps-missing`），点名的每一步都是本次
 * 结果里未通过、合同替换能点名的（`isContractReplacementNameable`：harness-defect、needs-decision、out-of-scope，
 * 以及连续第二次的 flaky，B7b；`harness-step:<stepId>`——通过的、判为产品缺陷的都点不了）；同一结果里还有产品
 * 缺陷时先走缺陷修复（`harness-product-defect:<stepId>`）；两个选项由 Wakeflow 填，请求带了就拒
 * （`escalation-options-fixed`）。
 */
function harnessDefectBlockers(escalation, view) {
    const blockers = [];
    if (escalation.userDecision?.options !== undefined)
        blockers.push("escalation-options-fixed");
    const stepIds = escalation.stepIds ?? [];
    if (stepIds.length === 0)
        blockers.push("harness-steps-missing");
    const nameable = new Set(failedViews(view.steps)
        .filter((step) => isContractReplacementNameable(step.failure?.classification, view.previouslyFlakyStepIds.includes(step.stepId)))
        .map((step) => step.stepId));
    for (const stepId of stepIds) {
        if (!nameable.has(stepId))
            blockers.push(`harness-step:${stepId}`);
    }
    for (const stepId of productDefectStepIds(view)) {
        blockers.push(`harness-product-defect:${stepId}`);
    }
    return blockers;
}
/** `escalate{product-defect}` 的修复映射：只能点名产品缺陷步骤，并且每一个都要映射到。 */
function remediationBlockers(escalation, view) {
    const blockers = [];
    const defects = new Set(productDefectStepIds(view));
    if (defects.size === 0)
        blockers.push("product-defect-missing");
    const mapped = new Set();
    for (const target of escalation.remediation?.affectedTargets ?? []) {
        for (const stepId of target.failedStepIds) {
            if (!defects.has(stepId))
                blockers.push(`remediation-step:${stepId}`);
            mapped.add(stepId);
        }
    }
    for (const stepId of defects) {
        if (!mapped.has(stepId))
            blockers.push(`remediation-uncovered:${stepId}`);
    }
    return blockers;
}
function escalateBlockers(request, view) {
    const escalation = request.escalation;
    if (escalation === undefined)
        return [];
    if (escalation.classification === "harness-defect")
        return harnessDefectBlockers(escalation, view);
    const unexpectedSteps = escalation.stepIds === undefined ? [] : ["escalation-steps-unexpected"];
    if (escalation.classification === "product-defect") {
        return [...unexpectedSteps, ...remediationBlockers(escalation, view)];
    }
    // 需要决策的升级照旧由 Controller 写选项；请求 Schema 为了合同替换不再要求它（1.4.11 B4）。
    const optionsMissing = escalation.userDecision !== undefined && escalation.userDecision.options === undefined;
    return [...unexpectedSteps, ...(optionsMissing ? ["escalation-options-missing"] : [])];
}
/**
 * 分类到决定的机器规则（D7）：accept 要求并集 pass、没有未决的步骤（每一步都有记录或有效通过的来源，不看标签，
 * 1.4.11 B7b、1.4.12 E1）与完成证据；request-another-attempt
 * 要求失败步骤全部可重跑（environment 只在 blocked 或已回答的 escalate 之后恢复时可重跑，§13.135）、
 * 容量未满、无连续 flaky、范围恰为不是有效通过的步骤（失败的加上未决的，W23、1.4.12 E1）——每一步都通过而完成记录
 * 没有确认时恰为这次尝试的工作集，`pending` 里等读的会话静够了才准入（1.4.12 E1c）；blocked 要求
 * environment 失败或报告整体 blocked；escalate{product-defect} 要求存在 product-defect 步骤且映射只含这些步骤；
 * escalate{harness-defect} 要求点名的步骤都是合同替换能点名的（再跑定不下来的失败步骤，B4、B7b），且结果里没有
 * 产品缺陷（1.4.11 B4）。
 */
function testDecisionRouteBlockers(request, view) {
    switch (request.decision) {
        case "accept": {
            const blockers = [];
            const verdict = deriveUnionVerdict(view.steps);
            if (verdict !== "pass")
                blockers.push(`verdict:${verdict}`);
            for (const stepId of undecidedStepIds(view.steps))
                blockers.push(`step-unreported:${stepId}`);
            if (view.targetCompletion.status !== "confirmed")
                blockers.push("target-completion-pending");
            return blockers;
        }
        case "request-another-attempt":
            return rerunBlockers(request, view);
        case "blocked":
            return view.outcome === "blocked" ||
                view.steps.some((step) => step.failure?.classification === "environment")
                ? []
                : ["blocked-basis"];
        case "escalate":
            return escalateBlockers(request, view);
    }
}
/**
 * 测试决定的机器阻塞项：分类路由表给出的那些，加上任何一种决定里检查点名的步骤都必须是这份测试合同的
 * 步骤（`check-steps:unknown-step:<stepId>`，1.4.8；排在后面，已有的阻塞项照旧是拒绝的原因）。
 */
export function deriveTestDecisionBlockers(request, view) {
    return Object.freeze([
        ...testDecisionRouteBlockers(request, view),
        ...unknownReferenceBlockers("check-steps:unknown-step", view.steps.map((step) => step.stepId), (request.independentChecks ?? []).map((check) => check.stepIds)),
    ]);
}
export function deriveTestAllowedDecisions(view) {
    const decisions = [
        "accept",
        "request-another-attempt",
        "blocked",
        "escalate",
    ];
    return Object.freeze(decisions.filter((decision) => deriveTestDecisionBlockers({ decision }, view).length === 0));
}
/** 决定与阶段的对应：结果里派生目标 phase，供结果投影与断言复用。 */
export function implementationPhaseForDecision(decision) {
    switch (decision) {
        case "accept":
            return "accepted";
        case "rework":
            return "rework-requested";
        case "blocked":
            return "review-blocked";
        case "escalate":
            return "escalated";
    }
}
export function testPhaseForDecision(decision, classification) {
    switch (decision) {
        case "accept":
            return "test-accepted";
        case "request-another-attempt":
            return "test-another-attempt-requested";
        case "blocked":
            return "test-review-blocked";
        case "escalate":
            return classification === "product-defect"
                ? "test-product-defect"
                : classification === "harness-defect"
                    ? "test-harness-defect"
                    : "test-escalated";
    }
}
/** 选项影响说明的上限：与记录里每个选项的 `impact` 同一个数（按 UTF-16 码元计）。 */
const OPTION_IMPACT_MAXIMUM = 2048;
/** 一步的建议动作在影响说明里至多占的码点数；点名的步骤多时按剩下的篇幅平分。 */
const NAMED_STEP_ACTION_MAXIMUM = 400;
const TEST_CONTRACT_OPTION_TEXT = Object.freeze({
    en: Object.freeze({
        replace: "Wakeflow closes this test generation and authorizes one replacement contract: the named steps may change and every other step stays word for word. Steps that were not named and had passed keep their passes when the replacement leaves the environment and the setup policy as they are; otherwise every step runs again. What Test recommended for each named step:",
        keepWithRerun: (used, maximum) => `The frozen contract stays and the Controller reviews this result again; a rerun of the failed steps is still possible (${used} of ${maximum} attempts used).`,
        keepWithoutRerun: (used, maximum, exhausted) => `The frozen contract stays, but no rerun of the failed steps is possible any more (${exhausted ? `all ${maximum} attempts used` : `${used} of ${maximum} attempts used, and a failed step's classification does not allow a rerun, or a step was flaky twice in a row`}): the only ways on are another escalation or cancelling the Demand.`,
    }),
    "zh-Hans": Object.freeze({
        replace: "这一代测试收尾，授权一份替换合同：点名的步骤可以改，其余步骤逐字不变。替换合同不改环境与设置策略时，没点名、已通过的步骤保留它们的通过；否则每一步都重跑。Test 对每个点名步骤的建议：",
        keepWithRerun: (used, maximum) => `冻结合同不变，由 Controller 再评这份结果；失败的步骤还能再跑（已用 ${used} 次，共 ${maximum} 次）。`,
        keepWithoutRerun: (used, maximum, exhausted) => `冻结合同不变，但失败的步骤已不能再跑（${exhausted ? `${maximum} 次都用了` : `已用 ${used} 次，共 ${maximum} 次，有失败步骤的分类不允许再跑，或有一步连续两次 flaky`}）：之后只剩再次上报或取消这个 Demand。`,
    }),
});
/** 一行里的建议动作：并成一行（换行与连续空白收成一个空格），按篇幅截断并以省略号结尾。 */
function oneLine(text, maximumCodePoints) {
    return truncateToCodePoints(text.replace(/\s+/gu, " ").trim(), maximumCodePoints);
}
/**
 * `escalate{harness-defect}` 的两个选项（1.4.11 B4），按工作区语言写：换合同的影响说明每个点名步骤一行，带 Test
 * 自己的建议动作（使用者据 Test 的原话决定，不只据 Controller 的转述）；照旧的影响说明写明还能不能再跑，不能时说
 * 只剩再次上报或取消。两段都守在记录的 2,048 之内；记号是固定的，归约照记号走。
 */
export function testContractDecisionOptions(input) {
    const text = TEST_CONTRACT_OPTION_TEXT[input.language];
    const prefixes = input.namedSteps.map((step) => `${step.stepId} (${step.criterion}): `);
    const fixed = text.replace.length + prefixes.reduce((sum, prefix) => sum + prefix.length + 1, 0);
    const replaceImpactWith = (perStep) => [
        text.replace,
        ...input.namedSteps.map((step, index) => `${prefixes[index] ?? ""}${oneLine(step.recommendedAction, perStep)}`),
    ]
        .join("\n")
        .normalize("NFC");
    // 按码点平分剩下的篇幅；建议里有代理对时码元会超出，每步的篇幅减半再试，最后才整段截断。
    let perStep = Math.max(16, Math.min(NAMED_STEP_ACTION_MAXIMUM, Math.floor((OPTION_IMPACT_MAXIMUM - fixed) / Math.max(1, input.namedSteps.length))));
    let replaceImpact = replaceImpactWith(perStep);
    while (replaceImpact.length > OPTION_IMPACT_MAXIMUM && perStep > 16) {
        perStep = Math.max(16, Math.floor(perStep / 2));
        replaceImpact = replaceImpactWith(perStep);
    }
    const exhausted = input.attemptCount >= input.maxAttempts;
    const keepImpact = input.rerunAdmissible
        ? text.keepWithRerun(input.attemptCount, input.maxAttempts)
        : text.keepWithoutRerun(input.attemptCount, input.maxAttempts, exhausted);
    return Object.freeze([
        Object.freeze({
            option: TEST_CONTRACT_REPLACEMENT_OPTION,
            // 2,048 码元之内必然放得下 1,024 码点。
            impact: replaceImpact.length <= OPTION_IMPACT_MAXIMUM
                ? replaceImpact
                : truncateToCodePoints(replaceImpact, OPTION_IMPACT_MAXIMUM / 2),
        }),
        Object.freeze({ option: TEST_CONTRACT_KEEP_OPTION, impact: keepImpact }),
    ]);
}
/** 回调 prompt 需要的结果摘要：分支与提交只对实现结果存在。 */
export function summarizeResultForCallback(result) {
    if (result.workType === "test") {
        return Object.freeze({
            outcome: result.report.outcome,
            summary: result.report.summary,
            branch: null,
            commits: Object.freeze([]),
            verdict: result.report.verdict,
        });
    }
    const implementation = result;
    return Object.freeze({
        outcome: implementation.report.outcome,
        summary: implementation.report.summary,
        branch: implementation.report.repositoryChange.branch,
        commits: Object.freeze(implementation.report.repositoryChange.commits.map((commit) => `${commit.algorithm}:${commit.value}`)),
        verdict: null,
    });
}
/** 当前决定所附带升级事件的判定输入：由 lifecycle.demand-escalated 的 source 反查。 */
export function findReviewEscalationEventId(escalations, decision) {
    if (decision === null)
        return null;
    const match = escalations.find((entry) => entry.source.kind === "review-decision" &&
        entry.source.targetReviewDecisionId === decision.targetReviewDecisionId);
    return match === undefined ? null : match.eventId;
}
