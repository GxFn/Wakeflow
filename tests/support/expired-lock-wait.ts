import { constants } from "node:fs";
import path from "node:path";
import type { TestContext } from "node:test";

import { filesystemMutation } from "../../src/foundation/filesystem/filesystem-mutation.js";
import type { WorkspaceLockName } from "../../src/kernel/workspace-locks.js";

const ONE_HOUR_NANOSECONDS = 3_600_000_000_000n;
const ACQUISITION_FLAGS = constants.O_CREAT | constants.O_NONBLOCK;

/**
 * 让本进程里对工作区一把锁的每一次获取（带 `O_CREAT` 的非阻塞上锁）都以系统错误 `code` 失败，`onRefusal`
 * 在失败之前调用。只读的"是不是被独占持有"探测不带 `O_CREAT`，照常回答。替换经 `t.mock`，测试结束时还原。
 * 返回被拒的次数。
 */
export function failWorkspaceLockAcquisition(
  t: TestContext,
  name: WorkspaceLockName,
  code: "EAGAIN" | "ENOTSUP" | "EIO",
  onRefusal: () => void = () => undefined,
): () => number {
  const openLockFile = filesystemMutation.openLockFile;
  let refusals = 0;
  t.mock.method(
    filesystemMutation,
    "openLockFile",
    async (target: string, flags: number, mode: number) => {
      if (
        path.basename(target) === `${name}.lock` &&
        (flags & ACQUISITION_FLAGS) === ACQUISITION_FLAGS
      ) {
        refusals += 1;
        onRefusal();
        throw Object.assign(new Error(`injected ${code}`), { code });
      }
      return openLockFile.call(filesystemMutation, target, flags, mode);
    },
  );
  return () => refusals;
}

/**
 * 让工作区的一把锁像被别人占着、而且等它的时间一下就用完（L24 的锁出口测试）：每一次获取都答 `EAGAIN`
 * （与另一个持有者在场时内核的回答相同），并让紧接着的那一次单调时钟读数往前跳一小时，锁原语随后的期限
 * 检查于是报 `timeout`。只跳那一次读数，别处读到的仍是真实时钟；不起子进程、不等墙钟。返回被拒的次数。
 */
export function makeWorkspaceLockBusyAndExpired(
  t: TestContext,
  name: WorkspaceLockName,
): () => number {
  const readClock = process.hrtime.bigint;
  let jumpPending = false;
  t.mock.method(process.hrtime, "bigint", () => {
    const now = readClock.call(process.hrtime);
    if (!jumpPending) return now;
    jumpPending = false;
    return now + ONE_HOUR_NANOSECONDS;
  });
  return failWorkspaceLockAcquisition(t, name, "EAGAIN", () => {
    jumpPending = true;
  });
}
