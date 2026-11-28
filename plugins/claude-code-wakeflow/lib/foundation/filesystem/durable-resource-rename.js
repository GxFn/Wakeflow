import { failWith, ModuleError } from "../error/module-error.js";
import { throwIfAborted } from "../node/abort-signal.js";
import { readNodeSystemErrorCode } from "../node/node-system-error.js";
import { sourceTransitionSteps } from "./durable-source-transition-steps.js";
import { sameFileNodeIdentity, sameFileNodeSnapshot, } from "./file-node-snapshot.js";
import { filesystemMutation } from "./filesystem-mutation.js";
import { RootedExactResourceHandle, translateExactResourceHandleError, } from "./rooted-exact-resource-handle.js";
/**
 * 持久化资源重命名失败时返回的稳定错误。
 *
 * 错误不回显物理路径、资源引用、节点元数据、取消原因、系统调用或原因链。
 * 重命名调用后的错误不得被解释为源资源一定仍在原路径。
 */
export class DurableResourceRenameError extends ModuleError {
    static code = "wakeflow-durable-resource-rename";
    /** 重命名调用之后的失败：资源可能已经移到目标，也可能没有。 */
    commitUncertain;
    constructor(reason, path, options) {
        super(reason, path, options);
        this.commitUncertain =
            reason === "commit-uncertain" ||
                reason === "durability-failure" ||
                reason === "close-failure";
    }
}
// 选项、父目录与源句柄的各步与硬链接是同一份（durable-source-transition-steps.ts）。
const { parseResourcePath, openResourceParent, assertParentCurrent, inspectParentTarget, syncParent, closeParent, assertSourceCurrent, inspectCommittedSource, closeSource, } = sourceTransitionSteps(DurableResourceRenameError);
const fail = failWith(DurableResourceRenameError);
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
        fail("source-not-supported", "$sourceResourcePath", error);
    }
    if (error.reason === "resource-open-failure") {
        fail("source-open-failure", "$sourceResourcePath", error);
    }
    fail("source-changed", "$sourceResourcePath", error);
}
function openExactSource(root, resourcePath, expected) {
    return translateExactResourceHandleError(() => RootedExactResourceHandle.openFileOrDirectory(root, resourcePath, expected, "$sourceResourcePath"), mapExactSourceOpenError);
}
function sameMovedNode(before, after) {
    return (sameFileNodeIdentity(before, after) &&
        before.kind === after.kind &&
        before.rawMode === after.rawMode &&
        before.permissionBits === after.permissionBits &&
        before.linkCount === after.linkCount &&
        before.userId === after.userId &&
        before.groupId === after.groupId &&
        before.specialDeviceId === after.specialDeviceId &&
        before.byteCount === after.byteCount &&
        before.modifiedAtNanoseconds === after.modifiedAtNanoseconds);
}
async function assertSourceAbsent(sourceParent) {
    if ((await inspectParentTarget(sourceParent, "$sourceResourcePath", "commit-uncertain")) !== null) {
        fail("commit-uncertain", "$sourceResourcePath");
    }
}
async function inspectMovedDestination(destination, source) {
    const destinationNode = await inspectParentTarget(destination, "$destinationResourcePath", "commit-uncertain");
    if (destinationNode === null) {
        fail("commit-uncertain", "$destinationResourcePath");
    }
    const opened = await inspectCommittedSource(source);
    if (!sameMovedNode(source.initialNodeSnapshot, opened) ||
        !sameFileNodeSnapshot(opened, destinationNode)) {
        fail("commit-uncertain", "$destinationResourcePath");
    }
    return destinationNode;
}
async function syncParents(sourceParent, destinationParent) {
    await syncParent(sourceParent, "$sourceResourcePath");
    if (destinationParent.parentResourcePath !== sourceParent.parentResourcePath) {
        await syncParent(destinationParent, "$destinationResourcePath");
    }
}
function destinationInsideSource(source, destination) {
    return destination.startsWith(`${source}/`);
}
/**
 * 在同一 `RootedDirectory` 内持久化重命名一个指定的真实文件或目录。
 *
 * 成功返回只证明目录项 move 和节点身份；regular-file 内容本身的持久性必须由其
 * 写入者在重命名前建立。调用方必须持有覆盖源路径和目标路径的领域锁。
 */
export async function renameResourceDurably(root, sourceResourcePath, destinationResourcePath, options) {
    const { expectedSourceNode, signal } = options;
    const sourcePath = parseResourcePath(sourceResourcePath, "$sourceResourcePath");
    const destinationPath = parseResourcePath(destinationResourcePath, "$destinationResourcePath");
    if (sourcePath === destinationPath ||
        (expectedSourceNode.kind === "directory" &&
            destinationInsideSource(sourcePath, destinationPath))) {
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
            await filesystemMutation.rename(sourceParent.resourceAbsolutePath, destinationParent.resourceAbsolutePath);
        }
        catch (error) {
            if (readNodeSystemErrorCode(error) === "EXDEV") {
                fail("cross-device", "$destinationResourcePath", error);
            }
            fail("rename-failure", "$destinationResourcePath", error);
        }
        await assertSourceAbsent(sourceParent);
        const movedNode = await inspectMovedDestination(destinationParent, source);
        await syncParents(sourceParent, destinationParent);
        await assertParentCurrent(sourceParent, "$sourceResourcePath", true);
        await assertParentCurrent(destinationParent, "$destinationResourcePath", true);
        await assertSourceAbsent(sourceParent);
        const finalNode = await inspectMovedDestination(destinationParent, source);
        if (!sameFileNodeSnapshot(movedNode, finalNode)) {
            fail("commit-uncertain", "$destinationResourcePath");
        }
        result = Object.freeze({
            sourceResourcePath: sourcePath,
            destinationResourcePath: destinationPath,
            kind: source.kind,
            node: finalNode,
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
