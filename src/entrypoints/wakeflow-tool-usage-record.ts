import { WINDOW_CONDITIONS } from "../application/observation/window-judgment.js";
import { parseWakeflowDurableIdOfKindOrNull } from "../contracts/identity/wakeflow-durable-id.js";
import { isWakeflowErrorCode } from "../contracts/vocabulary/wakeflow-error-code.js";
import type { WakeflowHostId } from "../contracts/vocabulary/wakeflow-host-id.js";
import type { WakeflowNarrowedWindowRole } from "../contracts/vocabulary/wakeflow-role-tool-access.js";
import type { WakeflowToolName } from "../contracts/vocabulary/wakeflow-tool-names.js";
import {
  WAKEFLOW_WINDOW_ACTIONS,
  WAKEFLOW_WINDOW_ASK_REASONS,
} from "../contracts/vocabulary/wakeflow-window-judgment.js";
import {
  createDirectoryAtomically,
  DurableDirectoryMaterializationError,
} from "../foundation/filesystem/durable-directory-materialization.js";
import { unlinkRegularFileExactly } from "../foundation/filesystem/exact-regular-file-unlink.js";
import {
  type PortableResourcePath,
  parsePortableResourcePath,
} from "../foundation/filesystem/portable-resource-path.js";
import { appendToPrivateFile } from "../foundation/filesystem/private-file-append.js";
import { RootedDirectory } from "../foundation/filesystem/rooted-directory.js";
import { readStableResourceDirectory } from "../foundation/filesystem/stable-directory-read.js";
import { encodeUtf8 } from "../foundation/text/utf8.js";
import type { WakeflowCallerWindow } from "../kernel/command-shell.js";
import { hostObservationsRootRef, hostUsageRecordsRootRef } from "../kernel/layout.js";
import { NEXT_FRONTIER_TABLE, type NextOwner } from "../kernel/next-projection.js";

/**
 * Wakeflow Entrypoint / MCP：公共工具调用的本机用量记录（ADR-0034）。
 *
 * 公共 MCP 入口在一次调用的结果建好之后，往
 * `.wakeflow-local/runtime/hosts/<host>/observations/usage/calls-<YYYY-MM>.jsonl` 追加一行 JSON。行里只有
 * 封闭词汇的记号——工具名、下表里的请求成员取值、结果的 `status`、错误的 `code` 与 `reason`、窗口角色、
 * pod 的位置（`primary` 或 `worktree`，1.4.10：认出调用窗口时才有）、制品版本——加上耗时、返回的时刻与带类型的
 * Demand id。1.4.12 起再从结果里抄四样（ADR-0034 的 2026-12-07 补记）：窗口 inspect 查看的是配置里的哪个槽与它的
 * 判断、每个结果显示的 `next` 前沿与责任方、导入自己记提交证据的计数。请求的其余部分、路径、会话或窗口标识、任何自由
 * 文本都不进这一行：成员的取值不在表里就丢掉，所以一份畸形的请求也放不进文字。
 *
 * 它不是状态权威，也永远成不了输入：本模块在最上层（`entrypoints`），下面的每一层都不能引用它；`src` 里
 * 没有读这份文件的代码，唯一的读者是维护者命令 `wf metrics usage`（`tooling/metrics/usage-metrics.ts`），
 * 它不进制品。
 *
 * 写入是尽力而为：调用的结果在写之前已经建好，原样返回。工作区根打不开、宿主的 `observations` 目录还
 * 不在，都不写也不计数；目标是符号链接、不是普通文件、月文件到了上限、打开或写入失败，不写，本进程记一次
 * `dropped`，随下一条写成的行带出去。没有拒绝原因，没有门，不向 stderr 打印。
 *
 * 只在 `observations` 已经存在时才建 `usage`，从不在 `hosts/<host>` 下直接建东西：首次初始化要求那里没有
 * 多余的目录（预览以 `fresh-local-not-bootstrap-prefix` 阻塞，窗口运行时的发布核对它恰好是 `identity` 与
 * `projections`），而且不把多出来的目录拿走就一直过不去。`observations` 由初始化之后的第一条 hook 记录或
 * 助手观察建出。代价是初始化到第一个窗口启动之间的几次调用没有记录。
 */

/** 一行记录的上限（字节，含行尾换行）。 */
export const TOOL_USAGE_LINE_MAXIMUM_BYTES = 512;
/** 一份月文件的上限：到了就不再追加，这个月余下的调用只计入 `dropped`。 */
export const TOOL_USAGE_FILE_MAXIMUM_BYTES = 8 * 1024 * 1024;
/** 保留最新的几份月文件；更早的在本进程第一次写进一个新月份时删掉。 */
const TOOL_USAGE_RETAINED_MONTH_FILES = 6;

/**
 * 记录器自己打开工作区根时用的位置记号。这次打开在结果建好之后，与工具自己的那一次无关；失败一律吞掉，
 * 所以这个记号从不进任何输出，只让测试分得清"外壳开了几次根"与"记录开了几次根"。
 */
export const TOOL_USAGE_ROOT_LABEL = "$usage.root";

const DIRECTORY_MODE = 0o700;
const MONTH_FILE_PATTERN = /^calls-\d{4}-\d{2}\.jsonl$/u;
const LISTING_MAXIMUM_ENTRIES = 256;

/**
 * 一个记下来的请求成员：行里的键（成员的路径）与它的封闭取值；`present` 形式的键不读取值，只看哪个成员在
 * （接受之后续接一步的 `thenPlan` 与 `thenComplete`，窗口 inspect 带的 `liveness`）。
 */
export type ToolUsageOperationMember =
  | Readonly<{ key: string; path: readonly string[]; values: readonly string[] }>
  | Readonly<{ key: string; present: Readonly<Record<string, string>> }>;

const member = (key: string, values: readonly string[]): ToolUsageOperationMember =>
  Object.freeze({ key, path: Object.freeze(key.split(".")), values: Object.freeze([...values]) });

const MODES = ["preview", "apply", "recover"] as const;
const WORK_TYPES = ["implementation", "test"] as const;
const DETAILS = ["full", "summary"] as const;
/**
 * 一份 blocked 决定写明在等谁（1.4.8）：只有这个记号进行里，问题的原文不进。有了它，读的一方数得出
 * "搁置着等使用者"的次数（`decision=blocked,waitingOn.party=user`）。
 */
const WAITING_ON_PARTIES = ["user", "condition"] as const;
/**
 * 续接的种类与发布的需求类型（1.4.8）：一样只进记号，摘要与需求包的其余部分不进。有了它们，读的一方数得出
 * 归档之后查实的缺陷——以 `verified-bug` 重开的 Demand（`action=continue,continuation.kind=verified-bug`）
 * 与类型为 `bug` 的新需求（`action=publish,package.demandType=bug`）。
 */
const CONTINUATION_KINDS = ["optimization", "requirement-supplement", "verified-bug"] as const;
const DEMAND_TYPES = ["requirement", "bug", "supplement", "research"] as const;

/**
 * 每个工具记下哪些请求成员，次序就是行里 `op` 的次序。取值与 21 份请求 Schema 里这些成员的枚举逐一相同，
 * 请求顶层与下一层其余带枚举的成员列在测试的"不记"清单里（`tests/entrypoints/wakeflow-tool-usage-inventory
 * .test.ts`）：Schema 多出一个取值或一个新的带枚举成员，那份测试就失败。
 */
export const TOOL_USAGE_OPERATIONS: {
  readonly [Name in WakeflowToolName]: readonly ToolUsageOperationMember[];
} = Object.freeze({
  wakeflow_maintain_workspace: [
    member("mode", MODES),
    member("action", [
      "fresh-initialize",
      "reconfigure",
      "reconcile",
      "detach-repository",
      "detach-workspace",
    ]),
  ],
  wakeflow_register_window_binding: [
    member("operation", [
      "inspect",
      "register",
      "replace",
      "relocate",
      "decommission",
      "release-claim",
    ]),
    // 1.4.12：只记 inspect 带没带存活观察（请求顶层的 `liveness`），观察的内容不读。
    Object.freeze({ key: "liveness", present: Object.freeze({ present: "liveness" }) }),
  ],
  wakeflow_publish_requirement: [
    member("mode", MODES),
    member("action", ["publish", "activate", "withdraw"]),
    member("package.demandType", DEMAND_TYPES),
  ],
  wakeflow_inspect_board: [member("view", ["list", "package"])],
  wakeflow_create_demand: [member("mode", MODES)],
  wakeflow_quick_demand: [member("mode", ["preview", "apply"])],
  wakeflow_complete_demand: [member("mode", MODES)],
  wakeflow_cancel_demand: [member("mode", MODES)],
  wakeflow_continue_demand: [
    member("mode", MODES),
    member("action", ["continue", "record-decision"]),
    member("continuation.kind", CONTINUATION_KINDS),
  ],
  wakeflow_record_evidence: [
    member("mode", MODES),
    member("selection.kind", [
      "hook-observation",
      "transcript",
      "test-output",
      "diff",
      "document",
      "link",
      "commit",
    ]),
  ],
  wakeflow_plan_target_task: [member("taskPackage.workType", WORK_TYPES)],
  wakeflow_prepare_delivery: [],
  wakeflow_record_delivery_outcome: [
    member("attempt.status", ["sent", "failed-before-send", "unknown"]),
    member("resolution.disposition", ["accepted", "rejected-before-send"]),
  ],
  wakeflow_rearm_delivery: [],
  wakeflow_import_target_result: [member("report.workType", WORK_TYPES)],
  wakeflow_inspect_target_result_review: [member("detail", DETAILS)],
  wakeflow_record_implementation_review_decision: [
    member("decision", ["accept", "rework", "blocked", "escalate"]),
    Object.freeze({
      key: "then",
      present: Object.freeze({ plan: "thenPlan", complete: "thenComplete" }),
    }),
    member("waitingOn.party", WAITING_ON_PARTIES),
  ],
  wakeflow_record_test_review_decision: [
    member("decision", ["accept", "request-another-attempt", "blocked", "escalate"]),
    member("waitingOn.party", WAITING_ON_PARTIES),
  ],
  wakeflow_pod: [member("mode", MODES), member("intent.kind", ["create", "close"])],
  wakeflow_status: [member("detail", DETAILS)],
  wakeflow_verify: [],
});

/**
 * 结果顶层 `status` 的封闭取值：21 份结果 Schema 里这个成员的枚举之并（同一份测试核对）。它说得出被阻塞的
 * 预览、幂等重放与恢复；没有顶层 `status` 的结果（status、verify、看板与窗口登记）不带这一项。
 */
export const TOOL_USAGE_RESULT_STATUSES: readonly string[] = Object.freeze([
  "ready",
  "blocked",
  "committed",
  "idempotent",
  "completed",
  "no-op",
  "recovered",
  "prepared",
  "stopped",
  "rearmed",
  "recorded",
  "current",
]);

/**
 * 结果的 `next.owner` 的封闭取值：内核的 `NextOwner` 逐一列出（多一个、少一个都过不了类型检查），也是 20 份带 `next`
 * 的结果 Schema 里这个枚举（同一份测试核对）。
 */
const NEXT_OWNERS: Readonly<Record<NextOwner, true>> = {
  controller: true,
  target: true,
  test: true,
  user: true,
  none: true,
};
export const TOOL_USAGE_NEXT_OWNERS: readonly NextOwner[] = Object.freeze(
  Object.keys(NEXT_OWNERS) as NextOwner[],
);

/**
 * 导入记提交证据的计数在结果里的成员（`commitRecording`），次序就是行里 `commits` 的次序（同一份测试与导入结果的
 * Schema 核对）。一份报告至多点名 64 个提交，所以每个计数在 0 到 64 之间。
 */
export const TOOL_USAGE_COMMIT_COUNTS: readonly string[] = Object.freeze([
  "recorded",
  "alreadyRecorded",
  "unobserved",
  "blocked",
  "failed",
  "skipped",
]);
const COMMIT_COUNT_MAXIMUM = 64;

/** 窗口 inspect 的判断认的三个封闭集：就是判断自己的词汇（同一份测试与登记结果的 Schema 核对）。 */
export const TOOL_USAGE_WINDOW_JUDGMENT: Readonly<
  Record<"condition" | "action" | "reason", readonly string[]>
> = Object.freeze({
  condition: WINDOW_CONDITIONS,
  action: WAKEFLOW_WINDOW_ACTIONS,
  reason: WAKEFLOW_WINDOW_ASK_REASONS,
});

const RESULT_STATUS_SET: ReadonlySet<string> = new Set(TOOL_USAGE_RESULT_STATUSES);
const NEXT_OWNER_SET: ReadonlySet<string> = new Set<string>(TOOL_USAGE_NEXT_OWNERS);
const WINDOW_CONDITION_SET: ReadonlySet<string> = new Set(TOOL_USAGE_WINDOW_JUDGMENT.condition);
const WINDOW_ACTION_SET: ReadonlySet<string> = new Set(TOOL_USAGE_WINDOW_JUDGMENT.action);
const WINDOW_ASK_REASON_SET: ReadonlySet<string> = new Set(TOOL_USAGE_WINDOW_JUDGMENT.reason);
const REASON_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;
const REASON_MAXIMUM_LENGTH = 64;
/** 不带类型前缀的 UUID 是会话句柄的形状，而它恰好也合 kebab-case 的词法：`reason` 里有这样一段就不写。 */
const BARE_UUID_PATTERN = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/u;
const VERSION_PATTERN = /^[0-9A-Za-z][0-9A-Za-z.+-]{0,31}$/u;

/** 一次调用的结局：成功时是投影好的结果对象，失败时是错误信封里的 `code` 与 `reason`。 */
export type ToolUsageOutcome =
  | Readonly<{ ok: true; result: unknown }>
  | Readonly<{ ok: false; code: string; reason: string }>;

export interface ToolUsageCall {
  /** 登记的工具名，不是请求里的任何东西。 */
  readonly tool: WakeflowToolName;
  readonly request: unknown;
  readonly outcome: ToolUsageOutcome;
  /** 从角色门之前到结果投影完成的整毫秒数（单调时钟）。 */
  readonly milliseconds: number;
  /**
   * 服务进程认出的调用窗口（1.4.10）：只取它的角色与 pod 的位置两个记号，窗口、pod 与会话的标识都不进行。
   * 认不出为 null 或省略，行里照旧是进程启动时认出的角色。
   */
  readonly caller?: Readonly<Pick<WakeflowCallerWindow, "role" | "podPlacement">> | null;
}

/** 写这些记录的进程：启动时认出的窗口角色（Controller 与认不出的进程为 null）与制品版本。 */
export interface ToolUsageProcess {
  readonly role: WakeflowNarrowedWindowRole | null;
  readonly version: string | null;
}

/** 行里的角色与 pod 位置：认出了调用窗口就用它（Controller 从此记成 `controller`），否则是进程启动时的角色。 */
function callerFields(
  call: Readonly<ToolUsageCall>,
  process: Readonly<ToolUsageProcess>,
): Readonly<Record<string, string>> {
  const caller = call.caller ?? null;
  if (caller === null) return process.role === null ? {} : { role: process.role };
  return { role: caller.role, pod: caller.podPlacement };
}

function ownMember(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  return Object.hasOwn(value, key) ? (value as Readonly<Record<string, unknown>>)[key] : undefined;
}

function memberAt(value: unknown, path: readonly string[]): unknown {
  let current = value;
  for (const key of path) current = ownMember(current, key);
  return current;
}

function operationValue(request: unknown, entry: ToolUsageOperationMember): string | null {
  if ("present" in entry) {
    for (const [value, name] of Object.entries(entry.present)) {
      const found = ownMember(request, name);
      if (found !== undefined && found !== null && found !== false) return value;
    }
    return null;
  }
  const value = memberAt(request, entry.path);
  return typeof value === "string" && entry.values.includes(value) ? value : null;
}

/** 请求里表内成员的取值，`键=值` 以逗号相连；一个都没有为 null。 */
function operationOf(tool: WakeflowToolName, request: unknown): string | null {
  const pairs: string[] = [];
  for (const entry of TOOL_USAGE_OPERATIONS[tool]) {
    const value = operationValue(request, entry);
    if (value !== null) pairs.push(`${entry.key}=${value}`);
  }
  return pairs.length === 0 ? null : pairs.join(",");
}

/**
 * 请求顶层的 `demandId`，没有就取结果的：顶层的，或回执里的 `publication.demandId`（建 Demand 的 apply 与
 * recover 只在回执里带它，G23）；只认带类型的 Demand id，别的形状一律当作没有。
 */
function demandOf(call: Readonly<ToolUsageCall>): string | null {
  const requested = parseWakeflowDurableIdOfKindOrNull(
    ownMember(call.request, "demandId"),
    "demand",
  );
  if (requested !== null || !call.outcome.ok) return requested;
  const result = call.outcome.result;
  return parseWakeflowDurableIdOfKindOrNull(
    ownMember(result, "demandId") ?? memberAt(result, ["publication", "demandId"]),
    "demand",
  );
}

function outcomeFields(outcome: ToolUsageOutcome): Readonly<Record<string, string | boolean>> {
  if (outcome.ok) {
    const status = ownMember(outcome.result, "status");
    return typeof status === "string" && RESULT_STATUS_SET.has(status)
      ? { ok: true, status }
      : { ok: true };
  }
  // 错误类型本身已经保证封闭的 code 与短的 kebab-case reason；这里按同样的词法再认一次，不合的不写。
  const reasonAdmitted =
    outcome.reason.length <= REASON_MAXIMUM_LENGTH &&
    REASON_PATTERN.test(outcome.reason) &&
    !BARE_UUID_PATTERN.test(outcome.reason);
  return {
    ok: false,
    ...(isWakeflowErrorCode(outcome.code) ? { code: outcome.code } : {}),
    ...(reasonAdmitted ? { reason: outcome.reason } : {}),
  };
}

function admitted(set: ReadonlySet<string>, value: unknown): value is string {
  return typeof value === "string" && set.has(value);
}

/**
 * inspect 查看的窗口在配置里的槽（路线图第 8 节裁决第 4 项，2026-12-07 修改）：角色，产品窗口再加它的仓库 id（带
 * 类型的标识，按 ADR-0034 决定 2 的规则写、报告不打印）；工作树 pod 的窗口带 `@worktree`，主 pod 的不带。取自结果
 * 自己的角色与启动意图，从不是窗口、pod 或会话的标识。
 */
function windowSlotOf(inspection: unknown): string | null {
  const intent = ownMember(inspection, "launchIntent");
  const placement = ownMember(intent, "podPlacement");
  const role = ownMember(inspection, "role");
  if (placement !== "primary" && placement !== "worktree") return null;
  const mark = placement === "worktree" ? "@worktree" : "";
  if (role === "controller" || role === "design" || role === "test") return `${role}${mark}`;
  const root = ownMember(intent, "root");
  const repository =
    role === "product" && ownMember(root, "kind") === "repository"
      ? parseWakeflowDurableIdOfKindOrNull(ownMember(root, "rootId"), "repository")
      : null;
  return repository === null ? null : `product:${repository}${mark}`;
}

/** inspect 返回的判断：`condition/action`，请使用者时再加 `/reason`；任何一个不在封闭集里就整个不写。 */
function judgmentOf(inspection: unknown): string | null {
  const judgment = ownMember(inspection, "judgment");
  const condition = ownMember(judgment, "condition");
  const action = ownMember(judgment, "action");
  const reason = ownMember(judgment, "reason");
  if (!admitted(WINDOW_CONDITION_SET, condition) || !admitted(WINDOW_ACTION_SET, action)) {
    return null;
  }
  if (reason === null) return `${condition}/${action}`;
  return admitted(WINDOW_ASK_REASON_SET, reason) ? `${condition}/${action}/${reason}` : null;
}

/** 导入记提交证据的计数：不为零的按表的次序写成 `键=个数`；成员不在、或任何一个计数不合法为 null。 */
function commitsOf(result: unknown): string | null {
  const recording = ownMember(result, "commitRecording");
  const pairs: string[] = [];
  for (const key of TOOL_USAGE_COMMIT_COUNTS) {
    const count = ownMember(recording, key);
    if (typeof count !== "number" || !Number.isInteger(count)) return null;
    if (count < 0 || count > COMMIT_COUNT_MAXIMUM) return null;
    if (count > 0) pairs.push(`${key}=${String(count)}`);
  }
  return pairs.length === 0 ? null : pairs.join(",");
}

/**
 * 从成功的结果里抄的四样（1.4.12）：窗口 inspect 的槽与判断，每个带 `next` 的结果的前沿（只认内核前沿表里的键）与
 * 责任方，导入的提交计数。取值不在封闭词汇里的那一项不写；前沿与责任方成对写，任何一个不认得两项都不写（行里有
 * 责任方而没有前沿说的是显示了"没有前沿"）。
 */
function resultFields(call: Readonly<ToolUsageCall>): Readonly<Record<string, string>> {
  if (!call.outcome.ok) return {};
  const { result } = call.outcome;
  const inspection =
    call.tool === "wakeflow_register_window_binding" &&
    ownMember(result, "kind") === "WakeflowWindowBindingInspection";
  const window = inspection ? windowSlotOf(result) : null;
  const judgment = inspection ? judgmentOf(result) : null;
  const next = ownMember(result, "next");
  const frontier = ownMember(next, "frontier");
  const owner = ownMember(next, "owner");
  const commits = call.tool === "wakeflow_import_target_result" ? commitsOf(result) : null;
  return {
    ...(window === null ? {} : { window }),
    ...(judgment === null ? {} : { judgment }),
    ...(!admitted(NEXT_OWNER_SET, owner)
      ? {}
      : frontier === null
        ? { nextOwner: owner }
        : typeof frontier === "string" && Object.hasOwn(NEXT_FRONTIER_TABLE, frontier)
          ? { next: frontier, nextOwner: owner }
          : {}),
    ...(commits === null ? {} : { commits }),
  };
}

function wholeMilliseconds(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.min(Math.round(value), 86_400_000) : 0;
}

/**
 * 一次调用的那一行（含行尾换行）。成员次序固定；`dropped` 是本进程在上一条写成的行之后没能写下的条数，
 * 为零时不带。按构造一行小于上限；万一超过，先去掉从结果里抄的几样再写一次，让这次调用仍有它的一行，还超过才不
 * 给出（null），由调用方计入 `dropped`。`maximumBytes` 只给测试在上限处试这一步。
 */
export function renderToolUsageLine(
  call: Readonly<ToolUsageCall>,
  process: Readonly<ToolUsageProcess>,
  at: Date,
  dropped: number,
  maximumBytes = TOOL_USAGE_LINE_MAXIMUM_BYTES,
): string | null {
  const operation = operationOf(call.tool, call.request);
  const demand = demandOf(call);
  const version =
    process.version !== null && VERSION_PATTERN.test(process.version) ? process.version : null;
  const render = (copied: Readonly<Record<string, string>>) =>
    `${JSON.stringify({
      v: 1,
      at: at.toISOString(),
      ms: wholeMilliseconds(call.milliseconds),
      tool: call.tool,
      ...(operation === null ? {} : { op: operation }),
      ...outcomeFields(call.outcome),
      ...(demand === null ? {} : { demand }),
      ...copied,
      ...callerFields(call, process),
      version,
      ...(dropped > 0 ? { dropped } : {}),
    })}\n`;
  for (const line of [render(resultFields(call)), render({})]) {
    if (encodeUtf8(line, "$usage").byteLength <= maximumBytes) return line;
  }
  return null;
}

/** 这个宿主在这个月的记录文件。 */
function monthFileRef(hostId: WakeflowHostId, at: Date): PortableResourcePath {
  return parsePortableResourcePath(
    `${hostUsageRecordsRootRef(hostId)}/calls-${at.toISOString().slice(0, 7)}.jsonl`,
    "$usage",
  );
}

/**
 * `usage` 目录还不在时建出它；宿主的 `observations` 不在（或不是目录）返回 false，什么都不建。别的进程
 * 同时建好了算成功。
 */
async function ensureUsageDirectory(
  root: RootedDirectory,
  hostId: WakeflowHostId,
): Promise<boolean> {
  const observations = await root.inspectResourceOrNull(hostObservationsRootRef(hostId), "$usage");
  if (observations === null || observations.node.kind !== "directory") return false;
  try {
    await createDirectoryAtomically(root, hostUsageRecordsRootRef(hostId), {
      mode: DIRECTORY_MODE,
    });
  } catch (error: unknown) {
    const raced =
      error instanceof DurableDirectoryMaterializationError && error.reason === "target-exists";
    if (!raced) throw error;
  }
  return true;
}

/**
 * 只留最新的几份月文件（文件名按字典序即时间序）；删不掉的留给下一次。删除照缺省的档同步一次父目录：
 * 一个月至多一次，不值得为它再登记一处降档。
 */
async function pruneMonthFiles(root: RootedDirectory, hostId: WakeflowHostId): Promise<void> {
  const listing = await readStableResourceDirectory(root, hostUsageRecordsRootRef(hostId), {
    maximumEntries: LISTING_MAXIMUM_ENTRIES,
  });
  const months = listing.entries
    .filter((entry) => entry.node.kind === "file" && MONTH_FILE_PATTERN.test(entry.name))
    .sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0));
  for (const entry of months.slice(
    0,
    Math.max(0, months.length - TOOL_USAGE_RETAINED_MONTH_FILES),
  )) {
    try {
      await unlinkRegularFileExactly(root, entry.resourcePath, { expectedNode: entry.node });
    } catch {
      // 退役旧月份是尽力而为。
    }
  }
}

export interface ToolUsageRecorder {
  /** 记下一次调用。从不抛出，也不改变调用的结果。 */
  record(root: string | null, call: Readonly<ToolUsageCall>): Promise<void>;
}

/**
 * 一个服务进程的记录器。它只有两项进程内状态：没写成的条数（由下一行带走，那一行写成了就不再留着），
 * 以及已经为哪个月份清理过旧文件。条数是按进程的，不按工作区。`clock` 是测试接缝，生产用墙钟。
 */
export function createToolUsageRecorder(
  hostId: WakeflowHostId,
  process: Readonly<ToolUsageProcess>,
  clock: () => Date = () => new Date(),
): ToolUsageRecorder {
  let dropped = 0;
  let prunedMonth: string | null = null;

  /** 写这一行；返回写成了没有，`absent` 表示 `observations` 不在（既不写也不算作没写成）。 */
  async function append(
    root: RootedDirectory,
    line: string,
    at: Date,
  ): Promise<"appended" | "absent" | "dropped"> {
    const file = monthFileRef(hostId, at);
    const bytes = encodeUtf8(line, "$usage");
    const options = { maximumBytes: TOOL_USAGE_FILE_MAXIMUM_BYTES };
    let outcome = await appendToPrivateFile(root, file, bytes, options);
    if (outcome === "parent-missing") {
      if (!(await ensureUsageDirectory(root, hostId))) return "absent";
      outcome = await appendToPrivateFile(root, file, bytes, options);
    }
    return outcome === "appended" ? "appended" : "dropped";
  }

  async function write(root: RootedDirectory, call: Readonly<ToolUsageCall>): Promise<void> {
    const at = clock();
    // 这一行带走到此刻为止没写成的条数：取走是同步的，同一个进程里交错的两次调用不会带走同一批。
    // 这一行自己没写成，就把带走的还回去，再加上它自己。
    const carried = dropped;
    dropped = 0;
    let outcome: "appended" | "absent" | "dropped" = "dropped";
    try {
      const line = renderToolUsageLine(call, process, at, carried);
      if (line !== null) outcome = await append(root, line, at);
    } finally {
      if (outcome !== "appended") dropped += carried + (outcome === "dropped" ? 1 : 0);
    }
    const month = at.toISOString().slice(0, 7);
    if (outcome === "appended" && prunedMonth !== month) {
      prunedMonth = month;
      await pruneMonthFiles(root, hostId).catch(() => undefined);
    }
  }

  return Object.freeze({
    async record(rootValue: string | null, call: Readonly<ToolUsageCall>): Promise<void> {
      if (rootValue === null) return;
      let root: RootedDirectory;
      try {
        root = await RootedDirectory.open(rootValue, TOOL_USAGE_ROOT_LABEL);
      } catch {
        return;
      }
      try {
        await write(root, call);
      } catch {
        // 没写成的那一条已经在 `write` 里计过数：记录从不让调用失败。
      } finally {
        await root.close().catch(() => undefined);
      }
    },
  });
}
