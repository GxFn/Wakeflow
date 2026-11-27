import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { DurableDirectoryMaterializationError, materializeDirectoryPath, } from "../../foundation/filesystem/durable-directory-materialization.js";
import { KernelFileLockError } from "../../foundation/filesystem/kernel-file-lock.js";
import { throwIfAborted } from "../../foundation/node/abort-signal.js";
import { materializeWorkspaceLocksRoot, withWorkspaceLock } from "../../kernel/workspace-locks.js";
import { withWorkspaceOperationScope } from "../../kernel/workspace-operation-scope.js";
import { retireWakeflowFileLockResidue } from "./wakeflow-file-lock-residue.js";
import { createWakeflowMaintenanceOperationId, } from "./wakeflow-maintenance-operation-id.js";
import { WAKEFLOW_MAINTENANCE_TRANSACTIONS_ROOT_REF } from "../wakeflow-maintenance-resource-catalog.js";
import { inspectWakeflowWorkspaceCoreLayout, WakeflowWorkspaceCoreLayoutInspectionError, } from "./wakeflow-workspace-core-layout-inspection.js";
/** Maintenance gate/bootstrap 失败的稳定、脱敏错误。 */
export class WakeflowMaintenanceGateError extends ModuleError {
    static code = "wakeflow-maintenance-gate";
}
const fail = failWith(WakeflowMaintenanceGateError);
const ACTIVE_CONTEXTS = new WeakSet();
const CONTEXT_ROOTS = new WeakMap();
const CONTEXT_CORE_INSPECTIONS = new WeakMap();
/** 自举的一步：建出一段 0700 私有目录，或（`locks`）锁目录连同它的锁文件。 */
async function materialize(root, target, signal) {
    try {
        if (target === "locks") {
            await materializeWorkspaceLocksRoot(root, signal);
            return;
        }
        await materializeDirectoryPath(root, target, {
            mode: 0o700,
            ...(signal === undefined ? {} : { signal }),
        });
    }
    catch (error) {
        if (error instanceof DurableDirectoryMaterializationError) {
            fail("effect-failure", "$bootstrap", error);
        }
        if (error instanceof KernelFileLockError)
            fail("effect-failure", "$bootstrap", error);
        throw error;
    }
}
function mapLockError(error) {
    if (error.reason === "timeout")
        fail("busy", "$gate", error);
    if (error.reason === "input")
        fail("input", error.path, error);
    if (error.reason === "unsafe-lock" || error.reason === "parent") {
        fail("bootstrap-conflict", "$gate", error);
    }
    fail("effect-failure", "$gate", error);
}
/**
 * 运行时活性：context 仍在当前 gate callback 里、属于指定 Workspace 根（签发登记是运行时证明，保留）。
 */
export function assertWakeflowMaintenanceGateContext(context, root) {
    if (!ACTIVE_CONTEXTS.has(context) || CONTEXT_ROOTS.get(context) !== root) {
        fail("input", "$context");
    }
}
/** 返回normal gate在取得exact lock后重验过的pre-gate Core Layout观察。 */
export function wakeflowMaintenanceCoreInspectionForGateContext(context, root) {
    assertWakeflowMaintenanceGateContext(context, root);
    const inspection = CONTEXT_CORE_INSPECTIONS.get(context);
    if (inspection === undefined)
        fail("input", "$context");
    return inspection;
}
async function runCorrelatedGate(root, operationId, options, operation, prepare) {
    try {
        return await withWorkspaceLock(root, "maintenance-gate", async () => {
            const admittedCoreInspection = await prepare?.();
            const context = Object.freeze({
                operationId,
            });
            ACTIVE_CONTEXTS.add(context);
            CONTEXT_ROOTS.set(context, root);
            if (admittedCoreInspection !== undefined) {
                CONTEXT_CORE_INSPECTIONS.set(context, admittedCoreInspection);
            }
            try {
                return await withWorkspaceOperationScope(root, "exclusive", async () => {
                    const result = await operation(context);
                    // 做成了的维护顺手删掉文件锁版本留下的锁目录；放在最后，计划核对的任何观察都在它之前。
                    await retireWakeflowFileLockResidue(root, options.signal);
                    return result;
                }, {
                    ...(options.signal === undefined ? {} : { signal: options.signal }),
                    // 门在这个回调结束之前一直由本进程持有；活着的 context 就是持有它的凭证。
                    maintenanceGuard: async () => assertWakeflowMaintenanceGateContext(context, root),
                });
            }
            finally {
                ACTIVE_CONTEXTS.delete(context);
                CONTEXT_ROOTS.delete(context);
                CONTEXT_CORE_INSPECTIONS.delete(context);
            }
        }, {
            ...(options.acquireTimeoutMilliseconds === undefined
                ? {}
                : { acquireTimeoutMilliseconds: options.acquireTimeoutMilliseconds }),
            ...(options.retryDelayMilliseconds === undefined
                ? {}
                : { retryDelayMilliseconds: options.retryDelayMilliseconds }),
            ...(options.signal === undefined ? {} : { signal: options.signal }),
        });
    }
    catch (error) {
        if (error instanceof WakeflowMaintenanceGateError)
            throw error;
        if (error instanceof KernelFileLockError)
            mapLockError(error);
        throw error;
    }
}
/**
 * 在调用方已经验证磁盘上的 intent（恢复依据）之后，以原 operation ID 取得 gate。
 */
export async function withExistingWakeflowMaintenanceGate(root, operationId, operation, { acquireTimeoutMilliseconds, retryDelayMilliseconds, signal, } = {}) {
    return runCorrelatedGate(root, operationId, { acquireTimeoutMilliseconds, retryDelayMilliseconds, signal }, operation);
}
/** 门已经拿到：重新检查核心布局，确认预览时看到的活动布局没有变、协议目录齐全且没有残留。 */
async function admitLockedCoreInspection(root, before, signal) {
    let after;
    try {
        after = await inspectWakeflowWorkspaceCoreLayout(root, signal === undefined ? {} : { signal });
    }
    catch (error) {
        if (error instanceof WakeflowWorkspaceCoreLayoutInspectionError) {
            fail("bootstrap-conflict", "$bootstrap", error);
        }
        throw error;
    }
    if (after.active.status !== before.active.status ||
        after.active.nodeDigest !== before.active.nodeDigest) {
        fail("stale-preview", "$activeLayout");
    }
    if (after.local.status !== "busy" ||
        !after.local.protocolComplete ||
        after.issueCodes.length !== 0) {
        fail(after.issueCodes.includes("maintenance-transaction-residue")
            ? "recovery-required"
            : "bootstrap-conflict", "$bootstrap");
    }
    return before;
}
/** 在关联 operation ID 的唯一 maintenance gate 内执行一个有界临界区。 */
export async function withWakeflowMaintenanceGate(root, { expectedCoreLayoutInspectionDigest, acquireTimeoutMilliseconds, retryDelayMilliseconds, signal, uuidFactory, operationId: reusedOperationId, bootstrap = "fresh", }, operation) {
    throwIfAborted(signal);
    const operationId = reusedOperationId ?? createWakeflowMaintenanceOperationId(uuidFactory);
    let inspection;
    try {
        inspection = await inspectWakeflowWorkspaceCoreLayout(root, signal === undefined ? {} : { signal });
    }
    catch (error) {
        if (error instanceof WakeflowWorkspaceCoreLayoutInspectionError) {
            fail("bootstrap-conflict", "$bootstrap", error);
        }
        throw error;
    }
    if (inspection.inspectionDigest !== expectedCoreLayoutInspectionDigest) {
        fail("stale-preview", "$options.expectedCoreLayoutInspectionDigest");
    }
    if (inspection.local.status !== "absent" &&
        inspection.local.status !== "bootstrap-prefix" &&
        inspection.local.status !== "idle") {
        fail(inspection.local.status === "busy"
            ? "busy"
            : inspection.local.status === "recovery-required"
                ? "recovery-required"
                : "bootstrap-conflict", "$bootstrap");
    }
    if (inspection.local.status !== "idle" &&
        !inspection.local.freshCompatible &&
        bootstrap !== "repair") {
        fail("bootstrap-conflict", "$bootstrap");
    }
    await materialize(root, "locks", signal);
    return runCorrelatedGate(root, operationId, { acquireTimeoutMilliseconds, retryDelayMilliseconds, signal }, operation, async () => {
        await materialize(root, WAKEFLOW_MAINTENANCE_TRANSACTIONS_ROOT_REF, signal);
        return admitLockedCoreInspection(root, inspection, signal);
    });
}
