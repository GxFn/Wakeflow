import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { createDirectoryAtomically, DurableDirectoryMaterializationError, materializeDirectoryPath, } from "../../foundation/filesystem/durable-directory-materialization.js";
import { parsePortableResourcePath, splitPortableResourcePath, } from "../../foundation/filesystem/portable-resource-path.js";
import { isPrivateDirectory } from "../../foundation/filesystem/private-node-policy.js";
import { RootedDirectoryError, } from "../../foundation/filesystem/rooted-directory.js";
import { readStableResourceDirectory, StableDirectoryReadError, } from "../../foundation/filesystem/stable-directory-read.js";
import { throwIfAborted } from "../../foundation/node/abort-signal.js";
import { wakeflowHostIdentityRootRef, wakeflowHostProjectionsRootRef, wakeflowHostRuntimeRootRef, } from "../workspace-host-runtime-paths.js";
import { compileWakeflowHostCapabilityLayoutAuthority, WakeflowHostCapabilityLayoutAuthorityError, } from "./wakeflow-host-capability-layout-authority.js";
/** Host capability layout 物化失败的稳定、脱敏错误。 */
export class WakeflowHostCapabilityLayoutMaterializationError extends ModuleError {
    static code = "wakeflow-host-capability-layout-materialization";
}
const fail = failWith(WakeflowHostCapabilityLayoutMaterializationError);
function assertPrivateDirectory(node, path) {
    if (!isPrivateDirectory(node))
        fail("prefix-conflict", path);
}
function resourceParent(resourcePath) {
    const segments = splitPortableResourcePath(resourcePath);
    if (segments.length < 2)
        fail("authority", "$declarations");
    return parsePortableResourcePath(segments.slice(0, -1).join("/"));
}
function resourceName(resourcePath) {
    return splitPortableResourcePath(resourcePath).at(-1) ?? "";
}
function expectedChildren(authority, hostRoot) {
    const mutable = new Map();
    mutable.set(hostRoot, new Set(["identity", "projections"]));
    for (const declaration of authority.declarations) {
        const resourcePath = declaration.placement.relativePath;
        if (resourcePath === null)
            fail("authority", "$declarations");
        const parent = resourceParent(resourcePath);
        const name = resourceName(resourcePath);
        if (name.length === 0)
            fail("authority", "$declarations");
        const children = mutable.get(parent) ?? new Set();
        children.add(name);
        mutable.set(parent, children);
        if (!mutable.has(resourcePath))
            mutable.set(resourcePath, new Set());
    }
    return new Map([...mutable].map(([parent, children]) => [parent, new Set(children)]));
}
async function optionalDirectory(root, resourcePath) {
    try {
        const resource = await root.inspectResourceOrNull(resourcePath);
        if (resource === null)
            return null;
        assertPrivateDirectory(resource.node, `$layout/${resourcePath}`);
        return resource.node;
    }
    catch (error) {
        if (error instanceof WakeflowHostCapabilityLayoutMaterializationError) {
            throw error;
        }
        if (error instanceof RootedDirectoryError)
            fail("root-scope", "$root", error);
        throw error;
    }
}
async function readDirectory(root, resourcePath, maximumEntries, signal) {
    try {
        const read = await readStableResourceDirectory(root, resourcePath, {
            maximumEntries,
            ...(signal === undefined ? {} : { signal }),
        });
        assertPrivateDirectory(read.directoryNode, `$layout/${resourcePath}`);
        return read;
    }
    catch (error) {
        if (error instanceof WakeflowHostCapabilityLayoutMaterializationError) {
            throw error;
        }
        if (error instanceof StableDirectoryReadError) {
            if (error.reason === "root-scope")
                fail("root-scope", "$root", error);
            fail("prefix-conflict", `$layout/${resourcePath}`, error);
        }
        throw error;
    }
}
async function inspectPartialTree(root, expected, signal, requireComplete) {
    for (const [parent, childNames] of expected) {
        if ((await optionalDirectory(root, parent)) === null) {
            if (requireComplete)
                fail("prefix-conflict", `$layout/${parent}`);
            continue;
        }
        const directory = await readDirectory(root, parent, childNames.size + 1, signal);
        if (directory.entries.some((entry) => !childNames.has(entry.name) || !isPrivateDirectory(entry.node)) ||
            (requireComplete && directory.entries.length !== childNames.size)) {
            fail("prefix-conflict", `$layout/${parent}`);
        }
    }
}
async function assertTargetsAbsent(root, authority) {
    for (const declaration of authority.declarations) {
        const resourcePath = declaration.placement.relativePath;
        if (resourcePath === null)
            fail("authority", "$declarations");
        if ((await optionalDirectory(root, resourcePath)) !== null) {
            fail("strict-absent", `$layout/${resourcePath}`);
        }
    }
}
async function ensureDirectory(root, resourcePath, recovering, signal) {
    const existing = await optionalDirectory(root, resourcePath);
    if (existing !== null) {
        if (!recovering)
            fail("strict-absent", `$layout/${resourcePath}`);
        return Object.freeze({
            resourcePath,
            disposition: "current",
            node: existing,
        });
    }
    try {
        const created = await createDirectoryAtomically(root, resourcePath, {
            mode: 0o700,
            ...(signal === undefined ? {} : { signal }),
        });
        assertPrivateDirectory(created.node, `$layout/${resourcePath}`);
        return Object.freeze({
            resourcePath,
            disposition: "created",
            node: created.node,
        });
    }
    catch (error) {
        if (error instanceof WakeflowHostCapabilityLayoutMaterializationError) {
            throw error;
        }
        if (error instanceof DurableDirectoryMaterializationError) {
            fail("operation-failure", `$layout/${resourcePath}`, error);
        }
        throw error;
    }
}
function compileAuthority(profile) {
    try {
        return compileWakeflowHostCapabilityLayoutAuthority(profile);
    }
    catch (error) {
        if (error instanceof WakeflowHostCapabilityLayoutAuthorityError) {
            fail("authority", error.path, error);
        }
        throw error;
    }
}
function layoutResult(authority, effects) {
    const createdDirectoryCount = effects.filter((entry) => entry.disposition === "created").length;
    const observationBasis = {
        kind: "WakeflowHostCapabilityLayoutObservation",
        authorityDigest: authority.authorityDigest,
        directories: effects.map((entry) => ({
            resourcePath: entry.resourcePath,
            deviceId: entry.node.deviceId.toString(),
            inodeId: entry.node.inodeId.toString(),
        })),
    };
    return Object.freeze({
        disposition: createdDirectoryCount === 0 ? "current" : "created",
        authorityDigest: authority.authorityDigest,
        createdDirectoryCount,
        observationDigest: computeCanonicalJsonSha256Digest(observationBasis),
    });
}
async function prerequisitesPresent(root, profile) {
    return ((await optionalDirectory(root, wakeflowHostRuntimeRootRef(profile))) !== null &&
        (await optionalDirectory(root, wakeflowHostIdentityRootRef(profile))) !== null &&
        (await optionalDirectory(root, wakeflowHostProjectionsRootRef(profile))) !== null);
}
function declarationPath(declaration) {
    const resourcePath = declaration.placement.relativePath;
    if (resourcePath === null)
        fail("authority", "$declarations");
    return resourcePath;
}
/** 零写入检查当前 Host Profile 的 capability 目录是否齐全且各自是当前用户的 0700 目录。 */
export async function inspectWakeflowHostCapabilityLayout(root, profile, { signal } = {}) {
    throwIfAborted(signal);
    const authority = compileAuthority(profile);
    let status = "current";
    let missingDirectoryCount = 0;
    try {
        if (!(await prerequisitesPresent(root, profile))) {
            status = "prerequisite-missing";
        }
        else {
            for (const declaration of authority.declarations) {
                if ((await optionalDirectory(root, declarationPath(declaration))) === null) {
                    missingDirectoryCount += 1;
                }
            }
            if (missingDirectoryCount > 0)
                status = "incomplete";
        }
    }
    catch (error) {
        if (error instanceof WakeflowHostCapabilityLayoutMaterializationError &&
            error.reason === "prefix-conflict") {
            status = "conflict";
        }
        else {
            throw error;
        }
    }
    const basis = {
        kind: "WakeflowHostCapabilityLayoutInspection",
        status,
        authorityDigest: authority.authorityDigest,
        missingDirectoryCount,
    };
    return Object.freeze({
        ...basis,
        observationDigest: computeCanonicalJsonSha256Digest(basis),
    });
}
/**
 * 在已发布窗口运行时的工作区里补齐缺失的 capability 目录（reconcile/reconfigure 修复）。
 * 已有目录只核对节点政策、不枚举内容；缺失的中间段与目标以 0700 创建。
 */
export async function ensureWakeflowHostCapabilityLayout(root, profile, { signal } = {}) {
    throwIfAborted(signal);
    const authority = compileAuthority(profile);
    if (!(await prerequisitesPresent(root, profile))) {
        fail("prerequisite", "$hostLayout");
    }
    const effects = [];
    for (const declaration of authority.declarations) {
        const resourcePath = declarationPath(declaration);
        const existing = await optionalDirectory(root, resourcePath);
        if (existing !== null) {
            effects.push(Object.freeze({ resourcePath, disposition: "current", node: existing }));
            continue;
        }
        let materialized;
        try {
            materialized = await materializeDirectoryPath(root, resourcePath, {
                mode: 0o700,
                ...(signal === undefined ? {} : { signal }),
            });
        }
        catch (error) {
            if (error instanceof DurableDirectoryMaterializationError) {
                fail("operation-failure", `$layout/${resourcePath}`, error);
            }
            throw error;
        }
        for (const segment of materialized.segments) {
            assertPrivateDirectory(segment.node, `$layout/${segment.resourcePath}`);
        }
        effects.push(Object.freeze({
            resourcePath,
            disposition: "created",
            node: materialized.node,
        }));
    }
    return layoutResult(authority, effects);
}
/** 按当前 Host Profile 物化空 capability 父目录，或恢复同一 exact 前缀。 */
export async function materializeWakeflowHostCapabilityLayout(root, profile, { recoveringFreshLayout, signal }) {
    throwIfAborted(signal);
    const authority = compileAuthority(profile);
    const hostRoot = wakeflowHostRuntimeRootRef(profile);
    if ((await optionalDirectory(root, hostRoot)) === null) {
        fail("prerequisite", "$hostRoot");
    }
    if ((await optionalDirectory(root, wakeflowHostIdentityRootRef(profile))) === null ||
        (await optionalDirectory(root, wakeflowHostProjectionsRootRef(profile))) === null) {
        fail("prerequisite", "$hostLayout");
    }
    const expected = expectedChildren(authority, hostRoot);
    await inspectPartialTree(root, expected, signal, false);
    if (!recoveringFreshLayout) {
        await assertTargetsAbsent(root, authority);
    }
    const effects = [];
    for (const declaration of authority.declarations) {
        const resourcePath = declaration.placement.relativePath;
        if (resourcePath === null)
            fail("authority", "$declarations");
        effects.push(await ensureDirectory(root, resourcePath, recoveringFreshLayout, signal));
    }
    await inspectPartialTree(root, expected, signal, true);
    return layoutResult(authority, effects);
}
