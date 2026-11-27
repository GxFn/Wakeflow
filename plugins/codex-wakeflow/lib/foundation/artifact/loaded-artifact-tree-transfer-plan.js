import { computeCanonicalJsonSha256Digest } from "../crypto/canonical-json-sha256.js";
import { parseSha256Digest, Sha256Error } from "../crypto/sha256.js";
import { PassiveOwnDataError, parseDenseArray, parsePlainRecord, } from "../data/passive-own-data.js";
import { failWith, ModuleError } from "../error/module-error.js";
import { joinDirectoryTreeCandidatePath } from "../filesystem/directory-tree-candidate-plan.js";
import { DurableDirectoryTreeCandidateError, parseDirectoryTreeCandidatePlan, planDirectoryTreeCandidateFromFileDescriptors, } from "../filesystem/durable-directory-tree-candidate.js";
import { PortableResourcePathError, parsePortableResourcePath, } from "../filesystem/portable-resource-path.js";
import { LOADED_ARTIFACT_TREE_IDENTITY_LIMITS, LoadedArtifactTreeIdentityError, validateLoadedArtifactTreeManifest, } from "./loaded-artifact-tree-identity.js";
/**
 * Wakeflow Foundation / Artifact：已加载制品清单到目标目录树候选的纯计划。
 *
 * 本模块严格重验 `LoadedArtifactTreeManifest`，把 executable bit 映射为调用方确认的
 * 最终文件 mode，并复用唯一 `DirectoryTreeCandidatePlan` 生成目录闭包、总量和 tree
 * digest。copy mapping 只绑定来源 ref 与目标根内候选 ref；它不打开来源、不创建目录、
 * 不复制字节、不发布目标，也不把 manifest digest 当成来源节点仍然稳定的证明。
 */
export const LOADED_ARTIFACT_TREE_TRANSFER_PLAN_KIND = "wakeflow-loaded-artifact-tree-transfer-plan";
export const LOADED_ARTIFACT_TREE_TRANSFER_PLAN_SCHEMA_VERSION = 1;
/** Loaded Artifact Tree transfer 计划失败的稳定、脱敏错误。 */
export class LoadedArtifactTreeTransferPlanError extends ModuleError {
    static code = "wakeflow-loaded-artifact-tree-transfer-plan";
}
const fail = failWith(LoadedArtifactTreeTransferPlanError);
/**
 * 三个权限位之间的语义关系：可执行文件必须仍可执行、普通文件不得变成可执行、目录与文件对属主可用。
 * 这是类型表达不了的规则，留着；选项的形状由类型保证，不再被动准入。
 */
function assertModes(modes) {
    if ((modes.directoryMode & 0o700) !== 0o700 ||
        (modes.regularFileMode & 0o400) !== 0o400 ||
        (modes.executableFileMode & 0o500) !== 0o500 ||
        (modes.regularFileMode & 0o111) !== 0) {
        fail("mode", "$options");
    }
}
function parseManifest(value) {
    try {
        return validateLoadedArtifactTreeManifest(value);
    }
    catch (error) {
        if (error instanceof LoadedArtifactTreeIdentityError) {
            if (error.reason === "entry-limit" ||
                error.reason === "depth-limit" ||
                error.reason === "file-count" ||
                error.reason === "file-bytes" ||
                error.reason === "total-bytes" ||
                error.reason === "ref-bytes") {
                fail("capacity", "$manifest", error);
            }
            fail("manifest", "$manifest", error);
        }
        throw error;
    }
}
function planFiles(manifest, modes) {
    return Object.freeze(manifest.files.map((file) => Object.freeze({
        path: file.ref,
        byteCount: file.bytes,
        digest: file.digest,
        mode: file.executable ? modes.executableFileMode : modes.regularFileMode,
    })));
}
function createDirectoryPlan(files, modes) {
    try {
        return planDirectoryTreeCandidateFromFileDescriptors(files, {
            directoryMode: modes.directoryMode,
            maximumDepth: LOADED_ARTIFACT_TREE_IDENTITY_LIMITS.maxDepth,
            maximumEntries: LOADED_ARTIFACT_TREE_IDENTITY_LIMITS.maxEntries,
            maximumFileBytes: LOADED_ARTIFACT_TREE_IDENTITY_LIMITS.maxFileBytes,
            maximumFiles: LOADED_ARTIFACT_TREE_IDENTITY_LIMITS.maxFiles,
            maximumTotalBytes: LOADED_ARTIFACT_TREE_IDENTITY_LIMITS.maxTotalBytes,
        });
    }
    catch (error) {
        if (error instanceof DurableDirectoryTreeCandidateError) {
            if (error.reason === "capacity")
                fail("capacity", "$manifest", error);
            fail("plan", "$manifest", error);
        }
        throw error;
    }
}
function planDigestBasis(artifactDigest, candidateRootPath, directoryPlan, copies) {
    return Object.freeze({
        artifactKind: LOADED_ARTIFACT_TREE_TRANSFER_PLAN_KIND,
        schemaVersion: LOADED_ARTIFACT_TREE_TRANSFER_PLAN_SCHEMA_VERSION,
        artifactDigest,
        candidateRootPath,
        directoryPlan,
        copies,
    });
}
function parseDigest(value, path) {
    try {
        return parseSha256Digest(value, path);
    }
    catch (error) {
        if (error instanceof Sha256Error)
            fail("input", path, error);
        throw error;
    }
}
function parseDirectoryPlan(value) {
    try {
        return parseDirectoryTreeCandidatePlan(value, {
            maximumDepth: LOADED_ARTIFACT_TREE_IDENTITY_LIMITS.maxDepth,
            maximumEntries: LOADED_ARTIFACT_TREE_IDENTITY_LIMITS.maxEntries,
            maximumFileBytes: LOADED_ARTIFACT_TREE_IDENTITY_LIMITS.maxFileBytes,
            maximumFiles: LOADED_ARTIFACT_TREE_IDENTITY_LIMITS.maxFiles,
            maximumTotalBytes: LOADED_ARTIFACT_TREE_IDENTITY_LIMITS.maxTotalBytes,
        });
    }
    catch (error) {
        if (error instanceof DurableDirectoryTreeCandidateError) {
            if (error.reason === "capacity")
                fail("capacity", "$plan.directoryPlan", error);
            fail("plan", "$plan.directoryPlan", error);
        }
        throw error;
    }
}
/** 只给计划文档的严格重验用；编译计划时调用方给的根路径是类型化的，不再复验。 */
function parseCandidateRootPath(value) {
    try {
        return parsePortableResourcePath(value, "$candidateRootPath");
    }
    catch (error) {
        if (error instanceof PortableResourcePathError) {
            fail("input", "$candidateRootPath", error);
        }
        throw error;
    }
}
function parseCopyPath(value, path) {
    try {
        return parsePortableResourcePath(value, path);
    }
    catch (error) {
        if (error instanceof PortableResourcePathError)
            fail("plan", path, error);
        throw error;
    }
}
function parseCopies(value, maximumLength) {
    let values;
    try {
        values = parseDenseArray(value, maximumLength, "$plan.copies");
    }
    catch (error) {
        if (error instanceof PassiveOwnDataError)
            fail("plan", "$plan.copies", error);
        throw error;
    }
    return Object.freeze(values.map((entry, index) => {
        let record;
        try {
            record = parsePlainRecord(entry, `$plan.copies.${index}`);
        }
        catch (error) {
            if (error instanceof PassiveOwnDataError) {
                fail("plan", `$plan.copies.${index}`, error);
            }
            throw error;
        }
        const keys = Object.keys(record).sort();
        if (keys.length !== 2 ||
            keys[0] !== "candidateResourcePath" ||
            keys[1] !== "sourceResourcePath") {
            fail("plan", `$plan.copies.${index}`);
        }
        return Object.freeze({
            sourceResourcePath: parseCopyPath(record.sourceResourcePath, `$plan.copies.${index}.sourceResourcePath`),
            candidateResourcePath: parseCopyPath(record.candidateResourcePath, `$plan.copies.${index}.candidateResourcePath`),
        });
    }));
}
/** 逐个文件核对：目录计划与复制清单的第 n 项就是清单的第 n 个文件——路径、字节数、摘要、权限位与落点。 */
function assertCopiesFollowManifest(manifest, directoryPlan, copies, candidateRootPath) {
    for (const [index, manifestFile] of manifest.files.entries()) {
        const plannedFile = directoryPlan.files[index];
        const copy = copies[index];
        if (plannedFile === undefined ||
            copy === undefined ||
            plannedFile.path !== manifestFile.ref ||
            plannedFile.byteCount !== manifestFile.bytes ||
            plannedFile.digest !== manifestFile.digest ||
            (manifestFile.executable
                ? (plannedFile.mode & 0o500) !== 0o500
                : (plannedFile.mode & 0o400) !== 0o400 || (plannedFile.mode & 0o111) !== 0) ||
            copy.sourceResourcePath !== manifestFile.ref ||
            copy.candidateResourcePath !==
                joinDirectoryTreeCandidatePath(candidateRootPath, manifestFile.ref)) {
            fail("plan", `$plan.copies.${index}`);
        }
    }
}
/** 严格重验 transfer plan 的 manifest、目录计划、copy 映射和完整摘要。 */
function parseLoadedArtifactTreeTransferPlan(value) {
    let record;
    try {
        record = parsePlainRecord(value, "$plan");
    }
    catch (error) {
        if (error instanceof PassiveOwnDataError)
            fail("input", "$plan", error);
        throw error;
    }
    const keys = Object.keys(record).sort();
    if (keys.length !== 8 ||
        keys[0] !== "artifactDigest" ||
        keys[1] !== "artifactKind" ||
        keys[2] !== "candidateRootPath" ||
        keys[3] !== "copies" ||
        keys[4] !== "directoryPlan" ||
        keys[5] !== "manifest" ||
        keys[6] !== "planDigest" ||
        keys[7] !== "schemaVersion" ||
        record.artifactKind !== LOADED_ARTIFACT_TREE_TRANSFER_PLAN_KIND ||
        record.schemaVersion !== LOADED_ARTIFACT_TREE_TRANSFER_PLAN_SCHEMA_VERSION) {
        fail("input", "$plan");
    }
    const manifest = parseManifest(record.manifest);
    const candidateRootPath = parseCandidateRootPath(record.candidateRootPath);
    const directoryPlan = parseDirectoryPlan(record.directoryPlan);
    const copies = parseCopies(record.copies, manifest.fileCount);
    const artifactDigest = parseDigest(record.artifactDigest, "$plan.artifactDigest");
    const planDigest = parseDigest(record.planDigest, "$plan.planDigest");
    if (copies.length !== manifest.files.length ||
        directoryPlan.files.length !== manifest.files.length ||
        directoryPlan.totalBytes !== manifest.totalBytes ||
        artifactDigest !== computeCanonicalJsonSha256Digest(manifest, "$plan.manifest")) {
        fail("plan", "$plan");
    }
    assertCopiesFollowManifest(manifest, directoryPlan, copies, candidateRootPath);
    const basis = planDigestBasis(artifactDigest, candidateRootPath, directoryPlan, copies);
    if (planDigest !== computeCanonicalJsonSha256Digest(basis, "$plan")) {
        fail("plan", "$plan.planDigest");
    }
    return Object.freeze({
        ...basis,
        manifest,
        planDigest,
    });
}
/**
 * 把一份严格 Loaded Artifact Tree manifest 编译为确定性目标 candidate 计划。
 */
export function planLoadedArtifactTreeTransfer(manifestValue, candidateRootPath, modes) {
    const manifest = parseManifest(manifestValue);
    assertModes(modes);
    const files = planFiles(manifest, modes);
    const directoryPlan = createDirectoryPlan(files, modes);
    const copies = Object.freeze(manifest.files.map((file) => Object.freeze({
        sourceResourcePath: file.ref,
        candidateResourcePath: joinDirectoryTreeCandidatePath(candidateRootPath, file.ref),
    })));
    const artifactDigest = computeCanonicalJsonSha256Digest(manifest, "$manifest");
    const basis = planDigestBasis(artifactDigest, candidateRootPath, directoryPlan, copies);
    return parseLoadedArtifactTreeTransferPlan({
        ...basis,
        manifest,
        planDigest: computeCanonicalJsonSha256Digest(basis, "$plan"),
    });
}
