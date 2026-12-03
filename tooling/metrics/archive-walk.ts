import type { TimedEvent } from "./archive-reading.js";
import type {
  RuntimeEvidenceSource,
  RuntimeResultReport,
  RuntimeTestContractStep,
} from "./archive-runtime.js";

/**
 * Wakeflow Tooling / Metrics：按流序走一遍一个归档的升级过的事件，得出投递、结果、决定与证据各自的事实。
 *
 * `wf metrics demands`（`archive-metrics.ts`）、它的 Test 半边与 Design/Test 设计第 7 节的两项
 * （`archive-design-test.ts`）、用量报告读的归档结局（`archive-outcome.ts`）都从这一次走读取数，所以"第一份
 * 结果被接受""落地到导入""导入到决定""第一个事件到清单记的终态事件"在各个命令里只有一个定义（登记 D17）。
 * 纯函数：输入是严格读出、经运行时升级过的事件（`archive-reading.ts`），这里不读文件。
 */

export interface SecondsDistribution {
  readonly count: number;
  readonly median: number | null;
  readonly max: number | null;
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] ?? 0;
  return sorted.length % 2 === 1 ? upper : ((sorted[middle - 1] ?? 0) + upper) / 2;
}

export function distribution(values: readonly number[]): SecondsDistribution {
  return {
    count: values.length,
    median: median(values),
    max: values.length === 0 ? null : Math.max(...values),
  };
}

export function secondsBetween(earlier: number | undefined, later: number): number | null {
  if (earlier === undefined || Number.isNaN(earlier) || Number.isNaN(later) || later < earlier) {
    return null;
  }
  return Math.round((later - earlier) / 1000);
}

export function histogram(values: readonly number[]): Readonly<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const value of [...values].sort((left, right) => left - right)) {
    counts[String(value)] = (counts[String(value)] ?? 0) + 1;
  }
  return counts;
}

export function addCount(counts: Record<string, number>, key: string, by = 1): void {
  counts[key] = (counts[key] ?? 0) + by;
}

/** `rework` 与 `request-another-attempt` 两种送回。 */
export const SENT_BACK: ReadonlySet<string> = new Set(["rework", "request-another-attempt"]);

export interface DeliveryWalk {
  readonly targetTaskId: string;
  readonly workType: string;
  readonly preparedAt: number;
  readonly outcomes: { generation: number; disposition: string; at: number }[];
  readonly rearms: { generation: number; at: number }[];
  callbackReissues: number;
}

export interface ResultWalk {
  readonly targetTaskId: string;
  readonly deliveryId: string;
  readonly at: number;
  /** 这份结果导入之前，它的投递最近一次记下结局的时刻（落地）。 */
  readonly landedAt: number | undefined;
  readonly workType: string;
  readonly report: RuntimeResultReport | null;
}

export interface DecisionWalk {
  readonly targetTaskId: string;
  readonly decision: string;
  readonly targetResultId: string;
  readonly at: number;
}

/**
 * 测试目标的冻结合同：步骤，它是不是产品缺陷修复之后的重测（`lineage.kind = retest`），是不是使用者选了换合同
 * 之后的替换合同（`lineage.kind = contract-replacement`，1.4.11 B4）。
 */
export interface TestPackageWalk {
  readonly steps: readonly RuntimeTestContractStep[];
  readonly retest: boolean;
  readonly contractReplacement: boolean;
}

/** 提交证据登记时的观察：改动的路径数与补丁字节数。 */
export interface CommitObservationWalk {
  readonly paths: number;
  readonly patchBytes: number;
}

export interface StreamWalk {
  readonly ordinals: ReadonlyMap<string, number>;
  readonly workTypes: ReadonlyMap<string, string>;
  readonly testPackages: ReadonlyMap<string, TestPackageWalk>;
  readonly deliveries: ReadonlyMap<string, DeliveryWalk>;
  readonly results: ReadonlyMap<string, ResultWalk>;
  readonly decisions: readonly DecisionWalk[];
  /** 键是 `<repositoryId> <commitOid>`；同一个提交登记两次时留第一次的观察。 */
  readonly commitObservations: ReadonlyMap<string, CommitObservationWalk>;
}

export function commitKey(repositoryId: string, commitOid: string): string {
  return `${repositoryId} ${commitOid}`;
}

function commitObservationOf(source: RuntimeEvidenceSource): CommitObservationWalk | null {
  if (source.kind !== "commit" || source.observation === undefined) return null;
  return { paths: source.observation.changedPathCount, patchBytes: source.observation.patch.bytes };
}

interface MutableWalk {
  readonly ordinals: Map<string, number>;
  readonly workTypes: Map<string, string>;
  readonly testPackages: Map<string, TestPackageWalk>;
  readonly deliveries: Map<string, DeliveryWalk>;
  readonly results: Map<string, ResultWalk>;
  readonly decisions: DecisionWalk[];
  readonly commitObservations: Map<string, CommitObservationWalk>;
  readonly lastOutcomeAt: Map<string, number>;
}

function walkPlanning(walk: MutableWalk, entry: TimedEvent): boolean {
  const { event, at } = entry;
  switch (event.eventType) {
    case "tasking.target-task-planned": {
      const { targetTaskId, workType, testContract, lineage } = event.data.taskPackage;
      if (!walk.ordinals.has(targetTaskId)) walk.ordinals.set(targetTaskId, walk.ordinals.size + 1);
      walk.workTypes.set(targetTaskId, workType);
      if (testContract !== undefined) {
        walk.testPackages.set(targetTaskId, {
          steps: testContract.steps,
          retest: lineage?.kind === "retest",
          contractReplacement: lineage?.kind === "contract-replacement",
        });
      }
      return true;
    }
    case "delivery.delivery-prepared": {
      const envelope = event.data.envelope;
      walk.deliveries.set(envelope.deliveryId, {
        targetTaskId: envelope.target.targetTaskId,
        workType: envelope.workType,
        preparedAt: at,
        outcomes: [],
        rearms: [],
        callbackReissues: 0,
      });
      return true;
    }
    case "delivery.delivery-outcome-recorded": {
      const outcome = event.data.outcome;
      walk.deliveries.get(outcome.deliveryId)?.outcomes.push({
        generation: outcome.generation,
        disposition: outcome.disposition,
        at,
      });
      walk.lastOutcomeAt.set(outcome.deliveryId, at);
      return true;
    }
    case "delivery.delivery-rearmed": {
      const rearm = event.data.rearm;
      walk.deliveries.get(rearm.deliveryId)?.rearms.push({ generation: rearm.generation, at });
      return true;
    }
    default:
      return false;
  }
}

function walkReview(walk: MutableWalk, entry: TimedEvent): void {
  const { event, at } = entry;
  switch (event.eventType) {
    case "result.target-result-recorded": {
      const result = event.data.result;
      walk.results.set(result.targetResultId, {
        targetTaskId: result.targetTaskId,
        deliveryId: result.deliveryId,
        at,
        landedAt: walk.lastOutcomeAt.get(result.deliveryId),
        workType: result.workType ?? walk.workTypes.get(result.targetTaskId) ?? "implementation",
        report: result.report ?? null,
      });
      break;
    }
    case "result.callback-reissued": {
      const result = walk.results.get(event.data.reissue.targetResultId);
      const delivery = result === undefined ? undefined : walk.deliveries.get(result.deliveryId);
      if (delivery !== undefined) delivery.callbackReissues += 1;
      break;
    }
    case "review.target-result-decided": {
      const decision = event.data.decision;
      walk.decisions.push({
        targetTaskId: decision.targetTaskId,
        decision: decision.decision,
        targetResultId: decision.reviewed.targetResultId,
        at,
      });
      break;
    }
    case "evidence.managed-evidence-recorded": {
      const source = event.data.manifest.source;
      const observation = commitObservationOf(source);
      if (observation === null || source.repositoryId === undefined) break;
      const key = commitKey(source.repositoryId, source.commitOid ?? "");
      if (!walk.commitObservations.has(key)) walk.commitObservations.set(key, observation);
      break;
    }
    default:
      break;
  }
}

/** 按流序走一遍事件：投递、结果、决定与提交证据各自的事实。 */
export function walkStream(events: readonly TimedEvent[]): StreamWalk {
  const walk: MutableWalk = {
    ordinals: new Map(),
    workTypes: new Map(),
    testPackages: new Map(),
    deliveries: new Map(),
    results: new Map(),
    decisions: [],
    commitObservations: new Map(),
    lastOutcomeAt: new Map(),
  };
  for (const entry of events) {
    if (!walkPlanning(walk, entry)) walkReview(walk, entry);
  }
  return walk;
}

/** B3：每份结果的"落地 → 导入"。 */
export function landingToResult(walk: StreamWalk): readonly number[] {
  return [...walk.results.values()].flatMap((result) => {
    const seconds = secondsBetween(result.landedAt, result.at);
    return seconds === null ? [] : [seconds];
  });
}

export interface FirstResultCounts {
  /** 有结果的目标数，与其中接受的那份结果就是它第一份结果的（"一次通过"的唯一定义，登记 D17）。 */
  readonly targetsWithResult: number;
  readonly acceptedOnFirstResult: number;
  /** 旧的数：有过决定的目标数，与其中第一个决定就是 accept 的。只作为"第一个决定就是接受"印出。 */
  readonly decidedTargets: number;
  readonly firstDecisionAccept: number;
}

/** C1：两个数都给，分母不同；`workType` 给出时只数这一种工作类型的目标。 */
export function firstResultOf(walk: StreamWalk, workType?: string): FirstResultCounts {
  const counted = (targetTaskId: string) =>
    workType === undefined || (walk.workTypes.get(targetTaskId) ?? "implementation") === workType;
  const firstResult = new Map<string, string>();
  for (const [targetResultId, result] of walk.results) {
    if (counted(result.targetTaskId) && !firstResult.has(result.targetTaskId)) {
      firstResult.set(result.targetTaskId, targetResultId);
    }
  }
  const firstDecision = new Map<string, string>();
  const acceptedFirst = new Set<string>();
  for (const decision of walk.decisions) {
    if (!counted(decision.targetTaskId)) continue;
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

export interface ReviewTimes {
  readonly eachDecision: readonly number[];
  readonly firstDecision: readonly number[];
}

/** C3：结果导入到针对它的每一份决定，与到它的第一份决定。 */
export function reviewTimesOf(walk: StreamWalk): ReviewTimes {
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

/** 一份结果的第一份决定：种类与时刻；还没有决定为 null。 */
export function firstDecisionOn(
  walk: StreamWalk,
  targetResultId: string,
): Readonly<{ decision: string; at: number }> | null {
  const found = walk.decisions.find((decision) => decision.targetResultId === targetResultId);
  return found === undefined ? null : { decision: found.decision, at: found.at };
}

/**
 * D4：Demand 的第一个事件到归档清单记的终态事件。续接过的 Demand 完成不止一次：清单记的是最后那一次，
 * 所以这里取它，不取第一个终态事件（登记 D17）。
 */
export function leadSecondsOf(
  archive: Readonly<{ events: readonly TimedEvent[]; terminalRevision: number }>,
): number | null {
  const first = archive.events[0];
  const terminal = archive.events.find((entry) => entry.revision === archive.terminalRevision);
  return first === undefined || terminal === undefined
    ? null
    : secondsBetween(first.at, terminal.at);
}

/** 清单记的终态事件的时刻（毫秒）；找不到为 null。 */
export function terminalAtOf(
  archive: Readonly<{ events: readonly TimedEvent[]; terminalRevision: number }>,
): number | null {
  const terminal = archive.events.find((entry) => entry.revision === archive.terminalRevision);
  return terminal === undefined || Number.isNaN(terminal.at) ? null : terminal.at;
}
