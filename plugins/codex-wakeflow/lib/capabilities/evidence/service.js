import { openWakeflowWorkspaceAuthority } from "../../configuration/wakeflow-workspace-authority.js";
import { ModuleError } from "../../foundation/error/module-error.js";
import { readStableRootResourceTree, StableResourceTreeReadError, } from "../../foundation/filesystem/stable-resource-tree-read.js";
import { parseByteCount } from "../../foundation/numeric/byte-count.js";
import { deriveDemandRouteNext } from "../../governance/controller/demand-controller-route.js";
import { closeDemandOperationAuthorityContext, DemandOperationAuthorityContextError, failDemandOperationContext, failIfDemandArchived, openDemandOperationAuthorityContext, } from "../../governance/demand/demand-operation-authority-context.js";
import { DemandEventSourcingRepository } from "../../governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import { ManagedEvidenceCapturePlanningService, ManagedEvidenceCapturePlanningServiceError, } from "../../governance/evidence-publication/managed-evidence-capture-planning-service.js";
import { ManagedEvidencePublicationApplicationService, ManagedEvidencePublicationApplicationServiceError, } from "../../governance/evidence-publication/managed-evidence-publication-application-service.js";
import { computeManagedEvidencePublicationTransactionDigest, createManagedEvidencePublicationTransaction, } from "../../governance/demand/managed-evidence/managed-evidence-publication-transaction.js";
import { planManagedEvidenceRecordTree } from "../../governance/evidence/managed-evidence-record-tree-plan.js";
import { managedEvidenceRecordAddress } from "../../governance/evidence/managed-evidence-resource-paths.js";
import { fail, failIo, failLockUnavailable } from "../../kernel/error.js";
import { withWorkspaceLockOrRefuse } from "../../kernel/workspace-locks.js";
import { WAKEFLOW_DEMAND_TREE_CAPACITY } from "../../kernel/limits.js";
import { DEMAND_RECOVERY_TOOLS } from "../../kernel/next-projection.js";
import { WAKEFLOW_RECORD_EVIDENCE_PUBLIC_SCHEMA_VERSION, } from "./contract.js";
import { deriveDemandCapacityBlockers, MANAGED_EVIDENCE_RECORD_EVENT_OCCUPANCY, deriveEvidencePlanDigest, evidencePlanSummary, } from "./decide.js";
import { signalOptions } from "../../foundation/node/abort-signal.js";
import { deriveManagedEvidenceEventIdentity } from "../../governance/evidence/managed-evidence-event-identity.js";
async function openContext(root, options) {
    const { snapshot } = await openWakeflowWorkspaceAuthority(root, {
        ledger: false,
        signal: options.signal,
    });
    return Object.freeze({ root, snapshot, options });
}
function privateValues(context) {
    const values = new Set([context.snapshot.ledgerRoot]);
    for (const entry of context.snapshot.placements.roots) {
        values.add(entry.absolutePath);
        if (entry.realPath !== null)
            values.add(entry.realPath);
    }
    return values;
}
/**
 * kind 与来源不配时路径指到 `kind` 字段：选择本身不配（文件来源配 `transcript`）与观察到的记录
 * 不带 transcript 都是改 kind 就能过的请求问题（gate-log §13.134，收 §13.133 G12）。
 */
const PLANNING_FAILURE_TABLE = Object.freeze({
    input: ["invalid-request", "selection", "$request.selection"],
    config: ["precondition-failed", "config-authority", "$request.root"],
    demand: ["precondition-failed", "demand-authority", "$request.demandId"],
    "source-root": ["precondition-failed", "source-root", "$request.selection.source"],
    source: ["precondition-failed", "source-missing", "$request.selection.source"],
    "source-type": ["precondition-failed", "source-type", "$request.selection"],
    "source-changed": ["precondition-failed", "source-changed", "$request.selection"],
    capacity: ["precondition-failed", "capacity", "$request.selection"],
    kind: ["invalid-request", "kind-source-mismatch", "$request.selection.kind"],
});
function mapPlanningError(error) {
    if (error instanceof ManagedEvidenceCapturePlanningServiceError) {
        // 表外的计划原因（时间、清单、操作失败）是证据计划自己的不变量：一个固定的 unexpected，服务的原因在
        // `causeReason`（L24）。
        const [code, reason, path] = PLANNING_FAILURE_TABLE[error.reason] ?? [
            "unexpected",
            "evidence-planning",
            "$request",
        ];
        fail(code, reason, path, { cause: error });
    }
    throw error;
}
/**
 * RC8（层次计划 §10.8）：应用服务的每个原因都有固定的公开回答，服务的原因是 `causeReason`。意思相同的
 * 与计划表同一行；发布的各段（journal、stage、event-sourcing、final、closure）是同一个
 * `evidence-publication` 前置条件，服务没交回结果是内部不变量（`unexpected`）。
 */
const APPLICATION_FAILURE_TABLE = Object.freeze({
    transaction: ["unexpected", "transaction", "$plan"],
    config: ["precondition-failed", "config-authority", "$request.root"],
    demand: ["precondition-failed", "demand-authority", "$request.demandId"],
    "source-root": ["precondition-failed", "source-root", "$request.selection.source"],
    "operation-failure": ["unexpected", "evidence-publication", "$request.demandId"],
});
function mapApplicationError(error, mode, demandId) {
    if (error instanceof ManagedEvidencePublicationApplicationServiceError) {
        const details = { authority: error.publicationAuthority };
        if (error.reason === "aborted") {
            fail("io-failure", "aborted", "$signal", { cause: error, details });
        }
        // 记录撞上被打断的发布：点名接手的 recover；recover 自己撞上就不是再调 recover 能修的。
        if (error.reason === "recovery-required" && mode === "apply") {
            fail("recovery-required", "evidence-publication-pending", "$request.demandId", {
                cause: error,
                details: { ...details, tool: DEMAND_RECOVERY_TOOLS.evidence, demandId },
            });
        }
        const [code, reason, path] = APPLICATION_FAILURE_TABLE[error.reason] ?? [
            "precondition-failed",
            "evidence-publication",
            "$request.demandId",
        ];
        fail(code, reason, path, { cause: error, details });
    }
    throw error;
}
/** 事件流读不出：仓库自己的错误或它下面任何模块的错误，都是同一个 I/O 失败。 */
function mapRepositoryError(error) {
    if (error instanceof ModuleError) {
        fail("io-failure", "event-stream", "$request.demandId", { cause: error });
    }
    throw error;
}
function mapContextError(error) {
    if (error instanceof DemandOperationAuthorityContextError) {
        failDemandOperationContext(error, "$request.demandId");
    }
    throw error;
}
async function withDemandContext(context, demandId, use) {
    let demand;
    try {
        demand = await openDemandOperationAuthorityContext(context.root, demandId, context.options.signal);
    }
    catch (error) {
        mapContextError(error);
    }
    let result;
    let failure;
    let succeeded = false;
    try {
        result = await use(demand);
        succeeded = true;
    }
    catch (error) {
        failure = error;
    }
    let closeFailure;
    try {
        await closeDemandOperationAuthorityContext(demand);
    }
    catch (error) {
        closeFailure = error;
    }
    if (failure !== undefined)
        throw failure;
    if (closeFailure !== undefined) {
        fail("io-failure", "demand-root-close", "$request.demandId", { cause: closeFailure });
    }
    if (!succeeded)
        fail("unexpected", "demand-context", "$request.demandId");
    return result;
}
/** 归档读 Demand 根整树的容量（kernel 常量）：与 demand 切片的归档读取同一组上限，切片之间不互相导入。 */
const DEMAND_TREE_CAPACITY = Object.freeze({
    maximumEntries: WAKEFLOW_DEMAND_TREE_CAPACITY.maximumEntries,
    maximumDepth: WAKEFLOW_DEMAND_TREE_CAPACITY.maximumDepth,
    maximumFiles: WAKEFLOW_DEMAND_TREE_CAPACITY.maximumFiles,
    maximumFileBytes: parseByteCount(WAKEFLOW_DEMAND_TREE_CAPACITY.maximumFileBytes, "$tree.maximumFileBytes"),
    maximumTotalBytes: parseByteCount(WAKEFLOW_DEMAND_TREE_CAPACITY.maximumTotalBytes, "$tree.maximumTotalBytes"),
});
/** 整树读取因容量失败的原因：当前 Demand 树本身已经超出，再记什么都归档不了。 */
const DEMAND_TREE_CAPACITY_REASONS = new Set([
    "entry-limit",
    "depth-limit",
    "file-count",
    "file-bytes",
    "total-bytes",
]);
/** 读不出当前 Demand 树是 I/O；读的时候一直在变由 `failIo` 报成可重试的 `read-changed`（L24）。 */
function mapDemandTreeReadError(error) {
    failIo("demand-root-read", "$request.demandId", error);
}
/** `resourcePath` 的祖先目录里当前树还没有的个数：记录会把它们一并建出来。 */
function absentAncestorCount(resourcePath, present) {
    const segments = resourcePath.split("/");
    let absent = 0;
    for (let length = 1; length < segments.length; length += 1) {
        if (!present.has(segments.slice(0, length).join("/")))
            absent += 1;
    }
    return absent;
}
/**
 * 计划记录会给 Demand 根增加的成员：记录目录自身、缺失的前缀目录、清单与 payload 的目录和文件，再加上
 * 记录事件追加到事件存储的 commit、index 与 snapshot。
 */
function plannedRecordOccupancy(plan, present) {
    let record;
    try {
        record = planManagedEvidenceRecordTree(plan.manifest);
    }
    catch (error) {
        if (error instanceof ModuleError) {
            fail("unexpected", "record-tree-plan", "$plan", { cause: error });
        }
        throw error;
    }
    const members = record.directoryPlan.directories.length + record.directoryPlan.files.length;
    const event = MANAGED_EVIDENCE_RECORD_EVENT_OCCUPANCY;
    return Object.freeze({
        entries: 1 + absentAncestorCount(record.destinationRootPath, present) + members + event.entries,
        files: record.directoryPlan.files.length + event.files,
        totalBytes: Number(record.directoryPlan.totalBytes) + event.totalBytes,
    });
}
/**
 * 累计容量（open-items W10）：用归档的容量读当前 Demand 根整树，加上计划记录的成员，超出的上限成为阻塞项。
 * 当前树本身已经读不下时阻塞项带读取给出的上限名。同内容已记录的重放不增加成员，调用方不查。
 */
async function deriveDemandCapacityBlockersFor(context, demandId, plan) {
    return withDemandContext(context, demandId, async (demand) => {
        let tree;
        try {
            tree = await readStableRootResourceTree(demand.demandRoot, {
                ...DEMAND_TREE_CAPACITY,
                ...signalOptions(context.options.signal),
            });
        }
        catch (error) {
            if (error instanceof StableResourceTreeReadError) {
                if (DEMAND_TREE_CAPACITY_REASONS.has(error.reason)) {
                    return Object.freeze([`demand-capacity:${error.reason}`]);
                }
                mapDemandTreeReadError(error);
            }
            throw error;
        }
        const present = new Set(tree.entries.map((entry) => entry.resourcePath));
        return deriveDemandCapacityBlockers({
            entries: tree.entries.length,
            files: tree.files.length,
            totalBytes: Number(tree.totalFileBytes),
        }, plannedRecordOccupancy(plan, present));
    });
}
async function planEvidence(context, request) {
    const demandId = request.demandId;
    let preview;
    try {
        preview = await new ManagedEvidenceCapturePlanningService(context.root).preview(demandId, request.selection, {
            ...(context.options.clock === undefined ? {} : { clock: context.options.clock }),
            ...signalOptions(context.options.signal),
        });
    }
    catch (error) {
        // 计划先打开 Demand：已归档（或取消）的 Demand 在这里得到 `demand-archived` 与结局（1.4.12 E2a，L10 D1）。
        if (error instanceof ManagedEvidenceCapturePlanningServiceError) {
            await failIfDemandArchived(context.root, demandId, error, "$request.demandId", context.options.signal);
        }
        mapPlanningError(error);
    }
    if (preview.status === "blocked") {
        return Object.freeze({
            status: "blocked",
            blockers: preview.blockers,
            plan: null,
            digest: null,
            facts: null,
        });
    }
    if (preview.existing === null) {
        const blockers = await deriveDemandCapacityBlockersFor(context, demandId, preview.plan);
        if (blockers.length > 0) {
            return Object.freeze({
                status: "blocked",
                blockers,
                plan: null,
                digest: null,
                facts: null,
            });
        }
    }
    return Object.freeze({
        status: "ready",
        blockers: Object.freeze([]),
        plan: Object.freeze({ capturePlan: preview.plan, recorded: preview.existing }),
        digest: deriveEvidencePlanDigest(preview.plan),
        facts: null,
    });
}
function eventReceipt(commit, eventId) {
    const stored = commit.events.find((event) => event.eventId === eventId);
    if (stored === undefined)
        fail("unexpected", "evidence-event-missing", "$result");
    return Object.freeze({
        eventId: stored.eventId,
        streamRevision: stored.streamRevision,
        commitId: commit.commitId,
    });
}
/** 结果里列出的引用对至多这么多（结果 Schema 的 `maxItems` 同数）；目录来源超出时截断并写明。 */
const EVIDENCE_REFS_MAXIMUM = 32;
/**
 * 报告引用这份记录时写的那几对（open-items I23 ②）：每个存下的文件一对，按 payload 次序——路径相对 Demand 根
 * （`artifacts/managed-evidence/<evidenceId>/payload/<文件>`），摘要是清单逐文件记下的那个文件字节的 SHA-256，
 * 也就是导入核对引用时比的值。记录级的两个摘要标识记录本身，不是引用。
 */
function evidenceCitation(manifest) {
    const payloadRoot = managedEvidenceRecordAddress(manifest.evidenceId).payloadRootRef;
    const files = manifest.payload.treeManifest.files;
    return Object.freeze({
        evidenceRefCount: files.length,
        evidenceRefsTruncated: files.length > EVIDENCE_REFS_MAXIMUM,
        evidenceRefs: Object.freeze(files
            .slice(0, EVIDENCE_REFS_MAXIMUM)
            .map((file) => Object.freeze({ ref: `${payloadRoot}/${file.ref}`, digest: file.digest }))),
    });
}
function completionPublication(completion) {
    const manifest = completion.transaction.manifest;
    return Object.freeze({
        evidenceId: manifest.evidenceId,
        kind: manifest.kind,
        manifestDigest: manifest.manifestDigest,
        payloadArtifactDigest: manifest.payload.artifactDigest,
        ...evidenceCitation(manifest),
        event: eventReceipt(completion.commit, completion.transaction.demandEventSourcingAppend.eventId),
        stateDigest: completion.loaded.aggregate.stateDigest,
    });
}
/**
 * 同内容已记录：从聚合摘要与派生的 Commit 身份回放收据，不再读来源也不写任何东西。引用对取自 apply 刚重算的
 * 计划清单，不另读存下的清单：记录标识由 payload 的制品摘要派生，而那个摘要是整份树清单的规范摘要，标识相同
 * 即逐文件的路径与摘要相同，回放给出的就是记下时给出的那几对。
 */
async function replayRecorded(context, demandId, recorded, manifest) {
    const identity = deriveManagedEvidenceEventIdentity(recorded.evidenceId);
    return withDemandContext(context, demandId, async (demand) => {
        let commit;
        try {
            commit = await new DemandEventSourcingRepository(demand.demandRoot).findCommitById(identity.commitId, signalOptions(context.options.signal));
        }
        catch (error) {
            mapRepositoryError(error);
        }
        if (commit === null)
            fail("precondition-failed", "evidence-commit-missing", "$request");
        return Object.freeze({
            disposition: "already-recorded",
            demandId,
            publication: Object.freeze({
                evidenceId: recorded.evidenceId,
                kind: recorded.kind,
                manifestDigest: recorded.manifestDigest,
                payloadArtifactDigest: recorded.payloadArtifactDigest,
                ...evidenceCitation(manifest),
                event: eventReceipt(commit, identity.eventId),
                stateDigest: demand.loaded.aggregate.stateDigest,
            }),
        });
    });
}
async function applyEvidence(context, demandId, plan) {
    if (plan.recorded !== null) {
        return replayRecorded(context, demandId, plan.recorded, plan.capturePlan.manifest);
    }
    const identity = deriveManagedEvidenceEventIdentity(plan.capturePlan.manifest.evidenceId);
    let transaction;
    try {
        transaction = createManagedEvidencePublicationTransaction({
            capturePlan: plan.capturePlan,
            eventId: identity.eventId,
            commitId: identity.commitId,
        });
    }
    catch (error) {
        if (error instanceof ModuleError) {
            fail("unexpected", "transaction", "$plan", { cause: error });
        }
        throw error;
    }
    let completion;
    try {
        completion = await new ManagedEvidencePublicationApplicationService(context.root).apply(transaction, computeManagedEvidencePublicationTransactionDigest(transaction), { ...signalOptions(context.options.signal), writer: context.options.writer ?? null });
    }
    catch (error) {
        mapApplicationError(error, "apply", demandId);
    }
    return Object.freeze({
        disposition: "recorded",
        demandId,
        publication: completionPublication(completion),
    });
}
/**
 * 证据的记录与它的 recover 在一把锁里先后进行（ADR-0033 的 `evidence-publication`）。没有它，另一个窗口
 * 跟着 status 的 `demand-recovery` 调 recover 时，会把一次还在跑的记录接过去做完，原来那次调用随后以
 * 对不上的盘面失败（真实进程里量出来的，§13.293）。等不到锁是可重试的冲突：有一次记录或恢复正在进行；
 * 别的拿不到锁（锁文件不安全、卷不支持）不是冲突，由内核的锁出口分类（L24）。
 */
function withEvidencePublicationLock(context, operation) {
    return withWorkspaceLockOrRefuse(context.root, "evidence-publication", operation, (error) => {
        if (error.reason === "timeout") {
            fail("concurrency-conflict", "evidence-lock", "$request.demandId", {
                cause: error,
                retryable: true,
            });
        }
        failLockUnavailable("evidence-lock", "$request.demandId", error);
    }, signalOptions(context.options.signal));
}
async function recoverEvidence(context, demandId) {
    let recovered;
    try {
        recovered = await new ManagedEvidencePublicationApplicationService(context.root).recover(demandId, { ...signalOptions(context.options.signal), writer: context.options.writer ?? null });
    }
    catch (error) {
        mapApplicationError(error, "recover", demandId);
    }
    if (recovered.disposition === "completed") {
        return Object.freeze({
            disposition: "recovered",
            demandId,
            publication: completionPublication(recovered),
        });
    }
    return Object.freeze({
        disposition: recovered.disposition === "retired-stale" ? "retired" : "healthy",
        demandId,
        publication: null,
    });
}
/** 变更后的 `next` 直接来自当前 Controller 路由；证据记录本身不改变前沿。 */
async function nextAfterMutation(context, demandId) {
    return withDemandContext(context, demandId, (demand) => deriveDemandRouteNext(demand.demandRoot, demand.ledgerRoot, demand.loaded, {
        errorPath: "$request.demandId",
        signal: context.options.signal,
    }));
}
/** `wakeflow_record_evidence` 的规格：一次调用即应用；记录与恢复都在证据发布锁里。 */
export const RECORD_EVIDENCE_SPEC = {
    scope: "shared",
    directApply: true,
    operationIdField: "demandId",
    open: (root, _request, _host, execution) => openContext(root, execution),
    privateValues,
    plan: planEvidence,
    apply: (context, request, plan) => withEvidencePublicationLock(context, () => applyEvidence(context, request.demandId, plan)),
    recover: (context, demandId) => withEvidencePublicationLock(context, () => recoverEvidence(context, demandId)),
    previewNext: { ready: "evidence-record-apply" },
    result: {
        previewKind: "WakeflowRecordEvidencePreview",
        mutationKind: "WakeflowRecordEvidenceMutation",
        schemaVersion: WAKEFLOW_RECORD_EVIDENCE_PUBLIC_SCHEMA_VERSION,
        previewBody: (_context, request, { plan }) => ({
            demandId: request.demandId,
            plan: plan === null ? null : evidencePlanSummary(plan.capturePlan, plan.recorded !== null),
        }),
        mutation: async (context, { outcome }) => ({
            body: {
                disposition: outcome.disposition,
                demandId: outcome.demandId,
                publication: outcome.publication,
            },
            next: await nextAfterMutation(context, outcome.demandId),
        }),
    },
};
