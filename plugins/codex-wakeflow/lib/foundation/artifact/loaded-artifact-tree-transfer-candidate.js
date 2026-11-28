import { failWith, ModuleError } from "../error/module-error.js";
import { joinDirectoryTreeCandidatePath } from "../filesystem/directory-tree-candidate-plan.js";
import { createDirectoryAtomically, DurableDirectoryMaterializationError, } from "../filesystem/durable-directory-materialization.js";
import { DurableDirectoryTreeCandidateError, inspectDirectoryTreeCandidate, inspectDirectoryTreeCandidateProgress, } from "../filesystem/durable-directory-tree-candidate.js";
import { copyFileToCandidateDurably, DurableFileCopyCandidateError, } from "../filesystem/durable-file-copy-candidate.js";
import { inspectLoadedArtifactTree, LoadedArtifactTreeIdentityError, } from "./loaded-artifact-tree-identity.js";
import { throwIfAborted } from "../node/abort-signal.js";
/** Loaded Artifact Tree candidate 物化失败的稳定、脱敏错误。 */
export class LoadedArtifactTreeTransferCandidateError extends ModuleError {
    static code = "wakeflow-loaded-artifact-tree-transfer-candidate";
}
const fail = failWith(LoadedArtifactTreeTransferCandidateError);
function mapSourceError(error) {
    if (error.reason === "root-scope")
        fail("source-root-scope", "$sourceRoot", error);
    if (error.reason === "entry-limit" ||
        error.reason === "depth-limit" ||
        error.reason === "file-count" ||
        error.reason === "file-bytes" ||
        error.reason === "total-bytes" ||
        error.reason === "ref-bytes") {
        fail("capacity", "$source", error);
    }
    if (error.reason === "input")
        fail("input", error.path, error);
    fail("source-changed", "$source", error);
}
async function inspectSource(root, plan, signal) {
    let identity;
    try {
        identity = await inspectLoadedArtifactTree(root, signal === undefined ? undefined : { signal });
    }
    catch (error) {
        if (error instanceof LoadedArtifactTreeIdentityError)
            mapSourceError(error);
        throw error;
    }
    if (identity.artifactDigest !== plan.artifactDigest) {
        fail("source-changed", "$source");
    }
    return identity;
}
function mapDirectoryError(error, allowExistingRoot) {
    if (allowExistingRoot && error.reason === "target-exists")
        return "existing";
    if (error.reason === "root-scope" || error.reason === "parent-changed") {
        fail("destination-root-scope", "$destinationRoot", error);
    }
    if (error.reason === "target-symlink" ||
        error.reason === "target-not-directory" ||
        error.reason === "parent-symlink" ||
        error.reason === "parent-not-directory" ||
        error.reason === "target-exists") {
        fail("candidate-conflict", "$candidate", error);
    }
    fail("operation-failure", "$candidate", error);
}
async function ensureCandidateRoot(root, plan, signal) {
    try {
        await createDirectoryAtomically(root, plan.candidateRootPath, {
            mode: plan.directoryPlan.directoryMode,
            ...(signal === undefined ? {} : { signal }),
        });
    }
    catch (error) {
        if (error instanceof DurableDirectoryMaterializationError) {
            if (mapDirectoryError(error, true) === "existing")
                return;
        }
        throw error;
    }
}
function mapCandidateInspectionError(error) {
    if (error.reason === "input")
        fail("input", error.path, error);
    if (error.reason === "capacity")
        fail("capacity", "$candidate", error);
    if (error.reason === "tree-conflict" || error.reason === "source-changed") {
        fail("candidate-conflict", "$candidate", error);
    }
    fail("operation-failure", "$candidate", error);
}
async function inspectProgress(root, plan, signal) {
    try {
        return await inspectDirectoryTreeCandidateProgress(root, plan.candidateRootPath, plan.directoryPlan, signal === undefined ? undefined : { signal });
    }
    catch (error) {
        if (error instanceof DurableDirectoryTreeCandidateError) {
            mapCandidateInspectionError(error);
        }
        throw error;
    }
}
async function materializeMissingDirectories(root, plan, missingDirectories, signal) {
    for (const directory of missingDirectories) {
        throwIfAborted(signal);
        try {
            await createDirectoryAtomically(root, joinDirectoryTreeCandidatePath(plan.candidateRootPath, directory), {
                mode: plan.directoryPlan.directoryMode,
                ...(signal === undefined ? {} : { signal }),
            });
        }
        catch (error) {
            if (error instanceof DurableDirectoryMaterializationError) {
                mapDirectoryError(error, false);
            }
            throw error;
        }
    }
}
function mapCopyError(error) {
    if (error.reason === "input")
        fail("input", error.path, error);
    if (error.reason === "capacity")
        fail("capacity", "$source", error);
    if (error.reason === "source-root-scope") {
        fail("source-root-scope", "$sourceRoot", error);
    }
    if (error.reason === "source-not-found" ||
        error.reason === "source-symlink" ||
        error.reason === "source-not-file" ||
        error.reason === "source-changed" ||
        error.reason === "source-mismatch") {
        fail("source-changed", "$source", error);
    }
    if (error.reason === "destination-root-scope") {
        fail("destination-root-scope", "$destinationRoot", error);
    }
    if (error.reason === "destination-parent" ||
        error.reason === "target-exists" ||
        error.reason === "candidate-changed" ||
        error.reason === "cleanup-failure") {
        fail("candidate-conflict", "$candidate", error);
    }
    fail("copy-failure", "$candidate", error);
}
async function copyMissingFiles(sourceRoot, destinationRoot, plan, missingFiles, signal) {
    const missing = new Set(missingFiles);
    const copied = [];
    for (const [index, plannedFile] of plan.directoryPlan.files.entries()) {
        if (!missing.has(plannedFile.path))
            continue;
        const copy = plan.copies[index];
        if (copy === undefined || copy.sourceResourcePath !== plannedFile.path) {
            fail("input", "$plan");
        }
        try {
            await copyFileToCandidateDurably(sourceRoot, destinationRoot, copy.sourceResourcePath, copy.candidateResourcePath, {
                byteCount: plannedFile.byteCount,
                digest: plannedFile.digest,
            }, {
                maximumBytes: plannedFile.byteCount,
                mode: plannedFile.mode,
                ...(signal === undefined ? {} : { signal }),
            });
        }
        catch (error) {
            if (error instanceof DurableFileCopyCandidateError)
                mapCopyError(error);
            throw error;
        }
        copied.push(plannedFile.path);
    }
    return Object.freeze(copied);
}
async function inspectCompleteCandidate(root, plan, signal) {
    try {
        return await inspectDirectoryTreeCandidate(root, plan.candidateRootPath, plan.directoryPlan, signal === undefined ? undefined : { signal });
    }
    catch (error) {
        if (error instanceof DurableDirectoryTreeCandidateError) {
            mapCandidateInspectionError(error);
        }
        throw error;
    }
}
/** 创建或精确补齐一棵 Loaded Artifact Tree candidate，并证明来源和候选均闭合。 */
export async function materializeLoadedArtifactTreeTransferCandidate(sourceRoot, destinationRoot, plan, options = {}) {
    // 计划由计划器编译（它在签发前自验一次），不再复验；来源树按计划的制品摘要重新观察。
    const { signal } = options;
    throwIfAborted(signal);
    await inspectSource(sourceRoot, plan, signal);
    await ensureCandidateRoot(destinationRoot, plan, signal);
    let progress = await inspectProgress(destinationRoot, plan, signal);
    await materializeMissingDirectories(destinationRoot, plan, progress.missingDirectories, signal);
    progress = await inspectProgress(destinationRoot, plan, signal);
    const copiedFiles = await copyMissingFiles(sourceRoot, destinationRoot, plan, progress.missingFiles, signal);
    const candidate = await inspectCompleteCandidate(destinationRoot, plan, signal);
    const sourceIdentity = await inspectSource(sourceRoot, plan, signal);
    throwIfAborted(signal);
    return Object.freeze({
        plan,
        sourceIdentity,
        candidate,
        copiedFiles,
    });
}
