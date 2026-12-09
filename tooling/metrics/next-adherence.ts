import {
  isUnreadable,
  type ReadArchive,
  readArchiveAuthority,
  readLedgerArchives,
  type StrictArchive,
  type TimedEvent,
  unreadableReason,
} from "./archive-reading.js";
import {
  type ArchiveRuntime,
  loadArchiveRuntime,
  type RuntimeArchivedAuthority,
  type RuntimeEvent,
  type RuntimeNext,
  type RuntimeRoot,
  type RuntimeRoute,
} from "./archive-runtime.js";
import { readUsageFiles, type UsageCall } from "./usage-metrics.js";

/**
 * Wakeflow Tooling / Metrics：下一步的遵循率（`wf metrics next`，测量清单 A1、A2）。
 *
 * 每个归档逐条提交重放：第 k 条提交之后，按运行时的做法推出路线与 `next`——提交前缀的审计
 * （`auditTargetResultHistoryOfCommits`）、由它建的评审快照、`buildDemandControllerRoute`、`deriveNextProjection`
 * ——再看第 k+1 条提交做了什么。路线要的根权威在归档模式下由运行时已有的函数拼出：负载里的 `identity.json` 与
 * `authority.json` 经运行时的解析与摘要，账本里的需求记录经 `admitDemandAuthority`，并核对修订 1 的发布事件
 * 记着这两份摘要（活动根的加载核对的同一条闭合）。
 *
 * 第 k+1 条提交归入四类之一：做了 `next` 点名的那件；推进了当时开着的另一个前沿；不回答任何前沿（证据、续接、
 * 取消、升级的回答、回调重发）；没有一个开着的前沿要它做的事。一条提交推进哪个前沿，由它的第一个能推进前沿的
 * 事件决定（`delivery-prepared` 对应投递规划，`result-recorded` 对应结果导入，依此类推）。取代一个目标的规划
 * （`lineage.kind: replacement`）既算规划，也算推进了被取代目标当时的前沿——那是关掉那个前沿的另一条路。
 *
 * 规划缺口（1.4.12 批 N1）：运行时有规划事实时，每一步另算一个必须为零的数——前一条提交之后 `next` 是完成或测试
 * 规划、而那一刻的规划缺口不空的步数。`--since` 只重放修订 1 不早于给定时刻的归档（归档不带版本，只带时刻）。
 *
 * 看不见的：只读调用、窗口与认领的路线（它们不写提交）、Controller 那一刻实际看到的 `next`（工具结果、`status`
 * 或窗口一级的下一步），以及被拒绝而没有留下提交的调用。只读。
 *
 * 给了工作区（`--root`，1.4.12）时，第 k+1 条提交改拿那之前显示过的 `next` 比：用量行抄着结果显示的前沿与责任方
 * （ADR-0034 的 2026-12-07 补记），取这个 Demand 的、时刻落在第 k 条与第 k+1 条提交之间的最后一行，只认结果的
 * `next` 就是这个 Demand 的 `next` 的那些工具（`shownNextBetween`；verify 与预览不算）；没有这样一行的那一步照旧
 * 重放。显示给哪个窗口都一样：两条提交之间每个列出的结果读同一条路线。行里没有目标，所以显示的前沿与重放的不同时
 * 只比前沿的种类。
 */

export type AdherenceClass = "named" | "other-frontier" | "no-frontier" | "not-called-for";

export interface AdherenceStep {
  /** 被分类的提交（从 2 起）。 */
  readonly commit: number;
  readonly class: AdherenceClass | "route-unavailable";
  /** 前一条提交之后的 `next` 前沿：给了工作区且那一步有显示它的用量行时是显示的那个，否则是重放的。 */
  readonly next: string | null;
  /** 这条提交推进的前沿（`no-frontier` 时是它的事件说明）。 */
  readonly done: string;
}

/**
 * 同一个目标的同一个前沿又一次被推进，中间没有证据、也没有这个目标的新结果（A2）。`afterAnswer`：两次之间记下了
 * 使用者对一次升级的回答（`decision-recorded`）——按定义仍算一次，但那是新的信息，不是原地打转。
 */
export interface FrontierRecurrence {
  readonly target: number | null;
  readonly frontier: string;
  readonly commits: readonly [number, number];
  readonly afterAnswer: boolean;
}

export interface DemandAdherence {
  readonly number: number;
  readonly demandId: string;
  readonly commits: number;
  readonly classes: Readonly<Record<AdherenceClass, number>>;
  readonly routeUnavailable: readonly Readonly<{ commit: number; reason: string }>[];
  /** 不是 `next` 的那些提交：`next 前沿 → 推进的前沿`，按出现次数。 */
  readonly notNextPairs: Readonly<Record<string, number>>;
  readonly noFrontier: Readonly<Record<string, number>>;
  readonly recurrences: readonly FrontierRecurrence[];
  /**
   * 前一条提交之后 `next` 是完成或测试规划、而重放出的规划缺口不空的那些提交（必须没有）；运行时没有规划事实
   * （1.4.12 批 N1 之前的制品）时为 null。
   */
  readonly nextPastGap: readonly number[] | null;
  readonly steps: readonly AdherenceStep[];
  /** 拿用量行上显示的 `next` 比的步数，与其中显示的前沿和重放的不同的步数（没给工作区时都是 0）。 */
  readonly shown: Readonly<{ steps: number; differs: number }>;
}

export interface NextAdherenceReport {
  readonly kind: "WakeflowNextAdherence";
  readonly schemaVersion: 1;
  readonly status: "passed";
  readonly candidate: Readonly<{ hostId: string; version: string; manifestDigest: string }>;
  /** `--since` 给的时刻；没给为 null。 */
  readonly since: string | null;
  readonly archives: Readonly<{
    listed: number;
    /** 修订 1 早于 `since` 而没有重放的归档（读不出修订 1 的按归档时刻）。 */
    beforeSince: number;
    replayed: number;
    unreadable: readonly Readonly<{ number: number; reason: string }>[];
  }>;
  readonly demands: readonly DemandAdherence[];
  readonly aggregate: Readonly<{
    classified: number;
    classes: Readonly<Record<AdherenceClass, number>>;
    routeUnavailable: number;
    notNextPairs: readonly Readonly<{ pair: string; count: number }>[];
    noFrontier: Readonly<Record<string, number>>;
    recurrences: Readonly<{
      count: number;
      afterAnswer: number;
      demands: number;
      byFrontier: Readonly<Record<string, number>>;
    }>;
    /** 各 Demand 的 `nextPastGap` 之和；运行时没有规划事实时为 null。 */
    nextPastGap: number | null;
    /** 没给工作区为 null。 */
    shown: Readonly<{ steps: number; differs: number }> | null;
  }>;
  readonly unseen: readonly string[];
}

const UNSEEN_SHOWN =
  "the next the Controller was actually shown (tool result, status, window-level next) is not recorded";

const UNSEEN = Object.freeze([
  "read-only calls (status, verify, inspect_board, inspect_target_result_review) leave no commit",
  "window and claim routes (register_window_binding, pod) are not in the Demand stream",
  UNSEEN_SHOWN,
  "refused or failed calls leave no commit",
]);

/**
 * 结果的 `next` 就是这个 Demand 的 `next` 的工具（1.4.12 批 R 的评审）：追加 Demand 流的七个工具与带 `demandId` 的
 * status 每次都是；快速、续接、完成、取消与证据只在应用时是（预览点名同一个动作的应用，`demand-complete-apply`
 * 一类；被阻塞的预览显示 Controller 而没有前沿，不能读成显示了"没有前沿"）。verify 不算：它的 `next` 是工作区一级的
 * （门全过时没有前沿，门没过时是维护）。建立 Demand 的应用不在里面：它的行不带 Demand（请求没有 `demandId`，结果只在
 * `publication` 里带它），之后那一步照旧重放（第二眼 F3）。
 */
const DEMAND_NEXT_TOOLS = Object.freeze([
  "plan_target_task",
  "prepare_delivery",
  "record_delivery_outcome",
  "rearm_delivery",
  "import_target_result",
  "record_implementation_review_decision",
  "record_test_review_decision",
  "status",
]);
const DEMAND_NEXT_APPLIES = Object.freeze([
  "quick_demand",
  "continue_demand",
  "complete_demand",
  "cancel_demand",
  "record_evidence",
]);

/**
 * 一个 Demand 自己的 `next` 能点名的前沿：路线的 18 种（status 结果 Schema 的 `frontier`），被打断事务的恢复，规划
 * 事实读不出（1.4.12 批 N1），以及 1.4.12 之前用量行里归档之后的续接。别的前沿（窗口、维护、制品）不是这个 Demand
 * 的下一步。
 */
export const DEMAND_NEXT_FRONTIERS = Object.freeze([
  "implementation-task-planning",
  "research-completion-required",
  "demand-completion-preflight",
  "test-task-planning",
  "decision-required",
  "implementation-delivery-planning",
  "implementation-host-effect-execution",
  "implementation-target-result-import",
  "implementation-host-effect-rearm",
  "implementation-result-review",
  "implementation-review-blocked",
  "test-delivery-planning",
  "test-host-effect-execution",
  "test-target-result-import",
  "test-result-review",
  "test-delivery-rerun-planning",
  "test-review-blocked",
  "test-host-effect-rearm",
  "demand-recovery",
  "planning-facts-unreadable",
  // 1.4.12 起没有产出者；留着让 1.4.12 之前写下的用量行照旧读得出。
  "demand-continuation",
]);

function showsDemandNext(call: UsageCall): boolean {
  const applied =
    DEMAND_NEXT_TOOLS.includes(call.tool) ||
    (DEMAND_NEXT_APPLIES.includes(call.tool) && (call.op ?? "").split(",").includes("mode=apply"));
  return (
    applied &&
    call.nextOwner !== null &&
    (call.next === null || DEMAND_NEXT_FRONTIERS.includes(call.next))
  );
}

/**
 * 第 k+1 条提交之前显示的 `next` 前沿：这个 Demand 的、结果的 `next` 是它的 `next` 的用量行里（见上），时刻在
 * `[from, until)` 的最后一行（行在结果建好之后写，所以写出第 k 条提交的那次调用自己的行也在里面）；没有为
 * undefined，前沿为 null 是显示了"没有前沿"。
 */
export function shownNextBetween(
  calls: readonly UsageCall[],
  demandId: string,
  from: number,
  until: number,
): string | null | undefined {
  return calls.findLast(
    (call) =>
      call.demand === demandId && showsDemandNext(call) && call.at >= from && call.at < until,
  )?.next;
}

const NO_FRONTIER_LABELS: Readonly<Record<string, string>> = Object.freeze({
  "evidence.managed-evidence-recorded": "evidence",
  "lifecycle.demand-cancelled": "cancel",
  "lifecycle.decision-recorded": "escalation answer",
  "lifecycle.demand-escalated": "escalation",
  "result.callback-reissued": "callback reissue",
  "review.product-defect-remediation-authorized": "remediation authorization",
  "publication.demand-published": "publication",
});

/**
 * 一条提交推进的前沿：可能的前沿种类（同一事件在实现与测试、首次与重来时种类不同）与它的目标。`replaced`：取代
 * 规划同时推进的被取代目标的前沿。
 */
export interface Advance {
  readonly kinds: readonly string[];
  readonly targetTaskId: string | null;
  readonly replaced?: Readonly<{ kinds: readonly string[]; targetTaskId: string }>;
}

/** 可被取代的实现目标停着的前沿（planned、两种返工、发送前被拒、升级回答后的评审、搁置的评审）。 */
const REPLACEABLE_TARGET_FRONTIERS = Object.freeze([
  "implementation-delivery-planning",
  "implementation-host-effect-rearm",
  "implementation-result-review",
  "implementation-review-blocked",
]);

/** 必须为零的那个数看的 `next`：完成与测试规划。 */
const PAST_GAP_FRONTIERS = Object.freeze(["demand-completion-preflight", "test-task-planning"]);

interface StreamMaps {
  readonly workTypes: Map<string, string>;
  readonly deliveries: Map<string, Readonly<{ targetTaskId: string; workType: string }>>;
  readonly ordinals: Map<string, number>;
}

function byWorkType(
  workType: string | undefined,
  implementation: readonly string[],
  test: readonly string[],
): readonly string[] {
  return workType === "test" ? test : implementation;
}

/** 一条事件推进的前沿；不推进前沿的事件为 null。顺手记下目标与投递，供后面的事件查。 */
function advanceOf(event: RuntimeEvent, maps: StreamMaps): Advance | null {
  switch (event.eventType) {
    case "tasking.target-task-planned": {
      const { targetTaskId, workType, lineage } = event.data.taskPackage;
      maps.workTypes.set(targetTaskId, workType);
      if (!maps.ordinals.has(targetTaskId)) maps.ordinals.set(targetTaskId, maps.ordinals.size + 1);
      const replaces =
        workType !== "test" && lineage?.kind === "replacement"
          ? lineage.replacesTargetTaskId
          : undefined;
      return {
        kinds: byWorkType(workType, ["implementation-task-planning"], ["test-task-planning"]),
        targetTaskId: null,
        ...(replaces === undefined
          ? {}
          : { replaced: { kinds: REPLACEABLE_TARGET_FRONTIERS, targetTaskId: replaces } }),
      };
    }
    case "delivery.delivery-prepared": {
      const envelope = event.data.envelope;
      const targetTaskId = envelope.target.targetTaskId;
      maps.deliveries.set(envelope.deliveryId, { targetTaskId, workType: envelope.workType });
      return {
        kinds: byWorkType(
          envelope.workType,
          ["implementation-delivery-planning"],
          ["test-delivery-planning", "test-delivery-rerun-planning"],
        ),
        targetTaskId,
      };
    }
    case "delivery.delivery-outcome-recorded":
    case "delivery.delivery-rearmed": {
      const deliveryId =
        event.eventType === "delivery.delivery-rearmed"
          ? event.data.rearm.deliveryId
          : event.data.outcome.deliveryId;
      const delivery = maps.deliveries.get(deliveryId);
      const rearm = event.eventType === "delivery.delivery-rearmed";
      return {
        kinds: byWorkType(
          delivery?.workType,
          [rearm ? "implementation-host-effect-rearm" : "implementation-host-effect-execution"],
          [rearm ? "test-host-effect-rearm" : "test-host-effect-execution"],
        ),
        targetTaskId: delivery?.targetTaskId ?? null,
      };
    }
    case "result.target-result-recorded": {
      const targetTaskId = event.data.result.targetTaskId;
      return {
        kinds: byWorkType(
          maps.workTypes.get(targetTaskId),
          ["implementation-target-result-import"],
          ["test-target-result-import"],
        ),
        targetTaskId,
      };
    }
    case "review.target-result-decided": {
      const targetTaskId = event.data.decision.targetTaskId;
      return {
        kinds: byWorkType(
          maps.workTypes.get(targetTaskId),
          ["implementation-result-review", "implementation-review-blocked"],
          ["test-result-review", "test-review-blocked"],
        ),
        targetTaskId,
      };
    }
    case "lifecycle.demand-completed":
      return {
        kinds: ["demand-completion-preflight", "research-completion-required"],
        targetTaskId: null,
      };
    default:
      return null;
  }
}

function noFrontierLabel(event: RuntimeEvent): string {
  if (event.eventType === "lifecycle.demand-continued") {
    return event.data.continuation.kind === "requirement-supplement" ? "supplement" : "continue";
  }
  return NO_FRONTIER_LABELS[event.eventType] ?? event.eventType;
}

export type CommitAdvance = Readonly<{ advance: Advance }> | Readonly<{ label: string }>;

/** 一条提交推进的前沿：它的第一个能推进前沿的事件；一个都没有时是它第一个事件的说明。 */
function commitAdvance(events: readonly TimedEvent[], maps: StreamMaps): CommitAdvance {
  let found: Advance | null = null;
  for (const { event } of events) {
    const advance = advanceOf(event, maps);
    if (found === null && advance !== null) found = advance;
  }
  if (found !== null) return { advance: found };
  const first = events[0];
  return { label: first === undefined ? "empty" : noFrontierLabel(first.event) };
}

function sameTarget(
  frontier: RuntimeRoute["frontiers"][number],
  targetTaskId: string | null,
): boolean {
  return targetTaskId === null
    ? frontier.scope === "demand"
    : frontier.target?.targetTaskId === targetTaskId;
}

/**
 * 把一条提交按前一条之后的路线归类，并给出它推进的前沿（A2 用）。取代规划先按规划、再按被取代目标的前沿比对。
 * 导出给测试。
 */
export function classify(
  route: RuntimeRoute,
  next: RuntimeNext,
  advanced: CommitAdvance,
  anyTarget = false,
): Readonly<{ class: AdherenceClass; done: string; frontier: string | null }> {
  if ("label" in advanced) return { class: "no-frontier", done: advanced.label, frontier: null };
  const { kinds } = advanced.advance;
  const alternatives = [
    advanced.advance,
    ...(advanced.advance.replaced === undefined ? [] : [advanced.advance.replaced]),
  ];
  for (const alternative of alternatives) {
    // `anyTarget`：显示的前沿与重放的不同，行里没有目标，对每个备选只比种类。
    const nextTarget = anyTarget ? alternative.targetTaskId : (next.subject?.targetTaskId ?? null);
    if (
      next.frontier !== null &&
      alternative.kinds.includes(next.frontier) &&
      nextTarget === alternative.targetTaskId
    ) {
      return { class: "named", done: next.frontier, frontier: next.frontier };
    }
  }
  for (const alternative of alternatives) {
    const open = route.frontiers.find(
      (frontier) =>
        alternative.kinds.includes(frontier.kind) && sameTarget(frontier, alternative.targetTaskId),
    );
    if (open !== undefined) {
      // 同一种前沿、另一个目标：路线把同一种前沿按规划的先后排（1.4.12 批 N2；更早的制品按目标标识），`next` 点名
      // 排在前面的那个能动的。
      const done = open.kind === next.frontier ? `${open.kind} (another target)` : open.kind;
      return { class: "other-frontier", done, frontier: open.kind };
    }
  }
  return { class: "not-called-for", done: kinds[0] ?? "unknown", frontier: kinds[0] ?? null };
}

interface TargetTrail {
  /** 这个目标上次推进每个前沿的提交。 */
  readonly lastByFrontier: Map<string, number>;
  /** 这个目标最近一份结果导入的提交。 */
  lastResult: number;
}

function emptyClasses(): Record<AdherenceClass, number> {
  return { named: 0, "other-frontier": 0, "no-frontier": 0, "not-called-for": 0 };
}

interface ReplayState {
  readonly maps: StreamMaps;
  readonly trails: Map<string, TargetTrail>;
  lastEvidence: number;
  lastAnswer: number;
  readonly recurrences: FrontierRecurrence[];
}

/** A2：同一个目标的同一个前沿再被推进，中间没有证据、也没有这个目标的新结果，记一次。 */
function trackRecurrence(
  state: ReplayState,
  commit: number,
  events: readonly TimedEvent[],
  advanced: CommitAdvance,
  frontier: string | null,
): void {
  if ("advance" in advanced && frontier !== null && advanced.advance.targetTaskId !== null) {
    const targetTaskId = advanced.advance.targetTaskId;
    const trail = state.trails.get(targetTaskId) ?? { lastByFrontier: new Map(), lastResult: 0 };
    const previous = trail.lastByFrontier.get(frontier);
    if (previous !== undefined && state.lastEvidence < previous && trail.lastResult < previous) {
      state.recurrences.push({
        target: state.maps.ordinals.get(targetTaskId) ?? null,
        frontier,
        commits: [previous, commit],
        afterAnswer: state.lastAnswer > previous,
      });
    }
    trail.lastByFrontier.set(frontier, commit);
    state.trails.set(targetTaskId, trail);
  }
  for (const { event } of events) {
    if (event.eventType === "evidence.managed-evidence-recorded") state.lastEvidence = commit;
    if (event.eventType === "lifecycle.decision-recorded") state.lastAnswer = commit;
    if (event.eventType === "result.target-result-recorded") {
      const trail = state.trails.get(event.data.result.targetTaskId) ?? {
        lastByFrontier: new Map(),
        lastResult: 0,
      };
      trail.lastResult = commit;
      state.trails.set(event.data.result.targetTaskId, trail);
    }
  }
}

type Routed = Readonly<{ route: RuntimeRoute; next: RuntimeNext; gap: readonly string[] | null }>;

async function routeAt(
  runtime: ArchiveRuntime,
  ledger: RuntimeRoot,
  authority: RuntimeArchivedAuthority,
  strict: StrictArchive,
  commits: number,
): Promise<Routed> {
  const first = strict.commits[0];
  if (first === undefined) throw new Error("archive has no commits");
  return runtime.route(
    ledger,
    authority,
    first,
    runtime.auditCommits(strict.commits.slice(0, commits)),
  );
}

/** 一个归档逐条提交的重放（`--root` 时拿显示过的 `next` 比）。导出给测试，运行时由调用方给。 */
export async function replayDemand(
  runtime: ArchiveRuntime,
  ledger: RuntimeRoot,
  authority: RuntimeArchivedAuthority,
  number: number,
  demandId: string,
  strict: StrictArchive,
  usage: readonly UsageCall[] | null,
): Promise<DemandAdherence> {
  const shown = { steps: 0, differs: 0 };
  const state: ReplayState = {
    maps: { workTypes: new Map(), deliveries: new Map(), ordinals: new Map() },
    trails: new Map(),
    lastEvidence: 0,
    lastAnswer: 0,
    recurrences: [],
  };
  const classes = emptyClasses();
  const notNextPairs: Record<string, number> = {};
  const noFrontier: Record<string, number> = {};
  const routeUnavailable: { commit: number; reason: string }[] = [];
  const steps: AdherenceStep[] = [];
  let nextPastGap: number[] | null = [];
  const eventsOf = (commit: number) => strict.events.filter((entry) => entry.commit === commit);
  const atOf = (commit: number) => eventsOf(commit)[0]?.at ?? Number.NaN;
  // 提交 1 只有发布事件，没有路线在它之前；从提交 2 起，每条提交按前一条之后的路线归类。
  commitAdvance(eventsOf(1), state.maps);
  for (let commit = 2; commit <= strict.commits.length; commit += 1) {
    const events = eventsOf(commit);
    const advanced = commitAdvance(events, state.maps);
    let routed: Routed;
    try {
      routed = await routeAt(runtime, ledger, authority, strict, commit - 1);
    } catch (error: unknown) {
      const reason = unreadableReason(error);
      routeUnavailable.push({ commit, reason });
      steps.push({ commit, class: "route-unavailable", next: null, done: reason });
      trackRecurrence(state, commit, events, advanced, null);
      continue;
    }
    const frontier =
      usage === null
        ? undefined
        : shownNextBetween(usage, demandId, atOf(commit - 1), atOf(commit));
    const differs = frontier !== undefined && frontier !== routed.next.frontier;
    const next = frontier === undefined ? routed.next : { ...routed.next, frontier };
    if (frontier !== undefined) shown.steps += 1;
    if (differs) shown.differs += 1;
    const verdict = classify(routed.route, next, advanced, differs);
    classes[verdict.class] += 1;
    if (routed.gap === null) nextPastGap = null;
    else if (
      nextPastGap !== null &&
      routed.gap.length > 0 &&
      routed.next.frontier !== null &&
      PAST_GAP_FRONTIERS.includes(routed.next.frontier)
    ) {
      nextPastGap.push(commit);
    }
    steps.push({ commit, class: verdict.class, next: next.frontier, done: verdict.done });
    if (verdict.class === "no-frontier")
      noFrontier[verdict.done] = (noFrontier[verdict.done] ?? 0) + 1;
    if (verdict.class === "other-frontier" || verdict.class === "not-called-for") {
      const pair = `${next.frontier ?? "none"} -> ${verdict.done}`;
      notNextPairs[pair] = (notNextPairs[pair] ?? 0) + 1;
    }
    trackRecurrence(state, commit, events, advanced, verdict.frontier);
  }
  return {
    number,
    demandId,
    commits: strict.commits.length,
    classes,
    routeUnavailable,
    notNextPairs,
    noFrontier,
    recurrences: state.recurrences,
    nextPastGap,
    steps,
    shown,
  };
}

function aggregateOf(
  demands: readonly DemandAdherence[],
  usage: boolean,
): NextAdherenceReport["aggregate"] {
  const classes = emptyClasses();
  const pairs: Record<string, number> = {};
  const noFrontier: Record<string, number> = {};
  const byFrontier: Record<string, number> = {};
  for (const demand of demands) {
    for (const key of Object.keys(classes) as AdherenceClass[]) classes[key] += demand.classes[key];
    for (const [pair, count] of Object.entries(demand.notNextPairs)) {
      pairs[pair] = (pairs[pair] ?? 0) + count;
    }
    for (const [label, count] of Object.entries(demand.noFrontier)) {
      noFrontier[label] = (noFrontier[label] ?? 0) + count;
    }
    for (const recurrence of demand.recurrences) {
      byFrontier[recurrence.frontier] = (byFrontier[recurrence.frontier] ?? 0) + 1;
    }
  }
  return {
    classified: Object.values(classes).reduce((sum, value) => sum + value, 0),
    classes,
    routeUnavailable: demands.reduce((sum, demand) => sum + demand.routeUnavailable.length, 0),
    notNextPairs: Object.entries(pairs)
      .map(([pair, count]) => ({ pair, count }))
      .sort((left, right) => right.count - left.count || (left.pair < right.pair ? -1 : 1)),
    noFrontier,
    recurrences: {
      count: demands.reduce((sum, demand) => sum + demand.recurrences.length, 0),
      afterAnswer: demands.reduce(
        (sum, demand) => sum + demand.recurrences.filter((entry) => entry.afterAnswer).length,
        0,
      ),
      demands: demands.filter((demand) => demand.recurrences.length > 0).length,
      byFrontier,
    },
    nextPastGap: demands.some((demand) => demand.nextPastGap === null)
      ? null
      : demands.reduce((sum, demand) => sum + (demand.nextPastGap?.length ?? 0), 0),
    shown: usage
      ? {
          steps: demands.reduce((sum, demand) => sum + demand.shown.steps, 0),
          differs: demands.reduce((sum, demand) => sum + demand.shown.differs, 0),
        }
      : null,
  };
}

/** 修订 1 的时刻（读不出时用归档时刻；都没有时不筛掉）。 */
function startedBefore(archive: ReadArchive, since: number): boolean {
  const started = isUnreadable(archive.strict)
    ? archive.archivedAt === null
      ? null
      : Date.parse(archive.archivedAt)
    : (archive.strict.events.find((entry) => entry.revision === 1)?.at ?? null);
  return started !== null && started < since;
}

/**
 * `wf metrics next`：一份账本的全部归档，经 `artifact` 这份制品的运行时逐条提交重放。读不出的归档、拼不出根权威的
 * 归档带原因列出；某一步推不出路线时那一步记作"路线不可用"并带原因，其余照算。给了 `since`（ISO 时刻）时只重放
 * 修订 1 不早于它的归档。
 */
export async function measureNextAdherence(
  request: Readonly<{
    ledger: string;
    artifact: string;
    since?: string | null;
    workspace?: string | null;
  }>,
): Promise<NextAdherenceReport> {
  const usage =
    request.workspace == null
      ? null
      : readUsageFiles(request.workspace).calls.filter(
          (call) => call.demand !== null && call.nextOwner !== null,
        );
  const runtime = await loadArchiveRuntime(request.artifact);
  const since = request.since ?? null;
  const listed = await readLedgerArchives(runtime, request.ledger);
  const archives =
    since === null
      ? listed
      : listed.filter((archive) => !startedBefore(archive, Date.parse(since)));
  const demands: DemandAdherence[] = [];
  const unreadable: { number: number; reason: string }[] = [];
  const ledger = await runtime.openRoot(request.ledger, "$ledger");
  try {
    for (const archive of archives) {
      if (isUnreadable(archive.strict)) {
        unreadable.push({ number: archive.number, reason: archive.strict.unreadable });
        continue;
      }
      try {
        const authority = await readArchiveAuthority(runtime, ledger, archive.strict);
        demands.push(
          await replayDemand(
            runtime,
            ledger,
            authority,
            archive.number,
            archive.demandId,
            archive.strict,
            usage,
          ),
        );
      } catch (error: unknown) {
        unreadable.push({ number: archive.number, reason: unreadableReason(error) });
      }
    }
  } finally {
    await ledger.close();
  }
  return {
    kind: "WakeflowNextAdherence",
    schemaVersion: 1,
    status: "passed",
    candidate: runtime.candidate,
    since,
    archives: {
      listed: listed.length,
      beforeSince: listed.length - archives.length,
      replayed: demands.length,
      unreadable,
    },
    demands,
    aggregate: aggregateOf(demands, usage !== null),
    unseen:
      usage === null
        ? UNSEEN
        : UNSEEN.map((entry) =>
            entry === UNSEEN_SHOWN
              ? "the next the Controller was shown is read from the usage lines only where they carry it (1.4.12 and later); a shown frontier is compared by kind, the lines name no target"
              : entry,
          ),
  };
}
