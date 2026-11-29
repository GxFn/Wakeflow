import { deepEqual, equal, rejects } from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";
import { RootedDirectory } from "../../src/foundation/filesystem/rooted-directory.js";
import { WakeflowError } from "../../src/kernel/error.js";
import { WORKSPACE_MAINTENANCE_TRANSACTIONS_REF } from "../../src/kernel/layout.js";
import { WORKSPACE_LOCKS_ROOT_REF, withWorkspaceLock } from "../../src/kernel/workspace-locks.js";
import { withWorkspaceOperationScope } from "../../src/kernel/workspace-operation-scope.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import { makeWorkspaceLockBusyAndExpired } from "../support/expired-lock-wait.js";
import { materializeFixtureOperationScope } from "../support/workspace-operation-scope.fixture.js";

useDisposableDurability();

/**
 * Level 1 (component): the workspace operation scope on a disposable root — no promotion, no crossing
 * workspaces, no outliving its callback, and the two maintenance reservations: a maintenance that is
 * running (its gate is held) and one that did not finish (its intent is still in the transactions
 * directory). The scope leaves nothing behind but its two permanent lock files (ADR-0033). An admission
 * lock or read that fails is the scope's own refusal with a fixed reason, never a raw escape (L24).
 */

const SCOPE_LOCK_FILES = ["operation-gate.lock", "operation-scope.lock"];

async function fixture(t: TestContext) {
  const absolute = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-scope-lifetime-")));
  materializeFixtureOperationScope(absolute);
  writeFileSync(
    path.join(absolute, "wakeflow.config.json"),
    `${JSON.stringify({ kind: "WakeflowConfig", schemaVersion: 2 }, null, 2)}\n`,
  );
  const root = await RootedDirectory.open(absolute, "$root", { durability: "none" });
  t.after(async () => {
    await root.close();
    rmSync(absolute, { recursive: true, force: true });
  });
  return root;
}

const reason = (expected: string) => (error: unknown) =>
  error instanceof WakeflowError && error.reason === expected;

test("operation scope cannot promote, cross workspaces, or outlive its callback", async (t) => {
  const root = await fixture(t);
  const other = await fixture(t);
  const release = Promise.withResolvers<void>();
  let escaped: Promise<unknown> | undefined;
  let entered = 0;
  await withWorkspaceOperationScope(root, "shared", async () => {
    await withWorkspaceOperationScope(root, "shared", async () => {
      entered++;
    });
    await rejects(
      withWorkspaceOperationScope(root, "exclusive", async () => {}),
      reason("operation-scope-promotion"),
    );
    await rejects(
      withWorkspaceOperationScope(other, "shared", async () => {}),
      reason("operation-scope-root-mismatch"),
    );
    escaped = release.promise.then(() =>
      withWorkspaceOperationScope(root, "shared", async () => {
        entered++;
      }),
    );
  });
  if (escaped === undefined) throw new Error("Expected escaped callback.");
  const refused = rejects(escaped, reason("operation-scope-expired"));
  release.resolve();
  await refused;
  equal(entered, 1);
  deepEqual(
    readdirSync(path.join(root.absolutePath, WORKSPACE_LOCKS_ROOT_REF)).sort(),
    SCOPE_LOCK_FILES,
  );
  await withWorkspaceOperationScope(root, "exclusive", async () => {
    await withWorkspaceOperationScope(root, "shared", async () => {
      entered++;
    });
  });
  equal(entered, 2);
});

test("unfinished maintenance reserves the workspace even after its process and leases are gone", async (t) => {
  const root = await fixture(t);
  const transactions = path.join(root.absolutePath, WORKSPACE_MAINTENANCE_TRANSACTIONS_REF);
  mkdirSync(transactions, { recursive: true, mode: 0o700 });
  const intent = path.join(transactions, "unknown-intent.json");
  writeFileSync(intent, "preserve\n", { mode: 0o600 });
  let entered = false;
  for (const mode of ["shared", "exclusive"] as const) {
    await rejects(
      withWorkspaceOperationScope(root, mode, async () => {
        entered = true;
      }),
      reason("maintenance-recovery-required"),
    );
  }
  equal(entered, false);
  equal(readFileSync(intent, "utf8"), "preserve\n");
});

test("a running maintenance (its gate is held) makes operations wait as maintenance-busy; nothing remains once it ends", async (t) => {
  const root = await fixture(t);
  const release = Promise.withResolvers<void>();
  const inside = Promise.withResolvers<void>();
  const maintenance = withWorkspaceLock(root, "maintenance-gate", async () => {
    inside.resolve();
    await release.promise;
  });
  await inside.promise;
  for (const mode of ["shared", "exclusive"] as const) {
    await rejects(
      withWorkspaceOperationScope(root, mode, async () => {}),
      (error: unknown) =>
        error instanceof WakeflowError &&
        error.reason === "maintenance-busy" &&
        error.retryable === true,
    );
  }
  release.resolve();
  await maintenance;
  equal(await withWorkspaceOperationScope(root, "shared", async () => "entered"), "entered");
});

/** 拒绝的公开字段，连同锁或读取自己的原因（L24：原因是出口的标签，内层原因在 causeReason）。 */
const refusedAs =
  (code: string, retryable: boolean, causeReason: string, expectedReason = "operation-scope") =>
  (error: unknown): boolean => {
    if (!(error instanceof WakeflowError)) return false;
    const { causeCode: _system, ...details } = error.toPublicDetails();
    deepEqual(details, {
      code,
      reason: expectedReason,
      path: "$workspace",
      retryable,
      causeReason,
    });
    return true;
  };

test("admission locks that cannot be taken: only a wait that runs out is a retryable concurrency-conflict/operation-scope; an unsafe lock file is a non-retryable io-failure/operation-scope; the inner reason is causeReason (L24)", async (t) => {
  const root = await fixture(t);
  let entered = 0;
  const refusals = makeWorkspaceLockBusyAndExpired(t, "operation-gate");
  await rejects(
    withWorkspaceOperationScope(root, "shared", async () => {
      entered++;
    }),
    refusedAs("concurrency-conflict", true, "timeout"),
  );
  equal(refusals(), 1);
  t.mock.restoreAll();

  const gate = path.join(root.absolutePath, WORKSPACE_LOCKS_ROOT_REF, "operation-gate.lock");
  rmSync(gate, { force: true });
  mkdirSync(gate, { mode: 0o700 });
  await rejects(
    withWorkspaceOperationScope(root, "shared", async () => {
      entered++;
    }),
    refusedAs("io-failure", false, "unsafe"),
  );
  equal(entered, 0);
});

test("admission reads that fail are I/O failures with their own reason, not raw escapes: the transactions directory that is a file, the maintenance gate that is not a lock file (L24)", async (t) => {
  const root = await fixture(t);
  const transactions = path.join(root.absolutePath, WORKSPACE_MAINTENANCE_TRANSACTIONS_REF);
  mkdirSync(path.dirname(transactions), { recursive: true, mode: 0o700 });
  writeFileSync(transactions, "not a directory\n", { mode: 0o600 });
  await rejects(
    withWorkspaceOperationScope(root, "shared", async () => {}),
    refusedAs("io-failure", false, "not-directory"),
  );
  rmSync(transactions);

  const gate = path.join(root.absolutePath, WORKSPACE_LOCKS_ROOT_REF, "maintenance-gate.lock");
  rmSync(gate, { force: true });
  symlinkSync(path.join(root.absolutePath, "wakeflow.config.json"), gate);
  await rejects(
    withWorkspaceOperationScope(root, "shared", async () => {}),
    refusedAs("io-failure", false, "unsafe-lock", "maintenance-gate"),
  );
});
