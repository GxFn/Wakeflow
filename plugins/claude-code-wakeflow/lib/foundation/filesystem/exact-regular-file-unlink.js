import { failWith, ModuleError } from "../error/module-error.js";
import { throwIfAborted } from "../node/abort-signal.js";
import { readNodeSystemErrorCode } from "../node/node-system-error.js";
import { sameFileAfterLinkChange, sameFileNodeIdentity, sameFileNodeSnapshot, } from "./file-node-snapshot.js";
import { filesystemMutation } from "./filesystem-mutation.js";
import { closeExactResourceHandle, RootedExactResourceHandle, translateExactResourceHandleError, } from "./rooted-exact-resource-handle.js";
import { closeParentHandle, parentOpenRefusal, RootedResourceParentHandle, translateParentHandleError, } from "./rooted-resource-parent-handle.js";
/**
 * 指定普通文件删除失败时返回的稳定错误。
 *
 * 错误不回显物理路径、资源引用、节点元数据、链接数、取消原因、系统调用或底层原因。
 * `unlink` 调用后的错误不得被解释为路径名一定仍然存在。
 */
export class ExactRegularFileUnlinkError extends ModuleError {
    static code = "wakeflow-exact-regular-file-unlink";
    /** `unlink` 调用之后的失败：路径名可能已经删掉，也可能没有。 */
    commitUncertain;
    constructor(reason, path, options) {
        super(reason, path, options);
        this.commitUncertain =
            reason === "commit-uncertain" ||
                reason === "durability-failure" ||
                reason === "close-failure";
    }
}
const fail = failWith(ExactRegularFileUnlinkError);
function mapParentHandleError(error, operation) {
    if (operation === "sync" && error.reason === "sync-failure") {
        fail("durability-failure", "$resourcePath", error);
    }
    if (operation === "inspect" && error.reason === "target-inspection-failure") {
        fail("commit-uncertain", "$resourcePath", error);
    }
    // inspect 与 sync 只在 unlink 提交之后使用：此后的父目录漂移不能读作路径仍存在。
    if (operation === "inspect" || operation === "sync") {
        fail("commit-uncertain", "$resourcePath", error);
    }
    const refusal = operation === "open" ? parentOpenRefusal(error) : undefined;
    if (refusal !== undefined)
        fail(refusal, "$resourcePath", error);
    fail("parent-changed", "$resourcePath", error);
}
function openResourceParent(root, resourcePath) {
    return translateParentHandleError(() => RootedResourceParentHandle.open(root, resourcePath, "$resourcePath"), (error) => mapParentHandleError(error, "open"));
}
function assertParentCurrent(parent) {
    return translateParentHandleError(() => parent.assertCurrent(), (error) => mapParentHandleError(error, "current"));
}
function inspectParentTarget(parent) {
    return translateParentHandleError(() => parent.inspectTarget(), (error) => mapParentHandleError(error, "inspect"));
}
function syncParent(parent) {
    return translateParentHandleError(() => parent.sync(), (error) => mapParentHandleError(error, "sync"));
}
function closeParent(parent) {
    return closeParentHandle(parent, (error) => new ExactRegularFileUnlinkError(error.reason === "close-failure" ? "close-failure" : "parent-changed", "$resourcePath", { cause: error }));
}
function mapExactSourceError(error, operation) {
    if (operation === "inspect-after-commit") {
        fail("commit-uncertain", "$resourcePath", error);
    }
    if (operation === "current")
        fail("source-changed", "$resourcePath", error);
    if (error.reason === "input")
        fail("input", "$resourcePath", error);
    if (error.reason === "root-scope")
        fail("root-scope", "$resourcePath", error);
    if (error.reason === "resource-not-found") {
        fail("source-not-found", "$resourcePath", error);
    }
    if (error.reason === "resource-symlink") {
        fail("source-symlink", "$resourcePath", error);
    }
    if (error.reason === "resource-kind") {
        fail("source-not-file", "$resourcePath", error);
    }
    if (error.reason === "resource-open-failure") {
        fail("source-open-failure", "$resourcePath", error);
    }
    fail("source-changed", "$resourcePath", error);
}
function openExactSource(root, resourcePath, expectedNode) {
    return translateExactResourceHandleError(() => RootedExactResourceHandle.openRegularFile(root, resourcePath, expectedNode, "$resourcePath"), (error) => mapExactSourceError(error, "open"));
}
function assertSourceCurrent(source) {
    return translateExactResourceHandleError(() => source.assertPathCurrent(), (error) => mapExactSourceError(error, "current"));
}
function inspectCommittedSource(source) {
    return translateExactResourceHandleError(() => source.inspectOpenedNode(), (error) => mapExactSourceError(error, "inspect-after-commit"));
}
function closeSource(source) {
    return closeExactResourceHandle(source, (error) => new ExactRegularFileUnlinkError("close-failure", "$resourcePath", { cause: error }));
}
async function observeSettlement(parent, retiredNode, settlement) {
    const current = await inspectParentTarget(parent);
    if (current === null)
        return false;
    if (settlement === "absent" || sameFileNodeIdentity(current, retiredNode)) {
        fail("commit-uncertain", "$resourcePath");
    }
    // replacement-allowed 只接纳不同 dev/ino 的 successor；它不证明 successor 内容。
    return true;
}
/**
 * 耐久删除仍与指定冻结节点一致的普通文件路径名。
 *
 * 成功 receipt 始终证明原 inode linkCount-1。默认 settlement 还证明 pathname
 * absent；replacement-allowed 则只证明若原名已有 successor，它与原 inode 身份不同。
 * 调用方仍须使用领域锁和恢复意图解释后继资源，不能把该策略当作普通资源的通用宽松删除。
 */
export async function unlinkRegularFileExactly(root, resourcePath, options) {
    const { expectedNode, settlement = "absent", durability = "fsync", signal } = options;
    throwIfAborted(signal);
    const parent = await openResourceParent(root, resourcePath);
    let source;
    let primaryError;
    let result;
    try {
        source = await openExactSource(root, resourcePath, expectedNode);
        if (source.resourceAbsolutePath !== parent.resourceAbsolutePath) {
            fail("root-scope", "$resourcePath");
        }
        await assertParentCurrent(parent);
        await assertSourceCurrent(source);
        throwIfAborted(signal);
        try {
            await filesystemMutation.unlink(parent.resourceAbsolutePath);
        }
        catch (error) {
            if (readNodeSystemErrorCode(error) === "ENOENT") {
                fail("source-changed", "$resourcePath", error);
            }
            fail("unlink-failure", "$resourcePath", error);
        }
        const nodeBefore = source.initialNodeSnapshot;
        const remainingLinkCount = nodeBefore.linkCount - 1n;
        let replacementObserved = await observeSettlement(parent, nodeBefore, settlement);
        const afterUnlink = await inspectCommittedSource(source);
        if (!sameFileAfterLinkChange(nodeBefore, afterUnlink, remainingLinkCount)) {
            fail("commit-uncertain", "$resourcePath");
        }
        if (durability === "fsync")
            await syncParent(parent);
        replacementObserved =
            (await observeSettlement(parent, nodeBefore, settlement)) || replacementObserved;
        const settled = await inspectCommittedSource(source);
        if (!sameFileNodeSnapshot(afterUnlink, settled)) {
            fail("commit-uncertain", "$resourcePath");
        }
        result = Object.freeze({
            resourcePath,
            nodeBefore,
            nodeAfterUnlink: settled,
            replacementObserved,
        });
    }
    catch (error) {
        primaryError = error;
    }
    if (source !== undefined) {
        const closeError = await closeSource(source);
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
    if (result === undefined) {
        fail("commit-uncertain", "$resourcePath");
    }
    return result;
}
