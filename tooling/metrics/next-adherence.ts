import path from "node:path";
import {
  isUnreadable,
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
 * 事件决定（`delivery-prepared` 对应投递规划，`result-recorded` 对应结果导入，依此类推）。
 *
 * 看不见的：只读调用、窗口与认领的路线（它们不写提交）、Controller 那一刻实际看到的 `next`（工具结果、`status`
 * 或窗口一级的下一步），以及被拒绝而没有留下提交的调用。只读。
 */

export type AdherenceClass = "named" | "other-frontier" | "no-frontier" | "not-called-for";

export interface AdherenceStep {
  /** 被分类的提交（从 2 起）。 */
  readonly commit: number;
  readonly class: AdherenceClass | "route-unavailable";
  /** 前一条提交之后路线的 `next` 前沿。 */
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
  readonly steps: readonly AdherenceStep[];
}

export interface NextAdherenceReport {
  readonly kind: "WakeflowNextAdherence";
  readonly schemaVersion: 1;
  readonly status: "passed";
  readonly candidate: Readonly<{ hostId: string; version: string; manifestDigest: string }>;
  readonly archives: Readonly<{
    listed: number;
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
  }>;
  readonly unseen: readonly string[];
}

const UNSEEN = Object.freeze([
  "read-only calls (status, verify, inspect_board, inspect_target_result_review) leave no commit",
  "window and claim routes (register_window_binding, pod) are not in the Demand stream",
  "the next the Controller was actually shown (tool result, status, window-level next) is not recorded",
  "refused or failed calls leave no commit",
]);

const NO_FRONTIER_LABELS: Readonly<Record<string, string>> = Object.freeze({
  "evidence.managed-evidence-recorded": "evidence",
  "lifecycle.demand-cancelled": "cancel",
  "lifecycle.decision-recorded": "escalation answer",
  "lifecycle.demand-escalated": "escalation",
  "result.callback-reissued": "callback reissue",
  "review.product-defect-remediation-authorized": "remediation authorization",
  "publication.demand-published": "publication",
});

/** 一条提交推进的前沿：可能的前沿种类（同一事件在实现与测试、首次与重来时种类不同）与它的目标。 */
interface Advance {
  readonly kinds: readonly string[];
  readonly targetTaskId: string | null;
}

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
      const { targetTaskId, workType } = event.data.taskPackage;
      maps.workTypes.set(targetTaskId, workType);
      if (!maps.ordinals.has(targetTaskId)) maps.ordinals.set(targetTaskId, maps.ordinals.size + 1);
      return {
        kinds: byWorkType(workType, ["implementation-task-planning"], ["test-task-planning"]),
        targetTaskId: null,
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

type CommitAdvance = Readonly<{ advance: Advance }> | Readonly<{ label: string }>;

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

/** 把一条提交按前一条之后的路线归类，并给出它推进的前沿（A2 用）。 */
function classify(
  route: RuntimeRoute,
  next: RuntimeNext,
  advanced: CommitAdvance,
): Readonly<{ class: AdherenceClass; done: string; frontier: string | null }> {
  if ("label" in advanced) return { class: "no-frontier", done: advanced.label, frontier: null };
  const { kinds, targetTaskId } = advanced.advance;
  const nextTarget = next.subject?.targetTaskId ?? null;
  if (next.frontier !== null && kinds.includes(next.frontier) && nextTarget === targetTaskId) {
    return { class: "named", done: next.frontier, frontier: next.frontier };
  }
  const open = route.frontiers.find(
    (frontier) => kinds.includes(frontier.kind) && sameTarget(frontier, targetTaskId),
  );
  if (open !== undefined) {
    // 同一种前沿、另一个目标：路线把前沿按目标标识排序，`next` 点名的是标识最小的那个，不是规划的先后。
    const done = open.kind === next.frontier ? `${open.kind} (another target)` : open.kind;
    return { class: "other-frontier", done, frontier: open.kind };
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

function routeAt(
  runtime: ArchiveRuntime,
  authority: RuntimeArchivedAuthority,
  strict: StrictArchive,
  commits: number,
): Readonly<{ route: RuntimeRoute; next: RuntimeNext }> {
  const first = strict.commits[0];
  if (first === undefined) throw new Error("archive has no commits");
  return runtime.route(authority, first, runtime.auditCommits(strict.commits.slice(0, commits)));
}

function replayDemand(
  runtime: ArchiveRuntime,
  authority: RuntimeArchivedAuthority,
  number: number,
  demandId: string,
  strict: StrictArchive,
): DemandAdherence {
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
  const eventsOf = (commit: number) => strict.events.filter((entry) => entry.commit === commit);
  // 提交 1 只有发布事件，没有路线在它之前；从提交 2 起，每条提交按前一条之后的路线归类。
  commitAdvance(eventsOf(1), state.maps);
  for (let commit = 2; commit <= strict.commits.length; commit += 1) {
    const events = eventsOf(commit);
    const advanced = commitAdvance(events, state.maps);
    let routed: Readonly<{ route: RuntimeRoute; next: RuntimeNext }>;
    try {
      routed = routeAt(runtime, authority, strict, commit - 1);
    } catch (error: unknown) {
      const reason = unreadableReason(error);
      routeUnavailable.push({ commit, reason });
      steps.push({ commit, class: "route-unavailable", next: null, done: reason });
      trackRecurrence(state, commit, events, advanced, null);
      continue;
    }
    const verdict = classify(routed.route, routed.next, advanced);
    classes[verdict.class] += 1;
    steps.push({ commit, class: verdict.class, next: routed.next.frontier, done: verdict.done });
    if (verdict.class === "no-frontier")
      noFrontier[verdict.done] = (noFrontier[verdict.done] ?? 0) + 1;
    if (verdict.class === "other-frontier" || verdict.class === "not-called-for") {
      const pair = `${routed.next.frontier ?? "none"} -> ${verdict.done}`;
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
    steps,
  };
}

function aggregateOf(demands: readonly DemandAdherence[]): NextAdherenceReport["aggregate"] {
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
  };
}

async function authorityOf(
  runtime: ArchiveRuntime,
  ledger: RuntimeRoot,
  strict: StrictArchive,
): Promise<RuntimeArchivedAuthority> {
  const first = strict.commits[0];
  if (first === undefined) throw new Error("archive has no commits");
  const payload = await runtime.openRoot(
    path.join(ledger.absolutePath, ...strict.archiveRef.split("/"), "payload"),
    "$archive/payload",
  );
  try {
    return await runtime.readArchivedAuthority(ledger, payload, first);
  } finally {
    await payload.close();
  }
}

/**
 * `wf metrics next`：一份账本的全部归档，经 `artifact` 这份制品的运行时逐条提交重放。读不出的归档、拼不出根权威的
 * 归档带原因列出；某一步推不出路线时那一步记作"路线不可用"并带原因，其余照算。
 */
export async function measureNextAdherence(
  request: Readonly<{ ledger: string; artifact: string }>,
): Promise<NextAdherenceReport> {
  const runtime = await loadArchiveRuntime(request.artifact);
  const archives = await readLedgerArchives(runtime, request.ledger);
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
        const authority = await authorityOf(runtime, ledger, archive.strict);
        demands.push(
          replayDemand(runtime, authority, archive.number, archive.demandId, archive.strict),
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
    archives: { listed: archives.length, replayed: demands.length, unreadable },
    demands,
    aggregate: aggregateOf(demands),
    unseen: UNSEEN,
  };
}
