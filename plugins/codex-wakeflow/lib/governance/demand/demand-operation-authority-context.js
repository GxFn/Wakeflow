import { readWakeflowConfigAuthoritySnapshot, WakeflowConfigAuthoritySnapshotError, } from "../../configuration/wakeflow-config-authority-snapshot.js";
import { openWakeflowLedgerRoot } from "../../configuration/wakeflow-workspace-authority.js";
import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { sameFileNodeIdentity, sameFileNodeSnapshot, } from "../../foundation/filesystem/file-node-snapshot.js";
import { isPrivateDirectory } from "../../foundation/filesystem/private-node-policy.js";
import { RootedDirectory, RootedDirectoryError, } from "../../foundation/filesystem/rooted-directory.js";
import { OperationAbortedError } from "../../foundation/node/abort-signal.js";
import { fail as failWakeflow } from "../../kernel/error.js";
import { LedgerAuthorityStore } from "../ledger/ledger-authority-store.js";
import { locateLatestDemandArchive } from "./demand-archive-locator.js";
import { loadDemandEventSourcingRootAuthority, } from "./event-sourcing/demand-event-sourcing-root-authority.js";
import { demandFinalRootRef } from "../../kernel/layout.js";
/** 通用Demand操作上下文无法安全打开、保持或关闭时的稳定错误。 */
export class DemandOperationAuthorityContextError extends ModuleError {
    static code = "wakeflow-demand-operation-authority-context";
}
const fail = failWith(DemandOperationAuthorityContextError);
/** 从Workspace root安全打开一个已发布Demand的私有根目录。 */
export async function openDemandOperationRoot(workspaceRoot, demandId) {
    let observation;
    try {
        observation = await workspaceRoot.inspectExistingResource(demandFinalRootRef(demandId), "$demandRoot");
    }
    catch (error) {
        if (error instanceof RootedDirectoryError)
            fail("root", "$demandRoot", error);
        throw error;
    }
    if (!isPrivateDirectory(observation.node))
        fail("root", "$demandRoot");
    let demandRoot;
    try {
        demandRoot = await RootedDirectory.open(observation.physicalPath, "$demandRoot", 
        // 派生根继承来源根的持久化级别：同一次调用打开的多个根不得对耐久性有分歧。
        { durability: workspaceRoot.durability });
        const current = await demandRoot.assertCurrent("$demandRoot");
        if (!sameFileNodeIdentity(observation.node, current))
            fail("root", "$demandRoot");
        return demandRoot;
    }
    catch (error) {
        if (demandRoot !== undefined) {
            try {
                await demandRoot.close();
            }
            catch {
                // 首个打开或身份准入错误优先。
            }
        }
        if (error instanceof DemandOperationAuthorityContextError)
            throw error;
        if (error instanceof RootedDirectoryError)
            fail("root", "$demandRoot", error);
        throw error;
    }
}
/** 关闭一个Demand操作持有的RootedDirectory。 */
export async function closeDemandOperationRoot(root) {
    try {
        await root.close();
    }
    catch (error) {
        fail("root", "$demandRoot", error);
    }
}
/**
 * 打开当前Config、Ledger与Demand组合上下文；按 ADR-0005 默认走快照加尾部，
 * 校验类入口应直接用仓储的 `audit` 从 Commit 1 完整审计。
 */
export async function openDemandOperationAuthorityContext(workspaceRoot, demandId, signal) {
    let config;
    try {
        config = await readWakeflowConfigAuthoritySnapshot(workspaceRoot, signal === undefined ? undefined : { signal });
    }
    catch (error) {
        if (error instanceof WakeflowConfigAuthoritySnapshotError) {
            fail("config", "$config", error);
        }
        throw error;
    }
    let ledgerRoot;
    let demandRoot;
    try {
        // 与各工具同一个打开法；它的拒绝已是公开回答（`$request.root`），下面的翻译认不出它，原样上行。
        ledgerRoot = await openWakeflowLedgerRoot(workspaceRoot, config);
        demandRoot = await openDemandOperationRoot(workspaceRoot, demandId);
        const loaded = await loadDemandEventSourcingRootAuthority(demandRoot, new LedgerAuthorityStore(ledgerRoot), signal === undefined ? {} : { signal });
        return Object.freeze({ config, demandRoot, ledgerRoot, loaded });
    }
    catch (error) {
        if (demandRoot !== undefined) {
            try {
                await demandRoot.close();
            }
            catch {
                // 首个权威加载错误优先。
            }
        }
        if (ledgerRoot !== undefined) {
            try {
                await ledgerRoot.close();
            }
            catch {
                // 首个权威加载错误优先。
            }
        }
        if (error instanceof DemandOperationAuthorityContextError)
            throw error;
        if (error instanceof RootedDirectoryError)
            fail("root", error.path, error);
        // 其余模块失败都出自加载这个 Demand 的权威（清点、身份、权威、Ledger、事件流），对调用方是同一件事。
        if (error instanceof ModuleError)
            fail("demand-authority", "$demandRoot", error);
        throw error;
    }
}
/** 关闭组合上下文持有的Demand与Ledger根，首个关闭失败优先。 */
export async function closeDemandOperationAuthorityContext(context) {
    let failure;
    try {
        await context.demandRoot.close();
    }
    catch (error) {
        failure = { path: "$demandRoot", error };
    }
    try {
        await context.ledgerRoot.close();
    }
    catch (error) {
        if (failure === undefined)
            failure = { path: "$ledgerRoot", error };
    }
    if (failure !== undefined)
        fail("root", failure.path, failure.error);
}
/** Apply提交前复验同一Config字节与物理节点仍是Preview读取的权威。 */
export async function assertDemandOperationConfigCurrent(workspaceRoot, expected, signal) {
    let current;
    try {
        current = await readWakeflowConfigAuthoritySnapshot(workspaceRoot, signal === undefined ? undefined : { signal });
    }
    catch (error) {
        if (error instanceof WakeflowConfigAuthoritySnapshotError) {
            fail("config", "$config", error);
        }
        throw error;
    }
    if (current.configDigest !== expected.configDigest ||
        current.source.digest !== expected.source.digest ||
        !sameFileNodeSnapshot(current.source.node, expected.source.node)) {
        fail("stale-config", "$config");
    }
}
/**
 * Demand 操作上下文打不开、保持不住或关不上时的公开回答（层次计划 §10.6，RC6a）：五个能力出口与下面
 * pod 互斥区里的复验共用这一张表。Config 的失败指向 `$config`，另外两种指向调用方的 Demand
 * （`$request.demandId` 或 `$demandRoot`）。
 */
const DEMAND_OPERATION_CONTEXT_REFUSALS = Object.freeze({
    root: ["root-invalid", "demand-root"],
    config: ["precondition-failed", "config-authority"],
    "stale-config": ["precondition-failed", "config-stale"],
    "demand-authority": ["precondition-failed", "demand-authority"],
});
export function failDemandOperationContext(error, demandPath) {
    const [code, reason] = DEMAND_OPERATION_CONTEXT_REFUSALS[error.reason];
    const path = error.reason === "config" || error.reason === "stale-config" ? "$config" : demandPath;
    failWakeflow(code, reason, path, { cause: error });
}
/**
 * 根打不开时先看这个 Demand 是不是已经收尾（1.4.12 批 E2a，L10 D1）：根不在而账本里有它的归档，就以
 * `demand-archived` 拒绝，`details.outcome` 是归档的结局——它不再接受导入、决定与证据，代替"重试或手改都修不好"。
 * 只是指引：没有调用因此被放行。根在、没有归档或这一步自己读不出时什么都不说，调用方照原来的表拒绝；中止照常上抛。
 * `error` 是捕到的错误：上下文错误本身，或以它为 cause 的错误（证据的计划把它包了一层）；拒绝以它为 cause。
 */
export async function failIfDemandArchived(workspaceRoot, demandId, error, demandPath, signal) {
    const contextError = error instanceof DemandOperationAuthorityContextError
        ? error
        : error instanceof Error && error.cause instanceof DemandOperationAuthorityContextError
            ? error.cause
            : null;
    if (contextError?.reason !== "root")
        return;
    let outcome = null;
    try {
        if ((await workspaceRoot.inspectResourceOrNull(demandFinalRootRef(demandId), "$demandRoot")) !==
            null) {
            return;
        }
        const config = await readWakeflowConfigAuthoritySnapshot(workspaceRoot, signal === undefined ? undefined : { signal });
        const ledgerRoot = await openWakeflowLedgerRoot(workspaceRoot, config);
        try {
            outcome = (await locateLatestDemandArchive(ledgerRoot, demandId, signal))?.outcome ?? null;
        }
        finally {
            await ledgerRoot.close();
        }
    }
    catch (readError) {
        if (readError instanceof OperationAbortedError)
            throw readError;
        return;
    }
    if (outcome === null)
        return;
    failWakeflow("precondition-failed", "demand-archived", demandPath, {
        cause: error,
        details: { outcome, demandId },
    });
}
/**
 * pod 互斥区内的同一复验，直接以内核错误拒绝（§13.161 B3-1）：Config 过期是前置条件失败，
 * 调用方要重新 preview；读不到 Config 按 Config 权威失败；中止按 io-failure/aborted。
 * 不再把上下文错误漏给命令壳当作 unexpected。
 */
export async function assertDemandOperationConfigCurrentOrFail(workspaceRoot, expected, signal) {
    try {
        await assertDemandOperationConfigCurrent(workspaceRoot, expected, signal);
    }
    catch (error) {
        if (error instanceof DemandOperationAuthorityContextError) {
            failDemandOperationContext(error, "$config");
        }
        throw error;
    }
}
