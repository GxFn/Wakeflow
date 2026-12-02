import type {
  UsageDemandRow,
  UsageDistribution,
  UsageGapKind,
  UsageGapTotal,
  UsageParkedQuestions,
  UsageQuality,
  UsageReport,
  UsageScoreboard,
  UsageStops,
  UsageTimeline,
} from "./usage-metrics.js";

/**
 * Wakeflow Tooling / Usage metrics：用量报告的文字版（ADR-0034）。
 *
 * `measureUsage` 给出数字，这里只排版：一份十四行的总表、每个 Demand 一行的等待表，点名一个 Demand 时它的
 * 时间线或四个数（加上停下旁边的搁置问题与时间窗的质量护栏）。输出里没有标识与路径——报告的数据里本来就没有。
 * 1.4.8 起才记下的数，在只有更早的行时印 `not recorded before 1.4.8`，不印零。
 */

const LABEL_WIDTH = 19;
const LINE_WIDTH = 110;
const LISTED_GAPS = 6;
const LISTED_OPERATIONS = 10;

function count(value: number): string {
  return value.toLocaleString("en-US");
}

function plural(value: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count(value)} ${value === 1 ? singular : pluralForm}`;
}

function share(value: number | null): string {
  return value === null ? "n/a" : `${Math.round(value * 100)}%`;
}

function part(value: number, total: number): string {
  return total === 0 ? "n/a" : `${((value / total) * 100).toFixed(1)}%`;
}

/** 一段时长：`45 s`、`2 min 50 s`、`3 h 12 min`、`2 d 4 h`。 */
export function formatSeconds(value: number | null): string {
  if (value === null) return "n/a";
  const seconds = Math.round(value);
  if (seconds < 60) return `${seconds} s`;
  if (seconds < 3600) {
    const rest = seconds % 60;
    return `${Math.floor(seconds / 60)} min${rest === 0 ? "" : ` ${rest} s`}`;
  }
  if (seconds < 86_400) {
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${Math.floor(seconds / 3600)} h${minutes === 0 ? "" : ` ${minutes} min`}`;
  }
  const hours = Math.floor((seconds % 86_400) / 3600);
  return `${Math.floor(seconds / 86_400)} d${hours === 0 ? "" : ` ${hours} h`}`;
}

/** 一次调用的耗时：`0.31 s`、`1.4 s`、`12 s`。 */
function formatMilliseconds(value: number | null): string {
  if (value === null) return "n/a";
  const seconds = value / 1000;
  if (seconds < 1) return `${seconds.toFixed(2)} s`;
  return seconds < 10 ? `${seconds.toFixed(1)} s` : `${Math.round(seconds)} s`;
}

function offset(seconds: number): string {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${Math.floor(seconds / 3600)}:${two(Math.floor((seconds % 3600) / 60))}:${two(seconds % 60)}`;
}

function numbers(distribution: UsageDistribution): string {
  return distribution.median === null
    ? "n/a"
    : `median ${count(distribution.median)}, p90 ${count(distribution.p90 ?? 0)}`;
}

const GAP_KINDS: readonly UsageGapKind[] = ["target-working", "waiting-for-user", "other"];
const GAP_KIND_LABELS: Readonly<Record<UsageGapKind, string>> = {
  "target-working": "target working",
  "waiting-for-user": "waiting for user",
  other: "other",
};

/** 停下等用户的次数与合计：`none`、`2, 35 min 58 s in total`、`1 (1 open, not timed)`。 */
function stopsTotal(stops: UsageStops, demands?: number): string {
  if (stops.count === 0) return "none";
  const where = demands === undefined ? "" : ` in ${plural(demands, "Demand")}`;
  const open = stops.open === 0 ? "" : ` (${count(stops.open)} open, not timed)`;
  const head = `${count(stops.count)}${where}${open}`;
  return stops.longestSeconds === null ? head : `${head}, ${formatSeconds(stops.seconds)} in total`;
}

/** 再加上最长的一次：`2, 35 min 58 s in total, longest 18 min 59 s`。 */
function stopsText(stops: UsageStops, demands?: number): string {
  const total = stopsTotal(stops, demands);
  return stops.longestSeconds === null
    ? total
    : `${total}, longest ${formatSeconds(stops.longestSeconds)}`;
}

/**
 * 十分钟以上的空档按种类：`target working 2 for 52 min 58 s; waiting for user 0; other 1 for 15 min`；`shares`
 * 再给出每种占这些空档合计的多少。一项里没有逗号，折行只落在两项之间。
 */
function kindsText(
  byKind: Readonly<Record<UsageGapKind, Readonly<UsageGapTotal>>>,
  shares = false,
): string {
  const total = GAP_KINDS.reduce((sum, kind) => sum + byKind[kind].seconds, 0);
  return GAP_KINDS.map((kind) => {
    const { count: gaps, seconds } = byKind[kind];
    if (gaps === 0) return `${GAP_KIND_LABELS[kind]} 0`;
    const portion = shares ? ` (${share(total === 0 ? null : seconds / total)})` : "";
    return `${GAP_KIND_LABELS[kind]} ${count(gaps)} for ${formatSeconds(seconds)}${portion}`;
  }).join("; ");
}

const NOT_RECORDED_BEFORE_1_4_8 = "not recorded before 1.4.8";

/**
 * 搁置着等使用者回答的问题：`1`、`not recorded before 1.4.8`，或在有写于 1.4.8 之前的 blocked 决定时
 * `at least 1 (2 blocked decisions written before 1.4.8, not saying whom they waited for)`。
 */
function parkedQuestionsText(questions: UsageParkedQuestions): string {
  if (questions.count === null) return NOT_RECORDED_BEFORE_1_4_8;
  if (questions.unclassified === 0) return count(questions.count);
  return `at least ${count(questions.count)} (${plural(
    questions.unclassified,
    "blocked decision",
  )} written before 1.4.8, not saying whom ${questions.unclassified === 1 ? "it" : "they"} waited for)`;
}

/**
 * 质量护栏的那一对数：`1 (reopened 1, bug requirements 0) over 2 completed Demands`；有写于 1.4.8 之前、没带种类
 * 或类型的应用时前面加 `at least`；时间窗里没有一行出自 1.4.8 起的写入方时是 `not recorded before 1.4.8`。
 */
/**
 * 完成的 Demand 数：读不出的归档不算在里面，也不当作零——照实说有几份没读（它们是不是完成、在不在时间窗里都不
 * 知道）；账本打不开时不说完成了几个。
 */
function completedText(quality: UsageQuality, scope: string): string {
  if (quality.archivesNotRead === null) {
    return "completed Demands unknown: the Ledger could not be read";
  }
  const completed = `${plural(quality.completedDemands, "completed Demand")} read strictly${scope}`;
  return quality.archivesNotRead === 0
    ? `${plural(quality.completedDemands, "completed Demand")}${scope}`
    : `${completed}, ${plural(quality.archivesNotRead, "archive")} not read (not counted)`;
}

function defectsText(quality: UsageQuality, scope = ""): string {
  const completed = completedText(quality, scope);
  const { continuations, publications, defectsAfterAcceptance } = quality;
  if (defectsAfterAcceptance === null) return `${NOT_RECORDED_BEFORE_1_4_8} (${completed})`;
  const partial = continuations.kindNotRecorded + publications.typeNotRecorded > 0;
  return `${partial ? "at least " : ""}${count(defectsAfterAcceptance)} (reopened ${count(
    continuations.verifiedBug ?? 0,
  )}, bug requirements ${count(publications.bug ?? 0)}) over ${completed}`;
}

/** 第 14 行的第二行：应用了几次续接与发布、其中几次是 `verified-bug` 与 `bug`。 */
function appliedText(quality: UsageQuality): string {
  const { continuations, publications } = quality;
  if (quality.defectsAfterAcceptance === null) {
    return `applied continuations ${count(continuations.applied)}; applied publications ${count(
      publications.applied,
    )}; their kind and type are ${NOT_RECORDED_BEFORE_1_4_8}`;
  }
  const before = (missing: number, what: string) =>
    missing === 0 ? "" : `, ${count(missing)} written before 1.4.8 without a ${what}`;
  return `applied continuations ${count(continuations.applied)} (verified-bug ${count(
    continuations.verifiedBug ?? 0,
  )}${before(continuations.kindNotRecorded, "kind")}); applied publications ${count(
    publications.applied,
  )} (bug ${count(publications.bug ?? 0)}${before(publications.typeNotRecorded, "type")})`;
}

function counted(entries: readonly (readonly [string, number])[]): string {
  return entries.length === 0
    ? "none"
    : entries.map(([name, value]) => `${name} ${count(value)}`).join(", ");
}

/** 把一行在 `, ` 或 `; ` 之后折开，每段不超过 `width` 个字符；没有可折的地方就原样留下。 */
function wrap(line: string, width: number): string[] {
  const pieces: string[] = [];
  let rest = line;
  while (rest.length > width) {
    const cut = Math.max(rest.lastIndexOf(", ", width - 1), rest.lastIndexOf("; ", width - 1));
    if (cut <= 0) break;
    pieces.push(rest.slice(0, cut + 1));
    rest = rest.slice(cut + 2);
  }
  pieces.push(rest);
  return pieces;
}

function row(number: number, label: string, lines: readonly string[]): string[] {
  const indent = " ".repeat(4 + LABEL_WIDTH);
  return lines
    .flatMap((line) => wrap(line, LINE_WIDTH - indent.length))
    .map((line, index) =>
      index === 0
        ? `${String(number).padStart(2)}  ${label.padEnd(LABEL_WIDTH)}${line}`
        : indent + line,
    );
}

function headerLines(report: UsageReport): string[] {
  const { window, sources } = report;
  const span =
    window.firstDay === null ? "no recorded call" : `${window.firstDay} to ${window.lastDay} (UTC)`;
  const lines = [
    `Wakeflow usage   ${span}   ${plural(window.activeDays, "active day")}`,
    `Sources: ${plural(sources.calls, "call")} recorded (${count(sources.dropped)} dropped, ${plural(
      sources.unreadableLines,
      "unreadable line",
    )}), ${plural(sources.archives, "archive")}, ${plural(sources.incidents, "incident")}`,
  ];
  // 归档经运行时严格读出（登记 D17）：读不出的只计数；账本打不开时说出原因。都没有时这一行与之前逐字相同。
  if (sources.archivesUnreadable > 0 || sources.ledgerProblem !== null) {
    lines.push(
      sources.ledgerProblem === null
        ? `Archives not read strictly: ${count(sources.archivesUnreadable)} (wf metrics demands names the reasons)`
        : `Ledger not readable: ${sources.ledgerProblem}`,
    );
  }
  if (sources.monthFiles === 0) {
    lines.push(
      "No usage file yet: records start with the first call from a window whose server runs",
      "this version, once the host's observations directory exists (after its first hook record).",
    );
    return lines;
  }
  if (sources.fullMonthFiles > 0) {
    lines.push(
      `${plural(sources.fullMonthFiles, "month file")} reached the size cap: later calls of that month were dropped.`,
    );
  }
  lines.push(`Hosts: ${counted(Object.entries(sources.hosts))}`);
  lines.push(
    `Artifact versions: ${Object.entries(sources.versions)
      .map(([version, calls]) => `${version} ${plural(calls, "call")}`)
      .join(", ")}`,
  );
  return lines;
}

function demandLines(report: UsageReport): string[] {
  const { demands, callsPerDemand, sentBack, time } = report;
  const targets = demands.targets.implementation + demands.targets.test;
  const decisions = Object.entries(sentBack.byDecision)
    .filter(([decision]) => decision === "rework" || decision === "request-another-attempt")
    .map(([decision, value]) => `${decision} ${count(value)}`);
  return [
    ...row(1, "Demands", [
      `${count(demands.recorded)} with recorded calls (${count(demands.quick)} quick); ${count(demands.open)} open now`,
      `archives: ${count(demands.archived)} (${count(demands.completed)} completed, ${count(
        demands.cancelled,
      )} cancelled); ${plural(targets, "target")} (${count(demands.targets.implementation)} implementation, ${count(
        demands.targets.test,
      )} test)`,
    ]),
    ...row(2, "Calls per Demand", [
      `all windows: ${numbers(callsPerDemand.allWindows)}; Controller: ${numbers(callsPerDemand.controller)}; quick: ${numbers(
        callsPerDemand.quick,
      )}`,
      `read-only calls are ${share(callsPerDemand.readOnlyShare)} of them; ${plural(
        callsPerDemand.withoutDemand,
        "call",
      )} carry no Demand id`,
    ]),
    ...row(3, "Sent back", [
      sentBack.decisions === 0
        ? "no decision in the archives of this window"
        : `${count(sentBack.sentBack)} of ${plural(sentBack.decisions, "decision")} (${part(
            sentBack.sentBack,
            sentBack.decisions,
          )})${decisions.length === 0 ? "" : `: ${decisions.join(", ")}`}`,
      `${count(sentBack.firstPassAccepted)} of ${plural(sentBack.targetsWithResult, "target")} with a result accepted on their first result;`,
      `first decision was accept: ${count(sentBack.firstDecisionAccept)} of ${count(sentBack.decidedTargets)} decided targets`,
    ]),
    ...row(4, "Time", [
      `publish to archive: median ${formatSeconds(time.leadSeconds.median)}, p90 ${formatSeconds(time.leadSeconds.p90)}`,
      `target work: median ${formatSeconds(time.targetWorkSecondsMedian)}; review: median ${formatSeconds(
        time.reviewSecondsMedian,
      )}`,
    ]),
  ];
}

function notOkLines(report: UsageReport): string[] {
  const { notOk, sources } = report;
  const total = (entries: readonly { readonly count: number }[]) =>
    entries.reduce((sum, entry) => sum + entry.count, 0);
  const lines = [
    `${count(notOk.calls)} of ${plural(sources.calls, "call")} (${part(notOk.calls, sources.calls)}): ${plural(
      total(notOk.refusals),
      "refusal",
    )}, ${plural(total(notOk.invalidRequests), "invalid request")}, ${plural(total(notOk.failures), "failure")}`,
  ];
  if (notOk.refusals.length > 0) {
    lines.push(
      `refusals: ${counted(notOk.refusals.map((entry) => [`${entry.code}/${entry.reason}`, entry.count]))}`,
    );
  }
  if (notOk.invalidRequests.length > 0) {
    lines.push(
      `invalid requests: ${counted(notOk.invalidRequests.map((entry) => [entry.reason, entry.count]))}`,
    );
  }
  if (notOk.failures.length > 0) {
    lines.push(`failures: ${counted(notOk.failures.map((entry) => [entry.code, entry.count]))}`);
  }
  return lines;
}

function callLines(report: UsageReport): string[] {
  const { waiting, duration, afterRefusal, recovery, neverCalled, whereCallsGo, sources } = report;
  const top = whereCallsGo.slice(0, 4);
  const rest = sources.calls - top.reduce((sum, entry) => sum + entry.calls, 0);
  const where = top.map(
    (entry) => `${entry.tool} ${count(entry.calls)} (${part(entry.calls, sources.calls)})`,
  );
  if (rest > 0) where.push(`everything else ${count(rest)} (${part(rest, sources.calls)})`);
  const operations = neverCalled.operations.slice(0, LISTED_OPERATIONS).join(", ");
  const more = neverCalled.operations.length - LISTED_OPERATIONS;
  return [
    ...row(
      5,
      "Waiting",
      waiting.demands === 0
        ? ["no Demand with two recorded calls"]
        : [
            `share of a Demand's elapsed time in gaps of 10 min or more: median ${share(
              waiting.medianShareTenMinutes,
            )}`,
            `in gaps of 1 h or more: median ${share(waiting.medianShareOneHour)} (${plural(
              waiting.demands,
              "Demand",
            )} with two or more calls)`,
            `gaps of 10 min or more by kind: ${kindsText(waiting.byKind, true)}`,
            `stops for the user: ${stopsText(waiting.stops, waiting.stops.demands)}; questions parked for the user: ${parkedQuestionsText(
              waiting.questionsParkedForUser,
            )}; results parked as blocked: ${count(waiting.parkedAsBlocked)}`,
            "stops count escalations to the user; parked questions count blocked results waiting on the user's answer",
          ],
    ),
    ...row(6, "Call duration", [
      `median ${formatMilliseconds(duration.medianMs)}, p90 ${formatMilliseconds(duration.p90Ms)}, p99 ${formatMilliseconds(
        duration.p99Ms,
      )}`,
      `slowest p90: ${
        duration.slowest
          .map((entry) => `${entry.tool} ${formatMilliseconds(entry.p90Ms)}`)
          .join(", ") || "n/a"
      }`,
    ]),
    ...row(7, "Not ok", notOkLines(report)),
    ...row(8, "After a refusal", [
      `refused or invalid calls followed by a success of the same tool within 10 min: ${count(
        afterRefusal.followedBySuccess,
      )}; not followed: ${count(afterRefusal.notFollowed)}`,
    ]),
    ...row(9, "Recovery", [
      `recover mode ${plural(
        Object.values(recovery.recoverCalls).reduce((sum, value) => sum + value, 0),
        "call",
      )}${Object.keys(recovery.recoverCalls).length === 0 ? "" : ` (${counted(Object.entries(recovery.recoverCalls))})`}; rearm ${count(
        recovery.rearm,
      )}; idempotent replays ${count(recovery.idempotentReplays)}; continue ${count(recovery.continued)}`,
      `blocked previews ${count(recovery.blockedPreviews)} of ${count(recovery.previews)}`,
    ]),
    ...row(10, "Never called", [
      `tools ${count(neverCalled.tools.length)} of ${count(neverCalled.toolsKnown)}${
        neverCalled.tools.length === 0 ? "" : `: ${neverCalled.tools.join(", ")}`
      }`,
      `operations ${count(neverCalled.operations.length)} of ${count(neverCalled.operationsKnown)}${
        operations.length === 0 ? "" : `: ${operations}`
      }${more > 0 ? `, and ${count(more)} more (--json lists all)` : ""}`,
    ]),
    ...row(11, "Where calls go", [where.join(", ") || "n/a"]),
    ...row(12, "By window role", [
      `Controller ${roleCount(report, "controller")}, product ${roleCount(report, "product")}, design ${roleCount(
        report,
        "design",
      )}, test ${roleCount(report, "test")}`,
    ]),
    ...row(13, "Requirement phase", [requirementText(report.requirements)]),
    ...row(14, "Quality", [
      `defects found after acceptance: ${defectsText(report.quality)}`,
      appliedText(report.quality),
    ]),
  ];
}

/**
 * 一个角色的调用数；其中有带了 pod 位置的行时（1.4.10 起），括号里按位置分开，余下的是没记位置的行。一行都没带
 * 位置时与之前逐字相同。
 */
function roleCount(report: UsageReport, role: keyof UsageReport["byRole"]): string {
  const total = report.byRole[role];
  const { primary, worktree } = report.byRolePlacement[role];
  if (primary + worktree === 0) return count(total);
  const rest = total - primary - worktree;
  const parts = [
    ...(primary === 0 ? [] : [`primary pod ${count(primary)}`]),
    ...(worktree === 0 ? [] : [`worktree pod ${count(worktree)}`]),
    ...(rest === 0 ? [] : [`placement not recorded ${count(rest)}`]),
  ];
  // 括号里用 ` / ` 分开，角色之间的 `, ` 才是折行的地方。
  return `${count(total)} (${parts.join(" / ")})`;
}

function requirementText(requirements: UsageReport["requirements"]): string {
  if (requirements.published === 0) return "no requirement published from a design window";
  return `${plural(requirements.published, "requirement")} published: first design call to the publish apply median ${formatSeconds(
    requirements.secondsMedian,
  )}; previews per publish median ${count(requirements.previewsMedian ?? 0)}`;
}

function gapCell(summary: UsageDemandRow["gapsTenMinutes"]): string {
  return summary.count === 0
    ? "none"
    : `${count(summary.count)}, ${formatSeconds(summary.seconds)} (${share(summary.share)})`;
}

function perDemandLines(rows: readonly UsageDemandRow[]): string[] {
  if (rows.length === 0) return [];
  const lines = [
    "",
    "Per Demand (numbered by first recorded call; elapsed is first to last recorded call)",
    `${"#".padStart(3)}  ${"state".padEnd(19)}${"calls".padStart(6)}${"Controller".padStart(12)}${"not ok".padStart(
      8,
    )}  ${"elapsed".padEnd(13)}${"gaps >= 10 min".padEnd(26)}gaps >= 1 h`,
  ];
  for (const entry of rows) {
    lines.push(
      `${String(entry.number).padStart(3)}  ${`${entry.state}${entry.quick ? " (quick)" : ""}`.padEnd(19)}${count(
        entry.calls,
      ).padStart(
        6,
      )}${count(entry.controllerCalls).padStart(12)}${count(entry.notOk).padStart(8)}  ${formatSeconds(
        entry.elapsedSeconds,
      ).padEnd(13)}${gapCell(entry.gapsTenMinutes).padEnd(26)}${gapCell(entry.gapsOneHour)}`,
    );
    const notes: string[] = [];
    if (entry.gaps.length > 0) {
      const listed = entry.gaps
        .slice(0, LISTED_GAPS)
        .map(
          (gap) =>
            `${formatSeconds(gap.seconds)} by ${gap.endedBy} ${gap.tool} (${GAP_KIND_LABELS[gap.kind]})`,
        );
      const more = entry.gaps.length - LISTED_GAPS;
      notes.push(
        `gaps by kind: ${kindsText(entry.gapsByKind)}`,
        `gaps ended: ${listed.join("; ")}${more > 0 ? `; and ${count(more)} shorter` : ""}`,
      );
    }
    if (entry.stops.count > 0) notes.push(`stops for the user: ${stopsText(entry.stops)}`);
    if (entry.parkedAsBlocked > 0) {
      notes.push(
        `questions parked for the user: ${parkedQuestionsText(entry.questionsParkedForUser)}`,
        `results parked as blocked: ${count(entry.parkedAsBlocked)}`,
      );
    }
    for (const note of notes) {
      lines.push(...wrap(note, LINE_WIDTH - 5).map((line) => `     ${line}`));
    }
  }
  return lines;
}

/** 总表与每个 Demand 一行的等待表。 */
export function renderUsageReport(report: UsageReport): string {
  const lines = headerLines(report);
  if (report.sources.calls > 0) {
    lines.push(
      "",
      ...demandLines(report),
      ...callLines(report),
      ...perDemandLines(report.perDemand),
    );
  }
  return `${lines.join("\n")}\n`;
}

/** 一个 Demand 的时间线：相对第一次调用的时刻、角色、工具、操作、结局与耗时；十分钟以上的空档单独一行。 */
export function renderUsageTimeline(timeline: UsageTimeline): string {
  const width = (pick: (entry: UsageTimeline["calls"][number]) => string, minimum: number) =>
    Math.max(minimum, ...timeline.calls.map((entry) => pick(entry).length)) + 2;
  const toolWidth = width((entry) => entry.tool, 4);
  const operationWidth = width((entry) => entry.operation ?? "-", 9);
  const outcomeWidth = width((entry) => entry.outcome, 7);
  const lines = [
    `Timeline of Demand ${timeline.demand} (${timeline.state}): ${plural(
      timeline.calls.length,
      "call",
    )} over ${formatSeconds(timeline.elapsedSeconds)}`,
    `${"offset".padStart(9)}  ${"role".padEnd(12)}${"tool".padEnd(toolWidth)}${"operation".padEnd(
      operationWidth,
    )}${"outcome".padEnd(outcomeWidth)}duration`,
  ];
  for (const entry of timeline.calls) {
    if (entry.gapSeconds >= 600) {
      lines.push(`${" ".repeat(11)}... ${formatSeconds(entry.gapSeconds)} without a call ...`);
    }
    lines.push(
      `${offset(entry.offsetSeconds).padStart(9)}  ${entry.role.padEnd(12)}${entry.tool.padEnd(toolWidth)}${(
        entry.operation ?? "-"
      ).padEnd(
        operationWidth,
      )}${entry.outcome.padEnd(outcomeWidth)}${formatMilliseconds(entry.milliseconds)}`,
    );
  }
  const others = Object.entries(timeline.otherCalls).sort(
    (left, right) => right[1] - left[1] || (left[0] < right[0] ? -1 : 1),
  );
  if (others.length > 0) {
    lines.push(
      `Calls without a Demand id recorded in this span (not attributed): ${counted(others)}`,
    );
  }
  return `${lines.join("\n")}\n`;
}

/**
 * 一个 Demand 的四个数，每个一行：停下等用户（次数与合计）、首个结果即接受的目标、评审时长的中位数、发布到
 * 归档。后三个来自归档；Demand 还开着时照实说，不打印零。停下的下一行是这个 Demand 搁置着等使用者回答的问题
 * （停下数的是升级），最后一行是质量护栏：它属于时间窗，不属于这一个 Demand，所以写明 `in this window`。
 */
export function renderUsageScoreboard(board: UsageScoreboard): string {
  const label = (text: string) => `  ${text.padEnd(32)}`;
  const { archive, archiveProblem } = board;
  // 归档在、却读不出（严格的读法拒绝了它，或账本打不开）不是"没有归档"：照实说读不出，再给出原因。
  const missing =
    board.state === "open"
      ? "not yet: the Demand is still open"
      : archiveProblem === null
        ? "n/a: the Ledger holds no archive of this Demand"
        : "n/a: the archive could not be read strictly";
  const reason =
    archive === null && archiveProblem !== null
      ? [`${label("why the archive was not read")}${archiveProblem}`]
      : [];
  return `${[
    `Scoreboard of Demand ${board.demand} (${board.state})`,
    `${label("stops for the user")}${stopsTotal(board.stops)}`,
    `${label("questions parked for the user")}${parkedQuestionsText(board.questionsParkedForUser)}`,
    `${label("accepted on their first result")}${
      archive === null
        ? missing
        : `${count(archive.firstPassAccepted)} of ${plural(archive.targetsWithResult, "target")}`
    }`,
    `${label("median review time")}${
      archive === null ? missing : formatSeconds(archive.reviewSecondsMedian)
    }`,
    `${label("publish to archive")}${archive === null ? missing : formatSeconds(archive.leadSeconds)}`,
    ...reason,
    `${label("defects found after acceptance")}${defectsText(board.quality, " in this window")}`,
  ].join("\n")}\n`;
}
