import {
  isUnreadable,
  type ReadArchive,
  readLedgerArchives,
  type StrictArchive,
  type TimedEvent,
  unreadableReason,
} from "./archive-reading.js";
import {
  type ArchiveRuntime,
  loadArchiveRuntime,
  type RuntimeAggregate,
  type RuntimeJudgment,
  type RuntimeUserQuestions,
} from "./archive-runtime.js";

/**
 * Wakeflow Tooling / Metrics：一份账本的全部归档，按测量清单的编号算一遍（`wf metrics demands`）。
 *
 * 归档只经运行时自己的严格路径读（`archive-reading.ts`）；判断与问题由运行时的 `judgeDemand`、
 * `demandUserQuestionsOf` 算；各目标的阶段由运行时的 `applyDemandEventStreamCommit` 逐条提交折出。这里只做计数、
 * 配对与时长。输出里的编号与清单（`docs/references/backbone-and-measurements.md` 第 5 节）相同，读数的人可以照抄。
 *
 * 时刻都是事件记下的时刻（Wakeflow 的时钟）。JSON 里带 Demand 标识（它只留在 `.build/` 下）；文字报告由
 * `archive-report-text.ts` 渲染，不印任何标识。
 */

export interface SecondsDistribution {
  readonly count: number;
  readonly median: number | null;
  readonly max: number | null;
}

/** 一份投递：首个结局的处置、重发次数与它的结果的回调重发次数（B1）。 */
export interface DeliveryLanding {
  readonly target: number | null;
  readonly workType: string;
  readonly firstDisposition: string;
  readonly rearms: number;
  readonly callbackReissues: number;
}

export interface DemandParallelism {
  /** 有"落地 → 结果"区间的结果数，与它们属于的目标数。 */
  readonly intervals: number;
  readonly targetsWorking: number;
  /** 落地了而没有结果导入的投递：区间没有终点，不进比对。 */
  readonly openLandings: number;
  /** 区间相互重叠连成的组里，含两个以上目标的组数、这些组里的目标数，与同一时刻在干活的目标数的最大值。 */
  readonly groups: number;
  readonly targetsInGroups: number;
  readonly largestOverlap: number;
}

export interface TargetAttempts {
  readonly target: number | null;
  readonly workType: string;
  readonly results: number;
  /** `rework` 与 `request-another-attempt` 两种送回。 */
  readonly reworks: number;
  readonly blocked: number;
  readonly escalations: number;
  readonly rearms: number;
  readonly deliveries: number;
  /** 投递代际：每份投递的首代加它的每次重发。 */
  readonly generations: number;
}

/**
 * 判断事实记了没有：被接受的目标全都由 1.4.8 起的决定接受为 `recorded`，全都早于它为 `not-recorded`，两种都有为
 * `partly`，没有被接受的目标为 `no-accepts`。
 */
export type JudgmentFacts = "recorded" | "partly" | "not-recorded" | "no-accepts";

export interface DemandContradictions {
  readonly judgmentFacts: JudgmentFacts;
  /** 完成的返回与归档页那一份"需要你看的"清单，按种类计数（第一、二种对早于 1.4.8 的接受提不出）。 */
  readonly byKind: Readonly<Record<string, number>>;
  readonly acceptsBeforeJudgmentFacts: number;
}

/** 被接受的单元里，结论不是"满足"的（C5），分有没有写依据。 */
export interface AcceptsAgainstRecord {
  /** 由 1.4.8 起的决定接受的目标的单元数。 */
  readonly acceptedUnits: number;
  /** 由早于 1.4.8 的决定接受的目标数：它们的单元记作"未记录"，不计零。 */
  readonly targetsNotRecorded: number;
  readonly acceptedNotMet: Readonly<{
    withGrounds: number;
    withoutGrounds: number;
    by: Readonly<Record<string, number>>;
  }>;
  readonly acceptedUnchecked: Readonly<{ withGrounds: number; withoutGrounds: number }>;
  /** 目标自己说没满足或没跑，Controller 的检查或测试步骤说满足了：推翻目标的话而有依据。 */
  readonly ownNotMetButChecked: number;
}

export interface QuestionsToUser {
  /** 上报：等待是"记下问题到记下回答"，两个时刻都是 Wakeflow 的时钟，是确切值。 */
  readonly escalations: Readonly<{ count: number; answered: number; waits: readonly number[] }>;
  /** 搁置：等待是"搁置到恢复"，只是上界。 */
  readonly parks: Readonly<{ count: number; answered: number; waits: readonly number[] }>;
  readonly blockedBeforeJudgmentFacts: number;
}

export interface TargetPhases {
  readonly target: number | null;
  readonly workType: string;
  readonly seconds: Readonly<Record<string, number>>;
}

export interface DemandMeasures {
  readonly number: number;
  readonly demandId: string;
  readonly archivedAt: string | null;
  readonly outcome: "completed" | "cancelled" | null;
  readonly commits: number;
  readonly events: number;
  readonly targets: Readonly<{ implementation: number; test: number }>;
  readonly B1: readonly DeliveryLanding[];
  readonly B2: Readonly<{ firstGeneration: readonly number[]; afterRearm: readonly number[] }>;
  readonly B3: readonly number[];
  readonly B5: DemandParallelism;
  readonly C1: Readonly<{
    targetsWithResult: number;
    acceptedOnFirstResult: number;
    decidedTargets: number;
    firstDecisionAccept: number;
  }>;
  readonly C2: readonly TargetAttempts[];
  readonly C3: Readonly<{ eachDecision: readonly number[]; firstDecision: readonly number[] }>;
  readonly C4: DemandContradictions;
  readonly C5: AcceptsAgainstRecord;
  readonly D2: QuestionsToUser;
  readonly D4: number | null;
  readonly D7: readonly TargetPhases[];
}

/** 宽松的读取器与严格的提交序列在一个归档上说得不一样的地方（F10）。 */
export interface ReaderDifference {
  readonly number: number;
  readonly difference: string;
}

export interface ArchivedDemandReport {
  readonly kind: "WakeflowArchivedDemandMetrics";
  readonly schemaVersion: 1;
  readonly status: "passed";
  readonly candidate: Readonly<{ hostId: string; version: string; manifestDigest: string }>;
  readonly archives: Readonly<{
    listed: number;
    read: number;
    unreadable: readonly Readonly<{ number: number; reason: string }>[];
  }>;
  readonly demands: readonly DemandMeasures[];
  readonly F10: Readonly<{
    compared: number;
    same: number;
    differences: readonly ReaderDifference[];
  }>;
  readonly aggregate: AggregateMeasures;
}

export interface AggregateMeasures {
  readonly demands: Readonly<{ completed: number; cancelled: number }>;
  readonly B1: Readonly<{
    deliveries: number;
    firstOutcome: Readonly<Record<string, number>>;
    acceptedFirstShare: number | null;
    rearmsPerDelivery: Readonly<Record<string, number>>;
    callbackReissues: number;
  }>;
  readonly B2: Readonly<{ firstGeneration: SecondsDistribution; afterRearm: SecondsDistribution }>;
  readonly B3: SecondsDistribution;
  readonly B5: Readonly<{
    multiTargetDemands: number;
    demandsWithOverlap: number;
    groups: number;
    largestOverlap: number;
  }>;
  readonly C1: DemandMeasures["C1"];
  readonly C2: Readonly<{
    targets: number;
    results: Readonly<Record<string, number>>;
    reworks: Readonly<Record<string, number>>;
    rearms: Readonly<Record<string, number>>;
    deliveries: Readonly<Record<string, number>>;
  }>;
  readonly C3: Readonly<{ eachDecision: SecondsDistribution; firstDecision: SecondsDistribution }>;
  readonly C4: Readonly<{
    byKind: Readonly<Record<string, number>>;
    demandsWithAttention: number;
    judgmentFacts: Readonly<Record<JudgmentFacts, number>>;
  }>;
  readonly C5: AcceptsAgainstRecord;
  readonly D2: Readonly<{
    escalations: Readonly<{ count: number; answered: number; wait: SecondsDistribution }>;
    parks: Readonly<{ count: number; answered: number; waitUpperBound: SecondsDistribution }>;
    blockedBeforeJudgmentFacts: number;
  }>;
  readonly D4: SecondsDistribution;
  readonly D7: readonly Readonly<{
    phase: string;
    targets: number;
    totalSeconds: number;
    medianSeconds: number | null;
  }>[];
}

// ---- 小工具 ----------------------------------------------------------------------

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] ?? 0;
  return sorted.length % 2 === 1 ? upper : ((sorted[middle - 1] ?? 0) + upper) / 2;
}

function distribution(values: readonly number[]): SecondsDistribution {
  return {
    count: values.length,
    median: median(values),
    max: values.length === 0 ? null : Math.max(...values),
  };
}

function secondsBetween(earlier: number | undefined, later: number): number | null {
  if (earlier === undefined || Number.isNaN(earlier) || Number.isNaN(later) || later < earlier) {
    return null;
  }
  return Math.round((later - earlier) / 1000);
}

function histogram(values: readonly number[]): Readonly<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const value of [...values].sort((left, right) => left - right)) {
    counts[String(value)] = (counts[String(value)] ?? 0) + 1;
  }
  return counts;
}

function addCount(counts: Record<string, number>, key: string, by = 1): void {
  counts[key] = (counts[key] ?? 0) + by;
}

const SENT_BACK: ReadonlySet<string> = new Set(["rework", "request-another-attempt"]);

// ---- 一个归档 ---------------------------------------------------------------------

interface DeliveryWalk {
  readonly targetTaskId: string;
  readonly workType: string;
  readonly preparedAt: number;
  readonly outcomes: { generation: number; disposition: string; at: number }[];
  readonly rearms: { generation: number; at: number }[];
  callbackReissues: number;
}

interface ResultWalk {
  readonly targetTaskId: string;
  readonly deliveryId: string;
  readonly at: number;
  /** 这份结果导入之前，它的投递最近一次记下结局的时刻（落地）。 */
  readonly landedAt: number | undefined;
}

interface DecisionWalk {
  readonly targetTaskId: string;
  readonly decision: string;
  readonly targetResultId: string;
  readonly at: number;
}

/** 按流序走一遍事件：投递、结果与决定各自的事实。 */
interface StreamWalk {
  readonly ordinals: ReadonlyMap<string, number>;
  readonly workTypes: ReadonlyMap<string, string>;
  readonly deliveries: ReadonlyMap<string, DeliveryWalk>;
  readonly results: ReadonlyMap<string, ResultWalk>;
  readonly decisions: readonly DecisionWalk[];
}

function walkStream(events: readonly TimedEvent[]): StreamWalk {
  const ordinals = new Map<string, number>();
  const workTypes = new Map<string, string>();
  const deliveries = new Map<string, DeliveryWalk>();
  const results = new Map<string, ResultWalk>();
  const decisions: DecisionWalk[] = [];
  const lastOutcomeAt = new Map<string, number>();
  for (const { event, at } of events) {
    switch (event.eventType) {
      case "tasking.target-task-planned": {
        const { targetTaskId, workType } = event.data.taskPackage;
        if (!ordinals.has(targetTaskId)) ordinals.set(targetTaskId, ordinals.size + 1);
        workTypes.set(targetTaskId, workType);
        break;
      }
      case "delivery.delivery-prepared": {
        const envelope = event.data.envelope;
        deliveries.set(envelope.deliveryId, {
          targetTaskId: envelope.target.targetTaskId,
          workType: envelope.workType,
          preparedAt: at,
          outcomes: [],
          rearms: [],
          callbackReissues: 0,
        });
        break;
      }
      case "delivery.delivery-outcome-recorded": {
        const outcome = event.data.outcome;
        deliveries.get(outcome.deliveryId)?.outcomes.push({
          generation: outcome.generation,
          disposition: outcome.disposition,
          at,
        });
        lastOutcomeAt.set(outcome.deliveryId, at);
        break;
      }
      case "delivery.delivery-rearmed": {
        const rearm = event.data.rearm;
        deliveries.get(rearm.deliveryId)?.rearms.push({ generation: rearm.generation, at });
        break;
      }
      case "result.target-result-recorded": {
        const result = event.data.result;
        results.set(result.targetResultId, {
          targetTaskId: result.targetTaskId,
          deliveryId: result.deliveryId,
          at,
          landedAt: lastOutcomeAt.get(result.deliveryId),
        });
        break;
      }
      case "result.callback-reissued": {
        const result = results.get(event.data.reissue.targetResultId);
        const delivery = result === undefined ? undefined : deliveries.get(result.deliveryId);
        if (delivery !== undefined) delivery.callbackReissues += 1;
        break;
      }
      case "review.target-result-decided": {
        const decision = event.data.decision;
        decisions.push({
          targetTaskId: decision.targetTaskId,
          decision: decision.decision,
          targetResultId: decision.reviewed.targetResultId,
          at,
        });
        break;
      }
      default:
        break;
    }
  }
  return { ordinals, workTypes, deliveries, results, decisions };
}

function landingOf(walk: StreamWalk): readonly DeliveryLanding[] {
  return [...walk.deliveries.values()].map((delivery) => ({
    target: walk.ordinals.get(delivery.targetTaskId) ?? null,
    workType: delivery.workType,
    firstDisposition: delivery.outcomes[0]?.disposition ?? "none",
    rearms: delivery.rearms.length,
    callbackReissues: delivery.callbackReissues,
  }));
}

/** B2：每个结局，从开出这一代的事件（第一代是准备，之后是重发）到记下结局。 */
function preparedToOutcome(walk: StreamWalk): DemandMeasures["B2"] {
  const firstGeneration: number[] = [];
  const afterRearm: number[] = [];
  for (const delivery of walk.deliveries.values()) {
    for (const outcome of delivery.outcomes) {
      const opened =
        outcome.generation === 1
          ? delivery.preparedAt
          : delivery.rearms.find((rearm) => rearm.generation === outcome.generation)?.at;
      const seconds = secondsBetween(opened, outcome.at);
      if (seconds === null) continue;
      (outcome.generation === 1 ? firstGeneration : afterRearm).push(seconds);
    }
  }
  return { firstGeneration, afterRearm };
}

function landingToResult(walk: StreamWalk): readonly number[] {
  return [...walk.results.values()].flatMap((result) => {
    const seconds = secondsBetween(result.landedAt, result.at);
    return seconds === null ? [] : [seconds];
  });
}

interface Interval {
  readonly targetTaskId: string;
  readonly start: number;
  readonly end: number;
}

/** 同一时刻在干活的目标数的最大值：结束先于同一时刻的开始。 */
function largestOverlap(intervals: readonly Interval[]): number {
  const edges = intervals.flatMap((interval) => [
    { at: interval.start, delta: 1, target: interval.targetTaskId },
    { at: interval.end, delta: -1, target: interval.targetTaskId },
  ]);
  edges.sort((left, right) => left.at - right.at || left.delta - right.delta);
  const active = new Map<string, number>();
  let largest = 0;
  for (const edge of edges) {
    const count = (active.get(edge.target) ?? 0) + edge.delta;
    if (count <= 0) active.delete(edge.target);
    else active.set(edge.target, count);
    largest = Math.max(largest, active.size);
  }
  return largest;
}

function parallelismOf(walk: StreamWalk): DemandParallelism {
  const intervals: Interval[] = [];
  const answered = new Set<string>();
  for (const result of walk.results.values()) {
    answered.add(result.deliveryId);
    if (result.landedAt === undefined || result.landedAt > result.at) continue;
    intervals.push({ targetTaskId: result.targetTaskId, start: result.landedAt, end: result.at });
  }
  const openLandings = [...walk.deliveries.entries()].filter(
    ([deliveryId, delivery]) => delivery.outcomes.length > 0 && !answered.has(deliveryId),
  ).length;
  const sorted = [...intervals].sort((left, right) => left.start - right.start);
  const groups: Set<string>[] = [];
  let groupEnd = Number.NEGATIVE_INFINITY;
  for (const interval of sorted) {
    const current = groups.at(-1);
    if (current !== undefined && interval.start < groupEnd) {
      current.add(interval.targetTaskId);
      groupEnd = Math.max(groupEnd, interval.end);
    } else {
      groups.push(new Set([interval.targetTaskId]));
      groupEnd = interval.end;
    }
  }
  const parallel = groups.filter((group) => group.size >= 2);
  return {
    intervals: intervals.length,
    targetsWorking: new Set(intervals.map((interval) => interval.targetTaskId)).size,
    openLandings,
    groups: parallel.length,
    targetsInGroups: new Set(parallel.flatMap((group) => [...group])).size,
    largestOverlap: largestOverlap(intervals),
  };
}

function firstResultOf(walk: StreamWalk): DemandMeasures["C1"] {
  const firstResult = new Map<string, string>();
  for (const [targetResultId, result] of walk.results) {
    if (!firstResult.has(result.targetTaskId)) firstResult.set(result.targetTaskId, targetResultId);
  }
  const firstDecision = new Map<string, string>();
  const acceptedFirst = new Set<string>();
  for (const decision of walk.decisions) {
    if (!firstDecision.has(decision.targetTaskId)) {
      firstDecision.set(decision.targetTaskId, decision.decision);
    }
    if (
      decision.decision === "accept" &&
      firstResult.get(decision.targetTaskId) === decision.targetResultId
    ) {
      acceptedFirst.add(decision.targetTaskId);
    }
  }
  return {
    targetsWithResult: firstResult.size,
    acceptedOnFirstResult: acceptedFirst.size,
    decidedTargets: firstDecision.size,
    firstDecisionAccept: [...firstDecision.values()].filter((decision) => decision === "accept")
      .length,
  };
}

function attemptsOf(walk: StreamWalk): readonly TargetAttempts[] {
  return [...walk.ordinals.entries()].map(([targetTaskId, ordinal]) => {
    const decisions = walk.decisions.filter((decision) => decision.targetTaskId === targetTaskId);
    const deliveries = [...walk.deliveries.values()].filter(
      (delivery) => delivery.targetTaskId === targetTaskId,
    );
    const rearms = deliveries.reduce((sum, delivery) => sum + delivery.rearms.length, 0);
    return {
      target: ordinal,
      workType: walk.workTypes.get(targetTaskId) ?? "implementation",
      results: [...walk.results.values()].filter((result) => result.targetTaskId === targetTaskId)
        .length,
      reworks: decisions.filter((decision) => SENT_BACK.has(decision.decision)).length,
      blocked: decisions.filter((decision) => decision.decision === "blocked").length,
      escalations: decisions.filter((decision) => decision.decision === "escalate").length,
      rearms,
      deliveries: deliveries.length,
      generations: deliveries.length + rearms,
    };
  });
}

function reviewTimesOf(walk: StreamWalk): DemandMeasures["C3"] {
  const eachDecision: number[] = [];
  const firstDecision: number[] = [];
  const decided = new Set<string>();
  for (const decision of walk.decisions) {
    const seconds = secondsBetween(walk.results.get(decision.targetResultId)?.at, decision.at);
    if (seconds === null) continue;
    eachDecision.push(seconds);
    if (!decided.has(decision.targetResultId)) firstDecision.push(seconds);
    decided.add(decision.targetResultId);
  }
  return { eachDecision, firstDecision };
}

function judgmentFactsOf(judgment: RuntimeJudgment): JudgmentFacts {
  const accepted = judgment.targets.filter((target) => target.accepted);
  if (accepted.length === 0) return "no-accepts";
  const knowing = accepted.filter((target) => target.acceptedKnowingFacts === true).length;
  if (knowing === accepted.length) return "recorded";
  return knowing === 0 ? "not-recorded" : "partly";
}

function contradictionsOf(judgment: RuntimeJudgment): DemandContradictions {
  const byKind: Record<string, number> = {};
  for (const item of judgment.attention) addCount(byKind, item.kind);
  return {
    judgmentFacts: judgmentFactsOf(judgment),
    byKind,
    acceptsBeforeJudgmentFacts: judgment.acceptsBeforeJudgmentFacts,
  };
}

/** 判断里接受时提第一种的那三类依据人（`target-word`、测试步骤、其余是 Controller），与判断函数同一种分法。 */
function attentionBy(basis: string): string {
  if (basis === "target-word") return "target";
  return basis === "test-step" ? "test-step" : "controller";
}

function acceptsAgainstRecordOf(judgment: RuntimeJudgment): AcceptsAgainstRecord {
  let acceptedUnits = 0;
  let targetsNotRecorded = 0;
  let ownNotMetButChecked = 0;
  const notMet = { withGrounds: 0, withoutGrounds: 0, by: {} as Record<string, number> };
  const unchecked = { withGrounds: 0, withoutGrounds: 0 };
  for (const target of judgment.targets) {
    if (!target.accepted) continue;
    if (target.acceptedKnowingFacts !== true) {
      targetsNotRecorded += 1;
      continue;
    }
    for (const unit of target.units) {
      acceptedUnits += 1;
      if (unit.conclusion === "met") {
        if (unit.own.conclusion !== "met") ownNotMetButChecked += 1;
        continue;
      }
      if (unit.basis === "not-recorded") continue;
      const grounded = unit.grounds.length > 0;
      if (unit.basis === "none") {
        if (grounded) unchecked.withGrounds += 1;
        else unchecked.withoutGrounds += 1;
        continue;
      }
      if (grounded) notMet.withGrounds += 1;
      else notMet.withoutGrounds += 1;
      addCount(notMet.by, attentionBy(unit.basis));
    }
  }
  return {
    acceptedUnits,
    targetsNotRecorded,
    acceptedNotMet: notMet,
    acceptedUnchecked: unchecked,
    ownNotMetButChecked,
  };
}

function questionsOf(questions: RuntimeUserQuestions): QuestionsToUser {
  const escalations = { count: 0, answered: 0, waits: [] as number[] };
  const parks = { count: 0, answered: 0, waits: [] as number[] };
  for (const question of questions.questions) {
    const bucket = question.path === "escalation" ? escalations : parks;
    bucket.count += 1;
    if (question.answer === null) continue;
    bucket.answered += 1;
    const seconds = secondsBetween(
      Date.parse(question.askedAt),
      Date.parse(question.answer.answeredAt),
    );
    if (seconds !== null) bucket.waits.push(seconds);
  }
  return { escalations, parks, blockedBeforeJudgmentFacts: questions.blockedBeforeJudgmentFacts };
}

/** D4：Demand 的第一个事件到归档清单记的终态事件。 */
function leadSecondsOf(strict: StrictArchive): number | null {
  const first = strict.events[0];
  const terminal = strict.events.find((entry) => entry.revision === strict.terminalRevision);
  return first === undefined || terminal === undefined
    ? null
    : secondsBetween(first.at, terminal.at);
}

/** D7：逐条提交折出聚合，提交 k 到 k+1 之间的时间记在提交 k 之后各目标所在的阶段上。 */
function phasesOf(
  runtime: ArchiveRuntime,
  strict: StrictArchive,
  walk: StreamWalk,
): readonly TargetPhases[] {
  let aggregate: RuntimeAggregate | null = null;
  const milliseconds = new Map<string, Record<string, number>>();
  let previous: Readonly<{ at: number; aggregate: RuntimeAggregate }> | null = null;
  for (const commit of strict.commits) {
    aggregate = runtime.applyCommit(aggregate, commit);
    const at = Date.parse(commit.events.at(-1)?.recordedAt ?? "");
    if (previous !== null && !Number.isNaN(at) && at >= previous.at) {
      for (const target of previous.aggregate.state.targetTasks) {
        const phases = milliseconds.get(target.targetTaskId) ?? {};
        addCount(phases, target.phase, at - previous.at);
        milliseconds.set(target.targetTaskId, phases);
      }
    }
    previous = { at, aggregate };
  }
  return [...walk.ordinals.entries()].map(([targetTaskId, ordinal]) => ({
    target: ordinal,
    workType: walk.workTypes.get(targetTaskId) ?? "implementation",
    seconds: Object.fromEntries(
      Object.entries(milliseconds.get(targetTaskId) ?? {}).map(([phase, value]) => [
        phase,
        Math.round(value / 1000),
      ]),
    ),
  }));
}

function measureDemand(
  runtime: ArchiveRuntime,
  archive: ReadArchive,
  strict: StrictArchive,
): DemandMeasures {
  const walk = walkStream(strict.events);
  const { judgment, questions } = runtime.judge(strict.history);
  const workTypes = [...walk.workTypes.values()];
  return {
    number: archive.number,
    demandId: archive.demandId,
    archivedAt: archive.archivedAt,
    outcome: archive.outcome,
    commits: strict.commits.length,
    events: strict.events.length,
    targets: {
      implementation: workTypes.filter((workType) => workType !== "test").length,
      test: workTypes.filter((workType) => workType === "test").length,
    },
    B1: landingOf(walk),
    B2: preparedToOutcome(walk),
    B3: landingToResult(walk),
    B5: parallelismOf(walk),
    C1: firstResultOf(walk),
    C2: attemptsOf(walk),
    C3: reviewTimesOf(walk),
    C4: contradictionsOf(judgment),
    C5: acceptsAgainstRecordOf(judgment),
    D2: questionsOf(questions),
    D4: leadSecondsOf(strict),
    D7: phasesOf(runtime, strict, walk),
  };
}

// ---- F10：两个读取器 ---------------------------------------------------------------

function firstDifference(left: readonly string[], right: readonly string[]): number {
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    if (left[index] !== right[index]) return index;
  }
  return -1;
}

/** 一个归档上两个读取器的比对；说法相同为 null。两边都读不出时不比。 */
function readerDifference(archive: ReadArchive): string | null | undefined {
  const { strict, lenient } = archive;
  if (isUnreadable(lenient)) {
    return isUnreadable(strict) ? undefined : `lenient reader failed (${lenient.unreadable})`;
  }
  if (isUnreadable(strict)) {
    return `strict reader refused (${strict.unreadable}); lenient reader read ${lenient.eventCommits} commits, ${lenient.events.length} events`;
  }
  const differences: string[] = [];
  if (strict.commits.length !== lenient.eventCommits) {
    differences.push(`commits ${strict.commits.length} strict, ${lenient.eventCommits} lenient`);
  }
  const stored = strict.commits.flatMap((commit) => commit.events);
  if (stored.length !== lenient.events.length) {
    differences.push(`events ${stored.length} strict, ${lenient.events.length} lenient`);
  }
  const types = firstDifference(
    stored.map((event) => event.eventType),
    lenient.events.map((event) => event.eventType),
  );
  if (types >= 0) {
    differences.push(
      `event types differ from event ${types + 1} (${stored[types]?.eventType ?? "none"} strict, ${
        lenient.events[types]?.eventType ?? "none"
      } lenient)`,
    );
  }
  const shared = Math.min(stored.length, lenient.events.length);
  let times = 0;
  let data = 0;
  for (let index = 0; index < shared; index += 1) {
    if (stored[index]?.recordedAt !== lenient.events[index]?.recordedAt) times += 1;
    if (JSON.stringify(stored[index]?.data) !== JSON.stringify(lenient.events[index]?.data)) {
      data += 1;
    }
  }
  if (times > 0) differences.push(`recorded times differ on ${times} events`);
  if (data > 0) differences.push(`event data differs on ${data} events`);
  return differences.length === 0 ? null : differences.join("; ");
}

// ---- 汇总 -------------------------------------------------------------------------

function sumAttempts(demands: readonly DemandMeasures[]): AggregateMeasures["C2"] {
  const targets = demands.flatMap((demand) => demand.C2);
  return {
    targets: targets.length,
    results: histogram(targets.map((target) => target.results)),
    reworks: histogram(targets.map((target) => target.reworks)),
    rearms: histogram(targets.map((target) => target.rearms)),
    deliveries: histogram(targets.map((target) => target.deliveries)),
  };
}

function sumContradictions(demands: readonly DemandMeasures[]): AggregateMeasures["C4"] {
  const byKind: Record<string, number> = {};
  const judgmentFacts: Record<JudgmentFacts, number> = {
    recorded: 0,
    partly: 0,
    "not-recorded": 0,
    "no-accepts": 0,
  };
  for (const demand of demands) {
    judgmentFacts[demand.C4.judgmentFacts] += 1;
    for (const [kind, count] of Object.entries(demand.C4.byKind)) addCount(byKind, kind, count);
  }
  return {
    byKind,
    demandsWithAttention: demands.filter((demand) => Object.keys(demand.C4.byKind).length > 0)
      .length,
    judgmentFacts,
  };
}

function sumAcceptsAgainstRecord(demands: readonly DemandMeasures[]): AcceptsAgainstRecord {
  const by: Record<string, number> = {};
  const sum = (pick: (entry: AcceptsAgainstRecord) => number) =>
    demands.reduce((total, demand) => total + pick(demand.C5), 0);
  for (const demand of demands) {
    for (const [key, count] of Object.entries(demand.C5.acceptedNotMet.by))
      addCount(by, key, count);
  }
  return {
    acceptedUnits: sum((entry) => entry.acceptedUnits),
    targetsNotRecorded: sum((entry) => entry.targetsNotRecorded),
    acceptedNotMet: {
      withGrounds: sum((entry) => entry.acceptedNotMet.withGrounds),
      withoutGrounds: sum((entry) => entry.acceptedNotMet.withoutGrounds),
      by,
    },
    acceptedUnchecked: {
      withGrounds: sum((entry) => entry.acceptedUnchecked.withGrounds),
      withoutGrounds: sum((entry) => entry.acceptedUnchecked.withoutGrounds),
    },
    ownNotMetButChecked: sum((entry) => entry.ownNotMetButChecked),
  };
}

function sumPhases(demands: readonly DemandMeasures[]): AggregateMeasures["D7"] {
  const perPhase = new Map<string, number[]>();
  for (const target of demands.flatMap((demand) => demand.D7)) {
    for (const [phase, seconds] of Object.entries(target.seconds)) {
      perPhase.set(phase, [...(perPhase.get(phase) ?? []), seconds]);
    }
  }
  return [...perPhase.entries()]
    .map(([phase, values]) => ({
      phase,
      targets: values.length,
      totalSeconds: values.reduce((sum, value) => sum + value, 0),
      medianSeconds: median(values),
    }))
    .sort(
      (left, right) =>
        right.totalSeconds - left.totalSeconds || (left.phase < right.phase ? -1 : 1),
    );
}

function aggregateOf(demands: readonly DemandMeasures[]): AggregateMeasures {
  const deliveries = demands.flatMap((demand) => demand.B1);
  const firstOutcome: Record<string, number> = {};
  for (const delivery of deliveries) addCount(firstOutcome, delivery.firstDisposition);
  const landed = deliveries.filter((delivery) => delivery.firstDisposition !== "none").length;
  const questions = demands.map((demand) => demand.D2);
  const c1 = (pick: (entry: DemandMeasures["C1"]) => number) =>
    demands.reduce((total, demand) => total + pick(demand.C1), 0);
  return {
    demands: {
      completed: demands.filter((demand) => demand.outcome === "completed").length,
      cancelled: demands.filter((demand) => demand.outcome === "cancelled").length,
    },
    B1: {
      deliveries: deliveries.length,
      firstOutcome,
      acceptedFirstShare: landed === 0 ? null : (firstOutcome.accepted ?? 0) / landed,
      rearmsPerDelivery: histogram(deliveries.map((delivery) => delivery.rearms)),
      callbackReissues: deliveries.reduce((sum, delivery) => sum + delivery.callbackReissues, 0),
    },
    B2: {
      firstGeneration: distribution(demands.flatMap((demand) => demand.B2.firstGeneration)),
      afterRearm: distribution(demands.flatMap((demand) => demand.B2.afterRearm)),
    },
    B3: distribution(demands.flatMap((demand) => demand.B3)),
    B5: {
      multiTargetDemands: demands.filter((demand) => demand.B5.targetsWorking >= 2).length,
      demandsWithOverlap: demands.filter((demand) => demand.B5.groups > 0).length,
      groups: demands.reduce((sum, demand) => sum + demand.B5.groups, 0),
      largestOverlap: Math.max(0, ...demands.map((demand) => demand.B5.largestOverlap)),
    },
    C1: {
      targetsWithResult: c1((entry) => entry.targetsWithResult),
      acceptedOnFirstResult: c1((entry) => entry.acceptedOnFirstResult),
      decidedTargets: c1((entry) => entry.decidedTargets),
      firstDecisionAccept: c1((entry) => entry.firstDecisionAccept),
    },
    C2: sumAttempts(demands),
    C3: {
      eachDecision: distribution(demands.flatMap((demand) => demand.C3.eachDecision)),
      firstDecision: distribution(demands.flatMap((demand) => demand.C3.firstDecision)),
    },
    C4: sumContradictions(demands),
    C5: sumAcceptsAgainstRecord(demands),
    D2: {
      escalations: {
        count: questions.reduce((sum, entry) => sum + entry.escalations.count, 0),
        answered: questions.reduce((sum, entry) => sum + entry.escalations.answered, 0),
        wait: distribution(questions.flatMap((entry) => entry.escalations.waits)),
      },
      parks: {
        count: questions.reduce((sum, entry) => sum + entry.parks.count, 0),
        answered: questions.reduce((sum, entry) => sum + entry.parks.answered, 0),
        waitUpperBound: distribution(questions.flatMap((entry) => entry.parks.waits)),
      },
      blockedBeforeJudgmentFacts: questions.reduce(
        (sum, entry) => sum + entry.blockedBeforeJudgmentFacts,
        0,
      ),
    },
    D4: distribution(demands.flatMap((demand) => (demand.D4 === null ? [] : [demand.D4]))),
    D7: sumPhases(demands),
  };
}

/**
 * `wf metrics demands`：一份账本的全部归档，经 `artifact` 这份制品的运行时读出并量出。读不出的归档带原因列出，
 * 其余照算；账本打不开或制品与清单不符时抛出。
 */
export async function measureArchivedDemands(
  request: Readonly<{ ledger: string; artifact: string }>,
): Promise<ArchivedDemandReport> {
  const runtime = await loadArchiveRuntime(request.artifact);
  const archives = await readLedgerArchives(runtime, request.ledger);
  const demands: DemandMeasures[] = [];
  const unreadable: { number: number; reason: string }[] = [];
  const differences: ReaderDifference[] = [];
  let compared = 0;
  for (const archive of archives) {
    if (isUnreadable(archive.strict)) {
      unreadable.push({ number: archive.number, reason: archive.strict.unreadable });
    } else {
      try {
        demands.push(measureDemand(runtime, archive, archive.strict));
      } catch (error: unknown) {
        unreadable.push({ number: archive.number, reason: unreadableReason(error) });
      }
    }
    const difference = readerDifference(archive);
    if (difference === undefined) continue;
    compared += 1;
    if (difference !== null) differences.push({ number: archive.number, difference });
  }
  return {
    kind: "WakeflowArchivedDemandMetrics",
    schemaVersion: 1,
    status: "passed",
    candidate: runtime.candidate,
    archives: { listed: archives.length, read: demands.length, unreadable },
    demands,
    F10: { compared, same: compared - differences.length, differences },
    aggregate: aggregateOf(demands),
  };
}
