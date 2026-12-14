import { closeWakeflowWorkspaceAuthority, openWakeflowWorkspaceAuthority, } from "../../configuration/wakeflow-workspace-authority.js";
import { RootedDirectoryError, } from "../../foundation/filesystem/rooted-directory.js";
import { readUtcWallClock, UtcWallClockError, } from "../../foundation/time/wall-clock.js";
import { signalOptions } from "../../foundation/node/abort-signal.js";
import { closeDemandOperationRoot, DemandOperationAuthorityContextError, failDemandOperationContext, openDemandOperationRoot, } from "../../governance/demand/demand-operation-authority-context.js";
import { DemandEventSourcingRootAuthorityError, loadDemandEventSourcingRootAuthority, } from "../../governance/demand/event-sourcing/demand-event-sourcing-root-authority.js";
import { demandFinalRootRef } from "../../kernel/layout.js";
import { LedgerAuthorityStore } from "../../governance/ledger/ledger-authority-store.js";
import { LedgerAuthorityStoreError } from "../../governance/ledger/ledger-authority-store-contract.js";
import { fail, failIo } from "../../kernel/error.js";
import { NO_NEXT } from "../../kernel/next-projection.js";
import { deriveDemandRouteNext } from "../../governance/controller/demand-controller-route.js";
export function now(context) {
    try {
        return readUtcWallClock(context.clock);
    }
    catch (error) {
        if (error instanceof UtcWallClockError)
            fail("unexpected", "clock", "$clock", { cause: error });
        throw error;
    }
}
export async function openSliceContext(root, options) {
    const { snapshot, ledgerRoot } = await openWakeflowWorkspaceAuthority(root, {
        ledger: true,
        signal: options.signal,
    });
    return Object.freeze({
        root,
        snapshot,
        ledgerRoot,
        store: new LedgerAuthorityStore(ledgerRoot),
        clock: options.clock,
        signal: options.signal,
        writer: options.writer ?? null,
        holder: { handle: null },
    });
}
export async function releaseDemandHandle(context) {
    const handle = context.holder.handle;
    if (handle === null)
        return;
    context.holder.handle = null;
    try {
        await closeDemandOperationRoot(handle.demandRoot);
    }
    catch (error) {
        if (error instanceof DemandOperationAuthorityContextError) {
            fail("io-failure", "demand-root-close", "$demandRoot", { cause: error });
        }
        throw error;
    }
}
export async function closeSliceContext(context) {
    let failure;
    try {
        await releaseDemandHandle(context);
    }
    catch (error) {
        failure = error;
    }
    try {
        await closeWakeflowWorkspaceAuthority(context);
    }
    catch (error) {
        if (failure === undefined)
            failure = error;
    }
    if (failure !== undefined)
        throw failure;
}
/** Demand 活动根是否存在；不存在以外的检查失败是 io-failure。 */
export async function demandRootExists(root, demandId) {
    try {
        return (await root.inspectResourceOrNull(demandFinalRootRef(demandId), "$demandRoot")) !== null;
    }
    catch (error) {
        if (error instanceof RootedDirectoryError)
            failIo("demand-root-inspect", "$demandRoot", error);
        throw error;
    }
}
/**
 * Demand 根打不开：根本身不安全按上下文表回答；读不出它的权威是同一个 `demand-authority`。读权威的是
 * 根权威加载器，它把清点、身份、权威、Ledger 与事件流的失败都报成自己的错误（读取者翻译一次）。
 */
function mapDemandOpenError(error) {
    if (error instanceof DemandOperationAuthorityContextError) {
        failDemandOperationContext(error, "$demandRoot");
    }
    if (error instanceof DemandEventSourcingRootAuthorityError ||
        error instanceof LedgerAuthorityStoreError) {
        fail("precondition-failed", "demand-authority", "$demandRoot", { cause: error });
    }
    throw error;
}
/** 打开并加载一个 Demand 根；根不存在返回 `null`。同一上下文内缓存，重开先释放。 */
export async function openDemandHandle(context, demandId, options = {}) {
    if (context.holder.handle !== null) {
        if (options.reload !== true && context.holder.handle.loaded.identity.demandId === demandId) {
            return context.holder.handle;
        }
        await releaseDemandHandle(context);
    }
    if (!(await demandRootExists(context.root, demandId)))
        return null;
    let demandRoot;
    try {
        demandRoot = await openDemandOperationRoot(context.root, demandId);
        const loaded = await loadDemandEventSourcingRootAuthority(demandRoot, context.store, signalOptions(context.signal));
        const handle = Object.freeze({ demandRoot, loaded });
        context.holder.handle = handle;
        return handle;
    }
    catch (error) {
        if (demandRoot !== undefined) {
            try {
                await demandRoot.close();
            }
            catch {
                // 首个错误优先。
            }
        }
        mapDemandOpenError(error);
    }
}
/**
 * 变更后的 `next`：根仍在读路由（只读同源重算）；根已删即已归档，这个 Demand 没有下一步，切片交回空的（1.4.12 批
 * E2a，L10 C1）——续接从使用者的愿望开始，不由 `next` 带着编出来的输入去预览，所以这里也不再读归档与认领状态。
 * 工作区的下一步（例如等着接手的被清空的窗口）切片说不出：完成与取消的公共工具在入口层再读一次不带 Demand 的
 * status，把它的 `next` 放进结果（`withWorkspaceNext`，1.4.13 N，H62）。
 */
export async function nextAfterMutation(context, demandId) {
    const handle = await openDemandHandle(context, demandId, { reload: true });
    if (handle !== null) {
        return deriveDemandRouteNext(handle.demandRoot, context.ledgerRoot, handle.loaded, {
            errorPath: "$demandRoot",
            signal: context.signal,
        });
    }
    return NO_NEXT;
}
