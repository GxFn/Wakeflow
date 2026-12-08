import {
  forEachTranscriptEntry,
  isTranscriptRecord,
  listAt,
  recordAt,
  stringAt,
  type TranscriptEntry,
  type TranscriptToolUse,
  toolUsesIn,
} from "./host-transcript.js";

/**
 * Wakeflow Tooling / Metrics：一份子 agent 记录的时间表（`metrics transcript --time`，open-items K31 的工具一半）。
 * 读哪些条目、区间怎样定、并集怎样分、输出里有什么，写在 `docs/references/maintainer-tools.md` 第 28 节，这里只在
 * 各函数旁注出口径。墙钟的每一毫秒只归一行（`partition`），所以各行之和恰好是墙钟；输出只有计数、工具名与时长。
 */

export const TIME_CATEGORIES = [
  "model",
  "retry",
  "compaction",
  "tool",
  "permission",
  "wait-background-task",
  "wait-parent",
  "wait-peer",
  "wait-user",
  "wait-other",
  "wait-unrecorded",
] as const;
export type TimeCategory = (typeof TIME_CATEGORIES)[number];
type TableLine = TimeCategory | "unattributed";

export interface TranscriptTimeReport {
  readonly kind: "WakeflowTranscriptTime";
  readonly schemaVersion: 1;
  readonly status: "passed";
  readonly since: string | null;
  readonly until: string | null;
  readonly wallMs: number;
  /** 各行的毫秒数，和恰好是 `wallMs`。 */
  readonly categories: Readonly<Record<TableLine, number>>;
  /** 工具那一行按工具名分开（Bash 分 npm、git、其余），按时间从多到少。 */
  readonly tools: readonly Readonly<{ name: string; ms: number; calls: number }>[];
  readonly counts: Readonly<{
    /** 结束的轮：不带工具调用的回应，或一个工具结束的一轮（第 28 节）。 */
    turns: number;
    modelResponses: number;
    /** 没有得到回应、又发了一次的请求。 */
    requestsSentAgain: number;
    toolCalls: number;
    refusedOrDenied: number;
    errorResults: number;
    callsWithoutResult: number;
    entries: number;
    otherEntries: number;
    withoutTimestamp: number;
    unparsableLines: number;
  }>;
  /** 最长的十步：各自区间的长度（夹在窗口之内），不是分到的份额。 */
  readonly longest: readonly Readonly<{
    category: TimeCategory;
    tool: string | null;
    ms: number;
  }>[];
  readonly unattributedNote: string | null;
}

interface TimeWindow {
  readonly since: string | null;
  readonly until: string | null;
}

/** 不带时区的 ISO 时刻按 UTC 读，与 `metrics transcript` 计数时按字符串比较的结果一致。 */
export function transcriptInstant(value: string): number {
  const zoned = !value.includes("T") || /(?:[zZ]|[+-]\d\d:?\d\d)$/u.test(value);
  return Date.parse(zoned ? value : `${value}Z`);
}

const KNOWN_TYPES = new Set(["assistant", "user", "system", "attachment", "api-request"]);
const LARGE_UNATTRIBUTED_SHARE = 0.1;
const SAFE_TOOL_NAME = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/u;
const COMMAND_PREFIXES = new Set(["env", "time", "command", "exec", "nice", "nohup"]);
const SETUP_COMMANDS = new Set([
  "cd",
  "pushd",
  "popd",
  "export",
  "set",
  "source",
  ".",
  "true",
  ":",
]);
const LONGEST_STEPS = 10;

interface Marked {
  readonly order: number;
  readonly at: number;
}

interface Block extends Marked {
  readonly response: string;
  readonly uses: readonly TranscriptToolUse[];
}

interface Result extends Marked {
  readonly useId: string;
  readonly isError: boolean;
  readonly decision: string;
  readonly source: string;
  /** 宿主在结束这一轮的工具（交回父 agent 之类）的结果条目上写 `toolEndsTurn`。 */
  readonly endsTurn: boolean;
}

interface Opening extends Marked {
  readonly origin: string | null;
}

interface Sink {
  readonly blocks: Block[];
  readonly requests: Marked[];
  readonly results: Result[];
  readonly prompts: Opening[];
  readonly compactions: { from: number; to: number }[];
}

interface Collected extends Sink {
  readonly first: number;
  readonly last: number;
  readonly entries: number;
  readonly otherEntries: number;
  readonly withoutTimestamp: number;
  readonly unparsableLines: number;
}

function originOf(value: unknown): string | null {
  const kind = stringAt(recordAt(value, "origin"), "kind");
  return kind === "" ? null : kind;
}

/** 一条 `user` 条目：调用的结果，或一次开口。 */
function takeUser(entry: TranscriptEntry, mark: Marked, sink: Sink): void {
  const outcomes = listAt(recordAt(entry, "message"), "content").filter(
    (item) => stringAt(item, "type") === "tool_result",
  );
  const permission = recordAt(entry, "permissionDecision");
  for (const item of outcomes) {
    sink.results.push({
      ...mark,
      useId: stringAt(item, "tool_use_id"),
      isError: isTranscriptRecord(item) && item.is_error === true,
      decision: stringAt(permission, "decision"),
      source: stringAt(permission, "source"),
      endsTurn: entry.toolEndsTurn === true,
    });
  }
  // 通知与父 agent 的消息写成 `isMeta` 的条目，带 `origin`：带来源的算开口，别的 `isMeta` 条目不算；压缩摘要是
  // 不带来源的普通 `user` 条目，也不算。
  const origin = originOf(entry);
  if (
    outcomes.length === 0 &&
    entry.isCompactSummary !== true &&
    (entry.isMeta !== true || origin !== null)
  )
    sink.prompts.push({ ...mark, origin });
}

function takeTimed(
  entry: TranscriptEntry,
  mark: Marked,
  previousAt: number | null,
  sink: Sink,
): void {
  const type = stringAt(entry, "type");
  if (type === "api-request") sink.requests.push(mark);
  // 宿主为断掉的流写的错误条目不是回应：它是一次没有得到回应的请求，从它前面那条条目算起。
  else if (type === "assistant" && entry.isApiErrorMessage === true)
    sink.requests.push({ order: mark.order, at: previousAt ?? mark.at });
  else if (type === "assistant") {
    sink.blocks.push({
      ...mark,
      response:
        stringAt(entry, "requestId") ||
        stringAt(recordAt(entry, "message"), "id") ||
        `#${mark.order}`,
      uses: toolUsesIn(entry),
    });
  } else if (type === "user") takeUser(entry, mark, sink);
  else if (type === "system" && stringAt(entry, "subtype") === "compact_boundary") {
    const spent = recordAt(entry, "compactMetadata").durationMs;
    if (typeof spent === "number" && Number.isFinite(spent) && spent > 0)
      sink.compactions.push({ from: mark.at - Math.round(spent), to: mark.at });
  }
}

function collect(file: string): Collected {
  const sink: Sink = {
    blocks: [],
    requests: [],
    results: [],
    prompts: [],
    compactions: [],
  };
  let entries = 0;
  let otherEntries = 0;
  let withoutTimestamp = 0;
  let previousAt: number | null = null;
  let first = Number.POSITIVE_INFINITY;
  let last = Number.NEGATIVE_INFINITY;
  const read = forEachTranscriptEntry(file, (entry) => {
    entries += 1;
    if (!KNOWN_TYPES.has(stringAt(entry, "type"))) otherEntries += 1;
    const at = Date.parse(stringAt(entry, "timestamp"));
    if (Number.isNaN(at)) {
      withoutTimestamp += 1;
      return;
    }
    first = Math.min(first, at);
    last = Math.max(last, at);
    takeTimed(entry, { order: entries, at }, previousAt, sink);
    previousAt = at;
  });
  return {
    ...sink,
    first,
    last,
    entries,
    otherEntries,
    withoutTimestamp,
    unparsableLines: read.unparsable,
  };
}

interface Response {
  readonly lastOrder: number;
  readonly lastAt: number;
  /** 得到回应的那次请求发出的时刻。 */
  readonly start: number;
  /** 上一回应之后第一次请求的次序（没有请求时是这个回应自己的第一个块）：在它之前的开口才结束上一轮。 */
  readonly requestOrder: number;
  /** 这个回应之前没有得到回应、又发了一次的请求。 */
  readonly sentAgain: readonly Marked[];
  readonly uses: readonly Readonly<{ use: TranscriptToolUse; at: number }>[];
}

/** 上一回应之后第一次请求发出的时刻：又发了一次的请求从这里算起。 */
function requestedAt(response: Response): number {
  return Math.min(response.start, ...response.sentAgain.map((request) => request.at));
}

/**
 * 按块的次序把同一个请求的块合成回应。上一回应之后、它第一个块之前的最后一条请求得到了回应（宿主自己的
 * `requestRef` 在读过的每个回应里指的都是这一条），更早的几条（宿主为断掉的流写的错误条目也在其中）没有得到回应、
 * 又发了一次。
 */
function responsesOf(collected: Collected): readonly Response[] {
  const grouped = new Map<string, Block[]>();
  for (const block of collected.blocks) {
    const group = grouped.get(block.response);
    if (group === undefined) grouped.set(block.response, [block]);
    else group.push(block);
  }
  const responses: Response[] = [];
  let next = 0;
  let previousLastOrder = 0;
  for (const group of grouped.values()) {
    const [head] = group;
    if (head === undefined) continue;
    const firstAt = Math.min(...group.map((block) => block.at));
    const between: Marked[] = [];
    while (next < collected.requests.length) {
      const request = collected.requests[next] as Marked;
      if (request.order >= head.order) break;
      if (request.order > previousLastOrder && request.at <= firstAt) between.push(request);
      next += 1;
    }
    const lastOrder = Math.max(...group.map((block) => block.order));
    responses.push({
      lastOrder,
      lastAt: Math.max(...group.map((block) => block.at)),
      start: between.at(-1)?.at ?? firstAt,
      requestOrder: between[0]?.order ?? head.order,
      sentAgain: between.slice(0, -1),
      uses: group.flatMap((block) => block.uses.map((use) => ({ use, at: block.at }))),
    });
    previousLastOrder = Math.max(previousLastOrder, lastOrder);
  }
  return responses;
}

function waitCategory(origin: string | null): TimeCategory {
  if (origin === null) return "wait-unrecorded";
  if (origin === "task-notification") return "wait-background-task";
  if (origin === "coordinator") return "wait-parent";
  if (origin === "peer") return "wait-peer";
  if (origin === "human") return "wait-user";
  return "wait-other";
}

/** Bash 命令行里第一个干活的程序：跳过开头的准备命令（`cd`、`export`……）、变量赋值与 `env` 之类的前缀。 */
export function bashKind(command: string): "npm" | "git" | "other" {
  for (const part of command.split(/&&|\|\||[;|\n]/u)) {
    const words = part
      .trim()
      .replace(/^[({\s]+/u, "")
      .split(/\s+/u)
      .filter((word) => word !== "");
    let index = 0;
    while (
      index < words.length &&
      (/^[A-Za-z_][A-Za-z0-9_]*=/u.test(words[index] as string) ||
        COMMAND_PREFIXES.has(words[index] as string))
    )
      index += 1;
    const program = words[index];
    if (program === undefined) continue;
    const name = program.slice(program.lastIndexOf("/") + 1);
    if (SETUP_COMMANDS.has(name)) continue;
    if (name === "npm" || name === "npx") return "npm";
    return name === "git" ? "git" : "other";
  }
  return "other";
}

/** MCP 工具只留工具那一段（服务器那一段可能是一个标识）；没有工具那一段、或名字不简单的报 `other tool`。 */
function toolLabel(use: TranscriptToolUse): string {
  if (use.name.startsWith("mcp__")) {
    const separator = use.name.lastIndexOf("__");
    const tool = separator > 3 ? use.name.slice(separator + 2) : "";
    return SAFE_TOOL_NAME.test(tool) ? `mcp:${tool}` : "other tool";
  }
  if (!SAFE_TOOL_NAME.test(use.name)) return "other tool";
  return use.name === "Bash" ? `Bash: ${bashKind(use.command)}` : use.name;
}

interface Interval {
  readonly from: number;
  readonly to: number;
  readonly category: TimeCategory;
  readonly tool: string | null;
}

/** 每一毫秒归覆盖它的、次序最前的那一类；工具那一类由同时进行的调用平分（余数给最早开始的）。 */
function partition(
  intervals: readonly Interval[],
  wallStart: number,
  wallEnd: number,
): Readonly<{ categories: Record<TableLine, number>; byTool: Map<string, number> }> {
  const categories = Object.fromEntries(
    [...TIME_CATEGORIES, "unattributed"].map((line) => [line, 0]),
  ) as Record<TableLine, number>;
  const byTool = new Map<string, number>();
  const boundaries = intervals
    .flatMap((interval, index) => [
      { at: interval.from, index, opens: true },
      { at: interval.to, index, opens: false },
    ])
    .sort((left, right) => left.at - right.at || left.index - right.index);
  const active = TIME_CATEGORIES.map(() => 0);
  const runningTools = new Map<number, string>();
  let cursor = wallStart;
  let next = 0;
  while (cursor < wallEnd) {
    while (next < boundaries.length && (boundaries[next] as { at: number }).at <= cursor) {
      const boundary = boundaries[next] as { index: number; opens: boolean };
      const interval = intervals[boundary.index] as Interval;
      const rank = TIME_CATEGORIES.indexOf(interval.category);
      active[rank] = (active[rank] ?? 0) + (boundary.opens ? 1 : -1);
      if (interval.category === "tool") {
        if (boundary.opens) runningTools.set(boundary.index, interval.tool ?? "other tool");
        else runningTools.delete(boundary.index);
      }
      next += 1;
    }
    const until = Math.min(
      wallEnd,
      (boundaries[next] as { at: number } | undefined)?.at ?? wallEnd,
    );
    const length = until - cursor;
    const rank = active.findIndex((count) => count > 0);
    const line: TableLine = rank === -1 ? "unattributed" : (TIME_CATEGORIES[rank] as TimeCategory);
    categories[line] += length;
    if (line === "tool") {
      const running = [...runningTools.values()];
      const share = Math.floor(length / running.length);
      running.forEach((tool, position) => {
        const extra = position < length - share * running.length ? 1 : 0;
        byTool.set(tool, (byTool.get(tool) ?? 0) + share + extra);
      });
    }
    cursor = until;
  }
  return { categories, byTool };
}

interface Call {
  readonly label: string;
  readonly at: number;
  readonly result: Result | undefined;
}

/**
 * 一个回应是否结束一轮，结束时之后的等待。结束一轮的：不带工具调用的回应；带工具调用的回应，它的结果带宿主的
 * `toolEndsTurn`，或它最后一个结果之后、下一次请求之前有一次开口。等待从回应的最后一块（带工具时是最后一个结果）
 * 到下一次开口或下一次请求发出、取早的，按开口的来源分；没有开口是没记来源。
 */
function turnOf(
  collected: Collected,
  response: Response,
  calls: readonly Call[],
  following: Response | undefined,
): Readonly<{ ended: boolean; wait: Interval | null }> {
  const results = calls.flatMap((call) => (call.result === undefined ? [] : [call.result]));
  const after = Math.max(response.lastOrder, ...results.map((result) => result.order));
  const from = Math.max(response.lastAt, ...results.map((result) => result.at));
  const before = following?.requestOrder ?? Number.POSITIVE_INFINITY;
  const prompt = collected.prompts.find((entry) => entry.order > after);
  const opened = prompt !== undefined && prompt.order < before ? prompt : undefined;
  const ended =
    calls.length === 0 || opened !== undefined || results.some((result) => result.endsTurn);
  const ends = [opened?.at, following === undefined ? undefined : requestedAt(following)].filter(
    (at) => at !== undefined,
  );
  if (!ended || ends.length === 0) return { ended, wait: null };
  const end = Math.min(...ends);
  const category = waitCategory(opened?.origin ?? null);
  return { ended, wait: end > from ? { from, to: end, category, tool: null } : null };
}

function intervalsOf(
  collected: Collected,
  responses: readonly Response[],
  callsOf: readonly (readonly Call[])[],
): Readonly<{ intervals: readonly Interval[]; ended: readonly boolean[] }> {
  const intervals: Interval[] = [];
  const ended = responses.map((response, index) => {
    intervals.push({ from: response.start, to: response.lastAt, category: "model", tool: null });
    const requested = requestedAt(response);
    if (requested < response.start)
      intervals.push({ from: requested, to: response.start, category: "retry", tool: null });
    const turn = turnOf(collected, response, callsOf[index] ?? [], responses[index + 1]);
    if (turn.wait !== null) intervals.push(turn.wait);
    return turn.ended;
  });
  for (const compaction of collected.compactions) {
    intervals.push({ ...compaction, category: "compaction", tool: null });
  }
  for (const call of callsOf.flat()) {
    if (call.result === undefined) continue;
    intervals.push({
      from: call.at,
      to: Math.max(call.at, call.result.at),
      category: call.result.source.startsWith("user") ? "permission" : "tool",
      tool: call.label,
    });
  }
  return { intervals, ended };
}

/** 一份 agent 记录（宿主的 JSONL）的时间表；只读，输出只有计数、工具名与时长。 */
export function measureTranscriptTime(file: string, window: TimeWindow): TranscriptTimeReport {
  const collected = collect(file);
  const responses = responsesOf(collected);
  const sinceMs =
    window.since === null ? Number.NEGATIVE_INFINITY : transcriptInstant(window.since);
  const untilMs =
    window.until === null ? Number.POSITIVE_INFINITY : transcriptInstant(window.until);
  const inWindow = (at: number) => at >= sinceMs && at <= untilMs;
  const wallStart = Math.max(collected.first, sinceMs);
  const wallEnd = Math.min(collected.last, untilMs);
  const wallMs =
    Number.isFinite(wallStart) && Number.isFinite(wallEnd) && wallEnd > wallStart
      ? wallEnd - wallStart
      : 0;

  const resultOf = new Map<string, Result>();
  for (const result of collected.results) {
    if (!resultOf.has(result.useId)) resultOf.set(result.useId, result);
  }
  const callsOf = responses.map((response) =>
    response.uses.map(({ use, at }) => ({
      label: toolLabel(use),
      at,
      result: use.id === "" ? undefined : resultOf.get(use.id),
    })),
  );
  const { intervals, ended } = intervalsOf(collected, responses, callsOf);
  const clipped = intervals
    .map((interval) => ({
      ...interval,
      from: Math.max(interval.from, wallStart),
      to: Math.min(interval.to, wallEnd),
    }))
    .filter((interval) => interval.to > interval.from);
  const { categories, byTool } =
    wallMs === 0 ? partition([], 0, 0) : partition(clipped, wallStart, wallEnd);

  // 调用按开始的时刻计入窗口，回应按最后一块的时刻。
  const counted = callsOf.flat().filter((call) => inWindow(call.at));
  const callsByTool = new Map<string, number>();
  for (const call of counted) callsByTool.set(call.label, (callsByTool.get(call.label) ?? 0) + 1);
  const toolNames = new Set([...byTool.keys(), ...callsByTool.keys()]);
  const tools = [...toolNames]
    .map((name) => ({ name, ms: byTool.get(name) ?? 0, calls: callsByTool.get(name) ?? 0 }))
    .sort((left, right) => right.ms - left.ms || left.name.localeCompare(right.name));
  const inside = responses.flatMap((response, index) =>
    inWindow(response.lastAt) ? [ended[index] === true] : [],
  );
  const longest = [...clipped]
    .sort((left, right) => right.to - right.from - (left.to - left.from) || left.from - right.from)
    .slice(0, LONGEST_STEPS)
    .map((interval) => ({
      category: interval.category,
      tool: interval.tool,
      ms: interval.to - interval.from,
    }));
  const unattributedShare = wallMs === 0 ? 0 : categories.unattributed / wallMs;
  return {
    kind: "WakeflowTranscriptTime",
    schemaVersion: 1,
    status: "passed",
    since: window.since,
    until: window.until,
    wallMs,
    categories,
    tools,
    counts: {
      turns: inside.filter((turnEnded) => turnEnded).length,
      modelResponses: inside.length,
      requestsSentAgain: responses
        .flatMap((response) => response.sentAgain)
        .filter((request) => inWindow(request.at)).length,
      toolCalls: counted.length,
      refusedOrDenied: counted.filter(
        (call) =>
          call.result !== undefined &&
          call.result.decision !== "" &&
          call.result.decision !== "accept",
      ).length,
      errorResults: counted.filter((call) => call.result?.isError === true).length,
      callsWithoutResult: counted.filter((call) => call.result === undefined).length,
      entries: collected.entries,
      otherEntries: collected.otherEntries,
      withoutTimestamp: collected.withoutTimestamp,
      unparsableLines: collected.unparsableLines,
    },
    longest,
    unattributedNote:
      unattributedShare >= LARGE_UNATTRIBUTED_SHARE
        ? `unattributed time is ${(unattributedShare * 100).toFixed(1)}% of the wall time: time no line of this table covers (between a tool result or an opening and the next request, or in entries the table does not read)`
        : null,
  };
}

/** 每一行的标签与最长步骤里的类别名。 */
const LABELS: Readonly<Record<TableLine, readonly [line: string, step: string]>> = {
  model: ["model (request to last block)", "model"],
  retry: ["model requests sent again (no answer)", "request sent again"],
  compaction: ["compaction", "compaction"],
  tool: ["inside tools", "tool"],
  permission: ["calls a person approved (wait and run)", "person-approved call"],
  "wait-background-task": ["waiting for a background-task notification", "background-task wait"],
  "wait-parent": ["waiting for a message from the parent", "parent wait"],
  "wait-peer": ["waiting for a message from another agent", "agent wait"],
  "wait-user": ["waiting for the user", "user wait"],
  "wait-other": ["waiting, other origin", "other wait"],
  "wait-unrecorded": ["waiting, origin not recorded", "unrecorded wait"],
  unattributed: ["unattributed", "unattributed"],
};

function formatDuration(ms: number): string {
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const seconds = Math.round(ms / 1000);
  const two = (value: number) => String(value).padStart(2, "0");
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${two(seconds % 60)}s`;
  return `${Math.floor(seconds / 3600)}h ${two(Math.floor(seconds / 60) % 60)}m ${two(seconds % 60)}s`;
}

export function renderTranscriptTime(report: TranscriptTimeReport): string {
  const share = (ms: number) =>
    report.wallMs === 0 ? "" : `${((ms / report.wallMs) * 100).toFixed(1)}%`;
  const row = (label: string, value: string, extra: string) =>
    `  ${label.padEnd(46)}${value.padStart(12)}  ${extra}`.trimEnd();
  const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;
  const window = [
    report.since === null ? null : `since ${report.since}`,
    report.until === null ? null : `until ${report.until}`,
  ].filter((part) => part !== null);
  const lines = [
    `agent record time: wall ${formatDuration(report.wallMs)} (first to last timed entry${
      window.length === 0 ? "" : `, ${window.join(", ")}`
    })`,
  ];
  for (const line of [...TIME_CATEGORIES, "unattributed"] as const) {
    const ms = report.categories[line];
    lines.push(row(LABELS[line][0], formatDuration(ms), share(ms)));
    if (line !== "tool") continue;
    for (const tool of report.tools) {
      lines.push(row(`  ${tool.name}`, formatDuration(tool.ms), plural(tool.calls, "call")));
    }
  }
  if (report.unattributedNote !== null) lines.push(report.unattributedNote);
  const counts = report.counts;
  lines.push(
    `counts: ${plural(counts.turns, "turn")}, ${counts.modelResponses} model responses, ${counts.requestsSentAgain} requests sent again, ${counts.toolCalls} tool calls, ${counts.refusedOrDenied} refused or denied, ${counts.errorResults} error results, ${counts.callsWithoutResult} without a result`,
    `entries: ${counts.entries} read, ${counts.otherEntries} other entries, ${counts.withoutTimestamp} without a timestamp, ${counts.unparsableLines} unparsable lines`,
    "ten longest steps (category, tool, duration):",
    ...report.longest.map(
      (step) => `  ${LABELS[step.category][1]}, ${step.tool ?? "-"}, ${formatDuration(step.ms)}`,
    ),
  );
  return `${lines.join("\n")}\n`;
}
