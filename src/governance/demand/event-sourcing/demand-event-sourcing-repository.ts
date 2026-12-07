import type { WakeflowDurableId } from "../../../contracts/identity/wakeflow-durable-id.js";
import { isContractReplacementNameable } from "../../../contracts/vocabulary/test-step-vocabulary.js";
import { TEST_CONTRACT_REPLACEMENT_OPTION } from "../../../contracts/vocabulary/wakeflow-target-phases.js";
import type { Sha256Digest } from "../../../foundation/crypto/sha256.js";
import { type Fail, failWith, ModuleError } from "../../../foundation/error/module-error.js";
import type { RootedDirectory } from "../../../foundation/filesystem/rooted-directory.js";
import type { UtcInstant } from "../../../foundation/time/utc-instant.js";
import type { WakeflowArtifactWriterStamp } from "../../../kernel/wakeflow-artifact-identity.js";
import { computeTaskPackageDigest, type TaskPackage } from "../../tasking/task-package.js";
import type { DemandTargetTaskState } from "../model/demand-aggregate-state-model.js";
import type { DemandEventSourcingAggregate } from "./demand-event-sourcing-aggregate.js";
import type {
  ControllerTargetReviewDecidedUncommittedEvent,
  DecisionRecordedUncommittedEvent,
  DeliveryOutcomeRecordedUncommittedEvent,
  DeliveryPreparedUncommittedEvent,
  DemandEscalatedUncommittedEvent,
  DemandUncommittedEvent,
  ManagedEvidenceRecordedUncommittedEvent,
  ProductDefectRemediationAuthorizedUncommittedEvent,
  TargetResultRecordedUncommittedEvent,
  TargetTaskPlannedUncommittedEvent,
} from "./demand-event-sourcing-event.js";
import {
  createDemandEventSourcingSnapshot,
  DemandEventSourcingSnapshotError,
  restoreDemandEventSourcingSnapshot,
} from "./demand-event-sourcing-snapshot.js";
import type { DemandEventSourcingPersistedEventEnvelope } from "./demand-event-sourcing-persisted-event-envelope.js";
import { computeDemandEventSourcingStoredEventDigest } from "./demand-event-sourcing-stored-event.js";
import { upcastDemandEventSourcingStoredEvent } from "./demand-event-sourcing-upcaster.js";
import {
  applyDemandEventStreamCommit,
  computeDemandEventStreamCommitDigest,
  type DemandEventStreamCommit,
  type PreparedDemandEventStreamCommit,
} from "./demand-event-stream-commit.js";
import type { StreamIndex } from "./demand-event-stream-index.js";
import type {
  DemandEventCommitSequence,
  DemandEventStreamRevision,
} from "../../../contracts/identity/demand-event-stream-position.js";
import {
  type DemandFileEventSnapshotPublishReceipt,
  type DemandFileEventSnapshotReadResult,
  DemandFileEventSnapshotStore,
  DemandFileEventSnapshotStoreError,
} from "./demand-file-event-snapshot-store.js";
import { DemandFileEventStore } from "./demand-file-event-store.js";
import {
  type DemandFileEventStoreAppendReceipt,
  DemandFileEventStoreError,
} from "./demand-file-event-store-contract.js";

/**
 * Wakeflow Governance / Demand Event Sourcing：聚合仓储。
 *
 * 正常加载选择最新可用的不可变快照，只打开它的锚定提交和后续事件流尾部；审计始终
 * 从提交 1 完整重放。仓储不会在加载过程中写入快照、不决定命令、不访问 Ledger 或
 * 看板认领，也不执行 Demand 根目录发布。
 */

/**
 * 1.2.0 之前的索引解析把键字典放在普通对象上，`__proto__` 这个键被原型 setter 吞掉，由它逐条推进出来的索引
 * 就一直缺这一个键（R-ROOT-01 改的是之后的写法，已经缺了的补不回来）。所以这个键不在索引里说明不了什么：
 * 按它查找时不走"索引覆盖的前缀没有绑定"的短路径，照旧读完整条流。
 */
const KEY_DROPPED_BY_EARLY_INDEXES = "__proto__";

/** 快照保留的最新份数与清扫周期；快照是可重建缓存。 */
const SNAPSHOT_RETENTION = 2;
const CHECKPOINT_SWEEP_INTERVAL = 16;

export interface LoadedDemandEventSourcingAggregate {
  readonly aggregate: Readonly<DemandEventSourcingAggregate>;
  readonly snapshotStatus: "used" | "missing" | "invalid";
  readonly snapshotCommitSequence: DemandEventCommitSequence | null;
  readonly replayedCommitCount: number;
}

export interface AuditedDemandEventSourcingAggregate {
  readonly aggregate: Readonly<DemandEventSourcingAggregate>;
  readonly replayedCommitCount: number;
  /** 每条提交的写者戳，按 commitSequence 排列；盖戳之前的提交与没有 manifest 的构建写出的提交为 `null`。 */
  readonly writers: readonly (Readonly<WakeflowArtifactWriterStamp> | null)[];
}

/** TargetResult消费者引用的一条已验证事件位置，不复制Commit或结果状态。 */
export interface DemandTargetResultSourceEvent {
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly eventDigest: Sha256Digest;
  readonly streamRevision: DemandEventStreamRevision;
}

/** 一个Target Task的不可变TaskPackage事件来源。 */
export interface AuditedTargetTaskPackageSource {
  readonly sourceEvent: Readonly<DemandTargetResultSourceEvent>;
  readonly taskPackage: Readonly<TargetTaskPlannedUncommittedEvent["data"]["taskPackage"]>;
}

/** 一份TargetResult的不可变记录事件来源：结果、导入时签发的回调记录与证据解析收据。 */
export interface AuditedTargetResultSource {
  readonly sourceEvent: Readonly<DemandTargetResultSourceEvent>;
  readonly result: Readonly<TargetResultRecordedUncommittedEvent["data"]["result"]>;
  readonly callback: Readonly<TargetResultRecordedUncommittedEvent["data"]["callback"]>;
  readonly evidenceResolution: TargetResultRecordedUncommittedEvent["data"]["evidenceResolution"];
  /** 导入时的越级观察（open-items H13）；1.4 之前的事件没有，为 null。 */
  readonly sessionPrompts: NonNullable<
    TargetResultRecordedUncommittedEvent["data"]["sessionPrompts"]
  > | null;
}

/**
 * 一份Implementation或Test Controller Review Decision的不可变事件来源。
 *
 * `writer` 是写下这份决定的那条提交的写者戳（盖戳之前的提交与没有 manifest 的构建写出的提交为 `null`）：
 * 读的一方凭它分得清"1.4.8 之前写的决定没有判断事实成员"与"写的时候没填"。它只在这份来源上——
 * `sourceEvent` 与评审快照都进摘要，决定里存着那些摘要，所以不往那两处加任何成员。
 */
export interface AuditedControllerReviewDecisionSource {
  readonly sourceEvent: Readonly<DemandTargetResultSourceEvent>;
  readonly decision: Readonly<ControllerTargetReviewDecidedUncommittedEvent["data"]["decision"]>;
  readonly writer: Readonly<WakeflowArtifactWriterStamp> | null;
}

/** 一份Controller产品缺陷修复授权的不可变记录事件来源。 */
export interface AuditedProductDefectRemediationAuthorizationSource {
  readonly sourceEvent: Readonly<DemandTargetResultSourceEvent>;
  readonly authorization: Readonly<
    ProductDefectRemediationAuthorizedUncommittedEvent["data"]["authorization"]
  >;
}

/**
 * 一次升级及用户回答的不可变事件来源；评审的 resumption 由它们闭合（§13.87 D4）。`recordedAt` 是事件
 * 落账的时刻：升级到回答之间等了多久由这两个时刻算出（1.4.8）。
 */
export interface AuditedDemandEscalationSource {
  readonly sourceEvent: Readonly<DemandTargetResultSourceEvent>;
  readonly escalation: DemandEscalatedUncommittedEvent["data"]["escalation"];
  readonly recordedAt: UtcInstant;
}

export interface AuditedDemandDecisionRecordSource {
  readonly sourceEvent: Readonly<DemandTargetResultSourceEvent>;
  readonly decision: DecisionRecordedUncommittedEvent["data"]["decision"];
  readonly recordedAt: UtcInstant;
}

/**
 * 本 Demand 的一份受管证据，按记录它的事件带着的样子（种类、提交号与 Wakeflow 对提交的观察）。1.4.8 的判断
 * 函数读它：评审快照只挑自己的成员进摘要，所以这里多一个成员不动任何摘要。
 */
export interface AuditedManagedEvidenceSource {
  readonly sourceEvent: Readonly<DemandTargetResultSourceEvent>;
  readonly manifest: Readonly<ManagedEvidenceRecordedUncommittedEvent["data"]["manifest"]>;
}

/** 一次完整Event Stream审计生成的TaskPackage、TargetResult与Review历史来源。 */
export interface AuditedDemandTargetResultHistory {
  readonly aggregate: Readonly<DemandEventSourcingAggregate>;
  readonly taskPackages: readonly Readonly<AuditedTargetTaskPackageSource>[];
  readonly targetResults: readonly Readonly<AuditedTargetResultSource>[];
  readonly targetReviewDecisions: readonly Readonly<AuditedControllerReviewDecisionSource>[];
  readonly productDefectRemediationAuthorizations: readonly Readonly<AuditedProductDefectRemediationAuthorizationSource>[];
  readonly escalations: readonly Readonly<AuditedDemandEscalationSource>[];
  readonly decisionRecords: readonly Readonly<AuditedDemandDecisionRecordSource>[];
  /** 受管证据的清单，按流序（1.4.8）。 */
  readonly managedEvidence: readonly Readonly<AuditedManagedEvidenceSource>[];
  readonly replayedCommitCount: number;
}

export interface LocatedTargetTaskPlannedEvent {
  readonly storedEvent: Readonly<DemandEventSourcingPersistedEventEnvelope>;
  readonly event: Readonly<TargetTaskPlannedUncommittedEvent>;
}

export interface LocatedDeliveryPreparedEvent {
  readonly storedEvent: Readonly<DemandEventSourcingPersistedEventEnvelope>;
  readonly event: Readonly<DeliveryPreparedUncommittedEvent>;
}

export interface LocatedDeliveryOutcomeRecordedEvent {
  readonly storedEvent: Readonly<DemandEventSourcingPersistedEventEnvelope>;
  readonly event: Readonly<DeliveryOutcomeRecordedUncommittedEvent>;
}

export interface LocatedTargetResultRecordedEvent {
  readonly storedEvent: Readonly<DemandEventSourcingPersistedEventEnvelope>;
  readonly event: Readonly<TargetResultRecordedUncommittedEvent>;
}

/**
 * 一份 escalate 测试决定之后目标可能停的阶段（1.4.11 B4）：状态不带升级分类，所以由仓库审计按事件核对——产品
 * 缺陷只停在 `test-product-defect`，需要决策的只停在 `test-escalated`，步骤写错的停在 `test-harness-defect`，
 * 使用者选了换合同之后是 `test-contract-replaced`。
 */
function escalatedTestPhaseMatches(
  phase: DemandTargetTaskState["phase"],
  classification: string | undefined,
): boolean {
  switch (classification) {
    case "product-defect":
      return phase === "test-product-defect";
    case "harness-defect":
      return phase === "test-harness-defect" || phase === "test-contract-replaced";
    default:
      return phase === "test-escalated";
  }
}

type AuditedTestTargetResult = Extract<AuditedTargetResultSource["result"], { workType: "test" }>;

/**
 * 同目标上一次尝试（序号小一）里判为 flaky 的步骤；被后一份结果取代的结果不算——与评审切片的连续 flaky 规则
 * 同一口径（1.4.11 B7b）。
 */
function previousAttemptFlakyStepIds(
  result: Readonly<AuditedTestTargetResult>,
  resultById: ReadonlyMap<string, Readonly<AuditedTargetResultSource>>,
  supersededResultIds: ReadonlySet<string>,
): ReadonlySet<string> {
  const flaky = new Set<string>();
  for (const { result: entry } of resultById.values()) {
    if (
      entry.workType !== "test" ||
      entry.targetTaskId !== result.targetTaskId ||
      entry.testExecution.ordinal !== result.testExecution.ordinal - 1 ||
      supersededResultIds.has(entry.targetResultId)
    ) {
      continue;
    }
    for (const step of entry.report.steps) {
      if (step.failure?.classification === "flaky") flaky.add(step.stepId);
    }
  }
  return flaky;
}

/**
 * 每份 `escalate{harness-defect}` 测试决定点名的步骤都是它评审的那份结果里未通过、合同替换能点名的
 * （`isContractReplacementNameable`，1.4.11 B4，B7b 加 out-of-scope 与连续第二次的 flaky）：评审切片在记录时就
 * 这样拒；这里对着事件再核一遍，与缺陷修复授权核对它授权的失败步骤是同一种纵深防守。
 */
function assertHarnessDefectStepsNamed(
  decisions: readonly Readonly<AuditedControllerReviewDecisionSource>[],
  resultById: ReadonlyMap<string, Readonly<AuditedTargetResultSource>>,
  supersededResultIds: ReadonlySet<string>,
): void {
  for (const { decision } of decisions) {
    if (
      decision.kind !== "WakeflowControllerTestReviewDecision" ||
      decision.escalation?.classification !== "harness-defect"
    ) {
      continue;
    }
    const result = resultById.get(decision.reviewed.targetResultId)?.result;
    const previousFlaky =
      result?.workType === "test"
        ? previousAttemptFlakyStepIds(result, resultById, supersededResultIds)
        : new Set<string>();
    const nameable = new Set(
      result?.workType === "test"
        ? result.report.steps
            .filter(
              (step) =>
                step.verdict !== "pass" &&
                isContractReplacementNameable(
                  step.failure?.classification,
                  previousFlaky.has(step.stepId),
                ),
            )
            .map((step) => step.stepId)
        : [],
    );
    if (decision.escalation.stepIds.some((stepId) => !nameable.has(stepId))) {
      fail("stream", "$events");
    }
  }
}

/** 一次"换合同"的回答：回答的事件、它回答的升级、升级来源的那份 harness-defect 测试决定。 */
interface ContractReplacementAnswer {
  readonly decisionRecord: Readonly<AuditedDemandDecisionRecordSource>;
  readonly escalation: Readonly<AuditedDemandEscalationSource>;
  readonly sourceDecision: Readonly<{
    readonly targetTaskId: string;
    readonly targetReviewDecisionId: string;
    readonly decisionDigest: string;
  }>;
}

/**
 * 历史里每一次授权合同替换的回答：回答记下 `replace-test-contract`，它回答的升级来自一份 `escalate{harness-defect}`
 * 测试决定。别的升级上同样的文字只是自由文本，不授权什么（与归约同一口径）。
 */
function contractReplacementAnswersOf(
  escalations: readonly Readonly<AuditedDemandEscalationSource>[],
  decisionRecords: readonly Readonly<AuditedDemandDecisionRecordSource>[],
  reviewDecisionById: ReadonlyMap<string, Readonly<AuditedControllerReviewDecisionSource>>,
): readonly ContractReplacementAnswer[] {
  const answers: ContractReplacementAnswer[] = [];
  for (const decisionRecord of decisionRecords) {
    if (decisionRecord.decision.chosenOption !== TEST_CONTRACT_REPLACEMENT_OPTION) continue;
    const escalation = escalations.find(
      (entry) => entry.sourceEvent.eventId === decisionRecord.decision.escalationEventId,
    );
    const source = escalation?.escalation.source;
    if (escalation === undefined || source?.kind !== "review-decision") continue;
    const decision = reviewDecisionById.get(source.targetReviewDecisionId)?.decision;
    if (
      decision?.kind !== "WakeflowControllerTestReviewDecision" ||
      decision.escalation?.classification !== "harness-defect"
    ) {
      continue;
    }
    answers.push(
      Object.freeze({
        decisionRecord,
        escalation,
        sourceDecision: Object.freeze({
          targetTaskId: decision.targetTaskId,
          targetReviewDecisionId: decision.targetReviewDecisionId,
          decisionDigest: decision.decisionDigest,
        }),
      }),
    );
  }
  return Object.freeze(answers);
}

function taskPackageMatchesTargetSummary(
  taskPackage: Readonly<TaskPackage>,
  target: Readonly<DemandTargetTaskState>,
): boolean {
  if (
    (taskPackage.workType === "test") !== (target.workType === "test") ||
    taskPackage.targetTaskId !== target.targetTaskId ||
    taskPackage.assignment.windowId !== target.windowId
  ) {
    return false;
  }
  if (taskPackage.workType === "test") {
    return target.workType === "test";
  }
  return (
    target.workType !== "test" &&
    taskPackage.assignment.repositoryId === target.repositoryId &&
    taskPackage.commitExpectation === target.commitExpectation &&
    taskPackage.acceptanceAnchors.length === target.acceptanceAnchorIds.length &&
    taskPackage.acceptanceAnchors.every(
      (anchor, index) => anchor.anchorId === target.acceptanceAnchorIds[index],
    )
  );
}

export type DemandEventSourcingRepositoryErrorReason =
  | "input"
  | "not-found"
  | "stream"
  | "snapshot"
  | "operation-failure";

export class DemandEventSourcingRepositoryError extends ModuleError<DemandEventSourcingRepositoryErrorReason> {
  static override readonly code = "wakeflow-demand-event-sourcing-repository";
}

const fail: Fail<DemandEventSourcingRepositoryErrorReason> = failWith(
  DemandEventSourcingRepositoryError,
);

function replayCommits(
  initial: Readonly<DemandEventSourcingAggregate> | null,
  commits: readonly Readonly<DemandEventStreamCommit>[],
): Readonly<DemandEventSourcingAggregate> {
  let aggregate = initial;
  for (const [index, commit] of commits.entries()) {
    try {
      aggregate = applyDemandEventStreamCommit(aggregate, commit);
    } catch (error: unknown) {
      // 重放是纯计算：其中任何模块失败都说明这条提交不能接在聚合后面。
      if (error instanceof ModuleError) fail("stream", `$commits/${index}`, error);
      throw error;
    }
  }
  if (aggregate === null) fail("not-found", "$commits");
  return aggregate;
}

function targetResultSourceEvent(
  storedEvent: Readonly<DemandEventSourcingPersistedEventEnvelope>,
): Readonly<DemandTargetResultSourceEvent> {
  return Object.freeze({
    eventId: storedEvent.eventId,
    eventDigest: computeDemandEventSourcingStoredEventDigest(storedEvent),
    streamRevision: storedEvent.streamRevision,
  });
}

function mapStoreError(error: unknown): never {
  if (error instanceof DemandFileEventStoreError) {
    if (
      error.reason === "stream-invalid" ||
      error.reason === "stream-changed" ||
      error.reason === "node-policy" ||
      error.reason === "capacity"
    ) {
      fail("stream", "$commits", error);
    }
    fail("operation-failure", "$eventStore", error);
  }
  if (error instanceof DemandFileEventSnapshotStoreError) {
    fail("operation-failure", "$snapshotStore", error);
  }
  throw error;
}

export class DemandEventSourcingRepository {
  readonly #eventStore: DemandFileEventStore;
  readonly #snapshotStore: DemandFileEventSnapshotStore;

  constructor(root: RootedDirectory) {
    this.#eventStore = new DemandFileEventStore(root);
    this.#snapshotStore = new DemandFileEventSnapshotStore(root);
  }

  /** 正常读取；不存在事件流时返回 `null`，读取过程中绝不创建或修复快照。 */
  async load(options?: {
    readonly signal?: AbortSignal;
  }): Promise<Readonly<LoadedDemandEventSourcingAggregate> | null> {
    const signal = options?.signal;
    // 快照是可重建缓存：并发的检查点刷新会让一次快照目录读取报告
    // stream-changed，此时立即重读一次；仍失败（含崩溃残留的暂存文件）则视为
    // 本次没有可用快照，退回完整重放并以 `snapshotStatus: "invalid"` 报告。
    // 缓存问题绝不变成加载失败；只有中止照常上抛。
    let observations: Readonly<DemandFileEventSnapshotReadResult> = Object.freeze({
      snapshots: Object.freeze([]),
    });
    let snapshotStoreFailed = false;
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        observations = await this.#snapshotStore.readSnapshots(
          signal === undefined ? undefined : { signal },
        );
        snapshotStoreFailed = false;
        break;
      } catch (error: unknown) {
        if (!(error instanceof DemandFileEventSnapshotStoreError)) mapStoreError(error);
        snapshotStoreFailed = true;
      }
    }
    const valid = observations.snapshots
      .filter((entry) => entry.status === "valid")
      .sort((left, right) => right.commitSequence - left.commitSequence);
    let snapshotAttemptFailed = observations.snapshots.some((entry) => entry.status === "invalid");
    if (snapshotStoreFailed) snapshotAttemptFailed = true;

    for (const observation of valid) {
      if (observation.status !== "valid") continue;
      try {
        const tail = await this.#eventStore.readCommitsAfter(
          {
            commitSequence: observation.snapshot.commitSequence,
            streamRevision: observation.snapshot.streamRevision,
            lastCommitDigest: observation.snapshot.lastCommitDigest,
          },
          signal === undefined ? undefined : { signal },
        );
        let aggregate = restoreDemandEventSourcingSnapshot(observation.snapshot, tail.anchorCommit);
        aggregate = replayCommits(aggregate, tail.commits);
        return Object.freeze({
          aggregate,
          snapshotStatus: "used" as const,
          snapshotCommitSequence: observation.snapshot.commitSequence,
          replayedCommitCount: tail.commits.length,
        });
      } catch (error: unknown) {
        if (error instanceof DemandEventSourcingSnapshotError) {
          snapshotAttemptFailed = true;
          continue;
        }
        if (error instanceof DemandFileEventStoreError && error.reason === "stream-invalid") {
          snapshotAttemptFailed = true;
          continue;
        }
        if (error instanceof DemandFileEventStoreError) mapStoreError(error);
        throw error;
      }
    }

    let stream: Awaited<ReturnType<DemandFileEventStore["readCommits"]>>;
    try {
      stream = await this.#eventStore.readCommits(signal === undefined ? undefined : { signal });
    } catch (error: unknown) {
      mapStoreError(error);
    }
    if (stream.commits.length === 0) {
      if (observations.snapshots.length !== 0) fail("stream", "$snapshots");
      return null;
    }
    const aggregate = replayCommits(null, stream.commits);
    return Object.freeze({
      aggregate,
      snapshotStatus: snapshotAttemptFailed ? ("invalid" as const) : ("missing" as const),
      snapshotCommitSequence: null,
      replayedCommitCount: stream.commits.length,
    });
  }

  /** 从提交 1 开始完整验证摘要链、事件转换和每一步结果状态。 */
  async audit(options?: {
    readonly signal?: AbortSignal;
  }): Promise<Readonly<AuditedDemandEventSourcingAggregate>> {
    const signal = options?.signal;
    let stream: Awaited<ReturnType<DemandFileEventStore["readCommits"]>>;
    try {
      stream = await this.#eventStore.readCommits(signal === undefined ? undefined : { signal });
    } catch (error: unknown) {
      mapStoreError(error);
    }
    if (stream.commits.length === 0) fail("not-found", "$commits");
    return Object.freeze({
      aggregate: replayCommits(null, stream.commits),
      replayedCommitCount: stream.commits.length,
      writers: Object.freeze(stream.commits.map((commit) => commit.writer ?? null)),
    });
  }

  /**
   * 每条提交的写者戳，按 commitSequence（缺席为 `null`；空流为空列表）。只读提交、不回放事件：
   * verify 的 `artifact-older-than-stream` 门拿它求流里写者版本的最高值（C11 的版本轴）。
   */
  async readWriters(options?: {
    readonly signal?: AbortSignal;
  }): Promise<readonly (Readonly<WakeflowArtifactWriterStamp> | null)[]> {
    const signal = options?.signal;
    let stream: Awaited<ReturnType<DemandFileEventStore["readCommits"]>>;
    try {
      stream = await this.#eventStore.readCommits(signal === undefined ? undefined : { signal });
    } catch (error: unknown) {
      mapStoreError(error);
    }
    return Object.freeze(stream.commits.map((commit) => commit.writer ?? null));
  }

  /**
   * 从提交1开始只扫描一次完整事件流，同时返回TaskPackage与TargetResult历史来源。
   *
   * 该查询不创建持久化读模型，也不解释Result的上层用途。Aggregate仍是current
   * selector；历史数组只提供消费者重建当前投影所需的不可变完整载荷。
   */
  async auditTargetResultHistory(options?: {
    readonly signal?: AbortSignal;
  }): Promise<Readonly<AuditedDemandTargetResultHistory>> {
    const signal = options?.signal;
    let stream: Awaited<ReturnType<DemandFileEventStore["readCommits"]>>;
    try {
      stream = await this.#eventStore.readCommits(signal === undefined ? undefined : { signal });
    } catch (error: unknown) {
      mapStoreError(error);
    }
    return DemandEventSourcingRepository.auditTargetResultHistoryOfCommits(stream.commits);
  }

  /**
   * 对一段已读出的完整提交序列做同一套历史审计（§13.130）。ledger 归档包里的提交由归档读取路径读出
   * （节点是可移植模式，不走私有事件存储），审计规则只有这一份。
   */
  static auditTargetResultHistoryOfCommits(
    commits: readonly Readonly<DemandEventStreamCommit>[],
  ): Readonly<AuditedDemandTargetResultHistory> {
    if (commits.length === 0) fail("not-found", "$commits");
    const aggregate = replayCommits(null, commits);
    const taskPackages: Readonly<AuditedTargetTaskPackageSource>[] = [];
    const targetResults: Readonly<AuditedTargetResultSource>[] = [];
    const targetReviewDecisions: Readonly<AuditedControllerReviewDecisionSource>[] = [];
    const productDefectRemediationAuthorizations: Readonly<AuditedProductDefectRemediationAuthorizationSource>[] =
      [];
    const escalations: Readonly<AuditedDemandEscalationSource>[] = [];
    const decisionRecords: Readonly<AuditedDemandDecisionRecordSource>[] = [];
    const managedEvidence: Readonly<AuditedManagedEvidenceSource>[] = [];
    const taskPackageIds = new Set<string>();
    const targetTaskIds = new Set<string>();
    const targetDeliveryIds = new Set<string>();
    const targetResultIds = new Set<string>();
    const resultActionIds = new Set<string>();
    const supersededResultIds = new Set<string>();
    const targetReviewDecisionIds = new Set<string>();
    const reviewedGenerationKeys = new Set<string>();
    const resumedDecisionIds = new Set<string>();
    /** 每份结果回调的当前代际，随重发事件推进；最终必须与聚合摘要一致。 */
    const callbackByResultId = new Map<
      string,
      Readonly<{
        readonly callbackId: string;
        readonly generation: number;
        readonly promptDigest: string;
        readonly issuedAt: string;
        readonly controllerWindowId: string;
        readonly bindingId: string;
      }>
    >();
    const productDefectRemediationIds = new Set<string>();
    const remediatedTestDecisionIds = new Set<string>();
    const storedEventByRevision = new Map<
      number,
      Readonly<DemandEventSourcingPersistedEventEnvelope>
    >();

    for (const commit of commits) {
      for (const storedEvent of commit.events) {
        storedEventByRevision.set(storedEvent.streamRevision, storedEvent);
        let event: ReturnType<typeof upcastDemandEventSourcingStoredEvent>;
        try {
          event = upcastDemandEventSourcingStoredEvent(storedEvent);
        } catch (error: unknown) {
          if (error instanceof ModuleError) fail("stream", "$events", error);
          throw error;
        }
        if (event.eventType === "tasking.target-task-planned") {
          const taskPackage = event.data.taskPackage;
          if (
            taskPackageIds.has(taskPackage.taskPackageId) ||
            targetTaskIds.has(taskPackage.targetTaskId)
          ) {
            fail("stream", "$events");
          }
          taskPackageIds.add(taskPackage.taskPackageId);
          targetTaskIds.add(taskPackage.targetTaskId);
          taskPackages.push(
            Object.freeze({
              sourceEvent: targetResultSourceEvent(storedEvent),
              taskPackage,
            }),
          );
          continue;
        }
        if (event.eventType === "delivery.delivery-prepared") {
          const deliveryId = event.data.envelope.deliveryId;
          if (targetDeliveryIds.has(deliveryId)) {
            fail("stream", "$events");
          }
          targetDeliveryIds.add(deliveryId);
          continue;
        }
        if (event.eventType === "result.target-result-recorded") {
          const result = event.data.result;
          // R5：同一声明至多两份结果——第二份必须点名第一份（已记录的序号 1 身份）。
          const supersede = result.supersedes !== undefined;
          if (
            targetResultIds.has(result.targetResultId) ||
            resultActionIds.has(result.delivery.fence.claimId) !== supersede ||
            (supersede &&
              (!targetResultIds.has(result.supersedes as string) ||
                supersededResultIds.has(result.supersedes as string)))
          ) {
            fail("stream", "$events");
          }
          if (supersede) supersededResultIds.add(result.supersedes as string);
          targetResultIds.add(result.targetResultId);
          resultActionIds.add(result.delivery.fence.claimId);
          callbackByResultId.set(result.targetResultId, event.data.callback);
          targetResults.push(
            Object.freeze({
              sourceEvent: targetResultSourceEvent(storedEvent),
              result,
              callback: event.data.callback,
              evidenceResolution: event.data.evidenceResolution,
              sessionPrompts: event.data.sessionPrompts ?? null,
            }),
          );
          continue;
        }
        if (event.eventType === "result.callback-reissued") {
          const reissue = event.data.reissue;
          const current = callbackByResultId.get(reissue.targetResultId);
          if (
            current === undefined ||
            current.callbackId !== reissue.callbackId ||
            current.generation !== reissue.previousGeneration ||
            current.promptDigest !== reissue.promptDigest
          ) {
            fail("stream", "$events");
          }
          callbackByResultId.set(reissue.targetResultId, reissue);
          continue;
        }
        if (event.eventType === "review.target-result-decided") {
          const decision = event.data.decision;
          const generationKey = [
            decision.reviewed.targetResultId,
            decision.reviewed.snapshotDigest,
          ].join("\u0000");
          if (
            targetReviewDecisionIds.has(decision.targetReviewDecisionId) ||
            reviewedGenerationKeys.has(generationKey)
          ) {
            fail("stream", "$events");
          }
          targetReviewDecisionIds.add(decision.targetReviewDecisionId);
          reviewedGenerationKeys.add(generationKey);
          // resumption 只指向同一目标上更早的 blocked 或 escalate 决定，且每份决定至多被续接一次。
          const resumption = decision.resumption;
          if (resumption !== null) {
            const previous = targetReviewDecisions.find(
              (entry) => entry.decision.targetReviewDecisionId === resumption.previousDecisionId,
            );
            if (
              previous === undefined ||
              previous.decision.targetTaskId !== decision.targetTaskId ||
              previous.decision.reviewed.targetResultId !== decision.reviewed.targetResultId ||
              resumedDecisionIds.has(resumption.previousDecisionId) ||
              (resumption.basis.kind === "condition-cleared") !==
                (previous.decision.decision === "blocked") ||
              (resumption.basis.kind === "decision-recorded" &&
                previous.decision.decision !== "escalate")
            ) {
              fail("stream", "$events");
            }
            resumedDecisionIds.add(resumption.previousDecisionId);
          }
          targetReviewDecisions.push(
            Object.freeze({
              sourceEvent: targetResultSourceEvent(storedEvent),
              decision,
              writer: commit.writer ?? null,
            }),
          );
          continue;
        }
        if (event.eventType === "lifecycle.demand-escalated") {
          escalations.push(
            Object.freeze({
              sourceEvent: targetResultSourceEvent(storedEvent),
              escalation: event.data.escalation,
              recordedAt: storedEvent.recordedAt,
            }),
          );
          continue;
        }
        if (event.eventType === "lifecycle.decision-recorded") {
          decisionRecords.push(
            Object.freeze({
              sourceEvent: targetResultSourceEvent(storedEvent),
              decision: event.data.decision,
              recordedAt: storedEvent.recordedAt,
            }),
          );
          continue;
        }
        if (event.eventType === "evidence.managed-evidence-recorded") {
          managedEvidence.push(
            Object.freeze({
              sourceEvent: targetResultSourceEvent(storedEvent),
              manifest: event.data.manifest,
            }),
          );
          continue;
        }
        if (event.eventType === "review.product-defect-remediation-authorized") {
          const authorization = event.data.authorization;
          if (
            productDefectRemediationIds.has(authorization.productDefectRemediationId) ||
            remediatedTestDecisionIds.has(
              authorization.source.testReviewDecision.targetReviewDecisionId,
            )
          ) {
            fail("stream", "$events");
          }
          productDefectRemediationIds.add(authorization.productDefectRemediationId);
          remediatedTestDecisionIds.add(
            authorization.source.testReviewDecision.targetReviewDecisionId,
          );
          productDefectRemediationAuthorizations.push(
            Object.freeze({
              sourceEvent: targetResultSourceEvent(storedEvent),
              authorization,
            }),
          );
        }
      }
    }

    const targetById = new Map(
      aggregate.state.targetTasks.map((target) => [target.targetTaskId, target] as const),
    );
    const taskPackageById = new Map(
      taskPackages.map((source) => [source.taskPackage.taskPackageId, source] as const),
    );
    const targetResultById = new Map(
      targetResults.map((source) => [source.result.targetResultId, source] as const),
    );
    const reviewDecisionById = new Map(
      targetReviewDecisions.map(
        (source) => [source.decision.targetReviewDecisionId, source] as const,
      ),
    );
    if (taskPackages.length !== targetById.size) fail("stream", "$events");
    for (const target of targetById.values()) {
      const taskPackageSource = taskPackageById.get(target.taskPackageId);
      if (
        taskPackageSource === undefined ||
        !taskPackageMatchesTargetSummary(taskPackageSource.taskPackage, target) ||
        computeTaskPackageDigest(taskPackageSource.taskPackage) !== target.taskPackageDigest ||
        taskPackageSource.sourceEvent.streamRevision > aggregate.streamRevision
      ) {
        fail("stream", "$events");
      }
      if (
        target.phase !== "result-reported" &&
        target.phase !== "test-result-reported" &&
        target.phase !== "accepted" &&
        target.phase !== "product-defect-rework-requested" &&
        target.phase !== "rework-requested" &&
        target.phase !== "escalated" &&
        target.phase !== "review-blocked" &&
        target.phase !== "test-accepted" &&
        target.phase !== "test-another-attempt-requested" &&
        target.phase !== "test-product-defect" &&
        target.phase !== "test-review-blocked" &&
        target.phase !== "test-escalated" &&
        target.phase !== "test-harness-defect" &&
        target.phase !== "test-contract-replaced"
      ) {
        continue;
      }
      const resultSource = targetResultById.get(target.currentDelivery.targetResult.targetResultId);
      if (
        resultSource === undefined ||
        (resultSource.result.workType === "test") !== (target.workType === "test") ||
        resultSource.result.targetTaskId !== target.targetTaskId ||
        resultSource.result.taskPackage.taskPackageId !== target.taskPackageId ||
        resultSource.result.taskPackage.digest !== target.taskPackageDigest ||
        resultSource.result.resultDigest !== target.currentDelivery.targetResult.resultDigest ||
        resultSource.result.report.outcome !== target.currentDelivery.targetResult.outcome ||
        resultSource.result.report.reportedAt !== target.currentDelivery.targetResult.reportedAt ||
        resultSource.sourceEvent.streamRevision > aggregate.streamRevision
      ) {
        fail("stream", "$events");
      }
      const callback = callbackByResultId.get(resultSource.result.targetResultId);
      const summary = target.currentDelivery.targetResult.callback;
      if (
        callback === undefined ||
        callback.callbackId !== summary.callbackId ||
        callback.generation !== summary.generation ||
        callback.promptDigest !== summary.promptDigest ||
        callback.issuedAt !== summary.issuedAt ||
        callback.controllerWindowId !== summary.controllerWindowId ||
        callback.bindingId !== summary.bindingId
      ) {
        fail("stream", "$events");
      }
      if (target.phase === "result-reported" || target.phase === "test-result-reported") {
        continue;
      }
      const decisionSource = reviewDecisionById.get(
        target.currentDelivery.reviewDecision.targetReviewDecisionId,
      );
      if (
        decisionSource === undefined ||
        (decisionSource.decision.kind === "WakeflowControllerTestReviewDecision") !==
          (target.workType === "test") ||
        decisionSource.decision.targetTaskId !== target.targetTaskId ||
        decisionSource.decision.reviewed.targetResultId !== resultSource.result.targetResultId ||
        decisionSource.decision.reviewed.targetResultDigest !== resultSource.result.resultDigest ||
        decisionSource.decision.decisionDigest !==
          target.currentDelivery.reviewDecision.decisionDigest ||
        decisionSource.decision.decision !== target.currentDelivery.reviewDecision.decision ||
        decisionSource.decision.controllerWindowId !==
          target.currentDelivery.reviewDecision.controllerWindowId ||
        decisionSource.decision.decidedAt !== target.currentDelivery.reviewDecision.decidedAt ||
        decisionSource.sourceEvent.streamRevision > aggregate.streamRevision ||
        (decisionSource.decision.kind === "WakeflowControllerTestReviewDecision" &&
          decisionSource.decision.decision === "escalate" &&
          !escalatedTestPhaseMatches(
            target.phase,
            decisionSource.decision.escalation?.classification,
          ))
      ) {
        fail("stream", "$events");
      }
    }
    for (const source of targetResults) {
      if (!targetById.has(source.result.targetTaskId)) {
        fail("stream", "$events");
      }
    }
    for (const source of targetReviewDecisions) {
      const target = targetById.get(source.decision.targetTaskId);
      if (
        target === undefined ||
        (source.decision.kind === "WakeflowControllerTestReviewDecision") !==
          (target.workType === "test")
      ) {
        fail("stream", "$events");
      }
    }
    assertHarnessDefectStepsNamed(targetReviewDecisions, targetResultById, supersededResultIds);
    const remediationById = new Map(
      productDefectRemediationAuthorizations.map(
        (source) => [source.authorization.productDefectRemediationId, source] as const,
      ),
    );
    for (const source of productDefectRemediationAuthorizations) {
      const authorization = source.authorization;
      const sourceDecision = reviewDecisionById.get(
        authorization.source.testReviewDecision.targetReviewDecisionId,
      );
      const sourceTestPackage = taskPackageById.get(
        authorization.source.testTaskPackage.taskPackageId,
      );
      const priorStoredEvent = storedEventByRevision.get(authorization.source.streamRevision);
      const decision = sourceDecision?.decision;
      const escalatedResult = targetResultById.get(
        authorization.source.targetResult.targetResultId,
      );
      const remediation =
        decision?.kind === "WakeflowControllerTestReviewDecision" &&
        decision.escalation?.classification === "product-defect"
          ? decision.escalation.remediation
          : undefined;
      // Validate the scope the persisted decision actually authorized, not all
      // failures in its report. This also preserves older valid v1 authorizations
      // whose decision explicitly mapped the whole failed set.
      const authorizedStepIds = new Set(
        remediation?.affectedTargets.flatMap((target) => target.failedStepIds) ?? [],
      );
      const expectedFailedSteps =
        escalatedResult?.result.workType === "test"
          ? escalatedResult.result.report.steps
              .filter((step) => step.verdict === "fail" && authorizedStepIds.has(step.stepId))
              .map((step) => ({ stepId: step.stepId, observed: step.observed }))
          : [];
      if (
        decision === undefined ||
        decision.kind !== "WakeflowControllerTestReviewDecision" ||
        decision.decision !== "escalate" ||
        remediation === undefined ||
        authorization.authorizationRationale !== remediation.authorizationRationale ||
        decision.programId !== authorization.programId ||
        decision.demandId !== authorization.demandId ||
        decision.controllerWindowId !== authorization.controllerWindowId ||
        decision.targetTaskId !== authorization.source.testTargetTaskId ||
        decision.decisionDigest !== authorization.source.testReviewDecision.decisionDigest ||
        decision.decidedAt !== authorization.source.testReviewDecision.decidedAt ||
        decision.reviewed.targetResultId !== authorization.source.targetResult.targetResultId ||
        decision.reviewed.targetResultDigest !== authorization.source.targetResult.resultDigest ||
        decision.testExecution.testAttemptId !== authorization.source.testAttemptId ||
        sourceDecision?.sourceEvent.streamRevision !== authorization.source.streamRevision ||
        source.sourceEvent.streamRevision !== authorization.source.streamRevision + 1 ||
        priorStoredEvent?.resultingStateDigest !== authorization.source.stateDigest ||
        sourceTestPackage === undefined ||
        sourceTestPackage.taskPackage.workType !== "test" ||
        computeTaskPackageDigest(sourceTestPackage.taskPackage) !==
          authorization.source.testTaskPackage.taskPackageDigest ||
        sourceTestPackage.taskPackage.targetTaskId !== authorization.source.testTargetTaskId ||
        sourceTestPackage.sourceEvent.streamRevision >= authorization.source.streamRevision ||
        expectedFailedSteps.length !== authorization.failedSteps.length ||
        expectedFailedSteps.some((step, index) => {
          const projected = authorization.failedSteps[index];
          return (
            projected === undefined ||
            projected.stepId !== step.stepId ||
            projected.observed !== step.observed
          );
        }) ||
        remediation.affectedTargets.length !== authorization.affectedTargets.length ||
        remediation.affectedTargets.some((declared) => {
          const affected = authorization.affectedTargets.find(
            (entry) => entry.baseline.targetTaskId === declared.targetTaskId,
          );
          return (
            affected === undefined ||
            affected.correctionObjective !== declared.correctionObjective ||
            affected.failedStepIds.length !== declared.failedStepIds.length ||
            declared.failedStepIds.some((stepId) => !affected.failedStepIds.includes(stepId))
          );
        })
      ) {
        fail("stream", "$events");
      }
      const baselineByTarget = new Map(
        sourceTestPackage.taskPackage.implementationBaselines.map(
          (baseline) => [baseline.targetTaskId, baseline] as const,
        ),
      );
      for (const affected of authorization.affectedTargets) {
        const baseline = affected.baseline;
        const packageBaseline = baselineByTarget.get(baseline.targetTaskId);
        const taskPackageSource = taskPackageById.get(baseline.taskPackageId);
        const resultSource = targetResultById.get(baseline.targetResultId);
        const reviewSource = reviewDecisionById.get(baseline.targetReviewDecisionId);
        if (
          packageBaseline === undefined ||
          packageBaseline.taskPackageId !== baseline.taskPackageId ||
          packageBaseline.taskPackageDigest !== baseline.taskPackageDigest ||
          packageBaseline.repositoryId !== baseline.repositoryId ||
          packageBaseline.windowId !== baseline.windowId ||
          packageBaseline.targetResultId !== baseline.targetResultId ||
          packageBaseline.resultDigest !== baseline.resultDigest ||
          packageBaseline.targetReviewDecisionId !== baseline.targetReviewDecisionId ||
          packageBaseline.decisionDigest !== baseline.decisionDigest ||
          taskPackageSource?.taskPackage.targetTaskId !== baseline.targetTaskId ||
          taskPackageSource.taskPackage.workType !== "implementation" ||
          computeTaskPackageDigest(taskPackageSource.taskPackage) !== baseline.taskPackageDigest ||
          resultSource?.result.targetTaskId !== baseline.targetTaskId ||
          resultSource.result.workType !== "implementation" ||
          resultSource.result.resultDigest !== baseline.resultDigest ||
          reviewSource?.decision.kind !== "WakeflowControllerImplementationReviewDecision" ||
          reviewSource.decision.decision !== "accept" ||
          reviewSource.decision.targetTaskId !== baseline.targetTaskId ||
          reviewSource.decision.decisionDigest !== baseline.decisionDigest ||
          reviewSource.sourceEvent.streamRevision >= source.sourceEvent.streamRevision
        ) {
          fail("stream", "$events");
        }
      }
    }
    // 每份缺陷修复授权至多被一个 retest 谱系的 test 任务包消费，且消费发生在授权之后；每份"换合同"的回答
    // （1.4.11 B4）至多被一个 contract-replacement 谱系的 test 任务包消费，消费在回答之后，被换掉的是那一代。
    const replacements = contractReplacementAnswersOf(
      escalations,
      decisionRecords,
      reviewDecisionById,
    );
    const replacementByDecisionEventId = new Map(
      replacements.map((answer) => [answer.decisionRecord.sourceEvent.eventId, answer] as const),
    );
    const consumedRemediationIds = new Set<string>();
    const consumedReplacementIds = new Set<string>();
    for (const source of taskPackages) {
      const taskPackage = source.taskPackage;
      if (taskPackage.workType !== "test" || taskPackage.lineage === null) {
        continue;
      }
      const lineage = taskPackage.lineage;
      const previousTestTarget = targetById.get(lineage.retestsTargetTaskId);
      if (lineage.kind === "contract-replacement") {
        const answer = replacementByDecisionEventId.get(lineage.decisionEventId);
        if (
          answer === undefined ||
          answer.escalation.sourceEvent.eventId !== lineage.escalationEventId ||
          answer.sourceDecision.targetTaskId !== lineage.retestsTargetTaskId ||
          answer.decisionRecord.sourceEvent.streamRevision >= source.sourceEvent.streamRevision ||
          previousTestTarget?.workType !== "test" ||
          previousTestTarget.phase !== "test-contract-replaced" ||
          consumedReplacementIds.has(lineage.decisionEventId)
        ) {
          fail("stream", "$events");
        }
        consumedReplacementIds.add(lineage.decisionEventId);
        continue;
      }
      const remediationSource = remediationById.get(lineage.productDefectRemediationId);
      if (
        remediationSource === undefined ||
        remediationSource.authorization.authorizationDigest !== lineage.authorizationDigest ||
        remediationSource.authorization.source.testTargetTaskId !== lineage.retestsTargetTaskId ||
        remediationSource.sourceEvent.streamRevision >= source.sourceEvent.streamRevision ||
        previousTestTarget?.workType !== "test" ||
        previousTestTarget.phase !== "test-product-defect" ||
        consumedRemediationIds.has(lineage.productDefectRemediationId)
      ) {
        fail("stream", "$events");
      }
      consumedRemediationIds.add(lineage.productDefectRemediationId);
    }
    const pendingTestRetest = aggregate.state.pendingTestRetest;
    const unconsumedRemediations = productDefectRemediationAuthorizations.filter(
      (source) => !consumedRemediationIds.has(source.authorization.productDefectRemediationId),
    );
    const unconsumedReplacements = replacements.filter(
      (answer) => !consumedReplacementIds.has(answer.decisionRecord.sourceEvent.eventId),
    );
    if (pendingTestRetest === undefined) {
      if (unconsumedRemediations.length !== 0 || unconsumedReplacements.length !== 0) {
        fail("stream", "$events");
      }
    } else if (pendingTestRetest.kind === "test-contract-replacement") {
      const answer = unconsumedReplacements[0];
      if (
        unconsumedRemediations.length !== 0 ||
        unconsumedReplacements.length !== 1 ||
        answer === undefined ||
        answer.decisionRecord.sourceEvent.eventId !==
          pendingTestRetest.userDecision.decisionEventId ||
        answer.escalation.sourceEvent.eventId !==
          pendingTestRetest.userDecision.escalationEventId ||
        answer.sourceDecision.targetTaskId !== pendingTestRetest.previousTestTarget.targetTaskId ||
        answer.sourceDecision.targetReviewDecisionId !==
          pendingTestRetest.testReviewDecision.targetReviewDecisionId ||
        answer.sourceDecision.decisionDigest !== pendingTestRetest.testReviewDecision.decisionDigest
      ) {
        fail("stream", "$events");
      }
    } else {
      const source = unconsumedRemediations[0];
      if (
        unconsumedReplacements.length !== 0 ||
        unconsumedRemediations.length !== 1 ||
        source === undefined ||
        source.authorization.productDefectRemediationId !==
          pendingTestRetest.productDefectRemediation.productDefectRemediationId ||
        source.authorization.authorizationDigest !==
          pendingTestRetest.productDefectRemediation.authorizationDigest ||
        source.authorization.source.testTargetTaskId !==
          pendingTestRetest.previousTestTarget.targetTaskId ||
        source.authorization.source.testTaskPackage.taskPackageId !==
          pendingTestRetest.previousTestTarget.taskPackageId ||
        source.authorization.source.testTaskPackage.taskPackageDigest !==
          pendingTestRetest.previousTestTarget.taskPackageDigest ||
        source.authorization.source.testReviewDecision.targetReviewDecisionId !==
          pendingTestRetest.testReviewDecision.targetReviewDecisionId ||
        source.authorization.source.testReviewDecision.decisionDigest !==
          pendingTestRetest.testReviewDecision.decisionDigest
      ) {
        fail("stream", "$events");
      }
    }
    for (const target of aggregate.state.targetTasks) {
      if (target.phase !== "product-defect-rework-requested") continue;
      const source = remediationById.get(
        target.productDefectRemediation.productDefectRemediationId,
      );
      const affected = source?.authorization.affectedTargets.find(
        (entry) => entry.baseline.targetTaskId === target.targetTaskId,
      );
      if (
        source === undefined ||
        affected === undefined ||
        source.authorization.authorizationDigest !==
          target.productDefectRemediation.authorizationDigest ||
        source.authorization.source.testReviewDecision.targetReviewDecisionId !==
          target.productDefectRemediation.testReviewDecisionId ||
        source.authorization.source.testReviewDecision.decisionDigest !==
          target.productDefectRemediation.testReviewDecisionDigest ||
        source.authorization.authorizedAt !== target.productDefectRemediation.authorizedAt ||
        affected.correctionObjective !== target.productDefectRemediation.correctionObjective ||
        affected.failedStepIds.length !== target.productDefectRemediation.failedStepIds.length ||
        affected.failedStepIds.some(
          (id, index) => id !== target.productDefectRemediation.failedStepIds[index],
        )
      ) {
        fail("stream", "$events");
      }
    }
    return Object.freeze({
      aggregate,
      taskPackages: Object.freeze(taskPackages),
      targetResults: Object.freeze(targetResults),
      targetReviewDecisions: Object.freeze(targetReviewDecisions),
      productDefectRemediationAuthorizations: Object.freeze(productDefectRemediationAuthorizations),
      escalations: Object.freeze(escalations),
      decisionRecords: Object.freeze(decisionRecords),
      managedEvidence: Object.freeze(managedEvidence),
      replayedCommitCount: commits.length,
    });
  }

  /**
   * 从当前聚合（快照加尾部）与身份索引定位（索引不可用时退回完整读取），按不可变 TaskPackage 身份定位唯一规划事件。
   *
   * 本查询只为可重建投影提供权威来源；它不读取投影文件，也不把 Aggregate 摘要
   * 反向扩展成 TaskPackage 内容。
   */
  async findTargetTaskPlannedEvent(
    taskPackageId: WakeflowDurableId<"task-package">,
    options?: { readonly signal?: AbortSignal },
  ): Promise<Readonly<LocatedTargetTaskPlannedEvent> | null> {
    const signal = options?.signal;
    const found = await this.#findUniqueEvent(
      "tasking.target-task-planned",
      (event) =>
        event.eventType === "tasking.target-task-planned" &&
        event.data.taskPackage.taskPackageId === taskPackageId,
      signal,
    );
    if (found === null) return null;
    const aggregate = found.aggregate;
    if (found.event.eventType !== "tasking.target-task-planned") fail("stream", "$events");
    const located: Readonly<LocatedTargetTaskPlannedEvent> = Object.freeze({
      storedEvent: found.storedEvent,
      event: found.event,
    });
    const taskPackage = located.event.data.taskPackage;
    const summary = aggregate.state.targetTasks.find(
      (entry) => entry.taskPackageId === taskPackageId,
    );
    if (
      summary === undefined ||
      !taskPackageMatchesTargetSummary(taskPackage, summary) ||
      summary.taskPackageDigest !== computeTaskPackageDigest(taskPackage) ||
      located.storedEvent.streamRevision > aggregate.streamRevision
    ) {
      fail("stream", "$events");
    }
    return located;
  }

  /** 从当前聚合（快照加尾部）与身份索引定位（索引不可用时退回完整读取），按投递身份定位唯一 prepared 事件（信封）。 */
  async findDeliveryPreparedEvent(
    deliveryId: WakeflowDurableId<"target-delivery">,
    options?: { readonly signal?: AbortSignal },
  ): Promise<Readonly<LocatedDeliveryPreparedEvent> | null> {
    const signal = options?.signal;
    const found = await this.#findUniqueEvent(
      "delivery.delivery-prepared",
      (event) =>
        event.eventType === "delivery.delivery-prepared" &&
        event.data.envelope.deliveryId === deliveryId,
      signal,
    );
    if (found === null) return null;
    const aggregate = found.aggregate;
    if (found.event.eventType !== "delivery.delivery-prepared") fail("stream", "$events");
    const located: Readonly<LocatedDeliveryPreparedEvent> = Object.freeze({
      storedEvent: found.storedEvent,
      event: found.event,
    });
    const envelope = located.event.data.envelope;
    const target = aggregate.state.targetTasks.find(
      (entry) => entry.targetTaskId === envelope.target.targetTaskId,
    );
    if (
      aggregate.demandId !== envelope.demandId ||
      target === undefined ||
      target.taskPackageId !== envelope.target.taskPackageId ||
      target.taskPackageDigest !== envelope.target.taskPackageDigest ||
      target.windowId !== envelope.route.windowId ||
      located.storedEvent.streamRevision !== envelope.fence.expectedStreamRevision + 1 ||
      located.storedEvent.streamRevision > aggregate.streamRevision
    ) {
      fail("stream", "$events");
    }
    return located;
  }

  /** 从当前聚合（快照加尾部）与身份索引定位（索引不可用时退回完整读取），按投递身份收集全部 outcome 事件（按流修订号升序）。 */
  async findDeliveryOutcomeRecordedEvents(
    deliveryId: WakeflowDurableId<"target-delivery">,
    options?: { readonly signal?: AbortSignal },
  ): Promise<readonly Readonly<LocatedDeliveryOutcomeRecordedEvent>[]> {
    const signal = options?.signal;
    const aggregate = await this.#currentAggregate(signal);
    if (aggregate === null) return Object.freeze([]);
    const located: Readonly<LocatedDeliveryOutcomeRecordedEvent>[] = [];
    for (const storedEvent of await this.#storedEventsOfType(
      aggregate,
      "delivery.delivery-outcome-recorded",
      signal,
    )) {
      let event: ReturnType<typeof upcastDemandEventSourcingStoredEvent>;
      try {
        event = upcastDemandEventSourcingStoredEvent(storedEvent);
      } catch (error: unknown) {
        if (error instanceof ModuleError) fail("stream", "$events", error);
        throw error;
      }
      if (
        event.eventType !== "delivery.delivery-outcome-recorded" ||
        event.data.outcome.deliveryId !== deliveryId
      ) {
        continue;
      }
      if (storedEvent.streamRevision > aggregate.streamRevision) fail("stream", "$events");
      located.push(Object.freeze({ storedEvent, event }));
    }
    located.sort(
      (left, right) => left.storedEvent.streamRevision - right.storedEvent.streamRevision,
    );
    return Object.freeze(located);
  }

  /** 从当前聚合（快照加尾部）与身份索引定位（索引不可用时退回完整读取），按Action/Claim身份定位唯一TargetResult Event。 */
  async findTargetResultRecordedEvent(
    claimId: WakeflowDurableId<"work-claim">,
    options?: { readonly signal?: AbortSignal },
  ): Promise<Readonly<LocatedTargetResultRecordedEvent> | null> {
    const signal = options?.signal;
    const found = await this.#findUniqueEvent(
      "result.target-result-recorded",
      (event) =>
        event.eventType === "result.target-result-recorded" &&
        event.data.result.delivery.fence.claimId === claimId,
      signal,
    );
    if (found === null) return null;
    const aggregate = found.aggregate;
    if (found.event.eventType !== "result.target-result-recorded") fail("stream", "$events");
    const located: Readonly<LocatedTargetResultRecordedEvent> = Object.freeze({
      storedEvent: found.storedEvent,
      event: found.event,
    });
    if (located.storedEvent.streamRevision > aggregate.streamRevision) {
      fail("stream", "$events");
    }
    return located;
  }

  /** 通过快照加尾部得到当前聚合；不存在事件流时返回 `null`。 */
  async #currentAggregate(
    signal: AbortSignal | undefined,
  ): Promise<Readonly<DemandEventSourcingAggregate> | null> {
    const loaded = await this.load(signal === undefined ? undefined : { signal });
    return loaded?.aggregate ?? null;
  }

  /**
   * 收集某一事件类型的全部持久化事件：索引可用时只读命中的提交文件，并用索引里的
   * 提交摘要复验；索引落后于聚合的尾部提交逐个补读；索引不可用则退回完整读取。
   */
  async #storedEventsOfType(
    aggregate: Readonly<DemandEventSourcingAggregate>,
    eventType: DemandUncommittedEvent["eventType"],
    signal: AbortSignal | undefined,
  ): Promise<readonly Readonly<DemandEventSourcingPersistedEventEnvelope>[]> {
    const located = await this.#eventStore.readIndex(
      aggregate.demandId,
      signal === undefined ? undefined : { signal },
    );
    if (located !== null && located.index.commitSequence <= aggregate.commitSequence) {
      const sequences = new Set<number>(located.index.byType[eventType] ?? []);
      for (
        let sequence = located.index.commitSequence + 1;
        sequence <= aggregate.commitSequence;
        sequence += 1
      ) {
        sequences.add(sequence);
      }
      const collected: Readonly<DemandEventSourcingPersistedEventEnvelope>[] = [];
      let consistent = true;
      for (const sequence of [...sequences].sort((left, right) => left - right)) {
        let commit: Awaited<ReturnType<DemandFileEventStore["readCommitAt"]>>;
        try {
          commit = await this.#eventStore.readCommitAt(
            sequence,
            signal === undefined ? undefined : { signal },
          );
        } catch (error: unknown) {
          mapStoreError(error);
        }
        const expectedDigest = located.index.digests[String(sequence)];
        if (
          commit === null ||
          (expectedDigest !== undefined &&
            computeDemandEventStreamCommitDigest(commit) !== expectedDigest)
        ) {
          consistent = false;
          break;
        }
        for (const storedEvent of commit.events) {
          if (storedEvent.eventType === eventType) collected.push(storedEvent);
        }
      }
      if (consistent) return Object.freeze(collected);
    }
    let stream: Awaited<ReturnType<DemandFileEventStore["readCommits"]>>;
    try {
      stream = await this.#eventStore.readCommits(signal === undefined ? undefined : { signal });
    } catch (error: unknown) {
      mapStoreError(error);
    }
    // 完整读取可能看到 load() 之后并发追加的提交；只保留聚合已覆盖的提交。
    return Object.freeze(
      stream.commits
        .filter((commit) => commit.commitSequence <= aggregate.commitSequence)
        .flatMap((commit) =>
          commit.events.filter((storedEvent) => storedEvent.eventType === eventType),
        ),
    );
  }

  /** 按类型与匹配条件定位唯一事件；匹配到多个即事件流不合法。 */
  async #findUniqueEvent(
    eventType: DemandUncommittedEvent["eventType"],
    matches: (event: Readonly<DemandUncommittedEvent>) => boolean,
    signal: AbortSignal | undefined,
  ): Promise<Readonly<{
    readonly aggregate: Readonly<DemandEventSourcingAggregate>;
    readonly storedEvent: Readonly<DemandEventSourcingPersistedEventEnvelope>;
    readonly event: Readonly<DemandUncommittedEvent>;
  }> | null> {
    const aggregate = await this.#currentAggregate(signal);
    if (aggregate === null) return null;
    let located:
      | Readonly<{
          readonly storedEvent: Readonly<DemandEventSourcingPersistedEventEnvelope>;
          readonly event: Readonly<DemandUncommittedEvent>;
        }>
      | undefined;
    for (const storedEvent of await this.#storedEventsOfType(aggregate, eventType, signal)) {
      let event: ReturnType<typeof upcastDemandEventSourcingStoredEvent>;
      try {
        event = upcastDemandEventSourcingStoredEvent(storedEvent);
      } catch (error: unknown) {
        if (error instanceof ModuleError) fail("stream", "$events", error);
        throw error;
      }
      if (event.eventType !== eventType || !matches(event)) continue;
      if (located !== undefined) fail("stream", "$events");
      located = Object.freeze({ storedEvent, event });
    }
    if (located === undefined) return null;
    return Object.freeze({ aggregate, ...located });
  }

  /** 仅为命令重试解析 `commitId`；普通加载不会因此扫描历史。 */
  async findCommitById(
    commitId: WakeflowDurableId<"demand-event-commit">,
    options?: { readonly signal?: AbortSignal },
  ): Promise<Readonly<DemandEventStreamCommit> | null> {
    const signal = options?.signal;
    const located = await this.#eventStore.readIndex(
      null,
      signal === undefined ? undefined : { signal },
    );
    const indexedSequence = located?.index.commits[commitId];
    if (indexedSequence !== undefined) {
      let commit: Awaited<ReturnType<DemandFileEventStore["readCommitAt"]>>;
      try {
        commit = await this.#eventStore.readCommitAt(
          indexedSequence,
          signal === undefined ? undefined : { signal },
        );
      } catch (error: unknown) {
        mapStoreError(error);
      }
      if (commit !== null && commit.commitId === commitId) return commit;
    }
    let stream: Awaited<ReturnType<DemandFileEventStore["readCommits"]>>;
    try {
      stream = await this.#eventStore.readCommits(signal === undefined ? undefined : { signal });
    } catch (error: unknown) {
      mapStoreError(error);
    }
    return stream.commits.find((commit) => commit.commitId === commitId) ?? null;
  }

  /**
   * 按客户端幂等键定位提交。
   *
   * 键在索引里：读那一条提交，并核对它确实带着这个键。键不在索引里：调用方给了已加载的聚合、索引又接得上
   * 它所在的摘要链时，不在索引里就是索引覆盖的那段前缀没有绑定，只读索引之后的提交（open-items K19）；
   * 其余情形——没有聚合、没有可用的索引、索引接不上——读完整条流。索引从不是权威：它说"有"要由那条提交
   * 证实，它说"没有"只在它的头被证明落在这条流的摘要链上时才算数。
   */
  async findCommitByIdempotencyKey(
    key: string,
    options?: {
      readonly signal?: AbortSignal;
      /** 调用方已经加载的聚合；给了它，没绑定过的键才可能只读索引之后的尾部。 */
      readonly loaded?: Readonly<DemandEventSourcingAggregate> | null;
    },
  ): Promise<Readonly<DemandEventStreamCommit> | null> {
    const signal = options?.signal;
    const loaded = options?.loaded ?? null;
    const located = await this.#eventStore.readIndex(
      loaded?.demandId ?? null,
      signal === undefined ? undefined : { signal },
    );
    const index = located?.index ?? null;
    // 幂等键是调用方给的词：只认索引字典的自有键，且值必须是提交序号；`constructor`、
    // `toString`、`__proto__` 这类名字不能把原型上的函数当成序号去读提交（R-ROOT-01）。
    if (index !== null && Object.hasOwn(index.keys, key)) {
      const indexedSequence = index.keys[key];
      if (
        indexedSequence !== undefined &&
        Number.isSafeInteger(indexedSequence) &&
        indexedSequence >= 1
      ) {
        let commit: Awaited<ReturnType<DemandFileEventStore["readCommitAt"]>>;
        try {
          commit = await this.#eventStore.readCommitAt(
            indexedSequence,
            signal === undefined ? undefined : { signal },
          );
        } catch (error: unknown) {
          mapStoreError(error);
        }
        if (commit !== null && commit.idempotency?.key === key) return commit;
      }
    } else if (index !== null && loaded !== null && key !== KEY_DROPPED_BY_EARLY_INDEXES) {
      const tail = await this.#commitsAfterIndex(index, loaded, signal);
      if (tail !== null) return tail.find((commit) => commit.idempotency?.key === key) ?? null;
    }
    let stream: Awaited<ReturnType<DemandFileEventStore["readCommits"]>>;
    try {
      stream = await this.#eventStore.readCommits(signal === undefined ? undefined : { signal });
    } catch (error: unknown) {
      mapStoreError(error);
    }
    return stream.commits.find((commit) => commit.idempotency?.key === key) ?? null;
  }

  /**
   * 索引之后的提交；索引接不上 `loaded` 所在的摘要链时返回 `null`，由调用方读完整条流。
   *
   * "接得上"是说索引的头（第 `index.commitSequence` 条提交，摘要 `index.lastCommitDigest`）就是聚合的头，
   * 或是它在摘要链上的祖先：
   * - 索引属于这条流：`index.streamId` 等于 `loaded.demandId`。
   * - 索引不超出聚合：`index.commitSequence <= loaded.commitSequence`。超出（聚合加载之后又有提交落账）时，
   *   聚合证明不了索引多出来的那一段。
   * - 两者停在同一条提交：`index.lastCommitDigest` 等于 `loaded.lastCommitDigest`。
   * - 索引落后：它之后的第一条提交以索引的头为前序（那条提交的 `previousCommitDigest` 与
   *   `expectedStreamRevision` 对 `index.lastCommitDigest` 与 `index.streamRevision`，由存储的尾部读取核对），
   *   尾部一直连到聚合的头，那一条的摘要等于 `loaded.lastCommitDigest`。
   *
   * 每条提交的摘要盖着前一条的摘要，所以头对上了，索引覆盖的那段前缀就是这条流的前缀；键字典是索引从那段
   * 前缀逐条并入的，追加准入查身份冲突用的是同一份信任（唯一丢过键的写法见 `KEY_DROPPED_BY_EARLY_INDEXES`）。
   * 读到的尾部可以超出聚合：聚合加载之后落账的提交也要查。
   */
  async #commitsAfterIndex(
    index: Readonly<StreamIndex>,
    loaded: Readonly<DemandEventSourcingAggregate>,
    signal: AbortSignal | undefined,
  ): Promise<readonly Readonly<DemandEventStreamCommit>[] | null> {
    const lag = loaded.commitSequence - index.commitSequence;
    if (
      index.streamId !== loaded.demandId ||
      index.lastCommitDigest === null ||
      lag < 0 ||
      (lag === 0 && index.lastCommitDigest !== loaded.lastCommitDigest)
    ) {
      return null;
    }
    let tail: readonly Readonly<DemandEventStreamCommit>[];
    try {
      const read = await this.#eventStore.readCommitsLinkedAfter(
        {
          demandId: index.streamId,
          commitSequence: index.commitSequence,
          streamRevision: index.streamRevision,
          commitDigest: index.lastCommitDigest,
        },
        signal === undefined ? undefined : { signal },
      );
      tail = read.commits;
    } catch (error: unknown) {
      // 尾部接不上索引的头，或读的时候在变：这里不下结论，完整读取会说出这条流的实际状况。
      if (error instanceof DemandFileEventStoreError) return null;
      throw error;
    }
    if (lag > 0) {
      const head = tail[lag - 1];
      if (
        head === undefined ||
        computeDemandEventStreamCommitDigest(head) !== loaded.lastCommitDigest
      ) {
        return null;
      }
    }
    return tail;
  }

  /** 持久追加一条已经由决策器和状态演进逻辑完整准备的不可变提交记录。 */
  async appendPreparedCommit(
    prepared: Readonly<PreparedDemandEventStreamCommit>,
    options?: { readonly signal?: AbortSignal },
  ): Promise<Readonly<DemandFileEventStoreAppendReceipt>> {
    const signal = options?.signal;
    return this.#eventStore.append(prepared, signal === undefined ? undefined : { signal });
  }

  /** 显式发布当前聚合的不可变检查点；该操作不属于加载副作用。 */
  async publishSnapshot(
    aggregate: Readonly<DemandEventSourcingAggregate>,
    options?: { readonly signal?: AbortSignal },
  ): Promise<Readonly<DemandFileEventSnapshotPublishReceipt>> {
    const signal = options?.signal;
    let snapshot: ReturnType<typeof createDemandEventSourcingSnapshot>;
    try {
      snapshot = createDemandEventSourcingSnapshot(aggregate);
    } catch (error: unknown) {
      if (error instanceof ModuleError) fail("input", "$aggregate", error);
      throw error;
    }
    try {
      return await this.#snapshotStore.publish(
        snapshot,
        signal === undefined ? undefined : { signal },
      );
    } catch (error: unknown) {
      if (error instanceof DemandFileEventSnapshotStoreError) {
        fail("snapshot", "$snapshot", error);
      }
      throw error;
    }
  }

  /**
   * 追加成功后刷新检查点：发布当前聚合的快照并退休更早的快照（ADR-0005）。
   * 快照是可重建缓存，退休失败只计数。
   */
  async refreshCheckpoints(
    aggregate: Readonly<DemandEventSourcingAggregate>,
    options?: { readonly signal?: AbortSignal },
  ): Promise<
    Readonly<{
      readonly snapshot: DemandFileEventSnapshotPublishReceipt["disposition"];
      readonly retiredSnapshots: number;
    }>
  > {
    const signal = options?.signal;
    const receipt = await this.publishSnapshot(
      aggregate,
      signal === undefined ? undefined : { signal },
    );
    let retiredSnapshots = 0;
    try {
      // 常态只退休恰好落到保留窗口之外的那一份；每隔一段做一次清扫兜底。
      if (
        await this.#snapshotStore.retireSnapshotAt(
          receipt.commitSequence - SNAPSHOT_RETENTION,
          signal === undefined ? undefined : { signal },
        )
      ) {
        retiredSnapshots += 1;
      }
      if (receipt.commitSequence % CHECKPOINT_SWEEP_INTERVAL === 0) {
        const sweep = await this.#snapshotStore.retireSnapshotsBefore(
          receipt.commitSequence - SNAPSHOT_RETENTION + 1,
          signal === undefined ? undefined : { signal },
        );
        retiredSnapshots += sweep.retired;
      }
    } catch (error: unknown) {
      // 退休失败只计数，但中止不是失败：照常上抛。
      if (!(error instanceof DemandFileEventSnapshotStoreError)) throw error;
    }
    return Object.freeze({ snapshot: receipt.disposition, retiredSnapshots });
  }
}
