import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import {
  compareWakeflowArtifactVersions,
  isWakeflowArtifactVersion,
  type WakeflowArtifactWriterStamp,
} from "../../kernel/wakeflow-artifact-identity.js";
import {
  buildDemandResultReviewSnapshotFromHistory,
  type DemandResultReviewTarget,
} from "../demand/demand-result-review-snapshot.js";
import { plannedTargetOrder } from "../demand/demand-planning-facts.js";
import { demandTestStepViews } from "../demand/demand-test-step-views.js";
import type {
  AuditedDemandTargetResultHistory,
  AuditedManagedEvidenceSource,
  AuditedTargetResultSource,
} from "../demand/event-sourcing/demand-event-sourcing-repository.js";
import { currentTestTargetsOf } from "../demand/model/demand-aggregate-state-model.js";
import { acceptanceCriterionLabel } from "../ledger/requirement-acceptance.js";
import {
  implementationReportAnchorResults,
  implementationReportOutsideInstructions,
} from "../result/implementation-target-result-report.js";
import type { ControllerReviewDecision } from "../review/controller-review-decision.js";
import type {
  ImplementationTaskPackage,
  TaskPackage,
  TaskPackageRequirementRef,
  TestTaskPackage,
} from "../tasking/task-package.js";
import type {
  DemandJudgmentRecords,
  JudgmentCheckRecord,
  JudgmentDecisionRecord,
  JudgmentEvidenceRecord,
  JudgmentResultRecord,
  JudgmentTargetRecord,
  JudgmentUnitRecord,
} from "./demand-judgment.js";

/**
 * Wakeflow Governance / Observation：从完整审计出的历史构造判断函数的记录（1.4.8）。
 *
 * 活动 Demand 与归档用的是同一种历史（`AuditedDemandTargetResultHistory`），所以评审决定的返回、完成的返回与
 * 归档页拿到的是同一份记录。这里只把内存里已有的数组过一遍：目标按规划的先后（页面上与完成的返回里的"目标 N"
 * 就是这个编号），单元的结论来自当前结果，绑定的证据来自当前结果上的决定与报告自己，受管证据的清单来自历史。需求原文
 * 不读：条目标签由任务包的引用与并入的需求包的记录摘要得出，原文只有页面要（调用方读了才传 `criteria`）。
 * 这里没有 I/O。
 *
 * "写于 1.4.8 之前"的判断（`decisionKnowsJudgmentFacts`）：决定带了任何一个 1.4.8 的新成员，或写者戳在 1.4.8
 * 及以后，就知道这些事实；正在落账的那份恒为知道。一份 1.4.8 的服务给一个还拿着旧工具定义的会话写下、什么新
 * 成员都没带的决定，戳是新的，也算知道——那是"写的时候没填"，不是"那时还没有这些字段"。
 */

const JUDGMENT_FACTS_SINCE = "1.4.8";

function carriesJudgmentFacts(decision: Readonly<ControllerReviewDecision>): boolean {
  const basis = decision.resumption?.basis;
  if (decision.waitingOn !== undefined) return true;
  if (basis?.kind === "condition-cleared" && basis.userAnswer !== undefined) return true;
  if (decision.kind === "WakeflowControllerImplementationReviewDecision") {
    return (
      decision.delegatedItems !== undefined ||
      decision.independentChecks.some(
        (check) => check.anchorIds !== undefined || check.establishedBy !== undefined,
      )
    );
  }
  return decision.independentChecks.some(
    (check) => check.stepIds !== undefined || check.establishedBy !== undefined,
  );
}

/** 这份决定知道 1.4.8 的判断事实：带了任何一个新成员，或写者戳不早于 1.4.8。 */
function decisionKnowsJudgmentFacts(
  source: Readonly<{
    readonly decision: Readonly<ControllerReviewDecision>;
    readonly writer: Readonly<WakeflowArtifactWriterStamp> | null;
  }>,
): boolean {
  if (carriesJudgmentFacts(source.decision)) return true;
  const version = source.writer?.version;
  return (
    version !== undefined &&
    isWakeflowArtifactVersion(version) &&
    compareWakeflowArtifactVersions(version, JUDGMENT_FACTS_SINCE) >= 0
  );
}

// ---- 决定 ---------------------------------------------------------------------

function checkRecordsOf(
  decision: Readonly<ControllerReviewDecision>,
): readonly JudgmentCheckRecord[] {
  const checks =
    decision.kind === "WakeflowControllerImplementationReviewDecision"
      ? decision.independentChecks.map((check) => ({
          outcome: check.outcome,
          unitIds: check.anchorIds ?? [],
          establishedBy: check.establishedBy ?? null,
        }))
      : decision.independentChecks.map((check) => ({
          outcome: check.outcome,
          unitIds: check.stepIds ?? [],
          establishedBy: check.establishedBy ?? null,
        }));
  return Object.freeze(
    checks.map((check) => Object.freeze({ ...check, unitIds: Object.freeze([...check.unitIds]) })),
  );
}

function waitingOnOf(
  decision: Readonly<ControllerReviewDecision>,
): JudgmentDecisionRecord["waitingOn"] {
  const waitingOn = decision.waitingOn;
  if (waitingOn === undefined) return null;
  return waitingOn.party === "user"
    ? Object.freeze({ party: "user", question: waitingOn.question })
    : Object.freeze({ party: "condition" });
}

function resumptionOf(
  decision: Readonly<ControllerReviewDecision>,
): JudgmentDecisionRecord["resumption"] {
  const resumption = decision.resumption;
  if (resumption === null) return null;
  const basis = resumption.basis;
  return basis.kind === "condition-cleared"
    ? Object.freeze({
        previousDecisionId: resumption.previousDecisionId,
        kind: "condition-cleared",
        userAnswer: basis.userAnswer ?? null,
      })
    : Object.freeze({
        previousDecisionId: resumption.previousDecisionId,
        kind: "decision-recorded",
        escalationEventId: basis.escalationEventId,
      });
}

function decisionRecordOf(
  decision: Readonly<ControllerReviewDecision>,
  knowsJudgmentFacts: boolean,
): JudgmentDecisionRecord {
  return Object.freeze({
    targetReviewDecisionId: decision.targetReviewDecisionId,
    reviewedResultId: decision.reviewed.targetResultId,
    decision: decision.decision,
    decidedAt: decision.decidedAt,
    knowsJudgmentFacts,
    checks: checkRecordsOf(decision),
    delegatedItems: Object.freeze(
      decision.kind === "WakeflowControllerImplementationReviewDecision"
        ? [...(decision.delegatedItems ?? [])]
        : [],
    ),
    waitingOn: waitingOnOf(decision),
    resumption: resumptionOf(decision),
    residualRisks: Object.freeze([...decision.residualRisks]),
  });
}

// ---- 结果 ---------------------------------------------------------------------

function outsidePromptsOf(source: Readonly<AuditedTargetResultSource>): number | null {
  const observation = source.sessionPrompts;
  return observation !== null && observation.status === "observed"
    ? observation.outsidePrompts
    : null;
}

function resultRecordOf(
  source: Readonly<AuditedTargetResultSource>,
  number: number,
  superseded: boolean,
): JudgmentResultRecord {
  const result = source.result;
  const shared = {
    targetResultId: result.targetResultId,
    number,
    superseded,
    importedAt: result.report.reportedAt,
    outsidePrompts: outsidePromptsOf(source),
  };
  if (result.workType === "test") {
    return Object.freeze({
      ...shared,
      commits: Object.freeze([]),
      repositoryId: null,
      disposition: null,
      declaredOutside: result.report.outsideInstructions?.length ?? null,
    });
  }
  const change = result.report.repositoryChange;
  return Object.freeze({
    ...shared,
    commits: Object.freeze(change.commits.map((commit) => commit.value)),
    repositoryId: change.repositoryId,
    disposition: change.disposition,
    declaredOutside: implementationReportOutsideInstructions(result.report)?.length ?? null,
  });
}

// ---- 单元 ---------------------------------------------------------------------

interface UnitSources {
  readonly history: Readonly<AuditedDemandTargetResultHistory>;
  /** 当前结果的来源；目标还没有结果时为 null。 */
  readonly current: Readonly<AuditedTargetResultSource> | null;
  /** 审的是当前结果的决定（含正在落账的那份）。 */
  readonly decisionsOnCurrent: readonly Readonly<ControllerReviewDecision>[];
  readonly criterionOf: (reference: Readonly<TaskPackageRequirementRef>) => string;
}

/** 报告里的证据引用按导入时的解析收据换成受管证据标识；对不上的引用不算。 */
function resolvedEvidenceIds(
  current: Readonly<AuditedTargetResultSource> | null,
  refs: readonly Readonly<{ readonly ref: string; readonly digest: string }>[],
): readonly string[] {
  const resolution = current?.evidenceResolution ?? [];
  return refs.flatMap((reference) => {
    const match = resolution.find(
      (entry) => entry.ref === reference.ref && entry.digest === reference.digest,
    );
    return match === undefined ? [] : [match.evidenceId];
  });
}

function anchorEvidenceIds(sources: UnitSources, anchorId: string): readonly string[] {
  const fromDecisions = sources.decisionsOnCurrent.flatMap((decision) =>
    decision.kind === "WakeflowControllerImplementationReviewDecision"
      ? (decision.anchorEvidence ?? [])
          .filter((entry) => entry.anchorId === anchorId)
          .flatMap((entry) => entry.evidenceIds)
      : [],
  );
  const result = sources.current?.result;
  const fromReport =
    result?.workType === "implementation"
      ? resolvedEvidenceIds(
          sources.current,
          result.report.anchorEvidence
            .filter((entry) => entry.anchorId === anchorId)
            .flatMap((entry) => entry.evidenceRefs),
        )
      : [];
  return Object.freeze([...new Set([...fromDecisions, ...fromReport])]);
}

function anchorUnitsOf(
  taskPackage: Readonly<ImplementationTaskPackage>,
  sources: UnitSources,
): readonly JudgmentUnitRecord[] {
  const result = sources.current?.result;
  const reported =
    result?.workType === "implementation" ? implementationReportAnchorResults(result.report) : null;
  return taskPackage.acceptanceAnchors.map((anchor) =>
    Object.freeze({
      kind: "anchor" as const,
      unitId: anchor.anchorId,
      criterion: sources.criterionOf(anchor.requirementRef),
      anchorStatus: reported?.find((entry) => entry.anchorId === anchor.anchorId)?.status ?? null,
      stepVerdict: null,
      carried: null,
      boundEvidenceIds: anchorEvidenceIds(sources, anchor.anchorId),
    }),
  );
}

function stepUnitsOf(
  taskPackage: Readonly<TestTaskPackage>,
  sources: UnitSources,
): readonly JudgmentUnitRecord[] {
  const result = sources.current?.result;
  const views =
    result?.workType === "test"
      ? demandTestStepViews(sources.history, taskPackage, result).steps
      : null;
  return taskPackage.testContract.steps.map((step) => {
    const view = views?.find((entry) => entry.stepId === step.stepId);
    const baseline = view?.baseline ?? null;
    return Object.freeze({
      kind: "step" as const,
      unitId: step.stepId,
      criterion: sources.criterionOf(step.requirementRef),
      anchorStatus: null,
      stepVerdict: view?.verdict ?? null,
      carried:
        baseline === null
          ? null
          : Object.freeze({
              attemptOrdinal: baseline.attemptOrdinal,
              targetTaskId: baseline.targetTaskId,
            }),
      boundEvidenceIds: Object.freeze(
        view?.evidence === undefined || view.evidence === null
          ? []
          : resolvedEvidenceIds(sources.current, [view.evidence]),
      ),
    });
  });
}

function unitsOf(
  taskPackage: Readonly<TaskPackage> | null,
  sources: UnitSources,
): readonly JudgmentUnitRecord[] {
  if (taskPackage === null) return Object.freeze([]);
  return Object.freeze(
    taskPackage.workType === "test"
      ? stepUnitsOf(taskPackage, sources)
      : anchorUnitsOf(taskPackage, sources),
  );
}

// ---- 证据 ---------------------------------------------------------------------

function evidenceRecordOf(source: Readonly<AuditedManagedEvidenceSource>): JudgmentEvidenceRecord {
  const manifest = source.manifest;
  const commit = manifest.source.kind === "commit" ? manifest.source : null;
  const observation = commit?.observation;
  return Object.freeze({
    evidenceId: manifest.evidenceId,
    kind: manifest.kind,
    commit:
      commit === null
        ? null
        : Object.freeze({
            repositoryId: commit.repositoryId,
            commitOid: commit.commitOid,
            observed: observation !== undefined,
            changedPathCount: observation?.changedPathCount ?? null,
            keptPaths: observation?.changedPaths.length ?? null,
            truncated: observation?.changedPathsTruncated ?? false,
          }),
  });
}

// ---- 目标 ---------------------------------------------------------------------

export interface DemandJudgmentRecordOptions {
  /** 正在落账的决定：算作它的目标最近的一份决定，并且知道判断事实。 */
  readonly pending?: Readonly<ControllerReviewDecision>;
  /**
   * 幂等重放：被重放的那份决定。它的目标读作当初那一刻——当前结果是它审的结果，决定、结果、受管证据与回答都只
   * 看到它为止（含）；别的目标照现在的样子（评审决定的返回只读被重放的那个目标）。
   */
  readonly upTo?: WakeflowDurableId<"target-review-decision">;
  /** 需求与并入的需求包的全部条目，按文档次序（页面读了原文才有）。 */
  readonly criteria?: readonly string[];
  /**
   * 续接过的 Demand 上一次收尾的流修订（它的终态提交）：那次收尾的回执已经列出它之前记下的回答，
   * `answersShownEarlier` 数出它们，收尾的问题不再为它们问第二次（1.4.12 批 E2a，L10 G1）。
   */
  readonly answersShownThrough?: number;
}

/** 流修订不大于 `revision` 的使用者回答：回答过的升级，加带着回答的搁置解除。 */
function answersThrough(history: Readonly<AuditedDemandTargetResultHistory>, revision: number) {
  const escalations = history.decisionRecords.filter(
    (source) => source.sourceEvent.streamRevision <= revision,
  ).length;
  const parks = history.targetReviewDecisions.filter((source) => {
    const basis = source.decision.resumption?.basis;
    return (
      source.sourceEvent.streamRevision <= revision &&
      basis?.kind === "condition-cleared" &&
      (basis.userAnswer ?? null) !== null
    );
  }).length;
  return escalations + parks;
}

/** 一次构造里各目标共用的东西。 */
interface BuildContext {
  readonly history: Readonly<AuditedDemandTargetResultHistory>;
  /** 只看流修订不大于它的记录（重放时是那份决定的修订）。 */
  readonly cut: number;
  /** 被覆盖的那份决定：正在落账的，或重放到的。 */
  readonly focus: Readonly<ControllerReviewDecision> | null;
  readonly pending: Readonly<ControllerReviewDecision> | null;
  readonly countedTestTargetIds: ReadonlySet<string>;
  readonly supersededResultIds: ReadonlySet<string>;
  readonly criterionOf: (reference: Readonly<TaskPackageRequirementRef>) => string;
}

function within(
  context: BuildContext,
  source: Readonly<{ sourceEvent: { streamRevision: number } }>,
) {
  return source.sourceEvent.streamRevision <= context.cut;
}

/** 当前测试代际里没有被同代的复测取代的测试目标：被取代的那一代不能盖过它自己的复测。 */
function countedTestTargetIdsOf(
  history: Readonly<AuditedDemandTargetResultHistory>,
): ReadonlySet<string> {
  const current = currentTestTargetsOf(history.aggregate.state).map(
    (target) => target.targetTaskId,
  );
  const retested = new Set(
    history.taskPackages.flatMap(({ taskPackage }) =>
      taskPackage.workType === "test" &&
      taskPackage.lineage !== null &&
      current.includes(taskPackage.targetTaskId)
        ? [taskPackage.lineage.retestsTargetTaskId]
        : [],
    ),
  );
  return new Set(current.filter((targetTaskId) => !retested.has(targetTaskId)));
}

function criterionLabelOf(
  history: Readonly<AuditedDemandTargetResultHistory>,
): (reference: Readonly<TaskPackageRequirementRef>) => string {
  const supplementByDigest = new Map(
    (history.aggregate.state.supplements ?? []).map(
      (supplement) => [supplement.recordDigest, supplement.requirementId] as const,
    ),
  );
  return (reference) =>
    acceptanceCriterionLabel(
      supplementByDigest.get(reference.recordDigest) ?? null,
      reference.itemId,
    );
}

const ACCEPTED_PHASES: ReadonlySet<string> = new Set(["accepted", "test-accepted"]);

function taskPackageOf(
  context: BuildContext,
  target: Readonly<DemandResultReviewTarget>,
): Readonly<TaskPackage> | null {
  if (target.status !== "awaiting-result") return target.taskPackage;
  return (
    context.history.taskPackages.find(
      (entry) => entry.taskPackage.taskPackageId === target.taskPackage.taskPackageId,
    )?.taskPackage ?? null
  );
}

function decisionsOf(
  context: BuildContext,
  targetTaskId: string,
): readonly Readonly<{ decision: Readonly<ControllerReviewDecision>; knows: boolean }>[] {
  const recorded = context.history.targetReviewDecisions
    .filter((source) => source.decision.targetTaskId === targetTaskId && within(context, source))
    .map((source) => ({ decision: source.decision, knows: decisionKnowsJudgmentFacts(source) }));
  const pending = context.pending;
  return pending !== null && pending.targetTaskId === targetTaskId
    ? [...recorded, { decision: pending, knows: true }]
    : recorded;
}

/** 被覆盖的目标：当前结果是那份决定审的结果，接受与否看那份决定。其余目标照快照读。 */
function currentStateOf(
  context: BuildContext,
  target: Readonly<DemandResultReviewTarget>,
  workType: "implementation" | "test",
  phase: string,
): Readonly<{ currentResultId: string | null; accepted: boolean; phase: string }> {
  const focus = context.focus;
  if (focus !== null && focus.targetTaskId === target.targetTaskId) {
    const accepted = focus.decision === "accept";
    const acceptedPhase = workType === "test" ? "test-accepted" : "accepted";
    return {
      currentResultId: focus.reviewed.targetResultId,
      accepted,
      phase: accepted ? acceptedPhase : phase,
    };
  }
  return {
    currentResultId:
      target.status === "awaiting-result" ? null : target.targetResult.targetResultId,
    accepted: ACCEPTED_PHASES.has(phase),
    phase,
  };
}

function countedOf(
  context: BuildContext,
  workType: "implementation" | "test",
  targetTaskId: string,
  phase: string,
): boolean {
  return workType === "test"
    ? context.countedTestTargetIds.has(targetTaskId)
    : phase !== "superseded";
}

function targetRecordOf(
  context: BuildContext,
  target: Readonly<DemandResultReviewTarget>,
  ordinal: number | null,
): JudgmentTargetRecord {
  const state = context.history.aggregate.state.targetTasks.find(
    (entry) => entry.targetTaskId === target.targetTaskId,
  );
  const taskPackage = taskPackageOf(context, target);
  const workType =
    taskPackage?.workType ?? (state?.workType === "test" ? "test" : "implementation");
  const current = currentStateOf(context, target, workType, state?.phase ?? "planned");
  const decisions = decisionsOf(context, target.targetTaskId);
  const resultSources = context.history.targetResults.filter(
    (source) => source.result.targetTaskId === target.targetTaskId && within(context, source),
  );
  const currentSource =
    resultSources.find((source) => source.result.targetResultId === current.currentResultId) ??
    null;
  const units = unitsOf(taskPackage, {
    history: context.history,
    current: currentSource,
    decisionsOnCurrent: decisions
      .map((entry) => entry.decision)
      .filter((decision) => decision.reviewed.targetResultId === current.currentResultId),
    criterionOf: context.criterionOf,
  });
  return Object.freeze({
    targetTaskId: target.targetTaskId,
    ordinal,
    workType,
    phase: current.phase,
    accepted: current.accepted,
    counted: countedOf(context, workType, target.targetTaskId, current.phase),
    commitExpected:
      taskPackage?.workType === "implementation" && taskPackage.commitExpectation === "commit",
    units,
    results: Object.freeze(
      resultSources.map((source, index) =>
        resultRecordOf(
          source,
          index + 1,
          context.supersededResultIds.has(source.result.targetResultId),
        ),
      ),
    ),
    currentResultId: current.currentResultId,
    decisions: Object.freeze(
      decisions.map((entry) => decisionRecordOf(entry.decision, entry.knows)),
    ),
  });
}

function buildContextOf(
  history: Readonly<AuditedDemandTargetResultHistory>,
  options: Readonly<DemandJudgmentRecordOptions>,
): BuildContext {
  const replayed =
    options.upTo === undefined
      ? undefined
      : history.targetReviewDecisions.find(
          (source) => source.decision.targetReviewDecisionId === options.upTo,
        );
  return {
    history,
    cut: replayed === undefined ? Number.POSITIVE_INFINITY : replayed.sourceEvent.streamRevision,
    focus: replayed?.decision ?? options.pending ?? null,
    pending: replayed === undefined ? (options.pending ?? null) : null,
    countedTestTargetIds: countedTestTargetIdsOf(history),
    supersededResultIds: new Set(
      history.targetResults.flatMap(({ result }) =>
        result.supersedes === undefined ? [] : [result.supersedes],
      ),
    ),
    criterionOf: criterionLabelOf(history),
  };
}

/**
 * 目标的编号（"目标 N"）：按规划事件的流序，先规划的是目标 1。审计过的历史里每个目标恰好规划一次，所以一个
 * 目标规划之后编号就不变：返工是同一个目标的下一代投递，被取代的目标照旧占着它的号，续接之后规划的目标排在
 * 后面。评审快照按目标标识排序，那个次序对读的人没有意义，不拿来编号。Controller 路由排前沿读的是同一份次序
 * （`plannedTargetOrder`，1.4.12 批 N2）。
 */
function plannedOrdinalsOf(
  history: Readonly<AuditedDemandTargetResultHistory>,
): ReadonlyMap<string, number> {
  return new Map(
    plannedTargetOrder(history.taskPackages.map((source) => source.taskPackage)).map(
      (targetTaskId, index) => [targetTaskId, index + 1],
    ),
  );
}

/**
 * 判断函数的记录：目标按规划的先后，`ordinal` 是它的编号（`plannedOrdinalsOf`）；完成的返回与归档页都从这里
 * 取号，不各自编。`pending` 是正在落账的决定（落账之前算，什么都没写），`upTo` 是幂等重放时被重放的那份决定
 * （之后记下的都不看）。
 */
export function demandJudgmentRecordsOf(
  history: Readonly<AuditedDemandTargetResultHistory>,
  options: Readonly<DemandJudgmentRecordOptions> = {},
): Readonly<DemandJudgmentRecords> {
  const context = buildContextOf(history, options);
  const snapshot = buildDemandResultReviewSnapshotFromHistory(history);
  const ordinals = plannedOrdinalsOf(history);
  const ordinalOf = (targetTaskId: string) => ordinals.get(targetTaskId) ?? null;
  const unplanned = Number.MAX_SAFE_INTEGER;
  const targets = [...snapshot.targets]
    .sort(
      (left, right) =>
        (ordinalOf(left.targetTaskId) ?? unplanned) - (ordinalOf(right.targetTaskId) ?? unplanned),
    )
    .map((target) => targetRecordOf(context, target, ordinalOf(target.targetTaskId)));
  return Object.freeze({
    targets: Object.freeze(targets),
    evidence: Object.freeze(
      history.managedEvidence
        .filter((source) => within(context, source))
        .map((source) => evidenceRecordOf(source)),
    ),
    answeredEscalationEventIds: Object.freeze(
      history.decisionRecords
        .filter((source) => within(context, source))
        .map((source) => source.decision.escalationEventId),
    ),
    criteria: options.criteria === undefined ? null : Object.freeze([...options.criteria]),
    ...(options.answersShownThrough === undefined
      ? {}
      : { answersShownEarlier: answersThrough(history, options.answersShownThrough) }),
  });
}
