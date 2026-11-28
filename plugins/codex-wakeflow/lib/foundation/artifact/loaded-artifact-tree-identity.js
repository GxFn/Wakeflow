import { Buffer } from "node:buffer";
import { computeCanonicalJsonSha256Digest } from "../crypto/canonical-json-sha256.js";
import { parseSha256Digest, Sha256Error } from "../crypto/sha256.js";
import { JsonValueError, parseJsonValue } from "../data/json-value.js";
import { PassiveOwnDataError, parseDenseArray, parsePlainRecord, } from "../data/passive-own-data.js";
import { failWith, ModuleError } from "../error/module-error.js";
import { PortableResourcePathError, parsePortableResourcePath, } from "../filesystem/portable-resource-path.js";
import { readStableRootResourceTree, StableResourceTreeReadError, } from "../filesystem/stable-resource-tree-read.js";
import { addByteCounts, ByteCountError, parseByteCount, } from "../numeric/byte-count.js";
import { throwIfAborted } from "../node/abort-signal.js";
/**
 * Wakeflow Foundation / Artifact：已加载制品目录树的位置无关内容身份。
 *
 * 本模块把 `StableResourceTreeRead` 提供的物理内容事实转换为与当前 v1 协议兼容的
 * 清单和目录树摘要。物理 inode、所有者、修改时间和状态变更时间只参与整树复验，
 * 不进入位置无关的内容身份；清单只包含引用、字节数、摘要和可执行权限事实。
 * v1把制品定义为非空普通文件集合：空目录只消耗物理扫描预算，不进入内容身份，
 * 也不会由后续transfer重建。
 *
 * 遇到符号链接、特殊节点、非 NFC 引用或跨平台大小写冲突时，模块会保守拒绝。
 * 底层稳定目录树能力负责证明结构预算、文件预算和观察期间的来源未漂移。本结果
 * 不能替代发布来源证明、宿主激活证明或迁移授权。
 */
const LOADED_ARTIFACT_TREE_MANIFEST_VERSION = 1;
const LOADED_ARTIFACT_TREE_MANIFEST_KIND = "wakeflow-loaded-artifact-tree";
/** 与当前支持的清单 v1 保持一致、不得放宽的安全预算。 */
export const LOADED_ARTIFACT_TREE_IDENTITY_LIMITS = Object.freeze({
    maxDepth: 64,
    maxEntries: 8192,
    maxFileBytes: 32 * 1024 * 1024,
    maxFiles: 4096,
    maxRefBytes: 1024,
    maxTotalBytes: 256 * 1024 * 1024,
});
export class LoadedArtifactTreeIdentityError extends ModuleError {
    static code = "wakeflow-loaded-artifact-tree-identity";
}
const LIMIT_FIELDS = Object.freeze([
    "maxDepth",
    "maxEntries",
    "maxFileBytes",
    "maxFiles",
    "maxRefBytes",
    "maxTotalBytes",
]);
const MANIFEST_FIELDS = Object.freeze([
    "artifactKind",
    "fileCount",
    "files",
    "schemaVersion",
    "totalBytes",
]);
const FILE_FIELDS = Object.freeze(["bytes", "digest", "executable", "ref"]);
const fail = failWith(LoadedArtifactTreeIdentityError);
function compareText(left, right) {
    return left < right ? -1 : left > right ? 1 : 0;
}
function assertExactFields(record, fields, path, reason) {
    const keys = Object.keys(record).sort(compareText);
    if (keys.length !== fields.length || keys.some((key, index) => key !== fields[index])) {
        fail(reason, path);
    }
}
function parseNonNegativeInteger(value, path, reason) {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
        fail(reason, path);
    }
    return value;
}
/**
 * 上限界定整棵树的遍历、分配与清单解析：类型表达不了范围，NaN 会让上限失效，所以在消费它们的这里
 * 断言一次——正的安全整数，不超过本模块的硬上限（1.4.5 层次计划 A，R4）。缺省就是硬上限本身。
 */
function admittedLimits(limits) {
    if (limits === undefined)
        return LOADED_ARTIFACT_TREE_IDENTITY_LIMITS;
    for (const field of LIMIT_FIELDS) {
        const value = limits[field];
        if (!Number.isSafeInteger(value) ||
            value <= 0 ||
            value > LOADED_ARTIFACT_TREE_IDENTITY_LIMITS[field]) {
            fail("input", `$options.limits.${field}`);
        }
    }
    return limits;
}
function parseManifestByteCount(value, path) {
    try {
        return parseByteCount(value, path);
    }
    catch (error) {
        if (error instanceof ByteCountError)
            fail("manifest-shape", path, error);
        throw error;
    }
}
function parseManifestRef(value, path) {
    try {
        return parsePortableResourcePath(value, path);
    }
    catch (error) {
        if (error instanceof PortableResourcePathError)
            fail("manifest-shape", path, error);
        throw error;
    }
}
function parseManifestDigest(value, path) {
    try {
        return parseSha256Digest(value, path);
    }
    catch (error) {
        if (error instanceof Sha256Error)
            fail("manifest-shape", path, error);
        throw error;
    }
}
function portablePathDepth(ref) {
    let depth = 1;
    for (let index = 0; index < ref.length; index += 1) {
        if (ref.charCodeAt(index) === 0x2f)
            depth += 1;
    }
    return depth;
}
function parseManifestFile(value, index, limits) {
    const path = `$manifest.files.${index}`;
    let record;
    try {
        record = parsePlainRecord(value, path);
    }
    catch (error) {
        if (error instanceof PassiveOwnDataError)
            fail("manifest-shape", path, error);
        throw error;
    }
    assertExactFields(record, FILE_FIELDS, path, "manifest-shape");
    const bytes = parseManifestByteCount(record.bytes, `${path}.bytes`);
    if (bytes > limits.maxFileBytes)
        fail("file-bytes", `${path}.bytes`);
    const ref = parseManifestRef(record.ref, `${path}.ref`);
    if (portablePathDepth(ref) > limits.maxDepth) {
        fail("depth-limit", `${path}.ref`);
    }
    if (Buffer.byteLength(ref, "utf8") > limits.maxRefBytes) {
        fail("ref-bytes", `${path}.ref`);
    }
    if (typeof record.executable !== "boolean") {
        fail("manifest-shape", `${path}.executable`);
    }
    return Object.freeze({
        bytes,
        digest: parseManifestDigest(record.digest, `${path}.digest`),
        executable: record.executable,
        ref,
    });
}
function assertManifestTopology(files, limits) {
    const fileRefs = new Set(files.map((file) => file.ref));
    const resources = new Map();
    const admit = (ref, kind, path) => {
        const key = ref.toLowerCase();
        const existing = resources.get(key);
        if (existing !== undefined && (existing.ref !== ref || existing.kind !== kind)) {
            fail("ref-collision", path);
        }
        if (existing === undefined) {
            resources.set(key, Object.freeze({ kind, ref }));
            if (resources.size > limits.maxEntries)
                fail("entry-limit", path);
        }
    };
    for (const [index, file] of files.entries()) {
        const path = `$manifest.files.${index}.ref`;
        const segments = file.ref.split("/");
        let current = "";
        for (let segmentIndex = 0; segmentIndex < segments.length - 1; segmentIndex += 1) {
            const segment = segments[segmentIndex];
            if (segment === undefined)
                fail("manifest-shape", path);
            current = current.length === 0 ? segment : `${current}/${segment}`;
            const directory = parsePortableResourcePath(current);
            if (fileRefs.has(directory))
                fail("ref-collision", path);
            admit(directory, "directory", path);
        }
        admit(file.ref, "file", path);
    }
}
/** 清单的文件项：逐个解析，按路径严格升序，字节数累加不溢出也不超过总量上限。 */
function parseManifestFiles(values, limits) {
    const files = [];
    let previousRef;
    let totalBytes = parseByteCount(0, "$manifest.totalBytes");
    for (const [index, value] of values.entries()) {
        const file = parseManifestFile(value, index, limits);
        if (previousRef !== undefined && compareText(previousRef, file.ref) >= 0) {
            fail("manifest-order", `$manifest.files.${index}.ref`);
        }
        previousRef = file.ref;
        try {
            totalBytes = addByteCounts(totalBytes, file.bytes, "$manifest.totalBytes");
        }
        catch (error) {
            if (error instanceof ByteCountError)
                fail("manifest-totals", "$manifest.totalBytes", error);
            throw error;
        }
        if (totalBytes > limits.maxTotalBytes) {
            fail("total-bytes", "$manifest.totalBytes");
        }
        files.push(file);
    }
    return { files, totalBytes };
}
function parseManifest(value, limits) {
    let record;
    try {
        record = parsePlainRecord(value, "$manifest");
    }
    catch (error) {
        if (error instanceof PassiveOwnDataError)
            fail("manifest-shape", "$manifest", error);
        throw error;
    }
    assertExactFields(record, MANIFEST_FIELDS, "$manifest", "manifest-shape");
    if (record.artifactKind !== LOADED_ARTIFACT_TREE_MANIFEST_KIND ||
        record.schemaVersion !== LOADED_ARTIFACT_TREE_MANIFEST_VERSION) {
        fail("manifest-shape", "$manifest");
    }
    let values;
    try {
        values = parseDenseArray(record.files, limits.maxFiles, "$manifest.files");
    }
    catch (error) {
        if (error instanceof PassiveOwnDataError) {
            if (error.reason === "array-length") {
                fail("file-count", "$manifest.files", error);
            }
            fail("manifest-shape", "$manifest.files", error);
        }
        throw error;
    }
    if (values.length === 0)
        fail("empty-tree", "$manifest.files");
    const { files, totalBytes } = parseManifestFiles(values, limits);
    assertManifestTopology(files, limits);
    const fileCount = parseNonNegativeInteger(record.fileCount, "$manifest.fileCount", "manifest-shape");
    const declaredTotalBytes = parseNonNegativeInteger(record.totalBytes, "$manifest.totalBytes", "manifest-shape");
    if (fileCount !== files.length || declaredTotalBytes !== totalBytes) {
        fail("manifest-totals", "$manifest");
    }
    return Object.freeze({
        artifactKind: LOADED_ARTIFACT_TREE_MANIFEST_KIND,
        fileCount: files.length,
        files: Object.freeze(files),
        schemaVersion: LOADED_ARTIFACT_TREE_MANIFEST_VERSION,
        totalBytes,
    });
}
export function validateLoadedArtifactTreeManifest(value, options = {}) {
    return parseManifest(value, admittedLimits(options.limits));
}
function mapStableTreeReadError(error) {
    if (error.reason === "entry-limit")
        fail("entry-limit", "$tree", error);
    if (error.reason === "depth-limit")
        fail("depth-limit", "$tree", error);
    if (error.reason === "file-count")
        fail("file-count", "$tree.files", error);
    if (error.reason === "file-bytes")
        fail("file-bytes", "$tree.files", error);
    if (error.reason === "total-bytes")
        fail("total-bytes", "$tree.totalBytes", error);
    if (error.reason === "symlink")
        fail("symlink", "$tree", error);
    if (error.reason === "source-changed")
        fail("source-changed", "$tree", error);
    if (error.reason === "root-scope")
        fail("root-scope", "$root", error);
    if (error.reason === "input")
        fail("input", error.path, error);
    fail("inspection-failure", "$tree", error);
}
async function readArtifactTree(root, options) {
    try {
        return await readStableRootResourceTree(root, {
            maximumEntries: options.limits.maxEntries,
            maximumDepth: options.limits.maxDepth,
            maximumFiles: options.limits.maxFiles,
            maximumFileBytes: parseByteCount(options.limits.maxFileBytes, "$limits.maxFileBytes"),
            maximumTotalBytes: parseByteCount(options.limits.maxTotalBytes, "$limits.maxTotalBytes"),
            ...(options.signal === undefined ? {} : { signal: options.signal }),
        });
    }
    catch (error) {
        if (error instanceof StableResourceTreeReadError) {
            mapStableTreeReadError(error);
        }
        throw error;
    }
}
async function inspectArtifactManifest(root, options) {
    const tree = await readArtifactTree(root, options);
    for (const entry of tree.entries) {
        throwIfAborted(options.signal);
        if (Buffer.byteLength(entry.resourcePath, "utf8") > options.limits.maxRefBytes) {
            fail("ref-bytes", "$tree.entries");
        }
        if (entry.node.kind === "directory")
            continue;
        if (entry.node.kind === "symbolic-link")
            fail("symlink", "$tree.entries");
        if (entry.node.kind !== "file")
            fail("special-node", "$tree.entries");
    }
    const files = tree.files.map((file) => Object.freeze({
        bytes: file.byteCount,
        digest: file.digest,
        executable: (file.node.permissionBits & 0o111) !== 0,
        ref: file.resourcePath,
    }));
    if (files.length === 0)
        fail("empty-tree", "$tree.files");
    return parseManifest({
        artifactKind: LOADED_ARTIFACT_TREE_MANIFEST_KIND,
        fileCount: files.length,
        files,
        schemaVersion: LOADED_ARTIFACT_TREE_MANIFEST_VERSION,
        totalBytes: tree.totalFileBytes,
    }, options.limits);
}
function manifestJsonValue(manifest) {
    try {
        return parseJsonValue(manifest, "$manifest");
    }
    catch (error) {
        if (error instanceof JsonValueError)
            fail("manifest-shape", error.path, error);
        throw error;
    }
}
export async function inspectLoadedArtifactTree(root, options = {}) {
    const resolved = Object.freeze({
        limits: admittedLimits(options.limits),
        signal: options.signal,
    });
    throwIfAborted(resolved.signal);
    const manifest = await inspectArtifactManifest(root, resolved);
    const value = manifestJsonValue(manifest);
    return Object.freeze({
        artifactDigest: computeCanonicalJsonSha256Digest(value),
        manifest,
    });
}
