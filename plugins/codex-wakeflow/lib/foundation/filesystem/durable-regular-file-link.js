import { failWith, ModuleError } from "../error/module-error.js";
import { throwIfAborted } from "../node/abort-signal.js";
import { readNodeSystemErrorCode } from "../node/node-system-error.js";
import { sourceTransitionSteps } from "./durable-source-transition-steps.js";
import { sameFileAfterLinkChange, sameFileNodeSnapshot, } from "./file-node-snapshot.js";
import { filesystemMutation } from "./filesystem-mutation.js";
import { RootedExactResourceHandle, translateExactResourceHandleError, } from "./rooted-exact-resource-handle.js";
/**
 * 普通文件持久化链接失败时返回的稳定错误。
 *
 * 错误不回显物理路径、资源引用、节点元数据、链接数、取消原因、系统调用或底层原因。
 * `link` 调用后的错误不得被解释为目标路径一定不存在。
 */
export class DurableRegularFileLinkError extends ModuleError {
    static code = "wakeflow-durable-regular-file-link";
}
// 选项、父目录与源句柄的各步与重命名是同一份（durable-source-transition-steps.ts）。
const { parseResourcePath, openResourceParent, assertParentCurrent, inspectParentTarget, syncParent, closeParent, assertSourceCurrent, inspectCommittedSource, closeSource, } = sourceTransitionSteps(DurableRegularFileLinkError);
const fail = failWith(DurableRegularFileLinkError);
function mapExactSourceOpenError(error) {
    if (error.reason === "input")
        fail("input", "$sourceResourcePath", error);
    if (error.reason === "root-scope")
        fail("root-scope", "$sourceResourcePath", error);
    if (error.reason === "resource-not-found") {
        fail("source-not-found", "$sourceResourcePath", error);
    }
    if (error.reason === "resource-symlink") {
        fail("source-symlink", "$sourceResourcePath", error);
    }
    if (error.reason === "resource-kind") {
        fail("source-not-file", "$sourceResourcePath", error);
    }
    if (error.reason === "resource-open-failure") {
        fail("source-open-failure", "$sourceResourcePath", error);
    }
    fail("source-changed", "$sourceResourcePath", error);
}
function openExactSource(root, resourcePath, expected) {
    return translateExactResourceHandleError(() => RootedExactResourceHandle.openRegularFile(root, resourcePath, expected, "$sourceResourcePath"), mapExactSourceOpenError);
}
async function inspectLinkedPair(source, sourceParent, destinationParent, linkedPairLinkCount) {
    const sourceNode = await inspectParentTarget(sourceParent, "$sourceResourcePath", "commit-uncertain");
    if (sourceNode === null) {
        fail("commit-uncertain", "$sourceResourcePath");
    }
    const destinationNode = await inspectParentTarget(destinationParent, "$destinationResourcePath", "commit-uncertain");
    if (destinationNode === null) {
        fail("commit-uncertain", "$destinationResourcePath");
    }
    const opened = await inspectCommittedSource(source);
    if (!sameFileAfterLinkChange(source.initialNodeSnapshot, opened, linkedPairLinkCount) ||
        !sameFileNodeSnapshot(opened, sourceNode) ||
        !sameFileNodeSnapshot(opened, destinationNode)) {
        fail("commit-uncertain", "$destinationResourcePath");
    }
    return Object.freeze({
        sourceNode,
        destinationNode,
    });
}
/**
 * 为指定的源普通文件持久发布一个不替换目标的硬链接。
 *
 * 成功结果是可由恢复意图观察的链接对；调用方不得把它当成源资源已经移动。
 */
export async function linkRegularFileWithoutReplacement(root, sourceResourcePath, destinationResourcePath, options) {
    const { expectedSourceNode, signal } = options;
    const sourcePath = parseResourcePath(sourceResourcePath, "$sourceResourcePath");
    const destinationPath = parseResourcePath(destinationResourcePath, "$destinationResourcePath");
    if (sourcePath === destinationPath) {
        fail("input", "$destinationResourcePath");
    }
    throwIfAborted(signal);
    const sourceParent = await openResourceParent(root, sourcePath, "$sourceResourcePath");
    let destinationParent;
    let source;
    let primaryError;
    let result;
    try {
        destinationParent = await openResourceParent(root, destinationPath, "$destinationResourcePath");
        source = await openExactSource(root, sourcePath, expectedSourceNode);
        if (source.resourceAbsolutePath !== sourceParent.resourceAbsolutePath) {
            fail("root-scope", "$sourceResourcePath");
        }
        if (source.initialNodeSnapshot.deviceId !== destinationParent.parentDeviceId) {
            fail("cross-device", "$destinationResourcePath");
        }
        if ((await inspectParentTarget(destinationParent, "$destinationResourcePath", "destination-inspection-failure")) !== null) {
            fail("destination-exists", "$destinationResourcePath");
        }
        await assertParentCurrent(sourceParent, "$sourceResourcePath");
        await assertParentCurrent(destinationParent, "$destinationResourcePath");
        await assertSourceCurrent(source);
        if ((await inspectParentTarget(destinationParent, "$destinationResourcePath", "destination-inspection-failure")) !== null) {
            fail("destination-exists", "$destinationResourcePath");
        }
        throwIfAborted(signal);
        try {
            await filesystemMutation.link(sourceParent.resourceAbsolutePath, destinationParent.resourceAbsolutePath);
        }
        catch (error) {
            const code = readNodeSystemErrorCode(error);
            if (code === "EEXIST")
                fail("destination-exists", "$destinationResourcePath", error);
            if (code === "EXDEV")
                fail("cross-device", "$destinationResourcePath", error);
            fail("link-failure", "$destinationResourcePath", error);
        }
        const nodeBefore = source.initialNodeSnapshot;
        const linkedPairLinkCount = nodeBefore.linkCount + 1n;
        const linked = await inspectLinkedPair(source, sourceParent, destinationParent, linkedPairLinkCount);
        // 源内容已由调用方在链接前同步；这里只让新目录项持久。
        await syncParent(destinationParent, "$destinationResourcePath");
        await assertParentCurrent(sourceParent, "$sourceResourcePath", true);
        await assertParentCurrent(destinationParent, "$destinationResourcePath", true);
        const final = await inspectLinkedPair(source, sourceParent, destinationParent, linkedPairLinkCount);
        if (!sameFileNodeSnapshot(linked.sourceNode, final.sourceNode) ||
            !sameFileNodeSnapshot(linked.destinationNode, final.destinationNode)) {
            fail("commit-uncertain", "$destinationResourcePath");
        }
        result = Object.freeze({
            sourceResourcePath: sourcePath,
            destinationResourcePath: destinationPath,
            sourceNode: final.sourceNode,
            destinationNode: final.destinationNode,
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
    if (destinationParent !== undefined) {
        const closeError = await closeParent(destinationParent, "$destinationResourcePath");
        if (primaryError === undefined && closeError !== undefined) {
            primaryError = closeError;
        }
    }
    const sourceParentCloseError = await closeParent(sourceParent, "$sourceResourcePath");
    if (primaryError === undefined && sourceParentCloseError !== undefined) {
        primaryError = sourceParentCloseError;
    }
    if (primaryError !== undefined)
        throw primaryError;
    if (result === undefined) {
        fail("commit-uncertain", "$destinationResourcePath");
    }
    return result;
}
