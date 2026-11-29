import { constants as bufferConstants } from "node:buffer";
import { constants as fileSystemConstants } from "node:fs";
import { open as openFileHandle } from "node:fs/promises";
import { join as joinPath } from "node:path";
import { Sha256Hasher, Sha256HasherError } from "../crypto/sha256-hasher.js";
import { failWith, ModuleError } from "../error/module-error.js";
import { readNodeSystemErrorCode } from "../node/node-system-error.js";
import { createFileNodeSnapshot, FileNodeSnapshotError, sameFileNodeSnapshot, } from "./file-node-snapshot.js";
import { RootedDirectoryError, } from "./rooted-directory.js";
import { throwIfAborted } from "../node/abort-signal.js";
/**
 * Wakeflow Foundation / Filesystem：根作用域内稳定、有界的普通文件读取。
 *
 * 本模块在 `RootedDirectory` 下依次完成观察、预期节点检查、不跟随符号链接地打开、
 * 按位置分块读取并计算 SHA-256、文件末尾探测，以及句柄、路径和根目录复验。调用方
 * 必须显式提供最大字节数；需要完整内容时调用 `readStableFile`，只需要内容身份时
 * 调用 `readStableFileDigest`。两者共享同一读取内核，并且都只读取一个已打开的
 * `FileHandle`。
 *
 * 本层不解码文本、不解析 JSON、不判断所有者、权限位或硬链接策略，也不把成功读取
 * 解释为文件此后不可变或领域权威事实已经成立。
 *
 * 读的过程中节点变了报 `source-changed`；没有钉住节点的读（不带 `expectedNode`、也不是 `listed`）
 * 这时从头重读，一共至多三次（B20）。Wakeflow 的写者只用两种提交：硬链接新建（目标先有两个链接，
 * 删掉暂存后回到一个）与改名替换，所以不取写者锁的读者撞上一次提交时，路径下仍然始终是一份完整的
 * 已提交版本，重读就读到它。钉住了节点的读问的是"还是不是那一个"，变了就是答案，不重读。
 */
/** regular-file positioned read 的内部性能参数，不属于公共容量合同。 */
const STABLE_FILE_READ_CHUNK_BYTES = 512 * 1024;
/**
 * 稳定文件读取的公共、脱敏错误。
 *
 * 错误不回显物理路径、资源引用、文件字节、容量、摘要、取消原因或底层原因链。
 */
export class StableFileReadError extends ModuleError {
    static code = "wakeflow-stable-file-read";
    /**
     * 读输给了并发的写者：没有钉住节点的读重读几次之后仍在变（`source-changed`），或钉住的节点已经不是
     * 那一个（`expectation-changed`）。重试能赢，公开边界据此报并发冲突而不是 I/O 失败（1.4.5 L24）。
     */
    sourceChanged;
    constructor(reason, path, options) {
        super(reason, path, options);
        this.sourceChanged = reason === "source-changed" || reason === "expectation-changed";
    }
}
const fail = failWith(StableFileReadError);
async function inspectInitialResource(root, resourcePath) {
    try {
        return await root.inspectExistingResource(resourcePath, "$resourcePath");
    }
    catch (error) {
        if (error instanceof RootedDirectoryError) {
            if (error.reason === "resource-not-found") {
                fail("not-found", "$resourcePath", error);
            }
            if (error.reason === "resource-path") {
                fail("input", "$resourcePath", error);
            }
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
}
async function inspectFinalResource(root, resourcePath) {
    try {
        return await root.inspectExistingResource(resourcePath, "$resourcePath");
    }
    catch (error) {
        if (error instanceof RootedDirectoryError) {
            fail("source-changed", "$resourcePath", error);
        }
        throw error;
    }
}
function assertRegularFile(node) {
    if (node.kind === "symbolic-link")
        fail("symlink", "$resourcePath");
    if (node.kind !== "file")
        fail("not-file", "$resourcePath");
}
/** 列出来的那一项在 `root` 目录里的物理路径：名字只能是一段，不经路径核对。 */
function listedPhysicalPath(root, resourcePath) {
    if (resourcePath.includes("/"))
        fail("input", "$resourcePath");
    return joinPath(root.absolutePath, resourcePath);
}
function assertExpectedNode(actual, expected) {
    if (expected !== undefined && !sameFileNodeSnapshot(actual, expected)) {
        fail("expectation-changed", "$options.expectedNode");
    }
}
function assertWithinMaximum(byteCount, maximumBytes) {
    if (byteCount > maximumBytes)
        fail("too-large", "$resourcePath");
}
async function snapshotOpenedFile(handle) {
    let stats;
    try {
        stats = await handle.stat({ bigint: true });
    }
    catch (cause) {
        fail("source-changed", "$resourcePath", cause);
    }
    try {
        return createFileNodeSnapshot(stats, "$resourcePath");
    }
    catch (error) {
        if (error instanceof FileNodeSnapshotError) {
            fail("source-changed", "$resourcePath", error);
        }
        throw error;
    }
}
function requiredOpenFlags() {
    const noFollow = fileSystemConstants.O_NOFOLLOW;
    if (typeof noFollow !== "number") {
        fail("unsupported-platform", "$resourcePath");
    }
    const nonBlocking = typeof fileSystemConstants.O_NONBLOCK === "number" ? fileSystemConstants.O_NONBLOCK : 0;
    return fileSystemConstants.O_RDONLY | noFollow | nonBlocking;
}
async function openStableFile(physicalPath, listed) {
    try {
        return await openFileHandle(physicalPath, requiredOpenFlags());
    }
    catch (error) {
        // 列出来之后、打开之前被删掉的一项：没有读前的路径核对替它报"不在"，在这里报。
        if (listed && readNodeSystemErrorCode(error) === "ENOENT") {
            fail("not-found", "$resourcePath", error);
        }
        const code = readNodeSystemErrorCode(error);
        if (code === "ELOOP" || code === "ENOENT" || code === "ENOTDIR") {
            fail("source-changed", "$resourcePath", error);
        }
        fail("io-failure", "$resourcePath", error);
    }
}
/** 所有读取缓冲区分配失败都映射为稳定的运行时容量错误。 */
function allocateReadBuffer(byteLength) {
    try {
        return Buffer.allocUnsafe(byteLength);
    }
    catch (cause) {
        fail("too-large", "$resourcePath", cause);
    }
}
function createCapture(mode, byteCount) {
    if (mode === "digest")
        return null;
    if (byteCount > bufferConstants.MAX_LENGTH) {
        fail("too-large", "$resourcePath");
    }
    return allocateReadBuffer(byteCount);
}
async function readExactFile(handle, byteCount, capture, signal) {
    const hasher = new Sha256Hasher();
    const scratch = capture === null
        ? allocateReadBuffer(Math.min(STABLE_FILE_READ_CHUNK_BYTES, byteCount || 1))
        : null;
    let position = 0;
    while (position < byteCount) {
        throwIfAborted(signal);
        const remaining = byteCount - position;
        const length = Math.min(STABLE_FILE_READ_CHUNK_BYTES, remaining);
        const target = capture ?? scratch;
        if (target === null)
            fail("io-failure", "$resourcePath");
        const offset = capture === null ? 0 : position;
        let bytesRead;
        try {
            ({ bytesRead } = await handle.read(target, offset, length, position));
        }
        catch (cause) {
            throwIfAborted(signal);
            fail("io-failure", "$resourcePath", cause);
        }
        if (bytesRead <= 0 || bytesRead > length) {
            fail("source-changed", "$resourcePath");
        }
        try {
            hasher.update(target.subarray(offset, offset + bytesRead));
        }
        catch (error) {
            if (error instanceof Sha256HasherError) {
                fail("io-failure", "$resourcePath", error);
            }
            throw error;
        }
        position += bytesRead;
    }
    throwIfAborted(signal);
    const growthProbe = allocateReadBuffer(1);
    try {
        const probe = await handle.read(growthProbe, 0, 1, byteCount);
        if (probe.bytesRead !== 0)
            fail("source-changed", "$resourcePath");
    }
    catch (error) {
        if (error instanceof StableFileReadError)
            throw error;
        throwIfAborted(signal);
        fail("io-failure", "$resourcePath", error);
    }
    try {
        const result = hasher.digest();
        if (result.byteCount !== byteCount)
            fail("source-changed", "$resourcePath");
        return Object.freeze({ digest: result.digest, bytes: capture });
    }
    catch (error) {
        if (error instanceof StableFileReadError)
            throw error;
        if (error instanceof Sha256HasherError)
            fail("io-failure", "$resourcePath", error);
        throw error;
    }
}
/**
 * 没有钉住节点的读输给并发的原子提交时，从头读的总次数（B20）。一个写者的一次提交最多让已有的目标变
 * 两次——新建只在删暂存时变一次（链接之前开始的读得到 `not-found`），替换是结算死写者留下的第二个
 * 链接再加一次改名——所以第三次仍输就是有第二个写者在连续改写，照旧报 `source-changed`。不等待：
 * 每次重读都开始在打败上一次的那个变化之后。
 */
const UNPINNED_READ_ATTEMPTS = 3;
async function readStableFileVersion(root, resourcePath, options, mode) {
    const pinned = options.listed === true || options.expectedNode !== undefined;
    for (let attempt = 1;; attempt += 1) {
        try {
            return await readStableFileVersionOnce(root, resourcePath, options, mode);
        }
        catch (error) {
            if (pinned ||
                attempt >= UNPINNED_READ_ATTEMPTS ||
                !(error instanceof StableFileReadError) ||
                error.reason !== "source-changed") {
                throw error;
            }
        }
    }
}
async function readStableFileVersionOnce(root, resourcePath, options, mode) {
    const { maximumBytes, signal } = options;
    throwIfAborted(signal);
    // 列出来的一项以列目录时看到的节点为起点（类型保证它在）；否则先按路径看一次，再与预期比较。
    let initial = null;
    let initialNode;
    if (options.listed === true) {
        initialNode = options.expectedNode;
        assertRegularFile(initialNode);
    }
    else {
        initial = await inspectInitialResource(root, resourcePath);
        initialNode = initial.node;
        assertRegularFile(initialNode);
        assertExpectedNode(initialNode, options.expectedNode);
    }
    assertWithinMaximum(initialNode.byteCount, maximumBytes);
    if (mode === "bytes" && initialNode.byteCount > bufferConstants.MAX_LENGTH) {
        fail("too-large", "$resourcePath");
    }
    const handle = await openStableFile(initial === null ? listedPhysicalPath(root, resourcePath) : initial.physicalPath, initial === null);
    let primaryError;
    let result;
    try {
        const opened = await snapshotOpenedFile(handle);
        if (opened.kind !== "file" || !sameFileNodeSnapshot(initialNode, opened)) {
            fail(initial === null ? "expectation-changed" : "source-changed", "$resourcePath");
        }
        assertWithinMaximum(opened.byteCount, maximumBytes);
        const capture = createCapture(mode, opened.byteCount);
        const read = await readExactFile(handle, opened.byteCount, capture, signal);
        const afterHandle = await snapshotOpenedFile(handle);
        if (!sameFileNodeSnapshot(opened, afterHandle))
            fail("source-changed", "$resourcePath");
        let finalNode = afterHandle;
        if (initial !== null) {
            const afterPath = await inspectFinalResource(root, resourcePath);
            if (afterPath.node.kind !== "file" || !sameFileNodeSnapshot(afterHandle, afterPath.node)) {
                fail("source-changed", "$resourcePath");
            }
            finalNode = afterPath.node;
        }
        throwIfAborted(signal);
        result = Object.freeze({
            resourcePath,
            node: finalNode,
            byteCount: finalNode.byteCount,
            digest: read.digest,
            bytes: read.bytes,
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
            fail("close-failure", "$resourcePath", cause);
    }
    if (primaryError !== undefined)
        throw primaryError;
    if (result === undefined)
        fail("io-failure", "$resourcePath");
    return result;
}
/** 稳定读取普通文件的完整字节，并同时返回源摘要和最终节点事实。 */
export async function readStableFile(root, resourcePath, options) {
    const result = await readStableFileVersion(root, resourcePath, options, "bytes");
    if (result.bytes === null)
        fail("io-failure", "$resourcePath");
    return Object.freeze({
        resourcePath: result.resourcePath,
        node: result.node,
        byteCount: result.byteCount,
        digest: result.digest,
        bytes: result.bytes,
    });
}
/**
 * 与 `readStableFile` 相同的读取，只是目标不在时返回 `null`（1.4.5）："不在"恰好是那边抛出 `not-found`
 * 的情形，不更宽；其余失败照旧抛出同样的错误。抛出的形式要保留 `not-found` 的原因链（公共错误投影读它），
 * 所以这里接住它，而不是在两处构造点各自返回。
 */
export async function readStableFileOrNull(root, resourcePath, options) {
    try {
        return await readStableFile(root, resourcePath, options);
    }
    catch (error) {
        if (error instanceof StableFileReadError && error.reason === "not-found")
            return null;
        throw error;
    }
}
/** 流式读取并散列普通文件，不分配与完整文件等大的连续 Buffer。 */
export async function readStableFileDigest(root, resourcePath, options) {
    const result = await readStableFileVersion(root, resourcePath, options, "digest");
    return Object.freeze({
        resourcePath: result.resourcePath,
        node: result.node,
        byteCount: result.byteCount,
        digest: result.digest,
    });
}
