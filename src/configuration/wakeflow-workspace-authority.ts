import {
  RootedDirectory,
  RootedDirectoryError,
} from "../foundation/filesystem/rooted-directory.js";
import { signalOptions } from "../foundation/node/abort-signal.js";
import { fail } from "../kernel/error.js";
import {
  failWakeflowConfigAuthority,
  readWakeflowConfigAuthoritySnapshot,
  readWakeflowDetachedConfigSnapshot,
  WAKEFLOW_CONFIG_FILE_REF,
  type WakeflowConfigAuthoritySnapshot,
  WakeflowConfigAuthoritySnapshotError,
} from "./wakeflow-config-authority-snapshot.js";

/**
 * Wakeflow Configuration：一次工具调用读到的工作区权威——配置快照，以及按需打开的 Ledger 根。
 *
 * 读不成配置只有一种回答（`failWakeflowConfigAuthority`）；Ledger 根只有一种打开法
 * （`openWakeflowLedgerRoot`）：放置在场、按工作区根的持久化级别打开、打开之后的真实路径等于快照里的放置。
 * 三种拒绝都在 `$request.root`：放置不在是 `ledger-root-missing`，打不开是 `ledger-root`（带打开的错误作
 * cause），真实路径变了是 `ledger-root-alias`。进脱敏边界的私有值仍由各切片自己列：统一它们会让一个带
 * 放置路径的结果过不了公开边界。
 */

export interface WakeflowWorkspaceAuthority {
  readonly snapshot: Readonly<WakeflowConfigAuthoritySnapshot>;
  /** 以 `ledger: false` 打开时为 null。 */
  readonly ledgerRoot: RootedDirectory | null;
  /** 只有 `detachedFallback` 才可能为 true：配置文件不在而退役文件在，快照来自 `wakeflow.detached.json`。 */
  readonly detached: boolean;
}

interface WakeflowWorkspaceAuthorityOptions {
  readonly detachedFallback?: boolean;
  readonly signal?: AbortSignal | undefined;
}

/** 退役快照：配置文件不在而退役文件可读才有；不在或读不出为 null，中止照常收敛。 */
async function detachedSnapshotOrNull(
  root: RootedDirectory,
  signal: AbortSignal | undefined,
): Promise<Readonly<WakeflowConfigAuthoritySnapshot> | null> {
  if ((await root.inspectResourceOrNull(WAKEFLOW_CONFIG_FILE_REF, "$config")) !== null) return null;
  try {
    return await readWakeflowDetachedConfigSnapshot(root, signalOptions(signal));
  } catch (error: unknown) {
    if (!(error instanceof WakeflowConfigAuthoritySnapshotError)) throw error;
    return null;
  }
}

/**
 * 配置快照；给了 `detachedFallback` 时，配置文件不在而 `wakeflow.detached.json` 在就以退役文件为只读来源
 * （ADR-0024 终态），这样 status / verify 说得出"这里曾是 Wakeflow 工作区"，而不是报配置缺失。
 */
async function readSnapshot(
  root: RootedDirectory,
  options: WakeflowWorkspaceAuthorityOptions,
): Promise<Readonly<{ snapshot: Readonly<WakeflowConfigAuthoritySnapshot>; detached: boolean }>> {
  try {
    return {
      snapshot: await readWakeflowConfigAuthoritySnapshot(root, signalOptions(options.signal)),
      detached: false,
    };
  } catch (error: unknown) {
    if (!(error instanceof WakeflowConfigAuthoritySnapshotError)) throw error;
    const detached =
      options.detachedFallback === true && error.reason === "source"
        ? await detachedSnapshotOrNull(root, options.signal)
        : null;
    if (detached !== null) return { snapshot: detached, detached: true };
    failWakeflowConfigAuthority(error);
  }
}

/** Ledger 根的唯一打开法：放置在场、以工作区根的持久化级别打开、打开后的真实路径等于快照里的放置。 */
export async function openWakeflowLedgerRoot(
  root: RootedDirectory,
  snapshot: Readonly<WakeflowConfigAuthoritySnapshot>,
): Promise<RootedDirectory> {
  const placement = snapshot.placements.roots.find((entry) => entry.key === "ledger.root");
  if (placement === undefined || placement.state !== "present" || placement.realPath === null) {
    fail("precondition-failed", "ledger-root-missing", "$request.root");
  }
  let ledgerRoot: RootedDirectory;
  try {
    // Ledger 根由工作区根派生：同一次调用打开的根不得对耐久性有分歧。
    ledgerRoot = await RootedDirectory.open(placement.absolutePath, "$ledgerRoot", {
      durability: root.durability,
    });
  } catch (error: unknown) {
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

/** 读配置快照，`ledger: true` 时再按同一政策打开 Ledger 根；用完以 `closeWakeflowWorkspaceAuthority` 关闭。 */
export function openWakeflowWorkspaceAuthority(
  root: RootedDirectory,
  options: WakeflowWorkspaceAuthorityOptions & { readonly ledger: true },
): Promise<Readonly<WakeflowWorkspaceAuthority & { readonly ledgerRoot: RootedDirectory }>>;
export function openWakeflowWorkspaceAuthority(
  root: RootedDirectory,
  options: WakeflowWorkspaceAuthorityOptions & { readonly ledger: false },
): Promise<Readonly<WakeflowWorkspaceAuthority & { readonly ledgerRoot: null }>>;
export async function openWakeflowWorkspaceAuthority(
  root: RootedDirectory,
  options: WakeflowWorkspaceAuthorityOptions & { readonly ledger: boolean },
): Promise<Readonly<WakeflowWorkspaceAuthority>> {
  const { snapshot, detached } = await readSnapshot(root, options);
  const ledgerRoot = options.ledger ? await openWakeflowLedgerRoot(root, snapshot) : null;
  return Object.freeze({ snapshot, ledgerRoot, detached });
}

/** 关闭权威持有的 Ledger 根；以 `ledger: false` 打开的权威什么都不持有。 */
export async function closeWakeflowWorkspaceAuthority(
  authority: Readonly<Pick<WakeflowWorkspaceAuthority, "ledgerRoot">>,
): Promise<void> {
  await authority.ledgerRoot?.close();
}
