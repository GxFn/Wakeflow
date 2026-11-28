import nodePath from "node:path";
import { failWith, ModuleError } from "../foundation/error/module-error.js";
import { AbsoluteDirectoryPlacementError, inspectAbsoluteDirectoryPlacement, } from "../foundation/filesystem/absolute-directory-placement.js";
import { RootedDirectoryError, } from "../foundation/filesystem/rooted-directory.js";
import { parseWakeflowConfigPlacement, WAKEFLOW_ACTIVE_ROOT, WAKEFLOW_LOCAL_ROOT, } from "./wakeflow-config.js";
/** 配置根目录位置准入失败时返回的稳定、脱敏错误。 */
export class WakeflowConfigRootPlacementError extends ModuleError {
    static code = "wakeflow-config-root-placement";
}
const fail = failWith(WakeflowConfigRootPlacementError);
function portableComparisonPath(value) {
    return nodePath.normalize(value).normalize("NFC").toLowerCase();
}
// 固定协议根经配置 placement 的属主解析器准入一次；配置字段已由 WakeflowConfigModel parser 授予品牌。
const ACTIVE_ROOT_PLACEMENT = parseWakeflowConfigPlacement(WAKEFLOW_ACTIVE_ROOT, "$activeRoot");
const LOCAL_ROOT_PLACEMENT = parseWakeflowConfigPlacement(WAKEFLOW_LOCAL_ROOT, "$localRoot");
function planRoots(workspaceRoot, model) {
    const values = [
        { key: "active.root", configuredPath: ACTIVE_ROOT_PLACEMENT },
        { key: "local.root", configuredPath: LOCAL_ROOT_PLACEMENT },
        { key: "ledger.root", configuredPath: model.storage.ledgerRoot },
        ...model.topology.supportSurfaces.map((surface) => ({
            key: `support.${surface.surfaceId}.root`,
            configuredPath: surface.path,
        })),
        ...model.topology.repositories.map((repository) => ({
            key: `repository.${repository.repositoryId}.root`,
            configuredPath: repository.path,
        })),
    ];
    return Object.freeze(values.map((value) => Object.freeze({
        ...value,
        absolutePath: nodePath.resolve(workspaceRoot, ...value.configuredPath.split("/")),
    })));
}
function assertNoOverlap(roots, pathOf, reason, indexOf = (_entry, position) => position) {
    const indexByPath = new Map();
    for (const [position, root] of roots.entries()) {
        const index = indexOf(root, position);
        const key = portableComparisonPath(pathOf(root));
        const duplicate = indexByPath.get(key);
        if (duplicate !== undefined) {
            fail(reason, `$placements/${duplicate}|${index}`);
        }
        indexByPath.set(key, index);
    }
    for (const [position, root] of roots.entries()) {
        const index = indexOf(root, position);
        let current = portableComparisonPath(pathOf(root));
        while (true) {
            const parent = nodePath.dirname(current);
            if (parent === current)
                break;
            const ancestor = indexByPath.get(parent);
            if (ancestor !== undefined) {
                const left = Math.min(ancestor, index);
                const right = Math.max(ancestor, index);
                fail(reason, `$placements/${left}|${right}`);
            }
            current = parent;
        }
    }
}
function mapInspectionError(error, path) {
    if (error.reason === "symlink")
        fail("symlink", path, error);
    if (error.reason === "not-directory")
        fail("not-directory", path, error);
    if (error.reason === "input")
        fail("input", path, error);
    fail("inspection-failure", path, error);
}
async function observeRoot(planned, index) {
    const path = `$placements/${index}`;
    try {
        return await inspectAbsoluteDirectoryPlacement(planned.absolutePath, path);
    }
    catch (error) {
        if (error instanceof AbsoluteDirectoryPlacementError) {
            mapInspectionError(error, path);
        }
        throw error;
    }
}
async function assertCurrentRoot(root) {
    try {
        await root.assertCurrent("$root");
    }
    catch (error) {
        if (error instanceof RootedDirectoryError)
            fail("root-scope", "$root", error);
        throw error;
    }
}
/** 验证配置声明根目录的确定性词法拓扑和当前物理位置。 */
export async function validateWakeflowConfigRootPlacements(root, model) {
    await assertCurrentRoot(root);
    const planned = planRoots(root.absolutePath, model);
    assertNoOverlap(planned, (entry) => entry.absolutePath, "lexical-overlap");
    const observed = [];
    for (const [index, entry] of planned.entries()) {
        const observation = await observeRoot(entry, index);
        if (observation.state === "present" && observation.spellingIsCanonical !== true) {
            fail("alias", `$placements/${index}`);
        }
        if (observation.state === "missing") {
            if (observation.nearestExistingAncestor === null) {
                fail("inspection-failure", `$placements/${index}`);
            }
            if (observation.nearestExistingAncestor.spellingIsCanonical !== true) {
                fail("alias", `$placements/${index}`);
            }
        }
        observed.push(observation);
    }
    const physicallyPresent = planned.flatMap((entry, index) => {
        const observation = observed[index];
        return observation?.state === "present" && observation.realPath !== null
            ? [Object.freeze({ ...entry, index, realPath: observation.realPath })]
            : [];
    });
    assertNoOverlap(physicallyPresent, (entry) => entry.realPath, "physical-overlap", (entry) => entry.index);
    await assertCurrentRoot(root);
    const roots = Object.freeze(planned.map((entry, index) => {
        const observation = observed[index];
        if (observation === undefined)
            fail("inspection-failure", "$placements");
        return Object.freeze({
            key: entry.key,
            configuredPath: entry.configuredPath,
            absolutePath: entry.absolutePath,
            state: observation.state,
            realPath: observation.realPath,
        });
    }));
    return Object.freeze({
        workspaceRoot: root.absolutePath,
        roots,
        missingRootKeys: Object.freeze(roots.filter((entry) => entry.state === "missing").map((entry) => entry.key)),
    });
}
