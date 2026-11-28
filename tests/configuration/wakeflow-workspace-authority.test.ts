import { equal, rejects } from "node:assert/strict";
import { chmodSync, mkdirSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { readWakeflowConfigAuthoritySnapshot } from "../../src/configuration/wakeflow-config-authority-snapshot.js";
import {
  closeWakeflowWorkspaceAuthority,
  openWakeflowLedgerRoot,
  openWakeflowWorkspaceAuthority,
} from "../../src/configuration/wakeflow-workspace-authority.js";
import {
  RootedDirectory,
  type RootedDirectoryDurability,
} from "../../src/foundation/filesystem/rooted-directory.js";
import { isWakeflowError } from "../../src/kernel/error.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import { disposableRoot } from "../support/temp-root.js";
import {
  createMinimalWakeflowConfig,
  serializeWakeflowConfigFixture,
} from "./wakeflow-config.fixture.js";

useDisposableDurability();

/**
 * 1 级（组件）：一次工具调用读到的工作区权威（主题 C 批 W）。配置快照与 Ledger 根在一处打开：放置不在、
 * 打不开（带打开的错误作 cause）与打开后真实路径变了各有固定的公开回答，都在 `$request.root`；Ledger 根
 * 继承工作区根的持久化级别（漂移 1）；配置读不成按 `failWakeflowConfigAuthority` 回答，给了
 * `detachedFallback` 时以 `wakeflow.detached.json` 为只读来源。
 */

interface Workspace {
  readonly base: string;
  readonly workspaceRoot: string;
  readonly ledgerPath: string;
}

/** 兄弟目录里的工作区、产品仓库与 Ledger；`ledgerRoot` 是配置里 Ledger 的相对位置。 */
function createWorkspace(t: TestContext, ledgerRoot = "../wakeflow-ledger"): Workspace {
  const base = disposableRoot(t, "wakeflow-workspace-authority-");
  const workspaceRoot = path.join(base, "WakeflowProgram");
  const ledgerPath = path.resolve(workspaceRoot, ledgerRoot);
  mkdirSync(workspaceRoot);
  mkdirSync(path.join(base, "ProductA"));
  mkdirSync(ledgerPath, { recursive: true });
  const value = createMinimalWakeflowConfig();
  value.storage = { ledgerRoot };
  const configPath = path.join(workspaceRoot, "wakeflow.config.json");
  writeFileSync(configPath, serializeWakeflowConfigFixture(value));
  chmodSync(configPath, 0o644);
  return { base, workspaceRoot, ledgerPath };
}

async function openRoot(
  t: TestContext,
  workspace: Workspace,
  durability?: RootedDirectoryDurability,
): Promise<RootedDirectory> {
  const root = await RootedDirectory.open(
    workspace.workspaceRoot,
    "$root",
    durability === undefined ? undefined : { durability },
  );
  t.after(() => root.close());
  return root;
}

/** 公开拒绝的四个记号：code、reason、path 与 causeReason（没有 cause 时为 undefined）。 */
function refusedAs(reason: string, causeReason: string | undefined, code = "precondition-failed") {
  return (error: unknown) => {
    if (!isWakeflowError(error)) return false;
    equal(`${error.code}/${error.reason}/${error.path}`, `${code}/${reason}/$request.root`);
    equal(error.toPublicDetails().causeReason, causeReason);
    return true;
  };
}

test("the authority reads the snapshot and opens the ledger root at the workspace root's durability; without the ledger it holds nothing", async (t) => {
  const workspace = createWorkspace(t);
  for (const durability of ["fsync", "none"] as const) {
    const root = await openRoot(t, workspace, durability);
    const authority = await openWakeflowWorkspaceAuthority(root, { ledger: true });
    try {
      equal(authority.detached, false);
      equal(authority.snapshot.ledgerRoot, workspace.ledgerPath);
      equal(authority.ledgerRoot.absolutePath, workspace.ledgerPath);
      // 漂移 1：Ledger 根的级别取自工作区根，不取进程缺省。
      equal(authority.ledgerRoot.durability, durability);
    } finally {
      await closeWakeflowWorkspaceAuthority(authority);
    }
    await rejects(authority.ledgerRoot.assertCurrent("$ledgerRoot"));
  }
  const root = await openRoot(t, workspace);
  const configOnly = await openWakeflowWorkspaceAuthority(root, { ledger: false });
  equal(configOnly.ledgerRoot, null);
  await closeWakeflowWorkspaceAuthority(configOnly);
});

test("a missing ledger placement is ledger-root-missing, an unopenable one ledger-root with the open error as cause, a changed real path ledger-root-alias", async (t) => {
  const missing = createWorkspace(t);
  renameSync(missing.ledgerPath, `${missing.ledgerPath}.aside`);
  await rejects(
    openWakeflowWorkspaceAuthority(await openRoot(t, missing), { ledger: true }),
    refusedAs("ledger-root-missing", undefined),
  );

  // 快照读到的是目录；打开之前它被换成了符号链接：打开的错误是 cause。
  const swapped = createWorkspace(t);
  const swappedRoot = await openRoot(t, swapped);
  const swappedSnapshot = await readWakeflowConfigAuthoritySnapshot(swappedRoot);
  renameSync(swapped.ledgerPath, `${swapped.ledgerPath}.aside`);
  symlinkSync(`${swapped.ledgerPath}.aside`, swapped.ledgerPath);
  await rejects(
    openWakeflowLedgerRoot(swappedRoot, swappedSnapshot),
    refusedAs("ledger-root", "root-symlink"),
  );

  // 快照之后 Ledger 的上级目录被换成指向别处的链接：打开成功，真实路径却不是放置的那一个。
  const aliased = createWorkspace(t, "../outer/wakeflow-ledger");
  const aliasedRoot = await openRoot(t, aliased);
  const aliasedSnapshot = await readWakeflowConfigAuthoritySnapshot(aliasedRoot);
  const outer = path.dirname(aliased.ledgerPath);
  renameSync(outer, `${outer}-moved`);
  symlinkSync(`${outer}-moved`, outer);
  await rejects(
    openWakeflowLedgerRoot(aliasedRoot, aliasedSnapshot),
    refusedAs("ledger-root-alias", undefined),
  );
});

test("an unreadable config is config-authority at $request.root; with detachedFallback the retired file is the read-only source", async (t) => {
  const workspace = createWorkspace(t);
  const root = await openRoot(t, workspace);
  renameSync(
    path.join(workspace.workspaceRoot, "wakeflow.config.json"),
    path.join(workspace.workspaceRoot, "wakeflow.detached.json"),
  );
  await rejects(
    openWakeflowWorkspaceAuthority(root, { ledger: true }),
    refusedAs("config-authority", "source"),
  );
  const detached = await openWakeflowWorkspaceAuthority(root, {
    ledger: true,
    detachedFallback: true,
  });
  try {
    equal(detached.detached, true);
    equal(detached.ledgerRoot.absolutePath, workspace.ledgerPath);
  } finally {
    await closeWakeflowWorkspaceAuthority(detached);
  }
  // 退役文件也读不成：回答的仍是配置文件那一次的失败。
  writeFileSync(path.join(workspace.workspaceRoot, "wakeflow.detached.json"), "{}\n");
  await rejects(
    openWakeflowWorkspaceAuthority(root, { ledger: false, detachedFallback: true }),
    refusedAs("config-authority", "source"),
  );
});
