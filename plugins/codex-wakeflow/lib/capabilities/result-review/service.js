import { readClearedChainBack } from "../../application/observation/cleared-session-chain-read.js";
import { completionChainEnds, targetCompletionSessions, } from "../../application/observation/target-completion-sessions.js";
import { ModuleError } from "../../foundation/error/module-error.js";
import { PortableResourcePathError, parsePortableResourcePath, } from "../../foundation/filesystem/portable-resource-path.js";
import { readStableFile, StableFileReadError, } from "../../foundation/filesystem/stable-file-read.js";
import { deriveUuidV4 } from "../../foundation/identity/uuid-v4.js";
import { OperationAbortedError, signalOptions } from "../../foundation/node/abort-signal.js";
import { parseByteCount } from "../../foundation/numeric/byte-count.js";
import { readUtcWallClock } from "../../foundation/time/wall-clock.js";
import { deliveryPermitPromptRef, materializeDeliveryPermitPrompt, } from "../../governance/demand/delivery-permit-prompt-file.js";
import { closeDemandToolAuthority, demandEventLookup, openDemandToolAuthority, preparedEnvelopeOf, } from "../../governance/demand/demand-append.js";
import { upcastDemandEventSourcingStoredEvent } from "../../governance/demand/event-sourcing/demand-event-sourcing-upcaster.js";
import { parseDemandEventStreamRevision } from "../../contracts/identity/demand-event-stream-position.js";
import { deliveryBearingTargetOf, } from "../../governance/demand/model/demand-aggregate-state-model.js";
import { readDemandDelegatedItems } from "../../governance/demand/demand-acceptance-coverage.js";
import { demandTestCarriedSources, demandTestStepViews, } from "../../governance/demand/demand-test-step-views.js";
import { decideTargetResultReviewInDemandAggregateState } from "../../governance/demand/model/demand-aggregate-state-review.js";
import { computeDemandAggregateStateDigest } from "../../governance/demand/model/demand-aggregate-state-wire.js";
import { observeConfiguredRepositoryCommitKind } from "../../governance/evidence/managed-evidence-commit-observation.js";
import { recordManagedCommitEvidence, } from "../../governance/evidence-publication/managed-evidence-commit-recording.js";
import { acceptanceCriterionLabel } from "../../governance/ledger/requirement-acceptance.js";
import { renderDemandAttention } from "../../governance/observation/demand-attention-text.js";
import { judgeDemand } from "../../governance/observation/demand-judgment.js";
import { demandJudgmentRecordsOf } from "../../governance/observation/demand-judgment-records.js";
import { ManagedEvidenceConfiguredSourceRootError } from "../../governance/evidence/managed-evidence-configured-source-root.js";
import { MANAGED_EVIDENCE_MANIFEST_MAXIMUM_BYTES, MANAGED_EVIDENCE_PAYLOAD_LIMITS, } from "../../governance/evidence/managed-evidence-manifest.js";
import { loadManagedEvidenceRecord, ManagedEvidenceRecordReaderError, readManagedEvidencePayloadMember, } from "../../governance/evidence/managed-evidence-record-reader.js";
import { managedEvidenceRecordAddress } from "../../governance/evidence/managed-evidence-resource-paths.js";
import { createImplementationTargetResult, ImplementationTargetResultError, } from "../../governance/result/implementation-target-result.js";
import { createImplementationTargetResultReport } from "../../governance/result/implementation-target-result-report.js";
import { targetResultIdForClaim, } from "../../governance/result/target-result.js";
import { classifyTargetSessionPrompts, unobservedTargetSessionPrompts, } from "../../governance/result/target-session-prompts.js";
import { deriveTargetResultCallbackId, deriveTargetResultCallbackStatus, createTargetResultCallbackRecord, } from "../../governance/result/target-result-callback.js";
import { createTestTargetResult, TestTargetResultError, } from "../../governance/result/test-target-result.js";
import { createTestTargetResultReport } from "../../governance/result/test-target-result-report.js";
import { createControllerImplementationReviewDecision, } from "../../governance/review/controller-implementation-review-decision.js";
import { createControllerProductDefectRemediationAuthorization, } from "../../governance/review/controller-product-defect-remediation-authorization.js";
import { createControllerTestReviewDecision, } from "../../governance/review/controller-test-review-decision.js";
import { buildDemandResultReviewSnapshotFromHistory, computeReportedReviewUnitDigest, } from "../../governance/demand/demand-result-review-snapshot.js";
import { fail, failWithBlockers as rejectWith } from "../../kernel/error.js";
import { listHelperNudgeRecords } from "../../kernel/helper-observation-file.js";
import { HOST_HOOK_RECORDS_MAXIMUM, readHostHookObservationRecord, readHostHookObservations, } from "../../kernel/hook-observations.js";
import { releaseWorkClaimIfHeld } from "../../governance/delivery/work-claims.js";
import { withWorkspaceLock } from "../../kernel/workspace-locks.js";
import { DELIVERY_LANDING_SILENCE_MILLISECONDS } from "../../governance/delivery/delivery-outcome.js";
import { resolveWakeflowHostView, } from "../../workspace/host/wakeflow-host.js";
import { readWakeflowSessionRecords, readWakeflowWindowBindings, resolveWakeflowWindowRoute, } from "../../workspace/host/wakeflow-window-route.js";
import { INSPECT_TARGET_RESULT_REVIEW_CONTRACT, WAKEFLOW_RESULT_REVIEW_PUBLIC_SCHEMA_VERSION, } from "./contract.js";
import { collectEvidenceReferences, deriveAnchorResultBlockers, deriveCallbackLanding, deriveCompletionQuiet, deriveCredentialBlockers, deriveDelegatedItemBlockers, deriveImplementationAllowedDecisions, deriveImplementationDecisionBlockers, derivePrivacyRules, deriveResumptionBlockers, deriveTargetCompletion, deriveTestAllowedDecisions, deriveTestDecisionBlockers, findReviewEscalationEventId, implementationPhaseForDecision, locateEvidenceReference, planEvidenceLocator, reportTexts, stringLeavesOf, summarizeResultForCallback, testContractDecisionOptions, testPhaseForDecision, } from "./decide.js";
import { renderWakeControllerPrompt } from "./prompt.js";
/** 评审切片的路由与绑定读取拒绝都指向请求的 Demand（公共字节自 1.3 起如此）。 */
const WINDOW_ERROR_PATH = "$request.demandId";
const MANIFEST_READ_LIMIT = parseByteCount(MANAGED_EVIDENCE_MANIFEST_MAXIMUM_BYTES, "$limit");
const PAYLOAD_READ_LIMIT = parseByteCount(MANAGED_EVIDENCE_PAYLOAD_LIMITS.maxFileBytes, "$limit");
/**
 * 决定请求里由 Controller 写、记录原样带着的成员（W，层次计划 §10.2）：记录在这些成员上的拒绝是请求的
 * `invalid-request`，其余（Wakeflow 从结果与 hook 记录派生的部分）是记录的前置条件。
 */
const IMPLEMENTATION_DECISION_MEMBERS = new Set([
    "decision",
    "assessment",
    "independentChecks",
    "rationale",
    "blockingReasons",
    "residualRisks",
    "escalation",
    "resumption",
    "anchorEvidence",
    "waitingOn",
    "delegatedItems",
]);
const TEST_DECISION_MEMBERS = new Set([
    "decision",
    "assessment",
    "independentChecks",
    "rationale",
    "blockingReasons",
    "residualRisks",
    "escalation",
    "resumption",
    "stepIds",
    "waitingOn",
]);
/** 记录内位置点名的请求成员（`$/blockingReasons/0` 是 `blockingReasons`）；不是记录内位置为 null。 */
function recordMember(path) {
    return path.startsWith("$/") ? (path.slice(2).split("/")[0] ?? null) : null;
}
/** 存下来的或 Wakeflow 合成的记录（§10.3）：原因固定为 `record`，路径是指向那份状态的请求字段。 */
function failRecord(error, path) {
    if (error instanceof ModuleError)
        fail("precondition-failed", "record", path, { cause: error });
    throw error;
}
/** 目标在这次调用里写的报告内容（§10.2）：位置是请求里的那个成员，规则是 `causeReason`。 */
function failReport(error) {
    if (error instanceof ModuleError && error.path.startsWith("$/")) {
        fail("invalid-request", "report", `$request/report/content${error.path.slice(1)}`, {
            cause: error,
        });
    }
    failRecord(error, "$request.deliveryId");
}
/** 合成的结果：只有报告与任务包对不上（带报告内位置的 `relation`）是目标的事。 */
function failResultComposition(error) {
    if ((error instanceof ImplementationTargetResultError || error instanceof TestTargetResultError) &&
        error.reason === "relation" &&
        error.path.startsWith("$/")) {
        fail("invalid-request", "report", `$request/report/content${error.path.slice(1)}`, {
            cause: error,
        });
    }
    failRecord(error, "$request.deliveryId");
}
/** Controller 写的决定：它自己的成员是 `invalid-request`，派生的其余部分是记录。 */
function failDecision(error, members) {
    if (error instanceof ModuleError) {
        const member = recordMember(error.path);
        if (member !== null && members.has(member)) {
            fail("invalid-request", "review-decision", `$request${error.path.slice(1)}`, {
                cause: error,
            });
        }
    }
    failRecord(error, "$request.targetResultId");
}
function nowFrom(options) {
    return readUtcWallClock(options.clock);
}
// ---- 上下文 -------------------------------------------------------------------
/** 评审单元的读工具打开的上下文：与追加工具同一种形状，打开与关闭的拒绝都指向请求的 Demand。 */
async function openInspectionContext(workspaceRoot, request, host, execution) {
    const authority = await openDemandToolAuthority(workspaceRoot, request.demandId, execution.signal);
    return Object.freeze({
        workspaceRoot,
        authority,
        // ADR-0025 D1：这个工作区配置的窗口传输决定 profile；此后本上下文只读这一份。
        host: resolveWakeflowHostView(host.current, authority.config.model),
        events: demandEventLookup(authority.demandRoot, execution.signal),
        execution,
    });
}
/** Demand 所在 pod 的作用域：回调落到该 pod 的 Controller（ADR-0010 D2）。 */
function demandPodScope(context) {
    const podId = context.authority.loaded.identity.podId;
    const scope = Object.hasOwn(context.authority.config.indexes.podScopes, podId)
        ? context.authority.config.indexes.podScopes[podId]
        : undefined;
    if (scope === undefined) {
        fail("precondition-failed", "pod-unknown", "$request.demandId", { details: { podId } });
    }
    return scope;
}
/** worktree pod 的实现结果必须报分支：隔离交付必须留下可处理的分支（ADR-0010 D4）。 */
function assertWorktreeBranch(context, result) {
    if (result.workType !== "implementation")
        return;
    if (demandPodScope(context).pod.placement !== "worktree")
        return;
    if (result.report.repositoryChange.branch === null) {
        fail("precondition-failed", "worktree-branch-required", "$request.report.content.repositoryChange.branch");
    }
}
/** Controller 窗口的路由：回调许可的 hostAction 按它给出窗口、到达方式与会话 id（X29）。 */
async function loadWindow(context, windowId) {
    return resolveWakeflowWindowRoute(context.workspaceRoot, context.host, context.authority.config.model, windowId, { errorPath: WINDOW_ERROR_PATH, worktree: "ignore", signal: context.execution.signal });
}
/** 某窗口当前的绑定：绑定的会话与绑定标识；窗口尚无绑定（或绑在别的宿主上）时为 null。 */
async function windowBindingOf(context, windowId) {
    const binding = (await readWakeflowWindowBindings(context.workspaceRoot, context.host, context.authority.config.model, { errorPath: WINDOW_ERROR_PATH, signal: context.execution.signal })).find((entry) => entry.windowId === windowId);
    return binding === undefined || binding.hostId !== context.host.hostId
        ? null
        : Object.freeze({ sessionId: binding.handle.value, bindingId: binding.bindingId });
}
/** 某窗口当前绑定会话的 hook 记录；窗口尚无绑定时视为没有记录。 */
async function windowRecords(context, windowId, since) {
    const binding = await windowBindingOf(context, windowId);
    return binding === null ? Object.freeze([]) : sessionRecords(context, binding.sessionId, since);
}
async function sessionRecords(context, sessionId, since) {
    const records = await readWakeflowSessionRecords(context.workspaceRoot, context.host.hostId, sessionId, since, context.execution.signal);
    return records.map((record) => Object.freeze({
        recordId: record.recordId,
        event: record.event,
        promptDigest: record.promptDigest,
        promptPermitIds: record.promptPermitIds,
        recordedAt: record.recordedAt,
        startSource: record.startSource,
    }));
}
const COMMIT_RECORDING_COUNT = Object.freeze({
    recorded: "recorded",
    "already-recorded": "alreadyRecorded",
    unobserved: "unobserved",
    blocked: "blocked",
});
function deliveryTargetOf(context, deliveryId) {
    return (deliveryBearingTargetOf(context.authority.loaded.aggregate.state, deliveryId) ??
        fail("not-found", "delivery-unknown", "$request.deliveryId"));
}
const IMPORTABLE_PHASES = Object.freeze([
    "host-effect-accepted",
    "host-effect-indeterminate",
    "test-host-effect-accepted",
    "test-host-effect-indeterminate",
]);
/**
 * 评审前的一次更正（R5）：目标停在已回报、尚无决定的阶段，`supersedes` 点名当前那份结果，且当前那份
 * 是本投递的第一份（序号 1）——第二次取代、决定之后的取代、点错结果都在这里拒绝；空列表即允许。
 */
function deriveSupersedeBlockers(target, supersedes) {
    if (target.phase !== "result-reported" && target.phase !== "test-result-reported") {
        return [`supersede-target-phase:${target.phase}`];
    }
    const current = target.currentDelivery.targetResult.targetResultId;
    if (current !== supersedes)
        return ["supersede-result-mismatch"];
    if (current !== targetResultIdForClaim(target.currentDelivery.fence.claimId, 1)) {
        return ["supersede-exhausted"];
    }
    return [];
}
/**
 * 被取代的那份测试结果记下的步骤（1.4.12 E1b）：取代它的报告要把它们都记上，漏一步由结果合成以 `relation`
 * 拒绝。`deriveSupersedeBlockers` 已证明它是本投递当前那份结果，所以它在审计历史里。
 */
function supersededStepIdsOf(history, supersedes) {
    const superseded = history.targetResults.find((entry) => entry.result.targetResultId === supersedes)?.result;
    if (superseded?.workType !== "test")
        fail("precondition-failed", "record", "$request.supersedes");
    return superseded.report.steps.map((step) => step.stepId);
}
/**
 * 测试报告的合成从审计历史读的两样：`completed` 要覆盖的工作集不含谱系沿用的步骤（1.4.12 E1），取代上一份的
 * 报告要记下那份记下的每一步（E1b）。implementation 报告两样都没有。
 */
async function testResultSources(context, taskPackage, supersedes) {
    if (taskPackage.workType !== "test") {
        return Object.freeze({ carried: new Set(), supersededStepIds: [] });
    }
    const history = await context.events.history();
    return Object.freeze({
        carried: demandTestCarriedSources(history, taskPackage),
        supersededStepIds: supersedes === undefined ? [] : supersededStepIdsOf(history, supersedes),
    });
}
async function loadEnvelope(context, deliveryId) {
    return ((await preparedEnvelopeOf(context.events, deliveryId)) ??
        fail("not-found", "envelope-unknown", "$request.deliveryId"));
}
/**
 * 重新武装不重渲染 prompt，窗口手里只有第一代的围栏摘要。重新武装只跟在一次可证明
 * 从未到达会话的发送之后，所以同一 deliveryId 更早一代记录过的围栏同样认作本投递。
 */
async function assertEarlierGenerationFence(context, input) {
    const outcomes = await context.events.deliveryOutcomes(input.deliveryId);
    if (outcomes.some((entry) => entry.event.data.outcome.fence.claimDigest === input.claimDigest)) {
        return;
    }
    fail("precondition-failed", "fence-mismatch", "$request.claimDigest");
}
async function loadTaskPackage(context, taskPackageId) {
    const located = await context.events.plannedTask(taskPackageId);
    if (located === null)
        fail("precondition-failed", "task-package-missing", "$request.deliveryId");
    return located.event.data.taskPackage;
}
/** 原因类就是公开原因；逐个写成字面量，拒绝参考才看得见它们（批 6a）。 */
const EVIDENCE_CITATION_REFUSALS = Object.freeze({
    "evidence-locator-invalid": ["precondition-failed", "evidence-locator-invalid"],
    "evidence-unknown": ["precondition-failed", "evidence-unknown"],
    "evidence-member-missing": ["precondition-failed", "evidence-member-missing"],
    "evidence-digest-mismatch": ["precondition-failed", "evidence-digest-mismatch"],
    "evidence-kind-mismatch": ["precondition-failed", "evidence-kind-mismatch"],
    "evidence-unreadable": ["precondition-failed", "evidence-unreadable"],
});
/**
 * 定位符只在同 Demand 的受管证据记录内解析，逐条核 sha256（§13.87 D3）。拒绝点名报告里第一条
 * 解析不了的引用：原因是它的原因类，路径指到它在报告里的位置，details 给出一共几条（§13.134）。
 */
async function resolveEvidence(context, report) {
    const recorded = new Set((context.authority.loaded.aggregate.state.managedEvidence ?? []).map((entry) => entry.evidenceId));
    const failures = [];
    const resolutions = [];
    for (const reference of collectEvidenceReferences(report)) {
        const resolved = await resolveEvidenceReference(context, reference, recorded);
        if (typeof resolved === "string")
            failures.push({ reference, reason: resolved });
        else
            resolutions.push(resolved);
    }
    const first = failures[0];
    if (first !== undefined) {
        const [code, reason] = EVIDENCE_CITATION_REFUSALS[first.reason];
        fail(code, reason, locateEvidenceReference(report, first.reference), {
            details: { unresolvedCitations: String(failures.length) },
        });
    }
    return Object.freeze(resolutions);
}
/** 读取定位符指向的成员并返回它的摘要、字节数与（已加载记录时的）清单 kind；manifest 走稳定读取，payload 成员经记录读取器核对。 */
async function readEvidenceMember(root, plan, signal) {
    if (plan.member === "manifest") {
        const read = await readStableFile(root, managedEvidenceRecordAddress(plan.evidenceId).manifestRef, { maximumBytes: MANIFEST_READ_LIMIT, ...signal });
        return Object.freeze({
            digest: read.digest,
            bytes: Number(read.byteCount),
            manifestKind: null,
        });
    }
    const record = await loadManagedEvidenceRecord(root, plan.evidenceId, signal);
    // 成员路径是报告原文：在这里解析，失败（PortableResourcePathError）归为定位符非法。
    const memberRef = parsePortableResourcePath(plan.memberRef, "$memberRef");
    const member = await readManagedEvidencePayloadMember(root, record, memberRef, {
        maximumBytes: PAYLOAD_READ_LIMIT,
        ...signal,
    });
    return Object.freeze({
        digest: member.member.digest,
        bytes: Number(member.member.bytes),
        manifestKind: record.manifest.kind,
    });
}
function citationFailureOrRethrow(error) {
    if (error instanceof PortableResourcePathError)
        return "evidence-locator-invalid";
    if (error instanceof StableFileReadError || error instanceof ManagedEvidenceRecordReaderError) {
        if (error.reason === "member-not-found")
            return "evidence-member-missing";
        if (error.reason === "input")
            return "evidence-locator-invalid";
        return "evidence-unreadable";
    }
    throw error;
}
async function resolveEvidenceReference(context, reference, recorded) {
    const plan = planEvidenceLocator(reference.ref);
    if (plan === null)
        return "evidence-locator-invalid";
    if (!recorded.has(plan.evidenceId))
        return "evidence-unknown";
    try {
        const ref = parsePortableResourcePath(reference.ref, "$ref");
        const { digest } = reference;
        const signal = signalOptions(context.execution.signal);
        const facts = await readEvidenceMember(context.authority.demandRoot, plan, signal);
        if (facts.digest !== digest)
            return "evidence-digest-mismatch";
        if (reference.kind !== null) {
            const kind = facts.manifestKind ??
                (await loadManagedEvidenceRecord(context.authority.demandRoot, plan.evidenceId, signal))
                    .manifest.kind;
            if (kind !== reference.kind)
                return "evidence-kind-mismatch";
        }
        return Object.freeze({ ref, digest, evidenceId: plan.evidenceId, bytes: facts.bytes });
    }
    catch (error) {
        return citationFailureOrRethrow(error);
    }
}
function buildResult(input, target, envelope, taskPackage, options, testSources) {
    if (!("outcome" in target.currentDelivery)) {
        fail("precondition-failed", "outcome-missing", "$request.deliveryId");
    }
    const outcome = target.currentDelivery.outcome;
    if (outcome.disposition === "rejected-before-send") {
        fail("precondition-failed", "outcome-rejected", "$request.deliveryId");
    }
    const delivery = Object.freeze({
        generation: target.currentDelivery.generation,
        fence: Object.freeze({
            claimId: target.currentDelivery.fence.claimId,
            claimDigest: target.currentDelivery.fence.claimDigest,
        }),
        outcomeDigest: outcome.outcomeDigest,
        disposition: outcome.disposition,
        readbackStatus: outcome.readbackStatus,
        observedAt: outcome.observedAt,
    });
    const clock = options.clock === undefined ? {} : { clock: options.clock };
    const sources = Object.freeze({
        envelope,
        delivery,
        ...(input.supersedes === undefined ? {} : { supersedes: input.supersedes }),
    });
    if (input.report.workType === "test") {
        if (taskPackage.workType !== "test") {
            fail("precondition-failed", "work-type", "$request.report.workType");
        }
        let report;
        try {
            report = createTestTargetResultReport(input.report.content, clock);
        }
        catch (error) {
            failReport(error);
        }
        try {
            return createTestTargetResult({
                envelope,
                delivery,
                taskPackage,
                report,
                carried: testSources.carried,
                ...(input.supersedes === undefined
                    ? {}
                    : {
                        supersedes: Object.freeze({
                            targetResultId: input.supersedes,
                            stepIds: testSources.supersededStepIds,
                        }),
                    }),
            });
        }
        catch (error) {
            failResultComposition(error);
        }
    }
    if (taskPackage.workType !== "implementation") {
        fail("precondition-failed", "work-type", "$request.report.workType");
    }
    return buildImplementationResult(input.report.content, taskPackage, sources, clock);
}
/**
 * implementation 报告：先单独解析（目标写的内容，导入请求 Schema 已运行过，类型是生成的报告内容），锚点
 * 结论逐条比对，再合成结果。
 */
function buildImplementationResult(content, taskPackage, sources, clock) {
    let report;
    try {
        report = createImplementationTargetResultReport(content, clock);
    }
    catch (error) {
        failReport(error);
    }
    // 逐条锚点的结论与任务包不一致时点名是哪一条；结果的合成另有同一条不变量，这里先给出可操作的拒绝。
    const anchorBlockers = deriveAnchorResultBlockers(taskPackage.acceptanceAnchors.map((anchor) => anchor.anchorId), (report.anchorResults ?? []).map((entry) => entry.anchorId));
    if (anchorBlockers.length > 0) {
        rejectWith(anchorBlockers, "$request.report.content.anchorResults");
    }
    try {
        return createImplementationTargetResult({ ...sources, taskPackage, report });
    }
    catch (error) {
        failResultComposition(error);
    }
}
async function issueCallback(context, result, taskPackage, streamRevision, now) {
    const scope = demandPodScope(context);
    const controllerWindowId = scope.controllerWindow.windowId;
    const window = await loadWindow(context, controllerWindowId);
    const summary = summarizeResultForCallback(result);
    const callbackId = deriveTargetResultCallbackId(result.targetResultId);
    const prompt = renderWakeControllerPrompt({
        language: context.authority.config.model.presentation.language,
        callbackId,
        demandId: result.demandId,
        podId: `${scope.pod.name} (${scope.pod.podId})`,
        target: {
            targetTaskId: result.targetTaskId,
            taskPackageId: taskPackage.taskPackageId,
            workType: result.workType,
            objective: taskPackage.objective,
        },
        result: {
            targetResultId: result.targetResultId,
            resultDigest: result.resultDigest,
            outcome: summary.outcome,
            summary: summary.summary,
            branch: summary.branch,
            commits: summary.commits,
            verdict: summary.verdict,
            streamRevision,
        },
    });
    try {
        const callback = createTargetResultCallbackRecord({
            callbackId,
            controllerWindowId,
            bindingId: window.binding.bindingId,
            bindingDigest: window.bindingDigest,
            portablePrompt: prompt,
            issuedAt: now,
        });
        return Object.freeze({ callback, window });
    }
    catch (error) {
        failRecord(error, "$request.deliveryId");
    }
}
/** 结果事件之后释放围栏声明；缺失或已易主都不是错误——事件已经提交，清理找不到目标不能否定它。 */
async function releaseFence(context, windowId, fence) {
    await releaseWorkClaimIfHeld(context.workspaceRoot, windowId, fence);
}
/**
 * 每次导入自动记成证据的提交条数上限（ADR-0028 决定 4）。一条提交证据只给 Demand 根增加固定的几个
 * 成员，这里不做累计容量的预检，用条数封顶；超出的提交在评审单元里显示为未核实。
 */
const AUTO_COMMIT_EVIDENCE_MAXIMUM = 8;
/** 实现结果上报的提交；测试结果没有。 */
function reportedCommitsOf(result) {
    if (result.workType !== "implementation")
        return null;
    const change = result.report.repositoryChange;
    return Object.freeze({
        repositoryId: change.repositoryId,
        commitOids: change.commits.map((commit) => commit.value),
    });
}
/** 一个对象号在仓库里是不是提交；拿不到结论（Git 不可用、仓库的根不在配置记录的位置）返回 null。 */
async function reportedCommitKind(context, repositoryId, commitOid) {
    try {
        return await observeConfiguredRepositoryCommitKind(context.authority.config, { repositoryId, commitOid }, context.execution.signal);
    }
    catch (error) {
        if (error instanceof ManagedEvidenceConfiguredSourceRootError)
            return null;
        throw error;
    }
}
/**
 * 上报的提交必须是仓库里的提交（ADR-0028 决定 6）：仓库里没有它、或它不是提交对象，导入被拒并点名，
 * 目标改正报告后重交。拿不到结论不拦——那一个提交之后在评审单元里显示为未核实。
 */
async function assertReportedCommitsKnown(context, result) {
    const reported = reportedCommitsOf(result);
    if (reported === null)
        return;
    const unknown = [];
    for (const commitOid of reported.commitOids) {
        const kind = await reportedCommitKind(context, reported.repositoryId, commitOid);
        if (kind === "missing" || kind === "not-a-commit")
            unknown.push(`commit-unknown:${commitOid}`);
    }
    if (unknown.length > 0) {
        rejectWith(unknown, "$request.report.content.repositoryChange.commits");
    }
}
/**
 * 结果落账之后，把上报的提交各记成一条受管证据（ADR-0028 决定 4）：Controller 被回调唤醒时证据已经在，
 * 不必再导出 diff、预览、应用。记不下来不影响已经落账的结果——那个提交在评审单元里显示为未核实，
 * Controller 照旧可以自己登记；只有取消原样抛出。一条记不下来（含等不到锁）不让后面的提交也不记（L08 D1）。
 * 同一个提交重放时是 already-recorded。每一条都在证据工具的 apply 与 recover 拿的那把 `evidence-publication`
 * 锁里记（ADR-0033；这时只持有共享的操作作用域，与工具同一个嵌套次序），recover 不会接过一次还在跑的记录。
 * 返回每个上报的提交落到了哪一类（`CommitRecording`；测试结果为 null）：有新登记的话事件流比导入那次提交
 * 多走了几格。
 */
async function recordReportedCommitEvidence(context, result) {
    const reported = reportedCommitsOf(result);
    if (reported === null)
        return null;
    const { clock, signal, writer } = context.execution;
    const counts = { recorded: 0, alreadyRecorded: 0, unobserved: 0, blocked: 0, failed: 0 };
    for (const commitOid of reported.commitOids.slice(0, AUTO_COMMIT_EVIDENCE_MAXIMUM)) {
        try {
            const recording = await withWorkspaceLock(context.workspaceRoot, "evidence-publication", () => recordManagedCommitEvidence(context.workspaceRoot, result.demandId, { repositoryId: reported.repositoryId, commitOid }, {
                ...(clock === undefined ? {} : { clock }),
                ...(signal === undefined ? {} : { signal }),
                writer: writer ?? null,
            }), signalOptions(signal));
            counts[COMMIT_RECORDING_COUNT[recording.status]] += 1;
        }
        catch (error) {
            if (signal?.aborted === true)
                throw error;
            counts.failed += 1;
        }
    }
    const tried = Object.values(counts).reduce((sum, count) => sum + count, 0);
    return Object.freeze({ ...counts, skipped: reported.commitOids.length - tried });
}
/**
 * 导入落账之后的收尾：上报的提交记成证据，计数交给结果；又登记了证据就重读当前聚合，让 `next` 与磁盘上的评审
 * 快照对得上（回执仍是导入那次提交的）；回调许可一经签发（含重放），prompt 就以文件落在 Demand 根下，目标侧助手按
 * `promptRef` 读取并核对摘要（K6）。
 */
async function settleImport(context, outcome, aggregate) {
    const commitRecording = await recordReportedCommitEvidence(context, outcome.result);
    const appended = (commitRecording?.recorded ?? 0) > 0;
    const current = appended ? ((await context.events.current()) ?? aggregate) : aggregate;
    await materializeDeliveryPermitPrompt(context.authority.demandRoot, "callback", outcome.callback.callbackId, outcome.callback.portablePrompt, signalOptions(context.execution.signal));
    return { aggregate: current, outcome: Object.freeze({ ...outcome, commitRecording }) };
}
/** 落地记录比导入还晚（两个进程的钟不一致）时区间不成立，按读不全处理。 */
function intervalHolds(from, until) {
    return Date.parse(from) <= Date.parse(until);
}
/**
 * 这份投递的落地记录：结果绑定的那次结局（按 outcomeDigest 认出）点名的 hook 记录。结局没有点名（落地由发送返回或
 * Agent 的陈述证明）为 `absent`，点名的记录读不到为 `unreadable`。越级观察与完成证据都从它找目标的会话（L08 DE1）。
 */
async function landingRecordOf(context, deliveryId, result) {
    const outcomes = await context.events.deliveryOutcomes(deliveryId);
    const outcome = outcomes.find((entry) => entry.event.data.outcome.outcomeDigest === result.delivery.outcomeDigest);
    const hookRecordId = outcome?.event.data.outcome.evidence.hookRecordId ?? null;
    if (hookRecordId === null)
        return "absent";
    const read = await readHostHookObservationRecord(context.workspaceRoot, context.host.hostId, hookRecordId, signalOptions(context.execution.signal));
    return read === null ? "unreadable" : read.record;
}
/**
 * 目标完成证据读的会话（L08 DE1），与报告的那个会话是不是已经不是这个窗口的（E1a 的改正轮：别的会话从不替它确认
 * 完成）。这里只读事实——落地记录（没有或读不到时落地由发送返回或陈述证明）、窗口现在的绑定、需要时的清空链——
 * 读哪些会话、算不算换掉由 `targetCompletionSessions` 一处决定（改正轮第三步，评审 B 的 B3）。
 */
async function targetCompletionSources(context, delivery, result) {
    const since = result.report.reportedAt;
    const [landing, window] = await Promise.all([
        landingRecordOf(context, delivery.deliveryId, result),
        windowBindingOf(context, result.assignment.windowId),
    ]);
    const landingSessionId = typeof landing === "string" ? null : landing.sessionId;
    const ends = completionChainEnds(landingSessionId, window);
    const chain = ends === null
        ? null
        : await readClearedChainBack(context.workspaceRoot, context.host.hostId, ends.from, ends.to, context.execution.signal);
    const { sessions, sessionReplaced } = targetCompletionSessions({
        landingSessionId,
        window,
        deliveryBindingId: delivery.bindingId,
        chain,
    });
    const records = (await Promise.all(sessions.map((id) => sessionRecords(context, id, since)))).flat();
    return Object.freeze({ records, sessionReplaced });
}
/**
 * 导入这一刻的越级观察（open-items H13，1.4 第 4 段）：从这份投递的落地记录到现在，目标会话里提交过的
 * prompt 归成三类计数。起点取结局事件点名的落地记录——没有落地记录（落地由发送返回或 Agent 的陈述证明）
 * 就报未观察，不假装是零条。观察只是旁证：任何读取问题都落成 `unobserved`，绝不让导入失败；只有取消上抛。
 */
async function observeTargetSessionPrompts(context, deliveryId, result) {
    const until = result.report.reportedAt;
    const signal = signalOptions(context.execution.signal);
    const { workspaceRoot, host } = context;
    try {
        const landing = await landingRecordOf(context, deliveryId, result);
        if (landing === "absent") {
            return unobservedTargetSessionPrompts("landing-record-absent", until);
        }
        if (landing === "unreadable") {
            return unobservedTargetSessionPrompts("landing-record-unreadable", until);
        }
        const hookRecordId = landing.recordId;
        const from = landing.recordedAt;
        const inventory = await readHostHookObservations(workspaceRoot, host.hostId, {
            sessionId: landing.sessionId,
            event: "user-prompt-submit",
            since: from,
            limit: HOST_HOOK_RECORDS_MAXIMUM,
        }, signal);
        if (!inventory.complete || inventory.unreadable > 0 || !intervalHolds(from, until)) {
            return unobservedTargetSessionPrompts("records-unavailable", until);
        }
        const nudges = await listHelperNudgeRecords(workspaceRoot, host.hostId, signal.signal);
        return classifyTargetSessionPrompts({
            from,
            until,
            records: inventory.records.filter((record) => record.recordId !== hookRecordId),
            nudgeDigests: new Set(nudges
                .filter((nudge) => nudge.windowId === result.assignment.windowId)
                .map((nudge) => nudge.textDigest)),
        });
    }
    catch (error) {
        if (context.execution.signal?.aborted === true)
            throw error;
        if (error instanceof OperationAbortedError)
            throw error;
        return unobservedTargetSessionPrompts("records-unavailable", until);
    }
}
async function replayImport(context, event) {
    const window = await loadWindow(context, event.data.callback.controllerWindowId);
    if (window.binding.bindingId !== event.data.callback.bindingId) {
        fail("precondition-failed", "binding-changed", "$request.idempotencyKey");
    }
    await releaseFence(context, event.data.result.assignment.windowId, event.data.result.delivery.fence);
    return Object.freeze({
        result: event.data.result,
        callback: event.data.callback,
        window,
        commitRecording: null,
    });
}
async function decideImport(context, input, binding) {
    const target = deliveryTargetOf(context, input.deliveryId);
    if (input.supersedes === undefined) {
        if (!IMPORTABLE_PHASES.includes(target.phase)) {
            rejectWith([`target-phase:${target.phase}`], "$request.deliveryId");
        }
    }
    else {
        const blockers = deriveSupersedeBlockers(target, input.supersedes);
        if (blockers.length > 0)
            rejectWith(blockers, "$request.supersedes");
    }
    if (target.currentDelivery.hostId !== context.host.hostId) {
        fail("precondition-failed", "delivery-host", "$request.deliveryId");
    }
    if (target.currentDelivery.fence.claimDigest !== input.claimDigest) {
        await assertEarlierGenerationFence(context, input);
    }
    const privacyRules = derivePrivacyRules(reportTexts(input.report.content));
    if (privacyRules.length > 0) {
        rejectWith(privacyRules.map((rule) => `privacy:${rule}`), "$request.report");
    }
    const envelope = await loadEnvelope(context, input.deliveryId);
    if (envelope.workType !== input.report.workType) {
        fail("precondition-failed", "work-type", "$request.report.workType");
    }
    const taskPackage = await loadTaskPackage(context, envelope.target.taskPackageId);
    const evidenceResolution = await resolveEvidence(context, input.report.content);
    const testSources = await testResultSources(context, taskPackage, input.supersedes);
    const result = buildResult(input, target, envelope, taskPackage, context.execution, testSources);
    assertWorktreeBranch(context, result);
    await assertReportedCommitsKnown(context, result);
    const now = nowFrom(context.execution);
    const issued = await issueCallback(context, result, taskPackage, binding.expectedStreamRevision + 1, now);
    const sessionPrompts = await observeTargetSessionPrompts(context, envelope.deliveryId, result);
    const command = Object.freeze({
        commandType: "result.record-target-result",
        commandVersion: 1,
        result,
        callback: issued.callback,
        evidenceResolution,
        sessionPrompts,
    });
    return {
        command,
        pending: { result, callback: issued.callback, window: issued.window, envelope },
    };
}
function importBody({ result, callback, window, commitRecording }) {
    return {
        result,
        commitRecording,
        callback: {
            callbackId: callback.callbackId,
            permit: {
                prompt: callback.portablePrompt,
                promptRef: deliveryPermitPromptRef(result.demandId, "callback", callback.callbackId),
                promptDigest: callback.promptDigest,
                hostAction: {
                    effect: "send-prompt-to-window",
                    hostId: window.binding.hostId,
                    windowId: window.binding.windowId,
                    displayTitle: window.intent.displayTitle,
                    bindingId: callback.bindingId,
                    handleDigest: window.handleDigest,
                    transport: window.transport,
                    desktopSessionId: window.desktopSessionId,
                },
                generation: callback.generation,
                issuedAt: callback.issuedAt,
            },
        },
    };
}
/** `wakeflow_import_target_result` 的规格；登记在本切片的 `tool.ts`。 */
export const IMPORT_TARGET_RESULT_SPEC = {
    kind: "WakeflowTargetResultImportResult",
    schemaVersion: WAKEFLOW_RESULT_REVIEW_PUBLIC_SCHEMA_VERSION,
    eventTypes: ["result.target-result-recorded"],
    input: (request) => request,
    decide: decideImport,
    committed: async (context, { result, callback, window, envelope }) => {
        await releaseFence(context, envelope.route.windowId, result.delivery.fence);
        return Object.freeze({ result, callback, window, commitRecording: null });
    },
    replay: (context, _input, _commit, event) => replayImport(context, event),
    settle: settleImport,
    body: importBody,
};
function targetPhaseLabel(target) {
    return target.status === "reported" ? "reported" : target.phase;
}
const RESUMABLE_PHASES = Object.freeze({
    "review-blocked": "review-blocked",
    "test-review-blocked": "review-blocked",
    escalated: "escalated",
    "test-escalated": "escalated",
    // 使用者对合同替换答了照旧（1.4.11 B4）：同一份结果带 decision-recorded 再评；合同被换掉的那一代已收尾，不在这里。
    "test-harness-defect": "escalated",
});
function reviewUnitOf(history, target) {
    if (target.status === "awaiting-result")
        return null;
    const aggregateTarget = history.aggregate.state.targetTasks.find((entry) => entry.targetTaskId === target.targetTaskId);
    if (aggregateTarget === undefined)
        fail("unexpected", "target-missing", "$request");
    if (target.status === "reported") {
        return Object.freeze({
            status: "reported",
            target,
            aggregateTarget,
            currentDecision: null,
            currentDecisionSourceEvent: null,
            reviewUnitDigest: target.reviewUnitDigest,
            escalationEventId: null,
            escalationAnswered: false,
        });
    }
    const status = RESUMABLE_PHASES[target.phase];
    if (status === undefined)
        return null;
    const escalationEventId = findReviewEscalationEventId(history.escalations.map((entry) => ({
        eventId: entry.sourceEvent.eventId,
        source: entry.escalation.source,
    })), target.reviewDecision);
    const reviewUnitDigest = computeReportedReviewUnitDigest(target.targetTaskId, target.taskPackageSourceEvent, target.taskPackage, target.targetResultSourceEvent, target.targetResult, [
        ...target.priorReviewHistory,
        { sourceEvent: target.reviewDecisionSourceEvent, decision: target.reviewDecision },
    ], target.supersededResults ?? []);
    return Object.freeze({
        status,
        target,
        aggregateTarget,
        currentDecision: target.reviewDecision,
        currentDecisionSourceEvent: target.reviewDecisionSourceEvent,
        reviewUnitDigest,
        escalationEventId,
        escalationAnswered: escalationEventId !== null &&
            history.decisionRecords.some((entry) => entry.decision.escalationEventId === escalationEventId),
    });
}
/** 完成证据来自投递落地的目标会话（L08 DE1），回调落地来自 Controller 窗口会话；都按记录时间过滤。 */
async function loadReviewEvidence(context, unit) {
    const result = unit.target.targetResult;
    const aggregateTarget = unit.aggregateTarget;
    if (!("currentDelivery" in aggregateTarget) ||
        !("targetResult" in aggregateTarget.currentDelivery)) {
        fail("unexpected", "result-missing", "$request");
    }
    const callback = aggregateTarget.currentDelivery.targetResult.callback;
    const [completion, callbackRecords] = await Promise.all([
        targetCompletionSources(context, aggregateTarget.currentDelivery, result),
        windowRecords(context, callback.controllerWindowId, callback.issuedAt),
    ]);
    return Object.freeze({
        targetCompletion: deriveTargetCompletion(completion.records, result.report.reportedAt, completion.sessionReplaced),
        completionQuiet: deriveCompletionQuiet(completion.records, result.report.reportedAt, nowFrom(context.execution)),
        callbackLanding: deriveCallbackLanding(callbackRecords, { promptDigest: callback.promptDigest, permitId: callback.callbackId }, callback.issuedAt),
        callbackRecords,
    });
}
function testUnitView(history, unit, evidence) {
    const { target, aggregateTarget } = unit;
    if (target.taskPackage.workType !== "test" ||
        target.targetResult.workType !== "test" ||
        aggregateTarget.workType !== "test" ||
        !("testAttempts" in aggregateTarget)) {
        return null;
    }
    const result = target.targetResult;
    const { steps, priorAttempts, workSet } = demandTestStepViews(history, target.taskPackage, result);
    const previous = priorAttempts.find((entry) => entry.attemptOrdinal === result.testExecution.ordinal - 1);
    return Object.freeze({
        taskPackage: target.taskPackage,
        steps,
        admission: Object.freeze({
            outcome: result.report.outcome,
            targetCompletion: evidence.targetCompletion,
            steps,
            attemptStepIds: workSet,
            completionQuiet: evidence.completionQuiet,
            attemptCount: aggregateTarget.testAttempts.length,
            maxAttempts: target.taskPackage.testContract.maxAttempts,
            previouslyFlakyStepIds: Object.freeze((previous?.steps ?? [])
                .filter((step) => step.failure?.classification === "flaky")
                .map((step) => step.stepId)),
            resumed: unit.status === "review-blocked" ||
                (unit.status === "escalated" && unit.escalationAnswered),
        }),
        // 这次尝试的工作集（1.4.12 E1）：null 为整份合同，工作集是真子集时列出它——重跑的范围，或替换合同首次尝试里
        // 没被沿用的步骤。
        attemptScope: Object.freeze({ ordinal: result.testExecution.ordinal, stepIds: workSet }),
    });
}
/**
 * 评审单元里的一份决定。检查与续接整份带出（检查上的 `anchorIds` / `stepIds` / `establishedBy`、续接里的
 * `userAnswer` 随之带出）；`waitingOn` 与 `delegatedItems` 写了才有（1.4.8）——接手的 Controller 会话从
 * `currentDecision.decision.waitingOn.question` 读到使用者被问了什么。
 */
function decisionSummary(decision) {
    const shared = {
        targetReviewDecisionId: decision.targetReviewDecisionId,
        decisionDigest: decision.decisionDigest,
        decision: decision.decision,
        assessment: decision.assessment,
        independentChecks: decision.independentChecks,
        rationale: decision.rationale,
        blockingReasons: decision.blockingReasons,
        residualRisks: decision.residualRisks,
        resumption: decision.resumption,
        callbackLanding: decision.callbackLanding,
        targetCompletion: decision.targetCompletion,
        decidedAt: decision.decidedAt,
        ...(decision.waitingOn === undefined ? {} : { waitingOn: decision.waitingOn }),
    };
    return decision.kind === "WakeflowControllerImplementationReviewDecision"
        ? {
            workType: "implementation",
            ...shared,
            escalation: decision.escalation,
            ...(decision.delegatedItems === undefined
                ? {}
                : { delegatedItems: decision.delegatedItems }),
        }
        : {
            workType: "test",
            ...shared,
            stepIds: decision.stepIds,
            escalation: decision.escalation,
        };
}
function resumptionBasisView(unit) {
    if (unit.status === "reported")
        return null;
    if (unit.status === "review-blocked")
        return { kind: "condition-cleared" };
    if (unit.escalationEventId === null)
        fail("unexpected", "escalation-missing", "$request");
    return {
        kind: "decision-recorded",
        escalationEventId: unit.escalationEventId,
        answered: unit.escalationAnswered,
    };
}
/**
 * 允许的决定（§13.87 D6）：分类到决定的机器规则；升级尚未被用户回答时任何决定都不能记录，
 * 集合为空，`resumptionBasis.answered` 说明原因。另一个目标的升级还在等回答时第二次升级会被拒
 * （`decision-rejected`），集合里不再有它（1.4.12 批 N2）；评审单元的摘要不含这个集合。
 */
function allowedDecisionsFor(unit, testView, targetCompletion, resumptionBasis, managedEvidenceIds, escalationWaiting) {
    if (resumptionBasis?.kind === "decision-recorded" && !resumptionBasis.answered) {
        return Object.freeze([]);
    }
    const offered = (decisions) => escalationWaiting
        ? Object.freeze(decisions.filter((decision) => decision !== "escalate"))
        : decisions;
    return testView === null
        ? offered(deriveImplementationAllowedDecisions(implementationAdmissionView(unit, targetCompletion, managedEvidenceIds)))
        : offered(deriveTestAllowedDecisions(testView.admission));
}
/** 本 Demand 已登记的托管证据 id：needs-review 结果的 accept 只能绑定它们（§13.121 D7）。 */
function managedEvidenceIdsOf(context) {
    return Object.freeze((context.authority.loaded.aggregate.state.managedEvidence ?? []).map((entry) => entry.evidenceId));
}
/** 评审单元里每个提交列出的改动路径条数上限；全量在那条证据的清单里。 */
const REPORTED_COMMIT_VIEW_PATHS_MAXIMUM = 50;
/** 一条提交类证据登记的提交与观察；清单读不出来（非取消）当作没有这条。 */
async function recordedCommitSource(context, evidenceId, repositoryId) {
    try {
        const { manifest } = await loadManagedEvidenceRecord(context.authority.demandRoot, evidenceId, signalOptions(context.execution.signal));
        const { source } = manifest;
        if (source.kind !== "commit" || source.repositoryId !== repositoryId)
            return null;
        return [source.commitOid, { evidenceId, observation: source.observation ?? null }];
    }
    catch (error) {
        if (!(error instanceof ManagedEvidenceRecordReaderError))
            throw error;
        return null;
    }
}
/**
 * 上报提交的核实情况（ADR-0028 决定 5）：逐个对上本 Demand 已登记的提交类证据。带着 Wakeflow 自己
 * 观察结果的那条算已核实，评审时可以直接引用它的证据 id；没有对上的提交照旧由 Controller 自己核对。
 * 同一个提交有两条证据时取带观察的那条。结果没有上报提交时返回 null，单元里不出现这一项。
 */
async function reportedCommitViews(context, result) {
    const reported = reportedCommitsOf(result);
    if (reported === null || reported.commitOids.length === 0)
        return null;
    const recorded = new Map();
    for (const entry of context.authority.loaded.aggregate.state.managedEvidence ?? []) {
        if (entry.kind !== "commit")
            continue;
        const found = await recordedCommitSource(context, entry.evidenceId, reported.repositoryId);
        if (found === null)
            continue;
        const [commitOid, source] = found;
        if (recorded.get(commitOid)?.observation == null)
            recorded.set(commitOid, source);
    }
    return Object.freeze(reported.commitOids.map((commitOid) => {
        const source = recorded.get(commitOid);
        const observation = source?.observation ?? null;
        return Object.freeze({
            commitOid,
            verified: observation !== null,
            evidenceId: source?.evidenceId ?? null,
            changedPathCount: observation?.changedPathCount ?? null,
            changedPaths: (observation?.changedPaths ?? []).slice(0, REPORTED_COMMIT_VIEW_PATHS_MAXIMUM),
            patchBytes: observation?.patch.bytes ?? null,
        });
    }));
}
function implementationAdmissionView(unit, targetCompletion, managedEvidenceIds) {
    const { aggregateTarget } = unit;
    return {
        outcome: unit.target.outcome,
        targetCompletion,
        acceptanceAnchorIds: unit.target.taskPackage.acceptanceAnchors.map((anchor) => anchor.anchorId),
        managedEvidenceIds,
        // 刹车看聚合里的累计 rework 次数；用户已回答的 escalate 恢复放行一次（W21 修法 B）。
        reworkCount: aggregateTarget.workType === "test" ? 0 : (aggregateTarget.reworkCount ?? 0),
        escalationAnswered: unit.status === "escalated" && unit.escalationAnswered,
    };
}
/** H13：导入那一刻的越级观察随结果事件落盘，评审单元原样带出；1.4 之前的结果没有，为 null。 */
function sessionPromptsOf(history, targetResultId) {
    const source = history.targetResults.find((entry) => entry.result.targetResultId === targetResultId);
    return source?.sessionPrompts ?? null;
}
/** 组装评审投影；结果准入由登记它的读外壳做（`tool.ts`）。 */
async function inspectReview(context, request) {
    const history = await context.events.history();
    const snapshot = buildDemandResultReviewSnapshotFromHistory(history);
    if (snapshot.demand.lifecycle !== "active") {
        fail("precondition-failed", `lifecycle-${snapshot.demand.lifecycle}`, "$request.demandId");
    }
    const target = snapshot.targets.find((entry) => entry.targetTaskId === request.targetTaskId);
    if (target === undefined)
        fail("not-found", "target-unknown", "$request.targetTaskId");
    const unit = reviewUnitOf(history, target);
    if (unit === null)
        rejectWith([`target-phase:${targetPhaseLabel(target)}`], "$request.targetTaskId");
    const evidence = await loadReviewEvidence(context, unit);
    const aggregateTarget = unit.aggregateTarget;
    if (!("currentDelivery" in aggregateTarget) ||
        !("targetResult" in aggregateTarget.currentDelivery)) {
        fail("unexpected", "result-missing", "$request");
    }
    if (!("outcome" in aggregateTarget.currentDelivery)) {
        fail("unexpected", "outcome-missing", "$request");
    }
    // ADR-0020 决定 2：落地证据的等级来自事件流派生的结局摘要，持久化的 TargetResult 不带它。
    const deliveryEvidenceKind = aggregateTarget.currentDelivery.outcome.evidenceKind;
    const callback = aggregateTarget.currentDelivery.targetResult.callback;
    const callbackStatus = deriveTargetResultCallbackStatus({
        issuedAt: callback.issuedAt,
        promptDigest: callback.promptDigest,
        callbackId: callback.callbackId,
        landingRecords: evidence.callbackRecords,
        acknowledged: unit.currentDecision !== null,
        now: nowFrom(context.execution),
        // 回调的静默阈值就是投递落地的那一个（S5）。
        silenceMilliseconds: DELIVERY_LANDING_SILENCE_MILLISECONDS,
    });
    const testView = testUnitView(history, unit, evidence);
    const resumptionBasis = resumptionBasisView(unit);
    const reportedCommits = await reportedCommitViews(context, unit.target.targetResult);
    const sessionPrompts = sessionPromptsOf(history, unit.target.targetResult.targetResultId);
    // K5：Controller 规划时自己写过任务包，复审时常常只需要锚点；summary 把整个包换成身份、目标与锚点。
    const detail = request.detail ?? "full";
    return {
        kind: "WakeflowTargetResultReviewInspectionResult",
        schemaVersion: WAKEFLOW_RESULT_REVIEW_PUBLIC_SCHEMA_VERSION,
        tool: INSPECT_TARGET_RESULT_REVIEW_CONTRACT.name,
        status: "current",
        detail,
        demand: snapshot.demand,
        eventStream: snapshot.eventStream,
        snapshotDigest: snapshot.snapshotDigest,
        reviewUnit: {
            status: unit.status,
            workType: unit.target.taskPackage.workType,
            targetTaskId: unit.target.targetTaskId,
            outcome: unit.target.outcome,
            taskPackageSourceEvent: unit.target.taskPackageSourceEvent,
            taskPackage: detail === "summary"
                ? summarizeReviewTaskPackage(unit.target.taskPackage)
                : unit.target.taskPackage,
            targetResultSourceEvent: unit.target.targetResultSourceEvent,
            // ADR-0020 决定 2：评审者要看见落地证据是宿主观察还是 Agent 自述。持久化的 TargetResult 不带它，
            // 证据等级来自事件流派生的结局摘要。
            targetResult: {
                ...unit.target.targetResult,
                delivery: {
                    ...unit.target.targetResult.delivery,
                    evidenceKind: deliveryEvidenceKind,
                },
            },
            priorReviewHistory: unit.target.priorReviewHistory.map((entry) => ({
                sourceEvent: entry.sourceEvent,
                decision: decisionSummary(entry.decision),
            })),
            ...(unit.target.supersededResults === undefined
                ? {}
                : { supersededResults: unit.target.supersededResults }),
            ...(reportedCommits === null ? {} : { reportedCommits }),
            ...(sessionPrompts === null ? {} : { sessionPrompts }),
            reviewUnitDigest: unit.reviewUnitDigest,
            currentDecision: unit.currentDecision === null || unit.currentDecisionSourceEvent === null
                ? null
                : {
                    sourceEvent: unit.currentDecisionSourceEvent,
                    decision: decisionSummary(unit.currentDecision),
                },
            resumptionBasis,
            callback: {
                // 重发一条静默的回调要用它的投递标识；此前单元里没有，Controller 只能去翻许可目录（1.3.0 终验）。
                callbackId: callback.callbackId,
                status: callbackStatus.status,
                generation: callback.generation,
                issuedAt: callback.issuedAt,
                landedRecordId: callbackStatus.landedRecordId,
            },
            targetCompletion: evidence.targetCompletion,
            allowedDecisions: allowedDecisionsFor(unit, testView, evidence.targetCompletion, resumptionBasis, managedEvidenceIdsOf(context), history.aggregate.state.awaitingDecision !== undefined),
            testSteps: testView === null ? null : testView.steps,
            attemptScope: testView === null ? null : testView.attemptScope,
        },
    };
}
/** summary 档的任务包：身份、目标、锚点（id 与 claim）与测试合同的步骤 id；复审所需的引用都在，正文不重发。 */
function summarizeReviewTaskPackage(taskPackage) {
    return Object.freeze({
        detail: "summary",
        taskPackageId: taskPackage.taskPackageId,
        workType: taskPackage.workType,
        objective: taskPackage.objective,
        acceptanceAnchors: taskPackage.acceptanceAnchors.map((anchor) => Object.freeze({ anchorId: anchor.anchorId, claim: anchor.claim })),
        testStepIds: taskPackage.workType === "test"
            ? taskPackage.testContract.steps.map((step) => step.stepId)
            : null,
    });
}
/** `wakeflow_inspect_target_result_review` 的读规格；登记在本切片的 `tool.ts`。 */
export const INSPECT_TARGET_RESULT_REVIEW_SPEC = {
    open: openInspectionContext,
    close: (context) => closeDemandToolAuthority(context.authority),
    privateValues: (context) => [context.authority.ledgerRoot.absolutePath],
    body: inspectReview,
};
async function loadDecisionSources(context, request, workType) {
    const history = await context.events.history();
    // ADR-0029 决定 3：决定只凭评审单元摘要把关。整条 Demand 的快照摘要随任何一次追加而变（记一条证据、
    // 别的目标的进展），不再要求它与检查时相同；其余条件都按落账这一刻的状态重新算。
    const snapshot = buildDemandResultReviewSnapshotFromHistory(history);
    if (snapshot.demand.lifecycle !== "active") {
        fail("precondition-failed", `lifecycle-${snapshot.demand.lifecycle}`, "$request.demandId");
    }
    const target = snapshot.targets.find((entry) => entry.status !== "awaiting-result" &&
        entry.targetResult.targetResultId === request.targetResultId);
    if (target === undefined)
        fail("not-found", "result-unknown", "$request.targetResultId");
    const unit = reviewUnitOf(history, target);
    if (unit === null)
        rejectWith([`target-phase:${targetPhaseLabel(target)}`], "$request.targetResultId");
    if (unit.target.taskPackage.workType !== workType) {
        fail("precondition-failed", "work-type", "$request.targetResultId");
    }
    if (unit.reviewUnitDigest !== request.reviewUnitDigest) {
        fail("precondition-failed", "review-unit-stale", "$request.reviewUnitDigest");
    }
    const resumptionBlockers = deriveResumptionBlockers(resumptionSource(unit), request.resumption, request.decision);
    if (resumptionBlockers.length > 0)
        rejectWith(resumptionBlockers, "$request.resumption");
    const evidence = await loadReviewEvidence(context, unit);
    return Object.freeze({ history, unit, evidence, snapshotDigest: snapshot.snapshotDigest });
}
function resumptionSource(unit) {
    return Object.freeze({
        status: unit.status,
        currentDecisionId: unit.currentDecision?.targetReviewDecisionId ?? null,
        escalationEventId: unit.escalationEventId,
        escalationAnswered: unit.escalationAnswered,
        waitingOnUser: unit.currentDecision?.waitingOn?.party === "user",
    });
}
function reviewedOf(sources, request) {
    const { target } = sources.unit;
    return Object.freeze({
        snapshotDigest: sources.snapshotDigest,
        reviewUnitDigest: request.reviewUnitDigest,
        stateDigest: sources.history.aggregate.stateDigest,
        streamRevision: sources.history.aggregate.streamRevision,
        taskPackageId: target.taskPackage.taskPackageId,
        taskPackageDigest: target.targetResult.taskPackage.digest,
        targetResultId: target.targetResult.targetResultId,
        targetResultDigest: target.targetResult.resultDigest,
        targetResultOutcome: target.targetResult.report.outcome,
        targetResultReportedAt: target.targetResult.report.reportedAt,
    });
}
function decisionOptions(options) {
    return {
        ...(options.clock === undefined ? {} : { clock: options.clock }),
        ...(options.uuidFactory === undefined ? {} : { uuidFactory: options.uuidFactory }),
    };
}
function assertControllerAuthority(context, sources) {
    const programId = sources.unit.target.taskPackage.programId;
    if (context.authority.config.model.program.programId !== programId ||
        context.authority.loaded.identity.programId !== programId) {
        fail("precondition-failed", "controller-authority", "$request.demandId");
    }
}
/** 依据的写法：交出去的条目照写 `cd-N`，使用者的回答（不论走哪条路）写一次 `user-answer`。 */
function groundCodes(grounds) {
    const items = grounds.flatMap((ground) => ground.kind === "delegated-item" ? [ground.itemId] : []);
    return Object.freeze(grounds.some((ground) => ground.kind === "user-answer") ? [...items, "user-answer"] : items);
}
/**
 * 一次接受在记录里留下的：判断函数在这条 Demand 的历史上算，`pending` 是正在落账的决定（落账之前算，函数要是
 * 出了毛病，这次接受以 `unexpected` 被拒、什么都没写，重试是安全的），`recorded` 是幂等重放的那份（只看到它为止
 * 记下的）。第一、二种对这个结果的每个单元都提：这是给 Controller 的、关于它自己这次接受的反馈。
 */
function acceptanceOf(context, history, decision, disposition) {
    if (decision.decision !== "accept")
        return null;
    const judgment = judgeDemand(demandJudgmentRecordsOf(history, disposition === "pending" ? { pending: decision } : { upTo: decision.targetReviewDecisionId }));
    const target = judgment.targets.find((entry) => entry.targetTaskId === decision.targetTaskId);
    const rendered = renderDemandAttention({
        items: target?.attention ?? [],
        language: context.authority.config.model.presentation.language,
        scope: "decision",
        acceptsBeforeJudgmentFacts: target?.acceptedKnowingFacts === false ? 1 : 0,
    });
    const attention = Object.freeze({
        summary: rendered.summary,
        lines: rendered.lines,
        omitted: rendered.omitted,
    });
    const units = target?.units ?? [];
    if (decision.kind === "WakeflowControllerTestReviewDecision") {
        return Object.freeze({
            steps: Object.freeze(units.map((unit) => Object.freeze({
                stepId: unit.unitId,
                criterion: unit.criterion,
                conclusion: unit.conclusion,
                basis: unit.basis,
            }))),
            attention,
        });
    }
    return Object.freeze({
        anchors: Object.freeze(units.map((unit) => Object.freeze({
            anchorId: unit.unitId,
            criterion: unit.criterion,
            conclusion: unit.conclusion,
            basis: unit.basis,
            grounds: groundCodes(unit.grounds),
        }))),
        attention,
    });
}
function decisionOutcome(decision, commit, acceptance, targetCompletion) {
    let escalationEventId = null;
    let productDefectRemediationId = null;
    for (const stored of commit.events.slice(1)) {
        const event = upcastDemandEventSourcingStoredEvent(stored);
        if (event.eventType === "lifecycle.demand-escalated")
            escalationEventId = event.eventId;
        if (event.eventType === "review.product-defect-remediation-authorized") {
            productDefectRemediationId = event.data.authorization.productDefectRemediationId;
        }
    }
    return Object.freeze({
        decision,
        attached: Object.freeze({ escalationEventId, productDefectRemediationId }),
        acceptance,
        targetCompletion,
    });
}
/**
 * 重放一份决定：提交以决定事件开头由外壳核对过，决定的种类还要是这个工具的。重放的是接受时，再读一次历史、
 * 只看到这份决定为止，交回与当初同样的 `acceptance`。
 */
async function replayDecision(context, commit, event, kind) {
    const decision = event.data.decision;
    if (decision.kind !== kind) {
        fail("precondition-failed", "commit-kind", "$request.idempotencyKey");
    }
    const acceptance = decision.decision === "accept"
        ? acceptanceOf(context, await context.events.history(), decision, "recorded")
        : null;
    const stored = decision.targetCompletion === null ? "pending" : "confirmed";
    return decisionOutcome(decision, commit, acceptance, stored);
}
function decisionReceipt(outcome) {
    const decision = outcome.decision;
    return {
        targetReviewDecisionId: decision.targetReviewDecisionId,
        decisionDigest: decision.decisionDigest,
        decision: decision.decision,
        decidedAt: decision.decidedAt,
        callbackLanding: decision.callbackLanding === null ? "unlanded" : "landed",
        targetCompletion: outcome.targetCompletion,
    };
}
function aggregateTargetOf(aggregate, targetTaskId) {
    const target = aggregate.state.targetTasks.find((entry) => entry.targetTaskId === targetTaskId);
    if (target === undefined)
        fail("unexpected", "target-missing", "$result");
    return target;
}
// ---- implementation decision ------------------------------------------------------
/**
 * `delegatedItems` 点名的条目必须在 Demand 源需求的那一节里（1.4.8）。请求没带这个成员时什么都不读；
 * 带了才去账本读已核对的需求正文。记录或成员与谱系对不上的三种拒绝由读取器给出，位置是这个成员；别的
 * 读取失败（记录不在、读不出）是存下来的那份记录的前置条件，原因固定为 `record`。
 */
async function delegatedItemBlockers(context, request) {
    if (request.delegatedItems === undefined)
        return [];
    let known;
    try {
        const items = await readDemandDelegatedItems(context.authority.ledgerRoot, context.authority.loaded, "$request.delegatedItems", context.execution.signal);
        known = items.map((item) => item.itemId);
    }
    catch (error) {
        failRecord(error, "$request.delegatedItems");
    }
    return deriveDelegatedItemBlockers(known, request.delegatedItems);
}
async function decideImplementation(context, request) {
    const sources = await loadDecisionSources(context, request, "implementation");
    assertControllerAuthority(context, sources);
    // 记录时未给绑定就是 null（缺失）；undefined 只留给允许集推导（§13.121 D7）。
    const blockers = [
        ...deriveImplementationDecisionBlockers(request.decision, implementationAdmissionView(sources.unit, sources.evidence.targetCompletion, managedEvidenceIdsOf(context)), request.independentChecks, request.anchorEvidence ?? null),
        ...(await delegatedItemBlockers(context, request)),
    ];
    // Controller 自己的决定文本也不能把凭据写进事件流（复审 G3）；只拒凭证类命中，与归档扫描同一策略。
    const credentialBlockers = deriveCredentialBlockers(stringLeavesOf(request));
    if (blockers.length > 0 || credentialBlockers.length > 0) {
        rejectWith([...blockers, ...credentialBlockers], "$request.decision");
    }
    let decision;
    try {
        decision = createControllerImplementationReviewDecision({
            programId: sources.unit.target.taskPackage.programId,
            demandId: request.demandId,
            targetTaskId: sources.unit.target.targetTaskId,
            controllerWindowId: demandPodScope(context).controllerWindow.windowId,
            reviewed: reviewedOf(sources, request),
            decision: request.decision,
            assessment: request.assessment,
            independentChecks: request.independentChecks,
            rationale: request.rationale,
            blockingReasons: request.blockingReasons,
            residualRisks: request.residualRisks,
            escalation: request.escalation ?? null,
            resumption: request.resumption ?? null,
            callbackLanding: sources.evidence.callbackLanding,
            targetCompletion: sources.evidence.targetCompletion.status === "confirmed"
                ? {
                    recordId: sources.evidence.targetCompletion.recordId,
                    event: sources.evidence.targetCompletion.event,
                    observedAt: sources.evidence.targetCompletion.observedAt,
                }
                : null,
            anchorEvidence: request.anchorEvidence ?? null,
            // 1.4.8 的可选成员：请求没带就不交给记录，记录里也就没有这个键。
            ...(request.waitingOn === undefined ? {} : { waitingOn: request.waitingOn }),
            ...(request.delegatedItems === undefined ? {} : { delegatedItems: request.delegatedItems }),
        }, decisionOptions(context.execution));
    }
    catch (error) {
        failDecision(error, IMPLEMENTATION_DECISION_MEMBERS);
    }
    const command = Object.freeze({
        commandType: "review.decide-target-result",
        commandVersion: 1,
        decision,
    });
    const pending = {
        decision,
        acceptance: acceptanceOf(context, sources.history, decision, "pending"),
        targetCompletion: sources.evidence.targetCompletion.status,
    };
    return { command, pending };
}
function implementationDecisionBody(outcome, aggregate) {
    const decision = outcome.decision;
    if (decision.kind !== "WakeflowControllerImplementationReviewDecision") {
        fail("unexpected", "decision-kind", "$result");
    }
    const target = aggregateTargetOf(aggregate, decision.targetTaskId);
    if (target.workType === "test")
        fail("unexpected", "target-kind", "$result");
    // 相位取自记录下的决定本身，重放时目标可能已前进（如返工投递已准备），当前相位不可用；
    // reworkCount 反映当前聚合状态。
    return {
        decision: decisionReceipt(outcome),
        target: {
            targetTaskId: target.targetTaskId,
            phase: implementationPhaseForDecision(decision.decision),
            reworkCount: target.reworkCount ?? 0,
        },
        attached: { escalationEventId: outcome.attached.escalationEventId },
        ...(outcome.acceptance === null ? {} : { acceptance: outcome.acceptance }),
    };
}
/** `wakeflow_record_implementation_review_decision` 的规格；登记在本切片的 `tool.ts`。 */
export const IMPLEMENTATION_REVIEW_DECISION_SPEC = {
    kind: "WakeflowImplementationReviewDecisionResult",
    schemaVersion: WAKEFLOW_RESULT_REVIEW_PUBLIC_SCHEMA_VERSION,
    eventTypes: ["review.target-result-decided"],
    input: (request) => request,
    decide: decideImplementation,
    committed: async (_context, pending, commit) => decisionOutcome(pending.decision, commit, pending.acceptance, pending.targetCompletion),
    replay: (context, _request, commit, event) => replayDecision(context, commit, event, "WakeflowControllerImplementationReviewDecision"),
    body: implementationDecisionBody,
};
// ---- test decision ------------------------------------------------------------------
function stepIdTuple(values) {
    if (values === undefined)
        return null;
    const [first, ...rest] = values;
    if (first === undefined)
        fail("invalid-request", "step-ids", "$request.stepIds");
    return Object.freeze([first, ...rest]);
}
/**
 * `escalate{product-defect}` 的缺陷修复授权：只取结果中的产品缺陷失败，基线取自测试任务包的
 * 实现基线，状态摘要是决定之后的聚合状态（§13.87 D5）。
 */
function remediationAuthorization(sources, decision, options) {
    if (decision.escalation?.classification !== "product-defect")
        return undefined;
    const { target } = sources.unit;
    if (target.taskPackage.workType !== "test" || target.targetResult.workType !== "test") {
        fail("unexpected", "work-type", "$request");
    }
    const decided = decideTargetResultReviewInDemandAggregateState(sources.history.aggregate.state, decision);
    // 授权身份从决定派生：同一决定永远得到同一授权与事件身份，也不消耗第二个 UUID。
    const authorizationUuidFactory = () => deriveUuidV4("product-defect-remediation", decision.targetReviewDecisionId);
    try {
        return createControllerProductDefectRemediationAuthorization({
            decision,
            routeSource: {
                reviewSnapshotDigest: decision.reviewed.snapshotDigest,
                stateDigest: computeDemandAggregateStateDigest(decided),
                streamRevision: parseDemandEventStreamRevision(decision.reviewed.streamRevision + 1),
            },
            testTaskPackage: {
                taskPackageId: target.taskPackage.taskPackageId,
                taskPackageDigest: target.targetResult.taskPackage.digest,
            },
            failedSteps: target.targetResult.report.steps
                .filter((step) => step.verdict === "fail" && step.failure?.classification === "product-defect")
                .map((step) => ({ stepId: step.stepId, observed: step.observed })),
            baselines: target.taskPackage.implementationBaselines,
        }, { ...decisionOptions(options), uuidFactory: authorizationUuidFactory });
    }
    catch (error) {
        // Wakeflow 从决定与存下的结果合成授权：坏了是记录的前置条件，不是请求字段。
        failRecord(error, "$request.targetResultId");
    }
}
/**
 * `escalate{harness-defect}` 的升级（1.4.11 B4）：Controller 写问题、证据与建议，两个选项由 Wakeflow 填，影响
 * 说明按工作区语言写。点名步骤一行一条 Test 自己的建议动作；照旧的那一项写明在使用者回答之后还能不能再跑——用的
 * 是同一张分类路由表在单元恢复之后的回答。别的分类原样交给记录。
 */
function escalationWithFixedOptions(context, request, testView) {
    const escalation = request.escalation;
    if (escalation?.classification !== "harness-defect" || escalation.userDecision === undefined) {
        return escalation;
    }
    const supplementByDigest = new Map((context.authority.loaded.aggregate.state.supplements ?? []).map((entry) => [entry.recordDigest, entry.requirementId]));
    const contractSteps = testView.taskPackage.testContract.steps;
    const namedSteps = (escalation.stepIds ?? []).map((stepId) => {
        const reference = contractSteps.find((step) => step.stepId === stepId)?.requirementRef;
        const view = testView.steps.find((step) => step.stepId === stepId);
        if (reference === undefined || view?.failure == null) {
            fail("unexpected", "harness-step", "$request.escalation.stepIds");
        }
        return {
            stepId,
            criterion: acceptanceCriterionLabel(supplementByDigest.get(reference.recordDigest) ?? null, reference.itemId),
            recommendedAction: view.failure.recommendedAction,
        };
    });
    const options = testContractDecisionOptions({
        language: context.authority.config.model.presentation.language,
        namedSteps,
        rerunAdmissible: deriveTestDecisionBlockers({ decision: "request-another-attempt" }, { ...testView.admission, resumed: true }).length === 0,
        attemptCount: testView.admission.attemptCount,
        maxAttempts: testView.admission.maxAttempts,
    });
    return { ...escalation, userDecision: { ...escalation.userDecision, options: [...options] } };
}
async function decideTest(context, request) {
    const sources = await loadDecisionSources(context, request, "test");
    assertControllerAuthority(context, sources);
    const testView = testUnitView(sources.history, sources.unit, sources.evidence);
    if (testView === null || sources.unit.target.targetResult.workType !== "test") {
        fail("precondition-failed", "work-type", "$request.targetResultId");
    }
    const blockers = deriveTestDecisionBlockers(request, testView.admission);
    // Controller 自己的决定文本也不能把凭据写进事件流（复审 G3）；只拒凭证类命中，与归档扫描同一策略。
    const credentialBlockers = deriveCredentialBlockers(stringLeavesOf(request));
    if (blockers.length > 0 || credentialBlockers.length > 0) {
        rejectWith([...blockers, ...credentialBlockers], "$request.decision");
    }
    let decision;
    try {
        decision = createControllerTestReviewDecision({
            programId: sources.unit.target.taskPackage.programId,
            demandId: request.demandId,
            targetTaskId: sources.unit.target.targetTaskId,
            controllerWindowId: demandPodScope(context).controllerWindow.windowId,
            reviewed: reviewedOf(sources, request),
            testExecution: {
                testAttemptId: sources.unit.target.targetResult.testExecution.testAttemptId,
            },
            decision: request.decision,
            assessment: request.assessment,
            independentChecks: request.independentChecks,
            rationale: request.rationale,
            blockingReasons: request.blockingReasons,
            residualRisks: request.residualRisks,
            stepIds: stepIdTuple(request.stepIds),
            escalation: escalationWithFixedOptions(context, request, testView) ?? null,
            resumption: request.resumption ?? null,
            callbackLanding: sources.evidence.callbackLanding,
            targetCompletion: sources.evidence.targetCompletion.status === "confirmed"
                ? {
                    recordId: sources.evidence.targetCompletion.recordId,
                    event: sources.evidence.targetCompletion.event,
                    observedAt: sources.evidence.targetCompletion.observedAt,
                }
                : null,
            ...(request.waitingOn === undefined ? {} : { waitingOn: request.waitingOn }),
        }, decisionOptions(context.execution));
    }
    catch (error) {
        failDecision(error, TEST_DECISION_MEMBERS);
    }
    const authorization = remediationAuthorization(sources, decision, context.execution);
    const command = Object.freeze({
        commandType: "review.decide-target-result",
        commandVersion: 1,
        decision,
        ...(authorization === undefined ? {} : { authorization }),
    });
    const pending = {
        decision,
        acceptance: acceptanceOf(context, sources.history, decision, "pending"),
        targetCompletion: sources.evidence.targetCompletion.status,
    };
    return { command, pending };
}
function testDecisionBody(outcome, aggregate) {
    const decision = outcome.decision;
    if (decision.kind !== "WakeflowControllerTestReviewDecision") {
        fail("unexpected", "decision-kind", "$result");
    }
    const target = aggregateTargetOf(aggregate, decision.targetTaskId);
    if (target.workType !== "test" || !("testAttempts" in target)) {
        fail("unexpected", "target-kind", "$result");
    }
    // 相位取自记录下的决定本身（重放时目标可能已进入下一次尝试）；attemptCount 反映当前聚合状态。
    return {
        decision: decisionReceipt(outcome),
        target: {
            targetTaskId: target.targetTaskId,
            phase: testPhaseForDecision(decision.decision, decision.escalation?.classification ?? null),
            attemptCount: target.testAttempts.length,
        },
        attached: outcome.attached,
        ...(outcome.acceptance === null ? {} : { acceptance: outcome.acceptance }),
    };
}
/** `wakeflow_record_test_review_decision` 的规格；登记在本切片的 `tool.ts`。 */
export const TEST_REVIEW_DECISION_SPEC = {
    kind: "WakeflowTestReviewDecisionResult",
    schemaVersion: WAKEFLOW_RESULT_REVIEW_PUBLIC_SCHEMA_VERSION,
    eventTypes: ["review.target-result-decided"],
    input: (request) => request,
    decide: decideTest,
    committed: async (_context, pending, commit) => decisionOutcome(pending.decision, commit, pending.acceptance, pending.targetCompletion),
    replay: (context, _request, commit, event) => replayDecision(context, commit, event, "WakeflowControllerTestReviewDecision"),
    body: testDecisionBody,
};
