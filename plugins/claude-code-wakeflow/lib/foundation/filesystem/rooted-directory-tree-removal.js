import { failWith, ModuleError } from "../error/module-error.js";
import { throwIfAborted } from "../node/abort-signal.js";
import { filesystemMutation } from "./filesystem-mutation.js";
import { RootedDirectoryError } from "./rooted-directory.js";
import { RootedResourceParentHandle } from "./rooted-resource-parent-handle.js";
export class RootedDirectoryTreeRemovalError extends ModuleError {
    static code = "wakeflow-rooted-directory-tree-removal";
}
const fail = failWith(RootedDirectoryTreeRemovalError);
async function openRemovalParent(root, resourcePath, errorPath) {
    try {
        return await RootedResourceParentHandle.open(root, resourcePath, errorPath);
    }
    catch (error) {
        fail("parent-open-failure", errorPath, error);
    }
}
/** 删除之后经父目录句柄同步一次并关闭句柄；删除已失败时只关闭。返回首个错误。 */
async function settleRemovalParent(parent, removed, errorPath) {
    let primaryError;
    if (removed) {
        try {
            await parent.sync();
        }
        catch (error) {
            primaryError = new RootedDirectoryTreeRemovalError("durability-failure", errorPath, {
                cause: error,
            });
        }
    }
    try {
        await parent.close();
    }
    catch (error) {
        primaryError ??= new RootedDirectoryTreeRemovalError("durability-failure", errorPath, {
            cause: error,
        });
    }
    return primaryError;
}
/**
 * 删除 `root` 下 `resourcePath` 这棵目录树并同步其父目录；返回 `removed` 或（`missing: "ignore"`
 * 时）`absent`。
 */
export async function removeRootedDirectoryTree(root, resourcePath, options = {}, errorPath = "$directory") {
    const { missing = "fail", signal } = options;
    throwIfAborted(signal);
    let snapshot;
    try {
        snapshot = await root.inspectExistingResource(resourcePath, errorPath);
    }
    catch (error) {
        if (error instanceof RootedDirectoryError && error.reason === "resource-not-found") {
            if (missing === "ignore")
                return "absent";
            fail("not-found", errorPath, error);
        }
        fail("inspection-failure", errorPath, error);
    }
    if (snapshot.node.kind !== "directory")
        fail("not-directory", errorPath);
    throwIfAborted(signal);
    // 删除之前绑定父目录句柄，删除之后经它同步一次，同步落在删除发生的那个目录上。
    const parent = await openRemovalParent(root, resourcePath, errorPath);
    let primaryError;
    try {
        await filesystemMutation.removeTree(snapshot.physicalPath);
    }
    catch (error) {
        primaryError = new RootedDirectoryTreeRemovalError("removal-failure", errorPath, {
            cause: error,
        });
    }
    const parentError = await settleRemovalParent(parent, primaryError === undefined, errorPath);
    primaryError ??= parentError;
    if (primaryError !== undefined)
        throw primaryError;
    return "removed";
}
