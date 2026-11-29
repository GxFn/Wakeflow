import { snapshotDurableAtomicFileHandle, } from "./durable-atomic-file-stage-io.js";
import { DurableAtomicFileWriteError, failDurableAtomicFileWrite as fail, } from "./durable-atomic-file-write-contract.js";
import { sameFileNodeIdentity, sameFileNodeSnapshot, } from "./file-node-snapshot.js";
import { closeParentHandle, parentOpenRefusal, RootedResourceParentHandle, translateParentHandleError, } from "./rooted-resource-parent-handle.js";
import { readStableFileDigest, StableFileReadError } from "./stable-file-read.js";
/**
 * 耐久原子写入中，目标及父目录 I/O 与替换预期的精确复验。读不到目标来比较报 `expectation-read-failure`：
 * 读摘要以 `too-large`、`io-failure`、`close-failure` 结束——前者是目标长过了上限（一次变化），后两者是
 * I/O；不在、符号链接、不是普通文件与读的时候变了都报 `expectation-changed`。
 */
function mapParentHandleError(error, operation) {
    if (operation === "sync" && error.reason === "sync-failure") {
        fail("durability-failure", "$resourcePath", error);
    }
    if (operation === "inspect" && error.reason === "target-inspection-failure") {
        fail("target-inspection-failure", "$resourcePath", error);
    }
    const refusal = operation === "open" ? parentOpenRefusal(error) : undefined;
    if (refusal !== undefined)
        fail(refusal, "$resourcePath", error);
    fail("parent-changed", "$resourcePath", error);
}
export function openDurableAtomicFileTargetParent(root, resourcePath) {
    return translateParentHandleError(() => RootedResourceParentHandle.open(root, resourcePath, "$resourcePath"), (error) => mapParentHandleError(error, "open"));
}
export async function assertDurableAtomicFileTargetParentCurrent(parent) {
    await translateParentHandleError(() => parent.assertCurrent(), (error) => mapParentHandleError(error, "current"));
}
function inspectDurableAtomicFileTarget(parent) {
    return translateParentHandleError(() => parent.inspectTarget(), (error) => mapParentHandleError(error, "inspect"));
}
export async function assertDurableAtomicFileTargetAbsent(parent) {
    if ((await inspectDurableAtomicFileTarget(parent)) !== null) {
        fail("target-exists", "$resourcePath");
    }
}
export async function syncDurableAtomicFileTargetParent(parent) {
    await translateParentHandleError(() => parent.sync(), (error) => mapParentHandleError(error, "sync"));
}
export function closeDurableAtomicFileTargetParent(parent) {
    return closeParentHandle(parent, (error) => new DurableAtomicFileWriteError(error.reason === "close-failure" ? "close-failure" : "parent-changed", "$resourcePath", { cause: error }));
}
export async function assertExpectedDurableAtomicFileTarget(root, resourcePath, expected, signal) {
    if (expected.resourcePath !== resourcePath) {
        fail("input", "$options.expected.resourcePath");
    }
    let current;
    try {
        current = await readStableFileDigest(root, resourcePath, signal === undefined
            ? {
                maximumBytes: expected.byteCount,
                expectedNode: expected.node,
            }
            : {
                maximumBytes: expected.byteCount,
                expectedNode: expected.node,
                signal,
            });
    }
    catch (error) {
        if (error instanceof StableFileReadError) {
            if (error.reason === "input")
                fail("input", "$resourcePath", error);
            if (error.reason === "root-scope" || error.reason === "unsupported-platform") {
                fail("root-scope", "$resourcePath", error);
            }
            if (error.reason === "not-found" ||
                error.reason === "symlink" ||
                error.reason === "not-file" ||
                error.reason === "expectation-changed" ||
                error.reason === "source-changed") {
                fail("expectation-changed", "$resourcePath", error);
            }
            fail("expectation-read-failure", "$resourcePath", error);
        }
        throw error;
    }
    if (current.resourcePath !== expected.resourcePath ||
        current.byteCount !== expected.byteCount ||
        current.digest !== expected.digest ||
        !sameFileNodeSnapshot(current.node, expected.node)) {
        fail("expectation-changed", "$resourcePath");
    }
}
export async function inspectCommittedDurableAtomicFileTarget(parent, stage, input, mode, expectedLinkCount) {
    const target = await inspectDurableAtomicFileTarget(parent);
    if (target === null)
        fail("commit-uncertain", "$resourcePath");
    const opened = await snapshotDurableAtomicFileHandle(stage.handle, "commit-uncertain", "$resourcePath");
    if (target.kind !== "file" ||
        opened.kind !== "file" ||
        target.byteCount !== input.byteCount ||
        target.permissionBits !== mode ||
        target.linkCount !== expectedLinkCount ||
        opened.linkCount !== expectedLinkCount ||
        !sameFileNodeIdentity(stage.node, opened) ||
        !sameFileNodeIdentity(opened, target) ||
        !sameFileNodeSnapshot(opened, target)) {
        fail("commit-uncertain", "$resourcePath");
    }
    return target;
}
