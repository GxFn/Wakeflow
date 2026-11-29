/**
 * 1 级组件测试：pod 的互斥区（`src/governance/pod/pod-mutation-lock.ts`，§13.161 F6）在一次性根上：正常进入并
 * 释放；拿不到锁时只有等到超时是可重试的 `concurrency-conflict/pod-lock`，锁文件不安全是不可重试的
 * `io-failure/pod-lock`，锁原语的原因在 `causeReason`（L24）；中止在进入之前被观察到。等到超时用
 * `makeWorkspaceLockBusyAndExpired` 造，不等 10 秒的墙钟。
 */
import { deepEqual, equal, rejects } from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { OperationAbortedError } from "../../../src/foundation/node/abort-signal.js";
import { withPodMutation } from "../../../src/governance/pod/pod-mutation-lock.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { makeWorkspaceLockBusyAndExpired } from "../../support/expired-lock-wait.js";

useDisposableDurability();

async function fixture(t: TestContext) {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-pod-lock-")));
  const root = await RootedDirectory.open(base, "$root", { durability: "none" });
  t.after(async () => {
    await root.close();
    rmSync(base, { recursive: true, force: true });
  });
  return { base, root };
}

function refusedAs(code: string, retryable: boolean, causeReason: string) {
  return (error: unknown): boolean => {
    if (!(error instanceof WakeflowError)) return false;
    deepEqual(error.toPublicDetails(), {
      code,
      reason: "pod-lock",
      path: "$pod",
      retryable,
      causeReason,
    });
    return true;
  };
}

test("pod 互斥区：正常进入并释放；锁的路径上不是普通文件时是不可重试的 io-failure/pod-lock，内层原因 unsafe-lock（§13.161 F6，L24）", async (t) => {
  const f = await fixture(t);
  let entered = 0;
  equal(await withPodMutation(f.root, async () => ++entered), 1);
  equal(entered, 1);
  const lockPath = path.join(f.base, ".wakeflow-local", "runtime", "locks", "pod-mutation.lock");
  rmSync(lockPath);
  mkdirSync(lockPath, { mode: 0o700 });
  await rejects(
    withPodMutation(f.root, async () => ++entered),
    refusedAs("io-failure", false, "unsafe-lock"),
  );
  equal(entered, 1);
  // 中止在进入之前被观察到：是中止，而不是冲突。
  await rejects(
    withPodMutation(f.root, async () => ++entered, AbortSignal.abort()),
    OperationAbortedError,
  );
  equal(entered, 1);
});

test("pod 互斥区被别人占着、等到超时：可重试的 concurrency-conflict/pod-lock，内层原因 timeout，不进入临界区（L24）", async (t) => {
  const f = await fixture(t);
  let entered = 0;
  equal(await withPodMutation(f.root, async () => ++entered), 1);
  const refusals = makeWorkspaceLockBusyAndExpired(t, "pod-mutation");
  await rejects(
    withPodMutation(f.root, async () => ++entered),
    refusedAs("concurrency-conflict", true, "timeout"),
  );
  equal(entered, 1);
  equal(refusals(), 1);
});
