import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { type ArchiveOutcome, readLedgerOutcomes } from "./archive-outcome.js";
import { unreadableReason } from "./archive-reading.js";
import { loadArchiveRuntime } from "./archive-runtime.js";

/**
 * Wakeflow Tooling / Usage metrics：公共工具调用的本机用量记录的唯一读者（ADR-0034）。
 *
 * 公共 MCP 入口每次调用往 `.wakeflow-local/runtime/hosts/<host>/observations/usage/calls-<YYYY-MM>.jsonl`
 * 追加一行（`src/entrypoints/wakeflow-tool-usage-record.ts`）。这里把一个工作区里各宿主的这些文件读进来，
 * 与 Ledger 里的归档（Demand 的结局、打回、时长，本来就在归档里，不重复记录）合成一份报告。只读：不改
 * 工作区，不进制品。
 *
 * 输出里没有任何标识与路径。记录里的 Demand id 只用来把调用归到同一个 Demand，报告按它第一次出现的次序给
 * Demand 编号；工具名、取值、`code` 与 `reason` 先按记号的词法核对，对不上的字段当作没有，必填字段对不上的
 * 行算作读不出的行。文件可以被同一用户改写，所以读的一方不信它的内容。
 *
 * 本工具不引用 `src`：记录的格式、路径与下面的操作表是照着写入方抄的，由
 * `tests/tooling/metrics/usage-metrics.test.ts` 与写入方的清点测试钉住两边一致。归档（第 1、3、4、14 行与
 * `--scoreboard`）1.4.11 起经一份制品的运行时严格读出（`archive-outcome.ts`，登记 D17），与
 * `wf metrics demands` 同一个读法、同一套口径。
 */

/**
 * 每个工具记下的请求成员与取值，按写入方的次序：与 `TOOL_USAGE_OPERATIONS` 逐项相同（测试核对）。成员写成
 * `[键, 取值]` 的对而不是对象的键，因为其中一个键叫 `then`。
 */
type UsageOperationMembers = readonly (readonly [key: string, values: readonly string[]])[];

const MODES = ["preview", "apply", "recover"] as const;

export const USAGE_OPERATION_UNIVERSE: Readonly<Record<string, UsageOperationMembers>> = {
  wakeflow_maintain_workspace: [
    ["mode", MODES],
    [
      "action",
      ["fresh-initialize", "reconfigure", "reconcile", "detach-repository", "detach-workspace"],
    ],
  ],
  wakeflow_register_window_binding: [
    ["operation", ["inspect", "register", "replace", "relocate", "decommission", "release-claim"]],
    ["liveness", ["present"]],
  ],
  wakeflow_publish_requirement: [
    ["mode", MODES],
    ["action", ["publish", "activate", "withdraw"]],
    ["package.demandType", ["requirement", "bug", "supplement", "research"]],
  ],
  wakeflow_inspect_board: [["view", ["list", "package"]]],
  wakeflow_create_demand: [["mode", MODES]],
  wakeflow_quick_demand: [["mode", ["preview", "apply"]]],
  wakeflow_complete_demand: [["mode", MODES]],
  wakeflow_cancel_demand: [["mode", MODES]],
  wakeflow_continue_demand: [
    ["mode", MODES],
    ["action", ["continue", "record-decision"]],
    ["continuation.kind", ["optimization", "requirement-supplement", "verified-bug"]],
  ],
  wakeflow_record_evidence: [
    ["mode", MODES],
    [
      "selection.kind",
      ["hook-observation", "transcript", "test-output", "diff", "document", "link", "commit"],
    ],
  ],
  wakeflow_plan_target_task: [["taskPackage.workType", ["implementation", "test"]]],
  wakeflow_prepare_delivery: [],
  wakeflow_record_delivery_outcome: [
    ["attempt.status", ["sent", "failed-before-send", "unknown"]],
    ["resolution.disposition", ["accepted", "rejected-before-send"]],
  ],
  wakeflow_rearm_delivery: [],
  wakeflow_import_target_result: [["report.workType", ["implementation", "test"]]],
  wakeflow_inspect_target_result_review: [["detail", ["full", "summary"]]],
  wakeflow_record_implementation_review_decision: [
    ["decision", ["accept", "rework", "blocked", "escalate"]],
    ["then", ["plan", "complete"]],
    ["waitingOn.party", ["user", "condition"]],
  ],
  wakeflow_record_test_review_decision: [
    ["decision", ["accept", "request-another-attempt", "blocked", "escalate"]],
    ["waitingOn.party", ["user", "condition"]],
  ],
  wakeflow_pod: [
    ["mode", MODES],
    ["intent.kind", ["create", "close"]],
  ],
  wakeflow_status: [["detail", ["full", "summary"]]],
  wakeflow_verify: [],
};

/** 相对工作区根的两处位置，与 `src/kernel/layout.ts` 相同（测试核对）。 */
export const USAGE_HOSTS_ROOT = ".wakeflow-local/runtime/hosts";
export const USAGE_DIRECTORY_IN_HOST = "observations/usage";

const INCIDENTS_ROOT = ".wakeflow-local/runtime/incidents";
const ACTIVE_CURRENT_ROOT = ".wakeflow-active/current";
const MONTH_FILE_PATTERN = /^calls-\d{4}-\d{2}\.jsonl$/u;
const FILE_MAXIMUM_BYTES = 8 * 1024 * 1024;
const LINE_MAXIMUM_BYTES = 512;
const HOST_PATTERN = /^[a-z][a-z0-9-]{0,31}$/u;
const AT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u;
const TOOL_PATTERN = /^wakeflow_[a-z][a-z_]{0,63}$/u;
const TOKEN_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;
const TOKEN_MAXIMUM_LENGTH = 64;
const BARE_UUID_PATTERN = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/u;
const OPERATION_PAIR = "[A-Za-z][A-Za-z.]{0,39}=[a-z][a-z0-9-]{0,39}";
const OPERATION_PATTERN = new RegExp(`^${OPERATION_PAIR}(?:,${OPERATION_PAIR}){0,5}$`, "u");
const VERSION_PATTERN = /^[0-9A-Za-z][0-9A-Za-z.+-]{0,31}$/u;
const DEMAND_PATTERN =
  /^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
/** 1.4.12 从结果里抄的四样（ADR-0034 的 2026-12-07 补记），按写入方的词法认；对不上的当作没有。 */
const WINDOW_SLOT_PATTERN =
  /^(?:controller|design|test|product:repository_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(?:@worktree)?$/u;
const JUDGMENT_PATTERN = /^[a-z][a-z-]{0,39}\/[a-z][a-z-]{0,39}(?:\/[a-z][a-z-]{0,39})?$/u;
const NEXT_OWNERS: ReadonlySet<string> = new Set(["controller", "target", "test", "user", "none"]);
const COMMIT_PAIR_PATTERN =
  /^(recorded|alreadyRecorded|unobserved|blocked|failed|skipped)=([1-9][0-9]?)$/u;
const INCIDENT_FILE_PATTERN =
  /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{3})-incident_.+\.json$/u;

const ROLES = ["controller", "product", "design", "test"] as const;
type Role = (typeof ROLES)[number];
/** 认出的调用窗口所在 pod 的位置（1.4.10 起才记下，ADR-0034）。 */
const PLACEMENTS = ["primary", "worktree"] as const;
type Placement = (typeof PLACEMENTS)[number];

const FAILURE_CODES: ReadonlySet<string> = new Set(["io-failure", "unexpected"]);
const READ_TOOLS: ReadonlySet<string> = new Set([
  "status",
  "verify",
  "inspect_board",
  "inspect_target_result_review",
]);
const TEN_MINUTES = 600;
const ONE_HOUR = 3600;
const TOOL_PREFIX = "wakeflow_";
const REVIEW_DECISION_TOOLS: ReadonlySet<string> = new Set([
  "record_implementation_review_decision",
  "record_test_review_decision",
]);

/**
 * 一条读进来的调用。`demand` 只在本模块内部用来归并，从不进任何输出；`wf live check`（`tooling/live/round-facts.ts`）
 * 经 `readUsageFiles` 读同一份，也只用它的记号与时刻。
 */
export interface UsageCall {
  readonly at: number;
  readonly ms: number;
  readonly tool: string;
  readonly op: string | null;
  readonly ok: boolean;
  readonly status: string | null;
  readonly code: string | null;
  readonly reason: string | null;
  readonly demand: string | null;
  readonly role: Role;
  /** 行里没有（1.4.10 之前的写入方，或服务进程认不出调用窗口）为 null。 */
  readonly pod: Placement | null;
  /**
   * 1.4.12 起从结果里抄的：窗口 inspect 查看的配置槽（角色，产品窗口加 `:` 与仓库在配置里的键，工作树 pod 带
   * `@worktree`）与判断（`condition/action[/reason]`），结果显示的 `next` 前沿与责任方，导入记提交证据的计数（只有
   * 不为零的）。行里没有（更早的写入方、失败的调用、不带它的结果）为 null。
   */
  readonly window: string | null;
  readonly judgment: string | null;
  readonly next: string | null;
  readonly nextOwner: string | null;
  readonly commits: Readonly<Record<string, number>> | null;
  readonly version: string | null;
  readonly host: string;
}

export interface UsageFiles {
  readonly calls: readonly UsageCall[];
  readonly dropped: number;
  readonly unreadableLines: number;
  readonly monthFiles: number;
  readonly fullMonthFiles: number;
}

export interface UsageRequest {
  /** 工作区根（绝对路径）。 */
  readonly workspace: string;
  readonly since: string | null;
  readonly until: string | null;
  /** 要打印时间线的 Demand：编号，或 `latest`（最后出现的那个）；不要为 null。 */
  readonly timeline: number | "latest" | null;
  /** 要给出四个数的 Demand，取法同 `timeline`；不要为 null。 */
  readonly scoreboard: number | "latest" | null;
  /** 读归档用的制品（与 `wf metrics demands` 的 `--candidate` 相同）。 */
  readonly artifact: string;
}

/** 读进来的归档结局：严格读不出的归档带原因（Demand 到原因）；账本打不开时给出原因。 */
export interface UsageArchives {
  readonly byDemand: ReadonlyMap<string, ArchiveOutcome>;
  readonly unreadable: ReadonlyMap<string, string>;
  readonly problem: string | null;
}

export interface UsageDistribution {
  readonly median: number | null;
  readonly p90: number | null;
}

/**
 * 十分钟以上的空档是什么，只从前后的记录判断：结束它的是非 Controller 窗口的结果导入，而且之前记下的投递
 * 结局还有没被导入回答的（`target-working`）；它落在一次升级等用户回答之内（`waiting-for-user`）；其余（`other`）。
 * 按这个次序取第一个对得上的。
 */
export type UsageGapKind = "target-working" | "waiting-for-user" | "other";

export interface UsageGap {
  readonly seconds: number;
  /** 结束这段空档的那次调用是谁发的、是哪个工具。 */
  readonly endedBy: Role;
  readonly tool: string;
  readonly kind: UsageGapKind;
}

export interface UsageGapTotal {
  readonly count: number;
  readonly seconds: number;
}

/**
 * 停下来等用户：从一次 `escalate` 的评审决定到它的回答（见 `stopsOf`）。`count` 含时间窗里没有结束的
 * （`open`）；时长只合计结束了的。
 */
export interface UsageStops {
  readonly count: number;
  readonly open: number;
  readonly seconds: number;
  readonly longestSeconds: number | null;
}

/**
 * 搁置着等使用者回答的问题：新写下的成功评审决定里 `decision=blocked,waitingOn.party=user` 的个数（1.4.8 起
 * 记下）。范围里没有一行出自 1.4.8 起的写入方时 `count` 为 null（"not recorded before 1.4.8"），不印零。
 */
export interface UsageParkedQuestions {
  readonly count: number | null;
  /** 写于 1.4.8 之前的 blocked 决定：没有记下在等谁，`count` 因此只是下限。 */
  readonly unclassified: number;
}

/**
 * 质量护栏：归档之后查实的缺陷，即以 `verified-bug` 重开的 Demand 加类型为 `bug` 的新需求（两者都是 1.4.8 起
 * 才记下的请求成员）。时间窗里没有一行出自 1.4.8 起的写入方时三个数都是 null，不印零；有些应用写于这之前、
 * 没带这个成员时，数到的只是下限，`…NotRecorded` 给出那些行有几条。
 */
export interface UsageQuality {
  /** 时间窗里终态是完成、严格读得出的归档数（同第 1 行）。 */
  readonly completedDemands: number;
  /**
   * 不在 `completedDemands` 里的归档：账本里严格读不出的归档数（它们的终态与时刻都不知道，不说它们在不在时间窗
   * 里）；账本打不开时为 null。
   */
  readonly archivesNotRead: number | null;
  /** 新写下的成功应用的续接（`continue_demand mode=apply,action=continue`）。 */
  readonly continuations: Readonly<{
    applied: number;
    verifiedBug: number | null;
    kindNotRecorded: number;
  }>;
  /** 新写下的成功应用的发布（`publish_requirement mode=apply,action=publish`）。 */
  readonly publications: Readonly<{ applied: number; bug: number | null; typeNotRecorded: number }>;
  /** `verifiedBug + bug`；任一为 null 时为 null。 */
  readonly defectsAfterAcceptance: number | null;
}

/** 需求阶段的一段：一串 design 角色的调用，以一次成功的发布 apply 结束。 */
export interface UsageRequirementRun {
  /** 这一串里第一次调用返回到发布 apply 返回的秒数。 */
  readonly seconds: number;
  /** 其中 `publish_requirement mode=preview` 的次数（结局不论）。 */
  readonly previews: number;
}

export interface UsageDemandRow {
  /** 按第一次出现的次序编的号；不是任何标识。 */
  readonly number: number;
  /** `archive unreadable`：账本里有这个 Demand 的归档，严格的读法读不出（原因见 `--scoreboard`）。 */
  readonly state:
    | "archived completed"
    | "archived cancelled"
    | "archive unreadable"
    | "open"
    | "unknown";
  readonly quick: boolean;
  readonly calls: number;
  readonly controllerCalls: number;
  readonly notOk: number;
  readonly elapsedSeconds: number;
  readonly gapsTenMinutes: Readonly<{ count: number; seconds: number; share: number | null }>;
  readonly gapsOneHour: Readonly<{ count: number; seconds: number; share: number | null }>;
  /** 十分钟以上的空档，长的在前。 */
  readonly gaps: readonly Readonly<UsageGap>[];
  /** 同一批空档按种类合计。 */
  readonly gapsByKind: Readonly<Record<UsageGapKind, Readonly<UsageGapTotal>>>;
  readonly stops: Readonly<UsageStops>;
  /** 其中搁置着等使用者回答的问题（1.4.8 起记下）。 */
  readonly questionsParkedForUser: Readonly<UsageParkedQuestions>;
  /** 以 `blocked` 搁下的结果：新写下的成功评审决定里 `decision=blocked` 的个数。不是停下，没有时长。 */
  readonly parkedAsBlocked: number;
}

/**
 * 一个 Demand 的四个数：停下等用户、首个结果即接受、评审时长的中位数、发布到归档。停下旁边给出搁置着等使用者
 * 回答的问题，最后是时间窗的质量护栏（不属于这一个 Demand：发布的需求不带 Demand id）。
 */
export interface UsageScoreboard {
  readonly demand: number;
  readonly state: UsageDemandRow["state"];
  readonly stops: Readonly<UsageStops>;
  readonly questionsParkedForUser: Readonly<UsageParkedQuestions>;
  /**
   * 归档读不出时的原因：这个 Demand 的归档被严格的读法拒绝（与 `wf metrics demands` 印的同一个原因），或账本
   * 打不开；否则为 null。
   */
  readonly archiveProblem: string | null;
  /** 后三个数来自这个 Demand 的归档；还没有归档（开着，或 Ledger 里没有）或读不出为 null。 */
  readonly archive: Readonly<{
    /** 接受的那份结果就是第一份结果的目标数，与有结果的目标数（"一次通过"，登记 D17）。 */
    firstPassAccepted: number;
    targetsWithResult: number;
    reviewSecondsMedian: number | null;
    leadSeconds: number | null;
  }> | null;
  readonly quality: Readonly<UsageQuality>;
}

export interface UsageTimelineEntry {
  readonly offsetSeconds: number;
  /** 这次调用之前没有调用的秒数（上一次返回到这一次开始）。 */
  readonly gapSeconds: number;
  readonly role: Role;
  readonly tool: string;
  readonly operation: string | null;
  readonly outcome: string;
  readonly milliseconds: number;
}

export interface UsageTimeline {
  readonly demand: number;
  readonly state: UsageDemandRow["state"];
  readonly elapsedSeconds: number;
  readonly calls: readonly Readonly<UsageTimelineEntry>[];
  /** 同一段时间里没有带 Demand id 的调用，按工具计数：归不到任何一个 Demand。 */
  readonly otherCalls: Readonly<Record<string, number>>;
}

export interface UsageReport {
  readonly kind: "WakeflowUsageReport";
  readonly schemaVersion: 1;
  readonly status: "passed" | "failed";
  readonly window: Readonly<{
    since: string | null;
    until: string | null;
    firstDay: string | null;
    lastDay: string | null;
    activeDays: number;
  }>;
  readonly sources: Readonly<{
    calls: number;
    dropped: number;
    unreadableLines: number;
    monthFiles: number;
    fullMonthFiles: number;
    archives: number;
    /** 严格读不出的归档数；账本打不开时 `ledgerProblem` 是原因。 */
    archivesUnreadable: number;
    ledgerProblem: string | null;
    incidents: number;
    hosts: Readonly<Record<string, number>>;
    versions: Readonly<Record<string, number>>;
  }>;
  readonly demands: Readonly<{
    recorded: number;
    quick: number;
    open: number;
    archived: number;
    completed: number;
    cancelled: number;
    targets: Readonly<{ implementation: number; test: number }>;
  }>;
  readonly callsPerDemand: Readonly<{
    allWindows: UsageDistribution;
    controller: UsageDistribution;
    quick: UsageDistribution;
    readOnlyShare: number | null;
    withoutDemand: number;
  }>;
  readonly sentBack: Readonly<{
    decisions: number;
    sentBack: number;
    byDecision: Readonly<Record<string, number>>;
    /** 有结果的目标数，与其中接受的那份结果就是第一份结果的（"一次通过"）。 */
    targetsWithResult: number;
    firstPassAccepted: number;
    /** 旧的数，照它的意思印出：有过决定的目标数，与其中第一个决定就是 accept 的。 */
    decidedTargets: number;
    firstDecisionAccept: number;
  }>;
  readonly time: Readonly<{
    leadSeconds: UsageDistribution;
    targetWorkSecondsMedian: number | null;
    reviewSecondsMedian: number | null;
  }>;
  readonly waiting: Readonly<{
    demands: number;
    medianShareTenMinutes: number | null;
    medianShareOneHour: number | null;
    /** 各 Demand 十分钟以上的空档按种类合在一起。 */
    byKind: Readonly<Record<UsageGapKind, Readonly<UsageGapTotal>>>;
    /** 各 Demand 的停下合在一起；`demands` 是有过停下的 Demand 数。 */
    stops: Readonly<UsageStops & { demands: number }>;
    /** 时间窗里搁置着等使用者回答的问题：停下数的是升级，这里数的是搁置。 */
    questionsParkedForUser: Readonly<UsageParkedQuestions>;
    /** 各 Demand 以 `blocked` 搁下的结果数之和。 */
    parkedAsBlocked: number;
  }>;
  readonly duration: Readonly<{
    medianMs: number | null;
    p90Ms: number | null;
    p99Ms: number | null;
    slowest: readonly Readonly<{ tool: string; p90Ms: number; calls: number }>[];
  }>;
  readonly notOk: Readonly<{
    calls: number;
    refusals: readonly Readonly<{ code: string; reason: string; count: number }>[];
    invalidRequests: readonly Readonly<{ reason: string; count: number }>[];
    failures: readonly Readonly<{ code: string; count: number }>[];
  }>;
  readonly afterRefusal: Readonly<{ followedBySuccess: number; notFollowed: number }>;
  readonly recovery: Readonly<{
    recoverCalls: Readonly<Record<string, number>>;
    rearm: number;
    idempotentReplays: number;
    continued: number;
    previews: number;
    blockedPreviews: number;
  }>;
  readonly neverCalled: Readonly<{
    tools: readonly string[];
    toolsKnown: number;
    operations: readonly string[];
    operationsKnown: number;
  }>;
  readonly whereCallsGo: readonly Readonly<{ tool: string; calls: number }>[];
  readonly byRole: Readonly<Record<Role, number>>;
  /**
   * 同一批调用按调用窗口所在 pod 的位置再分（第 12 行、清单 A6）：只数带了 `pod` 的行；每个角色余下的是没记位置的
   * 行（1.4.10 之前的写入方，或服务进程认不出调用窗口）。
   */
  readonly byRolePlacement: Readonly<Record<Role, Readonly<Record<Placement, number>>>>;
  /** 需求阶段（没有 Demand id）：每次发布一段。 */
  readonly requirements: Readonly<{
    published: number;
    secondsMedian: number | null;
    previewsMedian: number | null;
    runs: readonly Readonly<UsageRequirementRun>[];
  }>;
  /** 质量护栏：归档之后查实的缺陷（第 14 行）。 */
  readonly quality: Readonly<UsageQuality>;
  readonly perDemand: readonly Readonly<UsageDemandRow>[];
  readonly timeline: Readonly<UsageTimeline> | null;
  readonly scoreboard: Readonly<UsageScoreboard> | null;
  /** `--timeline` 或 `--scoreboard` 点名的 Demand 没有记录时的说明；否则为 null。 */
  readonly problem: string | null;
}

type JsonRecord = Readonly<Record<string, unknown>>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function token(value: unknown, pattern: RegExp): string | null {
  return typeof value === "string" && pattern.test(value) ? value : null;
}

/** 状态、`code` 与 `reason` 这类短记号：合记号的词法，而且里面没有一段 UUID（那是标识的形状）。 */
function plainToken(value: unknown): string | null {
  const admitted = token(value, TOKEN_PATTERN);
  if (admitted === null || admitted.length > TOKEN_MAXIMUM_LENGTH) return null;
  return BARE_UUID_PATTERN.test(admitted) ? null : admitted;
}

function roleOf(value: unknown): Role {
  return ROLES.find((role) => role === value) ?? "controller";
}

function placementOf(value: unknown): Placement | null {
  return PLACEMENTS.find((placement) => placement === value) ?? null;
}

/** `键=个数` 以逗号相连的提交计数；一对对不上、或一个键出现两次，整项当作没有。 */
function commitCountsOf(value: unknown): Readonly<Record<string, number>> | null {
  if (typeof value !== "string") return null;
  const counts: Record<string, number> = {};
  for (const pair of value.split(",")) {
    const match = COMMIT_PAIR_PATTERN.exec(pair);
    const key = match?.[1];
    if (match === null || key === undefined || Object.hasOwn(counts, key)) return null;
    counts[key] = Number(match[2]);
  }
  return counts;
}

/** 一行记录；必填字段（版本、时刻、耗时、工具、成败）有一个对不上就是读不出的行。 */
function parseCall(line: string, host: string): { call: UsageCall; dropped: number } | null {
  let entry: unknown;
  try {
    entry = JSON.parse(line);
  } catch {
    return null;
  }
  if (!isRecord(entry) || entry.v !== 1) return null;
  const at = typeof entry.at === "string" && AT_PATTERN.test(entry.at) ? Date.parse(entry.at) : NaN;
  const tool = token(entry.tool, TOOL_PATTERN);
  const ms = entry.ms;
  if (Number.isNaN(at) || tool === null || typeof entry.ok !== "boolean") return null;
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) return null;
  const dropped = entry.dropped;
  return {
    call: {
      at,
      ms,
      tool: tool.slice(TOOL_PREFIX.length),
      op: token(entry.op, OPERATION_PATTERN),
      ok: entry.ok,
      status: plainToken(entry.status),
      code: plainToken(entry.code),
      reason: plainToken(entry.reason),
      demand: token(entry.demand, DEMAND_PATTERN),
      role: roleOf(entry.role),
      pod: placementOf(entry.pod),
      window: token(entry.window, WINDOW_SLOT_PATTERN),
      judgment: token(entry.judgment, JUDGMENT_PATTERN),
      next: plainToken(entry.next),
      nextOwner:
        typeof entry.nextOwner === "string" && NEXT_OWNERS.has(entry.nextOwner)
          ? entry.nextOwner
          : null,
      commits: commitCountsOf(entry.commits),
      version: token(entry.version, VERSION_PATTERN),
      host,
    },
    dropped:
      typeof dropped === "number" && Number.isSafeInteger(dropped) && dropped > 0 ? dropped : 0,
  };
}

function directoryNames(directory: string): readonly string[] {
  try {
    return readdirSync(directory).sort();
  } catch {
    return [];
  }
}

/** 一个宿主的月文件（普通文件，不跟随符号链接）。 */
function monthFilesOf(directory: string): readonly string[] {
  return directoryNames(directory)
    .filter((name) => MONTH_FILE_PATTERN.test(name))
    .map((name) => path.join(directory, name))
    .filter((file) => lstatSync(file).isFile());
}

/** 用量记录唯一的读法：一个工作区每个宿主的月文件，按时刻排序。 */
export function readUsageFiles(workspace: string): UsageFiles {
  const calls: UsageCall[] = [];
  let dropped = 0;
  let unreadableLines = 0;
  let monthFiles = 0;
  let fullMonthFiles = 0;
  const hostsRoot = path.join(workspace, ...USAGE_HOSTS_ROOT.split("/"));
  for (const host of directoryNames(hostsRoot).filter((name) => HOST_PATTERN.test(name))) {
    const directory = path.join(hostsRoot, host, ...USAGE_DIRECTORY_IN_HOST.split("/"));
    for (const file of monthFilesOf(directory)) {
      const text = readFileSync(file, "utf8");
      monthFiles += 1;
      if (Buffer.byteLength(text, "utf8") > FILE_MAXIMUM_BYTES - LINE_MAXIMUM_BYTES) {
        fullMonthFiles += 1;
      }
      // 最后一个换行之后还有内容，就是写到一半的一行：与别的坏行一样跳过并计数。
      for (const line of text.split("\n")) {
        if (line.length === 0) continue;
        const parsed = parseCall(line, host);
        if (parsed === null) unreadableLines += 1;
        else {
          calls.push(parsed.call);
          dropped += parsed.dropped;
        }
      }
    }
  }
  calls.sort((left, right) => left.at - right.at);
  return { calls, dropped, unreadableLines, monthFiles, fullMonthFiles };
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] ?? 0;
  return sorted.length % 2 === 1 ? upper : ((sorted[middle - 1] ?? 0) + upper) / 2;
}

/** 最近秩的分位数：排好序之后第 ⌈p·n⌉ 个。 */
function percentile(values: readonly number[], share: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.max(0, Math.ceil(share * sorted.length) - 1)] ?? null;
}

function distribution(values: readonly number[]): UsageDistribution {
  return { median: median(values), p90: percentile(values, 0.9) };
}

function countBy<Item>(
  items: readonly Item[],
  keyOf: (item: Item) => string,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) {
    const key = keyOf(item);
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

/** 计数从大到小，相同的按名字。 */
function ranked(counts: Readonly<Record<string, number>>): readonly (readonly [string, number])[] {
  return Object.entries(counts).sort(
    (left, right) => right[1] - left[1] || (left[0] < right[0] ? -1 : 1),
  );
}

function operationPairs(call: UsageCall): readonly string[] {
  return call.op === null ? [] : call.op.split(",");
}

function isReadOnly(call: UsageCall): boolean {
  const pairs = operationPairs(call);
  return (
    READ_TOOLS.has(call.tool) ||
    pairs.includes("mode=preview") ||
    pairs.includes("operation=inspect")
  );
}

/** 配置里的 Ledger 根（相对工作区根）；配置读不出时为 null。 */
function ledgerRootOf(workspace: string): string | null {
  try {
    const config: unknown = JSON.parse(
      readFileSync(path.join(workspace, "wakeflow.config.json"), "utf8"),
    );
    const storage = isRecord(config) ? config.storage : undefined;
    const ledgerRoot = isRecord(storage) ? storage.ledgerRoot : undefined;
    return typeof ledgerRoot === "string" ? path.resolve(workspace, ledgerRoot) : null;
  } catch {
    return null;
  }
}

const NO_ARCHIVES: UsageArchives = Object.freeze({
  byDemand: new Map(),
  unreadable: new Map(),
  problem: null,
});

/**
 * Ledger 里每个 Demand 最新的那个归档修订，经 `artifact` 的运行时严格读出。没有 Ledger（配置读不出、目录不在）
 * 时不加载运行时，是空的；账本打不开时给出原因，报告照常给出。
 */
async function readArchives(workspace: string, artifact: string): Promise<UsageArchives> {
  const ledger = ledgerRootOf(workspace);
  if (ledger === null || !existsSync(path.join(ledger, "archives"))) return NO_ARCHIVES;
  const runtime = await loadArchiveRuntime(artifact);
  try {
    const outcomes = await readLedgerOutcomes(runtime, ledger);
    return { byDemand: outcomes.byDemand, unreadable: outcomes.unreadable, problem: null };
  } catch (error: unknown) {
    return { byDemand: new Map(), unreadable: new Map(), problem: unreadableReason(error) };
  }
}

interface TimeWindow {
  readonly since: number | null;
  readonly until: number | null;
}

function inWindow(at: number | null, window: TimeWindow): boolean {
  if (at === null || Number.isNaN(at)) return window.since === null && window.until === null;
  if (window.since !== null && at < window.since) return false;
  return window.until === null || at <= window.until;
}

function countIncidents(workspace: string, window: TimeWindow): number {
  let count = 0;
  for (const name of directoryNames(path.join(workspace, ...INCIDENTS_ROOT.split("/")))) {
    const match = INCIDENT_FILE_PATTERN.exec(name);
    if (match === null) continue;
    const [, year, month, day, hour, minute, second, milli] = match;
    const at = Date.parse(`${year}-${month}-${day}T${hour}:${minute}:${second}.${milli}Z`);
    if (inWindow(at, window)) count += 1;
  }
  return count;
}

function openDemands(workspace: string): ReadonlySet<string> {
  return new Set(
    directoryNames(path.join(workspace, ...ACTIVE_CURRENT_ROOT.split("/"))).filter((name) =>
      DEMAND_PATTERN.test(name),
    ),
  );
}

function hasPair(call: UsageCall, pair: string): boolean {
  return operationPairs(call).includes(pair);
}

/** 一次调用开始的时刻：返回的时刻减去耗时。 */
function startOf(call: UsageCall): number {
  return call.at - call.ms;
}

/** 新写下的一次成功：幂等重放不算。 */
function isFresh(call: UsageCall): boolean {
  return call.ok && call.status !== "idempotent";
}

/** 成功应用的取消（结果是变更本身，没有顶层 `status`）：等待随 Demand 一起结束。 */
function isCancelled(call: UsageCall): boolean {
  return (
    call.tool === "cancel_demand" && call.ok && hasPair(call, "mode=apply") && call.status === null
  );
}

/**
 * 有一个升级在等用户时，服务端对整个 Demand 仍以 `awaiting-decision` 拒绝的只剩测试目标的规划与完成（1.4.12 批
 * N2 起，实现目标的规划、投递准备与重发只在沾着被升级的目标时被拒）；它们成功了，就证明当时没有升级在等。测试
 * 评审的 `escalate` 认定为产品缺陷时正是这样：它在同一次提交里授权返工，不问用户，到下一次测试规划或完成才被认出。
 * 记录里没有分类，只能事后这样分辨。
 */
function provesNoPendingEscalation(call: UsageCall): boolean {
  if (!call.ok) return false;
  switch (call.tool) {
    case "plan_target_task":
      return call.status === "committed" && hasPair(call, "taskPackage.workType=test");
    case "complete_demand":
      return hasPair(call, "mode=apply") && call.status === null;
    default:
      return false;
  }
}

/** 1.4.8 起操作表多记的三个成员。 */
const MEMBERS_SINCE_1_4_8 = ["waitingOn.party", "continuation.kind", "package.demandType"] as const;
const VERSION_TRIPLE = /^(\d+)\.(\d+)\.(\d+)/u;

/** 一行里这个成员的取值；没有为 null。 */
function pairValue(call: UsageCall, key: string): string | null {
  const pair = operationPairs(call).find((entry) => entry.startsWith(`${key}=`));
  return pair === undefined ? null : pair.slice(key.length + 1);
}

/**
 * 这一行出自记这三个成员的写入方：它带着其中一个，或者写它的制品版本是 1.4.8 或更晚。更早的行没有它们，
 * 读的一方不从"没有"推断任何取值。
 */
function writtenSince148(call: UsageCall): boolean {
  if (MEMBERS_SINCE_1_4_8.some((key) => pairValue(call, key) !== null)) return true;
  const match = call.version === null ? null : VERSION_TRIPLE.exec(call.version);
  if (match === null) return false;
  const [major = 0, minor = 0, patch = 0] = match.slice(1).map(Number);
  if (major !== 1) return major > 1;
  return minor !== 4 ? minor > 4 : patch >= 8;
}

/** 搁置着等使用者回答的问题；写于 1.4.8 之前的 blocked 决定分不出在等谁，单独计数。 */
function parkedQuestionsOf(calls: readonly UsageCall[]): UsageParkedQuestions {
  const blocked = calls.filter((call) => isReviewDecision(call, "blocked"));
  return {
    count: calls.some(writtenSince148)
      ? blocked.filter((call) => pairValue(call, "waitingOn.party") === "user").length
      : null,
    unclassified: blocked.filter((call) => !writtenSince148(call)).length,
  };
}

/** 成功应用的续接（结果是变更本身，没有顶层 `status`）：从归档重开一个完成的 Demand。 */
function isContinued(call: UsageCall): boolean {
  return (
    call.tool === "continue_demand" &&
    call.ok &&
    hasPair(call, "mode=apply") &&
    hasPair(call, "action=continue") &&
    call.status === null
  );
}

/**
 * 质量护栏。续接与发布的应用在 1.4.8 起的写入方那里一定带种类与类型（请求 Schema 要求它们），所以这样的一行
 * 没带就是写于这之前；`mode=recover` 的请求只带操作 id，经恢复才完成的应用不在这里（第 9 行数得到它们）。
 */
function qualityOf(
  calls: readonly UsageCall[],
  completedDemands: number,
  ledgerArchives: UsageArchives,
): UsageQuality {
  const recorded = calls.some(writtenSince148);
  const continuations = calls.filter(isContinued);
  const publications = calls.filter(isPublished);
  const kinds = continuations.map((call) => pairValue(call, "continuation.kind"));
  const types = publications.map((call) => pairValue(call, "package.demandType"));
  const verifiedBug = recorded ? kinds.filter((kind) => kind === "verified-bug").length : null;
  const bug = recorded ? types.filter((type) => type === "bug").length : null;
  return {
    completedDemands,
    archivesNotRead: ledgerArchives.problem === null ? ledgerArchives.unreadable.size : null,
    continuations: {
      applied: continuations.length,
      verifiedBug,
      kindNotRecorded: kinds.filter((kind) => kind === null).length,
    },
    publications: {
      applied: publications.length,
      bug,
      typeNotRecorded: types.filter((type) => type === null).length,
    },
    defectsAfterAcceptance: verifiedBug === null || bug === null ? null : verifiedBug + bug,
  };
}

/** 一次停下：开始与结束（毫秒）；时间窗里没有结束的 `to` 为 null。 */
interface StopSpan {
  readonly from: number;
  readonly to: number | null;
}

/** 新写下的一份成功评审决定，带着这个取值。 */
function isReviewDecision(call: UsageCall, decision: string): boolean {
  return (
    REVIEW_DECISION_TOOLS.has(call.tool) && isFresh(call) && hasPair(call, `decision=${decision}`)
  );
}

/**
 * 一个 Demand 停下来等用户的各段：从一次新写下的 `decision=escalate` 评审决定开始，到这个 Demand 之后第一次
 * `continue_demand action=record-decision`（预览或应用，结局不论）或成功应用的取消为止（那次调用开始的时刻）。
 * 之前先出现 `provesNoPendingEscalation` 的一次，这次升级就没有问用户，不算停下。同一时刻至多一个升级在等
 * （服务端的规则：等着的时候第二次升级被拒），所以一次新写下的升级也证明前一次没有问用户，停下从它算起。
 *
 * `blocked` 不是停下：Controller 把这份结果搁下，接着做别的目标，没有人在等；它在同一个评审工具上以
 * `condition-cleared` 续审，而记录里没有结果标识，分不出哪一份决定是它的续审。它只计数（`parkedAsBlocked`）。
 */
function stopsOf(calls: readonly UsageCall[]): readonly StopSpan[] {
  const spans: StopSpan[] = [];
  let escalation: number | null = null;
  for (const call of calls) {
    if (escalation !== null) {
      const answered = call.tool === "continue_demand" && hasPair(call, "action=record-decision");
      if (answered || isCancelled(call)) {
        spans.push({ from: escalation, to: startOf(call) });
        escalation = null;
      } else if (provesNoPendingEscalation(call)) {
        escalation = null;
      }
    }
    if (isReviewDecision(call, "escalate")) escalation = call.at;
  }
  if (escalation !== null) spans.push({ from: escalation, to: null });
  return spans;
}

function secondsOf(span: StopSpan): number | null {
  return span.to === null ? null : Math.max(0, Math.round((span.to - span.from) / 1000));
}

function stopSummary(spans: readonly StopSpan[]): UsageStops {
  const ended = spans.flatMap((span) => {
    const seconds = secondsOf(span);
    return seconds === null ? [] : [seconds];
  });
  return {
    count: spans.length,
    open: spans.length - ended.length,
    seconds: ended.reduce((sum, seconds) => sum + seconds, 0),
    longestSeconds: ended.length === 0 ? null : Math.max(...ended),
  };
}

/**
 * 一次调用让"记下了结局、还没有导入回答"的投递数怎么变。结局计数，几个目标并行时各有各的；明说发送前就
 * 失败或被拒的结局不算。经助手结局文件记下的结局没有 `op`，照样算。
 */
function deliveryChange(call: UsageCall): number {
  if (!isFresh(call)) return 0;
  if (call.tool === "import_target_result") return -1;
  if (call.tool !== "record_delivery_outcome") return 0;
  const notSent =
    hasPair(call, "attempt.status=failed-before-send") ||
    hasPair(call, "resolution.disposition=rejected-before-send");
  return notSent ? 0 : 1;
}

function gapKindOf(
  previous: UsageCall,
  next: UsageCall,
  unanswered: number,
  stops: readonly StopSpan[],
): UsageGapKind {
  if (next.tool === "import_target_result" && next.role !== "controller" && unanswered > 0) {
    return "target-working";
  }
  const from = previous.at;
  const to = startOf(next);
  const inside = stops.some((stop) => stop.from <= from && (stop.to === null || to <= stop.to));
  return inside ? "waiting-for-user" : "other";
}

/** 一个 Demand 的空档：上一次调用返回到下一次调用开始；十分钟以上的才列出。 */
function gapsOf(calls: readonly UsageCall[], stops: readonly StopSpan[]): readonly UsageGap[] {
  const gaps: UsageGap[] = [];
  let unanswered = 0;
  calls.forEach((call, index) => {
    const previous = calls[index - 1];
    const seconds = gapBefore(calls, index);
    if (previous !== undefined && seconds >= TEN_MINUTES) {
      gaps.push({
        seconds,
        endedBy: call.role,
        tool: call.tool,
        kind: gapKindOf(previous, call, unanswered, stops),
      });
    }
    unanswered = Math.max(0, unanswered + deliveryChange(call));
  });
  return gaps.sort((left, right) => right.seconds - left.seconds);
}

function gapBefore(calls: readonly UsageCall[], index: number): number {
  const previous = calls[index - 1];
  const next = calls[index];
  if (previous === undefined || next === undefined) return 0;
  return Math.max(0, Math.round((startOf(next) - previous.at) / 1000));
}

function gapSummary(gaps: readonly UsageGap[], minimum: number, elapsed: number) {
  const chosen = gaps.filter((gap) => gap.seconds >= minimum);
  const seconds = chosen.reduce((sum, gap) => sum + gap.seconds, 0);
  return { count: chosen.length, seconds, share: elapsed > 0 ? seconds / elapsed : null };
}

function byGapKind(
  total: (kind: UsageGapKind) => UsageGapTotal,
): Readonly<Record<UsageGapKind, UsageGapTotal>> {
  return {
    "target-working": total("target-working"),
    "waiting-for-user": total("waiting-for-user"),
    other: total("other"),
  };
}

function gapsByKind(
  gaps: readonly Readonly<UsageGap>[],
): Readonly<Record<UsageGapKind, UsageGapTotal>> {
  return byGapKind((kind) => {
    const chosen = gaps.filter((gap) => gap.kind === kind);
    return { count: chosen.length, seconds: chosen.reduce((sum, gap) => sum + gap.seconds, 0) };
  });
}

function stateOf(
  demand: string,
  ledgerArchives: UsageArchives,
  open: ReadonlySet<string>,
): UsageDemandRow["state"] {
  const terminal = ledgerArchives.byDemand.get(demand)?.terminal ?? null;
  if (terminal !== null) return `archived ${terminal}`;
  if (ledgerArchives.unreadable.has(demand)) return "archive unreadable";
  return open.has(demand) ? "open" : "unknown";
}

function elapsedSecondsOf(calls: readonly UsageCall[]): number {
  const first = calls[0];
  const last = calls.at(-1);
  return first === undefined || last === undefined ? 0 : Math.round((last.at - first.at) / 1000);
}

function demandRow(
  number: number,
  demand: string,
  calls: readonly UsageCall[],
  ledgerArchives: UsageArchives,
  open: ReadonlySet<string>,
): UsageDemandRow {
  const elapsedSeconds = elapsedSecondsOf(calls);
  const stops = stopsOf(calls);
  const gaps = gapsOf(calls, stops);
  return {
    number,
    state: stateOf(demand, ledgerArchives, open),
    quick: calls.some((call) => call.tool === "quick_demand"),
    calls: calls.length,
    controllerCalls: calls.filter((call) => call.role === "controller").length,
    notOk: calls.filter((call) => !call.ok).length,
    elapsedSeconds,
    gapsTenMinutes: gapSummary(gaps, TEN_MINUTES, elapsedSeconds),
    gapsOneHour: gapSummary(gaps, ONE_HOUR, elapsedSeconds),
    gaps,
    gapsByKind: gapsByKind(gaps),
    stops: stopSummary(stops),
    questionsParkedForUser: parkedQuestionsOf(calls),
    parkedAsBlocked: calls.filter((call) => isReviewDecision(call, "blocked")).length,
  };
}

/**
 * 各 Demand 的空档、停下与搁下的结果合在一起：第 5 行。搁置着等使用者的问题按时间窗的全部调用数（评审决定都带
 * Demand id，所以与逐个 Demand 相加是同一批决定），"写于 1.4.8 之前"也按整个时间窗判断。
 */
function waitingTotals(rows: readonly UsageDemandRow[], calls: readonly UsageCall[]) {
  const byKind = byGapKind((kind) => ({
    count: rows.reduce((sum, row) => sum + row.gapsByKind[kind].count, 0),
    seconds: rows.reduce((sum, row) => sum + row.gapsByKind[kind].seconds, 0),
  }));
  const stopped = rows.filter((row) => row.stops.count > 0);
  const longest = stopped.flatMap((row) =>
    row.stops.longestSeconds === null ? [] : [row.stops.longestSeconds],
  );
  return {
    byKind,
    stops: {
      demands: stopped.length,
      count: stopped.reduce((sum, row) => sum + row.stops.count, 0),
      open: stopped.reduce((sum, row) => sum + row.stops.open, 0),
      seconds: stopped.reduce((sum, row) => sum + row.stops.seconds, 0),
      longestSeconds: longest.length === 0 ? null : Math.max(...longest),
    },
    questionsParkedForUser: parkedQuestionsOf(calls),
    parkedAsBlocked: rows.reduce((sum, row) => sum + row.parkedAsBlocked, 0),
  };
}

/** 成功应用的发布（结果是变更本身，没有顶层 `status`）。 */
function isPublished(call: UsageCall): boolean {
  return (
    call.tool === "publish_requirement" &&
    call.ok &&
    hasPair(call, "mode=apply") &&
    hasPair(call, "action=publish") &&
    call.status === null
  );
}

/**
 * 需求阶段没有 Demand id：design 角色的调用按时间排成串，每串以一次成功的发布 apply 结束，下一串从它之后的
 * 第一次 design 调用开始；最后一串还没发布的不算。几个 Design 窗口同时写时分不开。
 */
function requirementRuns(calls: readonly UsageCall[]): readonly UsageRequirementRun[] {
  const runs: UsageRequirementRun[] = [];
  let run: UsageCall[] = [];
  for (const call of calls) {
    if (call.role !== "design") continue;
    run.push(call);
    if (!isPublished(call)) continue;
    const first = run[0] ?? call;
    runs.push({
      seconds: Math.round((call.at - first.at) / 1000),
      previews: run.filter(
        (entry) => entry.tool === "publish_requirement" && hasPair(entry, "mode=preview"),
      ).length,
    });
    run = [];
  }
  return runs;
}

/** 这个 Demand 的归档为什么读不出：严格的读法拒绝了它，或账本打不开；读得出或本来没有为 null。 */
function archiveProblemOf(demand: string, ledgerArchives: UsageArchives): string | null {
  if (ledgerArchives.byDemand.has(demand)) return null;
  const refused = ledgerArchives.unreadable.get(demand);
  if (refused !== undefined) return refused;
  return ledgerArchives.problem === null ? null : `ledger not readable: ${ledgerArchives.problem}`;
}

function scoreboardOf(
  row: UsageDemandRow,
  demand: string,
  ledgerArchives: UsageArchives,
  quality: UsageQuality,
): UsageScoreboard {
  const archive = ledgerArchives.byDemand.get(demand);
  return {
    demand: row.number,
    state: row.state,
    stops: row.stops,
    questionsParkedForUser: row.questionsParkedForUser,
    archiveProblem: row.state === "open" ? null : archiveProblemOf(demand, ledgerArchives),
    archive:
      archive === undefined || archive.terminal === null
        ? null
        : {
            firstPassAccepted: archive.firstResult.acceptedOnFirstResult,
            targetsWithResult: archive.firstResult.targetsWithResult,
            reviewSecondsMedian: median(archive.reviewSeconds),
            leadSeconds: archive.leadSeconds,
          },
    quality,
  };
}

function outcomeOf(call: UsageCall): string {
  if (call.ok) return call.status ?? "ok";
  return `${call.code ?? "error"}/${call.reason ?? "unknown"}`;
}

function timelineOf(
  row: UsageDemandRow,
  calls: readonly UsageCall[],
  unattributed: readonly UsageCall[],
): UsageTimeline {
  const first = calls[0]?.at ?? 0;
  const last = calls.at(-1)?.at ?? 0;
  return {
    demand: row.number,
    state: row.state,
    elapsedSeconds: row.elapsedSeconds,
    calls: calls.map((call, index) => ({
      offsetSeconds: Math.round((call.at - first) / 1000),
      gapSeconds: gapBefore(calls, index),
      role: call.role,
      tool: call.tool,
      operation: call.op,
      outcome: outcomeOf(call),
      milliseconds: call.ms,
    })),
    otherCalls: countBy(
      unattributed.filter((call) => call.at >= first && call.at <= last),
      (call) => call.tool,
    ),
  };
}

/** 拒绝之后十分钟内，同一个工具、同一个角色（Demand 相同或有一边没有）有没有成功过一次。 */
function followedBySuccess(calls: readonly UsageCall[], index: number): boolean {
  const refused = calls[index];
  if (refused === undefined) return false;
  for (let next = index + 1; next < calls.length; next += 1) {
    const later = calls[next];
    if (later === undefined || later.at - refused.at > TEN_MINUTES * 1000) return false;
    const sameDemand =
      later.demand === refused.demand || later.demand === null || refused.demand === null;
    if (later.ok && later.tool === refused.tool && later.role === refused.role && sameDemand) {
      return true;
    }
  }
  return false;
}

function notOkSummary(calls: readonly UsageCall[]): UsageReport["notOk"] {
  const notOk = calls.filter((call) => !call.ok);
  const code = (call: UsageCall) => call.code ?? "error";
  const reason = (call: UsageCall) => call.reason ?? "unknown";
  const refusals = notOk.filter(
    (call) => !FAILURE_CODES.has(code(call)) && code(call) !== "invalid-request",
  );
  return {
    calls: notOk.length,
    refusals: ranked(countBy(refusals, (call) => `${code(call)}/${reason(call)}`)).map(
      ([key, count]) => {
        const [codePart = "", reasonPart = ""] = key.split("/");
        return { code: codePart, reason: reasonPart, count };
      },
    ),
    invalidRequests: ranked(
      countBy(
        notOk.filter((call) => code(call) === "invalid-request"),
        reason,
      ),
    ).map(([key, count]) => ({ reason: key, count })),
    failures: ranked(
      countBy(
        notOk.filter((call) => FAILURE_CODES.has(code(call))),
        code,
      ),
    ).map(([key, count]) => ({ code: key, count })),
  };
}

function afterRefusal(calls: readonly UsageCall[]): UsageReport["afterRefusal"] {
  let followed = 0;
  let notFollowed = 0;
  calls.forEach((call, index) => {
    if (call.ok || FAILURE_CODES.has(call.code ?? "")) return;
    if (followedBySuccess(calls, index)) followed += 1;
    else notFollowed += 1;
  });
  return { followedBySuccess: followed, notFollowed };
}

function recoverySummary(calls: readonly UsageCall[]): UsageReport["recovery"] {
  const has = (call: UsageCall, pair: string) => operationPairs(call).includes(pair);
  const previews = calls.filter((call) => has(call, "mode=preview"));
  return {
    recoverCalls: countBy(
      calls.filter((call) => has(call, "mode=recover")),
      (call) => call.tool,
    ),
    rearm: calls.filter((call) => call.tool === "rearm_delivery" && call.ok).length,
    idempotentReplays: calls.filter((call) => call.status === "idempotent").length,
    continued: calls.filter(
      (call) => call.tool === "continue_demand" && call.ok && has(call, "mode=apply"),
    ).length,
    previews: previews.length,
    blockedPreviews: previews.filter((call) => call.status === "blocked").length,
  };
}

function neverCalled(calls: readonly UsageCall[]): UsageReport["neverCalled"] {
  const calledTools = new Set(calls.map((call) => call.tool));
  const calledPairs = new Set(
    calls.flatMap((call) => operationPairs(call).map((pair) => `${call.tool} ${pair}`)),
  );
  const tools: string[] = [];
  const operations: string[] = [];
  let operationsKnown = 0;
  for (const [name, members] of Object.entries(USAGE_OPERATION_UNIVERSE)) {
    const tool = name.slice(TOOL_PREFIX.length);
    if (!calledTools.has(tool)) tools.push(tool);
    for (const [key, values] of members) {
      for (const value of values) {
        operationsKnown += 1;
        if (!calledPairs.has(`${tool} ${key}=${value}`)) operations.push(`${tool} ${key}=${value}`);
      }
    }
  }
  return {
    tools,
    toolsKnown: Object.keys(USAGE_OPERATION_UNIVERSE).length,
    operations,
    operationsKnown,
  };
}

/** 每个角色的调用里带了 pod 位置的，按位置计数；没带的不进这里。 */
function placementsByRole(calls: readonly UsageCall[]): UsageReport["byRolePlacement"] {
  const counts = (role: Role) => ({
    primary: calls.filter((call) => call.role === role && call.pod === "primary").length,
    worktree: calls.filter((call) => call.role === role && call.pod === "worktree").length,
  });
  return {
    controller: counts("controller"),
    product: counts("product"),
    design: counts("design"),
    test: counts("test"),
  };
}

function durationSummary(calls: readonly UsageCall[]): UsageReport["duration"] {
  const byTool = new Map<string, number[]>();
  for (const call of calls) {
    const values = byTool.get(call.tool) ?? [];
    values.push(call.ms);
    byTool.set(call.tool, values);
  }
  const slowest = [...byTool.entries()]
    .map(([tool, values]) => ({
      tool,
      p90Ms: percentile(values, 0.9) ?? 0,
      calls: values.length,
    }))
    .sort((left, right) => right.p90Ms - left.p90Ms || (left.tool < right.tool ? -1 : 1))
    .slice(0, 3);
  const all = calls.map((call) => call.ms);
  return {
    medianMs: median(all),
    p90Ms: percentile(all, 0.9),
    p99Ms: percentile(all, 0.99),
    slowest,
  };
}

function archiveSummary(archives: readonly ArchiveOutcome[]) {
  const decisions: Record<string, number> = {};
  for (const archive of archives) {
    for (const [decision, count] of Object.entries(archive.decisions)) {
      decisions[decision] = (decisions[decision] ?? 0) + count;
    }
  }
  const sum = (pick: (archive: ArchiveOutcome) => number) =>
    archives.reduce((total, archive) => total + pick(archive), 0);
  const completed = archives.filter((archive) => archive.terminal === "completed");
  return {
    archived: archives.length,
    completed: completed.length,
    cancelled: archives.filter((archive) => archive.terminal === "cancelled").length,
    targets: {
      implementation: sum((archive) => archive.targets.implementation),
      test: sum((archive) => archive.targets.test),
    },
    sentBack: {
      decisions: Object.values(decisions).reduce((total, count) => total + count, 0),
      sentBack: (decisions.rework ?? 0) + (decisions["request-another-attempt"] ?? 0),
      byDecision: decisions,
      targetsWithResult: sum((archive) => archive.firstResult.targetsWithResult),
      firstPassAccepted: sum((archive) => archive.firstResult.acceptedOnFirstResult),
      decidedTargets: sum((archive) => archive.firstResult.decidedTargets),
      firstDecisionAccept: sum((archive) => archive.firstResult.firstDecisionAccept),
    },
    time: {
      leadSeconds: distribution(
        completed.flatMap((archive) => (archive.leadSeconds === null ? [] : [archive.leadSeconds])),
      ),
      targetWorkSecondsMedian: median(archives.flatMap((archive) => archive.targetWorkSeconds)),
      reviewSecondsMedian: median(archives.flatMap((archive) => archive.reviewSeconds)),
    },
  };
}

function dayOf(at: number): string {
  return new Date(at).toISOString().slice(0, 10);
}

function parseInstant(value: string | null): number | null {
  return value === null ? null : Date.parse(value);
}

/** 按第一次出现的次序把调用归到各个 Demand；编号取自全部记录，不随时间窗变化。 */
function groupByDemand(calls: readonly UsageCall[]): ReadonlyMap<string, UsageCall[]> {
  const groups = new Map<string, UsageCall[]>();
  for (const call of calls) {
    if (call.demand === null) continue;
    const group = groups.get(call.demand) ?? [];
    group.push(call);
    groups.set(call.demand, group);
  }
  return groups;
}

/** `--timeline` 或 `--scoreboard` 点名的 Demand 行：编号，或 `latest`（最后出现的那个）。 */
function chooseDemand(
  wanted: number | "latest" | null,
  rows: readonly UsageDemandRow[],
): { row: UsageDemandRow | null; problem: string | null } {
  if (wanted === null) return { row: null, problem: null };
  const row = wanted === "latest" ? rows.at(-1) : rows.find((entry) => entry.number === wanted);
  if (row !== undefined) return { row, problem: null };
  return {
    row: null,
    problem: `No recorded call for Demand ${String(wanted)} in this window (Demands with recorded calls: ${rows.length}).`,
  };
}

/** 读一个工作区的用量记录与归档（经 `request.artifact` 的运行时），给出报告。只读。 */
export async function measureUsage(request: UsageRequest): Promise<UsageReport> {
  return measureUsageWith(request, await readArchives(request.workspace, request.artifact));
}

/** 同 `measureUsage`，归档的结局由调用方给出（测试从内存里的事件算出，用同一个 `archiveOutcomeOf`）。 */
export function measureUsageWith(
  request: Omit<UsageRequest, "artifact">,
  ledgerArchives: UsageArchives,
): UsageReport {
  const window: TimeWindow = {
    since: parseInstant(request.since),
    until: parseInstant(request.until),
  };
  const files = readUsageFiles(request.workspace);
  const archives = ledgerArchives.byDemand;
  const open = openDemands(request.workspace);
  const numbers = new Map(
    [...groupByDemand(files.calls).keys()].map((id, index) => [id, index + 1]),
  );
  const calls = files.calls.filter((call) => inWindow(call.at, window));
  const groups = groupByDemand(calls);
  const rows = [...groups.entries()]
    .map(([demand, group]) =>
      demandRow(numbers.get(demand) ?? 0, demand, group, ledgerArchives, open),
    )
    .sort((left, right) => left.number - right.number);
  const attributed = calls.filter((call) => call.demand !== null);
  const unattributed = calls.filter((call) => call.demand === null);
  const windowArchives = [...archives.values()].filter((archive) =>
    inWindow(archive.terminalAt, window),
  );
  const archived = archiveSummary(windowArchives);
  const days = [...new Set(calls.map((call) => dayOf(call.at)))].sort();
  const waitingRows = rows.filter((row) => row.gapsTenMinutes.share !== null);
  const idOf = (row: UsageDemandRow | null) =>
    [...numbers.entries()].find(([, number]) => number === row?.number)?.[0];
  const chosenTimeline = chooseDemand(request.timeline, rows);
  const timelineDemand = idOf(chosenTimeline.row);
  const chosenScoreboard = chooseDemand(request.scoreboard, rows);
  const scoreboardDemand = idOf(chosenScoreboard.row);
  const problems = [
    ...new Set([chosenTimeline.problem, chosenScoreboard.problem].filter((text) => text !== null)),
  ];
  const runs = requirementRuns(calls);
  const quality = qualityOf(calls, archived.completed, ledgerArchives);
  return {
    kind: "WakeflowUsageReport",
    schemaVersion: 1,
    status: problems.length === 0 ? "passed" : "failed",
    window: {
      since: request.since,
      until: request.until,
      firstDay: days[0] ?? null,
      lastDay: days.at(-1) ?? null,
      activeDays: days.length,
    },
    sources: {
      calls: calls.length,
      dropped: files.dropped,
      unreadableLines: files.unreadableLines,
      monthFiles: files.monthFiles,
      fullMonthFiles: files.fullMonthFiles,
      archives: archived.archived,
      archivesUnreadable: ledgerArchives.unreadable.size,
      ledgerProblem: ledgerArchives.problem,
      incidents: countIncidents(request.workspace, window),
      hosts: countBy(calls, (call) => call.host),
      versions: countBy(calls, (call) => call.version ?? "unknown"),
    },
    demands: {
      recorded: rows.length,
      quick: rows.filter((row) => row.quick).length,
      open: open.size,
      archived: archived.archived,
      completed: archived.completed,
      cancelled: archived.cancelled,
      targets: archived.targets,
    },
    callsPerDemand: {
      allWindows: distribution(rows.map((row) => row.calls)),
      controller: distribution(rows.map((row) => row.controllerCalls)),
      quick: distribution(rows.filter((row) => row.quick).map((row) => row.calls)),
      readOnlyShare:
        attributed.length === 0 ? null : attributed.filter(isReadOnly).length / attributed.length,
      withoutDemand: unattributed.length,
    },
    sentBack: archived.sentBack,
    time: archived.time,
    waiting: {
      demands: waitingRows.length,
      medianShareTenMinutes: median(waitingRows.map((row) => row.gapsTenMinutes.share ?? 0)),
      medianShareOneHour: median(waitingRows.map((row) => row.gapsOneHour.share ?? 0)),
      ...waitingTotals(rows, calls),
    },
    duration: durationSummary(calls),
    notOk: notOkSummary(calls),
    afterRefusal: afterRefusal(calls),
    recovery: recoverySummary(calls),
    neverCalled: neverCalled(calls),
    whereCallsGo: ranked(countBy(calls, (call) => call.tool)).map(([tool, count]) => ({
      tool,
      calls: count,
    })),
    byRole: {
      controller: calls.filter((call) => call.role === "controller").length,
      product: calls.filter((call) => call.role === "product").length,
      design: calls.filter((call) => call.role === "design").length,
      test: calls.filter((call) => call.role === "test").length,
    },
    byRolePlacement: placementsByRole(calls),
    requirements: {
      published: runs.length,
      secondsMedian: median(runs.map((run) => run.seconds)),
      previewsMedian: median(runs.map((run) => run.previews)),
      runs,
    },
    quality,
    perDemand: rows,
    timeline:
      chosenTimeline.row === null || timelineDemand === undefined
        ? null
        : timelineOf(chosenTimeline.row, groups.get(timelineDemand) ?? [], unattributed),
    scoreboard:
      chosenScoreboard.row === null || scoreboardDemand === undefined
        ? null
        : scoreboardOf(chosenScoreboard.row, scoreboardDemand, ledgerArchives, quality),
    problem: problems.length === 0 ? null : problems.join(" "),
  };
}
