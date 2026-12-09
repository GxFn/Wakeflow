import { classifyLifecycleResidue, deriveLifecycleIds, demandRootReadingOf, inspectDemandRecordRoute, inspectDemandRecoveryRoute, lifecycleResidueAction, readDemandLifecycleResidue, } from "../../governance/demand/demand-interruption.js";
import { readDemandLifecycleJournal, } from "../../governance/demand/demand-lifecycle-journal-reading.js";
import { upcastDemandEventSourcingStoredEvent } from "../../governance/demand/event-sourcing/demand-event-sourcing-upcaster.js";
import { readRequirementPackageItems } from "../../governance/demand/demand-acceptance-coverage.js";
import { assertDemandOperationConfigCurrentOrFail } from "../../governance/demand/demand-operation-authority-context.js";
import { assertNoActiveDemand, readDemandPodId, } from "../../governance/demand/publication/demand-active-guard.js";
import { withPodMutation } from "../../governance/pod/pod-mutation-lock.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { parseJsonValue } from "../../foundation/data/json-value.js";
import { errorReasonOf, ModuleError } from "../../foundation/error/module-error.js";
import { settleObservedResourceEntry } from "../../foundation/filesystem/durable-resource-entry-settlement.js";
import { listPodWorktreeReceiptsAnyHost } from "../../governance/pod/pod-worktree-receipts.js";
import { inspectWorkClaim, releaseWorkClaim } from "../../governance/delivery/work-claims.js";
import { DemandEventSourcingCommandHandlerError, executeDemandEventSourcingCommand, } from "../../governance/demand/event-sourcing/demand-event-sourcing-command-handler.js";
import { DemandEventSourcingRepository, DemandEventSourcingRepositoryError, } from "../../governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import { createDemandCompletion } from "../../governance/lifecycle/demand-completion.js";
import { buildDemandPostAcceptanceRoute, DemandPostAcceptanceRouteError, } from "../../governance/demand/demand-post-acceptance-route.js";
import { readDemandResultReviewSnapshotAt } from "../../governance/demand/demand-result-review-snapshot.js";
import { awaitedTestContractDecisionTarget } from "../../governance/demand/model/demand-aggregate-state-lifecycle.js";
import { afterMutationRefresh } from "../../application/observation/active-projection-refresh.js";
import { readArchivedDemandJudgment } from "../../governance/observation/archived-demand-observation.js";
import { renderDemandAttention, renderUnavailableDemandAttention, } from "../../governance/observation/demand-attention-text.js";
import { refreshLedgerReadingPagesQuietly } from "../../governance/observation/ledger-reading-pages.js";
import { fail, WakeflowError } from "../../kernel/error.js";
import { demandArchivePageRef, demandArchiveRef, demandArchiveStreamRevision, } from "../../kernel/layout.js";
import { DEMAND_RECOVERY_TOOLS } from "../../kernel/next-projection.js";
import { archiveRequirementClaim, claimRequirementPackage, readRequirementClaimState, reclaimRequirementPackage, refreshRequirementBoardIndexQuietly, replaceRequirementClaimStateFile, withdrawRequirementClaim, } from "../../governance/ledger/requirement-board.js";
import { archiveManifestIssue, createArchiveManifest, findLatestDemandArchive, listDemandArchiveRefs, mapFoundationError, readArchivePayload, readDemandArchiveAt, readDemandRootSnapshot, readPayloadFiles, restoreDemandRoot, retireDemandRoot, sealDemandArchive, settleAbsentDemandRoot, settleSealedArchive, payloadTexts, } from "./archive.js";
import { closeSliceContext, demandRootExists, nextAfterMutation, now, openDemandHandle, openSliceContext, releaseDemandHandle, } from "./context.js";
import { OperationAbortedError, signalOptions } from "../../foundation/node/abort-signal.js";
import { WAKEFLOW_DEMAND_PUBLIC_SCHEMA_VERSION, } from "./contract.js";
import { cancellationReasonBlockers, computePayloadTreeDigest, deriveCancellationWithdrawalReason, deriveContinueBlockers, deriveDecisionBlockers, deriveTerminalBlockers, payloadPrivacyBlockers, pendingReviewTargets, textPrivacyBlockers, } from "./decide.js";
import { demandWindowIds } from "../../governance/demand/demand-verify-gates.js";
import { deleteLifecycleJournal, writeLifecycleJournal } from "./lifecycle-journal.js";
import { activeDemandOnPod, loadPackage } from "./service.js";
import { evaluateVerifyGates, } from "../../governance/demand/demand-verify-gates.js";
const NO_TERMINAL_FACTS = Object.freeze({
    verify: null,
    archiveRef: null,
    earlierArchive: null,
});
/**
 * 续接过的 Demand 的上一份归档（计划的修订之前最新的那一份）读不读得出：读不出时报出它与原因，读得出或没有为
 * null（L10 DE2）。完成与取消对更早的修订只读冲突检查要的名字，这一次读只为了在结果里说出损坏。
 */
async function earlierArchiveIssueOf(context, archives, archiveRef, afterCommit = false) {
    const earlier = archives.filter((ref) => ref < archiveRef).at(-1);
    if (earlier === undefined)
        return null;
    try {
        const issue = await archiveManifestIssue(context.ledgerRoot, earlier, context.signal);
        return issue === null ? null : Object.freeze({ archiveRef: earlier, issue });
    }
    catch (error) {
        // 提交之后终态已经落下、日志已经删掉：读不出只报出，结果不因它失败；预览照旧拒绝。
        if (!afterCommit || !(error instanceof WakeflowError))
            throw error;
        return Object.freeze({ archiveRef: earlier, issue: "archive-manifest-unreadable" });
    }
}
function planDigest(plan) {
    return computeCanonicalJsonSha256Digest(plan, "$plan");
}
function blockedPlan(blockers, facts) {
    return Object.freeze({ status: "blocked", blockers, plan: null, digest: null, facts });
}
function readyPlan(plan, digest, facts) {
    return Object.freeze({ status: "ready", blockers: Object.freeze([]), plan, digest, facts });
}
async function readClaim(context, requirementId) {
    return readRequirementClaimState(context.root, requirementId, context.signal);
}
function packageReceipt(source, lineage) {
    return Object.freeze({
        requirementId: source.state.requirementId,
        recordRef: lineage.recordRef,
        recordDigest: lineage.recordDigest,
        status: source.state.status,
        revision: source.state.revision,
        stateDigest: source.digest,
    });
}
/**
 * 认领状态已经是这一步要的样子、这一次不必再写时，先把这个名字落盘再沿用（1.4.1 段 1b，“沿用之前先
 * 落盘”）：上一次替换可能死在改名之后、同步 `board/` 之前，不留别的痕迹；调用方接着删活动根或删日志，
 * 不补这一次同步，掉电之后认领状态可以退回旧的一份，而能把它重做一遍的日志已经没有了。
 */
async function settleReusedClaimState(context, source) {
    try {
        await settleObservedResourceEntry(context.root, source.read.resourcePath, "present", {
            expectedNode: source.read.node,
            ...signalOptions(context.signal),
            errorPath: "$board",
        });
    }
    catch (error) {
        mapFoundationError(error, "claim-state-settle", "$board");
    }
}
// ---- 事件追加 ------------------------------------------------------------
/**
 * 别的切片在用的命令处理表（层次计划 §10.6，RC6b），路径换成本切片的：生命周期命令由 Wakeflow 从计划
 * 构造、不来自请求成员，所以 `input` 仍是前置条件而不是 `invalid-request`；`stream` 是别的切片报的
 * 事件流 I/O 失败。
 */
const COMMAND_ERROR_TABLE = Object.freeze({
    "idempotency-conflict": ["idempotency-mismatch", "request-digest"],
    "decision-rejected": ["precondition-failed", "decision-rejected"],
    input: ["precondition-failed", "command"],
});
function mapCommandError(error) {
    if (error instanceof DemandEventSourcingCommandHandlerError) {
        if (error.reason === "concurrency-conflict") {
            fail("concurrency-conflict", "stream-revision", "$demandRoot", {
                cause: error,
                retryable: true,
            });
        }
        if (error.reason === "stream") {
            fail("io-failure", "event-stream", "$demandRoot", { cause: error });
        }
        const [code, reason] = COMMAND_ERROR_TABLE[error.reason];
        fail(code, reason, "$demandRoot", { cause: error });
    }
    // 读写事件流的是仓储：它把存储、重放与事件解析的失败都报成自己的错误（读取者翻译一次）。
    if (error instanceof DemandEventSourcingRepositoryError) {
        fail("io-failure", "event-stream", "$demandRoot", { cause: error });
    }
    throw error;
}
async function appendLifecycleEvent(context, handle, command, commitId, expectedStreamRevision) {
    try {
        const result = await executeDemandEventSourcingCommand(new DemandEventSourcingRepository(handle.demandRoot), command, {
            commitId,
            expectedStreamRevision,
            writer: context.writer,
            ...signalOptions(context.signal),
        });
        return Object.freeze({
            receipt: Object.freeze({
                eventId: result.commit.events[0].eventId,
                streamRevision: result.commit.lastStreamRevision,
                commitId: result.commit.commitId,
            }),
            committed: result.disposition === "committed",
        });
    }
    catch (error) {
        mapCommandError(error);
    }
}
/** 已到终态或已续接时，从提交找回同一事件的回执；找不到即不是本计划写的终态。 */
async function findEventReceipt(context, handle, commitId) {
    let commit;
    try {
        commit = await new DemandEventSourcingRepository(handle.demandRoot).findCommitById(commitId, signalOptions(context.signal));
    }
    catch (error) {
        mapCommandError(error);
    }
    if (commit === null)
        fail("precondition-failed", "terminal-commit-mismatch", "$demandRoot");
    return Object.freeze({
        eventId: commit.events[0].eventId,
        streamRevision: commit.lastStreamRevision,
        commitId: commit.commitId,
    });
}
// ---- 完成与取消：计划 -------------------------------------------------------
async function postAcceptanceStage(handle, signal) {
    const snapshot = await readDemandResultReviewSnapshotAt(handle.demandRoot, "$demandRoot", signal);
    try {
        return buildDemandPostAcceptanceRoute(handle.loaded, snapshot);
    }
    catch (error) {
        if (error instanceof DemandPostAcceptanceRouteError)
            return null;
        throw error;
    }
}
/** complete 的完成依据：只在路由已到 completion-preflight 时存在。 */
function completionOf(route) {
    if (route === null || route.nextStage.status !== "completion-preflight")
        return null;
    return Object.freeze({
        routeDigest: route.routeDigest,
        reviewSnapshotDigest: route.reviewSnapshotDigest,
        testingMode: route.nextStage.testingClosure.mode,
    });
}
/**
 * 这个 Demand 停在一个被打断的事务上时，生命周期命令不按自己的规则回答，改为点名接手的出口（1.4.1 段
 * 1b）：`details.tool` 是带 `mode: "recover"` 去调的工具，`details` 里的另一项就是那次调用要带的参数，
 * 名字照那个工具的请求来——创建、完成、取消、续接是 `operationId`，证据工具的 recover 只认 `demandId`。
 * 追加候选归工作区维护（reconcile），不带标识。全都不可原样重试。生命周期一类有两个原因：日志能用并且与
 * 工作区对得上是 `lifecycle-journal-pending`（照日志重放），日志不能用、对不上或不在是
 * `lifecycle-journal-unusable`（按工作区收场，B21）。判断在 `inspectDemandRecoveryRoute`，这里只把回答写成
 * 拒绝；只在本来就要拒绝或挡住的路径上调用，recover 自己的路径不经过这里，所以一个 recover 不会点名自己
 * （它点名别的工具时用同一个写法，见 `decideLifecycleRecovery`）。
 */
function failForRoute(route, demandId, cause) {
    const withCause = cause === undefined ? {} : { cause };
    if (route.kind === "publication") {
        fail("recovery-required", "demand-publication", "$demandRoot", {
            ...withCause,
            details: { tool: DEMAND_RECOVERY_TOOLS.publication, operationId: demandId },
        });
    }
    if (route.kind === "evidence") {
        fail("recovery-required", "evidence-publication-pending", "$demandRoot", {
            ...withCause,
            details: { tool: DEMAND_RECOVERY_TOOLS.evidence, demandId },
        });
    }
    if (route.kind === "append-candidates") {
        fail("recovery-required", "append-candidates-pending", "$demandRoot", {
            ...withCause,
            details: { tool: DEMAND_RECOVERY_TOOLS["append-candidates"] },
        });
    }
    const details = { tool: DEMAND_RECOVERY_TOOLS[route.action], operationId: demandId };
    if (route.journal === "usable") {
        fail("recovery-required", "lifecycle-journal-pending", "$journal", { ...withCause, details });
    }
    fail("recovery-required", "lifecycle-journal-unusable", "$journal", { ...withCause, details });
}
async function failIfDemandInterrupted(context, demandId, reading, cause) {
    const route = await inspectDemandRecoveryRoute(context.root, context.ledgerRoot, demandId, reading, signalOptions(context.signal));
    if (route !== null)
        failForRoute(route, demandId, cause);
}
/**
 * 计划阶段打开 Demand 根：根在但打不开（`demand-authority`）时先看它是不是停在被打断的事务上，是就
 * 点名出口；不是，原来的拒绝照旧。根自己不安全（符号链接、不是目录，`root-invalid/demand-root`）不替换。
 */
async function openDemandHandleOrSignpost(context, demandId) {
    try {
        return await openDemandHandle(context, demandId);
    }
    catch (error) {
        if (error instanceof WakeflowError &&
            error.code === "precondition-failed" &&
            error.reason === "demand-authority") {
            await failIfDemandInterrupted(context, demandId, { root: "unloadable" }, error);
        }
        throw error;
    }
}
async function terminalBlockedWithoutRoot(context, demandId) {
    await failIfDemandInterrupted(context, demandId, { root: "absent" });
    const archive = await findLatestDemandArchive(context.ledgerRoot, demandId, context.signal);
    return blockedPlan(archive === null ? ["demand-root-absent"] : [`already-archived:${archive.manifest.outcome}`], NO_TERMINAL_FACTS);
}
async function planTerminal(context, input) {
    const demandId = input.demandId;
    const handle = await openDemandHandleOrSignpost(context, demandId);
    if (handle === null)
        return terminalBlockedWithoutRoot(context, demandId);
    const { loaded } = handle;
    const state = loaded.aggregate.state;
    if (state.lifecycle !== "active") {
        await failIfDemandInterrupted(context, demandId, demandRootReadingOf(loaded));
    }
    const route = await postAcceptanceStage(handle, context.signal);
    const claim = await readClaim(context, loaded.identity.source.requirementId);
    const supplements = await Promise.all((state.supplements ?? []).map(async (lineage) => Object.freeze({ lineage, claim: await readClaim(context, lineage.requirementId) })));
    const rootSnapshot = await readDemandRootSnapshot(handle.demandRoot, context.signal);
    const payload = await readPayloadFiles(handle.demandRoot, rootSnapshot.payload, context.signal);
    const payloadBlockers = payloadPrivacyBlockers(payloadTexts(payload));
    const windowIds = demandWindowIds(state);
    const verify = await evaluateVerifyGates({
        workspaceRoot: context.root,
        ledgerRoot: context.ledgerRoot,
        snapshot: context.snapshot,
        demandRoot: handle.demandRoot,
        loaded,
        claim,
        windowIds,
        payloadBlockers,
        signal: context.signal,
    });
    const archiveRef = demandArchiveRef(demandId, loaded.aggregate.streamRevision + 1);
    // 冲突检查只要名字：更早修订的清单坏了不挡完成与取消，只在结果里报出（L10 DE2）。
    const archives = await listDemandArchiveRefs(context.ledgerRoot, demandId, context.signal);
    const facts = Object.freeze({
        verify,
        archiveRef,
        earlierArchive: await earlierArchiveIssueOf(context, archives, archiveRef),
    });
    const blockers = deriveTerminalBlockers({
        action: input.action,
        lifecycle: state.lifecycle,
        awaitingDecision: state.awaitingDecision !== undefined,
        postAcceptanceStage: route === null ? "unavailable" : route.nextStage.status,
        planningRequired: state.continuation?.planningRequired === true,
        demandId,
        claim: claim?.state ?? null,
        pendingReviews: pendingReviewTargets(state),
        gates: verify.gates,
        payloadBlockers,
        textBlockers: input.reason === null
            ? []
            : [
                ...textPrivacyBlockers("reason", input.reason),
                ...cancellationReasonBlockers(demandId, input.reason),
            ],
        archiveConflict: archives.includes(archiveRef),
        supplementClaims: supplements.map(({ lineage, claim: attached }) => ({
            requirementId: lineage.requirementId,
            claim: attached?.state ?? null,
        })),
    });
    // 只有 complete 依赖接受后路由；cancel 在路由不可用时照常进行（路由不可用对 complete 已是阻塞项）。
    if (blockers.length > 0 || claim === null || (input.action === "complete" && route === null)) {
        // 根是 active 而命令被挡住：续接的事件已经追加、认领还没回来时就是这样，出口是 continue 的 recover。
        // 终态的根在上面已经问过一次。
        if (state.lifecycle === "active") {
            await failIfDemandInterrupted(context, demandId, demandRootReadingOf(loaded));
        }
        return blockedPlan(blockers, facts);
    }
    const ids = deriveLifecycleIds(demandId, input.action, loaded.aggregate.streamRevision);
    const plan = Object.freeze({
        action: input.action,
        demandId,
        expectedStreamRevision: loaded.aggregate.streamRevision,
        expectedStateDigest: loaded.aggregate.stateDigest,
        eventId: ids.eventId,
        commitId: ids.commitId,
        reason: input.reason,
        completion: input.action === "complete" ? completionOf(route) : null,
        package: Object.freeze({
            requirementId: claim.state.requirementId,
            expectedClaimStateDigest: claim.digest,
            claimStateRevision: claim.state.revision,
            recordRef: loaded.identity.source.recordRef,
            recordDigest: loaded.identity.source.recordDigest,
        }),
        ...(supplements.length === 0
            ? {}
            : {
                // 看板上没有它的包上面已经是阻塞项，走不到这里。
                supplements: supplements.flatMap(({ lineage, claim: attached }) => attached === null
                    ? []
                    : [
                        Object.freeze({
                            requirementId: lineage.requirementId,
                            expectedClaimStateDigest: attached.digest,
                            claimStateRevision: attached.state.revision,
                            recordRef: lineage.recordRef,
                            recordDigest: lineage.recordDigest,
                        }),
                    ]),
            }),
        verify: Object.freeze({ observationDigest: verify.observationDigest }),
        archive: Object.freeze({
            archiveRef,
            sourcePayloadTreeDigest: rootSnapshot.payloadTreeDigest,
        }),
        windowIds: [...windowIds],
        configDigest: context.snapshot.configDigest,
    });
    return readyPlan(Object.freeze({ plan, verify }), planDigest(plan), facts);
}
// ---- 完成与取消：应用 -------------------------------------------------------
async function completionCommand(context, handle, plan, claim, at) {
    const route = await postAcceptanceStage(handle, context.signal);
    if (route === null ||
        route.nextStage.status !== "completion-preflight" ||
        plan.completion === null) {
        fail("precondition-failed", "completion-route", "$demandRoot");
    }
    try {
        const completion = createDemandCompletion({
            controllerWindowId: demandPodScope(context, handle).controllerWindow.windowId,
            routeSource: {
                status: "completion-preflight",
                testingClosure: { mode: route.nextStage.testingClosure.mode },
                programId: route.programId,
                demandId: route.demandId,
                authorityDigest: route.authorityDigest,
                routeDigest: route.routeDigest,
                reviewSnapshotDigest: route.reviewSnapshotDigest,
                observedState: route.observedEventStream,
            },
            packageSource: {
                requirementId: handle.loaded.identity.source.requirementId,
                recordRef: handle.loaded.identity.source.recordRef,
                recordDigest: handle.loaded.identity.source.recordDigest,
                claimStateRevision: claim.state.revision,
                claimStateDigest: claim.digest,
            },
        }, { clock: () => at });
        return Object.freeze({
            commandType: "lifecycle.complete-demand",
            commandVersion: 1,
            eventId: plan.eventId,
            authority: handle.loaded.authority,
            completion,
        });
    }
    catch (error) {
        if (error instanceof ModuleError) {
            fail("precondition-failed", "completion", "$demandRoot", { cause: error });
        }
        throw error;
    }
}
function cancellationCommand(plan, at) {
    if (plan.reason === null)
        fail("unexpected", "cancel-reason", "$plan");
    return Object.freeze({
        commandType: "lifecycle.cancel-demand",
        commandVersion: 1,
        demandId: plan.demandId,
        eventId: plan.eventId,
        recordedAt: at,
        reason: plan.reason,
    });
}
/** 步骤 1：终态事件。活动即追加；已终态则按 commitId 找回同一事件。 */
async function terminalEvent(context, handle, plan, claim) {
    if (handle.loaded.aggregate.state.lifecycle !== "active") {
        return Object.freeze({
            receipt: await findEventReceipt(context, handle, plan.commitId),
            committed: false,
        });
    }
    if (handle.loaded.aggregate.streamRevision !== plan.expectedStreamRevision) {
        fail("concurrency-conflict", "stream-advanced", "$demandRoot", { retryable: true });
    }
    const at = now(context);
    const command = plan.action === "complete"
        ? await completionCommand(context, handle, plan, claim, at)
        : cancellationCommand(plan, at);
    return appendLifecycleEvent(context, handle, command, plan.commitId, plan.expectedStreamRevision);
}
/** Demand 所在 pod 的作用域；配置里已没有该 pod 时是 `precondition-failed/pod-unknown`。 */
function demandPodScope(context, handle) {
    const podId = handle.loaded.identity.podId;
    const scope = Object.hasOwn(context.snapshot.indexes.podScopes, podId)
        ? context.snapshot.indexes.podScopes[podId]
        : undefined;
    if (scope === undefined) {
        fail("precondition-failed", "pod-unknown", "$demandRoot", { details: { podId } });
    }
    return scope;
}
/** worktree 来源成员：配置里的 worktree 意图加各宿主回执里的分支与 HEAD；从不含路径。 */
async function worktreeMember(context, scope) {
    if (scope.pod.placement !== "worktree")
        return null;
    const receipts = await listPodWorktreeReceiptsAnyHost(context.root, scope.pod.podId, signalOptions(context.signal));
    return {
        podId: scope.pod.podId,
        name: scope.pod.name,
        placement: "worktree",
        repositories: scope.pod.worktrees.map((worktree) => {
            const receipt = receipts.find((entry) => entry.repositoryId === worktree.repositoryId);
            return {
                repositoryId: worktree.repositoryId,
                suggestedName: worktree.suggestedName,
                branch: receipt?.branch ?? null,
                head: receipt?.head ?? null,
            };
        }),
    };
}
/** 步骤 2：封归档包；负载是写入终态事件之后的活动根。 */
async function sealArchive(context, handle, plan, receipt, verify) {
    const podScope = demandPodScope(context, handle);
    const worktree = await worktreeMember(context, podScope);
    const rootSnapshot = await readDemandRootSnapshot(handle.demandRoot, context.signal);
    const payload = await readPayloadFiles(handle.demandRoot, rootSnapshot.payload, context.signal);
    const archivedAt = now(context);
    const sealed = await sealDemandArchive(context.ledgerRoot, {
        demandId: plan.demandId,
        streamRevision: receipt.streamRevision,
        payload,
        verifyReport: parseJsonValue(verify, "$verify"),
        manifest: (payloadSummary, reportDigest) => createArchiveManifest({
            archiveRef: demandArchiveRef(plan.demandId, receipt.streamRevision),
            demandId: plan.demandId,
            programId: handle.loaded.identity.programId,
            requirementId: plan.package.requirementId,
            outcome: plan.action === "complete" ? "completed" : "cancelled",
            terminalEvent: receipt,
            archivedAt,
            controllerWindowId: podScope.controllerWindow.windowId,
            podId: handle.loaded.identity.podId,
            package: manifestPackage(plan.package),
            ...manifestSupplements(plan),
            verify: {
                observationDigest: verify.observationDigest,
                reportDigest,
                gateCount: verify.gates.length,
                failedCount: verify.gates.filter((gate) => gate.status !== "pass").length,
            },
            payload: payloadSummary,
            worktree,
        }),
    }, context.signal);
    return archiveReceipt(sealed.archiveRef, sealed.manifest);
}
function archiveReceipt(archiveRef, manifest) {
    return Object.freeze({
        archiveRef,
        payloadTreeDigest: manifest.payload.treeDigest,
        fileCount: manifest.payload.fileCount,
        totalBytes: manifest.payload.totalBytes,
        manifestDigest: manifest.manifestDigest,
    });
}
function manifestPackage(member) {
    return {
        requirementId: member.requirementId,
        recordRef: member.recordRef,
        recordDigest: member.recordDigest,
        claimStateRevision: member.claimStateRevision,
    };
}
/** 清单的 `supplements`：非空才写这一项。 */
function manifestSupplements(plan) {
    const [first, ...rest] = (plan.supplements ?? []).map(manifestPackage);
    const supplements = first === undefined ? null : [first, ...rest];
    return supplements === null ? {} : { supplements };
}
function manifestLineage(manifest) {
    return Object.freeze({
        recordRef: manifest.package.recordRef,
        recordDigest: manifest.package.recordDigest,
    });
}
/**
 * 步骤 3：需求包 claimed → archived（完成）或 withdrawn（取消）；已到位即 current。源需求包与并入的
 * supplement 包走同一条规则，逐个结算。
 */
async function settlePackage(context, plan, member) {
    const lineage = { recordRef: member.recordRef, recordDigest: member.recordDigest };
    const source = await readClaim(context, member.requirementId);
    if (source === null)
        fail("recovery-required", "claim-state-vanished", "$board");
    const state = source.state;
    const settled = plan.action === "complete"
        ? state.status === "archived" && state.archive?.demandId === plan.demandId
        : state.status === "withdrawn";
    if (settled) {
        await settleReusedClaimState(context, source);
        return packageReceipt(source, lineage);
    }
    if (state.status !== "claimed" || state.claim?.demandId !== plan.demandId) {
        // 原因是固定的记号，状态在 `details` 里（B26：带冒号的原因构造不出来，调用方只拿到 unexpected）。
        fail("precondition-failed", "package-claim", "$board", { details: { status: state.status } });
    }
    const at = now(context);
    const next = plan.action === "complete"
        ? archiveRequirementClaim(state, at)
        : withdrawRequirementClaim(state, deriveCancellationWithdrawalReason(plan.demandId, plan.reason), at);
    await replaceRequirementClaimStateFile(context.root, source, next, context.signal);
    const reread = await readClaim(context, member.requirementId);
    if (reread === null)
        fail("recovery-required", "claim-state-vanished", "$board");
    return packageReceipt(reread, lineage);
}
/** 步骤 4（取消）：释放本 Demand 在各窗口上的工作声明。 */
async function releaseClaims(context, plan) {
    if (plan.action !== "cancel")
        return 0;
    let released = 0;
    for (const windowId of plan.windowIds) {
        const inspected = await inspectWorkClaim(context.root, windowId, signalOptions(context.signal));
        if (inspected.claim === null)
            continue;
        if (inspected.claim.holder.demandId !== plan.demandId)
            continue;
        await releaseWorkClaim(context.root, inspected.claim, signalOptions(context.signal));
        released += 1;
    }
    return released;
}
/** 在这个 Demand 所属 pod 的变更锁内执行；配置在拿到锁之后复核。 */
async function withDemandPodMutation(context, demandId, operation) {
    const podId = await readDemandPodId(context.root, demandId, context.signal);
    if (podId === null)
        fail("precondition-failed", "pod-unknown", "$demandRoot");
    return withPodMutation(context.root, async () => {
        await assertDemandOperationConfigCurrentOrFail(context.root, context.snapshot, context.signal);
        return operation(podId);
    }, context.signal);
}
/**
 * 读这个 Demand 的步骤日志（治理层的唯一读者）；读本身的失败按基础层的错误翻译一次。不能用的日志不是
 * 失败，是一个回答。
 */
async function readJournal(context, demandId) {
    try {
        return await readDemandLifecycleJournal(context.root, demandId, context.signal);
    }
    catch (error) {
        mapFoundationError(error, "journal-read", "$journal");
    }
}
/** 这份计划是不是已经记在日志里：是的话它已经被接受过一次，重入照做。 */
async function journalHoldsPlan(context, demandId, digest) {
    const reading = await readJournal(context, demandId);
    return reading.status === "usable" && reading.journal.planDigest === digest;
}
/** 锁外算的计划进锁之后已经过期：让调用方重新读 status，从它点名的那一步接着做。 */
function failPlanStale() {
    fail("concurrency-conflict", "stream-advanced", "$demandRoot", { retryable: true });
}
/**
 * 应用带进 pod 锁的计划是在锁外算的（1.4.1 段 1b；与 recover 在锁内读日志是同一件事的另一半）。等锁期间
 * 别的调用可能已经完成、取消或续接了这个 Demand；照旧计划做下去，会把那份日志改写成这一份，而“绑定本
 * 计划的归档已封”认的是按动作与修订号派生的提交标识，认得出上一轮完成封的归档，于是把续接之后还活着
 * 的根当残根删掉。所以写日志之前核对一次：日志里已经是这份计划（上一次应用没做完的重入）就照做；否则
 * 根必须还打得开、仍是 active，流的修订号与状态摘要就是计划里的那两个。
 */
async function assertTerminalPlanCurrent(context, plan) {
    if (await journalHoldsPlan(context, plan.demandId, planDigest(plan)))
        return;
    const handle = await openDemandHandle(context, plan.demandId, { reload: true });
    const aggregate = handle?.loaded.aggregate;
    if (aggregate === undefined ||
        aggregate.state.lifecycle !== "active" ||
        aggregate.streamRevision !== plan.expectedStreamRevision ||
        aggregate.stateDigest !== plan.expectedStateDigest) {
        failPlanStale();
    }
}
async function applyTerminalLocked(context, plan, verify, disposition) {
    if (disposition === "apply")
        await assertTerminalPlanCurrent(context, plan);
    await writeLifecycleJournal(context.root, { plan, verify }, context.signal);
    const settled = await settleTerminalAndArchive(context, plan, verify);
    return finishTerminalSteps(context, plan, settled, disposition);
}
/**
 * 派生的页面静默刷新一次：看板索引、账本里的人读页面（历史索引与这个 Demand 的一页，1.4 第 3 段）、活动
 * Demand 的投影。三样都只从认领状态、归档与活动根渲染，不读步骤日志，也不读哪个 Demand 待恢复，所以在删
 * 日志之前刷新（B21 后续）：删日志是事务最后一个落盘步骤，进程死在它之前，日志还在、status 点名 recover，
 * recover 再刷新一次；死在它之后，页面已经是新的。都是自愈的派生物，写不成不报失败。投影借外壳那一轮静默
 * 刷新的写法（`afterMutationRefresh`，空的变更）；外壳在调用返回之后照样再刷新一次，多一轮观察，内容相同。
 * 三样各自的静默版本会上抛一部分错误（看板索引除争用外都上抛，另两样上抛 `unexpected` 与非 Wakeflow 的错误）：
 * 在这里它们停不住事务（1.4.12 E2a，L10 D2）——否则日志删不掉，recover 每次重放到同一处。没写成的页面
 * 留着不是当前的，下一次刷新再写；只有中止照常上抛。
 */
async function refreshDerivedPagesQuietly(context, demandId) {
    const language = context.snapshot.model.presentation.language;
    const quietly = async (refresh) => {
        try {
            await refresh();
        }
        catch (error) {
            if (error instanceof OperationAbortedError)
                throw error;
        }
    };
    await quietly(() => refreshRequirementBoardIndexQuietly(context.root, context.signal, language));
    await quietly(() => refreshLedgerReadingPagesQuietly(context.ledgerRoot, {
        language,
        preferDemandId: demandId,
        ...signalOptions(context.signal),
    }));
    await quietly(() => afterMutationRefresh(context.root, context.signal, async () => undefined));
}
/**
 * 步骤 3 到最后：需求包置终态、（取消）释放工作声明、删活动根、安静地刷新页面、删日志。照日志应用或重放
 * 与按工作区收场（B21）走的是这同一段；按工作区收场时 `settled.residual` 总是 false，删根前比对负载摘要。
 */
async function finishTerminalSteps(context, plan, settled, disposition) {
    const packageState = await settlePackage(context, plan, plan.package);
    for (const supplement of plan.supplements ?? []) {
        await settlePackage(context, plan, supplement);
    }
    const releasedClaims = await releaseClaims(context, plan);
    await releaseDemandHandle(context);
    await retireDemandRoot(context.root, plan.demandId, settled.archive.payloadTreeDigest, context.signal, { residual: settled.residual });
    await refreshDerivedPagesQuietly(context, plan.demandId);
    await deleteLifecycleJournal(context.root, plan.demandId, context.signal);
    return Object.freeze({
        disposition: disposition === "recover"
            ? "recovered"
            : settled.committed
                ? plan.action === "complete"
                    ? "completed"
                    : "cancelled"
                : "current",
        demandId: plan.demandId,
        terminalEvent: settled.terminal,
        archive: settled.archive,
        package: packageState,
        releasedClaims,
    });
}
/**
 * 步骤 1 与 2：终态事件与归档包。绑定本计划的归档已封时两者都从清单取回，不再打开活动根（W19）；
 * 根已删而归档在，同样取清单；否则追加（或找回）终态事件并封档。沿用已经在盘面上的归档之前先把它的
 * 名字落盘（`settleSealedArchive`）：后面的步骤删活动根、删日志，都以归档还在为前提。
 */
async function settleTerminalAndArchive(context, plan, verify) {
    const sealed = await sealedArchiveOfPlan(context, plan);
    if (sealed !== null) {
        await settleSealedArchive(context.ledgerRoot, plan.demandId, sealed.archiveRef, context.signal);
        return Object.freeze({
            terminal: sealed.manifest.terminalEvent,
            archive: archiveReceipt(sealed.archiveRef, sealed.manifest),
            committed: false,
            residual: true,
        });
    }
    // 根不在而绑定本计划的归档不在：恢复只在日志与工作区对得上时重放（`classifyLifecycleResidue`），应用
    // 之前核对过根还是 active，所以走到这里就是根在这两步之间消失了。
    let handle = await openDemandHandle(context, plan.demandId, { reload: true });
    if (handle === null)
        fail("recovery-required", "demand-root-vanished", "$demandRoot");
    const claim = await readClaim(context, plan.package.requirementId);
    if (claim === null)
        fail("recovery-required", "claim-state-vanished", "$board");
    const appended = await terminalEvent(context, handle, plan, claim);
    handle = await openDemandHandle(context, plan.demandId, { reload: true });
    if (handle === null)
        fail("recovery-required", "demand-root-vanished", "$demandRoot");
    const archive = await sealArchive(context, handle, plan, appended.receipt, verify);
    return Object.freeze({
        terminal: appended.receipt,
        archive,
        committed: appended.committed,
        residual: false,
    });
}
/**
 * 绑定本计划的已封归档（W19）：demandId、结局、需求包记录摘要与终态事件的 commitId 都与计划一致。
 * 它在即说明终态事件已提交、归档已封；之后的步骤不再依赖活动根，残根按日志授权清除。
 */
async function sealedArchiveOfPlan(context, plan) {
    // 只读计划自己的那一份（L10 DE2）：更早修订的清单与这次事务无关。它的目录在而清单不在照旧拒绝。
    const archiveRef = demandArchiveRef(plan.demandId, plan.expectedStreamRevision + 1);
    const archives = await listDemandArchiveRefs(context.ledgerRoot, plan.demandId, context.signal);
    if (!archives.includes(archiveRef))
        return null;
    const located = await readDemandArchiveAt(context.ledgerRoot, archiveRef, context.signal);
    if (located === null)
        fail("precondition-failed", "archive-manifest-missing", "$archive");
    const manifest = located.manifest;
    const bound = manifest.demandId === plan.demandId &&
        manifest.outcome === (plan.action === "complete" ? "completed" : "cancelled") &&
        manifest.package.recordDigest === plan.package.recordDigest &&
        manifest.terminalEvent.commitId === plan.commitId;
    return bound ? located : null;
}
// ---- 恢复：日志能用就重放，否则按工作区收场（B21） ----------------------------
const ABSENT_ROOT = Object.freeze({ root: "absent" });
const UNLOADABLE_ROOT = Object.freeze({ root: "unloadable" });
/** pod 锁里重新打开根：打不开（`demand-authority`）是一种读法，不是失败；根自己不安全的拒绝照旧。 */
async function lockedRootReading(context, demandId) {
    try {
        const handle = await openDemandHandle(context, demandId, { reload: true });
        return handle === null
            ? { reading: ABSENT_ROOT, handle: null }
            : { reading: demandRootReadingOf(handle.loaded), handle };
    }
    catch (error) {
        if (error instanceof WakeflowError &&
            error.code === "precondition-failed" &&
            error.reason === "demand-authority") {
            await releaseDemandHandle(context);
            return { reading: UNLOADABLE_ROOT, handle: null };
        }
        throw error;
    }
}
/**
 * 判定要的事实：日志的读失败是基础层的错误，提交的读失败是仓储的错误，各翻译一次；其余读者自己报
 * `WakeflowError`，原样上抛。
 */
async function readResidue(context, demandId, reading) {
    try {
        return await readDemandLifecycleResidue(context.root, context.ledgerRoot, demandId, reading, context.signal);
    }
    catch (error) {
        if (error instanceof DemandEventSourcingRepositoryError)
            mapCommandError(error);
        mapFoundationError(error, "journal-read", "$journal");
    }
}
/**
 * 没有根也没有归档时不进 pod 锁（锁按 Demand 的 pod 取，这时没有 pod 可取）：日志还在就是不属于这里任何
 * Demand 的日志，归维护（`pod-lifecycle-residue`，reconcile 列出它）；连日志都没有，完成与取消答不认识这个
 * Demand，续接答没有日志（与 1.4.4 相同）。
 */
async function refuseWithoutDemand(context, tool, demandId) {
    if (await demandRootExists(context.root, demandId))
        return;
    if ((await findLatestDemandArchive(context.ledgerRoot, demandId, context.signal)) !== null)
        return;
    if ((await readJournal(context, demandId)).status === "absent") {
        if (tool === "continue")
            fail("not-found", "journal-absent", "$request.operationId");
        fail("not-found", "demand-unknown", "$request.operationId");
    }
    fail("precondition-failed", "pod-lifecycle-residue", "$pod", { details: { demandId } });
}
/**
 * 在 pod 锁里决定这一次 recover 做什么（1.4.1 段 1b 与 B21）：重放哪一份日志、按工作区做哪一步，都以锁内
 * 读到的为准——等锁期间别的调用可能已经把事务收尾，甚至已经续接或取消了这个 Demand；拿锁外的旧读法去做，
 * 会把日志写回去、把续接之后还活着的根删掉，或者把更早的归档盖回来。根里留着发布标记、追加候选或证据事务
 * 时先点名它们的出口。没有要恢复的是 `journal-absent`；只有外来改动造得出的状态是
 * `lifecycle-state-undecided`，`details` 列出看到的事实；收场归另一个工具时点名它，与生命周期命令的拒绝
 * 同一个写法。已经收尾的归档上没有日志时照 1.4.4 回答：另一个终态工具是 `archive-outcome`（`details.outcome`
 * 是归档的结局），续接是 `journal-absent`。
 */
async function decideLifecycleRecovery(context, tool, demandId) {
    const { reading, handle } = await lockedRootReading(context, demandId);
    const record = await inspectDemandRecordRoute(context.root, demandId, reading, signalOptions(context.signal));
    if (record !== null)
        failForRoute(record, demandId);
    const read = await readResidue(context, demandId, reading);
    const residue = classifyLifecycleResidue(read.facts);
    if (residue.kind === "orphan") {
        fail("precondition-failed", "pod-lifecycle-residue", "$pod", { details: { demandId } });
    }
    if (residue.kind === "undecided") {
        fail("precondition-failed", "lifecycle-state-undecided", "$demandRoot", {
            details: { ...residue.details },
        });
    }
    const action = lifecycleResidueAction(residue);
    if (action === null)
        fail("not-found", "journal-absent", "$request.operationId");
    if (action !== tool)
        failWrongTool(residue, action, tool, read.journal.status, demandId);
    return Object.freeze({ residue, journal: read.journal, handle });
}
/**
 * 这一次 recover 用的工具不是接手这个收场的那一个。已经收尾、没有日志的归档照 1.4.4 回答：另一个终态
 * 工具是 `archive-outcome`（1.4.4 写的是 `archive-outcome:<outcome>`，冒号不是合法的原因记号，那一句一直以
 * `unexpected` 出去；结局现在在 `details.outcome`），续接是 `journal-absent`；别的情形点名接手的工具。
 */
function failWrongTool(residue, action, tool, journal, demandId) {
    if (residue.kind === "settle-absent" && journal === "absent") {
        if (tool === "continue")
            fail("not-found", "journal-absent", "$request.operationId");
        fail("precondition-failed", "archive-outcome", "$request.operationId", {
            details: { outcome: residue.action === "complete" ? "completed" : "cancelled" },
        });
    }
    failForRoute({ kind: "lifecycle", action, journal: residue.kind === "replay" ? "usable" : "unusable" }, demandId);
}
/** 判定之后不该走到的组合（判定与派发对不上）：是本模块的缺陷，不是盘面的问题。 */
function failResidueDispatch() {
    fail("unexpected", "lifecycle-residue-dispatch", "$journal");
}
/** recover：照能用的日志重放，或按工作区收场；一律在 pod 锁里判定。 */
async function recoverTerminal(context, action, demandId) {
    await refuseWithoutDemand(context, action, demandId);
    return withDemandPodMutation(context, demandId, async () => dispatchTerminalRecovery(context, demandId, await decideLifecycleRecovery(context, action, demandId)));
}
/** 完成与取消的 recover 按判定做哪一步。 */
async function dispatchTerminalRecovery(context, demandId, { residue, journal, handle }) {
    switch (residue.kind) {
        case "replay":
            if (journal.status !== "usable" || journal.journal.verify === null)
                failResidueDispatch();
            return applyTerminalLocked(context, journal.journal.plan, journal.journal.verify, "recover");
        case "finish-terminal":
            if (handle === null)
                failResidueDispatch();
            return finishTerminalFromWorkspace(context, handle, residue.sealed);
        case "settle-absent":
            return residue.residue
                ? settleArchivedFromWorkspace(context, demandId, false)
                : archivedOutcome(context, demandId);
        case "undo-continue":
            return settleArchivedFromWorkspace(context, demandId, true);
        default:
            failResidueDispatch();
    }
}
/** 取消的原因在取消事件里：终态的根上最后一个事件就是它（判定已经核对过它的标识是派生的那一个）。 */
function cancellationReasonOf(handle) {
    let event;
    try {
        event = upcastDemandEventSourcingStoredEvent(handle.loaded.aggregate.lastEvent);
    }
    catch (error) {
        if (error instanceof ModuleError) {
            fail("io-failure", "event-stream", "$demandRoot", { cause: error });
        }
        throw error;
    }
    if (event.eventType !== "lifecycle.demand-cancelled") {
        fail("precondition-failed", "terminal-commit-mismatch", "$demandRoot");
    }
    return event.data.reason;
}
async function derivedTerminalFacts(context, handle, sealedTerminal) {
    const { loaded } = handle;
    const state = loaded.aggregate.state;
    const action = state.lifecycle === "cancelled" ? "cancel" : "complete";
    const ids = sealedTerminal ??
        deriveLifecycleIds(loaded.identity.demandId, action, loaded.aggregate.streamRevision - 1);
    const claim = await readClaim(context, loaded.identity.source.requirementId);
    if (claim === null)
        fail("recovery-required", "claim-state-vanished", "$board");
    const supplements = [];
    for (const lineage of state.supplements ?? []) {
        const attached = await readClaim(context, lineage.requirementId);
        if (attached === null)
            fail("recovery-required", "claim-state-vanished", "$board");
        supplements.push(Object.freeze({ lineage, claim: attached }));
    }
    return Object.freeze({
        action,
        eventId: ids.eventId,
        commitId: ids.commitId,
        claim,
        supplements: Object.freeze(supplements),
        reason: action === "cancel" ? cancellationReasonOf(handle) : null,
    });
}
/**
 * 从终态的根推出的计划（B21）：标识见 `DerivedTerminalFacts`，取消的原因取自取消事件，需求包取自身份与看板。它不写进
 * 日志，只交给同一组步骤函数；`expectedStateDigest`、`completion`、`archive.sourcePayloadTreeDigest` 与
 * `configDigest` 只在写日志与应用前的核对里有意义，这里填的是现在的值。
 */
function derivedTerminalPlan(context, handle, facts, observationDigest, archive) {
    const { loaded } = handle;
    const plannedPackage = (lineage, claim) => Object.freeze({
        requirementId: lineage.requirementId,
        expectedClaimStateDigest: claim.digest,
        claimStateRevision: claim.state.revision,
        recordRef: lineage.recordRef,
        recordDigest: lineage.recordDigest,
    });
    return Object.freeze({
        action: facts.action,
        demandId: loaded.identity.demandId,
        expectedStreamRevision: loaded.aggregate.streamRevision - 1,
        expectedStateDigest: loaded.aggregate.stateDigest,
        eventId: facts.eventId,
        commitId: facts.commitId,
        reason: facts.reason,
        completion: null,
        package: plannedPackage(loaded.identity.source, facts.claim),
        ...(facts.supplements.length === 0
            ? {}
            : {
                supplements: facts.supplements.map(({ lineage, claim }) => plannedPackage(lineage, claim)),
            }),
        verify: Object.freeze({ observationDigest }),
        archive: Object.freeze({
            archiveRef: archive.archiveRef,
            sourcePayloadTreeDigest: archive.payloadTreeDigest,
        }),
        windowIds: [...demandWindowIds(loaded.aggregate.state)],
        configDigest: context.snapshot.configDigest,
    });
}
/**
 * 归档还没封、日志又不能用时封进归档的 verify 报告（裁决 R3）：恢复时按完成时的那组门重新取——负载隐私
 * 重新扫描（取消的原因此刻已在提交里），`requirement-coverage` 不看生命周期照样评估。门此时不过也照样封：
 * 终态事件已经提交，无法撤销，清单如实数出没过的门。
 */
async function completionTimeVerify(context, handle, claim) {
    const rootSnapshot = await readDemandRootSnapshot(handle.demandRoot, context.signal);
    const payload = await readPayloadFiles(handle.demandRoot, rootSnapshot.payload, context.signal);
    return evaluateVerifyGates({
        workspaceRoot: context.root,
        ledgerRoot: context.ledgerRoot,
        snapshot: context.snapshot,
        demandRoot: handle.demandRoot,
        loaded: handle.loaded,
        claim,
        windowIds: demandWindowIds(handle.loaded.aggregate.state),
        payloadBlockers: payloadPrivacyBlockers(payloadTexts(payload)),
        completionGateSet: true,
        signal: context.signal,
    });
}
/**
 * 终态事件已提交而日志不能用（B21 的 T1 到 T4，以及续接放回了根、事件还没写的 K1——两者盘面相同、做的事
 * 相同）：`sealed` 时沿用绑定这个终态事件的归档，否则重新取 verify 报告、找回终态事件、封档；之后与照日志
 * 重放同一段，删根前比对负载摘要。
 */
async function finishTerminalFromWorkspace(context, handle, sealed) {
    const demandId = handle.loaded.identity.demandId;
    if (sealed) {
        const located = await findLatestDemandArchive(context.ledgerRoot, demandId, context.signal);
        if (located === null ||
            located.manifest.terminalEvent.eventId !== handle.loaded.aggregate.lastEvent.eventId) {
            fail("precondition-failed", "terminal-commit-mismatch", "$archive");
        }
        const facts = await derivedTerminalFacts(context, handle, located.manifest.terminalEvent);
        const plan = derivedTerminalPlan(context, handle, facts, located.manifest.verify.observationDigest, {
            archiveRef: located.archiveRef,
            payloadTreeDigest: located.manifest.payload.treeDigest,
        });
        await settleSealedArchive(context.ledgerRoot, demandId, located.archiveRef, context.signal);
        return finishTerminalSteps(context, plan, Object.freeze({
            terminal: located.manifest.terminalEvent,
            archive: archiveReceipt(located.archiveRef, located.manifest),
            committed: false,
            residual: false,
        }), "recover");
    }
    const facts = await derivedTerminalFacts(context, handle, null);
    const verify = await completionTimeVerify(context, handle, facts.claim);
    const rootSnapshot = await readDemandRootSnapshot(handle.demandRoot, context.signal);
    const plan = derivedTerminalPlan(context, handle, facts, verify.observationDigest, {
        archiveRef: demandArchiveRef(demandId, handle.loaded.aggregate.streamRevision),
        payloadTreeDigest: rootSnapshot.payloadTreeDigest,
    });
    const terminal = await findEventReceipt(context, handle, plan.commitId);
    const archive = await sealArchive(context, handle, plan, terminal, verify);
    return finishTerminalSteps(context, plan, Object.freeze({ terminal, archive, committed: false, residual: false }), "recover");
}
/**
 * 已经收尾、什么都不用清的归档（日志与临时名字的目录都不在）：照 1.4.4 从归档清单与现在的认领状态读回
 * 回执，调用多少次都一样；事务的状态什么都不写，只静默刷新派生页面。
 */
async function archivedOutcome(context, demandId) {
    const located = await findLatestDemandArchive(context.ledgerRoot, demandId, context.signal);
    if (located === null)
        failResidueDispatch();
    // 进程可能死在最后一次改认领与刷新页面之间而日志已经不在：照样把派生页面刷一遍，调用的人就收敛了。
    await refreshDerivedPagesQuietly(context, demandId);
    const claim = await readClaim(context, located.manifest.requirementId);
    if (claim === null)
        fail("recovery-required", "claim-state-vanished", "$board");
    return Object.freeze({
        disposition: "recovered",
        demandId,
        terminalEvent: located.manifest.terminalEvent,
        archive: archiveReceipt(located.archiveRef, located.manifest),
        package: packageReceipt(claim, manifestLineage(located.manifest)),
        releasedClaims: 0,
    });
}
/** 需求包已经按归档的结局到位（判定核对过）：先把它的名字落盘再沿用，后面要删日志。 */
async function settledArchivedPackage(context, demandId, outcome, member) {
    const source = await readClaim(context, member.requirementId);
    if (source === null)
        fail("recovery-required", "claim-state-vanished", "$board");
    const state = source.state;
    const settled = outcome === "completed"
        ? state.status === "archived" && state.archive?.demandId === demandId
        : state.status === "withdrawn" && state.claim?.demandId === demandId;
    // 判定已经核对过认领按结局到位；不是这样就是判定与派发对不上。
    if (!settled)
        failResidueDispatch();
    await settleReusedClaimState(context, source);
    return packageReceipt(source, { recordRef: member.recordRef, recordDigest: member.recordDigest });
}
/**
 * 根已退役、归档与认领都已到位（B21 的 T5r、T5、K0、K1c），或续接放回了根而续接事件还没写、日志又不能用
 * （K1r，`retireRestoredRoot`：续接的请求只在日志里，于是把根退回归档——先核对它的负载摘要等于归档的，
 * 用户可以再续接一次）。清掉退役与放回到一半的目录、落盘、删日志；回执取自归档清单。
 */
async function settleArchivedFromWorkspace(context, demandId, retireRestoredRoot) {
    const located = await findLatestDemandArchive(context.ledgerRoot, demandId, context.signal);
    if (located === null)
        failResidueDispatch();
    const manifest = located.manifest;
    await settleSealedArchive(context.ledgerRoot, demandId, located.archiveRef, context.signal);
    await releaseDemandHandle(context);
    if (retireRestoredRoot) {
        await retireDemandRoot(context.root, demandId, manifest.payload.treeDigest, context.signal);
    }
    await settleAbsentDemandRoot(context.root, demandId, context.signal);
    const packageState = await settledArchivedPackage(context, demandId, manifest.outcome, manifest.package);
    for (const supplement of manifest.supplements ?? []) {
        await settledArchivedPackage(context, demandId, manifest.outcome, supplement);
    }
    await refreshDerivedPagesQuietly(context, demandId);
    await deleteLifecycleJournal(context.root, demandId, context.signal);
    return Object.freeze({
        disposition: "recovered",
        demandId,
        terminalEvent: manifest.terminalEvent,
        archive: archiveReceipt(located.archiveRef, manifest),
        package: packageState,
        releasedClaims: 0,
    });
}
/** 读回归档算判断的失败：已归类的失败说成"没算出来"；中止、`unexpected` 与没有原因的错误照原样上抛。 */
function isUnavailableArchiveRead(error) {
    if (error instanceof OperationAbortedError)
        return false;
    if (error instanceof WakeflowError)
        return error.code !== "unexpected";
    return error instanceof ModuleError || errorReasonOf(error) !== null;
}
/**
 * 完成与取消的返回里"需要你看的"（1.4.8；取消 1.4.12 批 E2a，L10 G1）：从刚封好的归档读回历史算这条 Demand 的
 * 判断——完成、恢复与找到归档已封的应用都只有归档可读，所以三者的回答相同。收尾不是确认点，最后一次接受可能同一个
 * 调用里就归档；Controller 的收尾汇报原样列出这几行，再给页面的位置（相对账本根）。续接过的 Demand 只数上一次收尾
 * 之后记下的回答（上一份归档的名字就是那次终态提交的流修订）。归档读不回时是 `unavailable`，收尾照样成立。这个界只靠
 * 归档的名字、不另存：手动删掉的上一份归档让它那几个回答再数一次，上一次收尾没给出数（`unavailable`、1.4.8 之前
 * 的完成）时它之前的回答从此不数。
 */
async function closingAttention(context, outcome, archives) {
    const language = context.snapshot.model.presentation.language;
    const page = demandArchivePageRef(outcome.archive.archiveRef);
    const earlier = archives.filter((ref) => ref < outcome.archive.archiveRef).at(-1);
    try {
        const judgment = await readArchivedDemandJudgment(context.ledgerRoot, outcome.archive.archiveRef, context.signal, earlier === undefined ? {} : { answersShownThrough: demandArchiveStreamRevision(earlier) });
        const rendered = renderDemandAttention({
            items: judgment.attention,
            language,
            scope: "demand",
            acceptsBeforeJudgmentFacts: judgment.acceptsBeforeJudgmentFacts,
        });
        return { ...rendered, page, answersRecorded: judgment.answersRecorded };
    }
    catch (error) {
        if (!isUnavailableArchiveRead(error))
            throw error;
        return { ...renderUnavailableDemandAttention(language), page };
    }
}
/** 完成与取消共用一份规格，只差动作、两个结果种类与是否一次调用即应用。 */
function terminalSpec(action, kinds) {
    return {
        scope: "shared",
        // 完成可以一次调用（1.4 第 5 段 5b；用户 2026-11-16：归档之前不另作确认）：应用不带 planDigest 时就地
        // 推导计划、过完成的门，门不过什么都不写、以 preview 的形状交回阻塞项。取消是使用者的决定，照旧先预览。
        directApply: action === "complete",
        operationIdField: "operationId",
        open: (root, _request, _host, execution) => openSliceContext(root, execution),
        close: closeSliceContext,
        privateValues: (context) => [context.snapshot.ledgerRoot, context.ledgerRoot.absolutePath],
        plan: (context, request) => planTerminal(context, {
            action,
            demandId: request.demandId,
            reason: "reason" in request ? request.reason : null,
        }),
        apply: (context, _request, entry) => withDemandPodMutation(context, entry.plan.demandId, () => applyTerminalLocked(context, entry.plan, entry.verify, "apply")),
        recover: (context, demandId) => recoverTerminal(context, action, demandId),
        previewNext: { ready: `demand-${action}-apply` },
        result: {
            previewKind: kinds.preview,
            mutationKind: kinds.mutation,
            schemaVersion: WAKEFLOW_DEMAND_PUBLIC_SCHEMA_VERSION,
            previewBody: (_context, request, { facts }) => ({
                demandId: request.demandId,
                verify: facts.verify === null
                    ? null
                    : { observationDigest: facts.verify.observationDigest, gates: facts.verify.gates },
                archiveRef: facts.archiveRef,
                ...(facts.earlierArchive === null ? {} : { earlierArchive: facts.earlierArchive }),
            }),
            mutation: async (context, { outcome }) => {
                const archives = await listDemandArchiveRefs(context.ledgerRoot, outcome.demandId, context.signal);
                const earlierArchive = await earlierArchiveIssueOf(context, archives, outcome.archive.archiveRef, true);
                return {
                    body: {
                        disposition: outcome.disposition,
                        demandId: outcome.demandId,
                        terminalEvent: outcome.terminalEvent,
                        archive: outcome.archive,
                        package: outcome.package,
                        releasedClaims: outcome.releasedClaims,
                        attention: await closingAttention(context, outcome, archives),
                        ...(earlierArchive === null ? {} : { earlierArchive }),
                    },
                    next: await nextAfterMutation(context, outcome.demandId),
                };
            },
        },
    };
}
/** `wakeflow_complete_demand` 的规格。 */
export const COMPLETE_DEMAND_SPEC = terminalSpec("complete", {
    preview: "WakeflowDemandCompletionPreview",
    mutation: "WakeflowDemandCompletionMutation",
});
/** `wakeflow_cancel_demand` 的规格。 */
export const CANCEL_DEMAND_SPEC = terminalSpec("cancel", {
    preview: "WakeflowDemandCancellationPreview",
    mutation: "WakeflowDemandCancellationMutation",
});
function readyContinuation(plan) {
    return readyPlan(plan, planDigest(plan), null);
}
/** 配置里的 pod（只取 continue 需要的 id 与 lifecycle）；已不存在即 null。 */
function configuredPod(context, podId) {
    const pod = Object.hasOwn(context.snapshot.indexes.podById, podId)
        ? context.snapshot.indexes.podById[podId]
        : undefined;
    return pod === undefined ? null : Object.freeze({ podId: pod.podId, lifecycle: pod.lifecycle });
}
async function planContinue(context, input) {
    const demandId = input.demandId;
    const handle = await openDemandHandleOrSignpost(context, demandId);
    // 根在时续接本来就被挡住；它若停在被打断的事务上，点名出口。根不在时不问：续接可以接手“根已退役、
    // 终态日志还在”的状态，自己改写那份日志。
    if (handle !== null) {
        await failIfDemandInterrupted(context, demandId, demandRootReadingOf(handle.loaded));
    }
    const archive = await findLatestDemandArchive(context.ledgerRoot, demandId, context.signal);
    const claim = archive === null ? null : await readClaim(context, archive.manifest.requirementId);
    const requested = input.continuation.requirementId ?? null;
    const supplement = requested === null ? null : await supplementCandidate(context, requested);
    const attached = await Promise.all((archive?.manifest.supplements ?? []).map(async (member) => Object.freeze({ member, claim: await readClaim(context, member.requirementId) })));
    const criteriaTotal = await realEnvironmentCriteriaMember(context, archive, requested, supplement);
    const blockers = deriveContinueBlockers({
        rootPresent: handle !== null,
        archiveOutcome: archive?.manifest.outcome ?? null,
        demandId,
        claim: claim?.state ?? null,
        supplement: {
            kind: input.continuation.kind,
            requirementId: requested,
            claim: supplement?.claim?.state ?? null,
            record: supplement?.record ?? null,
            sourceRequirementId: archive?.manifest.requirementId ?? null,
            ...criteriaTotal,
        },
        attachedSupplements: attached.map(({ member, claim: state }) => ({
            requirementId: member.requirementId,
            claim: state?.state ?? null,
        })),
        otherActiveDemandId: archive === null ? null : await activeDemandOnPod(context, archive.manifest.podId, demandId),
        archivedPodId: archive?.manifest.podId ?? null,
        pod: archive === null ? null : configuredPod(context, archive.manifest.podId),
        textBlockers: textPrivacyBlockers("summary", input.continuation.summary),
    });
    if (blockers.length > 0 || archive === null || claim === null)
        return blockedPlan(blockers, null);
    const ids = deriveLifecycleIds(demandId, "continue", archive.manifest.terminalEvent.streamRevision);
    return readyContinuation(Object.freeze({
        action: "continue",
        demandId,
        archiveRef: archive.archiveRef,
        archiveManifestDigest: archive.manifest.manifestDigest,
        payloadTreeDigest: archive.manifest.payload.treeDigest,
        expectedStreamRevision: archive.manifest.terminalEvent.streamRevision,
        eventId: ids.eventId,
        commitId: ids.commitId,
        continuation: Object.freeze({
            kind: input.continuation.kind,
            summary: input.continuation.summary,
        }),
        package: Object.freeze({
            requirementId: archive.manifest.requirementId,
            expectedClaimStateDigest: claim.digest,
            ...manifestLineage(archive.manifest),
        }),
        ...plannedSupplement(requested, supplement),
        ...plannedAttached(attached),
        configDigest: context.snapshot.configDigest,
    }));
}
/**
 * 测试模式是 real-environment 时，这一个 supplement 包并入之后 Demand 的验收标准总数（1.4.11）：源需求、归档
 * 清单里此前并入的与这一个，各自从已核对的不可变需求正文读出。没有要并入的包、别的模式、或有一份读不回时不给
 * 这一项——读不回的包另有阻塞项或在之后的步骤被拒绝，这里不替它们下结论。
 */
async function realEnvironmentCriteriaMember(context, archive, requested, supplement) {
    const record = supplement?.record ?? null;
    if (archive === null || requested === null || record === null)
        return {};
    if (record.testingMode !== "real-environment")
        return {};
    const manifest = archive.manifest;
    const lineages = [
        { requirementId: manifest.requirementId, recordDigest: manifest.package.recordDigest },
        ...(manifest.supplements ?? []).map((member) => ({
            requirementId: member.requirementId,
            recordDigest: member.recordDigest,
        })),
        { requirementId: requested, recordDigest: record.recordDigest },
    ];
    let total = 0;
    for (const lineage of lineages) {
        const items = await readRequirementPackageItems(context.ledgerRoot, lineage, context.signal);
        if (items === null)
            return {};
        total += items.criteria.length;
    }
    return Object.freeze({ realEnvironmentCriteria: total });
}
/** 续接要并入的 supplement 包：看板状态与 Ledger 记录里决定它能不能并入的事实。 */
async function supplementCandidate(context, requirementId) {
    const claim = await readClaim(context, requirementId);
    const loaded = claim === null ? null : await loadPackage(context, requirementId);
    return Object.freeze({
        claim,
        record: loaded === null
            ? null
            : Object.freeze({
                recordRef: loaded.recordRef,
                recordDigest: loaded.recordDigest,
                programMatches: loaded.record.programId === context.snapshot.model.program.programId,
                demandType: loaded.record.demandType,
                supplements: loaded.record.supplements ?? null,
                testingMode: loaded.record.testingDecision.mode,
            }),
    });
}
/** 计划的 `supplement`：请求里给了包才有这一项；走到这里时阻塞项已经保证它 pending 且记录与看板一致。 */
function plannedSupplement(requirementId, candidate) {
    if (requirementId === null || candidate?.claim == null || candidate.record === null)
        return {};
    return {
        supplement: Object.freeze({
            requirementId,
            expectedClaimStateDigest: candidate.claim.digest,
            recordRef: candidate.record.recordRef,
            recordDigest: candidate.record.recordDigest,
        }),
    };
}
/** 计划的 `attached`：归档清单里此前并入的 supplement 包；没有时不写这一项。 */
function plannedAttached(attached) {
    const planned = attached.flatMap(({ member, claim }) => claim === null
        ? []
        : [
            Object.freeze({
                requirementId: member.requirementId,
                expectedClaimStateDigest: claim.digest,
                recordRef: member.recordRef,
                recordDigest: member.recordDigest,
            }),
        ]);
    return planned.length === 0 ? {} : { attached: planned };
}
async function planDecision(context, input) {
    const demandId = input.demandId;
    const handle = await openDemandHandleOrSignpost(context, demandId);
    const state = handle?.loaded.aggregate.state;
    if (state === undefined) {
        await failIfDemandInterrupted(context, demandId, { root: "absent" });
    }
    else if (state.lifecycle !== "active" && handle !== null) {
        await failIfDemandInterrupted(context, demandId, demandRootReadingOf(handle.loaded));
    }
    const blockers = deriveDecisionBlockers({
        rootPresent: handle !== null,
        lifecycle: state?.lifecycle ?? null,
        awaitingDecision: state?.awaitingDecision !== undefined,
        textBlockers: textPrivacyBlockers("decision", input.decision.text),
        ...(state === undefined || awaitedTestContractDecisionTarget(state) === null
            ? {}
            : { testContractChoice: { chosenOption: input.decision.chosenOption } }),
    });
    if (blockers.length > 0 || handle === null || state?.awaitingDecision === undefined)
        return blockedPlan(blockers, null);
    const ids = deriveLifecycleIds(demandId, "record-decision", handle.loaded.aggregate.streamRevision);
    return readyContinuation(Object.freeze({
        action: "record-decision",
        demandId,
        expectedStreamRevision: handle.loaded.aggregate.streamRevision,
        eventId: ids.eventId,
        commitId: ids.commitId,
        escalationEventId: state.awaitingDecision.escalationEventId,
        decision: Object.freeze({
            text: input.decision.text,
            chosenOption: input.decision.chosenOption,
        }),
        configDigest: context.snapshot.configDigest,
    }));
}
async function restoredPayload(context, plan) {
    const payload = await readArchivePayload(context.ledgerRoot, plan.archiveRef, context.signal);
    const digest = computePayloadTreeDigest(payload.map((file) => ({
        resourcePath: file.resourcePath,
        byteCount: file.bytes.byteLength,
        digest: file.digest,
    })));
    if (digest !== plan.payloadTreeDigest)
        fail("precondition-failed", "archive-payload-drift", "$archive");
    return payload;
}
/**
 * 步骤 3（续接）：需求包回到由本 Demand 认领；已 claimed 即 current。源需求包与此前并入的 supplement 包是
 * archived → claimed（`reclaim`），这次并入的 supplement 包是 pending → claimed（`claim`）。
 */
async function claimPackageForDemand(context, demandId, member, transition) {
    const source = await readClaim(context, member.requirementId);
    if (source === null)
        fail("recovery-required", "claim-state-vanished", "$board");
    const lineage = { recordRef: member.recordRef, recordDigest: member.recordDigest };
    if (source.state.status === "claimed" && source.state.claim?.demandId === demandId) {
        await settleReusedClaimState(context, source);
        return packageReceipt(source, lineage);
    }
    const next = transition === "reclaim"
        ? reclaimRequirementPackage(source.state, demandId, now(context))
        : claimRequirementPackage(source.state, demandId, now(context));
    await replaceRequirementClaimStateFile(context.root, source, next, context.signal);
    const reread = await readClaim(context, member.requirementId);
    if (reread === null)
        fail("recovery-required", "claim-state-vanished", "$board");
    return packageReceipt(reread, lineage);
}
async function applyContinue(context, plan) {
    return withDemandPodMutation(context, plan.demandId, async (podId) => {
        await assertNoActiveDemand(context.root, context.signal, plan.demandId, podId);
        return applyContinueLocked(context, plan, "apply");
    });
}
/**
 * 续接的计划同样是锁外算的（见 `assertTerminalPlanCurrent`）：过期的续接会把更早的归档放回到一个之后又
 * 完成或取消过的 Demand 上。写日志之前核对：日志里已经是这份计划就照做；否则根必须不在，最近的归档就是
 * 计划要放回的那一份。
 */
async function assertContinuePlanCurrent(context, plan) {
    if (await journalHoldsPlan(context, plan.demandId, planDigest(plan)))
        return;
    if (await demandRootExists(context.root, plan.demandId))
        failPlanStale();
    const latest = await findLatestDemandArchive(context.ledgerRoot, plan.demandId, context.signal);
    if (latest === null ||
        latest.archiveRef !== plan.archiveRef ||
        latest.manifest.manifestDigest !== plan.archiveManifestDigest) {
        failPlanStale();
    }
}
async function applyContinueLocked(context, plan, disposition) {
    const demandId = plan.demandId;
    if (disposition === "apply")
        await assertContinuePlanCurrent(context, plan);
    await writeLifecycleJournal(context.root, { plan, verify: null }, context.signal);
    await releaseDemandHandle(context);
    await restoreDemandRoot(context.root, plan.demandId, await restoredPayload(context, plan), context.signal);
    const handle = await openDemandHandle(context, demandId, { reload: true });
    if (handle === null)
        fail("recovery-required", "demand-root-restore", "$demandRoot");
    let event;
    let committed = false;
    if (handle.loaded.aggregate.state.lifecycle === "completed") {
        const appended = await appendLifecycleEvent(context, handle, Object.freeze({
            commandType: "lifecycle.continue-demand",
            commandVersion: 1,
            demandId,
            eventId: plan.eventId,
            recordedAt: now(context),
            continuation: Object.freeze({
                kind: plan.continuation.kind,
                summary: plan.continuation.summary,
                archiveRef: plan.archiveRef,
                archiveManifestDigest: plan.archiveManifestDigest,
                previousStreamRevision: plan.expectedStreamRevision,
                ...(plan.supplement === undefined
                    ? {}
                    : {
                        supplement: Object.freeze({
                            requirementId: plan.supplement.requirementId,
                            recordRef: plan.supplement.recordRef,
                            recordDigest: plan.supplement.recordDigest,
                        }),
                    }),
            }),
        }), plan.commitId, plan.expectedStreamRevision);
        event = appended.receipt;
        committed = appended.committed;
    }
    else {
        event = await findEventReceipt(context, handle, plan.commitId);
    }
    const packageState = await claimPackageForDemand(context, demandId, plan.package, "reclaim");
    for (const member of plan.attached ?? []) {
        await claimPackageForDemand(context, demandId, member, "reclaim");
    }
    const supplementState = plan.supplement === undefined
        ? null
        : await claimPackageForDemand(context, demandId, plan.supplement, "claim");
    await refreshDerivedPagesQuietly(context, demandId);
    await deleteLifecycleJournal(context.root, plan.demandId, context.signal);
    return Object.freeze({
        disposition: disposition === "recover" ? "recovered" : committed ? "continued" : "current",
        action: "continue",
        demandId,
        event,
        package: packageState,
        ...(supplementState === null ? {} : { supplement: supplementState }),
    });
}
async function applyDecision(context, plan) {
    const demandId = plan.demandId;
    const handle = await openDemandHandle(context, demandId, { reload: true });
    if (handle === null)
        fail("precondition-failed", "demand-root-absent", "$demandRoot");
    const appended = await appendLifecycleEvent(context, handle, Object.freeze({
        commandType: "lifecycle.record-decision",
        commandVersion: 1,
        demandId,
        eventId: plan.eventId,
        recordedAt: now(context),
        decision: Object.freeze({
            escalationEventId: plan.escalationEventId,
            text: plan.decision.text,
            chosenOption: plan.decision.chosenOption,
        }),
    }), plan.commitId, plan.expectedStreamRevision);
    return Object.freeze({
        disposition: appended.committed ? "decision-recorded" : "current",
        action: "record-decision",
        demandId,
        event: appended.receipt,
        package: null,
    });
}
/** 续接事件：按派生标识找到的提交与它带的续接（放回的归档与这一次并入的 supplement 包）。 */
async function findContinueEvent(context, handle, commitId) {
    let commit;
    try {
        commit = await new DemandEventSourcingRepository(handle.demandRoot).findCommitById(commitId, signalOptions(context.signal));
    }
    catch (error) {
        mapCommandError(error);
    }
    if (commit === null)
        fail("precondition-failed", "terminal-commit-mismatch", "$demandRoot");
    let event;
    try {
        event = upcastDemandEventSourcingStoredEvent(commit.events[0]);
    }
    catch (error) {
        if (error instanceof ModuleError) {
            fail("io-failure", "event-stream", "$demandRoot", { cause: error });
        }
        throw error;
    }
    if (event.eventType !== "lifecycle.demand-continued") {
        fail("precondition-failed", "terminal-commit-mismatch", "$demandRoot");
    }
    return Object.freeze({
        receipt: Object.freeze({
            eventId: commit.events[0].eventId,
            streamRevision: commit.lastStreamRevision,
            commitId: commit.commitId,
        }),
        continuation: event.data.continuation,
    });
}
/**
 * 续接事件已写、认领还没全回来而日志不能用（B21 的 K2、K3a）：源需求包与此前并入的包取自续接放回的那份
 * 归档的清单，这一次并入的 supplement 包取自续接事件；逐个要回来（已由本 Demand 认领的照旧沿用），再删日志。
 * 根已经是 active，不再占新的 pod，所以不过活动 Demand 守卫。
 */
async function finishContinueFromWorkspace(context, handle) {
    const demandId = handle.loaded.identity.demandId;
    const located = await findLatestDemandArchive(context.ledgerRoot, demandId, context.signal);
    if (located === null)
        failResidueDispatch();
    const manifest = located.manifest;
    const ids = deriveLifecycleIds(demandId, "continue", manifest.terminalEvent.streamRevision);
    const { receipt, continuation } = await findContinueEvent(context, handle, ids.commitId);
    if (continuation.archiveManifestDigest !== manifest.manifestDigest) {
        fail("precondition-failed", "terminal-commit-mismatch", "$demandRoot");
    }
    const packageState = await claimPackageForDemand(context, demandId, manifest.package, "reclaim");
    for (const member of manifest.supplements ?? []) {
        await claimPackageForDemand(context, demandId, member, "reclaim");
    }
    const supplementState = continuation.supplement === undefined
        ? null
        : await claimPackageForDemand(context, demandId, continuation.supplement, "claim");
    await refreshDerivedPagesQuietly(context, demandId);
    await deleteLifecycleJournal(context.root, demandId, context.signal);
    return Object.freeze({
        disposition: "recovered",
        action: "continue",
        demandId,
        event: receipt,
        package: packageState,
        ...(supplementState === null ? {} : { supplement: supplementState }),
    });
}
/**
 * continue 的 recover：照能用的续接日志重放（放回根之前先过活动 Demand 守卫），或在续接事件已写时按工作区
 * 把认领要回来。判定在 pod 锁里，理由见 `decideLifecycleRecovery`。
 */
async function recoverContinuation(context, demandId) {
    await refuseWithoutDemand(context, "continue", demandId);
    return withDemandPodMutation(context, demandId, async (podId) => {
        const { residue, journal, handle } = await decideLifecycleRecovery(context, "continue", demandId);
        if (residue.kind === "replay") {
            if (journal.status !== "usable" || journal.journal.verify !== null)
                failResidueDispatch();
            await assertNoActiveDemand(context.root, context.signal, demandId, podId);
            return applyContinueLocked(context, journal.journal.plan, "recover");
        }
        if (residue.kind === "finish-continue") {
            if (handle === null)
                failResidueDispatch();
            return finishContinueFromWorkspace(context, handle);
        }
        failResidueDispatch();
    });
}
/** `wakeflow_continue_demand` 的规格：续接与记录决定共用一个工具；recover 只接手续接。 */
export const CONTINUE_DEMAND_SPEC = {
    scope: "shared",
    operationIdField: "operationId",
    open: (root, _request, _host, execution) => openSliceContext(root, execution),
    close: closeSliceContext,
    privateValues: (context) => [context.snapshot.ledgerRoot, context.ledgerRoot.absolutePath],
    plan: (context, request) => request.action === "continue" ? planContinue(context, request) : planDecision(context, request),
    apply: (context, _request, plan) => plan.action === "continue" ? applyContinue(context, plan) : applyDecision(context, plan),
    recover: recoverContinuation,
    previewNext: { ready: "demand-continuation-apply" },
    result: {
        previewKind: "WakeflowDemandContinuationPreview",
        mutationKind: "WakeflowDemandContinuationMutation",
        schemaVersion: WAKEFLOW_DEMAND_PUBLIC_SCHEMA_VERSION,
        previewBody: (_context, request) => ({ action: request.action, demandId: request.demandId }),
        mutation: async (context, { outcome }) => ({
            body: {
                action: outcome.action,
                disposition: outcome.disposition,
                demandId: outcome.demandId,
                event: outcome.event,
                package: outcome.package,
                ...(outcome.supplement === undefined ? {} : { supplement: outcome.supplement }),
            },
            next: await nextAfterMutation(context, outcome.demandId),
        }),
    },
};
