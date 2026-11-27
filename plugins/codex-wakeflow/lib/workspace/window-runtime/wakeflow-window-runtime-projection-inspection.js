import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { RootedDirectoryError, } from "../../foundation/filesystem/rooted-directory.js";
import { throwIfAborted } from "../../foundation/node/abort-signal.js";
import { inspectWakeflowWindowHostBindingInventory, WakeflowWindowHostBindingStoreError, } from "./wakeflow-window-host-binding-store.js";
import { compileWakeflowWindowHostBindingStoreAuthority, WakeflowWindowHostBindingStoreAuthorityError, } from "./wakeflow-window-host-binding-store-authority.js";
import { wakeflowWindowRuntimeProjectionRootRef } from "../wakeflow-window-runtime-paths.js";
import { inspectWakeflowWindowRuntimeProjectionDocument, } from "./wakeflow-window-runtime-projection-document.js";
import { compileWakeflowWindowRuntimeRegisteredProjectionEntry } from "./wakeflow-window-runtime-registered-projection.js";
import { compileWakeflowWindowRuntimeUnregisteredProjectionSet, WakeflowWindowRuntimeUnregisteredProjectionError, } from "./wakeflow-window-runtime-unregistered-projection.js";
/** 窗口运行投影观察与维护失败的稳定、脱敏错误。 */
export class WakeflowWindowRuntimeProjectionError extends ModuleError {
    static code = "wakeflow-window-runtime-projection";
}
export const failWindowRuntimeProjection = failWith(WakeflowWindowRuntimeProjectionError);
async function resourcePresent(root, resourceRef, path) {
    try {
        return (await root.inspectResourceOrNull(resourceRef, path)) !== null;
    }
    catch (error) {
        if (error instanceof RootedDirectoryError)
            failWindowRuntimeProjection("input", "$root", error);
        throw error;
    }
}
/** 每个配置窗口的期望文档：有 Binding 即 registered，否则 unregistered；尚无 Binding 目录的宿主只有未登记投影。 */
export async function resolveWakeflowWindowRuntimeProjectionExpectedEntries(root, inputs, signal, options = {}) {
    const { config, resourceProfile, identityProfile } = inputs;
    let authority;
    try {
        authority = compileWakeflowWindowHostBindingStoreAuthority(config, resourceProfile, identityProfile);
    }
    catch (error) {
        if (error instanceof WakeflowWindowRuntimeUnregisteredProjectionError ||
            error instanceof WakeflowWindowHostBindingStoreAuthorityError) {
            failWindowRuntimeProjection("topology", error.path, error);
        }
        throw error;
    }
    if (options.projectionRootRequired !== false &&
        !(await resourcePresent(root, wakeflowWindowRuntimeProjectionRootRef(resourceProfile), "$projectionRoot"))) {
        return Object.freeze({ kind: "runtime-missing" });
    }
    let inventory;
    try {
        inventory = (await resourcePresent(root, authority.bindingRootRef, "$bindingRoot"))
            ? await inspectWakeflowWindowHostBindingInventory(root, authority, signal === undefined ? {} : { signal })
            : Object.freeze({ bindings: Object.freeze([]) });
    }
    catch (error) {
        if (error instanceof WakeflowWindowHostBindingStoreError) {
            return Object.freeze({ kind: "inventory-unavailable" });
        }
        throw error;
    }
    return Object.freeze({
        kind: "entries",
        entries: compileWakeflowWindowRuntimeProjectionExpectedEntries(inputs, inventory),
    });
}
/** Pure rendering shared by read-only observation and binding-locked publication. */
export function compileWakeflowWindowRuntimeProjectionExpectedEntries(inputs, inventory) {
    const { config, resourceProfile } = inputs;
    let unregistered;
    try {
        unregistered = compileWakeflowWindowRuntimeUnregisteredProjectionSet(config, resourceProfile);
    }
    catch (error) {
        if (error instanceof WakeflowWindowRuntimeUnregisteredProjectionError) {
            failWindowRuntimeProjection("topology", error.path, error);
        }
        throw error;
    }
    return Object.freeze(unregistered.entries.map((entry) => {
        const binding = inventory.bindings.find((candidate) => candidate.windowId === entry.windowId);
        const compiled = binding === undefined
            ? entry
            : compileWakeflowWindowRuntimeRegisteredProjectionEntry(resourceProfile, entry.projection, binding);
        return Object.freeze({
            windowId: entry.windowId,
            registered: binding !== undefined,
            target: Object.freeze({
                resourceRef: compiled.resourceRef,
                document: compiled.document,
                documentDigest: compiled.documentDigest,
                projectionDigest: compiled.projection.projectionDigest,
            }),
        });
    }));
}
/** 逐窗口比对磁盘文档与期望：current / stale / missing / unsafe，并带回当前文档摘要。 */
export async function inspectWakeflowWindowRuntimeProjectionEntries(root, entries, signal) {
    const inspected = [];
    for (const entry of entries) {
        const inspection = await inspectWakeflowWindowRuntimeProjectionDocument(root, entry.target, signal);
        inspected.push(Object.freeze({ entry, status: inspection.status, currentDigest: inspection.currentDigest }));
    }
    return Object.freeze(inspected);
}
/** 零写入观察：每个配置窗口的投影与当前 Config 加 Binding 的重算比对（G6，§13.111）。 */
export async function inspectWakeflowWindowRuntimeProjectionSet(rootValue, request) {
    throwIfAborted(request.signal);
    const expected = await resolveWakeflowWindowRuntimeProjectionExpectedEntries(rootValue, request, request.signal);
    if (expected.kind !== "entries")
        return Object.freeze({ status: expected.kind });
    const inspected = await inspectWakeflowWindowRuntimeProjectionEntries(rootValue, expected.entries, request.signal);
    return Object.freeze({
        status: "observed",
        windows: Object.freeze(inspected.map((item) => Object.freeze({
            windowId: item.entry.windowId,
            registered: item.entry.registered,
            resourceRef: item.entry.target.resourceRef,
            status: item.status,
        }))),
    });
}
