import { callerControllerPodId } from "../../configuration/wakeflow-config-authority-snapshot.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { parseJsonValue } from "../../foundation/data/json-value.js";
import { ModuleError } from "../../foundation/error/module-error.js";
import { removeRootedDirectoryTree } from "../../foundation/filesystem/rooted-directory-tree-removal.js";
import { WakeflowResourceProcessingContractError } from "../../foundation/resource/resource-processing-contract.js";
import { parseUtcInstant } from "../../foundation/time/utc-instant.js";
import { computeDemandEventStreamCommitDigest } from "../../governance/demand/event-sourcing/demand-event-stream-commit.js";
import { createDemandAuthority } from "../../governance/demand/model/demand-authority.js";
import { createDemandIdentity } from "../../governance/demand/model/demand-identity.js";
import { parseRequirementLineageReference } from "../../governance/ledger/requirement-lineage.js";
import { assertNoActiveDemand } from "../../governance/demand/publication/demand-active-guard.js";
import { assertDemandOperationConfigCurrentOrFail } from "../../governance/demand/demand-operation-authority-context.js";
import { withPodMutation } from "../../governance/pod/pod-mutation-lock.js";
import { DemandEventSourcingPublicationServiceError } from "../../governance/demand/publication/demand-event-sourcing-publication-contract.js";
import { publishDemandFromPackage, readPendingDemandPublication, recoverDemandPublication, } from "../../governance/demand/publication/demand-event-sourcing-publication-service.js";
import { createDemandEventSourcingPublicationTransaction, } from "../../governance/demand/publication/demand-event-sourcing-publication-transaction.js";
import { createLedgerAuthorityMemberReference } from "../../governance/ledger/ledger-authority-reader.js";
import { LedgerAuthorityStoreError, } from "../../governance/ledger/ledger-authority-store-contract.js";
import { fail, failIo, WakeflowError } from "../../kernel/error.js";
import { readRequirementClaimState, refreshRequirementBoardIndexQuietly, } from "../../governance/ledger/requirement-board.js";
import { closeSliceContext, demandRootExists, nextAfterMutation, now, openSliceContext, } from "./context.js";
import { signalOptions } from "../../foundation/node/abort-signal.js";
import { retireDemandRoot } from "./archive.js";
import { WAKEFLOW_DEMAND_PUBLIC_SCHEMA_VERSION } from "./contract.js";
import { deriveCreationBlockers, deriveDemandCreationIds } from "./decide.js";
/** 预演身份与权威关系用的固定时间；不发布。 */
const DRAFT_INSTANT = parseUtcInstant("2000-01-01T00:00:00.000Z");
export async function loadPackage(context, requirementId) {
    try {
        return await context.store.loadRequirement(requirementId, signalOptions(context.signal));
    }
    catch (error) {
        if (error instanceof LedgerAuthorityStoreError) {
            if (error.reason === "not-found")
                return null;
            failIo("ledger", "$ledger", error);
        }
        throw error;
    }
}
/**
 * ADR-0011 D7 按 ADR-0010 D3 收窄：一个 pod 同一时刻只推进一个 Demand。返回该 pod 上
 * 另一个活动 Demand 的标识，没有即 null；`excluding` 让 continue 忽略自己。
 */
export async function activeDemandOnPod(context, podId, excluding) {
    try {
        await assertNoActiveDemand(context.root, context.signal, excluding, podId);
        return null;
    }
    catch (error) {
        if (error instanceof WakeflowError && error.reason === "pod-busy") {
            // 守卫保证 details 带占用者；没有就不是这里能解释的错误，原样上抛。
            const demandId = error.details?.demandId;
            if (demandId !== undefined)
                return demandId;
        }
        throw error;
    }
}
async function openCreateContext(root, execution) {
    const context = await openSliceContext(root, execution);
    return Object.freeze({
        ...context,
        callerPodId: callerControllerPodId(context.snapshot, execution.caller),
    });
}
/**
 * 请求的 pod：显式的 `podId` 优先；省略时是认出的 Controller 自己的 pod（`callerControllerPodId`，只给这份配置里
 * 有的 pod），否则 primary pod——缺省从不报 `pod-unknown`；显式的、配置里不存在的 podId 在阻塞项里报出，不在这里抛。
 */
function requestedPod(context, podId) {
    const { podById, primaryPod } = context.snapshot.indexes;
    const requestedPodId = podId ?? context.callerPodId ?? primaryPod.pod.podId;
    const pod = Object.hasOwn(podById, requestedPodId) ? podById[requestedPodId] : undefined;
    return Object.freeze({ requestedPodId, pod: pod ?? null });
}
/**
 * 预览说出 Demand 开在哪个 pod，只在它不是 primary pod 时说（与计划同一个 `requestedPod`）：没有这一项的预览是给 primary
 * pod 的——认不出调用者时也是这样，Controller 由此知道要显式传 `podId`。别的调用者的预览与此前逐字节相同。
 */
function previewPod(context, podId) {
    const { pod } = requestedPod(context, podId);
    return pod === null || pod.placement === "primary"
        ? {}
        : { pod: Object.freeze({ podId: pod.podId, name: pod.name }) };
}
/** Demand 身份原样带着的请求成员（W，层次计划 §10.2）。 */
const DEMAND_TEXT_MEMBERS = new Set(["title", "goal", "completionDefinition"]);
function buildIdentityAndAuthority(context, demand, loaded, demandId, createdAt, podId) {
    try {
        const lineage = parseRequirementLineageReference({
            artifactKind: "wakeflow-requirement-lineage",
            schemaVersion: 1,
            requirementId: loaded.record.requirementId,
            recordRef: loaded.recordRef,
            recordDigest: loaded.recordDigest,
        });
        const identity = createDemandIdentity({
            programId: context.snapshot.model.program.programId,
            demandId,
            title: demand.title,
            goal: demand.goal,
            completionDefinition: demand.completionDefinition,
            demandType: loaded.record.demandType,
            source: lineage,
            podId,
        }, { clock: () => createdAt });
        const authority = createDemandAuthority(identity, {
            authorityRefs: loaded.documents.map((document) => createLedgerAuthorityMemberReference(loaded, document.path)),
            testingDecision: {
                mode: loaded.record.testingDecision.mode,
                summary: loaded.record.testingDecision.summary,
                environmentMemberRef: null,
            },
        });
        return Object.freeze({ identity, authority });
    }
    catch (error) {
        // 身份、谱系与权威三份记录的成员名互不相同，一个 catch 就能分出请求写的成员与需求包那一边。
        if (error instanceof ModuleError) {
            const member = error.path.startsWith("$/") ? (error.path.slice(2).split("/")[0] ?? "") : "";
            if (DEMAND_TEXT_MEMBERS.has(member)) {
                fail("invalid-request", "demand", `$request/demand${error.path.slice(1)}`, {
                    cause: error,
                });
            }
            fail("precondition-failed", "package-authority", "$request.requirementId", { cause: error });
        }
        throw error;
    }
}
function blocked(blockers, facts) {
    return Object.freeze({ status: "blocked", blockers, plan: null, digest: null, facts });
}
/**
 * 这份计划自己上一次被打断留下的创建：它不算"别的活动 Demand"，也不算"根已经在"——同一个请求再发
 * 一次就是把它做完（1.4 第 5 段 5a 的 B 行，ADR-0031）。标识由需求包与它的看板状态推出，所以认得出是
 * 不是自己的。没有就是 null。
 */
async function ownPendingCreation(context, ids) {
    if (ids === null)
        return null;
    return (await pendingPublicationOf(context, ids.demandId)) === null ? null : ids.demandId;
}
function creationIdsOf(requirementId, claim) {
    return claim === null ? null : deriveDemandCreationIds(requirementId, claim.digest);
}
/** Demand 根已经在、而它不是这份计划自己没做完的那一次创建。 */
async function foreignDemandRootExists(context, demandId, ownPendingDemandId) {
    return ownPendingDemandId === null && (await demandRootExists(context.root, demandId));
}
async function planCreate(context, input) {
    const claim = await readRequirementClaimState(context.root, input.requirementId, context.signal);
    const loaded = claim === null ? null : await loadPackage(context, input.requirementId);
    const programId = context.snapshot.model.program.programId;
    const { requestedPodId, pod } = requestedPod(context, input.podId);
    const ids = creationIdsOf(input.requirementId, claim);
    const ownPendingDemandId = await ownPendingCreation(context, ids);
    const blockers = [
        ...deriveCreationBlockers({
            claim: claim?.state ?? null,
            programMatches: loaded !== null && loaded.record.programId === programId,
            recordMatches: loaded !== null &&
                claim !== null &&
                loaded.recordDigest === claim.state.recordDigest &&
                loaded.record.programId === claim.state.programId,
            supplements: loaded?.record.supplements ?? null,
            pod: pod === null
                ? null
                : {
                    podId: pod.podId,
                    lifecycle: pod.lifecycle,
                    activeDemandId: await activeDemandOnPod(context, pod.podId, ownPendingDemandId),
                },
            requestedPodId,
        }),
    ];
    if (claim === null || loaded === null || ids === null) {
        return blocked(blockers, Object.freeze({ demandId: null }));
    }
    const facts = Object.freeze({ demandId: ids.demandId });
    const demand = Object.freeze({
        title: input.demand.title,
        goal: input.demand.goal,
        completionDefinition: input.demand.completionDefinition,
    });
    try {
        buildIdentityAndAuthority(context, demand, loaded, ids.demandId, DRAFT_INSTANT, requestedPodId);
    }
    catch (error) {
        // RC4：标题、目标或完成定义不合规与请求不合 Schema 一样，在预览里也是拒绝，不是阻塞项。
        if (error instanceof WakeflowError && error.code !== "invalid-request") {
            blockers.push(error.reason);
        }
        else
            throw error;
    }
    if (await foreignDemandRootExists(context, ids.demandId, ownPendingDemandId)) {
        blockers.push("demand-root-exists");
    }
    if (blockers.length > 0)
        return blocked(Object.freeze(blockers), facts);
    const plan = Object.freeze({
        action: "create",
        requirementId: input.requirementId,
        expectedClaimStateDigest: claim.digest,
        recordDigest: loaded.recordDigest,
        demandId: ids.demandId,
        eventId: ids.eventId,
        commitId: ids.commitId,
        demand,
        podId: requestedPodId,
        configDigest: context.snapshot.configDigest,
    });
    return Object.freeze({
        status: "ready",
        blockers: Object.freeze([]),
        plan,
        digest: computeCanonicalJsonSha256Digest(parseJsonValue(plan, "$plan")),
        facts,
    });
}
function mapPublicationError(error) {
    if (error instanceof DemandEventSourcingPublicationServiceError) {
        switch (error.reason) {
            case "cas-mismatch":
            case "lock-timeout":
                fail("concurrency-conflict", "publication", "$board", { cause: error, retryable: true });
                break;
            case "recovery-required":
                fail("recovery-required", "demand-publication", "$demandRoot", { cause: error });
                break;
            case "conflict":
            case "package-not-found":
            case "authority":
                fail("precondition-failed", "publication", "$request", { cause: error });
                break;
            default:
                fail("io-failure", "publication", "$demandRoot", { cause: error });
        }
    }
    // 发布存储的资源操作准入：它原来的改名把这里报成 `operation-failure`（I/O 一类）。
    if (error instanceof WakeflowResourceProcessingContractError) {
        fail("io-failure", "publication", "$demandRoot", { cause: error });
    }
    throw error;
}
function publicationReceipt(publication) {
    const commit = publication.loaded.firstCommit;
    const event = commit.events[0];
    const claim = publication.claim.state;
    if (commit.commitSequence !== 1 ||
        commit.lastStreamRevision !== 1 ||
        event.eventType !== "publication.demand-published" ||
        claim.status !== "claimed" ||
        claim.claim === null ||
        claim.claim.demandId !== publication.demandId) {
        fail("unexpected", "publication-receipt", "$demandRoot");
    }
    return Object.freeze({
        demandId: publication.demandId,
        identityDigest: publication.loaded.identityDigest,
        authorityDigest: publication.loaded.authorityDigest,
        commandDigest: commit.commandDigest,
        event: Object.freeze({ eventId: event.eventId, streamRevision: 1 }),
        commit: Object.freeze({
            commitId: commit.commitId,
            commitSequence: 1,
            commitDigest: computeDemandEventStreamCommitDigest(commit),
        }),
        stateDigest: event.resultingStateDigest,
        claim: Object.freeze({
            requirementId: claim.requirementId,
            stateRevision: claim.revision,
            stateDigest: publication.claim.digest,
        }),
    });
}
async function applyCreate(context, plan) {
    return withPodMutation(context.root, async () => {
        await assertDemandOperationConfigCurrentOrFail(context.root, context.snapshot, context.signal);
        return applyCreateLocked(context, plan);
    }, context.signal);
}
async function applyCreateLocked(context, plan) {
    const loaded = await loadPackage(context, plan.requirementId);
    if (loaded === null)
        fail("precondition-failed", "package-record-absent", "$ledger");
    // 上一次创建被打断时留下的标记带着当时的时间：沿用它，同一份计划就得到同一份事务，各步按"做过"重入。
    const pending = await pendingPublicationOf(context, plan.demandId);
    const at = pending === null ? now(context) : pending.identity.createdAt;
    const { identity, authority } = buildIdentityAndAuthority(context, plan.demand, loaded, plan.demandId, at, plan.podId);
    let transaction;
    try {
        // 事务只建一次，发布服务直接用这份事务。这一步没有 I/O：身份与权威已经解析过，拼出来的事务违反自己
        // 的关系是 Wakeflow 自己的错（`unexpected`，与证据的 `transaction` 相同，L24）。
        transaction = createDemandEventSourcingPublicationTransaction({
            identity,
            authority,
            eventId: plan.eventId,
            commitId: plan.commitId,
            recordedAt: at,
            expectedClaimStateDigest: plan.expectedClaimStateDigest,
        });
    }
    catch (error) {
        if (error instanceof ModuleError) {
            fail("unexpected", "transaction", "$plan", { cause: error });
        }
        throw error;
    }
    let publication;
    try {
        publication = await publishDemandFromPackage(context.root, context.store, transaction, signalOptions(context.signal));
    }
    catch (error) {
        mapPublicationError(error);
    }
    // 认领在发布事务里已经刷新过一次索引，但那一层不读配置：索引被删掉之后它只能按英文重建（L10）。
    await refreshRequirementBoardIndexQuietly(context.root, context.signal, context.snapshot.model.presentation.language);
    return Object.freeze({
        disposition: publication.wroteDemandRoot ? "created" : "current",
        demandId: publication.demandId,
        publication: publicationReceipt(publication),
    });
}
/** 这个 Demand 有没有一次还没收尾的创建（暂存根或 Demand 根里的发布标记）。 */
async function pendingPublicationOf(context, demandId) {
    try {
        return await readPendingDemandPublication(context.root, demandId, signalOptions(context.signal));
    }
    catch (error) {
        mapPublicationError(error);
    }
}
/**
 * 一次再也认领不了的创建（L10）：暂存或根已经在，需求包却在它认领之前被撤回、或被别的 Demand 认领。
 * 这个 Demand 从未认领过任何东西，暂存与根里只有创建自己写下的字节；重放只会一直报认领冲突，根留着，
 * pod 一直被占。出口是退役：删掉暂存，根先改名再删，然后以 `creation-abandoned` 说明没有可恢复的了。
 * 包仍可认领（pending 且摘要未变）或已经是这个 Demand 的，不归这里管。调用方持有这个 pod 的变更锁。
 */
async function abandonUnclaimableCreation(context, pending) {
    const source = await readRequirementClaimState(context.root, pending.requirementId, context.signal);
    const claimable = source !== null &&
        source.state.status === "pending" &&
        source.digest === pending.expectedClaimStateDigest;
    if (claimable || source?.state.claim?.demandId === pending.demandId)
        return;
    try {
        await removeRootedDirectoryTree(context.root, pending.stageRef, { missing: "ignore", ...signalOptions(context.signal) }, "$stage");
    }
    catch (error) {
        fail("io-failure", "demand-stage-remove", "$stage", { cause: error });
    }
    await retireDemandRoot(context.root, pending.demandId, pending.identityDigest, context.signal, {
        residual: true,
    });
    fail("precondition-failed", "creation-abandoned", "$request.operationId", {
        details: {
            requirementId: pending.requirementId,
            packageStatus: source?.state.status ?? "absent",
        },
    });
}
async function recoverCreate(context, demandId) {
    const pending = await pendingPublicationOf(context, demandId);
    if (pending === null)
        return recoverCreateLocked(context, demandId);
    return withPodMutation(context.root, async () => {
        await assertDemandOperationConfigCurrentOrFail(context.root, context.snapshot, context.signal);
        await assertNoActiveDemand(context.root, context.signal, demandId, pending.identity.podId);
        await abandonUnclaimableCreation(context, pending);
        return recoverCreateLocked(context, demandId);
    }, context.signal);
}
async function recoverCreateLocked(context, demandId) {
    let publication;
    try {
        publication = await recoverDemandPublication(context.root, context.store, demandId, signalOptions(context.signal));
    }
    catch (error) {
        if (error instanceof DemandEventSourcingPublicationServiceError &&
            error.reason === "not-found") {
            fail("not-found", "publication-absent", "$request.operationId", { cause: error });
        }
        mapPublicationError(error);
    }
    await refreshRequirementBoardIndexQuietly(context.root, context.signal, context.snapshot.model.presentation.language);
    return Object.freeze({
        disposition: "recovered",
        demandId,
        publication: publicationReceipt(publication),
    });
}
/** `wakeflow_create_demand` 的规格：认领即创建，一次调用即应用。 */
export const CREATE_DEMAND_SPEC = {
    scope: "shared",
    directApply: true,
    operationIdField: "operationId",
    open: (root, _request, _host, execution) => openCreateContext(root, execution),
    close: closeSliceContext,
    privateValues: (context) => [context.snapshot.ledgerRoot, context.ledgerRoot.absolutePath],
    plan: planCreate,
    apply: (context, _request, plan) => applyCreate(context, plan),
    recover: recoverCreate,
    previewNext: { ready: "demand-creation-apply" },
    result: {
        previewKind: "WakeflowDemandCreationPreview",
        mutationKind: "WakeflowDemandCreationMutation",
        schemaVersion: WAKEFLOW_DEMAND_PUBLIC_SCHEMA_VERSION,
        previewBody: (context, request, { facts }) => ({
            demandId: facts.demandId,
            requirementId: request.requirementId,
            ...previewPod(context, request.podId),
        }),
        mutation: async (context, { outcome }) => ({
            body: { disposition: outcome.disposition, publication: outcome.publication },
            next: await nextAfterMutation(context, outcome.demandId),
        }),
    },
};
