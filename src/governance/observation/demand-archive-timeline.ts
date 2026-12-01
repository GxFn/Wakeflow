import type { DemandArchiveEvent } from "../demand/demand-archive-measures.js";

/**
 * Wakeflow Governance / Observation：一个已归档 Demand 每个目标的时间线（1.4.8）。
 *
 * 从归档负载里宽松读出的事件（`readDemandArchiveEvents`）取每个目标留下记录的步骤：规划、投递准备、投递结局、
 * 重新武装、结果导入、评审决定、上报，时刻一律是 Wakeflow 自己的时钟写下的 `recordedAt`——目标或 Agent 报的
 * 时刻（`observedAt`、`reportedAt`）不进时间线。"回答已记录"的事件只带升级的事件标识，宽松读法没有事件标识可以
 * 对上目标，所以由调用方从严格审计的历史里交进来（`answers`）。另给最后一次投递的两段时长：投递结局记下到这份
 * 投递的结果导入，结果导入到针对它的第一个决定——与维护者工具的两段时长是同一个配对法。认不出形状的事件跳过：
 * 页面是投影，不为一条旁证失败。纯函数，不读盘。
 */

export type DemandArchiveTimelineStep =
  | Readonly<{ readonly kind: "planned" }>
  | Readonly<{ readonly kind: "delivery-prepared" }>
  | Readonly<{
      readonly kind: "delivery-outcome";
      /** `accepted`、`indeterminate`、`rejected-before-send`。 */
      readonly disposition: string;
      /** 结局凭的证据种类（`hook-record`……）。 */
      readonly evidence: string;
    }>
  | Readonly<{ readonly kind: "delivery-rearmed" }>
  | Readonly<{
      readonly kind: "result-imported";
      /** 这个目标导入的第几份结果，从 1 起。 */
      readonly resultNumber: number;
      readonly outcome: string;
    }>
  | Readonly<{ readonly kind: "decided"; readonly decision: string }>
  | Readonly<{ readonly kind: "escalated" }>
  | Readonly<{ readonly kind: "answer-recorded" }>;

export interface DemandArchiveTimelineRow {
  readonly at: string;
  readonly step: DemandArchiveTimelineStep;
}

export interface DemandArchiveTargetTimeline {
  readonly targetTaskId: string;
  /** 按时刻，同一时刻保持事件的先后。 */
  readonly rows: readonly Readonly<DemandArchiveTimelineRow>[];
  /** 最后一次投递：结局记下到它的结果导入；缺一端为 null。 */
  readonly deliveryToResultSeconds: number | null;
  /** 最后一次投递的结果导入到针对它的第一个决定；缺一端为 null。 */
  readonly resultToDecisionSeconds: number | null;
}

/** 一条"回答已记录"：严格历史里已回答的升级，带它所属的目标。 */
export interface DemandArchiveTimelineAnswer {
  readonly targetTaskId: string;
  readonly recordedAt: string;
}

type JsonRecord = Readonly<Record<string, unknown>>;

function recordAt(value: unknown, key: string): JsonRecord {
  const member =
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as JsonRecord)[key]
      : undefined;
  return typeof member === "object" && member !== null && !Array.isArray(member)
    ? (member as JsonRecord)
    : {};
}

function stringAt(value: JsonRecord, key: string): string | null {
  const member = value[key];
  return typeof member === "string" && member !== "" ? member : null;
}

function secondsBetween(earlier: string | null, later: string | null): number | null {
  if (earlier === null || later === null) return null;
  const from = Date.parse(earlier);
  const to = Date.parse(later);
  if (Number.isNaN(from) || Number.isNaN(to) || to < from) return null;
  return Math.round((to - from) / 1000);
}

/** 一个目标在读的过程中积下的东西。 */
interface TargetDraft {
  readonly rows: Readonly<DemandArchiveTimelineRow>[];
  readonly results: Readonly<{
    readonly deliveryId: string | null;
    readonly resultId: string | null;
    readonly at: string;
  }>[];
  lastDeliveryId: string | null;
}

interface TimelineDraft {
  readonly targets: Map<string, TargetDraft>;
  /** 投递标识 → 目标。 */
  readonly deliveryTargets: Map<string, string>;
  /** 投递标识 → 最后一次结局记下的时刻。 */
  readonly outcomeAt: Map<string, string>;
  /** 结果标识 → 针对它的第一个决定的时刻。 */
  readonly firstDecisionAt: Map<string, string>;
}

function targetDraft(draft: TimelineDraft, targetTaskId: string): TargetDraft {
  let target = draft.targets.get(targetTaskId);
  if (target === undefined) {
    target = { rows: [], results: [], lastDeliveryId: null };
    draft.targets.set(targetTaskId, target);
  }
  return target;
}

function addRow(
  draft: TimelineDraft,
  targetTaskId: string | null,
  at: string,
  step: DemandArchiveTimelineStep,
): void {
  if (targetTaskId === null) return;
  targetDraft(draft, targetTaskId).rows.push(Object.freeze({ at, step }));
}

function readPlanned(draft: TimelineDraft, event: Readonly<DemandArchiveEvent>): void {
  const targetTaskId = stringAt(recordAt(event.data, "taskPackage"), "targetTaskId");
  addRow(draft, targetTaskId, event.recordedAt, { kind: "planned" });
}

function readPrepared(draft: TimelineDraft, event: Readonly<DemandArchiveEvent>): void {
  const envelope = recordAt(event.data, "envelope");
  const deliveryId = stringAt(envelope, "deliveryId");
  const targetTaskId = stringAt(recordAt(envelope, "target"), "targetTaskId");
  if (deliveryId === null || targetTaskId === null) return;
  draft.deliveryTargets.set(deliveryId, targetTaskId);
  targetDraft(draft, targetTaskId).lastDeliveryId = deliveryId;
  addRow(draft, targetTaskId, event.recordedAt, { kind: "delivery-prepared" });
}

function readOutcome(draft: TimelineDraft, event: Readonly<DemandArchiveEvent>): void {
  const outcome = recordAt(event.data, "outcome");
  const deliveryId = stringAt(outcome, "deliveryId");
  if (deliveryId === null) return;
  draft.outcomeAt.set(deliveryId, event.recordedAt);
  addRow(draft, draft.deliveryTargets.get(deliveryId) ?? null, event.recordedAt, {
    kind: "delivery-outcome",
    disposition: stringAt(outcome, "disposition") ?? "unknown",
    evidence: stringAt(recordAt(outcome, "evidence"), "kind") ?? "unknown",
  });
}

function readRearm(draft: TimelineDraft, event: Readonly<DemandArchiveEvent>): void {
  const deliveryId = stringAt(recordAt(event.data, "rearm"), "deliveryId");
  if (deliveryId === null) return;
  addRow(draft, draft.deliveryTargets.get(deliveryId) ?? null, event.recordedAt, {
    kind: "delivery-rearmed",
  });
}

function readResult(draft: TimelineDraft, event: Readonly<DemandArchiveEvent>): void {
  const result = recordAt(event.data, "result");
  const targetTaskId = stringAt(result, "targetTaskId");
  if (targetTaskId === null) return;
  const target = targetDraft(draft, targetTaskId);
  target.results.push({
    deliveryId: stringAt(result, "deliveryId"),
    resultId: stringAt(result, "targetResultId"),
    at: event.recordedAt,
  });
  addRow(draft, targetTaskId, event.recordedAt, {
    kind: "result-imported",
    resultNumber: target.results.length,
    outcome: stringAt(recordAt(result, "report"), "outcome") ?? "unknown",
  });
}

function readDecision(draft: TimelineDraft, event: Readonly<DemandArchiveEvent>): void {
  const decision = recordAt(event.data, "decision");
  const resultId = stringAt(recordAt(decision, "reviewed"), "targetResultId");
  if (resultId !== null && !draft.firstDecisionAt.has(resultId)) {
    draft.firstDecisionAt.set(resultId, event.recordedAt);
  }
  addRow(draft, stringAt(decision, "targetTaskId"), event.recordedAt, {
    kind: "decided",
    decision: stringAt(decision, "decision") ?? "unknown",
  });
}

function readEscalation(draft: TimelineDraft, event: Readonly<DemandArchiveEvent>): void {
  const source = recordAt(recordAt(event.data, "escalation"), "source");
  addRow(draft, stringAt(source, "targetTaskId"), event.recordedAt, { kind: "escalated" });
}

const READERS: ReadonlyMap<
  string,
  (draft: TimelineDraft, event: Readonly<DemandArchiveEvent>) => void
> = new Map([
  ["tasking.target-task-planned", readPlanned],
  ["delivery.delivery-prepared", readPrepared],
  ["delivery.delivery-outcome-recorded", readOutcome],
  ["delivery.delivery-rearmed", readRearm],
  ["result.target-result-recorded", readResult],
  ["review.target-result-decided", readDecision],
  ["lifecycle.demand-escalated", readEscalation],
]);

function byTime(
  left: Readonly<DemandArchiveTimelineRow>,
  right: Readonly<DemandArchiveTimelineRow>,
): number {
  return left.at < right.at ? -1 : left.at > right.at ? 1 : 0;
}

function finish(
  draft: TimelineDraft,
  targetTaskId: string,
  target: TargetDraft,
): Readonly<DemandArchiveTargetTimeline> {
  const last = target.lastDeliveryId;
  const result =
    last === null ? undefined : target.results.find((entry) => entry.deliveryId === last);
  const resultId = result?.resultId ?? null;
  return Object.freeze({
    targetTaskId,
    // 稳定排序：同一时刻保持事件的先后，回答排在同一时刻的事件之后。
    rows: Object.freeze([...target.rows].sort(byTime)),
    deliveryToResultSeconds: secondsBetween(
      last === null ? null : (draft.outcomeAt.get(last) ?? null),
      result?.at ?? null,
    ),
    resultToDecisionSeconds: secondsBetween(
      result?.at ?? null,
      resultId === null ? null : (draft.firstDecisionAt.get(resultId) ?? null),
    ),
  });
}

/** 每个目标的时间线，按目标第一次出现的先后；没有任何一步的目标不出现。 */
export function demandArchiveTimelineOf(
  events: readonly Readonly<DemandArchiveEvent>[],
  answers: readonly Readonly<DemandArchiveTimelineAnswer>[] = [],
): readonly Readonly<DemandArchiveTargetTimeline>[] {
  const draft: TimelineDraft = {
    targets: new Map(),
    deliveryTargets: new Map(),
    outcomeAt: new Map(),
    firstDecisionAt: new Map(),
  };
  for (const event of events) READERS.get(event.eventType)?.(draft, event);
  for (const answer of answers) {
    addRow(draft, answer.targetTaskId, answer.recordedAt, { kind: "answer-recorded" });
  }
  return Object.freeze(
    [...draft.targets.entries()].map(([targetTaskId, target]) =>
      finish(draft, targetTaskId, target),
    ),
  );
}
