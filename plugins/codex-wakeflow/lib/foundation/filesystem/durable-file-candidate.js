import { Buffer } from "node:buffer";
import { constants as fileSystemConstants } from "node:fs";
import { computeSha256Digest, Sha256Error } from "../crypto/sha256.js";
import { failWith, ModuleError } from "../error/module-error.js";
import { throwIfAborted } from "../node/abort-signal.js";
import { readNodeSystemErrorCode } from "../node/node-system-error.js";
import { parseByteCount } from "../numeric/byte-count.js";
import { DURABLE_ATOMIC_FILE_MAXIMUM_BYTES } from "./durable-atomic-file-write-contract.js";
import { createFileNodeSnapshot, sameFileAfterLinkChange, sameFileNodeSnapshot, } from "./file-node-snapshot.js";
import { filesystemMutation } from "./filesystem-mutation.js";
import { RootedResourceParentHandle, translateParentHandleError, } from "./rooted-resource-parent-handle.js";
export class DurableFileCandidateError extends ModuleError {
    static code = "wakeflow-durable-file-candidate";
}
/** 与耐久原子单文件写入一致的Foundation单文件硬上限。 */
const DURABLE_FILE_CANDIDATE_MAXIMUM_BYTES = DURABLE_ATOMIC_FILE_MAXIMUM_BYTES;
const fail = failWith(DurableFileCandidateError);
/**
 * 字节的私有副本、容量与摘要：先复制再算摘要，调用方之后改它自己的数组不影响写下的内容。
 * 字节类型由签名保证，不再复验。
 */
function snapshotInput(value) {
    const byteCount = parseByteCount(value.byteLength, "$bytes");
    if (byteCount > DURABLE_FILE_CANDIDATE_MAXIMUM_BYTES) {
        fail("capacity", "$bytes");
    }
    let bytes;
    try {
        bytes = Buffer.from(value);
    }
    catch (cause) {
        fail("capacity", "$bytes", cause);
    }
    let digest;
    try {
        digest = computeSha256Digest(bytes, "$bytes");
    }
    catch (error) {
        if (error instanceof Sha256Error)
            fail("hash-failure", "$bytes", error);
        throw error;
    }
    return Object.freeze({
        bytes,
        byteCount,
        digest,
    });
}
function openFlags() {
    const noFollow = fileSystemConstants.O_NOFOLLOW;
    if (typeof noFollow !== "number")
        fail("root-scope", "$root");
    return (fileSystemConstants.O_RDWR | fileSystemConstants.O_CREAT | fileSystemConstants.O_EXCL | noFollow);
}
function snapshotNode(value, reason) {
    try {
        return createFileNodeSnapshot(value, "$candidate");
    }
    catch (cause) {
        fail(reason, "$candidate", cause);
    }
}
async function snapshotHandle(handle, reason) {
    try {
        return snapshotNode(await handle.stat({ bigint: true }), reason);
    }
    catch (error) {
        if (error instanceof DurableFileCandidateError)
            throw error;
        fail(reason, "$candidate", error);
    }
}
function assertParentCurrent(parent, reason, path) {
    return translateParentHandleError(() => parent.assertCurrent(), (error) => fail(reason, path, error));
}
function inspectParentTarget(parent, reason, path) {
    return translateParentHandleError(() => parent.inspectTarget(), (error) => fail(reason, path, error));
}
function syncParent(parent) {
    return translateParentHandleError(() => parent.sync(), (error) => fail("durability-failure", "$candidate", error));
}
async function writeAll(handle, bytes, signal) {
    let offset = 0;
    while (offset < bytes.byteLength) {
        throwIfAborted(signal);
        let written;
        try {
            ({ bytesWritten: written } = await handle.write(bytes, offset, bytes.byteLength - offset, offset));
        }
        catch (cause) {
            throwIfAborted(signal);
            fail("write-failure", "$candidate", cause);
        }
        if (written <= 0 || written > bytes.byteLength - offset) {
            fail("write-failure", "$candidate");
        }
        offset += written;
    }
}
async function verifyBytes(handle, input, signal) {
    const before = await snapshotHandle(handle, "candidate-changed");
    let scratch;
    try {
        scratch = Buffer.allocUnsafe(Math.min(input.byteCount || 1, 512 * 1024));
    }
    catch (cause) {
        fail("candidate-changed", "$candidate", cause);
    }
    let offset = 0;
    while (offset < input.byteCount) {
        throwIfAborted(signal);
        const length = Math.min(scratch.byteLength, input.byteCount - offset);
        let filled = 0;
        while (filled < length) {
            let read;
            try {
                ({ bytesRead: read } = await handle.read(scratch, filled, length - filled, offset + filled));
            }
            catch (cause) {
                throwIfAborted(signal);
                fail("candidate-changed", "$candidate", cause);
            }
            if (read <= 0 || read > length - filled) {
                fail("candidate-changed", "$candidate");
            }
            filled += read;
        }
        if (!scratch.subarray(0, length).equals(input.bytes.subarray(offset, offset + length))) {
            fail("candidate-changed", "$candidate");
        }
        offset += length;
    }
    throwIfAborted(signal);
    try {
        if ((await handle.read(scratch, 0, 1, input.byteCount)).bytesRead !== 0) {
            fail("candidate-changed", "$candidate");
        }
    }
    catch (error) {
        if (error instanceof DurableFileCandidateError)
            throw error;
        fail("candidate-changed", "$candidate", error);
    }
    const after = await snapshotHandle(handle, "candidate-changed");
    if (!sameFileNodeSnapshot(before, after)) {
        fail("candidate-changed", "$candidate");
    }
    return after;
}
async function closeParent(parent) {
    try {
        await parent.close();
        return undefined;
    }
    catch (error) {
        return new DurableFileCandidateError("close-failure", "$candidate", { cause: error });
    }
}
/** 直接创建并同步一个具名、非权威文件候选资源。 */
export async function createFileCandidateDurably(root, resourcePath, bytesValue, options) {
    const { mode, durability = "fsync", signal } = options;
    throwIfAborted(signal);
    const input = snapshotInput(bytesValue);
    return performCreate(root, resourcePath, input, { mode, durability, signal }, "candidate");
}
/**
 * 创建目录树候选的一个成员文件：内容同步一次，不同步父目录，不回读字节。
 *
 * 只供目录树候选使用；成员所在目录由树在全部成员写完之后同步。
 */
export async function createDirectoryTreeMemberFileDurably(root, resourcePath, bytesValue, options) {
    const { mode, signal } = options;
    throwIfAborted(signal);
    const input = snapshotInput(bytesValue);
    return performCreate(root, resourcePath, input, { mode, durability: "content-only", signal }, "tree-member");
}
async function performCreate(root, resourcePath, input, options, profile) {
    // 候选档写后、同步后、目录项同步后各回读一次字节；成员档只看句柄元数据。
    const observe = (handle) => profile === "candidate"
        ? verifyBytes(handle, input, options.signal)
        : snapshotHandle(handle, "candidate-changed");
    const parent = await translateParentHandleError(() => RootedResourceParentHandle.open(root, resourcePath), (error) => {
        if (error.reason === "root-scope")
            fail("root-scope", "$root", error);
        if (error.reason === "input")
            fail("input", "$resourcePath", error);
        fail("parent", "$resourcePath", error);
    });
    let handle;
    let created = false;
    let primaryError;
    let result;
    try {
        await assertParentCurrent(parent, "parent", "$resourcePath");
        if ((await inspectParentTarget(parent, "parent", "$resourcePath")) !== null) {
            fail("target-exists", "$resourcePath");
        }
        try {
            handle = await filesystemMutation.openExclusive(parent.resourceAbsolutePath, openFlags(), 0o600);
            created = true;
        }
        catch (error) {
            if (readNodeSystemErrorCode(error) === "EEXIST") {
                fail("target-exists", "$resourcePath", error);
            }
            fail("create-failure", "$candidate", error);
        }
        await writeAll(handle, input.bytes, options.signal);
        throwIfAborted(options.signal);
        try {
            await handle.chmod(options.mode);
        }
        catch (cause) {
            fail("write-failure", "$candidate", cause);
        }
        let prepared = await observe(handle);
        if (prepared.kind !== "file" ||
            prepared.linkCount !== 1n ||
            prepared.permissionBits !== options.mode ||
            prepared.byteCount !== input.byteCount) {
            fail("candidate-changed", "$candidate");
        }
        // 内容同步同样由根的持久化级别决定；`content-only` 只放弃父目录条目的同步，
        // 而根为 `none` 时连内容同步一起跳过，其余复验完全不变。
        if (root.durability === "fsync") {
            try {
                await handle.sync();
            }
            catch (cause) {
                fail("sync-failure", "$candidate", cause);
            }
        }
        prepared = await observe(handle);
        await assertParentCurrent(parent, "candidate-changed", "$candidate");
        const pathNode = await inspectParentTarget(parent, "candidate-changed", "$candidate");
        if (pathNode === null || !sameFileNodeSnapshot(prepared, pathNode)) {
            fail("candidate-changed", "$candidate");
        }
        let finalPath = pathNode;
        if (profile === "candidate") {
            if (options.durability === "fsync")
                await syncParent(parent);
            const finalHandle = await verifyBytes(handle, input, options.signal);
            const finalPathNode = await inspectParentTarget(parent, "candidate-changed", "$candidate");
            if (finalPathNode === null || !sameFileNodeSnapshot(finalHandle, finalPathNode)) {
                fail("candidate-changed", "$candidate");
            }
            finalPath = finalPathNode;
        }
        result = Object.freeze({
            resourcePath,
            node: finalPath,
            byteCount: input.byteCount,
            digest: input.digest,
        });
    }
    catch (error) {
        primaryError = error;
    }
    if (created && result === undefined && handle !== undefined) {
        try {
            const opened = await snapshotHandle(handle, "cleanup-failure");
            const current = await parent.inspectTarget();
            if (current === null ||
                opened.kind !== "file" ||
                current.kind !== "file" ||
                opened.linkCount !== 1n ||
                !sameFileNodeSnapshot(opened, current)) {
                fail("cleanup-failure", "$candidate");
            }
            await filesystemMutation.unlink(parent.resourceAbsolutePath);
            const retired = await snapshotHandle(handle, "cleanup-failure");
            if (!sameFileAfterLinkChange(opened, retired, 0n) || opened.linkCount !== 1n) {
                fail("cleanup-failure", "$candidate");
            }
            await parent.sync();
        }
        catch (error) {
            primaryError =
                error instanceof DurableFileCandidateError
                    ? error
                    : new DurableFileCandidateError("cleanup-failure", "$candidate", { cause: error });
        }
    }
    if (handle !== undefined) {
        try {
            await handle.close();
        }
        catch (error) {
            if (primaryError === undefined) {
                primaryError = new DurableFileCandidateError("close-failure", "$candidate", {
                    cause: error,
                });
            }
        }
    }
    const parentCloseError = await closeParent(parent);
    if (primaryError === undefined && parentCloseError !== undefined) {
        primaryError = parentCloseError;
    }
    if (primaryError !== undefined)
        throw primaryError;
    if (result === undefined)
        fail("candidate-changed", "$candidate");
    return result;
}
