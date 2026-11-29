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
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import type { StableFileSource } from "../../foundation/filesystem/stable-file-read.js";
import { OperationAbortedError, throwIfAborted } from "../../foundation/node/abort-signal.js";
import { requireCurrentUserId } from "../../foundation/node/current-user.js";
import {
  inspectWakeflowSupportMemory,
  type ParsedWakeflowSupportMemoryInspectionRequest,
  WAKEFLOW_SUPPORT_MEMORY_FILE_MODE,
  type WakeflowSupportMemoryInspection,
  WakeflowSupportMemoryInspectionError,
  type WakeflowSupportMemoryInspectionRequest,
  wakeflowSupportMemoryRequestModel,
} from "./wakeflow-support-memory-inspection.js";

type SupportMemoryRequest = ReturnType<typeof wakeflowSupportMemoryPublicationRequestModel>;

/**
 * Wakeflow Workspace / Support：whole-file memory 的无锁单资源 CAS 发布 owner。
 *
 * 整文件没有 outside merge；稳定 source 与 desired bytes 已由 inspection 闭合，因此
 * 单文件原子 create/replace 本身就是并发提交边界。提交后重新执行完整 inspection，
 * 验证节点、摘要、Config/Catalog authority 与 whole-file transition 全部收敛。
 *
 * 请求、选项、回执和错误合同在本模块开头。
 */

export type WakeflowSupportMemoryPublicationRequest = Omit<
  WakeflowSupportMemoryInspectionRequest,
  "signal"
>;

export interface WakeflowSupportMemoryPublicationOptions {
  readonly signal?: AbortSignal;
}

export type WakeflowSupportMemoryPublicationEffect =
  | Readonly<DurableAtomicFileWriteResult<"created">>
  | Readonly<DurableAtomicFileReplaceResult>;

export interface WakeflowSupportMemoryPublicationReceipt {
  readonly disposition: "current" | "created" | "replaced";
  readonly effect: Readonly<WakeflowSupportMemoryPublicationEffect> | null;
  readonly inspection: Readonly<WakeflowSupportMemoryInspection>;
}

export type WakeflowSupportMemoryPublicationErrorReason =
  | "input"
  | "source-invalid"
  | "capacity"
  | "conflict"
  | "recovery-required"
  | "effect-failure"
  | "commit-uncertain";

/** Support memory 发布与恢复失败的稳定、脱敏错误。 */
class WakeflowSupportMemoryPublicationError extends ModuleError<WakeflowSupportMemoryPublicationErrorReason> {
  static override readonly code = "wakeflow-support-memory-publication";
}

const fail: Fail<WakeflowSupportMemoryPublicationErrorReason> = failWith(
  WakeflowSupportMemoryPublicationError,
);

/** 已类型化的发布请求换成执行用的形状；program 一致性与 surface 检查的失败原样穿出。 */
function wakeflowSupportMemoryPublicationRequestModel(
  value: WakeflowSupportMemoryPublicationRequest,
): Readonly<ParsedWakeflowSupportMemoryInspectionRequest> {
  return wakeflowSupportMemoryRequestModel(value, undefined);
}

function wakeflowSupportMemoryInspectionRequest(
  request: Readonly<ParsedWakeflowSupportMemoryInspectionRequest>,
  signal: AbortSignal | undefined,
): WakeflowSupportMemoryInspectionRequest {
  return Object.freeze({
    currentConfig: request.currentConfig,
    expectedCurrentConfigDigest: request.currentConfigDigest,
    desiredConfig: request.desiredConfig,
    expectedDesiredConfigDigest: request.desiredConfigDigest,
    profile: request.profile,
    expectedCatalogDigest: request.catalog.catalogDigest,
    surfaceId: request.surfaceId,
    ...(signal === undefined ? {} : { signal }),
  });
}

async function inspectCurrent(
  workspaceRoot: RootedDirectory,
  supportRoot: RootedDirectory,
  request: SupportMemoryRequest,
  signal: AbortSignal | undefined,
  afterCommit: boolean,
): Promise<Readonly<WakeflowSupportMemoryInspection>> {
  try {
    return await inspectWakeflowSupportMemory(
      workspaceRoot,
      supportRoot,
      wakeflowSupportMemoryInspectionRequest(request, signal),
    );
  } catch (error: unknown) {
    if (error instanceof OperationAbortedError) {
      // 提交之后的中止照旧是提交结果不确定。
      if (afterCommit) fail("commit-uncertain", "$resourcePath", error);
      throw error;
    }
    if (error instanceof WakeflowSupportMemoryInspectionError) {
      // 提交之后的检查失败是提交结果不确定；提交之前的原样穿出。
      if (afterCommit) fail("commit-uncertain", "$resourcePath", error);
      throw error;
    }
    fail(afterCommit ? "commit-uncertain" : "source-invalid", "$source", error);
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
  if (error.reason === "stage-recovery-required") {
    fail("recovery-required", "$resourcePath", error);
  }
  if (error.commitUncertain) fail("commit-uncertain", "$resourcePath", error);
  fail("effect-failure", "$resourcePath", error);
}

async function publishTarget(
  supportRoot: RootedDirectory,
  request: SupportMemoryRequest,
  inspection: Readonly<WakeflowSupportMemoryInspection>,
  signal: AbortSignal | undefined,
): Promise<Readonly<WakeflowSupportMemoryPublicationEffect>> {
  if (
    inspection.status !== "publication-required" ||
    inspection.transition.disposition === "current"
  ) {
    fail("source-invalid", "$target");
  }
  const target = inspection.transition;
  const resourcePath = request.profile.instructionFileName;
  try {
    if (target.disposition === "create-required") {
      if (inspection.source !== null) fail("source-invalid", "$source");
      return await createFileAtomically(supportRoot, resourcePath, target.desiredBytes, {
        mode: WAKEFLOW_SUPPORT_MEMORY_FILE_MODE,
        ...(signal === undefined ? {} : { signal }),
      });
    }
    if (inspection.source === null) fail("source-invalid", "$source");
    return await replaceFileAtomically(supportRoot, resourcePath, target.desiredBytes, {
      mode: WAKEFLOW_SUPPORT_MEMORY_FILE_MODE,
      expected: inspection.source,
      ...(signal === undefined ? {} : { signal }),
    });
  } catch (error: unknown) {
    if (
      error instanceof WakeflowSupportMemoryPublicationError ||
      error instanceof OperationAbortedError
    ) {
      throw error;
    }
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
  request: SupportMemoryRequest,
  before: Readonly<WakeflowSupportMemoryInspection>,
  effect: Readonly<WakeflowSupportMemoryPublicationEffect>,
  after: Readonly<WakeflowSupportMemoryInspection>,
): void {
  const source = after.source;
  const target = before.transition;
  if (
    before.status !== "publication-required" ||
    target.disposition === "current" ||
    source === null ||
    after.status !== "current" ||
    after.transition.sourceAuthority !== "desired" ||
    after.currentConfigDigest !== before.currentConfigDigest ||
    after.desiredConfigDigest !== before.desiredConfigDigest ||
    after.catalogDigest !== before.catalogDigest ||
    after.desiredAuthority.authorityDigest !== before.desiredAuthority.authorityDigest ||
    effect.resourcePath !== request.profile.instructionFileName ||
    effect.digest !== target.desiredDigest ||
    effect.byteCount !== target.desiredByteCount ||
    effect.node.kind !== "file" ||
    effect.node.permissionBits !== WAKEFLOW_SUPPORT_MEMORY_FILE_MODE ||
    effect.node.linkCount !== 1n ||
    effect.node.userId !== requireCurrentUserId(() => fail("source-invalid", "$source")) ||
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

/** 幂等创建或 CAS 替换一个 Wakeflow-owned Support whole-file memory。 */
export async function publishWakeflowSupportMemory(
  workspaceRoot: RootedDirectory,
  supportRoot: RootedDirectory,
  requestValue: WakeflowSupportMemoryPublicationRequest,
  { signal }: WakeflowSupportMemoryPublicationOptions = {},
): Promise<Readonly<WakeflowSupportMemoryPublicationReceipt>> {
  const request = wakeflowSupportMemoryPublicationRequestModel(requestValue);
  throwIfAborted(signal);
  const before = await inspectCurrent(workspaceRoot, supportRoot, request, signal, false);
  if (before.status === "current") {
    return Object.freeze({
      disposition: "current",
      effect: null,
      inspection: before,
    });
  }
  throwIfAborted(signal);
  const effect = await publishTarget(supportRoot, request, before, signal);
  const after = await inspectCurrent(workspaceRoot, supportRoot, request, signal, true);
  assertReadback(request, before, effect, after);
  return Object.freeze({
    disposition: effect.publication,
    effect,
    inspection: after,
  });
}
