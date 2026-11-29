import { computeCanonicalJsonSha256Digest } from "../foundation/crypto/canonical-json-sha256.js";
import { createDirectoryAtomically, DurableDirectoryMaterializationError, } from "../foundation/filesystem/durable-directory-materialization.js";
import { isPrivateDirectory } from "../foundation/filesystem/private-node-policy.js";
import { RootedDirectoryError, } from "../foundation/filesystem/rooted-directory.js";
import { signalOptions, throwIfAborted, } from "../foundation/node/abort-signal.js";
import { fail, failIo } from "./error.js";
import { WAKEFLOW_ACTIVE_CURRENT_ROOT_REF, WAKEFLOW_ACTIVE_ROOT_REF } from "./layout.js";
/**
 * Wakeflow Kernel / Active Layout：`.wakeflow-active` 的两级容器（能力卡 9 §9.4，gate-log §13.94 D5）。
 *
 * `.wakeflow-active` 与 `current` 两个 0700 目录由维护事务独占创建，这里提供检查与物化；
 * 容器里的人读投影在 `workspace/active-projection/active-projection.ts`。
 */
export const ACTIVE_PROJECTION_DIRECTORY_MODE = 0o700;
function nodeDigest(node) {
    return computeCanonicalJsonSha256Digest({
        kind: node.kind,
        deviceId: node.deviceId.toString(),
        inodeId: node.inodeId.toString(),
        permissionBits: node.permissionBits,
        userId: node.userId.toString(),
    });
}
async function inspectLayoutEntry(root, resourcePath) {
    try {
        const resource = await root.inspectResourceOrNull(resourcePath, "$activeLayout");
        if (resource === null) {
            return Object.freeze({ resourcePath, status: "absent", nodeDigest: null });
        }
        return Object.freeze({
            resourcePath,
            status: isPrivateDirectory(resource.node) ? "current" : "conflict",
            nodeDigest: nodeDigest(resource.node),
        });
    }
    catch (error) {
        if (error instanceof RootedDirectoryError) {
            fail("io-failure", "active-layout-root-scope", "$root", { cause: error });
        }
        throw error;
    }
}
/** 只检查 root/current 两个节点，不扫描任何活动业务聚合。 */
export async function inspectActiveLayout(root, options = {}) {
    throwIfAborted(options.signal);
    const active = await inspectLayoutEntry(root, WAKEFLOW_ACTIVE_ROOT_REF);
    const current = await inspectLayoutEntry(root, WAKEFLOW_ACTIVE_CURRENT_ROOT_REF);
    const status = active.status === "conflict" || current.status === "conflict"
        ? "conflict"
        : active.status === "absent" && current.status === "absent"
            ? "absent"
            : active.status === "current" && current.status === "current"
                ? "current"
                : "incomplete";
    const basis = {
        kind: "WakeflowActiveLayoutInspection",
        status,
        entries: [active, current],
    };
    return Object.freeze({
        ...basis,
        entries: Object.freeze(basis.entries),
        observationDigest: computeCanonicalJsonSha256Digest(basis),
    });
}
/** 要求共享活动布局已由其 owner 完整建立。 */
export async function assertActiveLayoutCurrent(root, options = {}) {
    const inspection = await inspectActiveLayout(root, options);
    if (inspection.status !== "current") {
        fail("precondition-failed", "active-layout-not-current", "$activeLayout");
    }
    return inspection;
}
async function existingLayoutDirectory(root, resourcePath, errorPath) {
    try {
        return (await root.inspectResourceOrNull(resourcePath, errorPath))?.node ?? null;
    }
    catch (error) {
        if (error instanceof RootedDirectoryError) {
            fail("io-failure", "active-layout-root-scope", "$root", { cause: error });
        }
        throw error;
    }
}
async function createLayoutDirectory(root, resourcePath, errorPath, signal) {
    try {
        const created = await createDirectoryAtomically(root, resourcePath, {
            mode: ACTIVE_PROJECTION_DIRECTORY_MODE,
            ...signalOptions(signal),
        });
        return created.node;
    }
    catch (error) {
        if (error instanceof DurableDirectoryMaterializationError)
            failIo("active-layout", errorPath, error);
        throw error;
    }
}
async function ensureLayoutDirectory(root, resourcePath, recovering, signal) {
    const errorPath = `$activeLayout/${resourcePath}`;
    const existing = await existingLayoutDirectory(root, resourcePath, errorPath);
    const node = existing ?? (await createLayoutDirectory(root, resourcePath, errorPath, signal));
    if (!isPrivateDirectory(node)) {
        fail("precondition-failed", "active-layout-node-policy", errorPath);
    }
    if (existing !== null && !recovering) {
        fail("precondition-failed", "active-layout-exists", errorPath);
    }
    return Object.freeze({
        resourcePath,
        disposition: existing === null ? "created" : "current",
        node,
    });
}
/** 独占创建两级容器；`recovering` 时幂等补齐尚未发生的创建。 */
export async function materializeActiveLayout(root, options) {
    throwIfAborted(options.signal);
    const active = await ensureLayoutDirectory(root, WAKEFLOW_ACTIVE_ROOT_REF, options.recovering, options.signal);
    const current = await ensureLayoutDirectory(root, WAKEFLOW_ACTIVE_CURRENT_ROOT_REF, options.recovering, options.signal);
    const entries = Object.freeze([active, current]);
    return Object.freeze({
        disposition: entries.some((entry) => entry.disposition === "created") ? "created" : "current",
        entries,
    });
}
