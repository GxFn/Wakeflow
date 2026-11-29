import type { Sha256Digest } from "../foundation/crypto/sha256.js";
import { type Fail, failWith, ModuleError } from "../foundation/error/module-error.js";
import {
  DurableResourceRenameError,
  renameResourceDurably,
} from "../foundation/filesystem/durable-resource-rename.js";
import { KernelFileLockError } from "../foundation/filesystem/kernel-file-lock.js";
import {
  type RootedDirectory,
  RootedDirectoryError,
} from "../foundation/filesystem/rooted-directory.js";
import { OperationAbortedError, throwIfAborted } from "../foundation/node/abort-signal.js";
import { withWorkspaceLock } from "../kernel/workspace-locks.js";
import {
  assertCurrentUserWakeflowConfigAuthorityRoot,
  currentWakeflowConfigAuthorityUserId,
  WakeflowConfigAuthorityReplacementError,
  type WakeflowConfigAuthorityReplacementOptions,
  wakeflowConfigAuthorityLockOptions,
} from "./wakeflow-config-authority-replacement-contract.js";
import {
  readWakeflowConfigAuthoritySnapshot,
  readWakeflowDetachedConfigRecord,
  WAKEFLOW_CONFIG_FILE_REF,
  WAKEFLOW_DETACHED_CONFIG_FILE_REF,
  type WakeflowConfigAuthoritySnapshot,
  WakeflowConfigAuthoritySnapshotError,
  type WakeflowDetachedConfigRecord,
} from "./wakeflow-config-authority-snapshot.js";

/**
 * Wakeflow Configuration：Config 权威记录的退役（ADR-0024 的 `retire-config` 终态步）。
 *
 * 在 Config 专属短锁内把 `wakeflow.config.json` 原样改名为 `wakeflow.detached.json`：不删、不改
 * 字节、不改权限，改名后的文件带同一配置摘要，是 status / verify 说"这里曾是 Wakeflow 工作区"
 * 的证据。幂等：配置文件已不在而退役文件带着期望摘要即 current；配置摘要不等于期望即 conflict；
 * 两个文件同时在即 destination-exists，由人处置。调用方（维护事务）持有维护 gate。
 */

export type WakeflowConfigAuthorityRetirementErrorReason =
  | "root-scope"
  | "source"
  | "conflict"
  | "destination-exists"
  | "lock"
  | "commit-uncertain"
  | "retirement-failure";

/** Config 退役失败的稳定、脱敏错误。 */
class WakeflowConfigAuthorityRetirementError extends ModuleError<WakeflowConfigAuthorityRetirementErrorReason> {
  static override readonly code = "wakeflow-config-authority-retirement";
}

const fail: Fail<WakeflowConfigAuthorityRetirementErrorReason> = failWith(
  WakeflowConfigAuthorityRetirementError,
);

export interface WakeflowConfigAuthorityRetirementReceipt {
  readonly disposition: "current" | "retired";
  readonly configDigest: Sha256Digest;
  readonly detached: Readonly<WakeflowDetachedConfigRecord>;
}

async function configResourceExists(root: RootedDirectory): Promise<boolean> {
  try {
    return (await root.inspectResourceOrNull(WAKEFLOW_CONFIG_FILE_REF, "$config")) !== null;
  } catch (error: unknown) {
    if (error instanceof RootedDirectoryError) fail("root-scope", "$root", error);
    throw error;
  }
}

async function readCurrentOrNull(
  root: RootedDirectory,
  signal: AbortSignal | undefined,
): Promise<Readonly<WakeflowConfigAuthoritySnapshot> | null> {
  try {
    return await readWakeflowConfigAuthoritySnapshot(
      root,
      signal === undefined ? undefined : { signal },
    );
  } catch (error: unknown) {
    // 读不出且配置文件不在：已经退役过（或从未有过），由调用方看退役文件。
    if (
      error instanceof WakeflowConfigAuthoritySnapshotError &&
      error.reason === "source" &&
      !(await configResourceExists(root))
    ) {
      return null;
    }
    throw error;
  }
}

async function readDetached(
  root: RootedDirectory,
  signal: AbortSignal | undefined,
): Promise<Readonly<WakeflowDetachedConfigRecord> | null> {
  return readWakeflowDetachedConfigRecord(root, signal === undefined ? undefined : { signal });
}

function mapRenameError(error: DurableResourceRenameError): never {
  if (error.reason === "destination-exists") fail("destination-exists", "$detached", error);
  if (error.reason === "root-scope" || error.reason === "parent-changed") {
    fail("root-scope", "$root", error);
  }
  if (error.reason === "commit-uncertain") fail("commit-uncertain", "$detached", error);
  fail("retirement-failure", "$config", error);
}

async function renameConfigToDetached(
  root: RootedDirectory,
  current: Readonly<WakeflowConfigAuthoritySnapshot>,
  signal: AbortSignal | undefined,
): Promise<Awaited<ReturnType<typeof renameResourceDurably>>> {
  try {
    return await renameResourceDurably(
      root,
      WAKEFLOW_CONFIG_FILE_REF,
      WAKEFLOW_DETACHED_CONFIG_FILE_REF,
      {
        expectedSourceNode: current.source.node,
        ...(signal === undefined ? {} : { signal }),
      },
    );
  } catch (error: unknown) {
    if (error instanceof OperationAbortedError) throw error;
    if (error instanceof DurableResourceRenameError) mapRenameError(error);
    fail("retirement-failure", "$config", error);
  }
}

/** 退役文件是同一个节点、同样的字节与摘要。 */
function retiredRecordMatches(
  after: Readonly<WakeflowDetachedConfigRecord>,
  expected: Sha256Digest,
  current: Readonly<WakeflowConfigAuthoritySnapshot>,
  renamed: Awaited<ReturnType<typeof renameResourceDurably>>,
): boolean {
  return (
    after.configDigest === expected &&
    after.source.digest === current.source.digest &&
    after.source.byteCount === current.source.byteCount &&
    after.source.node.deviceId === renamed.node.deviceId &&
    after.source.node.inodeId === renamed.node.inodeId
  );
}

/** 提交后读回闭合：退役文件匹配，配置文件已不在。 */
async function assertRetirementReadback(
  root: RootedDirectory,
  expected: Sha256Digest,
  current: Readonly<WakeflowConfigAuthoritySnapshot>,
  renamed: Awaited<ReturnType<typeof renameResourceDurably>>,
): Promise<Readonly<WakeflowDetachedConfigRecord>> {
  let after: Readonly<WakeflowDetachedConfigRecord> | null = null;
  try {
    after = await readDetached(root, undefined);
  } catch (cause: unknown) {
    fail("commit-uncertain", "$detached", cause);
  }
  const matches = after !== null && retiredRecordMatches(after, expected, current, renamed);
  if (after === null || !matches || (await configResourceExists(root))) {
    fail("commit-uncertain", "$detached");
  }
  return after;
}

async function retireUnderLock(
  root: RootedDirectory,
  expected: Sha256Digest,
  signal: AbortSignal | undefined,
  expectedUserId: bigint,
  markCommitted: () => void,
): Promise<Readonly<WakeflowConfigAuthorityRetirementReceipt>> {
  throwIfAborted(signal);
  const detached = await readDetached(root, signal);
  const current = await readCurrentOrNull(root, signal);
  if (current === null) {
    // 已经退役：只有带着期望摘要的退役文件在，才是"当前"；否则这里不是同一个工作区的终态。
    if (detached === null || detached.configDigest !== expected) fail("source", "$config");
    return Object.freeze({ disposition: "current", configDigest: expected, detached });
  }
  if (current.configDigest !== expected) fail("conflict", "$config");
  if (detached !== null) fail("destination-exists", "$detached");
  await assertCurrentUserWakeflowConfigAuthorityRoot(root, expectedUserId);
  throwIfAborted(signal);
  const renamed = await renameConfigToDetached(root, current, signal);
  markCommitted();
  const after = await assertRetirementReadback(root, expected, current, renamed);
  return Object.freeze({ disposition: "retired", configDigest: expected, detached: after });
}

/**
 * 锁内外的失败归类：自己的错误、替换合同的准入错误与快照读取错误原样抛（后两者只在改名之前出现），锁错误按
 * 是否已提交归为 lock 或 commit-uncertain。
 */
function mapRetirementFailure(error: unknown, committed: boolean): never {
  if (
    error instanceof WakeflowConfigAuthorityRetirementError ||
    error instanceof WakeflowConfigAuthorityReplacementError ||
    error instanceof WakeflowConfigAuthoritySnapshotError ||
    error instanceof OperationAbortedError
  )
    throw error;
  if (error instanceof KernelFileLockError) {
    fail(committed ? "commit-uncertain" : "lock", "$lock", error);
  }
  fail(committed ? "commit-uncertain" : "retirement-failure", "$config", error);
}

/**
 * 在 Config 专属短锁内把带期望摘要的配置文件改名为退役文件；已退役即幂等 current。期望摘要是
 * 调用方从预览拿到的类型化值。
 */
export async function retireWakeflowConfigAuthority(
  root: RootedDirectory,
  expected: Sha256Digest,
  options: WakeflowConfigAuthorityReplacementOptions = {},
): Promise<Readonly<WakeflowConfigAuthorityRetirementReceipt>> {
  const { signal } = options;
  let expectedUserId: bigint;
  try {
    expectedUserId = currentWakeflowConfigAuthorityUserId();
    await assertCurrentUserWakeflowConfigAuthorityRoot(root, expectedUserId);
  } catch (error: unknown) {
    mapRetirementFailure(error, false);
  }
  throwIfAborted(signal);
  let committed = false;
  try {
    return await withWorkspaceLock(
      root,
      "config-authority",
      () =>
        retireUnderLock(root, expected, signal, expectedUserId, () => {
          committed = true;
        }),
      wakeflowConfigAuthorityLockOptions(options),
    );
  } catch (error: unknown) {
    mapRetirementFailure(error, committed);
  }
}
