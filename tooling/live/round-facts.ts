import { readdirSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import {
  type ArchivedDemandReport,
  measureArchivedDemandsWith,
} from "../metrics/archive-metrics.js";
import type { RuntimeHookRecord, RuntimeRoot } from "../metrics/archive-runtime.js";
import { readUsageFiles, type UsageCall } from "../metrics/usage-metrics.js";
import {
  type CensusDemand,
  type HostHooks,
  readDemands,
  readHostHooks,
} from "../metrics/workspace-census.js";
import { isRecord } from "../verification/files.js";
import {
  type LiveMarker,
  type LiveSlotWindow,
  type LiveSnapshot,
  type LiveSnapshotBinding,
  resolveSlotWindow,
  snapshotBindingOf,
} from "./round-mark.js";
import type {
  RoundBinding,
  RoundConfiguredValues,
  RoundNudge,
  RoundRuntime,
  RoundSessionFacts,
} from "./round-runtime.js";
import type { LiveRound, LiveRow } from "./round-vocabulary.js";

/**
 * Wakeflow Tooling / Live：`wf live check` 读的事实与一行的范围（设计说明第 3、4 节）。
 *
 * 只读：工作区根以 `durability: "none"` 打开；hook 记录、绑定、认领、续跑短句、配置与归档都经制品的运行时读
 * （`round-runtime.ts`），用量记录经它唯一的读者（`readUsageFiles`），强制释放认领的回执没有运行时读者，这里按它的
 * 写法读（`kind: WakeflowWorkClaimForcedRelease`，只取窗口与时刻）。
 *
 * - **段**：从这一行的标记到下一条标记（最后一行到结束标记或此刻）。标记带了驱动者打的那句话的摘要时，起点移到
 *   120 秒内摘要相同的那条提示记录上；否则用驱动者的时刻，回执写明是哪一种。
 * - **槽的会话**：段首与段末绑定的句柄（标记的快照；最后一段的段末是此刻的绑定），加上运行时清空链上连到它们的
 *   会话。手写的标记没有快照时，退回普查的做法：会话第一条记录的工作目录对上窗口的根；Controller 的根上段里有两个
 *   会话时为"会话归属不明"，不猜。
 * - **Demand**：一行点名段里第 n 个开始的，或开始标记之后第 n 个开始的；开始的时刻是它第一条事件的时刻。归档的经
 *   `wf metrics demands` 的读法量（`measureArchivedDemandsWith`），还开着的只有事件。
 */

/** hook 一侧的宿主：本工具只判 Claude Code。 */
const ROUND_HOST_ID = "claude-code";
const TYPED_ANCHOR_MILLISECONDS = 120_000;
const CHAIN_STEPS_MAXIMUM = 64;
const RELEASES_DIRECTORY = [
  ".wakeflow-local",
  "runtime",
  "hosts",
  ROUND_HOST_ID,
  "observations",
  "claim-releases",
];
const RELEASE_MAXIMUM_FILES = 4096;

export interface LiveSegment {
  readonly from: number;
  readonly until: number;
  readonly anchor: "typed-prompt" | "driver-clock";
}

/** 一处没观察到：回执里的原因。 */
export interface NotObserved {
  readonly notObserved: string;
}

export function isNotObserved(value: unknown): value is NotObserved {
  return isRecord(value) && typeof value.notObserved === "string";
}

export interface DemandView {
  readonly demand: CensusDemand;
  /** `wf metrics demands` 量出的这一行；还开着、或归档读不出时为 null。 */
  readonly measures: ArchivedDemandReport["demands"][number] | null;
  readonly startedAt: number;
}

/** 一次判定读到的全部事实（一次读，各行共用）。 */
export interface CheckFacts {
  readonly runtime: RoundRuntime;
  readonly workspace: string;
  readonly round: LiveRound;
  readonly markers: readonly LiveMarker[];
  readonly slotMapping: Readonly<Record<string, string>>;
  readonly now: number;
  readonly config: Readonly<Record<string, unknown>> | null;
  readonly currentBindings: readonly RoundBinding[] | null;
  readonly currentClaims: ReadonlyMap<string, boolean>;
  readonly records: readonly RuntimeHookRecord[];
  readonly recordsComplete: boolean;
  readonly newestRecord: number | null;
  readonly chainFacts: RoundSessionFacts;
  readonly usage: readonly UsageCall[];
  readonly nudges: readonly RoundNudge[];
  readonly releases: readonly Readonly<{ windowId: string; releasedAt: number }>[];
  demands(): Promise<readonly DemandView[] | NotObserved>;
  hostHooks(hostId: string): Promise<HostHooks | null>;
  readonly root: RuntimeRoot;
}

function realpathOrSelf(target: string): string {
  try {
    return realpathSync(target);
  } catch {
    return path.resolve(target);
  }
}

function readReleases(workspace: string): CheckFacts["releases"] {
  const directory = path.join(workspace, ...RELEASES_DIRECTORY);
  let names: string[];
  try {
    names = readdirSync(directory).filter((name) => name.endsWith(".json"));
  } catch {
    return [];
  }
  const releases: { windowId: string; releasedAt: number }[] = [];
  for (const name of names.sort().slice(0, RELEASE_MAXIMUM_FILES)) {
    try {
      const value: unknown = JSON.parse(readFileSync(path.join(directory, name), "utf8"));
      if (!isRecord(value) || value.kind !== "WakeflowWorkClaimForcedRelease") continue;
      const releasedAt = typeof value.releasedAt === "string" ? Date.parse(value.releasedAt) : NaN;
      if (typeof value.windowId === "string" && !Number.isNaN(releasedAt)) {
        releases.push({ windowId: value.windowId, releasedAt });
      }
    } catch {
      // 读不出的回执不算。
    }
  }
  return releases;
}

function ledgerOf(config: Readonly<Record<string, unknown>> | null, workspace: string) {
  const storage = config !== null && isRecord(config.storage) ? config.storage : null;
  return typeof storage?.ledgerRoot === "string"
    ? path.resolve(workspace, storage.ledgerRoot)
    : null;
}

function memo<Value>(compute: () => Promise<Value>): () => Promise<Value> {
  let value: Promise<Value> | null = null;
  return () => {
    value ??= compute();
    return value;
  };
}

/** 读一次：配置、此刻的绑定与认领、hook 记录、用量、续跑短句、强制释放的回执；归档在第一次要用时读。 */
export async function readCheckFacts(
  runtime: RoundRuntime,
  workspace: string,
  round: LiveRound,
  markers: readonly LiveMarker[],
  now: number,
  root: RuntimeRoot,
): Promise<CheckFacts> {
  const slotMapping = markers[0]?.slots ?? {};
  const config = await runtime.archive.readConfigRecord(workspace);
  let currentBindings: readonly RoundBinding[] | null = null;
  const currentClaims = new Map<string, boolean>();
  if (config !== null) {
    try {
      currentBindings = await runtime.readBindings(root, config);
    } catch {
      currentBindings = null;
    }
    for (const [slot, role] of Object.entries(round.slots)) {
      const window = resolveSlotWindow(config, role, slotMapping[slot]);
      if (window === null) continue;
      try {
        currentClaims.set(slot, await runtime.claimPresent(root, window.windowId));
      } catch {
        // 读不出的认领：这个槽此刻的认领为未观察。
      }
    }
  }
  const inventory = await runtime.archive.readHookRecords(root, ROUND_HOST_ID, undefined);
  const records = [...inventory.records].sort(
    (left, right) => Date.parse(left.recordedAt) - Date.parse(right.recordedAt),
  );
  const newest = records.at(-1);
  const hostHooks = new Map<string, Promise<HostHooks | null>>();
  return {
    runtime,
    workspace,
    round,
    markers,
    slotMapping,
    now,
    config,
    currentBindings,
    currentClaims,
    records,
    recordsComplete: inventory.complete && inventory.unreadable === 0,
    newestRecord: newest === undefined ? null : Date.parse(newest.recordedAt),
    chainFacts: runtime.sessionFacts(records),
    usage: readUsageFiles(workspace).calls,
    nudges: await runtime.listNudges(root),
    releases: readReleases(workspace),
    root,
    demands: memo(() => readDemandViews(runtime, workspace, config)),
    hostHooks: (hostId) => {
      let found = hostHooks.get(hostId);
      if (found === undefined) {
        found = readHostHooks(runtime.archive, root, hostId).catch(() => null);
        hostHooks.set(hostId, found);
      }
      return found;
    },
  };
}

async function readDemandViews(
  runtime: RoundRuntime,
  workspace: string,
  config: Readonly<Record<string, unknown>> | null,
): Promise<readonly DemandView[] | NotObserved> {
  const ledger = ledgerOf(config, workspace);
  const read = await readDemands(runtime.archive, workspace, ledger);
  if (read.ledgerProblem !== null) return { notObserved: "the ledger could not be read" };
  let report: ArchivedDemandReport | null = null;
  if (ledger !== null && read.archived > 0) {
    report = await measureArchivedDemandsWith(runtime.archive, ledger);
  }
  const views: DemandView[] = [];
  for (const demand of read.demands) {
    const first = demand.events[0];
    if (first === undefined) continue;
    views.push({
      demand,
      measures: report?.demands.find((entry) => entry.demandId === demand.demandId) ?? null,
      startedAt: first.at,
    });
  }
  return views.sort((left, right) => left.startedAt - right.startedAt);
}

// ---- 一行的范围 --------------------------------------------------------------------

export interface SlotScope {
  readonly slot: string;
  readonly window: LiveSlotWindow | null;
  /** 段首的绑定：没有快照为 undefined，快照里没有绑定为 null。 */
  readonly startBinding: LiveSnapshotBinding | null | undefined;
  readonly endBinding: LiveSnapshotBinding | null | undefined;
  readonly startConfigured: RoundConfiguredValues | null | undefined;
  readonly endConfigured: RoundConfiguredValues | null | undefined;
  readonly claimAtStart: boolean | undefined;
  readonly claimAtEnd: boolean | undefined;
  /** 段末那一刻所有绑定的句柄；不知道为 undefined。 */
  readonly boundAtEnd: ReadonlySet<string> | undefined;
  readonly sessions: ReadonlySet<string> | NotObserved;
}

export interface RowScope {
  readonly facts: CheckFacts;
  readonly row: LiveRow;
  readonly segment: LiveSegment;
  /** 开始标记的时刻。 */
  readonly runBegin: number;
  slot(slot: string): SlotScope;
  demand(): Promise<DemandView | NotObserved>;
}

/** 段里的 `[from, until)`。 */
export function inSegment(segment: LiveSegment, at: number): boolean {
  return at >= segment.from && at < segment.until;
}

function typedAnchor(facts: CheckFacts, marker: LiveMarker, at: number): number | null {
  if (marker.typedDigest === null || marker.typedDigest === undefined) return null;
  const found = facts.records.find((record) => {
    const recordedAt = Date.parse(record.recordedAt);
    return (
      record.event === "user-prompt-submit" &&
      record.promptDigest === marker.typedDigest &&
      recordedAt >= at &&
      recordedAt <= at + TYPED_ANCHOR_MILLISECONDS
    );
  });
  return found === undefined ? null : Date.parse(found.recordedAt);
}

/** 每一行的标记与它的段；没有标记的行为 null。 */
export function segmentsOf(facts: CheckFacts): ReadonlyMap<
  string,
  Readonly<{
    segment: LiveSegment;
    start: LiveMarker;
    end: LiveMarker | null;
  }>
> {
  const segments = new Map<
    string,
    { segment: LiveSegment; start: LiveMarker; end: LiveMarker | null }
  >();
  for (const [index, marker] of facts.markers.entries()) {
    if (marker.mark !== "row" || marker.row === undefined) continue;
    const next = facts.markers[index + 1] ?? null;
    const at = Date.parse(marker.at);
    const anchored = typedAnchor(facts, marker, at);
    segments.set(marker.row, {
      segment: {
        from: anchored ?? at,
        until: next === null ? facts.now : Date.parse(next.at),
        anchor: anchored === null ? "driver-clock" : "typed-prompt",
      },
      start: marker,
      end: next,
    });
  }
  return segments;
}

function currentBindingOf(facts: CheckFacts, windowId: string): LiveSnapshotBinding | null {
  const binding = facts.currentBindings?.find((entry) => entry.windowId === windowId);
  return binding === undefined ? null : snapshotBindingOf(binding);
}

/** 会话与经清空链连到它的会话（往回走，有界）。 */
function chainedSessions(facts: CheckFacts, handles: ReadonlySet<string>): ReadonlySet<string> {
  const sessions = new Set(handles);
  const all = new Set(facts.records.map((record) => record.sessionId));
  for (const sessionId of all) {
    let current: string | null = sessionId;
    for (let step = 0; current !== null && step < CHAIN_STEPS_MAXIMUM; step += 1) {
      if (handles.has(current)) {
        sessions.add(sessionId);
        break;
      }
      current = facts.chainFacts.links.predecessorOf(current);
    }
  }
  for (const handle of handles) {
    let current = facts.chainFacts.links.predecessorOf(handle);
    for (let step = 0; current !== null && step < CHAIN_STEPS_MAXIMUM; step += 1) {
      sessions.add(current);
      current = facts.chainFacts.links.predecessorOf(current);
    }
  }
  return sessions;
}

/** 没有快照时：第一条记录的工作目录对上窗口落点的会话（普查的做法）。 */
function sessionsByRoot(
  facts: CheckFacts,
  window: LiveSlotWindow | null,
  segment: LiveSegment,
): ReadonlySet<string> | NotObserved {
  if (window === null || window.placement === null) {
    return { notObserved: "the slot's window is not in the configuration" };
  }
  const root = realpathOrSelf(path.resolve(facts.workspace, window.placement));
  const firstCwd = new Map<string, string>();
  for (const record of facts.records) {
    if (!firstCwd.has(record.sessionId)) firstCwd.set(record.sessionId, record.cwd);
  }
  const sessions = new Set<string>();
  for (const [sessionId, cwd] of firstCwd) {
    if (realpathOrSelf(cwd) === root) sessions.add(sessionId);
  }
  if (window.role === "controller") {
    const active = new Set(
      facts.records
        .filter(
          (record) =>
            sessions.has(record.sessionId) && inSegment(segment, Date.parse(record.recordedAt)),
        )
        .map((record) => record.sessionId),
    );
    if (active.size > 1) {
      return { notObserved: "session ownership unclear: two sessions at the workspace root" };
    }
  }
  return sessions;
}

/** 一个槽在一刻的样子；不知道的项为 undefined（没有快照、此刻读不出）。 */
interface SlotMoment {
  readonly windowId: string | undefined;
  readonly binding: LiveSnapshotBinding | null | undefined;
  readonly configured: RoundConfiguredValues | null | undefined;
  readonly claimed: boolean | undefined;
  readonly bound: ReadonlySet<string> | undefined;
}

const UNKNOWN_MOMENT: SlotMoment = Object.freeze({
  windowId: undefined,
  binding: undefined,
  configured: undefined,
  claimed: undefined,
  bound: undefined,
});

/** 一条标记的快照里这个槽的样子：快照里对不上的槽算作没有绑定、没有认领。 */
function momentOfSnapshot(snapshot: LiveSnapshot | null | undefined, slot: string): SlotMoment {
  if (snapshot === null || snapshot === undefined) return UNKNOWN_MOMENT;
  const window = snapshot.windows[slot] ?? null;
  return {
    windowId: window?.windowId,
    binding: window?.binding ?? null,
    configured: window?.configured ?? null,
    claimed: window?.claimed ?? false,
    bound: new Set(snapshot.boundHandles),
  };
}

/** 此刻（最后一段的段末）：此刻的绑定、配置的启动取值与认领。 */
function momentNow(facts: CheckFacts, slot: string, window: LiveSlotWindow | null): SlotMoment {
  const bindings = facts.currentBindings;
  return {
    windowId: window?.windowId,
    binding:
      window === null || bindings === null ? undefined : currentBindingOf(facts, window.windowId),
    configured:
      facts.config === null || window === null
        ? undefined
        : facts.runtime.configuredValues(facts.config, window),
    claimed: facts.currentClaims.get(slot),
    bound: bindings === null ? undefined : new Set(bindings.map((binding) => binding.handle.value)),
  };
}

function buildSlotScope(
  facts: CheckFacts,
  slot: string,
  segment: LiveSegment,
  start: LiveMarker,
  end: LiveMarker | null,
): SlotScope {
  const role = facts.round.slots[slot] ?? "product";
  const configWindow =
    facts.config === null ? null : resolveSlotWindow(facts.config, role, facts.slotMapping[slot]);
  const atStart = momentOfSnapshot(start.snapshot, slot);
  const atEnd =
    end === null ? momentNow(facts, slot, configWindow) : momentOfSnapshot(end.snapshot, slot);
  const windowId = atStart.windowId ?? atEnd.windowId ?? null;
  const window =
    configWindow ??
    (windowId === null
      ? null
      : { windowId, role, podPlacement: "primary", podName: "", placement: null });
  const handles = new Set(
    [atStart.binding?.handle, atEnd.binding?.handle].filter(
      (handle): handle is string => typeof handle === "string",
    ),
  );
  return {
    slot,
    window,
    startBinding: atStart.binding,
    endBinding: atEnd.binding,
    startConfigured: atStart.configured,
    endConfigured: atEnd.configured,
    claimAtStart: atStart.claimed,
    claimAtEnd: atEnd.claimed,
    boundAtEnd: atEnd.bound,
    sessions:
      handles.size > 0 ? chainedSessions(facts, handles) : sessionsByRoot(facts, window, segment),
  };
}

function pickDemand(
  views: readonly DemandView[],
  row: LiveRow,
  segment: LiveSegment,
  runBegin: number,
): DemandView | NotObserved {
  const reference = row.demand;
  if (reference === undefined) return { notObserved: "the row names no Demand" };
  const [candidates, index, where] =
    "segment" in reference
      ? [
          views.filter((view) => inSegment(segment, view.startedAt)),
          reference.segment,
          "in this row's segment",
        ]
      : [views.filter((view) => view.startedAt >= runBegin), reference.run, "since the run began"];
  return (
    candidates[index - 1] ?? {
      notObserved: `no Demand number ${index} started ${where}`,
    }
  );
}

export function rowScope(
  facts: CheckFacts,
  row: LiveRow,
  marked: Readonly<{ segment: LiveSegment; start: LiveMarker; end: LiveMarker | null }>,
): RowScope {
  const slots = new Map<string, SlotScope>();
  const runBegin = Date.parse(facts.markers[0]?.at ?? new Date(0).toISOString());
  return {
    facts,
    row,
    segment: marked.segment,
    runBegin,
    slot: (slot) => {
      let scope = slots.get(slot);
      if (scope === undefined) {
        scope = buildSlotScope(facts, slot, marked.segment, marked.start, marked.end);
        slots.set(slot, scope);
      }
      return scope;
    },
    demand: async () => {
      const views = await facts.demands();
      return isNotObserved(views) ? views : pickDemand(views, row, marked.segment, runBegin);
    },
  };
}

/** 段里槽的会话的记录（按时刻）；槽的会话不明时交回原因。 */
export function slotRecords(
  scope: RowScope,
  slot: string,
): readonly RuntimeHookRecord[] | NotObserved {
  const sessions = scope.slot(slot).sessions;
  if (isNotObserved(sessions)) return sessions;
  return scope.facts.records.filter(
    (record) =>
      sessions.has(record.sessionId) && inSegment(scope.segment, Date.parse(record.recordedAt)),
  );
}

/** 段首早于 hook 记录的保留期（以最新一条记录为准）时，hook 记录可能已被修剪。 */
export function beyondRetention(scope: RowScope): NotObserved | null {
  const newest = scope.facts.newestRecord;
  if (newest === null) return null;
  return scope.segment.from < newest - scope.facts.runtime.hookRetentionMilliseconds
    ? { notObserved: "the segment is older than the 30-day retention of hook records" }
    : null;
}
