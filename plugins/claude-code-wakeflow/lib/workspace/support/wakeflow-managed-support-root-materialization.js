import { validateWakeflowConfigRootPlacements, WakeflowConfigRootPlacementError, } from "../../configuration/wakeflow-config-root-placement.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { AbsoluteDirectoryMaterializationError, materializeAbsoluteDirectoryPlacement, } from "../../foundation/filesystem/absolute-directory-materialization.js";
import { DurableDirectoryMaterializationError, materializeDirectoryPath, } from "../../foundation/filesystem/durable-directory-materialization.js";
import { RootedDirectory, RootedDirectoryError, } from "../../foundation/filesystem/rooted-directory.js";
import { throwIfAborted } from "../../foundation/node/abort-signal.js";
import { requireCurrentUserId } from "../../foundation/node/current-user.js";
import { admitWakeflowResourceOperation, WakeflowResourceProcessingContractError, } from "../../foundation/resource/resource-processing-contract.js";
import { createWakeflowManagedSupportResourceCatalog, } from "./wakeflow-managed-support-resource-catalog.js";
/**
 * Wakeflow Workspace / Support：单个受管 Support 根目录的机械物化 owner。
 *
 * 本模块把 Config 根位置报告、动态 Support Resource Catalog 与 Foundation 绝对目录
 * 物化组合起来。它确保调用方明确选择的 wakeflow-managed surface 根以 `0755` 存在，
 * 并在根下确保目录里声明的角色 scaffold 目录（Design 的 `drafts/`，Test 的
 * `harnesses/` 与 `fixtures/`）；已有目录不改权限、不触碰内容。不创建 memory、不删除
 * 旧路径，也不判断 fresh/reconfigure 的高层 footprint 政策。
 *
 * 只读检查 `inspectWakeflowManagedSupportRoot` 给预览用同一份声明报告根与 scaffold
 * 的缺失或冲突；调用方仍须通过 maintenance confirmed plan 决定是否允许创建或接受
 * 已存在根。本 owner 的职责只是绑定摘要并执行一个可重试的机械目录效果。
 */
export const WAKEFLOW_MANAGED_SUPPORT_ROOT_MODE = 0o755;
/** 受管 Support 根物化失败的稳定、脱敏错误。 */
export class WakeflowManagedSupportRootMaterializationError extends ModuleError {
    static code = "wakeflow-managed-support-root-materialization";
}
const fail = failWith(WakeflowManagedSupportRootMaterializationError);
/**
 * 已类型化的请求换成执行用的形状：由 Config 与 Profile 编出 Support 目录，再找到该 surface 的根声明。
 * 找不到（surface 不是 wakeflow-managed）与声明不允许物化目录都不是类型问题，照旧失败。
 */
function requestModel({ config, expectedConfigDigest: configDigest, profile, expectedCatalogDigest: catalogDigest, surfaceId, signal, }) {
    const catalog = createWakeflowManagedSupportResourceCatalog(config, profile);
    const rootDeclaration = catalog.declarations.find((entry) => entry.declarationId === `support.${surfaceId}.root`);
    if (rootDeclaration === undefined)
        fail("surface", "$request.surfaceId");
    try {
        admitWakeflowResourceOperation(rootDeclaration.processing, "materialize-directory");
    }
    catch (error) {
        if (error instanceof WakeflowResourceProcessingContractError) {
            fail("catalog", "$request.expectedCatalogDigest", error);
        }
        throw error;
    }
    return Object.freeze({
        config,
        configDigest,
        profile,
        catalog,
        catalogDigest,
        surfaceId,
        signal,
    });
}
function currentUserId() {
    return requireCurrentUserId(() => fail("root-policy", "$root"));
}
/** 目录里属于该 surface 根下的 scaffold 目录声明，按相对路径排序。 */
function scaffoldPaths(request) {
    return Object.freeze(request.catalog.declarations
        .flatMap(({ placement, processing }) => placement.root.kind === "support-surface" &&
        placement.root.surfaceId === request.surfaceId &&
        placement.relativePath !== null &&
        processing.kind === "directory-container"
        ? [placement.relativePath]
        : [])
        .sort());
}
async function placementFor(workspaceRoot, request) {
    let report;
    try {
        report = await validateWakeflowConfigRootPlacements(workspaceRoot, request.config);
    }
    catch (error) {
        if (error instanceof WakeflowConfigRootPlacementError) {
            fail("placement", error.path, error);
        }
        throw error;
    }
    const placement = report.roots.find((entry) => entry.key === `support.${request.surfaceId}.root`);
    if (placement === undefined)
        fail("surface", "$request.surfaceId");
    return placement;
}
function scaffoldDirectoryCurrent(node, expectedUserId) {
    return (node.kind === "directory" &&
        node.permissionBits === WAKEFLOW_MANAGED_SUPPORT_ROOT_MODE &&
        node.userId === expectedUserId);
}
async function openSupportRoot(workspaceRoot, absolutePath) {
    try {
        return await RootedDirectory.open(absolutePath, "$supportRoot", {
            durability: workspaceRoot.durability,
        });
    }
    catch (error) {
        if (error instanceof RootedDirectoryError)
            fail("placement", "$root", error);
        throw error;
    }
}
async function withSupportRoot(workspaceRoot, absolutePath, action) {
    const supportRoot = await openSupportRoot(workspaceRoot, absolutePath);
    let result;
    let primaryError;
    try {
        result = await action(supportRoot);
    }
    catch (error) {
        primaryError = error;
    }
    let closeError;
    try {
        await supportRoot.close();
    }
    catch (error) {
        closeError = error;
    }
    if (primaryError !== undefined)
        throw primaryError;
    if (closeError !== undefined || result === undefined)
        fail("effect", "$root", closeError);
    return result;
}
async function observeScaffold(supportRoot, relativePath, expectedUserId) {
    try {
        const resource = await supportRoot.inspectResourceOrNull(relativePath, `$supportRoot/${relativePath}`);
        if (resource === null)
            return Object.freeze({ relativePath, status: "absent" });
        return Object.freeze({
            relativePath,
            status: scaffoldDirectoryCurrent(resource.node, expectedUserId)
                ? "current"
                : "conflict",
        });
    }
    catch (error) {
        if (error instanceof RootedDirectoryError) {
            return Object.freeze({ relativePath, status: "conflict" });
        }
        throw error;
    }
}
async function ensureScaffold(supportRoot, relativePath, expectedUserId, signal) {
    let result;
    try {
        result = await materializeDirectoryPath(supportRoot, relativePath, {
            mode: WAKEFLOW_MANAGED_SUPPORT_ROOT_MODE,
            ...(signal === undefined ? {} : { signal }),
        });
    }
    catch (error) {
        if (error instanceof DurableDirectoryMaterializationError) {
            fail("effect", `$supportRoot/${relativePath}`, error);
        }
        throw error;
    }
    if (!scaffoldDirectoryCurrent(result.node, expectedUserId)) {
        fail("root-policy", `$supportRoot/${relativePath}`);
    }
    return Object.freeze({
        relativePath,
        disposition: result.segments.some((entry) => entry.disposition === "created")
            ? "created"
            : "existing",
    });
}
/** 零写入检查一个 wakeflow-managed support 根与它的 scaffold 目录。 */
export async function inspectWakeflowManagedSupportRoot(workspaceRootValue, requestValue) {
    const request = requestModel(requestValue);
    throwIfAborted(request.signal);
    const placement = await placementFor(workspaceRootValue, request);
    const expectedUserId = currentUserId();
    const paths = scaffoldPaths(request);
    let rootStatus = "absent";
    let scaffold = Object.freeze(paths.map((relativePath) => Object.freeze({
        relativePath,
        status: "absent",
    })));
    if (placement.state === "present") {
        const observed = await withSupportRoot(workspaceRootValue, placement.absolutePath, async (supportRoot) => {
            let rootNode;
            try {
                rootNode = await supportRoot.assertCurrent("$supportRoot");
            }
            catch (error) {
                if (error instanceof RootedDirectoryError)
                    fail("placement", "$root", error);
                throw error;
            }
            const entries = [];
            for (const relativePath of paths) {
                entries.push(await observeScaffold(supportRoot, relativePath, expectedUserId));
            }
            return Object.freeze({
                rootCurrent: scaffoldDirectoryCurrent(rootNode, expectedUserId),
                scaffold: Object.freeze(entries),
            });
        });
        rootStatus = observed.rootCurrent ? "current" : "conflict";
        scaffold = observed.scaffold;
    }
    const status = rootStatus === "absent"
        ? "absent"
        : rootStatus === "conflict" || scaffold.some((entry) => entry.status === "conflict")
            ? "conflict"
            : scaffold.some((entry) => entry.status === "absent")
                ? "incomplete"
                : "current";
    const basis = {
        kind: "WakeflowManagedSupportRootInspection",
        status,
        placementState: placement.state,
        surfaceId: request.surfaceId,
        scaffold: scaffold.map((entry) => ({ ...entry })),
    };
    return Object.freeze({
        ...basis,
        scaffold,
        observationDigest: computeCanonicalJsonSha256Digest(basis),
    });
}
/** 物化一个已由 Config/Catalog 摘要绑定的 wakeflow-managed support 根及其 scaffold 目录。 */
export async function materializeWakeflowManagedSupportRoot(workspaceRootValue, requestValue) {
    const request = requestModel(requestValue);
    throwIfAborted(request.signal);
    const placement = await placementFor(workspaceRootValue, request);
    const key = `support.${request.surfaceId}.root`;
    let materialized;
    try {
        materialized = await materializeAbsoluteDirectoryPlacement(placement.absolutePath, {
            mode: WAKEFLOW_MANAGED_SUPPORT_ROOT_MODE,
            ...(request.signal === undefined ? {} : { signal: request.signal }),
        });
    }
    catch (error) {
        if (error instanceof AbsoluteDirectoryMaterializationError) {
            if (error.reason === "symlink" ||
                error.reason === "not-directory" ||
                error.reason === "alias" ||
                error.reason === "scope" ||
                error.reason === "path-changed") {
                fail("placement", "$root", error);
            }
            fail("effect", "$root", error);
        }
        throw error;
    }
    const expectedUserId = currentUserId();
    if (!scaffoldDirectoryCurrent(materialized.node, expectedUserId)) {
        fail("root-policy", "$root");
    }
    const scaffold = await withSupportRoot(workspaceRootValue, materialized.absolutePath, async (supportRoot) => {
        const effects = [];
        for (const relativePath of scaffoldPaths(request)) {
            effects.push(await ensureScaffold(supportRoot, relativePath, expectedUserId, request.signal));
        }
        return Object.freeze(effects);
    });
    let after;
    try {
        after = await validateWakeflowConfigRootPlacements(workspaceRootValue, request.config);
    }
    catch (error) {
        if (error instanceof WakeflowConfigRootPlacementError) {
            fail("placement", error.path, error);
        }
        throw error;
    }
    const finalPlacement = after.roots.find((entry) => entry.key === key);
    if (finalPlacement?.state !== "present" ||
        finalPlacement.realPath !== materialized.absolutePath) {
        fail("placement", "$root");
    }
    const rootCreated = materialized.segments.some((entry) => entry.disposition === "created");
    return Object.freeze({
        kind: "WakeflowManagedSupportRootMaterializationReceipt",
        disposition: rootCreated || scaffold.some((entry) => entry.disposition === "created")
            ? "created"
            : "existing",
        rootDisposition: rootCreated ? "created" : "existing",
        configDigest: request.configDigest,
        catalogDigest: request.catalogDigest,
        surfaceId: request.surfaceId,
        node: materialized.node,
        scaffold,
    });
}
