import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import {
  createFileAtomically,
  replaceFileAtomically,
} from "../../foundation/filesystem/durable-atomic-file-write.js";
import type {
  DurableAtomicFileReplaceResult,
  DurableAtomicFileWriteResult,
} from "../../foundation/filesystem/durable-atomic-file-write-contract.js";
import { DurableAtomicFileWriteError } from "../../foundation/filesystem/durable-atomic-file-write-contract.js";
import { sameFileNodeSnapshot } from "../../foundation/filesystem/file-node-snapshot.js";
import { KernelFileLockError } from "../../foundation/filesystem/kernel-file-lock.js";
import {
  type RootedDirectory,
  RootedDirectoryError,
} from "../../foundation/filesystem/rooted-directory.js";
import type { StableFileSource } from "../../foundation/filesystem/stable-file-read.js";
import { OperationAbortedError, throwIfAborted } from "../../foundation/node/abort-signal.js";
import { requireCurrentUserId } from "../../foundation/node/current-user.js";
import {
  settleStagesOfDeadWriters,
  withWorkspaceLock,
  type WorkspaceLockOptions,
} from "../../kernel/workspace-locks.js";
import {
  inspectWakeflowWorkspaceGitignore,
  type WakeflowGitignoreInspection,
  WakeflowGitignoreInspectionError,
} from "./wakeflow-gitignore-inspection.js";
import { WAKEFLOW_GITIGNORE_REF } from "../wakeflow-managed-integration-resource-catalog.js";
import type { WakeflowWorkspaceStaticResourceMatrix } from "../wakeflow-workspace-static-resource-matrix.js";
import type { WakeflowWorkspaceHostResourceProfile } from "../workspace-host-resource-profile.js";

/**
 * Wakeflow Workspace / Managed Integration：根 `.gitignore` 的锁内精确重组 owner。
 *
 * 本模块持有工作区的 `gitignore` 锁（ADR-0033）并重新执行完整 inspection。只有 inspection 生成且已由
 * 隔离 Git worktree 验证的候选，才能按“目标不存在时原子创建”或“完整
 * StableFileSource 仍匹配时原子替换”发布。提交后再次稳定读取和运行 Git，成功回执
 * 才证明最终节点、摘要、managed envelope 与规则语义全部一致。
 *
 * 输入、错误与机械准入在本模块开头：被动数据快照、规范矩阵绑定、完整 Host Profile 集合、POSIX 根策略
 * 和锁 recipe。
 * 本 owner 不删除用户正文、不把 user-owned 满足状态改写为 managed 状态；不确定的提交原样报告。
 */

const WAKEFLOW_GITIGNORE_FILE_MODE = 0o644;
const WAKEFLOW_GITIGNORE_RECOMPOSITION_LOCK_TIMEOUT_MILLISECONDS = 10_000;

export interface WakeflowGitignoreRecompositionRequest {
  readonly matrix: Readonly<WakeflowWorkspaceStaticResourceMatrix>;
  readonly expectedMatrixDigest: Sha256Digest;
  readonly hostProfiles: readonly Readonly<WakeflowWorkspaceHostResourceProfile>[];
}

export interface WakeflowGitignoreRecompositionOptions {
  readonly acquireTimeoutMilliseconds?: number;
  readonly retryDelayMilliseconds?: number;
  readonly signal?: AbortSignal;
}

export type WakeflowGitignoreRecompositionEffect =
  | Readonly<DurableAtomicFileWriteResult<"created">>
  | Readonly<DurableAtomicFileReplaceResult>;

export interface WakeflowGitignoreRecompositionReceipt {
  readonly disposition: "current" | "created" | "replaced";
  readonly effect: Readonly<WakeflowGitignoreRecompositionEffect> | null;
  readonly inspection: Readonly<WakeflowGitignoreInspection>;
}

export type WakeflowGitignoreRecompositionErrorReason =
  | "input"
  | "unsupported-platform"
  | "root-scope"
  | "root-policy"
  | "source-invalid"
  | "observation-failure"
  | "capacity"
  | "conflict"
  | "lock-timeout"
  | "lock-unsafe"
  | "recovery-required"
  | "effect-failure"
  | "commit-uncertain";

/** Gitignore 重组与恢复失败的稳定、脱敏错误。 */
class WakeflowGitignoreRecompositionError extends ModuleError<WakeflowGitignoreRecompositionErrorReason> {
  static override readonly code = "wakeflow-gitignore-recomposition";
}

const fail: Fail<WakeflowGitignoreRecompositionErrorReason> = failWith(
  WakeflowGitignoreRecompositionError,
);

function currentWakeflowGitignoreRecompositionUserId(): bigint {
  return requireCurrentUserId(() => fail("unsupported-platform", "$root"));
}

async function assertCurrentUserWakeflowGitignoreRecompositionRoot(
  root: RootedDirectory,
  expectedUserId: bigint,
): Promise<void> {
  try {
    const node = await root.assertCurrent("$root");
    if (node.userId !== expectedUserId) {
      fail("root-policy", "$root");
    }
  } catch (error: unknown) {
    if (error instanceof WakeflowGitignoreRecompositionError) throw error;
    if (error instanceof RootedDirectoryError) {
      fail("root-scope", "$root", error);
    }
    throw error;
  }
}

function wakeflowGitignoreInspectionRequest(
  request: Readonly<WakeflowGitignoreRecompositionRequest>,
  signal: AbortSignal | undefined,
) {
  return Object.freeze({
    matrix: request.matrix,
    expectedMatrixDigest: request.expectedMatrixDigest,
    hostProfiles: request.hostProfiles,
    ...(signal === undefined ? {} : { signal }),
  });
}

function wakeflowGitignoreRecompositionLockOptions({
  acquireTimeoutMilliseconds = WAKEFLOW_GITIGNORE_RECOMPOSITION_LOCK_TIMEOUT_MILLISECONDS,
  retryDelayMilliseconds,
  signal,
}: WakeflowGitignoreRecompositionOptions): WorkspaceLockOptions {
  return {
    acquireTimeoutMilliseconds,
    ...(retryDelayMilliseconds === undefined ? {} : { retryDelayMilliseconds }),
    ...(signal === undefined ? {} : { signal }),
  };
}

/** `.gitignore` 重组锁（ADR-0033）的失败：已经提交之后的任何失败都是提交结果不确定。 */
function mapWakeflowGitignoreRecompositionLockError(
  error: KernelFileLockError,
  committed: boolean,
): never {
  if (committed) {
    fail("commit-uncertain", "$resourcePath", error);
  }
  if (error.reason === "input") {
    fail("input", error.path, error);
  }
  if (error.reason === "timeout") {
    fail("lock-timeout", "$lock", error);
  }
  fail("lock-unsafe", "$lock", error);
}

/** 提交之前的检查失败：检查错误原样上行（读字节的模块已经翻译过）；不是检查错误的一律算观察失败。 */
function failInspectionBeforeCommit(error: unknown): never {
  if (error instanceof OperationAbortedError || error instanceof WakeflowGitignoreInspectionError) {
    throw error;
  }
  fail("observation-failure", "$git", error);
}

async function inspectCurrent(
  root: RootedDirectory,
  request: Readonly<WakeflowGitignoreRecompositionRequest>,
  signal: AbortSignal | undefined,
  afterCommit: boolean,
): Promise<Readonly<WakeflowGitignoreInspection>> {
  try {
    return await inspectWakeflowWorkspaceGitignore(
      root,
      wakeflowGitignoreInspectionRequest(request, afterCommit ? undefined : signal),
    );
  } catch (error: unknown) {
    if (afterCommit) fail("commit-uncertain", "$resourcePath", error);
    failInspectionBeforeCommit(error);
  }
}

function mapAtomicError(error: DurableAtomicFileWriteError): never {
  if (error.reason === "input") fail("input", error.path, error);
  if (error.reason === "capacity") fail("capacity", "$target", error);
  if (
    error.reason === "target-exists" ||
    error.reason === "expectation-changed" ||
    error.reason === "expectation-read-failure"
  ) {
    fail("conflict", "$source", error);
  }
  if (error.reason === "root-scope" || error.reason === "parent-changed") {
    fail("root-scope", "$root", error);
  }
  if (error.reason === "stage-recovery-required") {
    fail("recovery-required", "$resourcePath", error);
  }
  if (error.commitUncertain) fail("commit-uncertain", "$resourcePath", error);
  fail("effect-failure", "$resourcePath", error);
}

async function publishTarget(
  root: RootedDirectory,
  inspection: Readonly<WakeflowGitignoreInspection>,
  signal: AbortSignal | undefined,
): Promise<Readonly<WakeflowGitignoreRecompositionEffect>> {
  const target = inspection.target;
  if (
    inspection.status !== "recompose-required" ||
    target === null ||
    inspection.targetGitRuleChecks === null ||
    inspection.targetGitRuleChecks.some((entry) => !entry.ignored)
  ) {
    fail("source-invalid", "$target");
  }
  try {
    if (inspection.source === null) {
      return await createFileAtomically(root, WAKEFLOW_GITIGNORE_REF, target.bytes, {
        mode: WAKEFLOW_GITIGNORE_FILE_MODE,
        ...(signal === undefined ? {} : { signal }),
      });
    }
    return await replaceFileAtomically(root, WAKEFLOW_GITIGNORE_REF, target.bytes, {
      mode: WAKEFLOW_GITIGNORE_FILE_MODE,
      expected: inspection.source,
      ...(signal === undefined ? {} : { signal }),
    });
  } catch (error: unknown) {
    if (error instanceof OperationAbortedError) throw error;
    if (error instanceof DurableAtomicFileWriteError) mapAtomicError(error);
    fail("effect-failure", "$resourcePath", error);
  }
}

function sameSource(left: Readonly<StableFileSource>, right: Readonly<StableFileSource>): boolean {
  return (
    left.resourcePath === right.resourcePath &&
    left.byteCount === right.byteCount &&
    left.digest === right.digest &&
    sameFileNodeSnapshot(left.node, right.node)
  );
}

function assertReadback(
  before: Readonly<WakeflowGitignoreInspection>,
  effect: Readonly<WakeflowGitignoreRecompositionEffect>,
  after: Readonly<WakeflowGitignoreInspection>,
  expectedUserId: bigint,
): void {
  const target = before.target;
  const source = after.source;
  if (
    before.status !== "recompose-required" ||
    target === null ||
    before.targetGitRuleChecks === null ||
    before.targetGitRuleChecks.some((entry) => !entry.ignored) ||
    source === null ||
    after.status !== "managed-current" ||
    after.target !== null ||
    after.targetGitRuleChecks !== null ||
    after.gitRuleChecks.some((entry) => !entry.ignored) ||
    after.envelope.kind !== "managed" ||
    after.context.matrixDigest !== before.context.matrixDigest ||
    after.authority.authorityDigest !== before.authority.authorityDigest ||
    after.authority.bodyDigest !== before.authority.bodyDigest ||
    effect.resourcePath !== WAKEFLOW_GITIGNORE_REF ||
    effect.digest !== target.digest ||
    effect.byteCount !== target.byteCount ||
    effect.node.kind !== "file" ||
    effect.node.permissionBits !== WAKEFLOW_GITIGNORE_FILE_MODE ||
    effect.node.linkCount !== 1n ||
    effect.node.userId !== expectedUserId ||
    source.resourcePath !== effect.resourcePath ||
    source.digest !== effect.digest ||
    source.byteCount !== effect.byteCount ||
    !sameFileNodeSnapshot(source.node, effect.node)
  ) {
    fail("commit-uncertain", "$resourcePath");
  }
  if (effect.publication === "created") {
    if (before.source !== null) fail("commit-uncertain", "$resourcePath");
  } else if (before.source === null || !sameSource(effect.previous, before.source)) {
    fail("commit-uncertain", "$resourcePath");
  }
}

async function recomposeUnderLock(
  root: RootedDirectory,
  request: Readonly<WakeflowGitignoreRecompositionRequest>,
  signal: AbortSignal | undefined,
  expectedUserId: bigint,
  markCommitted: () => void,
): Promise<Readonly<WakeflowGitignoreRecompositionReceipt>> {
  throwIfAborted(signal);
  await assertCurrentUserWakeflowGitignoreRecompositionRoot(root, expectedUserId);
  const before = await inspectCurrent(root, request, signal, false);
  if (before.status !== "recompose-required") {
    return Object.freeze({
      disposition: "current",
      effect: null,
      inspection: before,
    });
  }
  await assertCurrentUserWakeflowGitignoreRecompositionRoot(root, expectedUserId);
  throwIfAborted(signal);
  const effect = await publishTarget(root, before, signal);
  markCommitted();
  const after = await inspectCurrent(root, request, signal, true);
  assertReadback(before, effect, after, expectedUserId);
  return Object.freeze({
    disposition: effect.publication,
    effect,
    inspection: after,
  });
}

/**
 * 在 Gitignore 专属短锁内重推导当前目标，并执行幂等 current、原子创建或 CAS 替换。
 */
export async function recomposeWakeflowWorkspaceGitignore(
  root: RootedDirectory,
  request: WakeflowGitignoreRecompositionRequest,
  options: WakeflowGitignoreRecompositionOptions = {},
): Promise<Readonly<WakeflowGitignoreRecompositionReceipt>> {
  const { signal } = options;
  throwIfAborted(signal);
  const expectedUserId = currentWakeflowGitignoreRecompositionUserId();
  await assertCurrentUserWakeflowGitignoreRecompositionRoot(root, expectedUserId);

  let committed = false;
  try {
    return await withWorkspaceLock(
      root,
      "gitignore",
      async () => {
        // 上一个重组 `.gitignore` 的进程死在写到一半时留下的暂存，先结算再读（ADR-0033 决定 6）。
        await settleStagesOfDeadWriters(root, [WAKEFLOW_GITIGNORE_REF], signal);
        return recomposeUnderLock(root, request, signal, expectedUserId, () => {
          committed = true;
        });
      },
      wakeflowGitignoreRecompositionLockOptions(options),
    );
  } catch (error: unknown) {
    if (
      error instanceof WakeflowGitignoreRecompositionError ||
      error instanceof WakeflowGitignoreInspectionError ||
      error instanceof OperationAbortedError
    )
      throw error;
    if (error instanceof KernelFileLockError) {
      mapWakeflowGitignoreRecompositionLockError(error, committed);
    }
    fail(committed ? "commit-uncertain" : "effect-failure", "$resourcePath", error);
  }
}
