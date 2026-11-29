import { RootedDirectory, RootedDirectoryError, } from "../foundation/filesystem/rooted-directory.js";
import { signalOptions } from "../foundation/node/abort-signal.js";
import { fail } from "../kernel/error.js";
import { failWakeflowConfigAuthority, readWakeflowConfigAuthoritySnapshot, readWakeflowDetachedConfigSnapshot, WAKEFLOW_CONFIG_FILE_REF, WakeflowConfigAuthoritySnapshotError, } from "./wakeflow-config-authority-snapshot.js";
/** 退役快照：配置文件不在而退役文件可读才有；不在或读不出为 null，中止照常收敛。 */
async function detachedSnapshotOrNull(root, signal) {
    if ((await root.inspectResourceOrNull(WAKEFLOW_CONFIG_FILE_REF, "$config")) !== null)
        return null;
    try {
        return await readWakeflowDetachedConfigSnapshot(root, signalOptions(signal));
    }
    catch (error) {
        if (!(error instanceof WakeflowConfigAuthoritySnapshotError))
            throw error;
        return null;
    }
}
/**
 * 配置快照；给了 `detachedFallback` 时，配置文件不在而 `wakeflow.detached.json` 在就以退役文件为只读来源
 * （ADR-0024 终态），这样 status / verify 说得出"这里曾是 Wakeflow 工作区"，而不是报配置缺失。
 */
async function readSnapshot(root, options) {
    try {
        return {
            snapshot: await readWakeflowConfigAuthoritySnapshot(root, signalOptions(options.signal)),
            detached: false,
        };
    }
    catch (error) {
        if (!(error instanceof WakeflowConfigAuthoritySnapshotError))
            throw error;
        const detached = options.detachedFallback === true && error.reason === "source"
            ? await detachedSnapshotOrNull(root, options.signal)
            : null;
        if (detached !== null)
            return { snapshot: detached, detached: true };
        failWakeflowConfigAuthority(error);
    }
}
/** Ledger 根的唯一打开法：放置在场、以工作区根的持久化级别打开、打开后的真实路径等于快照里的放置。 */
export async function openWakeflowLedgerRoot(root, snapshot) {
    const placement = snapshot.placements.roots.find((entry) => entry.key === "ledger.root");
    if (placement === undefined || placement.state !== "present" || placement.realPath === null) {
        fail("precondition-failed", "ledger-root-missing", "$request.root");
    }
    let ledgerRoot;
    try {
        // Ledger 根由工作区根派生：同一次调用打开的根不得对耐久性有分歧。
        ledgerRoot = await RootedDirectory.open(placement.absolutePath, "$ledgerRoot", {
            durability: root.durability,
        });
    }
    catch (error) {
        if (error instanceof RootedDirectoryError) {
            fail("precondition-failed", "ledger-root", "$request.root", { cause: error });
        }
        throw error;
    }
    if (ledgerRoot.absolutePath !== placement.realPath) {
        await ledgerRoot.close();
        fail("precondition-failed", "ledger-root-alias", "$request.root");
    }
    return ledgerRoot;
}
export async function openWakeflowWorkspaceAuthority(root, options) {
    const { snapshot, detached } = await readSnapshot(root, options);
    const ledgerRoot = options.ledger ? await openWakeflowLedgerRoot(root, snapshot) : null;
    return Object.freeze({ snapshot, ledgerRoot, detached });
}
/** 关闭权威持有的 Ledger 根；以 `ledger: false` 打开的权威什么都不持有。 */
export async function closeWakeflowWorkspaceAuthority(authority) {
    await authority.ledgerRoot?.close();
}
