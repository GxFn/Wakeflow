import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import { fail as failWakeflow } from "../../kernel/error.js";
import {
  type AuditedDemandTargetResultHistory,
  DemandEventSourcingRepository,
  DemandEventSourcingRepositoryError,
  type DemandTargetResultSourceEvent,
} from "./event-sourcing/demand-event-sourcing-repository.js";
import type {
  DemandEventCommitSequence,
  DemandEventStreamRevision,
} from "../../contracts/identity/demand-event-stream-position.js";
import { readAllDemandFileEventCommits } from "./event-sourcing/demand-file-event-store-reader.js";
import type {
  DemandLifecycle,
  DemandTargetTaskState,
} from "./model/demand-aggregate-state-model.js";
import type { TargetResult } from "../result/target-result.js";
import type { TargetResultOutcome } from "../result/target-result-report-contract.js";
import type { TaskPackage } from "../tasking/task-package.js";
import type { ControllerReviewDecision } from "../review/controller-review-decision.js";

/**
 * Wakeflow Governance / Demand：从Demand Event Stream即时重建的结果审查读模型。
 *
 * Snapshot把当前Aggregate选择的Target Task与完整TaskPackage、TargetResult及已有Review
 * Decision事件闭合，供Controller读取审查输入和既有决定。它是零写、可丢弃、可重建的
 * CQRS读模型，不生成ReviewCandidate、Controller决定或acceptance，也不推导allowed
 * decisions和next action。
 */

const SNAPSHOT_KIND = "WakeflowDemandResultReviewSnapshot" as const;
const SNAPSHOT_SCHEMA_VERSION = 1 as const;
const IMPLEMENTATION_DECISION_KIND = "WakeflowControllerImplementationReviewDecision" as const;

type AwaitingResultPhase = Exclude<
  DemandTargetTaskState["phase"],
  | "result-reported"
  | "test-result-reported"
  | "accepted"
  | "product-defect-rework-requested"
  | "rework-requested"
  | "escalated"
  | "review-blocked"
  | "test-accepted"
  | "test-another-attempt-requested"
  | "test-product-defect"
  | "test-review-blocked"
  | "test-escalated"
  | "test-harness-defect"
  | "test-contract-replaced"
>;

type ReviewDecidedPhase = Extract<
  DemandTargetTaskState["phase"],
  | "accepted"
  | "product-defect-rework-requested"
  | "rework-requested"
  | "escalated"
  | "review-blocked"
  | "test-accepted"
  | "test-another-attempt-requested"
  | "test-product-defect"
  | "test-review-blocked"
  | "test-escalated"
  | "test-harness-defect"
  | "test-contract-replaced"
>;

export interface DemandResultReviewAwaitingTarget {
  readonly status: "awaiting-result";
  readonly phase: AwaitingResultPhase;
  readonly workType: TaskPackage["workType"];
  readonly targetTaskId: WakeflowDurableId<"target-task">;
  readonly taskPackage: Readonly<{
    readonly taskPackageId: WakeflowDurableId<"task-package">;
    readonly digest: Sha256Digest;
  }>;
  readonly assignment: TaskPackage["assignment"];
}

export interface DemandResultReviewReportedTarget {
  readonly status: "reported";
  readonly targetTaskId: WakeflowDurableId<"target-task">;
  readonly outcome: TargetResultOutcome;
  readonly taskPackageSourceEvent: Readonly<DemandTargetResultSourceEvent>;
  readonly taskPackage: Readonly<TaskPackage>;
  readonly targetResultSourceEvent: Readonly<DemandTargetResultSourceEvent>;
  readonly targetResult: Readonly<TargetResult>;
  readonly priorReviewHistory: readonly Readonly<DemandTargetReviewHistoryEntry>[];
  /** 评审前被 `supersedes` 导入取代的结果（R5）；没有时缺席，既有单元的摘要不变。 */
  readonly supersededResults?: readonly WakeflowDurableId<"target-result">[];
  readonly reviewUnitDigest: Sha256Digest;
}

/** 当前Target Task在本次决定之前的有序Decision历史（blocked/escalated 的续接也是决定）。 */
export interface DemandTargetReviewHistoryEntry {
  readonly sourceEvent: Readonly<DemandTargetResultSourceEvent>;
  readonly decision: Readonly<ControllerReviewDecision>;
}

export interface DemandResultReviewDecidedTarget {
  readonly status: "review-decided";
  readonly phase: ReviewDecidedPhase;
  readonly targetTaskId: WakeflowDurableId<"target-task">;
  readonly outcome: TargetResultOutcome;
  readonly taskPackageSourceEvent: Readonly<DemandTargetResultSourceEvent>;
  readonly taskPackage: Readonly<TaskPackage>;
  /** 评审前被 `supersedes` 导入取代的结果（R5）；没有时缺席。 */
  readonly supersededResults?: readonly WakeflowDurableId<"target-result">[];
  readonly targetResultSourceEvent: Readonly<DemandTargetResultSourceEvent>;
  readonly targetResult: Readonly<TargetResult>;
  readonly priorReviewHistory: readonly Readonly<DemandTargetReviewHistoryEntry>[];
  readonly reviewUnitDigest: Sha256Digest;
  readonly reviewDecisionSourceEvent: Readonly<DemandTargetResultSourceEvent>;
  readonly reviewDecision: Readonly<ControllerReviewDecision>;
}

export type DemandResultReviewTarget =
  | DemandResultReviewAwaitingTarget
  | DemandResultReviewReportedTarget
  | DemandResultReviewDecidedTarget;

export interface DemandResultReviewSnapshot {
  readonly kind: typeof SNAPSHOT_KIND;
  readonly schemaVersion: typeof SNAPSHOT_SCHEMA_VERSION;
  readonly demand: Readonly<{
    readonly demandId: WakeflowDurableId<"demand">;
    readonly lifecycle: DemandLifecycle;
  }>;
  readonly eventStream: Readonly<{
    readonly commitSequence: DemandEventCommitSequence;
    readonly streamRevision: DemandEventStreamRevision;
    readonly lastCommitDigest: Sha256Digest;
    readonly lastEventId: WakeflowDurableId<"demand-event">;
    readonly lastEventDigest: Sha256Digest;
    readonly stateDigest: Sha256Digest;
  }>;
  readonly targets: readonly Readonly<DemandResultReviewTarget>[];
  readonly snapshotDigest: Sha256Digest;
}

export type DemandResultReviewSnapshotErrorReason =
  | "input"
  | "stream"
  | "relation"
  | "operation-failure";

/** 结果审查读模型无法由当前Event Stream安全重建时的稳定错误。 */
class DemandResultReviewSnapshotError extends ModuleError<DemandResultReviewSnapshotErrorReason> {
  static override readonly code = "wakeflow-demand-result-review-snapshot";
}

const fail: Fail<DemandResultReviewSnapshotErrorReason> = failWith(DemandResultReviewSnapshotError);

function lexicalCompare(left: string, right: string): -1 | 0 | 1 {
  return left < right ? -1 : left > right ? 1 : 0;
}

function reportedTargetBasis(
  targetTaskId: WakeflowDurableId<"target-task">,
  taskPackageSourceEvent: Readonly<DemandTargetResultSourceEvent>,
  taskPackage: Readonly<TaskPackage>,
  targetResultSourceEvent: Readonly<DemandTargetResultSourceEvent>,
  targetResult: Readonly<TargetResult>,
  priorReviewHistory: readonly Readonly<DemandTargetReviewHistoryEntry>[],
  supersededResults: readonly WakeflowDurableId<"target-result">[] = [],
): Omit<DemandResultReviewReportedTarget, "reviewUnitDigest"> {
  return {
    status: "reported",
    targetTaskId,
    outcome: targetResult.report.outcome,
    taskPackageSourceEvent,
    taskPackage,
    targetResultSourceEvent,
    targetResult,
    priorReviewHistory,
    ...(supersededResults.length === 0 ? {} : { supersededResults }),
  };
}

/** 本目标里被取代的结果：出现在某份结果 `supersedes` 里的身份，按流序（R5）。 */
function supersededResultsOf(
  sources: Readonly<AuditedDemandTargetResultHistory>,
  targetTaskId: WakeflowDurableId<"target-task">,
): readonly WakeflowDurableId<"target-result">[] {
  const superseded = new Set(
    sources.targetResults.flatMap(({ result }) =>
      result.supersedes === undefined ? [] : [result.supersedes],
    ),
  );
  return Object.freeze(
    sources.targetResults
      .filter(
        (entry) =>
          entry.result.targetTaskId === targetTaskId && superseded.has(entry.result.targetResultId),
      )
      .map((entry) => entry.result.targetResultId),
  );
}

/**
 * 一个已回报目标的评审单元摘要：与本快照核对下一决定 `reviewed.reviewUnitDigest` 时
 * 用的是同一份基底，服务端复现已决单元时应调用它而不是手抄形状。
 */
export function computeReportedReviewUnitDigest(
  targetTaskId: WakeflowDurableId<"target-task">,
  taskPackageSourceEvent: Readonly<DemandTargetResultSourceEvent>,
  taskPackage: Readonly<TaskPackage>,
  targetResultSourceEvent: Readonly<DemandTargetResultSourceEvent>,
  targetResult: Readonly<TargetResult>,
  priorReviewHistory: readonly Readonly<DemandTargetReviewHistoryEntry>[],
  supersededResults: readonly WakeflowDurableId<"target-result">[] = [],
): Sha256Digest {
  return computeCanonicalJsonSha256Digest(
    reportedTargetBasis(
      targetTaskId,
      taskPackageSourceEvent,
      taskPackage,
      targetResultSourceEvent,
      targetResult,
      priorReviewHistory,
      supersededResults,
    ),
  );
}

/**
 * 已决单元的评审单元摘要按它被记录时的基底形状复现。§13.121 D7 之前，决定没有
 * `anchorEvidence` 字段，当时历史条目里也就没有这个键；解析后它被归一为 null。先按
 * 当前形状核对；不符且历史里没有任何非 null 的 anchorEvidence 时，再按 D7 前的形状
 * （实现决定省略 null 的 anchorEvidence）核对。两者都不复现即 relation。
 */
function reproduceDecidedReviewUnitDigest(
  basis: Omit<DemandResultReviewReportedTarget, "reviewUnitDigest">,
  stored: Sha256Digest,
): Sha256Digest {
  if (computeCanonicalJsonSha256Digest(basis) === stored) return stored;
  const history = basis.priorReviewHistory;
  if (
    history.some(
      (entry) =>
        entry.decision.kind === IMPLEMENTATION_DECISION_KIND &&
        entry.decision.anchorEvidence !== null,
    )
  ) {
    fail("relation", "$targets");
  }
  const preAnchorEvidenceBasis = {
    ...basis,
    priorReviewHistory: history.map((entry) => ({
      sourceEvent: entry.sourceEvent,
      decision:
        entry.decision.kind === IMPLEMENTATION_DECISION_KIND
          ? Object.fromEntries(
              Object.entries(entry.decision).filter(([key]) => key !== "anchorEvidence"),
            )
          : entry.decision,
    })),
  };
  if (computeCanonicalJsonSha256Digest(preAnchorEvidenceBasis) !== stored) {
    fail("relation", "$targets");
  }
  return stored;
}

function priorReviewHistory(
  sources: Readonly<AuditedDemandTargetResultHistory>,
  targetTaskId: WakeflowDurableId<"target-task">,
  beforeStreamRevision: number | null,
): readonly Readonly<DemandTargetReviewHistoryEntry>[] {
  const decisions = sources.targetReviewDecisions
    .filter(
      (entry) =>
        entry.decision.targetTaskId === targetTaskId &&
        (beforeStreamRevision === null || entry.sourceEvent.streamRevision < beforeStreamRevision),
    )
    .map((entry) =>
      Object.freeze({
        sourceEvent: entry.sourceEvent,
        decision: entry.decision,
      }),
    );
  return Object.freeze(
    decisions.sort(
      (left, right) => left.sourceEvent.streamRevision - right.sourceEvent.streamRevision,
    ),
  );
}

type ResultBearingTarget = Extract<
  DemandTargetTaskState,
  {
    readonly phase: "result-reported" | "test-result-reported" | ReviewDecidedPhase;
  }
>;

function isResultBearingTarget(
  target: Readonly<DemandTargetTaskState>,
): target is Readonly<ResultBearingTarget> {
  return (
    target.phase === "result-reported" ||
    target.phase === "test-result-reported" ||
    target.phase === "accepted" ||
    target.phase === "product-defect-rework-requested" ||
    target.phase === "rework-requested" ||
    target.phase === "escalated" ||
    target.phase === "review-blocked" ||
    target.phase === "test-accepted" ||
    target.phase === "test-another-attempt-requested" ||
    target.phase === "test-product-defect" ||
    target.phase === "test-review-blocked" ||
    target.phase === "test-escalated" ||
    target.phase === "test-harness-defect" ||
    target.phase === "test-contract-replaced"
  );
}

function buildTargets(
  sources: Readonly<AuditedDemandTargetResultHistory>,
): readonly Readonly<DemandResultReviewTarget>[] {
  const taskPackageById = new Map(
    sources.taskPackages.map((source) => [source.taskPackage.taskPackageId, source] as const),
  );
  const targetResultById = new Map(
    sources.targetResults.map((source) => [source.result.targetResultId, source] as const),
  );
  const reviewDecisionById = new Map(
    sources.targetReviewDecisions.map(
      (source) => [source.decision.targetReviewDecisionId, source] as const,
    ),
  );
  const targets = sources.aggregate.state.targetTasks.map((target) => {
    const taskPackageSource = taskPackageById.get(target.taskPackageId);
    if (
      taskPackageSource === undefined ||
      taskPackageSource.taskPackage.targetTaskId !== target.targetTaskId ||
      (taskPackageSource.taskPackage.workType === "test") !== (target.workType === "test") ||
      taskPackageSource.taskPackage.assignment.windowId !== target.windowId ||
      (taskPackageSource.taskPackage.workType === "implementation" &&
        (target.workType === "test" ||
          taskPackageSource.taskPackage.assignment.repositoryId !== target.repositoryId)) ||
      (taskPackageSource.taskPackage.workType === "test" && target.workType !== "test")
    ) {
      fail("relation", "$targets");
    }
    if (!isResultBearingTarget(target)) {
      return Object.freeze({
        status: "awaiting-result" as const,
        phase: target.phase,
        workType: target.workType === "test" ? "test" : "implementation",
        targetTaskId: target.targetTaskId,
        taskPackage: Object.freeze({
          taskPackageId: target.taskPackageId,
          digest: target.taskPackageDigest,
        }),
        assignment: taskPackageSource.taskPackage.assignment,
      });
    }
    const targetResultSource = targetResultById.get(
      target.currentDelivery.targetResult.targetResultId,
    );
    if (
      targetResultSource === undefined ||
      (targetResultSource.result.workType === "test") !== (target.workType === "test") ||
      targetResultSource.result.targetTaskId !== target.targetTaskId ||
      targetResultSource.result.taskPackage.taskPackageId !==
        taskPackageSource.taskPackage.taskPackageId ||
      targetResultSource.result.taskPackage.digest !== target.taskPackageDigest ||
      targetResultSource.result.resultDigest !== target.currentDelivery.targetResult.resultDigest
    ) {
      fail("relation", "$targets");
    }
    if (target.phase === "result-reported" || target.phase === "test-result-reported") {
      const reportedBasis = reportedTargetBasis(
        target.targetTaskId,
        taskPackageSource.sourceEvent,
        taskPackageSource.taskPackage,
        targetResultSource.sourceEvent,
        targetResultSource.result,
        priorReviewHistory(sources, target.targetTaskId, null),
        supersededResultsOf(sources, target.targetTaskId),
      );
      return Object.freeze({
        ...reportedBasis,
        reviewUnitDigest: computeCanonicalJsonSha256Digest(reportedBasis),
      });
    }
    const decisionSource = reviewDecisionById.get(
      target.currentDelivery.reviewDecision.targetReviewDecisionId,
    );
    if (
      decisionSource === undefined ||
      (decisionSource.decision.kind === "WakeflowControllerTestReviewDecision") !==
        (target.workType === "test") ||
      decisionSource.decision.targetTaskId !== target.targetTaskId ||
      decisionSource.decision.reviewed.targetResultId !==
        targetResultSource.result.targetResultId ||
      decisionSource.decision.decisionDigest !==
        target.currentDelivery.reviewDecision.decisionDigest
    ) {
      fail("relation", "$targets");
    }
    const reportedBasis = reportedTargetBasis(
      target.targetTaskId,
      taskPackageSource.sourceEvent,
      taskPackageSource.taskPackage,
      targetResultSource.sourceEvent,
      targetResultSource.result,
      priorReviewHistory(sources, target.targetTaskId, decisionSource.sourceEvent.streamRevision),
      supersededResultsOf(sources, target.targetTaskId),
    );
    const reviewUnitDigest = reproduceDecidedReviewUnitDigest(
      reportedBasis,
      decisionSource.decision.reviewed.reviewUnitDigest,
    );
    return Object.freeze({
      ...reportedBasis,
      status: "review-decided" as const,
      phase: target.phase,
      reviewUnitDigest,
      reviewDecisionSourceEvent: decisionSource.sourceEvent,
      reviewDecision: decisionSource.decision,
    });
  });
  targets.sort((left, right) => lexicalCompare(left.targetTaskId, right.targetTaskId));
  return Object.freeze(targets);
}

function snapshotBasis(
  sources: Readonly<AuditedDemandTargetResultHistory>,
): Omit<DemandResultReviewSnapshot, "snapshotDigest"> {
  const aggregate = sources.aggregate;
  return {
    kind: SNAPSHOT_KIND,
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    demand: Object.freeze({
      demandId: aggregate.demandId,
      lifecycle: aggregate.state.lifecycle,
    }),
    eventStream: Object.freeze({
      commitSequence: aggregate.commitSequence,
      streamRevision: aggregate.streamRevision,
      lastCommitDigest: aggregate.lastCommitDigest,
      lastEventId: aggregate.lastEvent.eventId,
      lastEventDigest: aggregate.lastEventDigest,
      stateDigest: aggregate.stateDigest,
    }),
    targets: buildTargets(sources),
  };
}

/** 从Repository同一次完整审计结果构造零写Review Snapshot。 */
export function buildDemandResultReviewSnapshotFromHistory(
  sources: Readonly<AuditedDemandTargetResultHistory>,
): Readonly<DemandResultReviewSnapshot> {
  const basis = snapshotBasis(sources);
  return Object.freeze({
    ...basis,
    snapshotDigest: computeCanonicalJsonSha256Digest(basis),
  });
}

/** 同一次完整审计出的历史与由它建的快照：Controller 路由的规划事实读历史里的已规划包（1.4.12 批 N1）。 */
export interface DemandResultReviewSources {
  readonly history: Readonly<AuditedDemandTargetResultHistory>;
  readonly snapshot: Readonly<DemandResultReviewSnapshot>;
}

/**
 * 完整审计一个已经打开的Demand Event Sourcing根，返回审计出的历史与由它建的零写快照。
 */
export async function readDemandResultReviewSources(
  root: RootedDirectory,
  options?: { readonly signal?: AbortSignal },
): Promise<Readonly<DemandResultReviewSources>> {
  const signal = options?.signal;
  let history: Readonly<AuditedDemandTargetResultHistory>;
  try {
    history = await new DemandEventSourcingRepository(root).auditTargetResultHistory(
      signal === undefined ? undefined : { signal },
    );
  } catch (error: unknown) {
    if (error instanceof DemandEventSourcingRepositoryError) {
      if (error.reason === "input") fail("input", "$eventStream", error);
      if (error.reason === "stream" || error.reason === "not-found") {
        fail("stream", "$eventStream", error);
      }
      fail("operation-failure", "$eventStream", error);
    }
    throw error;
  }
  return Object.freeze({ history, snapshot: buildDemandResultReviewSnapshotFromHistory(history) });
}

/**
 * 完整审计一个已经打开的Demand Event Sourcing根，并返回零写的当前结果审查快照。
 */
export async function readDemandResultReviewSnapshot(
  root: RootedDirectory,
  options?: { readonly signal?: AbortSignal },
): Promise<Readonly<DemandResultReviewSnapshot>> {
  return (await readDemandResultReviewSources(root, options)).snapshot;
}

/**
 * 工具读快照的唯一入口：快照重建不出时（快照自己的错误或它下面任何模块的错误）只有一个公开回答，
 * `io-failure/result-review-snapshot`，位置是调用方给的 `path`，快照的原因作为 cause 带出
 * （`causeReason`，open-items G17）。中止与非模块错误照原样上抛。
 */
export async function readDemandResultReviewSnapshotAt(
  root: RootedDirectory,
  path: string,
  signal?: AbortSignal,
): Promise<Readonly<DemandResultReviewSnapshot>> {
  return answeredAt(path, () =>
    readDemandResultReviewSnapshot(root, signal === undefined ? undefined : { signal }),
  );
}

/** 同一个公开回答（`io-failure/result-review-snapshot`，位置是 `path`），交回历史与快照两样。 */
export async function readDemandResultReviewSourcesAt(
  root: RootedDirectory,
  path: string,
  signal?: AbortSignal,
): Promise<Readonly<DemandResultReviewSources>> {
  return answeredAt(path, () =>
    readDemandResultReviewSources(root, signal === undefined ? undefined : { signal }),
  );
}

async function answeredAt<Value>(path: string, read: () => Promise<Value>): Promise<Value> {
  try {
    return await read();
  } catch (error: unknown) {
    if (error instanceof ModuleError) {
      failWakeflow("io-failure", "result-review-snapshot", path, { cause: error });
    }
    throw error;
  }
}

/**
 * 从 ledger 归档包的 `payload/`（Demand 根的可移植副本）读完整审计出的历史（§13.130）：提交按归档节点
 * 政策读出（不要求私有模式），摘要链与审计规则与活动根完全相同。评审快照由它构造；1.4.8 的判断函数读的
 * 也是它。只读。
 */
export async function readArchivedDemandTargetResultHistory(
  payloadRootValue: RootedDirectory,
  options?: { readonly signal?: AbortSignal },
): Promise<Readonly<AuditedDemandTargetResultHistory>> {
  const signal = options?.signal;
  // 归档读法的调用方只区分“读得出”与“带原因读不出”：事件存储与仓储各自的错误照原样上抛。
  const read = await readAllDemandFileEventCommits(payloadRootValue, signal, "archived");
  return DemandEventSourcingRepository.auditTargetResultHistoryOfCommits(read.commits);
}

/** 从 ledger 归档包的 `payload/` 读评审快照：同一次历史读取（`readArchivedDemandTargetResultHistory`）。只读。 */
export async function readArchivedDemandResultReviewSnapshot(
  payloadRootValue: RootedDirectory,
  options?: { readonly signal?: AbortSignal },
): Promise<Readonly<DemandResultReviewSnapshot>> {
  return buildDemandResultReviewSnapshotFromHistory(
    await readArchivedDemandTargetResultHistory(payloadRootValue, options),
  );
}
