import { failWith, ModuleError } from "../error/module-error.js";
import { inspectDirectoryTreeCandidate } from "./directory-tree-candidate-inspection.js";
import { DurableDirectoryTreeCandidateError, } from "./directory-tree-candidate-plan.js";
import { DurableResourceRenameError, renameResourceDurably } from "./durable-resource-rename.js";
import { sameFileNodeSnapshot } from "./file-node-snapshot.js";
import { throwIfAborted } from "../node/abort-signal.js";
/** 目录树整体发布失败时返回的稳定、脱敏错误。 */
export class DurableDirectoryTreePublicationError extends ModuleError {
    static code = "wakeflow-durable-directory-tree-publication";
    /** 重命名提交之后的失败：目录树可能已经发布，也可能没有。 */
    commitUncertain;
    constructor(reason, path, options) {
        super(reason, path, options);
        this.commitUncertain = reason === "commit-uncertain" || reason === "durability-failure";
    }
}
const fail = failWith(DurableDirectoryTreePublicationError);
function mapCandidateError(error, afterCommit) {
    if (afterCommit)
        fail("commit-uncertain", "$destinationResourcePath", error);
    if (error.reason === "source-changed") {
        fail("source-changed", "$sourceResourcePath", error);
    }
    fail("source-conflict", "$sourceResourcePath", error);
}
function mapRenameError(error) {
    if (error.reason === "destination-exists") {
        fail("destination-exists", "$destinationResourcePath", error);
    }
    if (error.reason === "cross-device") {
        fail("cross-device", "$destinationResourcePath", error);
    }
    if (error.reason === "source-not-found" || error.reason === "source-changed") {
        fail("source-changed", "$sourceResourcePath", error);
    }
    if (error.reason === "source-symlink" || error.reason === "source-not-supported") {
        fail("source-conflict", "$sourceResourcePath", error);
    }
    if (error.reason === "durability-failure") {
        fail("durability-failure", "$destinationResourcePath", error);
    }
    if (error.reason === "commit-uncertain" ||
        error.reason === "rename-failure" ||
        error.reason === "close-failure") {
        fail("commit-uncertain", "$destinationResourcePath", error);
    }
    fail("operation-failure", "$destinationResourcePath", error);
}
/**
 * 在同一 `RootedDirectory` 内，将清单已闭合的候选目录树发布到尚不存在的最终路径。
 * 调用方必须持有同时覆盖源路径和目标路径的领域锁。候选是本层签发的结果，不再复验：提交前的
 * 闭合检查按它的根节点与计划重新观察目录树。
 */
export async function publishDirectoryTreeCandidateDurably(root, candidate, destinationResourcePath, options = {}) {
    throwIfAborted(options.signal);
    let inspected;
    try {
        inspected = await inspectDirectoryTreeCandidate(root, candidate.candidateRootPath, candidate.plan, {
            expectedRootNode: candidate.rootNode,
            ...(options.signal === undefined ? {} : { signal: options.signal }),
        });
    }
    catch (error) {
        if (error instanceof DurableDirectoryTreeCandidateError) {
            mapCandidateError(error, false);
        }
        throw error;
    }
    let moved;
    try {
        moved = await renameResourceDurably(root, candidate.candidateRootPath, destinationResourcePath, {
            expectedSourceNode: inspected.rootNode,
            ...(options.signal === undefined ? {} : { signal: options.signal }),
        });
    }
    catch (error) {
        if (error instanceof DurableResourceRenameError)
            mapRenameError(error);
        throw error;
    }
    if (moved.kind !== "directory") {
        fail("commit-uncertain", "$destinationResourcePath");
    }
    let finalInspection;
    try {
        finalInspection = await inspectDirectoryTreeCandidate(root, destinationResourcePath, candidate.plan, {
            expectedRootNode: moved.node,
        });
    }
    catch (error) {
        if (error instanceof DurableDirectoryTreeCandidateError) {
            mapCandidateError(error, true);
        }
        throw error;
    }
    if (!sameFileNodeSnapshot(moved.node, finalInspection.rootNode)) {
        fail("commit-uncertain", "$destinationResourcePath");
    }
    return Object.freeze({
        sourceResourcePath: candidate.candidateRootPath,
        plan: candidate.plan,
        rootNode: finalInspection.rootNode,
    });
}
