import {
  computeWakeflowConfigDigest,
  type WakeflowConfigModel,
} from "../../configuration/wakeflow-config.js";
import {
  readWakeflowConfigAuthoritySnapshot,
  readWakeflowDetachedConfigRecord,
  type WakeflowConfigAuthoritySnapshot,
  WakeflowConfigAuthoritySnapshotError,
  type WakeflowDetachedConfigRecord,
} from "../../configuration/wakeflow-config-authority-snapshot.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import { ModuleError } from "../../foundation/error/module-error.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import type { UuidV4Factory } from "../../foundation/identity/uuid-v4.js";
import { OperationAbortedError, throwIfAborted } from "../../foundation/node/abort-signal.js";
import { WakeflowError } from "../../kernel/error.js";
import { settleStagesOfDeadWritersStrictly } from "../../kernel/workspace-locks.js";
import { createWakeflowWorkspaceStaticResourceMatrix } from "../wakeflow-workspace-static-resource-matrix.js";
import {
  assertWakeflowHostMaintenanceContributionCapability,
  type WakeflowHostMaintenanceCapability,
  WakeflowHostMaintenanceCapabilityError,
} from "./wakeflow-host-maintenance-capability.js";
import {
  createWakeflowMaintenanceExecutionIntent,
  reconstructWakeflowMaintenanceExecutionFromIntent,
} from "./wakeflow-maintenance-execution-intent.js";
import {
  assertWakeflowMaintenanceExecutionIntentCapacity,
  assertWakeflowMaintenanceIntentIsOnlyTransaction,
  checkpointWakeflowMaintenanceExecutionIntent,
  peekWakeflowMaintenanceIntentWriter,
  publishWakeflowMaintenanceExecutionIntent,
  readWakeflowMaintenanceExecutionIntent,
  readWakeflowMaintenanceExecutionIntentOrNull,
  retireWakeflowMaintenanceExecutionIntent,
  type WakeflowMaintenanceExecutionIntentSource,
  WakeflowMaintenanceExecutionIntentStoreError,
} from "./wakeflow-maintenance-execution-intent-store.js";
import type {
  WakeflowMaintenanceExecutionPlan,
  WakeflowMaintenanceExecutionStep,
} from "./wakeflow-maintenance-execution-plan.js";
import {
  previewWakeflowMaintenanceExecution,
  WakeflowMaintenanceExecutionPreviewError,
} from "./wakeflow-maintenance-execution-preview.js";
import {
  type WakeflowMaintenanceGateContext,
  WakeflowMaintenanceGateError,
  withExistingWakeflowMaintenanceGate,
  withWakeflowMaintenanceGate,
} from "./wakeflow-maintenance-gate.js";
import {
  createWakeflowMaintenanceOperationId,
  type WakeflowMaintenanceOperationId,
  wakeflowMaintenanceIntentRef,
} from "./wakeflow-maintenance-operation-id.js";
import type { WakeflowArtifactWriterStamp } from "../../kernel/wakeflow-artifact-identity.js";
import {
  isWakeflowDetachAction,
  WakeflowStaticMaterializationPreviewError,
  type WakeflowStaticMaterializationPreviewRequest,
  wakeflowStaticMaterializationActionUsesCurrentConfig,
} from "./wakeflow-static-materialization-preview-contract.js";
import { executeWakeflowStaticMaterializationStep } from "./wakeflow-static-materialization-step-executor.js";
import { WakeflowWorkspaceCoreLayoutInspectionError } from "./wakeflow-workspace-core-layout-inspection.js";

/**
 * Wakeflow Workspace / Maintenance：唯一 maintenance execution transaction。
 *
 * Normal execution 在gate前及取得exact gate后各重推一次完整聚合计划；gate内只存在
 * 一份 intent，每做完一步把它的 `completedSteps` 加一。shared step 使用闭合 dispatcher，
 * host step 只能交给与计划身份一致的单个 capability。Recovery 消费 exact plan，不根据
 * 已受影响的宿主文件重建 source operation：从计数指着的那一步接着做，并把那一步当作"可能
 * 只做了一半"来重做（步骤自己接受这个标记）。
 *
 * 1.4 第 5 段 5a 的 C 行（ADR-0031）：此前"做到哪了"记在另一个文件（检查点日志）里，每一步之前
 * 先记"要动它"、之后再记"做完了"，并与意图按摘要和文件节点互相印证。现在只有一个文件、每步之后
 * 记一次；少掉的是"下一步还没开始、目标却已经变了"与"下一步做了一半"的区分。
 */

export interface WakeflowMaintenanceExecutionTransactionOptions {
  readonly acquireTimeoutMilliseconds?: number;
  readonly retryDelayMilliseconds?: number;
  readonly signal?: AbortSignal;
  readonly uuidFactory?: UuidV4Factory;
  /**
   * 写者戳：本进程制品身份的发布版本与 manifest 摘要，由组合根注入，盖在本次事务写出的
   * intent 上。省略或 `null` 即不盖戳（测试构建没有 manifest）。
   */
  readonly writer?: Readonly<WakeflowArtifactWriterStamp> | null;
}

export interface WakeflowMaintenanceExecutionStepReceipt {
  readonly stepId: string;
  readonly boundary: WakeflowMaintenanceExecutionStep["boundary"];
  readonly disposition: "current" | "created" | "updated";
  readonly observationDigest: Sha256Digest;
}

interface WakeflowMaintenanceExecutionTransactionReceiptBase {
  readonly planDigest: WakeflowMaintenanceExecutionPlan["planDigest"];
  readonly stepReceipts: readonly Readonly<WakeflowMaintenanceExecutionStepReceipt>[];
}

export interface WakeflowMaintenanceExecutionNoOpReceipt
  extends WakeflowMaintenanceExecutionTransactionReceiptBase {
  readonly status: "no-op";
  readonly operationId: null;
  readonly stepReceipts: readonly [];
}

export interface WakeflowMaintenanceExecutionCompletedReceipt
  extends WakeflowMaintenanceExecutionTransactionReceiptBase {
  readonly status: "completed";
  readonly operationId: WakeflowMaintenanceOperationId;
}

export interface WakeflowMaintenanceExecutionRecoveredReceipt
  extends WakeflowMaintenanceExecutionTransactionReceiptBase {
  readonly status: "recovered";
  readonly operationId: WakeflowMaintenanceOperationId;
  /**
   * 被恢复的那次维护的请求，由意图重建（不带取消信号）：调用方用它推导做完的那次操作本该给出的结果
   * （L01 F8）。只在进程里，不写回意图。
   */
  readonly request: Readonly<WakeflowStaticMaterializationPreviewRequest>;
}

export type WakeflowMaintenanceExecutionTransactionReceipt =
  | WakeflowMaintenanceExecutionNoOpReceipt
  | WakeflowMaintenanceExecutionCompletedReceipt
  | WakeflowMaintenanceExecutionRecoveredReceipt;

export type WakeflowMaintenanceExecutionTransactionErrorReason =
  | "input"
  | "plan-blocked"
  | "plan-stale"
  | "source-config"
  | "capability"
  | "gate"
  | "gate-failure"
  | "intent"
  | "transaction"
  | "step"
  | "terminal-closure"
  | "aborted"
  | "recovery-required"
  | "artifact-mismatch";

/** 聚合 maintenance transaction 失败的稳定、脱敏错误。 */
export class WakeflowMaintenanceExecutionTransactionError extends ModuleError<WakeflowMaintenanceExecutionTransactionErrorReason> {
  static override readonly code = "wakeflow-maintenance-execution-transaction";
  readonly operationId: WakeflowMaintenanceOperationId | null;
  /** `artifact-mismatch` 时写下被中断事务的那一版制品；其余原因为 null。 */
  readonly writerVersion: string | null;

  constructor(
    reason: WakeflowMaintenanceExecutionTransactionErrorReason,
    path: string,
    operationId: WakeflowMaintenanceOperationId | null,
    writerVersion: string | null = null,
    options?: ErrorOptions,
  ) {
    super(reason, path, options);
    this.operationId = operationId;
    this.writerVersion = writerVersion;
  }
}

function fail(
  reason: WakeflowMaintenanceExecutionTransactionErrorReason,
  path: string,
  operationId: WakeflowMaintenanceOperationId | null = null,
  cause?: unknown,
): never {
  throw new WakeflowMaintenanceExecutionTransactionError(
    reason,
    path,
    operationId,
    null,
    cause === undefined ? undefined : { cause },
  );
}

/**
 * 被中断的事务是另一版制品写下的，而本构建读不了它的意图、或按它重算不出同一份计划（open-items B8）：
 * 说出那一版，让用户用它去恢复。写者戳相同（或两边都没有戳）时不是这种情况，照原来的原因失败。
 */
function failIfWrittenByAnotherArtifact(
  written: Readonly<WakeflowArtifactWriterStamp> | null,
  running: Readonly<WakeflowArtifactWriterStamp> | null,
  operationId: WakeflowMaintenanceOperationId,
  cause?: unknown,
): void {
  if (written === null || written.manifestDigest === running?.manifestDigest) return;
  throw new WakeflowMaintenanceExecutionTransactionError(
    "artifact-mismatch",
    "$intent",
    operationId,
    written.version,
    cause === undefined ? undefined : { cause },
  );
}

/** 事务登记之后的中止带上操作标识：Agent 只凭它调用 recover，所以这里不让中止原样穿出。 */
function assertNotAborted(
  signal: AbortSignal | undefined,
  operationId: WakeflowMaintenanceOperationId,
): void {
  if (signal?.aborted === true) fail("aborted", "$signal", operationId);
}

function effectiveSignal(
  requestSignal: AbortSignal | undefined,
  optionSignal: AbortSignal | undefined,
): AbortSignal | undefined {
  if (requestSignal !== undefined && optionSignal !== undefined && requestSignal !== optionSignal) {
    fail("input", "$options.signal");
  }
  return optionSignal ?? requestSignal;
}

/** 请求换上本次执行的取消信号。 */
function requestWithSignal(
  request: Readonly<WakeflowStaticMaterializationPreviewRequest>,
  signal: AbortSignal | undefined,
): Readonly<WakeflowStaticMaterializationPreviewRequest> {
  return Object.freeze({
    action: request.action,
    desiredConfig: request.desiredConfig,
    currentHostProfile: request.currentHostProfile,
    hostProfiles: request.hostProfiles,
    ...(signal === undefined ? {} : { signal }),
  });
}

async function currentConfigSnapshot(
  root: RootedDirectory,
  signal?: AbortSignal,
  operationId: WakeflowMaintenanceOperationId | null = null,
): Promise<Readonly<WakeflowConfigAuthoritySnapshot> | null> {
  try {
    return await readWakeflowConfigAuthoritySnapshot(
      root,
      signal === undefined ? undefined : { signal },
    );
  } catch (error: unknown) {
    if (error instanceof WakeflowConfigAuthoritySnapshotError && error.reason === "source") {
      return null;
    }
    if (error instanceof WakeflowConfigAuthoritySnapshotError) {
      fail("source-config", "$config", operationId, error);
    }
    throw error;
  }
}

function parseCapability(
  plan: Readonly<WakeflowMaintenanceExecutionPlan>,
  value: Readonly<WakeflowHostMaintenanceCapability> | undefined,
): Readonly<WakeflowHostMaintenanceCapability> | undefined {
  if (plan.hostContribution === null) {
    if (value !== undefined) fail("capability", "$capability");
    return undefined;
  }
  if (value === undefined) fail("capability", "$capability");
  try {
    assertWakeflowHostMaintenanceContributionCapability(value, plan.hostContribution);
  } catch (error: unknown) {
    if (error instanceof WakeflowHostMaintenanceCapabilityError) {
      fail("capability", error.path, null, error);
    }
    throw error;
  }
  return value;
}

function assertRequestMatchesPlan(
  plan: Readonly<WakeflowMaintenanceExecutionPlan>,
  request: Readonly<WakeflowStaticMaterializationPreviewRequest>,
): void {
  if (
    request.action !== plan.sharedPreview.action ||
    request.currentHostProfile.hostId !== plan.hostId ||
    createWakeflowWorkspaceStaticResourceMatrix(request.currentHostProfile).matrixDigest !==
      plan.sharedPreview.matrixDigest
  ) {
    fail("input", "$request");
  }
}

/** 退役配置记录（ADR-0024 终态）：不在为 null；读不出即源 Config 不可信。 */
async function detachedConfigRecord(
  root: RootedDirectory,
  signal: AbortSignal | undefined,
  operationId: WakeflowMaintenanceOperationId | null,
): Promise<Readonly<WakeflowDetachedConfigRecord> | null> {
  try {
    return await readWakeflowDetachedConfigRecord(
      root,
      signal === undefined ? undefined : { signal },
    );
  } catch (error: unknown) {
    if (error instanceof WakeflowConfigAuthoritySnapshotError) {
      fail("source-config", "$detached", operationId, error);
    }
    throw error;
  }
}

/**
 * 终态核对：publish-config 之后配置文件带期望摘要；detach-workspace 的 retire-config 之后配置文件
 * 不在而退役文件带同一摘要（ADR-0024）。
 */
async function assertTerminalConfig(
  root: RootedDirectory,
  plan: Readonly<WakeflowMaintenanceExecutionPlan>,
  operationId: WakeflowMaintenanceOperationId,
): Promise<void> {
  const expected = plan.sharedPreview.desiredConfigDigest;
  if (expected === null) fail("terminal-closure", "$config", operationId);
  const current = await currentConfigSnapshot(root, undefined, operationId);
  if (plan.sharedPreview.action === "detach-workspace") {
    const retired = await detachedConfigRecord(root, undefined, operationId);
    if (current !== null || retired?.configDigest !== expected) {
      fail("terminal-closure", "$config", operationId);
    }
    return;
  }
  if (current?.configDigest !== expected) {
    fail("terminal-closure", "$config", operationId);
  }
}

/**
 * 宿主操作拿到的 Config：退出路径一律是当前 Config——要清理的就是它声明的托管面（ADR-0024）；
 * reconcile 也是当前 Config；fresh 与 reconfigure 是期望 Config。
 */
function hostConfigForExecution(
  request: Readonly<WakeflowStaticMaterializationPreviewRequest>,
  sourceConfig: WakeflowConfigModel | null,
  operationId: WakeflowMaintenanceOperationId,
): WakeflowConfigModel {
  const config =
    isWakeflowDetachAction(request.action) ||
    wakeflowStaticMaterializationActionUsesCurrentConfig(request.action)
      ? sourceConfig
      : request.desiredConfig;
  if (config === null) fail("source-config", "$config", operationId);
  return config;
}

function receipt(
  step: Readonly<WakeflowMaintenanceExecutionStep>,
  disposition: WakeflowMaintenanceExecutionStepReceipt["disposition"],
  observationDigest: Sha256Digest,
): Readonly<WakeflowMaintenanceExecutionStepReceipt> {
  return Object.freeze({
    stepId: step.stepId,
    boundary: step.boundary,
    disposition,
    observationDigest,
  });
}

async function executeStep(
  root: RootedDirectory,
  context: Readonly<WakeflowMaintenanceGateContext>,
  plan: Readonly<WakeflowMaintenanceExecutionPlan>,
  request: Readonly<WakeflowStaticMaterializationPreviewRequest>,
  sourceConfig: WakeflowConfigModel | null,
  capability: Readonly<WakeflowHostMaintenanceCapability> | undefined,
  stepId: string,
  recoveringAffectedOperation: boolean,
  signal: AbortSignal | undefined,
): Promise<Readonly<WakeflowMaintenanceExecutionStepReceipt>> {
  const step = plan.steps.find((entry) => entry.stepId === stepId);
  if (step === undefined) fail("step", `$step:${stepId}`, context.operationId);
  if (step.boundary === "shared-static") {
    try {
      const executed = await executeWakeflowStaticMaterializationStep(
        root,
        context,
        plan.sharedPreview,
        request,
        stepId,
        {
          sourceConfig,
          recoveringAffectedStep: recoveringAffectedOperation,
          ...(signal === undefined ? {} : { signal }),
        },
      );
      return receipt(step, executed.disposition, executed.observationDigest);
    } catch (error: unknown) {
      if (error instanceof OperationAbortedError) {
        fail("aborted", "$signal", context.operationId, error);
      }
      // 步骤里的任何模块失败（以及步骤内 owner 抛出的公共错误）都是这一步失败，带上恢复要用的操作标识。
      if (error instanceof ModuleError || error instanceof WakeflowError) {
        fail("step", `$step:${stepId}`, context.operationId, error);
      }
      throw error;
    }
  }
  if (capability === undefined) {
    fail("capability", "$capability", context.operationId);
  }
  const operation = plan.hostContribution?.operations.find(
    (entry) => entry.operationId === step.operationId,
  );
  if (
    operation === undefined ||
    operation.payloadDigest !== step.payloadDigest ||
    operation.targetDigest !== step.targetDigest
  ) {
    fail("step", `$step:${stepId}`, context.operationId);
  }
  try {
    const executed = await capability.executeOperation(root, context, {
      config: hostConfigForExecution(request, sourceConfig, context.operationId),
      profile: request.currentHostProfile,
      operation,
      recoveringAffectedOperation,
      ...(signal === undefined ? {} : { signal }),
    });
    if (
      executed.operationId !== operation.operationId ||
      executed.observationDigest !== operation.targetDigest
    ) {
      fail("step", `$step:${stepId}`, context.operationId);
    }
    return receipt(step, executed.disposition, executed.observationDigest);
  } catch (error: unknown) {
    if (error instanceof WakeflowMaintenanceExecutionTransactionError) {
      throw error;
    }
    assertNotAborted(signal, context.operationId);
    fail("step", `$step:${stepId}`, context.operationId, error);
  }
}

/**
 * 从意图的计数接着把步骤做完：做一步、记一次。`recovery` 时计数指着的那一步可能已经开始，按
 * "可能只做了一半"重做；其后的步骤照常。
 */
async function advanceIntent(
  root: RootedDirectory,
  context: Readonly<WakeflowMaintenanceGateContext>,
  sourceValue: Readonly<WakeflowMaintenanceExecutionIntentSource>,
  plan: Readonly<WakeflowMaintenanceExecutionPlan>,
  request: Readonly<WakeflowStaticMaterializationPreviewRequest>,
  sourceConfig: WakeflowConfigModel | null,
  capability: Readonly<WakeflowHostMaintenanceCapability> | undefined,
  recovery: boolean,
  signal: AbortSignal | undefined,
) {
  let source = sourceValue;
  const receipts: Readonly<WakeflowMaintenanceExecutionStepReceipt>[] = [];
  let replayingAffected = recovery;
  while (source.intent.completedSteps < plan.steps.length) {
    assertNotAborted(signal, context.operationId);
    const stepId = plan.steps[source.intent.completedSteps]?.stepId;
    if (stepId === undefined) fail("intent", "$intent", context.operationId);
    receipts.push(
      await executeStep(
        root,
        context,
        plan,
        request,
        sourceConfig,
        capability,
        stepId,
        replayingAffected,
        signal,
      ),
    );
    source = await checkpointWakeflowMaintenanceExecutionIntent(root, context, source);
    replayingAffected = false;
  }
  // 最后一步记下之后、收尾之前仍然认一次取消：与此前在"记为终态"之前认取消的位置相同，留下的是
  // 一份全部做完的 intent，由恢复退役。
  assertNotAborted(signal, context.operationId);
  return Object.freeze({
    terminalSource: source,
    receipts: Object.freeze(receipts),
  });
}

function gateOptions(
  {
    acquireTimeoutMilliseconds,
    retryDelayMilliseconds,
  }: WakeflowMaintenanceExecutionTransactionOptions,
  signal: AbortSignal | undefined,
) {
  return {
    ...(acquireTimeoutMilliseconds === undefined ? {} : { acquireTimeoutMilliseconds }),
    ...(retryDelayMilliseconds === undefined ? {} : { retryDelayMilliseconds }),
    ...(signal === undefined ? {} : { signal }),
  };
}

function mapGateError(
  error: WakeflowMaintenanceGateError | WakeflowWorkspaceCoreLayoutInspectionError,
  operationId: WakeflowMaintenanceOperationId,
  persistentTransaction: boolean = false,
): never {
  const exposedOperationId = persistentTransaction ? operationId : null;
  if (error.reason === "stale-preview") {
    fail("plan-stale", "$plan", null, error);
  }
  if (error.reason === "recovery-required") {
    fail("recovery-required", "$gate", exposedOperationId, error);
  }
  // 只有门被占（等到超时）与门内重读核心布局时输给并发写者是重试能赢的争用；别的（锁文件不安全、卷不支持
  // 咨询锁、自举写不成、布局读不出）是环境的失败（L24）。
  if (error.reason === "busy" || error.reason === "source-changed") {
    fail("gate", "$gate", exposedOperationId, error);
  }
  fail("gate-failure", "$gate", exposedOperationId, error);
}

/**
 * 门前与门内重推计划的失败都答 `plan-stale`（重新预览）：聚合预览自己的失败，与它原样穿出的共享预览失败、
 * 门内重推时门上下文失效（L23 之前这两种由聚合预览包成 `shared-preview`，这里的回答不变）。
 */
function isRederivationFailure(error: unknown): boolean {
  return (
    error instanceof WakeflowMaintenanceExecutionPreviewError ||
    error instanceof WakeflowStaticMaterializationPreviewError ||
    error instanceof WakeflowMaintenanceGateError
  );
}

function intentStoreFailureReason(
  error: WakeflowMaintenanceExecutionIntentStoreError,
): "intent" | "recovery-required" | "transaction" {
  if (error.reason === "transactions-shape") return "transaction";
  return error.reason === "commit-uncertain" || error.reason === "recovery-required"
    ? "recovery-required"
    : "intent";
}

/**
 * 执行一份重新验证后的聚合维护计划。计划与请求是类型化的（能力层由同一请求预览得到计划）；两者的
 * 关系、请求与选项里的取消信号的关系在这里核对，计划在门前与门内各重推一次。
 */
export async function executeWakeflowMaintenanceExecutionTransaction(
  root: RootedDirectory,
  plan: Readonly<WakeflowMaintenanceExecutionPlan>,
  requestValue: Readonly<WakeflowStaticMaterializationPreviewRequest>,
  capabilityValue?: Readonly<WakeflowHostMaintenanceCapability>,
  options: WakeflowMaintenanceExecutionTransactionOptions = {},
): Promise<Readonly<WakeflowMaintenanceExecutionTransactionReceipt>> {
  const { uuidFactory, writer = null } = options;
  const signal = effectiveSignal(requestValue.signal, options.signal);
  throwIfAborted(signal);
  const request = requestWithSignal(requestValue, signal);
  assertRequestMatchesPlan(plan, request);
  if (plan.status !== "ready") fail("plan-blocked", "$plan");
  const capability = parseCapability(plan, capabilityValue);
  let rederived: Awaited<ReturnType<typeof previewWakeflowMaintenanceExecution>>;
  try {
    rederived = await previewWakeflowMaintenanceExecution(root, request, capability);
  } catch (error: unknown) {
    if (isRederivationFailure(error)) fail("plan-stale", "$plan", null, error);
    throw error;
  }
  if (rederived.planDigest !== plan.planDigest) {
    fail("plan-stale", "$plan.planDigest");
  }
  if (plan.steps.length === 0) {
    return Object.freeze({
      status: "no-op",
      operationId: null,
      planDigest: plan.planDigest,
      stepReceipts: [] as const,
    });
  }
  const current = await currentConfigSnapshot(root, signal);
  const desiredConfig = wakeflowStaticMaterializationActionUsesCurrentConfig(request.action)
    ? (current?.model ?? null)
    : request.desiredConfig;
  if (
    desiredConfig === null ||
    computeWakeflowConfigDigest(desiredConfig) !== plan.sharedPreview.desiredConfigDigest
  ) {
    fail("source-config", "$config");
  }
  const operationId = createWakeflowMaintenanceOperationId(uuidFactory);
  let intent: ReturnType<typeof createWakeflowMaintenanceExecutionIntent>;
  try {
    intent = createWakeflowMaintenanceExecutionIntent(
      operationId,
      plan,
      request,
      desiredConfig,
      writer,
    );
    assertWakeflowMaintenanceExecutionIntentCapacity(intent);
  } catch (error: unknown) {
    if (error instanceof ModuleError) fail("intent", "$intent", null, error);
    throw error;
  }
  const reconstructed = reconstructWakeflowMaintenanceExecutionFromIntent(intent);
  const intentPlan = reconstructed.plan;
  const intentRequest = requestWithSignal(reconstructed.request, signal);
  try {
    return await withWakeflowMaintenanceGate(
      root,
      {
        expectedCoreLayoutInspectionDigest: plan.sharedPreview.coreLayoutInspectionDigest,
        operationId,
        bootstrap: request.action === "fresh-initialize" ? "fresh" : "repair",
        ...gateOptions(options, signal),
      },
      async (context) => {
        let lockedPlan: Awaited<ReturnType<typeof previewWakeflowMaintenanceExecution>>;
        try {
          lockedPlan = await previewWakeflowMaintenanceExecution(
            root,
            request,
            capability,
            context,
          );
        } catch (error: unknown) {
          if (isRederivationFailure(error)) fail("plan-stale", "$plan", null, error);
          throw error;
        }
        if (lockedPlan.planDigest !== plan.planDigest) {
          fail("plan-stale", "$plan.planDigest", null);
        }
        const intentSource = await publishWakeflowMaintenanceExecutionIntent(root, context, intent);
        const advanced = await advanceIntent(
          root,
          context,
          intentSource,
          intentPlan,
          intentRequest,
          current?.model ?? null,
          capability,
          false,
          signal,
        );
        await assertTerminalConfig(root, intentPlan, operationId);
        await retireWakeflowMaintenanceExecutionIntent(root, context, advanced.terminalSource);
        return Object.freeze({
          status: "completed" as const,
          operationId,
          planDigest: intentPlan.planDigest,
          stepReceipts: advanced.receipts,
        });
      },
    );
  } catch (error: unknown) {
    if (error instanceof WakeflowMaintenanceExecutionTransactionError) throw error;
    // 门前与取得门之后的核心布局检查失败都是门失败（与门自己的 bootstrap-conflict 相同）。
    if (
      error instanceof WakeflowMaintenanceGateError ||
      error instanceof WakeflowWorkspaceCoreLayoutInspectionError
    ) {
      mapGateError(error, operationId);
    }
    if (error instanceof WakeflowMaintenanceExecutionIntentStoreError) {
      const reason = intentStoreFailureReason(error);
      fail(reason, reason === "transaction" ? "$transactions" : "$intent", operationId, error);
    }
    throw error;
  }
}

/**
 * detach-workspace 的恢复源 Config（ADR-0024）：配置文件还在即它（退役步必未做完）；配置文件不在则
 * 退役文件必须带同一摘要，并且退役步已经做完或正是计数指着的那一步，源 Config 就是退役文件里的那份。
 */
function detachRecoveryConfigState(
  plan: Readonly<WakeflowMaintenanceExecutionPlan>,
  completedSteps: number,
  current: Readonly<WakeflowConfigAuthoritySnapshot> | null,
  retired: Readonly<WakeflowDetachedConfigRecord> | null,
  operationId: WakeflowMaintenanceOperationId,
): WakeflowConfigModel {
  const expected = plan.sharedPreview.currentConfigDigest;
  if (expected === null) fail("source-config", "$config", operationId);
  const retireIndex = plan.steps.findIndex(
    (entry) => entry.boundary === "shared-static" && entry.stepKind === "retire-config",
  );
  if (current !== null) {
    if (current.configDigest !== expected || (retireIndex >= 0 && completedSteps > retireIndex)) {
      fail("source-config", "$config", operationId);
    }
    return current.model;
  }
  if (
    retired === null ||
    retired.configDigest !== expected ||
    (retireIndex >= 0 && completedSteps < retireIndex)
  ) {
    fail("source-config", "$config", operationId);
  }
  return retired.model;
}

/**
 * 恢复时磁盘上的 Config 必须与计数说得通：发布配置的那一步还没轮到，配置就不该已经是新的；那一步
 * 已经记为做完，配置就不该还是旧的。计数正指着那一步时两种都可能——它可能只做了一半。
 */
function assertRecoveryConfigState(
  plan: Readonly<WakeflowMaintenanceExecutionPlan>,
  completedSteps: number,
  current: Readonly<WakeflowConfigAuthoritySnapshot> | null,
  retired: Readonly<WakeflowDetachedConfigRecord> | null,
  operationId: WakeflowMaintenanceOperationId,
): WakeflowConfigModel | null {
  if (plan.sharedPreview.action === "detach-workspace") {
    return detachRecoveryConfigState(plan, completedSteps, current, retired, operationId);
  }
  const configIndex = plan.steps.findIndex(
    (entry) => entry.boundary === "shared-static" && entry.stepKind === "publish-config",
  );
  const currentDigest = current?.configDigest ?? null;
  if (
    configIndex >= 0 &&
    currentDigest === plan.sharedPreview.desiredConfigDigest &&
    completedSteps < configIndex
  ) {
    fail("source-config", "$config", operationId);
  }
  if (
    configIndex >= 0 &&
    currentDigest === plan.sharedPreview.currentConfigDigest &&
    completedSteps > configIndex
  ) {
    fail("source-config", "$config", operationId);
  }
  if (plan.sharedPreview.currentConfigDigest === null) {
    if (current !== null && current.configDigest !== plan.sharedPreview.desiredConfigDigest) {
      fail("source-config", "$config", operationId);
    }
    return null;
  }
  if (
    current !== null &&
    (current.configDigest === plan.sharedPreview.currentConfigDigest ||
      current.configDigest === plan.sharedPreview.desiredConfigDigest)
  ) {
    return current.model;
  }
  fail("source-config", "$config", operationId);
}

/**
 * 只凭operation ID、磁盘intent和固定宿主capability恢复同一事务。operation ID 由请求入口解析。
 */
export async function recoverWakeflowMaintenanceExecutionTransaction(
  root: RootedDirectory,
  operationId: WakeflowMaintenanceOperationId,
  capabilityValue?: Readonly<WakeflowHostMaintenanceCapability>,
  options: Omit<WakeflowMaintenanceExecutionTransactionOptions, "uuidFactory"> = {},
): Promise<Readonly<WakeflowMaintenanceExecutionTransactionReceipt>> {
  const { signal, writer = null } = options;
  assertNotAborted(signal, operationId);
  try {
    // 先回收这次操作的 intent 自己留下的、写者已经不在的原子写暂存；属主还活着或说不清的不动，恢复不往下走。
    await settleStagesOfDeadWritersStrictly(
      root,
      Object.freeze([wakeflowMaintenanceIntentRef(operationId)]),
      "closed",
      undefined,
      (cause) => fail("recovery-required", "$transactions", operationId, cause),
    );
    assertNotAborted(signal, operationId);
    const intentSource = await readWakeflowMaintenanceExecutionIntentOrNull(root, operationId);
    if (intentSource === null) fail("intent", "$intent", operationId);
    let reconstructed: ReturnType<typeof reconstructWakeflowMaintenanceExecutionFromIntent>;
    try {
      reconstructed = reconstructWakeflowMaintenanceExecutionFromIntent(intentSource.intent);
    } catch (error: unknown) {
      if (!(error instanceof ModuleError)) throw error;
      // 意图读得进来，但本构建按它重算不出同一份计划：另一版制品写的就说出来，否则是意图本身坏了。
      failIfWrittenByAnotherArtifact(
        intentSource.intent.writer ?? null,
        writer,
        operationId,
        error,
      );
      fail("intent", "$intent", operationId, error);
    }
    const plan = reconstructed.plan;
    const request = reconstructed.request;
    assertRequestMatchesPlan(plan, request);
    const capability = parseCapability(plan, capabilityValue);
    await assertWakeflowMaintenanceIntentIsOnlyTransaction(root, intentSource);
    const current = await currentConfigSnapshot(root, signal, operationId);
    const retired =
      plan.sharedPreview.action === "detach-workspace"
        ? await detachedConfigRecord(root, signal, operationId)
        : null;
    const sourceConfig = assertRecoveryConfigState(
      plan,
      reconstructed.completedSteps,
      current,
      retired,
      operationId,
    );
    return await withExistingWakeflowMaintenanceGate(
      root,
      operationId,
      async (context) => {
        const currentIntent = await readWakeflowMaintenanceExecutionIntent(root, operationId);
        if (
          currentIntent.intentDigest !== intentSource.intentDigest ||
          currentIntent.digest !== intentSource.digest ||
          currentIntent.node.deviceId !== intentSource.node.deviceId ||
          currentIntent.node.inodeId !== intentSource.node.inodeId
        ) {
          fail("intent", "$intent", operationId);
        }
        const advanced = await advanceIntent(
          root,
          context,
          currentIntent,
          plan,
          request,
          sourceConfig,
          capability,
          true,
          signal,
        );
        await assertTerminalConfig(root, plan, operationId);
        await retireWakeflowMaintenanceExecutionIntent(root, context, advanced.terminalSource);
        return Object.freeze({
          status: "recovered" as const,
          operationId,
          planDigest: plan.planDigest,
          stepReceipts: advanced.receipts,
          request,
        });
      },
      gateOptions(options, signal),
    );
  } catch (error: unknown) {
    if (error instanceof WakeflowMaintenanceExecutionTransactionError) throw error;
    // 恢复总有操作标识：中止带上它，Agent 才能再调一次 recover。
    if (error instanceof OperationAbortedError) fail("aborted", "$signal", operationId, error);
    if (error instanceof WakeflowMaintenanceGateError) {
      mapGateError(error, operationId, true);
    }
    if (error instanceof WakeflowMaintenanceExecutionIntentStoreError) {
      const reason = intentStoreFailureReason(error);
      if (reason === "intent") {
        // 本构建解析不了这份意图：先看它是不是另一版制品写的。
        failIfWrittenByAnotherArtifact(
          await peekWakeflowMaintenanceIntentWriter(root, operationId),
          writer,
          operationId,
          error,
        );
      }
      fail(reason, reason === "transaction" ? "$transactions" : "$intent", operationId, error);
    }
    throw error;
  }
}
