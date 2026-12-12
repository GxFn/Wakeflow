import { readdirSync, readFileSync } from "node:fs";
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
  realpathOrSelf,
} from "../metrics/workspace-census.js";
import { isRecord } from "../verification/files.js";
import {
  type LiveMarker,
  type LiveSlotWindow,
  type LiveSnapshot,
  type LiveSnapshotBinding,
  resolveSlotWindow,
} from "./round-mark.js";
import type { RoundConfiguredValues, RoundNudge, RoundRuntime } from "./round-runtime.js";
import type { LiveRound, LiveRow } from "./round-vocabulary.js";

/**
 * Wakeflow Tooling / Live：`wf live check` 读的事实与一行的范围（设计说明第 3、4 节）。
 *
 * 只读：工作区根以 `durability: "none"` 打开；hook 记录、续跑短句、配置与归档都经制品的运行时读
 * （`round-runtime.ts`），用量记录经它唯一的读者（`readUsageFiles`），强制释放认领的回执没有运行时读者，这里按它的
 * 写法读（`kind: WakeflowWorkClaimForcedRelease`，只取窗口与时刻）。绑定与认领只来自标记的快照：判定从不读"此刻"。
 *
 * - **每种来源读全了没有**（"判决只能建立在读到的东西上"）：hook 记录从开始标记之前一天读起（内核超过读取上限时
 *   留下文件名最早的那些，从开始标记读起让这一轮自己的记录在里面），超过上限或有读不出的文件为没读全；落地规则读的
 *   全部记录与全部提示记录从同一个起点读（D22：这一轮的 Demand 都在开始标记之后开始，配得上它们投递的记录不会
 *   更早）；用量有写入方丢掉的、读不出的行或写满的月文件为没读全；助手的记录（运行时至多读 256 条、读不出的
 *   不报）按目录里的文件名个数比对；强制释放的回执超过读取上限或有读不出的为没读全；有一个 Demand 读不出（或没有
 *   一个事件）时，按次序点名的 Demand 未观察。判决怎么用它在 `round-predicates.ts` 的 `verdictOnRead`。
 * - **段**：从这一行的标记到下一条标记。最后一行之后没有结束标记时这一行未观察（"没有结束标记"），段是空的也未
 *   观察。标记带了驱动者打的那句话的摘要时，起点移到 Controller 槽的会话里、标记之后 120 秒内且早于下一条标记的、
 *   摘要相同的那条提示记录上；否则用驱动者的时刻，回执写明是哪一种。
 * - **槽的会话**：段首与段末绑定的句柄（两条标记的快照），加上运行时清空链上连到它们的会话（链不设步数上限，走过
 *   的不再走，与运行时自 B6 起一样）。每一条链接按那个会话由清空开始的那一刻读（只取到那一刻为止的记录）：运行时
 *   的索引每个会话只留最近一次清空，答的是"现在"，同一个会话后来再被清空一次，整份记录上就连不回早先那一次了
 *   （1.4.12 tmux 一轮的 `window.cleared-before-send-quiet-return`）。手写的标记没有快照时，退回普查的做法：会话第一条记录的工作目录对上窗口的根；
 *   Controller 的根上段里有两个会话时、pod 的窗口（它的根在配置里是仓库的主检出）为"会话归属不明"，不猜。
 * - **Demand**：一行点名段里第 n 个开始的，或开始标记之后第 n 个开始的；开始的时刻是它第一条事件的时刻。归档的经
 *   `wf metrics demands` 的读法量（`measureArchivedDemandsWith`），还开着的只有事件。
 */

/** hook 一侧的宿主：本工具只判 Claude Code。 */
const ROUND_HOST_ID = "claude-code";
const TYPED_ANCHOR_MILLISECONDS = 120_000;
/** hook 记录从开始标记之前多久读起：段首绑定的会话与它的清空链多半在这一天里开始。 */
const HOOK_READ_LEAD_MILLISECONDS = 24 * 60 * 60 * 1000;
const OBSERVATIONS_DIRECTORY = [
  ".wakeflow-local",
  "runtime",
  "hosts",
  ROUND_HOST_ID,
  "observations",
];
const RELEASES_DIRECTORY = [...OBSERVATIONS_DIRECTORY, "claim-releases"];
const HELPER_DIRECTORY = [...OBSERVATIONS_DIRECTORY, "helper"];
/** 运行时认作续跑记录的文件名（`helper-observation-file.ts` 的同一个式样）。 */
const NUDGE_FILE_NAME = /^[0-9A-Za-z]{1,32}-nudge-[0-9a-f-]{36}\.json$/u;
const RELEASE_MAXIMUM_FILES = 4096;

export interface LiveSegment {
  readonly from: number;
  readonly until: number;
  readonly anchor: "typed-prompt" | "driver-clock";
  /** 这一段不能判的原因（没有结束标记、段是空的）；能判为 null。 */
  readonly problem: string | null;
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

/** 一次判定读到的全部事实（一次读，各行共用）。`…Incomplete` 是那种来源没读全的原因，读全了为 null。 */
export interface CheckFacts {
  readonly runtime: RoundRuntime;
  readonly workspace: string;
  readonly round: LiveRound;
  readonly markers: readonly LiveMarker[];
  readonly slotMapping: Readonly<Record<string, string>>;
  readonly now: number;
  readonly config: Readonly<Record<string, unknown>> | null;
  readonly records: readonly RuntimeHookRecord[];
  readonly hooksIncomplete: string | null;
  readonly newestRecord: number | null;
  readonly predecessorAtClearStart: (sessionId: string) => string | null;
  readonly usage: readonly UsageCall[];
  readonly usageIncomplete: string | null;
  readonly nudges: readonly RoundNudge[];
  readonly nudgesIncomplete: string | null;
  readonly releases: readonly Readonly<{ windowId: string; releasedAt: number }>[];
  readonly releasesIncomplete: string | null;
  demands(): Promise<readonly DemandView[] | NotObserved>;
  hostHooks(hostId: string): Promise<HostHooks | null>;
  readonly root: RuntimeRoot;
}

function errorCode(error: unknown): string | undefined {
  return isRecord(error) && typeof error.code === "string" ? error.code : undefined;
}

/** 目录里的名字；目录不在为空，别的读不出为 null。 */
function namesIn(directory: string): readonly string[] | null {
  try {
    return readdirSync(directory);
  } catch (error: unknown) {
    return errorCode(error) === "ENOENT" ? [] : null;
  }
}

function readReleases(workspace: string): Pick<CheckFacts, "releases" | "releasesIncomplete"> {
  const directory = path.join(workspace, ...RELEASES_DIRECTORY);
  const listed = namesIn(directory);
  if (listed === null) {
    return { releases: [], releasesIncomplete: "the forced-release receipts could not be listed" };
  }
  const names = listed.filter((name) => name.endsWith(".json")).sort();
  const releases: { windowId: string; releasedAt: number }[] = [];
  let unreadable = 0;
  for (const name of names.slice(0, RELEASE_MAXIMUM_FILES)) {
    try {
      const value: unknown = JSON.parse(readFileSync(path.join(directory, name), "utf8"));
      const releasedAt =
        isRecord(value) && typeof value.releasedAt === "string"
          ? Date.parse(value.releasedAt)
          : NaN;
      if (
        !isRecord(value) ||
        value.kind !== "WakeflowWorkClaimForcedRelease" ||
        typeof value.windowId !== "string" ||
        Number.isNaN(releasedAt)
      ) {
        unreadable += 1;
        continue;
      }
      releases.push({ windowId: value.windowId, releasedAt });
    } catch {
      unreadable += 1;
    }
  }
  const beyond = Math.max(0, names.length - RELEASE_MAXIMUM_FILES);
  return {
    releases,
    releasesIncomplete:
      unreadable + beyond === 0
        ? null
        : `the forced-release receipts were not read completely (${unreadable} unreadable, ${beyond} past the reading cap)`,
  };
}

/** 运行时读到的续跑记录与目录里名字是续跑记录的文件一样多时为读全了。 */
function nudgesIncompleteOf(workspace: string, read: number): string | null {
  const listed = namesIn(path.join(workspace, ...HELPER_DIRECTORY));
  if (listed === null) return "the helper's records could not be listed";
  const named = listed.filter((name) => NUDGE_FILE_NAME.test(name)).length;
  return named > read
    ? `the helper's records were not read completely (${read} of ${named} read)`
    : null;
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

/** 读一次：配置、hook 记录、用量、续跑短句、强制释放的回执，各带读全了没有；归档在第一次要用时读。 */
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
  const begin = markers[0];
  const since =
    begin === undefined
      ? undefined
      : new Date(Date.parse(begin.at) - HOOK_READ_LEAD_MILLISECONDS).toISOString();
  const inventory = await runtime.archive.readHookRecords(root, ROUND_HOST_ID, undefined, since);
  const records = [...inventory.records].sort(
    (left, right) => Date.parse(left.recordedAt) - Date.parse(right.recordedAt),
  );
  const clearStarts = new Map<string, string>();
  for (const record of records) {
    if (record.event === "session-start" && record.startSource === "clear") {
      clearStarts.set(record.sessionId, record.recordedAt);
    }
  }
  const predecessors = new Map<string, string | null>();
  const newest = records.at(-1);
  const usage = readUsageFiles(workspace);
  const usageLost = usage.dropped + usage.unreadableLines + usage.fullMonthFiles;
  const nudges = await runtime.listNudges(root);
  const hostHooks = new Map<string, Promise<HostHooks | null>>();
  return {
    runtime,
    workspace,
    round,
    markers,
    slotMapping,
    now,
    config,
    records,
    hooksIncomplete:
      inventory.complete && inventory.unreadable === 0
        ? null
        : `the hook records were not read completely (${inventory.unreadable} unreadable${inventory.complete ? "" : ", more than the reader takes"})`,
    newestRecord: newest === undefined ? null : Date.parse(newest.recordedAt),
    // 只读到这个会话最近一次由清空开始的时刻，免得前一个会话后来再次清空盖掉当时的链接。
    predecessorAtClearStart: (sessionId) => {
      const start = clearStarts.get(sessionId);
      if (start === undefined) return null;
      const known = predecessors.get(sessionId);
      if (known !== undefined) return known;
      const throughStart = records.filter((record) => record.recordedAt <= start);
      const predecessor = runtime.sessionFacts(throughStart).links.predecessorOf(sessionId);
      predecessors.set(sessionId, predecessor);
      return predecessor;
    },
    usage: usage.calls,
    usageIncomplete:
      usageLost === 0
        ? null
        : `the usage lines were not read completely (${usage.dropped} dropped by the writer, ${usage.unreadableLines} unreadable, ${usage.fullMonthFiles} month file(s) at the size cap)`,
    nudges,
    nudgesIncomplete: nudgesIncompleteOf(workspace, nudges.length),
    ...readReleases(workspace),
    root,
    demands: memo(() => readDemandViews(runtime, workspace, config)),
    hostHooks: (hostId) => {
      let found = hostHooks.get(hostId);
      if (found === undefined) {
        found = readHostHooks(runtime.archive, root, hostId, since).catch(() => null);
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
  // 读不出的 Demand 开始的时刻不知道：按次序点名的第 n 个可能就是它，不拿下一个读得出的顶替（T2 修正轮评审 MF2）。
  // 读得出却没有一个事件的同样不知道何时开始。
  const unread =
    read.unreadable.length + read.demands.filter((demand) => demand.events.length === 0).length;
  if (unread > 0) return { notObserved: `${unread} Demand(s) could not be read` };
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

export interface MarkedSegment {
  readonly segment: LiveSegment;
  readonly start: LiveMarker;
  /** 段末的那条标记；没有为 null（这一行未观察）。 */
  readonly end: LiveMarker | null;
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

function recordTime(record: RuntimeHookRecord): number {
  return Date.parse(record.recordedAt);
}

/**
 * 驱动者打的那句话的提示记录：只在 Controller 槽的会话里、标记之后 120 秒内且早于下一条标记的记录里找。Controller
 * 的会话归属不明、或没有找到时为 null（用驱动者的时刻）。
 */
function typedAnchor(
  facts: CheckFacts,
  marker: LiveMarker,
  next: LiveMarker,
  clock: LiveSegment,
): number | null {
  if (marker.typedDigest === null || marker.typedDigest === undefined) return null;
  const controller = Object.entries(facts.round.slots).find(([, role]) => role === "controller");
  if (controller === undefined) return null;
  const sessions = buildSlotScope(facts, controller[0], clock, marker, next).sessions;
  if (isNotObserved(sessions)) return null;
  const limit = Math.min(clock.from + TYPED_ANCHOR_MILLISECONDS, clock.until);
  const found = facts.records.find((record) => {
    const recordedAt = recordTime(record);
    return (
      record.event === "user-prompt-submit" &&
      record.promptDigest === marker.typedDigest &&
      sessions.has(record.sessionId) &&
      recordedAt >= clock.from &&
      recordedAt < limit
    );
  });
  return found === undefined ? null : recordTime(found);
}

/** 每一行的标记与它的段；没有标记的行不在里面。 */
export function segmentsOf(facts: CheckFacts): ReadonlyMap<string, MarkedSegment> {
  const segments = new Map<string, MarkedSegment>();
  for (const [index, marker] of facts.markers.entries()) {
    if (marker.mark !== "row" || marker.row === undefined) continue;
    const next = facts.markers[index + 1] ?? null;
    const at = Date.parse(marker.at);
    if (next === null) {
      segments.set(marker.row, {
        segment: { from: at, until: at, anchor: "driver-clock", problem: "no end marker" },
        start: marker,
        end: null,
      });
      continue;
    }
    const clock: LiveSegment = {
      from: at,
      until: Date.parse(next.at),
      anchor: "driver-clock",
      problem: null,
    };
    const anchored = typedAnchor(facts, marker, next, clock);
    const segment: LiveSegment =
      anchored === null ? clock : { ...clock, from: anchored, anchor: "typed-prompt" };
    segments.set(marker.row, {
      segment: segment.from >= segment.until ? { ...segment, problem: "empty segment" } : segment,
      start: marker,
      end: next,
    });
  }
  return segments;
}

/** 会话与经清空链连到它的会话：往后（清空之后接着它的）与往前（它接着的），走过的不再走，不设步数上限。 */
function chainedSessions(facts: CheckFacts, handles: ReadonlySet<string>): ReadonlySet<string> {
  const sessions = new Set(handles);
  const predecessorOf = facts.predecessorAtClearStart;
  const reaches = new Map<string, boolean>();
  const reachesHandle = (start: string): boolean => {
    const walked: string[] = [];
    const seen = new Set<string>();
    let current: string | null = start;
    let found = false;
    while (current !== null && !seen.has(current)) {
      const known = reaches.get(current);
      if (known !== undefined) {
        found = known;
        break;
      }
      if (handles.has(current)) {
        found = true;
        break;
      }
      seen.add(current);
      walked.push(current);
      current = predecessorOf(current);
    }
    for (const sessionId of walked) reaches.set(sessionId, found);
    return found;
  };
  for (const record of facts.records) {
    if (reachesHandle(record.sessionId)) sessions.add(record.sessionId);
  }
  for (const handle of handles) {
    const seen = new Set([handle]);
    let current = predecessorOf(handle);
    while (current !== null && !seen.has(current)) {
      sessions.add(current);
      seen.add(current);
      current = predecessorOf(current);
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
  if (window.podPlacement !== "primary") {
    return {
      notObserved:
        "session ownership unclear: without a binding snapshot a pod window cannot be told from the primary checkout",
    };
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
          (record) => sessions.has(record.sessionId) && inSegment(segment, recordTime(record)),
        )
        .map((record) => record.sessionId),
    );
    if (active.size > 1) {
      return { notObserved: "session ownership unclear: two sessions at the workspace root" };
    }
  }
  return sessions;
}

/** 一个槽在一刻的样子；不知道的项为 undefined（没有快照）。 */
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
  const atEnd = end === null ? UNKNOWN_MOMENT : momentOfSnapshot(end.snapshot, slot);
  const windowId = atStart.windowId ?? atEnd.windowId ?? null;
  const window =
    configWindow ??
    (windowId === null
      ? null
      : {
          windowId,
          role,
          podPlacement: "primary",
          podName: "",
          placement: null,
          repositoryId: null,
        });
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

export function rowScope(facts: CheckFacts, row: LiveRow, marked: MarkedSegment): RowScope {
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
    (record) => sessions.has(record.sessionId) && inSegment(scope.segment, recordTime(record)),
  );
}

function retentionDays(scope: RowScope): number {
  return Math.round(scope.facts.runtime.hookRetentionMilliseconds / 86_400_000);
}

/**
 * 这一段的 hook 记录读全了没有：读取不全，或段首早于保留期（以最新一条记录为准，观察器每次写都修剪）时为原因。
 */
export function hookRecordsIncomplete(scope: RowScope): string | null {
  if (scope.facts.hooksIncomplete !== null) return scope.facts.hooksIncomplete;
  const newest = scope.facts.newestRecord;
  return newest !== null &&
    scope.segment.from < newest - scope.facts.runtime.hookRetentionMilliseconds
    ? `the segment is older than the ${retentionDays(scope)}-day retention of hook records`
    : null;
}

/**
 * 这一段的助手记录读全了没有：读取不全，或段首早于保留期时为原因。保留期按此刻算：助手在它下一次写的时候修剪，
 * 没有一条更新的助手记录说明修剪到了哪里。
 */
export function nudgeRecordsIncomplete(scope: RowScope): string | null {
  if (scope.facts.nudgesIncomplete !== null) return scope.facts.nudgesIncomplete;
  return scope.segment.from < scope.facts.now - scope.facts.runtime.hookRetentionMilliseconds
    ? `the segment is older than the ${retentionDays(scope)}-day retention of helper records`
    : null;
}
