import { failWith, ModuleError } from "../error/module-error.js";
import { readStableResourceDirectory, readStableRootDirectory, StableDirectoryReadError, } from "./stable-directory-read.js";
import { throwIfAborted } from "../node/abort-signal.js";
/**
 * 通用目录树扫描的稳定错误。
 *
 * 错误不回显物理根目录、资源引用、目录项名称、节点元数据、限制值、取消原因
 * 或 Node.js/底层原因。
 */
export class BoundedDirectoryTreeScanError extends ModuleError {
    static code = "wakeflow-bounded-directory-tree-scan";
}
const LOWER_REASON_MAP = {
    input: "input",
    "unsupported-platform": "root-scope",
    "root-scope": "root-scope",
    "not-found": "not-found",
    symlink: "symlink",
    "not-directory": "not-directory",
    "expectation-changed": "source-changed",
    "entry-path": "entry-path",
    "io-failure": "inspection-failure",
    "source-changed": "source-changed",
    "close-failure": "close-failure",
};
const fail = failWith(BoundedDirectoryTreeScanError);
/**
 * 两个上限界定整棵树的遍历与内存：类型表达不了范围，NaN 会让上限失效，所以在消费它们的这里断言
 * 一次（1.4.5 层次计划 A，R4）。
 */
function assertLimits(options) {
    for (const [value, path] of [
        [options.maximumEntries, "$options.maximumEntries"],
        [options.maximumDepth, "$options.maximumDepth"],
    ]) {
        if (!Number.isSafeInteger(value) || value < 0)
            fail("input", path);
    }
}
function compareText(left, right) {
    return left < right ? -1 : left > right ? 1 : 0;
}
function mapDirectoryReadError(error, limitReason) {
    if (error.reason === "too-many-entries") {
        fail(limitReason, limitReason === "entry-limit" ? "$tree.entries" : "$tree.depth", error);
    }
    fail(LOWER_REASON_MAP[error.reason], error.path, error);
}
function directoryReadOptions(maximumEntries, expectedNode, signal) {
    return {
        maximumEntries,
        ...(expectedNode === undefined ? {} : { expectedNode }),
        ...(signal === undefined ? {} : { signal }),
    };
}
async function readOneDirectory(root, resourcePath, maximumEntries, expectedNode, signal, limitReason) {
    try {
        const options = directoryReadOptions(maximumEntries, expectedNode, signal);
        return resourcePath === null
            ? await readStableRootDirectory(root, options)
            : await readStableResourceDirectory(root, resourcePath, options);
    }
    catch (error) {
        if (error instanceof StableDirectoryReadError) {
            if (expectedNode !== undefined &&
                (error.reason === "not-found" ||
                    error.reason === "symlink" ||
                    error.reason === "not-directory")) {
                fail("source-changed", "$options.expectedNode", error);
            }
            mapDirectoryReadError(error, limitReason);
        }
        throw error;
    }
}
function createTreeEntry(parent, entry) {
    return Object.freeze({
        name: entry.name,
        resourcePath: entry.resourcePath,
        parentResourcePath: parent.resourcePath,
        depth: parent.depth + 1,
        node: entry.node,
    });
}
/**
 * 把一个目录的直接子项记进结果，并把其中的子目录按逆序压栈——出栈时就是列举的顺序。
 */
function collectDirectoryChildren(pending, children, entries, pendingDirectories) {
    const childDirectories = [];
    for (const child of children) {
        const treeEntry = createTreeEntry(pending, child);
        entries.push(treeEntry);
        if (treeEntry.node.kind === "directory") {
            childDirectories.push(Object.freeze({
                resourcePath: treeEntry.resourcePath,
                depth: treeEntry.depth,
                expectedNode: treeEntry.node,
            }));
        }
    }
    for (let index = childDirectories.length - 1; index >= 0; index -= 1) {
        const child = childDirectories[index];
        if (child !== undefined)
            pendingDirectories.push(child);
    }
}
async function scanTree(root, treeRootResourcePath, options) {
    const pendingDirectories = [
        {
            resourcePath: treeRootResourcePath,
            depth: 0,
            expectedNode: options.expectedNode,
        },
    ];
    const entries = [];
    let treeRootNode;
    while (pendingDirectories.length > 0) {
        throwIfAborted(options.signal);
        const pending = pendingDirectories.pop();
        if (pending === undefined)
            fail("inspection-failure", "$tree");
        const atDepthLimit = pending.depth === options.maximumDepth;
        const remainingEntries = options.maximumEntries - entries.length;
        const directory = await readOneDirectory(root, pending.resourcePath, atDepthLimit ? 0 : remainingEntries, pending.expectedNode, options.signal, atDepthLimit ? "depth-limit" : "entry-limit");
        if (pending.depth === 0)
            treeRootNode = directory.directoryNode;
        if (atDepthLimit)
            continue;
        collectDirectoryChildren(pending, directory.entries, entries, pendingDirectories);
    }
    if (treeRootNode === undefined)
        fail("inspection-failure", "$tree");
    entries.sort((left, right) => compareText(left.resourcePath, right.resourcePath));
    throwIfAborted(options.signal);
    return Object.freeze({
        treeRootResourcePath,
        treeRootNode,
        entries: Object.freeze(entries),
    });
}
/** 有界扫描 RootedDirectory 自身的完整后代树。 */
export async function scanBoundedRootDirectoryTree(root, options) {
    assertLimits(options);
    throwIfAborted(options.signal);
    return scanTree(root, null, options);
}
/** 有界扫描 `RootedDirectory` 内一个资源目录的完整后代树。 */
export async function scanBoundedResourceDirectoryTree(root, resourcePath, options) {
    assertLimits(options);
    throwIfAborted(options.signal);
    return scanTree(root, resourcePath, options);
}
