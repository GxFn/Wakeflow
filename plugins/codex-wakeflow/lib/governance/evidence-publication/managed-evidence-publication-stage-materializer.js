import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { joinDirectoryTreeCandidatePath } from "../../foundation/filesystem/directory-tree-candidate-plan.js";
import { createFileAtomically, DurableAtomicFileWriteError, } from "../../foundation/filesystem/durable-atomic-file-write.js";
import { createDirectoryAtomically, DurableDirectoryMaterializationError, } from "../../foundation/filesystem/durable-directory-materialization.js";
import { DurableDirectoryTreeCandidateError, inspectDirectoryTreeCandidate, inspectDirectoryTreeCandidateProgress, } from "../../foundation/filesystem/durable-directory-tree-candidate.js";
import { parsePortableResourcePath, } from "../../foundation/filesystem/portable-resource-path.js";
import { isPrivateDirectory } from "../../foundation/filesystem/private-node-policy.js";
import { RootedDirectoryError, } from "../../foundation/filesystem/rooted-directory.js";
import { throwIfAborted } from "../../foundation/node/abort-signal.js";
import { admitWakeflowResourceOperation, WakeflowResourceProcessingContractError, } from "../../foundation/resource/resource-processing-contract.js";
import { encodeUtf8 } from "../../foundation/text/utf8.js";
import { settleStagesOfDeadWritersStrictly } from "../../kernel/workspace-locks.js";
import { renderManagedEvidenceManifest } from "../evidence/managed-evidence-manifest.js";
import { ManagedEvidencePublicationPayloadMaterializationError, materializeManagedEvidencePublicationPayload, } from "./managed-evidence-publication-payload-materializer.js";
import { deriveManagedEvidencePublicationRecordTreePlan, } from "../demand/managed-evidence/managed-evidence-publication-transaction.js";
import { ManagedEvidencePublicationTransactionStoreError, requireCurrentManagedEvidencePublicationTransaction, } from "../demand/managed-evidence/managed-evidence-publication-transaction-store.js";
import { MANAGED_EVIDENCE_RECORD_DIRECTORY_MODE, MANAGED_EVIDENCE_RECORD_FILE_MODE, } from "../evidence/managed-evidence-record-tree-plan.js";
import { createManagedEvidenceRootResourceDeclaration } from "../evidence/managed-evidence-resource-catalog.js";
import { MANAGED_EVIDENCE_MANIFEST_FILE_NAME, MANAGED_EVIDENCE_ROOT_REF, } from "../evidence/managed-evidence-resource-paths.js";
/** Stage物化无法证明同一journal/source/record plan时的稳定错误。 */
export class ManagedEvidencePublicationStageMaterializationError extends ModuleError {
    static code = "wakeflow-managed-evidence-publication-stage-materialization";
}
const fail = failWith(ManagedEvidencePublicationStageMaterializationError);
const MANIFEST_REF = parsePortableResourcePath(MANAGED_EVIDENCE_MANIFEST_FILE_NAME);
function mapStoreError(error) {
    if (error.reason === "root-scope") {
        fail("destination-root-scope", "$demandRoot");
    }
    if (error.reason === "capacity")
        fail("capacity", "$journal");
    fail("journal", "$journal");
}
async function loadExactJournal(demandRoot, transaction, signal, expectedNode) {
    let stored;
    try {
        stored = await requireCurrentManagedEvidencePublicationTransaction(demandRoot, transaction, expectedNode, signal === undefined ? undefined : { signal });
    }
    catch (error) {
        if (error instanceof ManagedEvidencePublicationTransactionStoreError) {
            mapStoreError(error);
        }
        throw error;
    }
    return stored;
}
function admitEvidenceRootMaterialization(transaction) {
    const declaration = createManagedEvidenceRootResourceDeclaration(transaction.manifest.demandId);
    try {
        admitWakeflowResourceOperation(declaration.processing, "materialize-directory");
    }
    catch (error) {
        if (error instanceof WakeflowResourceProcessingContractError) {
            fail("operation-failure", "$catalog", error);
        }
        throw error;
    }
}
function mapDirectoryError(error, path) {
    if (error.reason === "target-exists")
        return "existing";
    if (error.reason === "root-scope" || error.reason === "parent-changed") {
        fail("destination-root-scope", "$demandRoot");
    }
    if (error.reason === "target-symlink" ||
        error.reason === "target-not-directory" ||
        error.reason === "parent-symlink" ||
        error.reason === "parent-not-directory") {
        fail("stage-conflict", path);
    }
    if (error.commitUncertain)
        fail("recovery-required", path);
    fail("operation-failure", path, error);
}
async function ensureEvidenceRoot(demandRoot, transaction, signal) {
    admitEvidenceRootMaterialization(transaction);
    await ensureDirectory(demandRoot, MANAGED_EVIDENCE_ROOT_REF, "$managedEvidenceRoot", signal);
    let observation;
    try {
        observation = await demandRoot.inspectExistingResource(MANAGED_EVIDENCE_ROOT_REF, "$managedEvidenceRoot");
    }
    catch (error) {
        if (error instanceof RootedDirectoryError) {
            fail("destination-root-scope", "$demandRoot", error);
        }
        throw error;
    }
    if (!isPrivateDirectory(observation.node))
        fail("stage-conflict", "$managedEvidenceRoot");
}
async function ensureDirectory(demandRoot, ref, path, signal) {
    try {
        await createDirectoryAtomically(demandRoot, ref, {
            mode: MANAGED_EVIDENCE_RECORD_DIRECTORY_MODE,
            ...(signal === undefined ? {} : { signal }),
        });
    }
    catch (error) {
        if (error instanceof DurableDirectoryMaterializationError) {
            if (mapDirectoryError(error, path) === "existing")
                return;
        }
        throw error;
    }
}
function mapCandidateError(error) {
    if (error.reason === "capacity")
        fail("capacity", "$stage");
    if (error.reason === "tree-conflict" ||
        error.reason === "source-changed" ||
        error.reason === "path-conflict" ||
        error.reason === "target-exists" ||
        error.reason === "file-order") {
        fail("stage-conflict", "$stage");
    }
    if (error.reason === "input")
        fail("input", error.path);
    fail("operation-failure", "$stage", error);
}
async function inspectProgress(demandRoot, plan, signal) {
    try {
        return await inspectDirectoryTreeCandidateProgress(demandRoot, plan.candidateRootPath, plan.directoryPlan, signal === undefined ? undefined : { signal });
    }
    catch (error) {
        if (error instanceof DurableDirectoryTreeCandidateError) {
            mapCandidateError(error);
        }
        throw error;
    }
}
async function inspectComplete(demandRoot, plan, signal) {
    try {
        return await inspectDirectoryTreeCandidate(demandRoot, plan.candidateRootPath, plan.directoryPlan, signal === undefined ? undefined : { signal });
    }
    catch (error) {
        if (error instanceof DurableDirectoryTreeCandidateError) {
            mapCandidateError(error);
        }
        throw error;
    }
}
function assertManifestIsLast(progress) {
    const manifestMissing = progress.missingFiles.includes(MANIFEST_REF);
    if (progress.status === "incomplete" && !manifestMissing) {
        fail("stage-conflict", "$stage/manifest");
    }
}
function mapPayloadError(error) {
    if (error.reason === "capacity")
        fail("capacity", "$source");
    if (error.reason === "source-root-scope") {
        fail("source-root-scope", "$sourceRoot");
    }
    if (error.reason === "source-changed") {
        fail("source-changed", "$source");
    }
    if (error.reason === "destination-root-scope") {
        fail("destination-root-scope", "$demandRoot");
    }
    if (error.reason === "stage-conflict") {
        fail("stage-conflict", "$stage");
    }
    if (error.reason === "recovery-required") {
        fail("recovery-required", "$stage");
    }
    if (error.reason === "input")
        fail("input", "$payload");
    fail("operation-failure", "$payload", error);
}
function onlyManifestMissing(progress) {
    return (progress.status === "incomplete" &&
        progress.missingDirectories.length === 0 &&
        progress.missingFiles.length === 1 &&
        progress.missingFiles[0] === MANIFEST_REF);
}
function assertOnlyManifestMissing(progress) {
    if (!onlyManifestMissing(progress))
        fail("stage-conflict", "$stage");
}
function mapManifestWriteError(error) {
    if (error.reason === "capacity")
        fail("capacity", "$manifest");
    if (error.reason === "root-scope") {
        fail("destination-root-scope", "$demandRoot");
    }
    if (error.commitUncertain || error.reason === "stage-recovery-required") {
        fail("recovery-required", "$manifest");
    }
    fail("operation-failure", "$manifest", error);
}
async function publishManifest(demandRoot, transaction, plan, signal) {
    const manifestRef = joinDirectoryTreeCandidatePath(plan.candidateRootPath, MANIFEST_REF);
    const bytes = encodeUtf8(renderManagedEvidenceManifest(transaction.manifest), "$manifest");
    try {
        await createFileAtomically(demandRoot, manifestRef, bytes, {
            mode: MANAGED_EVIDENCE_RECORD_FILE_MODE,
            ...(signal === undefined ? {} : { signal }),
        });
        return "created";
    }
    catch (error) {
        if (error instanceof DurableAtomicFileWriteError && error.reason === "target-exists") {
            // 同一journal并发winner可能已经发布Manifest；完整stage复验决定能否接纳。
            await inspectComplete(demandRoot, plan, undefined);
            return "existing";
        }
        if (error instanceof DurableAtomicFileWriteError) {
            mapManifestWriteError(error);
        }
        throw error;
    }
}
/** 从exact journal指定的source物化或重用一棵完整耐久stage。 */
export async function materializeManagedEvidencePublicationStage(sourceRootValue, demandRootValue, transaction, options = {}) {
    throwIfAborted(options.signal);
    const stored = await loadExactJournal(demandRootValue, transaction, options.signal);
    const plan = deriveManagedEvidencePublicationRecordTreePlan(transaction);
    await ensureEvidenceRoot(demandRootValue, transaction, options.signal);
    await ensureDirectory(demandRootValue, plan.candidateRootPath, "$stage", options.signal);
    await settleStagesOfDeadWritersStrictly(demandRootValue, Object.freeze([joinDirectoryTreeCandidatePath(plan.candidateRootPath, MANIFEST_REF)]), "matching", options.signal, (cause) => cause?.reason === "root-scope"
        ? fail("destination-root-scope", "$demandRoot", cause)
        : fail("recovery-required", "$manifest/stage", cause));
    let progress = await inspectProgress(demandRootValue, plan, options.signal);
    if (progress.status === "complete") {
        await loadExactJournal(demandRootValue, transaction, options.signal, stored.source.node);
        return Object.freeze({
            transactionDigest: stored.transactionDigest,
            candidate: await inspectComplete(demandRootValue, plan, options.signal),
            copiedPayloadFiles: Object.freeze([]),
            manifestPublication: "existing",
        });
    }
    assertManifestIsLast(progress);
    let copiedPayloadFiles = Object.freeze([]);
    if (!onlyManifestMissing(progress)) {
        try {
            copiedPayloadFiles = await materializeManagedEvidencePublicationPayload(sourceRootValue, demandRootValue, transaction, plan, progress, options.signal === undefined ? undefined : { signal: options.signal });
        }
        catch (error) {
            if (error instanceof ManagedEvidencePublicationPayloadMaterializationError) {
                mapPayloadError(error);
            }
            throw error;
        }
        progress = await inspectProgress(demandRootValue, plan, options.signal);
    }
    assertOnlyManifestMissing(progress);
    await loadExactJournal(demandRootValue, transaction, options.signal, stored.source.node);
    const manifestPublication = await publishManifest(demandRootValue, transaction, plan, options.signal);
    // Manifest提交后忽略取消，必须完成stage与journal readback或报告恢复需求。
    let candidate;
    try {
        candidate = await inspectComplete(demandRootValue, plan, undefined);
        await loadExactJournal(demandRootValue, transaction, undefined, stored.source.node);
    }
    catch (error) {
        if (error instanceof ManagedEvidencePublicationStageMaterializationError) {
            fail("recovery-required", "$stage", error);
        }
        throw error;
    }
    return Object.freeze({
        transactionDigest: stored.transactionDigest,
        candidate,
        copiedPayloadFiles,
        manifestPublication,
    });
}
