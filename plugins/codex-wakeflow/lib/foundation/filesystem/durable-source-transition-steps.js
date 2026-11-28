import { failWith } from "../error/module-error.js";
import { PortableResourcePathError, parsePortableResourcePath, } from "./portable-resource-path.js";
import { closeExactResourceHandle, translateExactResourceHandleError, } from "./rooted-exact-resource-handle.js";
import { closeParentHandle, parentOpenRefusal, RootedResourceParentHandle, translateParentHandleError, } from "./rooted-resource-parent-handle.js";
/** 绑定到调用方错误类的共用步骤；调用方在模块顶层取一次。 */
export function sourceTransitionSteps(Failure) {
    const fail = failWith(Failure);
    function parseResourcePath(value, path) {
        try {
            return parsePortableResourcePath(value, path);
        }
        catch (error) {
            if (error instanceof PortableResourcePathError)
                fail("input", path, error);
            throw error;
        }
    }
    function mapParentHandleError(error, operation, errorPath, inspectionReason) {
        if (operation === "sync" && error.reason === "sync-failure") {
            fail("durability-failure", errorPath, error);
        }
        if (operation === "inspect" && error.reason === "target-inspection-failure") {
            fail(inspectionReason ?? "destination-inspection-failure", errorPath, error);
        }
        const refusal = operation === "open" ? parentOpenRefusal(error) : undefined;
        if (refusal !== undefined)
            fail(refusal, errorPath, error);
        // 提交后的 inspect 与 sync 遇到父目录漂移时，不能读作干净的提交前拒绝。
        if ((operation === "inspect" && inspectionReason === "commit-uncertain") ||
            operation === "sync") {
            fail("commit-uncertain", errorPath, error);
        }
        fail("parent-changed", errorPath, error);
    }
    function openResourceParent(root, resourcePath, errorPath) {
        return translateParentHandleError(() => RootedResourceParentHandle.open(root, resourcePath, errorPath), (error) => mapParentHandleError(error, "open", errorPath));
    }
    function assertParentCurrent(parent, errorPath, afterCommit = false) {
        return translateParentHandleError(() => parent.assertCurrent(), (error) => {
            if (afterCommit)
                fail("commit-uncertain", errorPath, error);
            mapParentHandleError(error, "current", errorPath);
        });
    }
    function inspectParentTarget(parent, errorPath, reason) {
        return translateParentHandleError(() => parent.inspectTarget(), (error) => mapParentHandleError(error, "inspect", errorPath, reason));
    }
    function syncParent(parent, errorPath) {
        return translateParentHandleError(() => parent.sync(), (error) => mapParentHandleError(error, "sync", errorPath));
    }
    function closeParent(parent, errorPath) {
        return closeParentHandle(parent, (error) => new Failure(error.reason === "close-failure" ? "close-failure" : "parent-changed", errorPath, { cause: error }));
    }
    function assertSourceCurrent(source) {
        return translateExactResourceHandleError(() => source.assertPathCurrent(), (error) => fail("source-changed", "$sourceResourcePath", error));
    }
    function inspectCommittedSource(source) {
        return translateExactResourceHandleError(() => source.inspectOpenedNode(), (error) => fail("commit-uncertain", "$destinationResourcePath", error));
    }
    function closeSource(source) {
        return closeExactResourceHandle(source, (error) => new Failure("close-failure", "$sourceResourcePath", { cause: error }));
    }
    return Object.freeze({
        parseResourcePath,
        openResourceParent,
        assertParentCurrent,
        inspectParentTarget,
        syncParent,
        closeParent,
        assertSourceCurrent,
        inspectCommittedSource,
        closeSource,
    });
}
