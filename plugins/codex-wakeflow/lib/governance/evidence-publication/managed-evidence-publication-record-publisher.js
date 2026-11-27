import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { DurableDirectoryTreeCandidateError, inspectDirectoryTreeCandidate, } from "../../foundation/filesystem/durable-directory-tree-candidate.js";
import { DurableDirectoryTreePublicationError, publishDirectoryTreeCandidateDurably, } from "../../foundation/filesystem/durable-directory-tree-publication.js";
import { isPrivateDirectory } from "../../foundation/filesystem/private-node-policy.js";
import { RootedDirectoryError, } from "../../foundation/filesystem/rooted-directory.js";
import { RootedResourceParentHandle, RootedResourceParentHandleError, } from "../../foundation/filesystem/rooted-resource-parent-handle.js";
import { throwIfAborted } from "../../foundation/node/abort-signal.js";
import { admitWakeflowResourceOperation, WakeflowResourceProcessingContractError, } from "../../foundation/resource/resource-processing-contract.js";
import { deriveManagedEvidencePublicationRecordTreePlan, } from "../demand/managed-evidence/managed-evidence-publication-transaction.js";
import { ManagedEvidencePublicationTransactionStoreError, requireCurrentManagedEvidencePublicationTransaction, } from "../demand/managed-evidence/managed-evidence-publication-transaction-store.js";
import { createManagedEvidenceRecordResourceDeclaration } from "../evidence/managed-evidence-resource-catalog.js";
export class ManagedEvidencePublicationRecordPublisherError extends ModuleError {
    static code = "wakeflow-managed-evidence-publication-record-publisher";
}
const fail = failWith(ManagedEvidencePublicationRecordPublisherError);
function mapStoreError(error) {
    if (error.reason === "root-scope")
        fail("root-scope", "$demandRoot");
    fail("journal", "$journal");
}
async function requireJournal(root, transaction, signal, expectedNode) {
    try {
        return await requireCurrentManagedEvidencePublicationTransaction(root, transaction, expectedNode, signal === undefined ? undefined : { signal });
    }
    catch (error) {
        if (error instanceof ManagedEvidencePublicationTransactionStoreError) {
            mapStoreError(error);
        }
        throw error;
    }
}
async function nodeOrNull(root, resourcePath) {
    try {
        return (await root.inspectResourceOrNull(resourcePath, "$resource"))?.node ?? null;
    }
    catch (error) {
        if (error instanceof RootedDirectoryError)
            fail("root-scope", "$demandRoot", error);
        throw error;
    }
}
async function inspectPhysicalState(root, plan) {
    return Object.freeze({
        stageNode: await nodeOrNull(root, plan.candidateRootPath),
        finalNode: await nodeOrNull(root, plan.destinationRootPath),
    });
}
async function inspectTree(root, path, plan, expectedNode, owner, signal) {
    if (!isPrivateDirectory(expectedNode)) {
        fail(owner === "stage" ? "stage-conflict" : "final-conflict", `$${owner}`);
    }
    try {
        return await inspectDirectoryTreeCandidate(root, path, plan.directoryPlan, {
            expectedRootNode: expectedNode,
            ...(signal === undefined ? {} : { signal }),
        });
    }
    catch (error) {
        if (error instanceof DurableDirectoryTreeCandidateError) {
            fail(owner === "stage" ? "stage-conflict" : "final-conflict", `$${owner}`);
        }
        throw error;
    }
}
/** 把 final 的父目录项同步一次；任何句柄失败都是 durability-failure，final 本身原地不动。 */
async function syncFinalParent(root, plan) {
    let parent;
    try {
        parent = await RootedResourceParentHandle.open(root, plan.destinationRootPath, "$final");
    }
    catch (error) {
        if (error instanceof RootedResourceParentHandleError)
            fail("durability-failure", "$final", error);
        throw error;
    }
    let failure;
    try {
        await parent.sync();
    }
    catch (error) {
        failure = error;
    }
    try {
        await parent.close();
    }
    catch (error) {
        failure ??= error;
    }
    if (failure === undefined)
        return;
    if (failure instanceof RootedResourceParentHandleError)
        fail("durability-failure", "$final");
    throw failure;
}
function admitFinalPublish(transaction) {
    const declaration = createManagedEvidenceRecordResourceDeclaration(transaction.manifest.demandId, transaction.manifest.evidenceId);
    try {
        admitWakeflowResourceOperation(declaration.processing, "tree-publish-or-move");
    }
    catch (error) {
        if (error instanceof WakeflowResourceProcessingContractError) {
            fail("operation-failure", "$catalog", error);
        }
        throw error;
    }
}
function mapPublicationError(error) {
    if (error.reason === "destination-exists") {
        fail("destination-exists", "$final");
    }
    if (error.reason === "cross-device")
        fail("cross-device", "$final");
    if (error.reason === "durability-failure") {
        fail("durability-failure", "$final");
    }
    if (error.reason === "commit-uncertain") {
        fail("commit-uncertain", "$final");
    }
    if (error.reason === "source-changed" || error.reason === "source-conflict") {
        fail("stage-conflict", "$stage");
    }
    fail("operation-failure", "$final", error);
}
async function currentFinalOrNull(root, transaction, plan, journalNode, signal) {
    const physical = await inspectPhysicalState(root, plan);
    if (physical.stageNode !== null && physical.finalNode !== null) {
        fail("stage-conflict", "$stage");
    }
    if (physical.finalNode === null) {
        if (physical.stageNode === null)
            fail("commit-uncertain", "$final");
        return null;
    }
    const finalRecord = await inspectTree(root, plan.destinationRootPath, plan, physical.finalNode, "final", signal);
    await syncFinalParent(root, plan);
    await requireJournal(root, transaction, signal, journalNode);
    return finalRecord;
}
/**
 * 发布失败之后看是不是别的发布者已经把同一份记录发布好了：目的地已存在、来源变了、提交不确定这三种才看。
 * durability-failure 不在其列——rename 已经发生、同步却没有，final 可见也不算 current。
 */
async function concurrentFinalAfter(error, root, transaction, plan, journalNode) {
    if (error.reason === "destination-exists" ||
        error.reason === "source-changed" ||
        error.reason === "commit-uncertain") {
        return currentFinalOrNull(root, transaction, plan, journalNode, undefined);
    }
    return null;
}
/**
 * 发布之后把 final 读回来并复核日志：rename 已经发生，这里的任何核对失败都不能说"没发布"，一律是
 * commit-uncertain。
 */
async function readPublishedFinal(root, transaction, plan, journalNode) {
    try {
        const finalNode = await nodeOrNull(root, plan.destinationRootPath);
        if (finalNode === null)
            fail("commit-uncertain", "$final");
        const finalRecord = await inspectTree(root, plan.destinationRootPath, plan, finalNode, "final", undefined);
        await requireJournal(root, transaction, undefined, journalNode);
        return finalRecord;
    }
    catch (error) {
        if (error instanceof ManagedEvidencePublicationRecordPublisherError) {
            fail("commit-uncertain", "$final", error);
        }
        throw error;
    }
}
/** 发布或幂等读取journal绑定的immutable final record；不检查或追加Event。 */
export async function publishManagedEvidencePublicationRecord(demandRootValue, transaction, options = {}) {
    throwIfAborted(options.signal);
    const stored = await requireJournal(demandRootValue, transaction, options.signal);
    const plan = deriveManagedEvidencePublicationRecordTreePlan(transaction);
    const physical = await inspectPhysicalState(demandRootValue, plan);
    if (physical.finalNode !== null) {
        if (physical.stageNode !== null)
            fail("stage-conflict", "$stage");
        const finalRecord = await inspectTree(demandRootValue, plan.destinationRootPath, plan, physical.finalNode, "final", options.signal);
        await syncFinalParent(demandRootValue, plan);
        await requireJournal(demandRootValue, transaction, options.signal, stored.source.node);
        return Object.freeze({
            disposition: "current",
            transactionDigest: stored.transactionDigest,
            finalRecord,
            publication: null,
        });
    }
    if (physical.stageNode === null)
        fail("stage-missing", "$stage");
    const stage = await inspectTree(demandRootValue, plan.candidateRootPath, plan, physical.stageNode, "stage", options.signal);
    admitFinalPublish(transaction);
    await requireJournal(demandRootValue, transaction, options.signal, stored.source.node);
    let publication;
    try {
        publication = await publishDirectoryTreeCandidateDurably(demandRootValue, stage, plan.destinationRootPath, options.signal === undefined ? undefined : { signal: options.signal });
    }
    catch (error) {
        if (error instanceof DurableDirectoryTreePublicationError) {
            const concurrent = await concurrentFinalAfter(error, demandRootValue, transaction, plan, stored.source.node);
            if (concurrent !== null) {
                return Object.freeze({
                    disposition: "current",
                    transactionDigest: stored.transactionDigest,
                    finalRecord: concurrent,
                    publication: null,
                });
            }
            mapPublicationError(error);
        }
        throw error;
    }
    const finalRecord = await readPublishedFinal(demandRootValue, transaction, plan, stored.source.node);
    return Object.freeze({
        disposition: "published",
        transactionDigest: stored.transactionDigest,
        finalRecord,
        publication,
    });
}
