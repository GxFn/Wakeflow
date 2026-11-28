import { failWith, ModuleError } from "../error/module-error.js";
import { sameFileNodeSnapshot } from "./file-node-snapshot.js";
import { closeExactResourceHandle, RootedExactResourceHandle, translateExactResourceHandleError, } from "./rooted-exact-resource-handle.js";
import { closeParentHandle, parentOpenRefusal, RootedResourceParentHandle, translateParentHandleError, } from "./rooted-resource-parent-handle.js";
import { throwIfAborted } from "../node/abort-signal.js";
/** 指定普通文件持久性结算失败时返回的稳定、脱敏错误。 */
export class DurableRegularFileSettlementError extends ModuleError {
    static code = "wakeflow-durable-regular-file-settlement";
}
const fail = failWith(DurableRegularFileSettlementError);
function mapParentError(error, operation) {
    if (operation === "sync" && error.reason === "sync-failure") {
        fail("durability-failure", "$resourcePath", error);
    }
    const refusal = operation === "open" ? parentOpenRefusal(error) : undefined;
    if (refusal !== undefined)
        fail(refusal, refusal === "root-scope" ? "$root" : "$resourcePath", error);
    fail("parent-changed", "$resourcePath", error);
}
function openParent(root, resourcePath) {
    return translateParentHandleError(() => RootedResourceParentHandle.open(root, resourcePath, "$resourcePath"), (error) => mapParentError(error, "open"));
}
function assertParentCurrent(parent) {
    return translateParentHandleError(() => parent.assertCurrent(), (error) => mapParentError(error, "current"));
}
function syncParent(parent) {
    return translateParentHandleError(() => parent.sync(), (error) => mapParentError(error, "sync"));
}
function closeParent(parent) {
    return closeParentHandle(parent, (error) => new DurableRegularFileSettlementError("close-failure", "$resourcePath", { cause: error }));
}
function mapResourceError(error, operation) {
    if (operation === "sync" && error.reason === "sync-failure") {
        fail("durability-failure", "$resourcePath", error);
    }
    if (operation === "settled" || operation === "sync") {
        fail("commit-uncertain", "$resourcePath", error);
    }
    if (operation === "current")
        fail("resource-changed", "$resourcePath", error);
    if (error.reason === "input")
        fail("input", "$resourcePath", error);
    if (error.reason === "root-scope")
        fail("root-scope", "$root", error);
    if (error.reason === "resource-not-found") {
        fail("resource-not-found", "$resourcePath", error);
    }
    if (error.reason === "resource-symlink") {
        fail("resource-symlink", "$resourcePath", error);
    }
    if (error.reason === "resource-kind") {
        fail("resource-not-file", "$resourcePath", error);
    }
    if (error.reason === "resource-open-failure") {
        fail("resource-open-failure", "$resourcePath", error);
    }
    fail("resource-changed", "$resourcePath", error);
}
function openResource(root, resourcePath, expectedNode) {
    return translateExactResourceHandleError(() => RootedExactResourceHandle.openRegularFile(root, resourcePath, expectedNode, "$resourcePath"), (error) => mapResourceError(error, "open"));
}
function assertResourceCurrent(resource, operation) {
    return translateExactResourceHandleError(() => resource.assertPathCurrent(), (error) => mapResourceError(error, operation));
}
function syncResource(resource) {
    return translateExactResourceHandleError(() => resource.syncOpenedNode(), (error) => mapResourceError(error, "sync"));
}
function closeResource(resource) {
    return closeExactResourceHandle(resource, (error) => new DurableRegularFileSettlementError("close-failure", "$resourcePath", { cause: error }));
}
/**
 * 为已经存在且仍与指定预期一致的普通文件补做持久性结算。
 *
 * 取消只在任何同步开始前生效；一旦开始同步文件，本函数会继续完成父目录同步与最终
 * 复验，避免向调用方返回“只同步了 inode、未同步目录项”的不完整成功结果。
 */
export async function settleRegularFileDurability(root, resourcePath, options) {
    const { expectedNode, signal } = options;
    throwIfAborted(signal);
    const parent = await openParent(root, resourcePath);
    let resource;
    let settled = false;
    let primaryError;
    try {
        resource = await openResource(root, resourcePath, expectedNode);
        if (resource.resourceAbsolutePath !== parent.resourceAbsolutePath) {
            fail("root-scope", "$resourcePath");
        }
        await assertParentCurrent(parent);
        await assertResourceCurrent(resource, "current");
        throwIfAborted(signal);
        const syncedNode = await syncResource(resource);
        if (!sameFileNodeSnapshot(expectedNode, syncedNode)) {
            fail("commit-uncertain", "$resourcePath");
        }
        await syncParent(parent);
        await assertParentCurrent(parent);
        const finalNode = await assertResourceCurrent(resource, "settled");
        if (!sameFileNodeSnapshot(expectedNode, finalNode) ||
            !sameFileNodeSnapshot(syncedNode, finalNode)) {
            fail("commit-uncertain", "$resourcePath");
        }
        settled = true;
    }
    catch (error) {
        primaryError = error;
    }
    if (resource !== undefined) {
        const closeError = await closeResource(resource);
        if (primaryError === undefined && closeError !== undefined) {
            primaryError = closeError;
        }
    }
    const parentCloseError = await closeParent(parent);
    if (primaryError === undefined && parentCloseError !== undefined) {
        primaryError = parentCloseError;
    }
    if (primaryError !== undefined)
        throw primaryError;
    if (!settled)
        fail("commit-uncertain", "$resourcePath");
}
