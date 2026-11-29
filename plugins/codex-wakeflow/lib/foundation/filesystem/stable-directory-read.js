import { constants as fileSystemConstants } from "node:fs";
import { lstat, opendir, open as openFileHandle } from "node:fs/promises";
import nodePath from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import pLimit from "p-limit";
import { failWith, ModuleError } from "../error/module-error.js";
import { readNodeSystemErrorCode } from "../node/node-system-error.js";
import { decodeUtf8, Utf8Error } from "../text/utf8.js";
import { createFileNodeSnapshot, sameFileNodeSnapshot, } from "./file-node-snapshot.js";
import { PortableResourcePathError, parsePortableResourcePath, } from "./portable-resource-path.js";
import { RootedDirectoryError, } from "./rooted-directory.js";
import { throwIfAborted } from "../node/abort-signal.js";
/**
 * 稳定目录读取的公共错误。
 *
 * 错误不回显物理路径、资源引用、目录项名称、节点元数据、限制值、系统调用、
 * 取消原因或 Node.js 底层原因。
 */
export class StableDirectoryReadError extends ModuleError {
    static code = "wakeflow-stable-directory-read";
    /**
     * 读输给了并发的写者：没有钉住节点的读重读几次之后仍在变（`source-changed`），或分页读取的后一页发现
     * 目录已经不是第一页的那一个（`expectation-changed`）。重试能赢，公开边界据此报并发冲突（1.4.5 L24）。
     */
    sourceChanged;
    constructor(reason, path, options) {
        super(reason, path, options);
        this.sourceChanged = reason === "source-changed" || reason === "expectation-changed";
    }
}
/**
 * Node 24 支持以 `buffer` 编码返回原始目录项名称；当前 Node 类型声明仍把
 * `opendir` 收窄为字符编码。类型桥只保留实际使用的 read/close 表面，读取时还会
 * 复验名称确实是 Buffer，避免把有损字符串当成物理名称字节。
 */
const openRawNameDirectory = opendir;
/** 单次目录项 `lstat` 使用的内部固定并发上限，不属于公开 API。 */
const STABLE_DIRECTORY_LSTAT_CONCURRENCY = 8;
/**
 * 没有钉住目录节点的读输给并发的目录项变化后，第二次、第三次读之前各等多久（B20）。目录的变化成串
 * 到来：一次原子写先建暂存，写完同步后改名或链接，新建再删暂存。量过一个 fsync 根上有 40 与 200 个
 * 认领状态的看板（2026-11-28）：一次认领替换加一次索引刷新让 `board/` 变四次，一个文件的那一串
 * 多在 4–9 毫秒、最长 18 毫秒，状态写完到索引写起隔着刷新的列举（22–32 毫秒），一次目录读 2–8 毫秒。
 * 所以先等过一串（10 毫秒），再等过下一串（40 毫秒）：一对写者整个过去之后的第三次仍输，才是目录正被
 * 连续改写。
 */
const UNPINNED_DIRECTORY_READ_RETRY_DELAYS_MILLISECONDS = Object.freeze([
    10, 40,
]);
const fail = failWith(StableDirectoryReadError);
/**
 * 目录项上限界定一次枚举与它的内存：类型表达不了范围，NaN 或负数会让上限失效，所以在消费它的
 * 这里断言一次（1.4.5 层次计划 A，R4）。分页多读一项作为“还有”的证明，所以页的上限至少是一，
 * 加一之后仍是安全整数。
 */
function assertMaximumEntries(maximumEntries, page) {
    if (!Number.isSafeInteger(maximumEntries) ||
        maximumEntries < (page ? 1 : 0) ||
        (page && maximumEntries >= Number.MAX_SAFE_INTEGER)) {
        fail("input", "$options.maximumEntries");
    }
}
function compareText(left, right) {
    return left < right ? -1 : left > right ? 1 : 0;
}
function sameNames(left, right) {
    return left.length === right.length && left.every((name, index) => name === right[index]);
}
function assertExpectedNode(actual, expected) {
    if (expected !== undefined && !sameFileNodeSnapshot(actual, expected)) {
        fail("expectation-changed", "$options.expectedNode");
    }
}
function requiredOpenFlags() {
    const directory = fileSystemConstants.O_DIRECTORY;
    const noFollow = fileSystemConstants.O_NOFOLLOW;
    if (typeof directory !== "number" || typeof noFollow !== "number") {
        fail("unsupported-platform", "$root");
    }
    return fileSystemConstants.O_RDONLY | directory | noFollow;
}
async function inspectInitialRoot(root) {
    let node;
    try {
        node = await root.assertCurrent("$root");
    }
    catch (error) {
        if (error instanceof RootedDirectoryError) {
            if (error.reason === "unsupported-platform") {
                fail("unsupported-platform", "$root", error);
            }
            fail("root-scope", "$root", error);
        }
        throw error;
    }
    if (node.kind !== "directory")
        fail("root-scope", "$root");
    return Object.freeze({
        directoryResourcePath: null,
        physicalPath: root.absolutePath,
        node,
        errorPath: "$root",
    });
}
async function inspectInitialResource(root, resourcePath) {
    let resource;
    try {
        resource = await root.inspectExistingResource(resourcePath, "$resourcePath");
    }
    catch (error) {
        if (error instanceof RootedDirectoryError) {
            if (error.reason === "resource-not-found") {
                fail("not-found", "$resourcePath", error);
            }
            if (error.reason === "resource-path")
                fail("input", "$resourcePath", error);
            if (error.reason === "resource-changed" || error.reason === "resource-alias") {
                fail("source-changed", "$resourcePath", error);
            }
            if (error.reason === "unsupported-platform") {
                fail("unsupported-platform", "$resourcePath", error);
            }
            fail("root-scope", "$resourcePath", error);
        }
        throw error;
    }
    if (resource.node.kind === "symbolic-link") {
        fail("symlink", "$resourcePath");
    }
    if (resource.node.kind !== "directory") {
        fail("not-directory", "$resourcePath");
    }
    return Object.freeze({
        directoryResourcePath: resourcePath,
        physicalPath: resource.physicalPath,
        node: resource.node,
        errorPath: "$resourcePath",
    });
}
async function inspectFinalTarget(root, target) {
    try {
        if (target.directoryResourcePath === null) {
            return await root.assertCurrent("$root");
        }
        const resource = await root.inspectExistingResource(target.directoryResourcePath, "$resourcePath");
        return resource.node;
    }
    catch (error) {
        if (error instanceof RootedDirectoryError) {
            fail("source-changed", target.errorPath, error);
        }
        throw error;
    }
}
async function openStableDirectory(target) {
    const flags = requiredOpenFlags();
    try {
        return await openFileHandle(target.physicalPath, flags);
    }
    catch (error) {
        const code = readNodeSystemErrorCode(error);
        if (code === "ENOENT" || code === "ENOTDIR" || code === "ELOOP") {
            fail("source-changed", target.errorPath, error);
        }
        fail("io-failure", target.errorPath, error);
    }
}
async function snapshotOpenedDirectory(handle, errorPath) {
    try {
        return createFileNodeSnapshot(await handle.stat({ bigint: true }), errorPath);
    }
    catch (cause) {
        fail("source-changed", errorPath, cause);
    }
}
function decodeDirectoryEntryName(value) {
    try {
        return decodeUtf8(value, "$entries");
    }
    catch (error) {
        if (error instanceof Utf8Error)
            fail("entry-path", "$entries", error);
        throw error;
    }
}
async function enumerateNames(physicalPath, maximumEntries, signal, pageAfterName) {
    let directory;
    try {
        directory = await openRawNameDirectory(physicalPath, {
            encoding: "buffer",
            recursive: false,
        });
    }
    catch (error) {
        const code = readNodeSystemErrorCode(error);
        if (code === "ENOENT" || code === "ENOTDIR" || code === "ELOOP") {
            fail("source-changed", "$entries", error);
        }
        fail("io-failure", "$entries", error);
    }
    const names = [];
    let primaryError;
    try {
        while (true) {
            throwIfAborted(signal);
            let entry;
            try {
                entry = await directory.read();
            }
            catch (error) {
                throwIfAborted(signal);
                const code = readNodeSystemErrorCode(error);
                if (code === "ENOENT" || code === "ENOTDIR" || code === "ELOOP") {
                    fail("source-changed", "$entries", error);
                }
                fail("io-failure", "$entries", error);
            }
            if (entry === null)
                break;
            const rawName = entry.name;
            if (!Buffer.isBuffer(rawName))
                fail("io-failure", "$entries");
            const name = decodeDirectoryEntryName(rawName);
            if (pageAfterName === undefined) {
                if (names.length >= maximumEntries)
                    fail("too-many-entries", "$entries");
                names.push(name);
            }
            else if (name > pageAfterName) {
                // Keep only the smallest page, regardless of filesystem enumeration order.
                // The extra lookahead name proves whether another page exists.
                if (names.length === maximumEntries && name > names.at(-1))
                    continue;
                let low = 0;
                let high = names.length;
                while (low < high) {
                    const middle = (low + high) >>> 1;
                    if (names[middle] < name)
                        low = middle + 1;
                    else
                        high = middle;
                }
                if (names[low] === name)
                    fail("entry-path", "$entries");
                names.splice(low, 0, name);
                if (names.length > maximumEntries)
                    names.pop();
            }
        }
    }
    catch (error) {
        primaryError = error;
    }
    try {
        await directory.close();
    }
    catch (cause) {
        if (primaryError === undefined)
            fail("close-failure", "$entries", cause);
    }
    if (primaryError !== undefined)
        throw primaryError;
    throwIfAborted(signal);
    names.sort(compareText);
    for (let index = 1; index < names.length; index += 1) {
        if (names[index - 1] === names[index])
            fail("entry-path", "$entries");
    }
    return Object.freeze(names);
}
function entryResourcePath(directoryResourcePath, name, index) {
    const candidate = directoryResourcePath === null ? name : `${directoryResourcePath}/${name}`;
    try {
        return parsePortableResourcePath(candidate, `$entries/${index}`);
    }
    catch (error) {
        if (error instanceof PortableResourcePathError) {
            fail("entry-path", `$entries/${index}`, error);
        }
        throw error;
    }
}
async function inspectEntry(target, name, index, signal, verification) {
    throwIfAborted(signal);
    const resourcePath = entryResourcePath(target.directoryResourcePath, name, index);
    let node;
    try {
        const stats = await lstat(nodePath.join(target.physicalPath, name), { bigint: true });
        node = createFileNodeSnapshot(stats, `$entries/${index}.node`);
    }
    catch (error) {
        if (verification)
            fail("source-changed", `$entries/${index}`, error);
        if (readNodeSystemErrorCode(error) === "ENOENT") {
            fail("source-changed", `$entries/${index}`, error);
        }
        fail("io-failure", `$entries/${index}`, error);
    }
    return Object.freeze({ name, resourcePath, node });
}
async function inspectEntries(target, names, signal, verification) {
    const limit = pLimit(STABLE_DIRECTORY_LSTAT_CONCURRENCY);
    const tasks = names.map((name, index) => limit(inspectEntry, target, name, index, signal, verification));
    const settled = await Promise.allSettled(tasks);
    const entries = [];
    for (const result of settled) {
        if (result.status === "rejected")
            throw result.reason;
        entries.push(result.value);
    }
    return Object.freeze(entries);
}
function sameEntries(left, right) {
    return (left.length === right.length &&
        left.every((entry, index) => {
            const other = right[index];
            return (other !== undefined &&
                entry.name === other.name &&
                entry.resourcePath === other.resourcePath &&
                sameFileNodeSnapshot(entry.node, other.node));
        }));
}
async function readStableDirectory(root, target, options) {
    const handle = await openStableDirectory(target);
    let primaryError;
    let result;
    try {
        const opened = await snapshotOpenedDirectory(handle, target.errorPath);
        if (opened.kind !== "directory" || !sameFileNodeSnapshot(target.node, opened)) {
            fail("source-changed", target.errorPath);
        }
        const firstNames = await enumerateNames(target.physicalPath, options.maximumEntries, options.signal, options.pageAfterName);
        const firstEntries = await inspectEntries(target, firstNames, options.signal, false);
        const secondNames = await enumerateNames(target.physicalPath, options.maximumEntries, options.signal, options.pageAfterName);
        if (!sameNames(firstNames, secondNames)) {
            fail("source-changed", "$entries");
        }
        const secondEntries = await inspectEntries(target, secondNames, options.signal, true);
        if (!sameEntries(firstEntries, secondEntries)) {
            fail("source-changed", "$entries");
        }
        const afterHandle = await snapshotOpenedDirectory(handle, target.errorPath);
        const afterPath = await inspectFinalTarget(root, target);
        if (afterPath.kind !== "directory" ||
            !sameFileNodeSnapshot(opened, afterHandle) ||
            !sameFileNodeSnapshot(afterHandle, afterPath)) {
            fail("source-changed", target.errorPath);
        }
        throwIfAborted(options.signal);
        result = Object.freeze({
            directoryResourcePath: target.directoryResourcePath,
            directoryNode: afterPath,
            entries: firstEntries,
        });
    }
    catch (error) {
        primaryError = error;
    }
    try {
        await handle.close();
    }
    catch (cause) {
        if (primaryError === undefined)
            fail("close-failure", target.errorPath, cause);
    }
    if (primaryError !== undefined)
        throw primaryError;
    if (result === undefined)
        fail("io-failure", target.errorPath);
    return result;
}
/**
 * 从核对起点到读完的一次读取：没有钉住目录节点时，以 `source-changed` 结束的那一次按等待表稍等后从头
 * 再读，一共至多三次（B20）；钉住了节点的读与别的失败原样抛出。
 */
async function readRetryingUnpinned(expectedNode, signal, read) {
    for (let attempt = 0;; attempt += 1) {
        const wait = UNPINNED_DIRECTORY_READ_RETRY_DELAYS_MILLISECONDS[attempt];
        try {
            return await read();
        }
        catch (error) {
            if (expectedNode !== undefined ||
                wait === undefined ||
                !(error instanceof StableDirectoryReadError) ||
                error.reason !== "source-changed") {
                throw error;
            }
        }
        // 输掉的那一次不再往上报：等过这一串变化，中止优先于下一次读。
        await delay(wait);
        throwIfAborted(signal);
    }
}
/** 稳定读取 RootedDirectory 自身的一层直属目录项。 */
export async function readStableRootDirectory(root, options) {
    const { maximumEntries, expectedNode, signal } = options;
    assertMaximumEntries(maximumEntries, false);
    throwIfAborted(signal);
    return readRetryingUnpinned(expectedNode, signal, async () => {
        const target = await inspectInitialRoot(root);
        assertExpectedNode(target.node, expectedNode);
        throwIfAborted(signal);
        return readStableDirectory(root, target, { maximumEntries, signal });
    });
}
/** 稳定读取 `RootedDirectory` 内一个已有资源目录的直属目录项。 */
export async function readStableResourceDirectory(root, resourcePath, options) {
    const { maximumEntries, expectedNode, signal } = options;
    assertMaximumEntries(maximumEntries, false);
    throwIfAborted(signal);
    return readRetryingUnpinned(expectedNode, signal, async () => {
        const target = await inspectInitialResource(root, resourcePath);
        assertExpectedNode(target.node, expectedNode);
        throwIfAborted(signal);
        return readStableDirectory(root, target, { maximumEntries, signal });
    });
}
/**
 * 与 `readStableResourceDirectory` 相同的读取，只是目录不在时返回 `null`（1.4.5）："不在"恰好是那边抛出
 * `not-found` 的情形，不更宽；其余失败照旧抛出同样的错误。抛出的形式要保留 `not-found` 的原因链（公共
 * 错误投影读它），所以这里接住它。
 */
export async function readStableResourceDirectoryOrNull(root, resourcePath, options) {
    try {
        return await readStableResourceDirectory(root, resourcePath, options);
    }
    catch (error) {
        if (error instanceof StableDirectoryReadError && error.reason === "not-found")
            return null;
        throw error;
    }
}
/** 页的界限：多读一项作为“还有”的证明；游标是上一页最后一项的名字，第一页从空名之后读起。 */
function pageBounds(options) {
    assertMaximumEntries(options.maximumEntries, true);
    return {
        maximumEntries: options.maximumEntries + 1,
        signal: options.signal,
        pageAfterName: options.afterName ?? "",
    };
}
function directoryPage(page, maximumEntries) {
    return Object.freeze({
        ...page,
        entries: Object.freeze(page.entries.slice(0, maximumEntries - 1)),
        hasMore: page.entries.length === maximumEntries,
    });
}
/**
 * Read a bounded page without bounding the directory's total entry count.
 * Two full name enumerations retain only the smallest page plus one lookahead;
 * node reads and memory are bounded by maximumEntries. Pass the first page's
 * directoryNode as expectedNode on every subsequent page to reject changes
 * between pages. A page is not a complete directory inventory when hasMore.
 */
export async function readStableResourceDirectoryPage(root, resourcePath, options) {
    const bounds = pageBounds(options);
    throwIfAborted(bounds.signal);
    return readRetryingUnpinned(options.expectedNode, bounds.signal, async () => {
        const target = await inspectInitialResource(root, resourcePath);
        assertExpectedNode(target.node, options.expectedNode);
        return directoryPage(await readStableDirectory(root, target, bounds), bounds.maximumEntries);
    });
}
/** Same paged contract at an already opened root, avoiding repeated ancestor walks. */
export async function readStableRootDirectoryPage(root, options) {
    const bounds = pageBounds(options);
    throwIfAborted(bounds.signal);
    return readRetryingUnpinned(options.expectedNode, bounds.signal, async () => {
        const target = await inspectInitialRoot(root);
        assertExpectedNode(target.node, options.expectedNode);
        return directoryPage(await readStableDirectory(root, target, bounds), bounds.maximumEntries);
    });
}
