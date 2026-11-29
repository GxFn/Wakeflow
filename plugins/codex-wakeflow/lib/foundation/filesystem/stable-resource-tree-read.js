import pLimit from "p-limit";
import { failWith, ModuleError } from "../error/module-error.js";
import { addByteCounts, ByteCountError, parseByteCount, } from "../numeric/byte-count.js";
import { BoundedDirectoryTreeScanError, scanBoundedResourceDirectoryTree, scanBoundedRootDirectoryTree, } from "./bounded-directory-tree-scan.js";
import { sameFileNodeSnapshot } from "./file-node-snapshot.js";
import { readStableFileDigest, StableFileReadError, } from "./stable-file-read.js";
import { throwIfAborted } from "../node/abort-signal.js";
/**
 * Wakeflow Foundation / Filesystem：根作用域内的稳定、有界资源树内容观察。
 *
 * 本模块组合两次 `BoundedDirectoryTreeScan` 和中间的普通文件稳定摘要读取：先冻结
 * 结构与节点预期，再以固定并发读取每个文件，最后复验完整结构。
 * 返回结果因此把同一次观察窗口内的路径、节点、文件字节数和 SHA-256 绑定起来。
 *
 * 本层不保留文件字节、不解析文本或 JSON、不跟随符号链接，也不决定特殊节点、
 * 空目录树、权限、所有者、硬链接、可移植路径冲突或领域目录布局是否合法。
 * Node 没有提供整树原子快照；本合同证明的是前后快照一致且每个文件在窗口内稳定。
 */
/** 文件摘要读取的内部固定并发上限，不属于调用方容量或领域策略。 */
const STABLE_RESOURCE_TREE_FILE_CONCURRENCY = 8;
/**
 * 稳定资源树读取的公共、脱敏错误。
 *
 * 错误不回显物理路径、资源引用、节点元数据、容量、摘要、取消原因或底层原因。
 */
export class StableResourceTreeReadError extends ModuleError {
    static code = "wakeflow-stable-resource-tree-read";
    /** 读输给了并发的写者：树在读的过程中一直在变。重试能赢，公开边界据此报并发冲突（1.4.5 L24）。 */
    sourceChanged;
    constructor(reason, path, options) {
        super(reason, path, options);
        this.sourceChanged = reason === "source-changed";
    }
}
const fail = failWith(StableResourceTreeReadError);
/**
 * 文件数上限在这里界定读取的文件数：类型表达不了范围，NaN 会让上限失效，所以在消费它的这里断言一次
 * （1.4.5 层次计划 A，R4）。目录项与深度上限只是转交给目录树扫描，由它断言；两个字节上限是
 * `ByteCount`，品牌就是准入的证明。
 */
function assertFileLimit(maximumFiles) {
    if (!Number.isSafeInteger(maximumFiles) || maximumFiles < 0) {
        fail("input", "$options.maximumFiles");
    }
}
function mapTreeScanError(error, phase) {
    if (error.reason === "input")
        fail("input", error.path, error);
    if (error.reason === "root-scope")
        fail("root-scope", "$root", error);
    if (error.reason === "source-changed")
        fail("source-changed", "$tree", error);
    if (phase === "after") {
        if (error.reason === "not-found" ||
            error.reason === "symlink" ||
            error.reason === "not-directory" ||
            error.reason === "entry-limit" ||
            error.reason === "depth-limit" ||
            error.reason === "entry-path") {
            fail("source-changed", "$tree", error);
        }
        fail("io-failure", "$tree", error);
    }
    if (error.reason === "not-found")
        fail("not-found", "$tree", error);
    if (error.reason === "symlink")
        fail("symlink", "$tree", error);
    if (error.reason === "not-directory")
        fail("not-directory", "$tree", error);
    if (error.reason === "entry-limit")
        fail("entry-limit", "$tree.entries", error);
    if (error.reason === "depth-limit")
        fail("depth-limit", "$tree.depth", error);
    if (error.reason === "entry-path")
        fail("entry-path", "$tree.entries", error);
    fail("io-failure", "$tree", error);
}
function mapStableFileReadError(error) {
    if (error.reason === "input")
        fail("input", error.path, error);
    if (error.reason === "root-scope" || error.reason === "unsupported-platform") {
        fail("root-scope", "$root", error);
    }
    if (error.reason === "too-large")
        fail("io-failure", "$tree.files", error);
    if (error.reason === "not-found" ||
        error.reason === "symlink" ||
        error.reason === "not-file" ||
        error.reason === "expectation-changed" ||
        error.reason === "source-changed") {
        fail("source-changed", "$tree.files", error);
    }
    fail("io-failure", "$tree.files", error);
}
function scanOptions(options, expectedNode) {
    return {
        maximumEntries: options.maximumEntries,
        maximumDepth: options.maximumDepth,
        ...(expectedNode === undefined ? {} : { expectedNode }),
        ...(options.signal === undefined ? {} : { signal: options.signal }),
    };
}
async function scanTree(root, treeRootResourcePath, options, expectedNode, phase) {
    try {
        const parsed = scanOptions(options, expectedNode);
        return treeRootResourcePath === null
            ? await scanBoundedRootDirectoryTree(root, parsed)
            : await scanBoundedResourceDirectoryTree(root, treeRootResourcePath, parsed);
    }
    catch (error) {
        if (error instanceof BoundedDirectoryTreeScanError) {
            mapTreeScanError(error, phase);
        }
        throw error;
    }
}
function addTreeBytes(current, next) {
    try {
        return addByteCounts(current, next, "$tree.totalFileBytes");
    }
    catch (error) {
        if (error instanceof ByteCountError) {
            fail("total-bytes", "$tree.totalFileBytes", error);
        }
        throw error;
    }
}
function collectFileEntries(tree, options) {
    const entries = [];
    let totalBytes = parseByteCount(0, "$tree.totalFileBytes");
    for (const entry of tree.entries) {
        if (entry.node.kind !== "file")
            continue;
        if (entries.length >= options.maximumFiles) {
            fail("file-count", "$tree.files");
        }
        if (entry.node.byteCount > options.maximumFileBytes) {
            fail("file-bytes", "$tree.files");
        }
        totalBytes = addTreeBytes(totalBytes, entry.node.byteCount);
        if (totalBytes > options.maximumTotalBytes) {
            fail("total-bytes", "$tree.totalFileBytes");
        }
        entries.push(entry);
    }
    return Object.freeze({ entries: Object.freeze(entries), totalBytes });
}
async function readOneFile(root, entry, options) {
    try {
        const source = await readStableFileDigest(root, entry.resourcePath, {
            maximumBytes: options.maximumFileBytes,
            expectedNode: entry.node,
            ...(options.signal === undefined ? {} : { signal: options.signal }),
        });
        return Object.freeze({
            ...source,
            name: entry.name,
            parentResourcePath: entry.parentResourcePath,
            depth: entry.depth,
        });
    }
    catch (error) {
        if (error instanceof StableFileReadError)
            mapStableFileReadError(error);
        throw error;
    }
}
async function readFiles(root, entries, options) {
    const limit = pLimit(STABLE_RESOURCE_TREE_FILE_CONCURRENCY);
    const settled = await Promise.allSettled(entries.map((entry) => limit(readOneFile, root, entry, options)));
    const files = [];
    for (const result of settled) {
        if (result.status === "rejected")
            throw result.reason;
        files.push(result.value);
    }
    return Object.freeze(files);
}
function sameTree(left, right) {
    return (left.treeRootResourcePath === right.treeRootResourcePath &&
        sameFileNodeSnapshot(left.treeRootNode, right.treeRootNode) &&
        left.entries.length === right.entries.length &&
        left.entries.every((entry, index) => {
            const other = right.entries[index];
            return (other !== undefined &&
                entry.name === other.name &&
                entry.resourcePath === other.resourcePath &&
                entry.parentResourcePath === other.parentResourcePath &&
                entry.depth === other.depth &&
                sameFileNodeSnapshot(entry.node, other.node));
        }));
}
async function readTree(root, treeRootResourcePath, options) {
    const before = await scanTree(root, treeRootResourcePath, options, options.expectedNode, "before");
    const planned = collectFileEntries(before, options);
    const files = await readFiles(root, planned.entries, options);
    const after = await scanTree(root, treeRootResourcePath, options, before.treeRootNode, "after");
    if (!sameTree(before, after))
        fail("source-changed", "$tree");
    throwIfAborted(options.signal);
    return Object.freeze({
        treeRootResourcePath,
        treeRootNode: before.treeRootNode,
        entries: before.entries,
        files,
        totalFileBytes: planned.totalBytes,
    });
}
/** 稳定读取 RootedDirectory 自身的完整资源树内容事实。 */
export async function readStableRootResourceTree(root, options) {
    assertFileLimit(options.maximumFiles);
    throwIfAborted(options.signal);
    return readTree(root, null, options);
}
/** 稳定读取 `RootedDirectory` 内一个资源目录的完整目录树内容事实。 */
export async function readStableResourceTree(root, resourcePath, options) {
    assertFileLimit(options.maximumFiles);
    throwIfAborted(options.signal);
    return readTree(root, resourcePath, options);
}
