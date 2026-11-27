import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { hasDurableAtomicFileStagePrefix } from "../../foundation/filesystem/durable-atomic-file-stage-address.js";
import { createFileAtomically, DurableAtomicFileWriteError, } from "../../foundation/filesystem/durable-atomic-file-write.js";
import { createDirectoryAtomically, DurableDirectoryMaterializationError, } from "../../foundation/filesystem/durable-directory-materialization.js";
import { sameFileNodeIdentity, } from "../../foundation/filesystem/file-node-snapshot.js";
import { splitPortableResourcePath, } from "../../foundation/filesystem/portable-resource-path.js";
import { isPrivateDirectory, isPrivateFile, } from "../../foundation/filesystem/private-node-policy.js";
import { RootedDirectoryError, } from "../../foundation/filesystem/rooted-directory.js";
import { readStableResourceDirectory, StableDirectoryReadError, } from "../../foundation/filesystem/stable-directory-read.js";
import { StableFileReadError } from "../../foundation/filesystem/stable-file-read.js";
import { readStrictTextFile, StrictTextFileError, } from "../../foundation/filesystem/strict-text-file.js";
import { throwIfAborted } from "../../foundation/node/abort-signal.js";
import { admitWakeflowResourceOperation, WakeflowResourceProcessingContractError, } from "../../foundation/resource/resource-processing-contract.js";
import { encodeUtf8 } from "../../foundation/text/utf8.js";
import { settleStagesOfDeadWritersStrictly } from "../../kernel/workspace-locks.js";
import { WAKEFLOW_RUNTIME_ROOT_REF } from "../wakeflow-maintenance-resource-catalog.js";
import { WAKEFLOW_HOST_RUNTIME_PROFILES_ROOT_REF, wakeflowHostIdentityRootRef, wakeflowHostProjectionsRootRef, wakeflowHostRuntimeRootRef, } from "../workspace-host-runtime-paths.js";
import { WakeflowWindowRuntimeDesiredTopologyError } from "./wakeflow-window-runtime-desired-topology.js";
import { compileWakeflowFreshWindowRuntimeAuthority, WakeflowFreshWindowRuntimeAuthorityError, } from "./wakeflow-window-runtime-fresh-authority.js";
import { wakeflowWindowHostBindingRootRef, wakeflowWindowRuntimeProjectionRootRef, } from "../wakeflow-window-runtime-paths.js";
import { WAKEFLOW_WINDOW_RUNTIME_PROJECTION_MAXIMUM_BYTES } from "./wakeflow-window-runtime-projection-document.js";
import { parseWakeflowWindowRuntimeUnregisteredProjectionDocument, WakeflowWindowRuntimeUnregisteredProjectionRecordError, } from "./wakeflow-window-runtime-unregistered-projection.js";
/** Fresh Window Runtime 发布失败的稳定、脱敏错误。 */
export class WakeflowFreshWindowRuntimePublicationError extends ModuleError {
    static code = "wakeflow-fresh-window-runtime-publication";
}
const fail = failWith(WakeflowFreshWindowRuntimePublicationError);
function admitAuthorityOperations(authority) {
    try {
        for (const declaration of authority.layoutDeclarations) {
            admitWakeflowResourceOperation(declaration.processing, "materialize-directory");
        }
        for (const declaration of authority.projectionDeclarations) {
            admitWakeflowResourceOperation(declaration.processing, "deterministic-rewrite");
        }
    }
    catch (error) {
        if (error instanceof WakeflowResourceProcessingContractError) {
            fail("authority", "$resourceDeclarations", error);
        }
        throw error;
    }
}
function assertPrivateNode(node, kind, path) {
    if (kind === "directory" ? !isPrivateDirectory(node) : !isPrivateFile(node)) {
        fail("prefix-conflict", path);
    }
}
async function assertRuntimeParent(root) {
    try {
        const parent = await root.inspectExistingResource(WAKEFLOW_RUNTIME_ROOT_REF);
        assertPrivateNode(parent.node, "directory", "$runtimeRoot");
    }
    catch (error) {
        if (error instanceof WakeflowFreshWindowRuntimePublicationError)
            throw error;
        if (error instanceof RootedDirectoryError)
            fail("root-scope", "$runtimeRoot", error);
        throw error;
    }
}
async function ensureDirectory(root, resourcePath, recovering, signal) {
    try {
        const existing = await root.inspectExistingResource(resourcePath);
        assertPrivateNode(existing.node, "directory", `$layout/${resourcePath}`);
        if (!recovering)
            fail("strict-absent", `$layout/${resourcePath}`);
        return Object.freeze({
            resourcePath,
            disposition: "current",
            node: existing.node,
        });
    }
    catch (error) {
        if (error instanceof RootedDirectoryError && error.reason === "resource-not-found") {
            try {
                const created = await createDirectoryAtomically(root, resourcePath, {
                    mode: 0o700,
                    ...(signal === undefined ? {} : { signal }),
                });
                assertPrivateNode(created.node, "directory", `$layout/${resourcePath}`);
                return Object.freeze({
                    resourcePath,
                    disposition: "created",
                    node: created.node,
                });
            }
            catch (createError) {
                if (createError instanceof DurableDirectoryMaterializationError) {
                    fail("operation-failure", `$layout/${resourcePath}`, error);
                }
                throw createError;
            }
        }
        if (error instanceof WakeflowFreshWindowRuntimePublicationError)
            throw error;
        if (error instanceof RootedDirectoryError)
            fail("root-scope", "$root", error);
        throw error;
    }
}
async function readPrivateDirectory(root, resourcePath, maximumEntries, signal) {
    try {
        const read = await readStableResourceDirectory(root, resourcePath, {
            maximumEntries,
            ...(signal === undefined ? {} : { signal }),
        });
        assertPrivateNode(read.directoryNode, "directory", `$inventory/${resourcePath}`);
        return read;
    }
    catch (error) {
        if (error instanceof WakeflowFreshWindowRuntimePublicationError)
            throw error;
        if (error instanceof StableDirectoryReadError) {
            if (error.reason === "root-scope")
                fail("root-scope", "$root", error);
            fail("prefix-conflict", `$inventory/${resourcePath}`, error);
        }
        throw error;
    }
}
async function assertBindingsEmpty(root, bindingRoot, signal) {
    const read = await readPrivateDirectory(root, bindingRoot, 1, signal);
    if (read.entries.length !== 0)
        fail("prefix-conflict", "$bindingInventory");
    return read.directoryNode;
}
async function assertExactDirectoryChildren(root, resourcePath, expectedNames, signal) {
    const read = await readPrivateDirectory(root, resourcePath, expectedNames.length + 1, signal);
    const expected = new Set(expectedNames);
    if (read.entries.length !== expected.size ||
        read.entries.some((entry) => !expected.has(entry.name))) {
        fail("prefix-conflict", `$layout/${resourcePath}`);
    }
}
function expectedFileName(entry) {
    return splitPortableResourcePath(entry.resourceRef).at(-1) ?? "";
}
async function assertProjectionNamespaceNames(root, authority, signal) {
    const expected = new Set(authority.projectionSet.entries.map(expectedFileName));
    const inventory = await readPrivateDirectory(root, authority.projectionSet.projectionRootRef, expected.size * 2 + 1, signal);
    if (inventory.entries.some((entry) => !expected.has(entry.name) && !hasDurableAtomicFileStagePrefix(entry.name))) {
        fail("prefix-conflict", "$projectionInventory");
    }
}
async function inspectProjectionInventory(root, authority, signal) {
    const expected = new Map(authority.projectionSet.entries.map((entry) => [expectedFileName(entry), entry]));
    if (expected.has(""))
        fail("authority", "$projectionSet");
    const read = await readPrivateDirectory(root, authority.projectionSet.projectionRootRef, expected.size + 1, signal);
    const current = new Map();
    for (const directoryEntry of read.entries) {
        const entry = expected.get(directoryEntry.name);
        if (entry === undefined)
            fail("prefix-conflict", "$projectionInventory");
        assertPrivateNode(directoryEntry.node, "file", `$projectionInventory/${directoryEntry.name}`);
        let source;
        try {
            source = await readStrictTextFile(root, entry.resourceRef, {
                maximumBytes: WAKEFLOW_WINDOW_RUNTIME_PROJECTION_MAXIMUM_BYTES,
                expectedNode: directoryEntry.node,
                ...(signal === undefined ? {} : { signal }),
            });
            parseWakeflowWindowRuntimeUnregisteredProjectionDocument(source.text);
        }
        catch (error) {
            if (error instanceof WakeflowWindowRuntimeUnregisteredProjectionRecordError) {
                fail("prefix-conflict", `$projectionInventory/${directoryEntry.name}`, error);
            }
            if (error instanceof StrictTextFileError) {
                fail("prefix-conflict", `$projectionInventory/${directoryEntry.name}`, error);
            }
            if (error instanceof StableFileReadError) {
                if (error.reason === "root-scope")
                    fail("root-scope", "$root", error);
                fail("prefix-conflict", `$projectionInventory/${directoryEntry.name}`, error);
            }
            throw error;
        }
        if (source.text !== entry.document || source.digest !== entry.documentDigest) {
            fail("prefix-conflict", `$projectionInventory/${directoryEntry.name}`);
        }
        current.set(directoryEntry.name, source.digest);
    }
    return Object.freeze({ read, current });
}
async function createMissingProjections(root, authority, current, signal) {
    let created = 0;
    for (const entry of authority.projectionSet.entries) {
        if (current.has(expectedFileName(entry)))
            continue;
        const bytes = encodeUtf8(entry.document, "$projection");
        if (bytes.byteLength > WAKEFLOW_WINDOW_RUNTIME_PROJECTION_MAXIMUM_BYTES) {
            fail("capacity", "$projectionWrite");
        }
        try {
            await createFileAtomically(root, entry.resourceRef, bytes, {
                mode: 0o600,
                ...(signal === undefined ? {} : { signal }),
            });
            created += 1;
        }
        catch (error) {
            if (error instanceof DurableAtomicFileWriteError) {
                if (error.reason === "capacity")
                    fail("capacity", "$projectionWrite", error);
                if (error.reason === "root-scope")
                    fail("root-scope", "$root", error);
                if (error.commitUncertain || error.reason === "stage-recovery-required") {
                    fail("recovery-required", "$projectionWrite", error);
                }
                fail("operation-failure", "$projectionWrite", error);
            }
            throw error;
        }
    }
    return created;
}
/**
 * 独占发布 Fresh host-local Window Runtime，或恢复同一 exact 未注册集合。Config 与 Profile 是类型化的
 * （目标配置由请求入口解析，Profile 是宿主常量）。
 */
export async function publishFreshWakeflowWindowRuntime(rootValue, config, profile, { recoveringFreshPublication, signal }) {
    throwIfAborted(signal);
    let authority;
    try {
        authority = compileWakeflowFreshWindowRuntimeAuthority(config, profile);
    }
    catch (error) {
        if (error instanceof WakeflowFreshWindowRuntimeAuthorityError ||
            error instanceof WakeflowWindowRuntimeDesiredTopologyError ||
            error instanceof WakeflowWindowRuntimeUnregisteredProjectionRecordError) {
            fail("authority", error.path, error);
        }
        throw error;
    }
    admitAuthorityOperations(authority);
    await assertRuntimeParent(rootValue);
    const directoryPaths = [
        WAKEFLOW_HOST_RUNTIME_PROFILES_ROOT_REF,
        wakeflowHostRuntimeRootRef(profile),
        wakeflowHostIdentityRootRef(profile),
        wakeflowHostProjectionsRootRef(profile),
        wakeflowWindowHostBindingRootRef(profile),
        wakeflowWindowRuntimeProjectionRootRef(profile),
    ];
    const directoryEffects = [];
    for (const resourcePath of directoryPaths) {
        directoryEffects.push(await ensureDirectory(rootValue, resourcePath, recoveringFreshPublication, signal));
    }
    const declaredLayoutPaths = authority.layoutDeclarations.map((entry) => entry.placement.relativePath);
    if (declaredLayoutPaths.length !== directoryPaths.length ||
        declaredLayoutPaths.some((resourcePath, index) => resourcePath !== directoryPaths[index])) {
        fail("authority", "$layoutDeclarations");
    }
    await assertExactDirectoryChildren(rootValue, WAKEFLOW_HOST_RUNTIME_PROFILES_ROOT_REF, [profile.runtimeDirectoryName], signal);
    await assertExactDirectoryChildren(rootValue, wakeflowHostRuntimeRootRef(profile), ["identity", "projections"], signal);
    await assertExactDirectoryChildren(rootValue, wakeflowHostIdentityRootRef(profile), ["window-bindings"], signal);
    await assertExactDirectoryChildren(rootValue, wakeflowHostProjectionsRootRef(profile), ["window-runtime"], signal);
    const bindingNode = await assertBindingsEmpty(rootValue, wakeflowWindowHostBindingRootRef(profile), signal);
    await assertProjectionNamespaceNames(rootValue, authority, signal);
    await settleStagesOfDeadWritersStrictly(rootValue, authority.projectionSet.entries.map((entry) => entry.resourceRef), "closed", signal, (cause) => cause?.reason === "root-scope"
        ? fail("root-scope", "$root", cause)
        : fail("prefix-conflict", "$projectionStages", cause));
    const before = await inspectProjectionInventory(rootValue, authority, signal);
    const createdProjectionCount = await createMissingProjections(rootValue, authority, before.current, signal);
    const after = await inspectProjectionInventory(rootValue, authority, signal);
    if (after.current.size !== authority.projectionSet.entries.length) {
        fail("operation-failure", "$projectionReadback");
    }
    const finalBindingNode = await assertBindingsEmpty(rootValue, wakeflowWindowHostBindingRootRef(profile), signal);
    if (!sameFileNodeIdentity(bindingNode, finalBindingNode)) {
        fail("prefix-conflict", "$bindingInventory");
    }
    for (const effect of directoryEffects) {
        let current;
        try {
            current = await rootValue.inspectExistingResource(effect.resourcePath);
        }
        catch (error) {
            if (error instanceof RootedDirectoryError) {
                fail("root-scope", "$root", error);
            }
            throw error;
        }
        assertPrivateNode(current.node, "directory", `$layout/${effect.resourcePath}`);
        if (!sameFileNodeIdentity(effect.node, current.node)) {
            fail("prefix-conflict", `$layout/${effect.resourcePath}`);
        }
    }
    const createdDirectoryCount = directoryEffects.filter((entry) => entry.disposition === "created").length;
    const observationBasis = {
        kind: "WakeflowFreshWindowRuntimePublicationObservation",
        authorityDigest: authority.authorityDigest,
        bindingRoot: {
            deviceId: bindingNode.deviceId.toString(),
            inodeId: bindingNode.inodeId.toString(),
        },
        directories: directoryEffects.map((entry) => ({
            resourcePath: entry.resourcePath,
            deviceId: entry.node.deviceId.toString(),
            inodeId: entry.node.inodeId.toString(),
        })),
        projections: authority.projectionSet.entries.map((entry) => {
            const documentDigest = after.current.get(expectedFileName(entry));
            if (documentDigest === undefined)
                fail("operation-failure", "$projectionReadback");
            return { windowId: entry.windowId, documentDigest };
        }),
    };
    return Object.freeze({
        disposition: createdDirectoryCount === 0 && createdProjectionCount === 0 ? "current" : "created",
        authorityDigest: authority.authorityDigest,
        projectionSetDigest: authority.projectionSet.projectionSetDigest,
        createdDirectoryCount,
        createdProjectionCount,
        observationDigest: computeCanonicalJsonSha256Digest(observationBasis),
    });
}
