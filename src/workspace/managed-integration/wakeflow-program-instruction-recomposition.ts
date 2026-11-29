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
  type WorkspaceLockOptions,
  withWorkspaceLock,
} from "../../kernel/workspace-locks.js";
import type { WakeflowWorkspaceHostResourceComponent } from "../workspace-host-resource-profile.js";
import {
  inspectWakeflowProgramInstruction,
  type ParsedWakeflowProgramInstructionInspectionRequest,
  WAKEFLOW_PROGRAM_INSTRUCTION_FILE_MODE,
  type WakeflowProgramInstructionInspection,
  WakeflowProgramInstructionInspectionError,
  type WakeflowProgramInstructionInspectionRequest,
  wakeflowProgramInstructionRequestModel,
} from "./wakeflow-program-instruction-inspection.js";

type ProgramInstructionRequest = Readonly<ParsedWakeflowProgramInstructionInspectionRequest>;

/**
 * Wakeflow Workspace / Managed Integration：Program Instruction 的锁内 CAS owner。
 *
 * 本模块持有工作区的 `program-instruction` 锁（ADR-0033；两个宿主共用一把）并重新执行完整只读
 * inspection。候选只能由已绑定摘要的 current/desired Config、当前 Host Profile 和 Managed Text
 * authority transition 生成；目标不存在时原子创建，目标存在时以完整 StableFileSource 执行 CAS 替换。
 *
 * 提交后重新读取并重推导 desired authority。只有节点、摘要、权限、envelope、Config
 * 摘要和 Matrix 摘要全部闭合才返回成功；不确定的提交原样报告。
 *
 * 机械准入在本模块开头：current/desired Config 请求、根目录、短锁 recipe 与有界选项。
 */

const WAKEFLOW_PROGRAM_INSTRUCTION_RECOMPOSITION_LOCK_TIMEOUT_MILLISECONDS = 10_000;

export type WakeflowProgramInstructionRecompositionRequest = Omit<
  WakeflowProgramInstructionInspectionRequest,
  "signal"
>;

export interface WakeflowProgramInstructionRecompositionOptions {
  readonly acquireTimeoutMilliseconds?: number;
  readonly retryDelayMilliseconds?: number;
  readonly signal?: AbortSignal;
}

export type WakeflowProgramInstructionRecompositionEffect =
  | Readonly<DurableAtomicFileWriteResult<"created">>
  | Readonly<DurableAtomicFileReplaceResult>;

export interface WakeflowProgramInstructionRecompositionReceipt {
  readonly disposition: "current" | "created" | "replaced";
  readonly effect: Readonly<WakeflowProgramInstructionRecompositionEffect> | null;
  readonly inspection: Readonly<WakeflowProgramInstructionInspection>;
}

export type WakeflowProgramInstructionRecompositionErrorReason =
  | "input"
  | "unsupported-platform"
  | "root-scope"
  | "root-policy"
  | "source-invalid"
  | "capacity"
  | "conflict"
  | "lock-timeout"
  | "lock-unsafe"
  | "recovery-required"
  | "effect-failure"
  | "commit-uncertain";

/** Program Instruction 重组与恢复失败的稳定、脱敏错误。 */
class WakeflowProgramInstructionRecompositionError extends ModuleError<WakeflowProgramInstructionRecompositionErrorReason> {
  static override readonly code = "wakeflow-program-instruction-recomposition";
}

const fail: Fail<WakeflowProgramInstructionRecompositionErrorReason> = failWith(
  WakeflowProgramInstructionRecompositionError,
);

/** 已类型化的重组请求换成执行用的形状；program 一致性检查的失败原样穿出。 */
function wakeflowProgramInstructionRecompositionRequestModel(
  value: WakeflowProgramInstructionRecompositionRequest,
): Readonly<ParsedWakeflowProgramInstructionInspectionRequest> {
  return wakeflowProgramInstructionRequestModel(value, undefined);
}

function currentWakeflowProgramInstructionRecompositionUserId(): bigint {
  return requireCurrentUserId(() => fail("unsupported-platform", "$root"));
}

async function assertCurrentUserWakeflowProgramInstructionRoot(
  root: RootedDirectory,
  expectedUserId: bigint,
): Promise<void> {
  try {
    const node = await root.assertCurrent("$root");
    if (node.userId !== expectedUserId) {
      fail("root-policy", "$root");
    }
  } catch (error: unknown) {
    if (error instanceof WakeflowProgramInstructionRecompositionError) {
      throw error;
    }
    if (error instanceof RootedDirectoryError) {
      fail("root-scope", "$root", error);
    }
    throw error;
  }
}

function wakeflowProgramInstructionInspectionRequest(
  request: Readonly<ParsedWakeflowProgramInstructionInspectionRequest>,
  signal: AbortSignal | undefined,
): WakeflowProgramInstructionInspectionRequest {
  return Object.freeze({
    matrix: request.matrix,
    expectedMatrixDigest: request.expectedMatrixDigest,
    profile: request.profile,
    currentConfig: request.currentConfig,
    expectedCurrentConfigDigest: request.currentConfigDigest,
    desiredConfig: request.desiredConfig,
    expectedDesiredConfigDigest: request.desiredConfigDigest,
    ...(signal === undefined ? {} : { signal }),
  });
}

function wakeflowProgramInstructionTargetRef(
  request: Readonly<ParsedWakeflowProgramInstructionInspectionRequest>,
): WakeflowWorkspaceHostResourceComponent {
  return request.profile.instructionFileName;
}

function wakeflowProgramInstructionLockOptions({
  acquireTimeoutMilliseconds = WAKEFLOW_PROGRAM_INSTRUCTION_RECOMPOSITION_LOCK_TIMEOUT_MILLISECONDS,
  retryDelayMilliseconds,
  signal,
}: WakeflowProgramInstructionRecompositionOptions): WorkspaceLockOptions {
  return {
    acquireTimeoutMilliseconds,
    ...(retryDelayMilliseconds === undefined ? {} : { retryDelayMilliseconds }),
    ...(signal === undefined ? {} : { signal }),
  };
}

/** 程序指令重组锁（ADR-0033）的失败：已经提交之后的任何失败都是提交结果不确定。 */
function mapWakeflowProgramInstructionLockError(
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

/** 提交之前的检查失败：检查错误原样上行（读字节的模块已经翻译过）；认不出的一律是来源无效。 */
function failInspectionBeforeCommit(error: unknown): never {
  if (
    error instanceof OperationAbortedError ||
    error instanceof WakeflowProgramInstructionInspectionError
  ) {
    throw error;
  }
  fail("source-invalid", "$source", error);
}

async function inspectCurrent(
  root: RootedDirectory,
  request: ProgramInstructionRequest,
  signal: AbortSignal | undefined,
  afterCommit: boolean,
): Promise<Readonly<WakeflowProgramInstructionInspection>> {
  try {
    return await inspectWakeflowProgramInstruction(
      root,
      wakeflowProgramInstructionInspectionRequest(request, afterCommit ? undefined : signal),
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
  request: ProgramInstructionRequest,
  inspection: Readonly<WakeflowProgramInstructionInspection>,
  signal: AbortSignal | undefined,
): Promise<Readonly<WakeflowProgramInstructionRecompositionEffect>> {
  const target = inspection.transition.target;
  if (inspection.status !== "recompose-required" || target === null) {
    fail("source-invalid", "$target");
  }
  const resourcePath = wakeflowProgramInstructionTargetRef(request);
  try {
    if (inspection.source === null) {
      return await createFileAtomically(root, resourcePath, target.bytes, {
        mode: WAKEFLOW_PROGRAM_INSTRUCTION_FILE_MODE,
        ...(signal === undefined ? {} : { signal }),
      });
    }
    return await replaceFileAtomically(root, resourcePath, target.bytes, {
      mode: WAKEFLOW_PROGRAM_INSTRUCTION_FILE_MODE,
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
  request: ProgramInstructionRequest,
  before: Readonly<WakeflowProgramInstructionInspection>,
  effect: Readonly<WakeflowProgramInstructionRecompositionEffect>,
  after: Readonly<WakeflowProgramInstructionInspection>,
  expectedUserId: bigint,
): void {
  const target = before.transition.target;
  const source = after.source;
  if (
    before.status !== "recompose-required" ||
    target === null ||
    source === null ||
    after.status !== "managed-current" ||
    after.transition.sourceAuthority !== "desired" ||
    after.transition.target !== null ||
    after.context.matrixDigest !== before.context.matrixDigest ||
    after.currentConfigDigest !== before.currentConfigDigest ||
    after.desiredConfigDigest !== before.desiredConfigDigest ||
    after.desiredAuthority.authorityDigest !== before.desiredAuthority.authorityDigest ||
    after.desiredAuthority.bodyDigest !== before.desiredAuthority.bodyDigest ||
    effect.resourcePath !== wakeflowProgramInstructionTargetRef(request) ||
    effect.digest !== target.digest ||
    effect.byteCount !== target.byteCount ||
    effect.node.kind !== "file" ||
    effect.node.permissionBits !== WAKEFLOW_PROGRAM_INSTRUCTION_FILE_MODE ||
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
  request: ProgramInstructionRequest,
  signal: AbortSignal | undefined,
  expectedUserId: bigint,
  markCommitted: () => void,
): Promise<Readonly<WakeflowProgramInstructionRecompositionReceipt>> {
  throwIfAborted(signal);
  await assertCurrentUserWakeflowProgramInstructionRoot(root, expectedUserId);
  const before = await inspectCurrent(root, request, signal, false);
  if (before.status !== "recompose-required") {
    return Object.freeze({
      disposition: "current",
      effect: null,
      inspection: before,
    });
  }
  await assertCurrentUserWakeflowProgramInstructionRoot(root, expectedUserId);
  throwIfAborted(signal);
  const effect = await publishTarget(root, request, before, signal);
  markCommitted();
  const after = await inspectCurrent(root, request, signal, true);
  assertReadback(request, before, effect, after, expectedUserId);
  return Object.freeze({
    disposition: effect.publication,
    effect,
    inspection: after,
  });
}

/**
 * 在程序指令锁内重推导并幂等创建或 CAS 替换 Program Instruction managed block。
 */
export async function recomposeWakeflowProgramInstruction(
  root: RootedDirectory,
  requestValue: WakeflowProgramInstructionRecompositionRequest,
  options: WakeflowProgramInstructionRecompositionOptions = {},
): Promise<Readonly<WakeflowProgramInstructionRecompositionReceipt>> {
  const { signal } = options;
  throwIfAborted(signal);
  const request = wakeflowProgramInstructionRecompositionRequestModel(requestValue);
  const expectedUserId = currentWakeflowProgramInstructionRecompositionUserId();
  await assertCurrentUserWakeflowProgramInstructionRoot(root, expectedUserId);

  let committed = false;
  try {
    return await withWorkspaceLock(
      root,
      "program-instruction",
      async () => {
        // 上一个重组程序指令的进程死在写到一半时留下的暂存，先结算再读（ADR-0033 决定 6）。
        await settleStagesOfDeadWriters(
          root,
          [wakeflowProgramInstructionTargetRef(request)],
          signal,
        );
        return recomposeUnderLock(root, request, signal, expectedUserId, () => {
          committed = true;
        });
      },
      wakeflowProgramInstructionLockOptions(options),
    );
  } catch (error: unknown) {
    if (
      error instanceof WakeflowProgramInstructionRecompositionError ||
      error instanceof WakeflowProgramInstructionInspectionError ||
      error instanceof OperationAbortedError
    ) {
      throw error;
    }
    if (error instanceof KernelFileLockError) {
      mapWakeflowProgramInstructionLockError(error, committed);
    }
    fail(committed ? "commit-uncertain" : "effect-failure", "$resourcePath", error);
  }
}
