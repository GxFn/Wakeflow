/**
 * 级别 4（维护者工具）：`wf metrics usage` 的读取与报告（ADR-0034）。纯文件读取，不起子进程。
 *
 * 夹具是一个临时目录里的合成工作区：两个宿主的月文件由真正的记录器写出（所以写入方与读取方的格式在这里
 * 对上），再手工添上读的一方必须扛住的东西——写到一半的末行、不是 JSON 的行、别的版本的行、被改过的字段、
 * 认不得的成员；Ledger 里一个完成的归档与一个取消的归档，活动根里一个还开着的 Demand。钉住报告的每个数、
 * 时间线、时间窗，以及输出里没有任何标识与路径。另外核对读取方照抄的操作表与路径同写入方逐项相同。
 * 第二份夹具钉住停下等用户（升级、不问用户的产品缺陷升级、没结束的停下）、以阻塞搁下的结果、空档的三种、
 * 需求阶段与一个 Demand 的四个数；第三份照第一个真实的多仓库 Demand 搭，钉住搁下的结果不算停下；第四份钉住
 * 1.4.8 起才记下的两个数——搁置着等使用者的问题与质量护栏（归档之后查实的缺陷）——在只有更早的行、只有新行与
 * 两者混在一起时各说什么；第五份钉住 1.4.10 起行里的 pod 位置（清单 A6）：带了的按位置分开"按窗口角色"一行，
 * 没带的照旧；第六份钉住 1.4.12 起从结果里抄的四样：读进来、更早的行为 null、被改过的当作没有、报告不印它们。
 *
 * 1.4.11（登记 D17）起报告读归档不再自己解析事件，而是经一份制品的运行时严格读出（`archive-outcome.ts`）。
 * 手写的归档文件没有清单与摘要链，严格的读法读不出，所以这里的用例把同一批事件放在内存里，经与运行时那条路径
 * 相同的 `archiveOutcomeOf` 算出结局，再交给 `measureUsageWith`；夹具照样把它们写到磁盘上，接线的用例经命令行
 * 走真的运行时读法，看到的是两份读不出的归档（报告照常给出，并说出这一点）。经运行时读真归档在
 * `archive-metrics.load.test.ts` 里（lab 的归档，与 `wf metrics demands` 逐项相同）。随之挪动的数：第 3 行的
 * "一次通过"改为"接受的那份结果就是第一份结果"（分母是有结果的目标），旧的"第一个决定就是 accept"另起一行照它的
 * 意思标明；`--scoreboard` 的同一个数随之改了分母；JSON 的 `sentBack` 与 `scoreboard.archive` 多了相应的成员。
 * 为此夹具里的规划与结果事件带上了目标标识（每个目标的第一份结果按它配对）。
 */
import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { WAKEFLOW_HOST_IDS } from "../../../src/contracts/vocabulary/wakeflow-host-id.js";
import type { WakeflowToolName } from "../../../src/contracts/vocabulary/wakeflow-tool-names.js";
import {
  createToolUsageRecorder,
  TOOL_USAGE_OPERATIONS,
  type ToolUsageOutcome,
} from "../../../src/entrypoints/wakeflow-tool-usage-record.js";
import { hostUsageRecordsRootRef } from "../../../src/kernel/layout.js";
import { runToolingCli } from "../../../tooling/cli.js";
import { type ArchiveOutcome, archiveOutcomeOf } from "../../../tooling/metrics/archive-outcome.js";
import type { RuntimeEvent } from "../../../tooling/metrics/archive-runtime.js";
import {
  measureUsage,
  measureUsageWith,
  readUsageFiles,
  USAGE_DIRECTORY_IN_HOST,
  USAGE_HOSTS_ROOT,
  USAGE_OPERATION_UNIVERSE,
  type UsageReport,
} from "../../../tooling/metrics/usage-metrics.js";
import {
  formatSeconds,
  renderUsageReport,
  renderUsageScoreboard,
  renderUsageTimeline,
} from "../../../tooling/metrics/usage-report-text.js";

const DEMAND_A = "demand_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const DEMAND_B = "demand_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const DEMAND_D = "demand_dddddddd-dddd-4ddd-8ddd-dddddddddddd";

type Host = (typeof WAKEFLOW_HOST_IDS)[number];
type Role = "design" | "product" | "test" | null;

const ok200 = (status?: string, demandId?: string): ToolUsageOutcome => ({
  ok: true,
  result: {
    ...(status === undefined ? {} : { status }),
    ...(demandId === undefined ? {} : { demandId }),
  },
});
const refused = (code: string, reason: string): ToolUsageOutcome => ({ ok: false, code, reason });

function event(eventType: string, recordedAt: string, data: unknown): unknown {
  return { eventType, recordedAt, data };
}

interface FixtureEvent {
  readonly eventType: RuntimeEvent["eventType"];
  readonly recordedAt: string;
  readonly data: unknown;
}

/** 每个账本里每个 Demand 最新修订的事件（用例从内存里算结局，见文件头）。 */
const LEDGER_ARCHIVES = new Map<string, Map<string, { revision: string; events: unknown[] }>>();

const TERMINAL_KINDS: Readonly<Record<string, "completed" | "cancelled">> = {
  "lifecycle.demand-completed": "completed",
  "lifecycle.demand-cancelled": "cancelled",
};

/** 一个归档的结局：清单记的终态事件就是最后一个终态事件，与运行时归档时写下的相同。 */
function outcomeOf(events: readonly unknown[]): ArchiveOutcome {
  const timed = (events as readonly FixtureEvent[]).map((entry, index) => ({
    commit: index + 1,
    revision: index + 1,
    at: Date.parse(entry.recordedAt),
    event: entry as RuntimeEvent,
  }));
  const terminal = timed.findLast((entry) => TERMINAL_KINDS[entry.event.eventType] !== undefined);
  return archiveOutcomeOf({
    events: timed,
    terminalRevision: terminal?.revision ?? 0,
    outcome: terminal === undefined ? null : (TERMINAL_KINDS[terminal.event.eventType] ?? null),
  });
}

/** 工作区旁边那份账本里各 Demand 的结局（`fixture` 把账本放在工作区的兄弟目录 `ledger`）。 */
function archivesOf(workspace: string) {
  const ledger = LEDGER_ARCHIVES.get(path.join(path.dirname(workspace), "ledger")) ?? new Map();
  return {
    byDemand: new Map([...ledger].map(([demand, entry]) => [demand, outcomeOf(entry.events)])),
    unreadable: new Map<string, string>(),
    problem: null,
  };
}

function writeArchive(
  ledger: string,
  demand: string,
  revision: string,
  events: readonly unknown[],
) {
  const archives = LEDGER_ARCHIVES.get(ledger) ?? new Map();
  LEDGER_ARCHIVES.set(ledger, archives);
  const latest = archives.get(demand);
  if (latest === undefined || latest.revision < revision) {
    archives.set(demand, { revision, events: [...events] });
  }
  const commits = path.join(
    ledger,
    "archives",
    demand,
    revision,
    "payload",
    "event-sourcing",
    "commits",
  );
  mkdirSync(commits, { recursive: true });
  events.forEach((entry, index) => {
    writeFileSync(
      path.join(commits, `${String(index + 1).padStart(10, "0")}.json`),
      JSON.stringify({ events: [entry] }),
    );
  });
}

/** 一个目标、打回一次再接受、完成的 Demand；与一个规划了测试目标之后取消的 Demand。 */
function writeArchives(ledger: string): void {
  const decision = (decisionKind: string, targetResultId: string) => ({
    decision: { decision: decisionKind, targetTaskId: "t1", reviewed: { targetResultId } },
  });
  writeArchive(ledger, DEMAND_A, "0000000012", [
    event("publication.demand-published", "2026-12-01T08:59:00.000Z", {}),
    event("tasking.target-task-planned", "2026-12-01T09:00:30.000Z", {
      taskPackage: { targetTaskId: "t1", workType: "implementation" },
    }),
    event("delivery.delivery-outcome-recorded", "2026-12-01T09:03:00.000Z", {
      outcome: { deliveryId: "d1" },
    }),
    event("result.target-result-recorded", "2026-12-01T10:33:00.000Z", {
      result: { deliveryId: "d1", targetResultId: "r1", targetTaskId: "t1" },
    }),
    event("review.target-result-decided", "2026-12-01T10:40:00.000Z", decision("rework", "r1")),
    event("delivery.delivery-outcome-recorded", "2026-12-01T10:41:00.000Z", {
      outcome: { deliveryId: "d2" },
    }),
    event("result.target-result-recorded", "2026-12-01T10:45:00.000Z", {
      result: { deliveryId: "d2", targetResultId: "r2", targetTaskId: "t1" },
    }),
    event("review.target-result-decided", "2026-12-01T10:49:00.000Z", decision("accept", "r2")),
    event("lifecycle.demand-completed", "2026-12-01T10:49:00.000Z", {}),
  ]);
  // 更早的一个修订不算：每个 Demand 只读最新的。
  writeArchive(ledger, DEMAND_A, "0000000004", [
    event("publication.demand-published", "2026-11-01T00:00:00.000Z", {}),
    event("lifecycle.demand-cancelled", "2026-11-01T00:05:00.000Z", {}),
  ]);
  writeArchive(ledger, DEMAND_D, "0000000003", [
    event("publication.demand-published", "2026-11-20T00:00:00.000Z", {}),
    event("tasking.target-task-planned", "2026-11-20T00:01:00.000Z", {
      taskPackage: { targetTaskId: "t9", workType: "test" },
    }),
    event("lifecycle.demand-cancelled", "2026-11-20T00:10:00.000Z", {}),
  ]);
}

interface Fixture {
  readonly workspace: string;
  readonly record: (
    host: Host,
    role: Role,
    version: string,
    at: string,
    tool: WakeflowToolName,
    request: Record<string, unknown>,
    outcome: ToolUsageOutcome,
    milliseconds: number,
  ) => Promise<void>;
  readonly usageFile: (host: Host, month: string) => string;
}

function fixture(t: TestContext): Fixture {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-usage-metrics-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const workspace = path.join(base, "Workspace");
  mkdirSync(workspace);
  writeFileSync(
    path.join(workspace, "wakeflow.config.json"),
    JSON.stringify({ storage: { ledgerRoot: "../ledger" } }),
  );
  writeArchives(path.join(base, "ledger"));
  mkdirSync(path.join(workspace, ".wakeflow-active", "current", DEMAND_B), { recursive: true });
  mkdirSync(path.join(workspace, ".wakeflow-active", "current", "board"));
  const incidents = path.join(workspace, ".wakeflow-local", "runtime", "incidents");
  mkdirSync(incidents, { recursive: true });
  for (const stamp of ["20261202090000000", "20261101000000000"]) {
    writeFileSync(
      path.join(incidents, `${stamp}-incident_11111111-1111-4111-8111-111111111111.json`),
      "{}",
    );
  }
  for (const host of WAKEFLOW_HOST_IDS) {
    mkdirSync(path.join(workspace, ...USAGE_HOSTS_ROOT.split("/"), host, "observations"), {
      recursive: true,
    });
  }
  return {
    workspace,
    record: async (host, role, version, at, tool, request, outcome, milliseconds) => {
      const recorder = createToolUsageRecorder(host, { role, version }, () => new Date(at));
      await recorder.record(workspace, { tool, request, outcome, milliseconds });
    },
    usageFile: (host, month) =>
      path.join(workspace, ...hostUsageRecordsRootRef(host).split("/"), `calls-${month}.jsonl`),
  };
}

/** 两个 Demand 的调用加七次归不到 Demand 的调用，再添上读的一方必须扛住的五种坏行。 */
async function populate({ record, usageFile }: Fixture): Promise<void> {
  const claude = (
    role: Role,
    at: string,
    tool: WakeflowToolName,
    request: Record<string, unknown>,
    outcome: ToolUsageOutcome,
    milliseconds: number,
  ) => record("claude-code", role, "1.4.6", at, tool, request, outcome, milliseconds);
  const codex = (
    role: Role,
    at: string,
    tool: WakeflowToolName,
    request: Record<string, unknown>,
    outcome: ToolUsageOutcome,
    milliseconds: number,
  ) => record("codex", role, "1.4.7", at, tool, request, outcome, milliseconds);
  const a = { demandId: DEMAND_A };
  await claude(
    null,
    "2026-11-30T23:59:00.000Z",
    "wakeflow_register_window_binding",
    { operation: "inspect" },
    ok200(),
    50,
  );
  await claude(
    null,
    "2026-12-01T09:00:00.000Z",
    "wakeflow_create_demand",
    { mode: "apply" },
    ok200("ready", DEMAND_A),
    900,
  );
  await claude(
    null,
    "2026-12-01T09:00:30.000Z",
    "wakeflow_plan_target_task",
    { ...a, taskPackage: { workType: "implementation" } },
    ok200("committed"),
    700,
  );
  await claude(null, "2026-12-01T09:00:45.000Z", "wakeflow_status", {}, ok200(), 350);
  await claude(
    null,
    "2026-12-01T09:01:00.000Z",
    "wakeflow_prepare_delivery",
    a,
    refused("precondition-failed", "hook-evidence-missing"),
    100,
  );
  await claude(
    null,
    "2026-12-01T09:02:00.000Z",
    "wakeflow_prepare_delivery",
    a,
    ok200("committed"),
    600,
  );
  await claude(
    null,
    "2026-12-01T09:03:00.000Z",
    "wakeflow_record_delivery_outcome",
    { ...a, attempt: { status: "sent" }, resolution: { disposition: "accepted" } },
    ok200("recorded"),
    500,
  );
  // 上一次返回之后一个半小时，产品窗口才交回结果；再过十五分钟 Controller 才来看。
  await claude(
    "product",
    "2026-12-01T10:33:01.200Z",
    "wakeflow_import_target_result",
    { ...a, report: { workType: "implementation" } },
    ok200("committed"),
    1200,
  );
  await claude(
    null,
    "2026-12-01T10:48:01.600Z",
    "wakeflow_inspect_target_result_review",
    { ...a, detail: "summary" },
    ok200("current"),
    400,
  );
  await claude(
    null,
    "2026-12-01T10:49:00.000Z",
    "wakeflow_record_implementation_review_decision",
    { ...a, decision: "accept", thenComplete: true },
    ok200("committed"),
    1600,
  );
  await claude(
    null,
    "2026-12-02T07:00:00.000Z",
    "wakeflow_create_demand",
    { mode: "apply" },
    refused("invalid-request", "schema"),
    40,
  );
  await claude(
    null,
    "2026-12-02T09:00:00.000Z",
    "wakeflow_verify",
    {},
    refused("unexpected", "unclassified"),
    3000,
  );
  await claude(
    null,
    "2026-12-02T09:30:00.000Z",
    "wakeflow_maintain_workspace",
    { mode: "recover", action: "reconcile" },
    ok200("recovered"),
    1500,
  );
  const b = { demandId: DEMAND_B };
  await codex(
    null,
    "2026-12-02T08:00:00.000Z",
    "wakeflow_quick_demand",
    { mode: "preview" },
    ok200("ready"),
    300,
  );
  await codex(
    null,
    "2026-12-02T08:00:10.000Z",
    "wakeflow_quick_demand",
    { mode: "apply" },
    ok200("prepared", DEMAND_B),
    2000,
  );
  await codex(null, "2026-12-02T08:00:40.000Z", "wakeflow_status", b, ok200(), 300);
  await codex(
    "test",
    "2026-12-02T08:05:00.000Z",
    "wakeflow_record_evidence",
    { ...b, mode: "apply", selection: { kind: "test-output" } },
    ok200("ready"),
    800,
  );
  const december = usageFile("claude-code", "2026-12");
  const line = (fields: Record<string, unknown>) =>
    appendFileSync(december, `${JSON.stringify(fields)}\n`);
  const base = { v: 1, at: "2026-12-02T10:00:00.000Z", ms: 20, tool: "wakeflow_status", ok: false };
  // 被改过的可选字段：这一行留下，改过的字段当作没有；认不得的成员不碍事；dropped 计入。
  line({
    ...base,
    code: "precondition-failed",
    reason: "/Users/example-user/Private Repo",
    demand: "not-a-demand",
    role: "admin",
    version: "v 1",
    op: "mode=<script>",
    future: { nested: [1, 2] },
    dropped: 3,
  });
  // 四种读不出的行：别的版本、工具名被改成一段路径、不是 JSON、写到一半的末行。
  line({ ...base, v: 2 });
  line({ ...base, tool: "wakeflow_/Users/example-user/secret" });
  appendFileSync(december, "not json at all\n");
  appendFileSync(december, '{"v":1,"at":"2026-12-02T10:00:01.000Z","ms":20,"tool":"wakef');
}

function measure(
  workspace: string,
  overrides: Partial<Parameters<typeof measureUsageWith>[0]> = {},
) {
  return measureUsageWith(
    { workspace, since: null, until: null, timeline: null, scoreboard: null, ...overrides },
    archivesOf(workspace),
  );
}

const ARTIFACT = path.join(process.cwd(), "plugins/claude-code-wakeflow");

const NO_STOPS = { count: 0, open: 0, seconds: 0, longestSeconds: null };
const NOT_RECORDED_QUESTIONS = { count: null, unclassified: 0 };
const gapTotals = (
  targetWorking: readonly [number, number],
  waitingForUser: readonly [number, number],
  other: readonly [number, number],
) => ({
  "target-working": { count: targetWorking[0], seconds: targetWorking[1] },
  "waiting-for-user": { count: waitingForUser[0], seconds: waitingForUser[1] },
  other: { count: other[0], seconds: other[1] },
});

test("读取方照抄的操作表与路径同写入方逐项相同", () => {
  deepEqual(Object.keys(USAGE_OPERATION_UNIVERSE), Object.keys(TOOL_USAGE_OPERATIONS));
  for (const [tool, members] of Object.entries(TOOL_USAGE_OPERATIONS)) {
    deepEqual(
      USAGE_OPERATION_UNIVERSE[tool],
      members.map((entry) => [
        entry.key,
        "path" in entry ? [...entry.values] : Object.keys(entry.present),
      ]),
      tool,
    );
  }
  for (const host of WAKEFLOW_HOST_IDS) {
    equal(`${USAGE_HOSTS_ROOT}/${host}/${USAGE_DIRECTORY_IN_HOST}`, hostUsageRecordsRootRef(host));
  }
});

test("报告的每个数：两个宿主、两个版本、坏行、归档与活动根合在一起", async (t) => {
  const built = fixture(t);
  await populate(built);
  const report = measure(built.workspace);
  equal(report.status, "passed");
  deepEqual(report.window, {
    since: null,
    until: null,
    firstDay: "2026-11-30",
    lastDay: "2026-12-02",
    activeDays: 3,
  });
  deepEqual(report.sources, {
    calls: 18,
    dropped: 3,
    unreadableLines: 4,
    monthFiles: 3,
    fullMonthFiles: 0,
    archives: 2,
    archivesUnreadable: 0,
    ledgerProblem: null,
    incidents: 2,
    hosts: { "claude-code": 14, codex: 4 },
    versions: { "1.4.6": 13, "1.4.7": 4, unknown: 1 },
  });
  deepEqual(report.demands, {
    recorded: 2,
    quick: 1,
    open: 1,
    archived: 2,
    completed: 1,
    cancelled: 1,
    targets: { implementation: 1, test: 1 },
  });
  deepEqual(report.callsPerDemand, {
    allWindows: { median: 5.5, p90: 8 },
    controller: { median: 4.5, p90: 7 },
    quick: { median: 3, p90: 3 },
    readOnlyShare: 2 / 11,
    withoutDemand: 7,
  });
  // D17：一次通过是"接受的那份结果就是第一份结果"（这里第一份被返工）；旧的"第一个决定就是 accept"另给出。
  deepEqual(report.sentBack, {
    decisions: 2,
    sentBack: 1,
    byDecision: { rework: 1, accept: 1 },
    targetsWithResult: 1,
    firstPassAccepted: 0,
    decidedTargets: 1,
    firstDecisionAccept: 0,
  });
  deepEqual(report.time, {
    leadSeconds: { median: 6600, p90: 6600 },
    targetWorkSecondsMedian: 2820,
    reviewSecondsMedian: 330,
  });
  deepEqual(report.waiting, {
    demands: 2,
    medianShareTenMinutes: 6300 / 6540 / 2,
    medianShareOneHour: 5400 / 6540 / 2,
    byKind: gapTotals([1, 5400], [0, 0], [1, 900]),
    stops: { demands: 0, ...NO_STOPS },
    // 1.4.6 与 1.4.7 写的行不记 `waitingOn.party`：不印零。
    questionsParkedForUser: NOT_RECORDED_QUESTIONS,
    parkedAsBlocked: 0,
  });
  deepEqual(report.quality, {
    completedDemands: 1,
    archivesNotRead: 0,
    continuations: { applied: 0, verifiedBug: null, kindNotRecorded: 0 },
    publications: { applied: 0, bug: null, typeNotRecorded: 0 },
    defectsAfterAcceptance: null,
  });
  deepEqual(report.duration, {
    medianMs: 550,
    p90Ms: 2000,
    p99Ms: 3000,
    slowest: [
      { tool: "verify", p90Ms: 3000, calls: 1 },
      { tool: "quick_demand", p90Ms: 2000, calls: 2 },
      { tool: "record_implementation_review_decision", p90Ms: 1600, calls: 1 },
    ],
  });
  deepEqual(report.notOk, {
    calls: 4,
    refusals: [
      { code: "precondition-failed", reason: "hook-evidence-missing", count: 1 },
      { code: "precondition-failed", reason: "unknown", count: 1 },
    ],
    invalidRequests: [{ reason: "schema", count: 1 }],
    failures: [{ code: "unexpected", count: 1 }],
  });
  deepEqual(report.afterRefusal, { followedBySuccess: 1, notFollowed: 2 });
  deepEqual(report.recovery, {
    recoverCalls: { maintain_workspace: 1 },
    rearm: 0,
    idempotentReplays: 0,
    continued: 0,
    previews: 1,
    blockedPreviews: 0,
  });
  deepEqual(report.neverCalled.tools, [
    "publish_requirement",
    "inspect_board",
    "complete_demand",
    "cancel_demand",
    "continue_demand",
    "rearm_delivery",
    "record_test_review_decision",
    "pod",
  ]);
  deepEqual(
    [
      report.neverCalled.toolsKnown,
      report.neverCalled.operationsKnown,
      report.neverCalled.operations.length,
    ],
    // 1.4.8：两个评审决定工具各多记一个成员 `waitingOn.party`（两个取值），续接多记 `continuation.kind`（三个），
    // 发布多记 `package.demandType`（四个）：已知的操作多十一个，都没被调用过。1.4.12：窗口登记多记 inspect 带没带
    // 存活观察（`liveness=present`），又多一个。
    [21, 88, 73],
  );
  ok(report.neverCalled.operations.includes("maintain_workspace mode=apply"));
  equal(report.neverCalled.operations.includes("maintain_workspace mode=recover"), false);
  deepEqual(report.whereCallsGo.slice(0, 4), [
    { tool: "status", calls: 3 },
    { tool: "create_demand", calls: 2 },
    { tool: "prepare_delivery", calls: 2 },
    { tool: "quick_demand", calls: 2 },
  ]);
  deepEqual(report.byRole, { controller: 16, product: 1, design: 0, test: 1 });
  deepEqual(report.perDemand, [
    {
      number: 1,
      state: "archived completed",
      quick: false,
      calls: 8,
      controllerCalls: 7,
      notOk: 1,
      elapsedSeconds: 6540,
      gapsTenMinutes: { count: 2, seconds: 6300, share: 6300 / 6540 },
      gapsOneHour: { count: 1, seconds: 5400, share: 5400 / 6540 },
      gaps: [
        { seconds: 5400, endedBy: "product", tool: "import_target_result", kind: "target-working" },
        {
          seconds: 900,
          endedBy: "controller",
          tool: "inspect_target_result_review",
          kind: "other",
        },
      ],
      gapsByKind: gapTotals([1, 5400], [0, 0], [1, 900]),
      stops: NO_STOPS,
      questionsParkedForUser: NOT_RECORDED_QUESTIONS,
      parkedAsBlocked: 0,
    },
    {
      number: 2,
      state: "open",
      quick: true,
      calls: 3,
      controllerCalls: 2,
      notOk: 0,
      elapsedSeconds: 290,
      gapsTenMinutes: { count: 0, seconds: 0, share: 0 },
      gapsOneHour: { count: 0, seconds: 0, share: 0 },
      gaps: [],
      gapsByKind: gapTotals([0, 0], [0, 0], [0, 0]),
      stops: NO_STOPS,
      questionsParkedForUser: NOT_RECORDED_QUESTIONS,
      parkedAsBlocked: 0,
    },
  ]);
  deepEqual(report.requirements, {
    published: 0,
    secondsMedian: null,
    previewsMedian: null,
    runs: [],
  });
  equal(report.timeline, null);
  equal(report.scoreboard, null);
  equal(report.problem, null);
});

const EXPECTED_REPORT = `Wakeflow usage   2026-11-30 to 2026-12-02 (UTC)   3 active days
Sources: 18 calls recorded (3 dropped, 4 unreadable lines), 2 archives, 2 incidents
Hosts: claude-code 14, codex 4
Artifact versions: 1.4.6 13 calls, 1.4.7 4 calls, unknown 1 call
`;

function assertNoIdentifierOrPath(text: string, workspace: string): void {
  for (const secret of [
    DEMAND_A,
    DEMAND_B,
    DEMAND_D,
    "demand_",
    workspace,
    os.homedir(),
    "/Users/",
    "Private Repo",
    "<script>",
    "not-a-demand",
    "incident_",
  ]) {
    equal(text.includes(secret), false, secret);
  }
}

test("文字报告：总表、每个 Demand 一行的等待表；输出里没有标识与路径", async (t) => {
  const built = fixture(t);
  await populate(built);
  const text = renderUsageReport(measure(built.workspace));
  assertNoIdentifierOrPath(text, built.workspace);
  ok(text.startsWith(EXPECTED_REPORT), text);
  const lines = text.split("\n");
  const row = (label: string): string => lines.find((line) => line.includes(`  ${label}`)) ?? "";
  equal(
    row("Waiting"),
    " 5  Waiting            share of a Demand's elapsed time in gaps of 10 min or more: median 48%",
  );
  deepEqual(lines.slice(lines.indexOf(row("Waiting")) + 1, lines.indexOf(row("Waiting")) + 8), [
    "                       in gaps of 1 h or more: median 41% (2 Demands with two or more calls)",
    "                       gaps of 10 min or more by kind: target working 1 for 1 h 30 min (86%);",
    "                       waiting for user 0; other 1 for 15 min (14%)",
    "                       stops for the user: none; questions parked for the user: not recorded before 1.4.8;",
    "                       results parked as blocked: 0",
    "                       stops count escalations to the user;",
    "                       parked questions count blocked results waiting on the user's answer",
  ]);
  equal(
    row("Requirement phase"),
    "13  Requirement phase  no requirement published from a design window",
  );
  // 只有 1.4.8 之前的行：质量护栏不印零。
  deepEqual(lines.slice(lines.indexOf(row("Quality")), lines.indexOf(row("Quality")) + 3), [
    "14  Quality            defects found after acceptance: not recorded before 1.4.8 (1 completed Demand)",
    "                       applied continuations 0; applied publications 0;",
    "                       their kind and type are not recorded before 1.4.8",
  ]);
  equal(row("Sent back"), " 3  Sent back          1 of 2 decisions (50.0%): rework 1");
  equal(
    row("Time"),
    " 4  Time               publish to archive: median 1 h 50 min, p90 1 h 50 min",
  );
  equal(row("Call duration"), " 6  Call duration      median 0.55 s, p90 2.0 s, p99 3.0 s");
  equal(
    row("Not ok"),
    " 7  Not ok             4 of 18 calls (22.2%): 2 refusals, 1 invalid request, 1 failure",
  );
  equal(row("By window role"), "12  By window role     Controller 16, product 1, design 0, test 1");
  deepEqual(lines.slice(lines.findIndex((line) => line.startsWith("Per Demand"))), [
    "Per Demand (numbered by first recorded call; elapsed is first to last recorded call)",
    "  #  state               calls  Controller  not ok  elapsed      gaps >= 10 min            gaps >= 1 h",
    "  1  archived completed      8           7       1  1 h 49 min   2, 1 h 45 min (96%)       1, 1 h 30 min (83%)",
    "     gaps by kind: target working 1 for 1 h 30 min; waiting for user 0; other 1 for 15 min",
    "     gaps ended: 1 h 30 min by product import_target_result (target working);",
    "     15 min by controller inspect_target_result_review (other)",
    "  2  open (quick)            3           2       0  4 min 50 s   none                      none",
    "",
  ]);
  for (const line of lines) ok(line.length <= 110, line);
});

test("时间线：一个 Demand 的调用按次序，空档单独一行，没有 Demand id 的调用只给计数", async (t) => {
  const built = fixture(t);
  await populate(built);
  const first = measure(built.workspace, { timeline: 1 });
  ok(first.timeline !== null);
  const text = renderUsageTimeline(first.timeline);
  assertNoIdentifierOrPath(text, built.workspace);
  deepEqual(text.split("\n"), [
    "Timeline of Demand 1 (archived completed): 8 calls over 1 h 49 min",
    "   offset  role        tool                                   operation                                            outcome                                    duration",
    "  0:00:00  controller  create_demand                          mode=apply                                           ready                                      0.90 s",
    "  0:00:30  controller  plan_target_task                       taskPackage.workType=implementation                  committed                                  0.70 s",
    "  0:01:00  controller  prepare_delivery                       -                                                    precondition-failed/hook-evidence-missing  0.10 s",
    "  0:02:00  controller  prepare_delivery                       -                                                    committed                                  0.60 s",
    "  0:03:00  controller  record_delivery_outcome                attempt.status=sent,resolution.disposition=accepted  recorded                                   0.50 s",
    "           ... 1 h 30 min without a call ...",
    "  1:33:01  product     import_target_result                   report.workType=implementation                       committed                                  1.2 s",
    "           ... 15 min without a call ...",
    "  1:48:02  controller  inspect_target_result_review           detail=summary                                       current                                    0.40 s",
    "  1:49:00  controller  record_implementation_review_decision  decision=accept,then=complete                        committed                                  1.6 s",
    "Calls without a Demand id recorded in this span (not attributed): status 1",
    "",
  ]);
  const latest = measure(built.workspace, { timeline: "latest" });
  deepEqual(
    [latest.timeline?.demand, latest.timeline?.state, latest.timeline?.calls.length],
    [2, "open", 3],
  );
  deepEqual(
    latest.timeline?.calls.map((entry) => [entry.role, entry.tool, entry.outcome]),
    [
      ["controller", "quick_demand", "prepared"],
      ["controller", "status", "ok"],
      ["test", "record_evidence", "ready"],
    ],
  );
});

test("时间窗只取其中的调用与归档；Demand 的编号不随时间窗变", async (t) => {
  const built = fixture(t);
  await populate(built);
  const late = measure(built.workspace, { since: "2026-12-02T00:00:00Z", timeline: 1 });
  deepEqual(
    late.perDemand.map((row) => row.number),
    [2],
  );
  deepEqual([late.sources.calls, late.sources.archives, late.sources.incidents], [8, 0, 1]);
  deepEqual(late.window.firstDay, "2026-12-02");
  equal(late.status, "failed");
  equal(late.timeline, null);
  equal(
    late.problem,
    "No recorded call for Demand 1 in this window (Demands with recorded calls: 1).",
  );
  const early = measure(built.workspace, { until: "2026-12-01T23:59:59Z" });
  deepEqual(
    early.perDemand.map((row) => row.number),
    [1],
  );
  deepEqual([early.sources.calls, early.sources.archives, early.demands.cancelled], [10, 2, 1]);
});

const DEMAND_C = "demand_cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const DEMAND_E = "demand_eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

/** C 的归档：两个实现目标先升级、先阻塞，测试目标以产品缺陷升级，修复之后完成。 */
function writeStopsArchive(ledger: string): void {
  const decided = (at: string, decision: string, targetTaskId: string, targetResultId: string) =>
    event("review.target-result-decided", at, {
      decision: { decision, targetTaskId, reviewed: { targetResultId } },
    });
  const planned = (at: string, targetTaskId: string, workType: string) =>
    event("tasking.target-task-planned", at, { taskPackage: { targetTaskId, workType } });
  const outcome = (at: string, deliveryId: string) =>
    event("delivery.delivery-outcome-recorded", at, { outcome: { deliveryId } });
  const result = (at: string, deliveryId: string, targetResultId: string, targetTaskId: string) =>
    event("result.target-result-recorded", at, {
      result: { deliveryId, targetResultId, targetTaskId },
    });
  writeArchive(ledger, DEMAND_C, "0000000030", [
    event("publication.demand-published", "2026-12-03T08:59:00.000Z", {}),
    planned("2026-12-03T09:01:00.000Z", "t1", "implementation"),
    planned("2026-12-03T09:02:00.000Z", "t2", "implementation"),
    outcome("2026-12-03T09:04:00.000Z", "d1"),
    outcome("2026-12-03T09:06:00.000Z", "d2"),
    result("2026-12-03T09:40:00.000Z", "d1", "r1", "t1"),
    result("2026-12-03T10:00:00.000Z", "d2", "r2", "t2"),
    decided("2026-12-03T10:01:00.000Z", "escalate", "t1", "r1"),
    decided("2026-12-03T10:22:00.000Z", "accept", "t1", "r1"),
    decided("2026-12-03T10:23:00.000Z", "blocked", "t2", "r2"),
    decided("2026-12-03T10:40:00.000Z", "accept", "t2", "r2"),
    planned("2026-12-03T10:41:00.000Z", "t3", "test"),
    outcome("2026-12-03T10:43:00.000Z", "d3"),
    result("2026-12-03T10:50:00.000Z", "d3", "r3", "t3"),
    decided("2026-12-03T10:51:00.000Z", "escalate", "t3", "r3"),
    outcome("2026-12-03T10:53:00.000Z", "d4"),
    result("2026-12-03T11:10:00.000Z", "d4", "r4", "t2"),
    decided("2026-12-03T11:11:00.000Z", "accept", "t2", "r4"),
    event("lifecycle.demand-completed", "2026-12-03T11:30:00.000Z", {}),
  ]);
}

/**
 * 停下与空档的种类：Demand C 里两个目标并行干活、一次升级等用户回答（中间有一次幂等重放）、一份结果以阻塞搁下
 * （之后有一次被拒的续审；它不是停下）、一次产品缺陷的测试升级（没有问用户：修复之后的完成认出它），最后完成；
 * Demand E 搁下一份结果，再升级，一直没有回答。另有两串 design 调用各以一次发布结束，中间有一次撤回的应用，
 * 末尾一次还没发布。
 */
async function populateStops({ record }: Fixture, workspace: string): Promise<void> {
  writeStopsArchive(path.join(path.dirname(workspace), "ledger"));
  mkdirSync(path.join(workspace, ".wakeflow-active", "current", DEMAND_E));
  const at = (time: string) => `2026-12-03T${time}.000Z`;
  const call = (
    role: Role,
    time: string,
    tool: WakeflowToolName,
    request: Record<string, unknown>,
    outcome: ToolUsageOutcome,
  ) => record("claude-code", role, "1.4.7", at(time), tool, request, outcome, 1000);
  const design = (time: string, request: Record<string, unknown>, outcome: ToolUsageOutcome) =>
    call("design", time, "wakeflow_publish_requirement", request, outcome);
  const preview = { mode: "preview", action: "publish" };
  const publish = { mode: "apply", action: "publish" };
  await call("design", "08:00:00", "wakeflow_inspect_board", { view: "list" }, ok200());
  await design("08:10:00", preview, ok200("ready"));
  await design("08:20:00", preview, ok200("blocked"));
  await design("08:25:00", preview, ok200("ready"));
  await design("08:30:00", publish, ok200());
  await design("13:00:00", preview, ok200("ready"));
  await design("13:05:00", { mode: "apply", action: "withdraw" }, ok200());
  await design("13:10:00", publish, refused("precondition-failed", "plan-drift"));
  await design("13:12:00", preview, ok200("ready"));
  await design("13:15:00", publish, ok200());
  await call("design", "14:00:00", "wakeflow_status", {}, ok200());

  const c = { demandId: DEMAND_C };
  const implementation = { ...c, taskPackage: { workType: "implementation" } };
  const imported = { ...c, report: { workType: "implementation" } };
  const decide = (time: string, decision: string, outcome: ToolUsageOutcome) =>
    call(null, time, "wakeflow_record_implementation_review_decision", { ...c, decision }, outcome);
  const outcomeFile = { ...c, outcome: { file: "outcome.json" } };
  await call(
    null,
    "09:00:00",
    "wakeflow_create_demand",
    { mode: "apply" },
    ok200("ready", DEMAND_C),
  );
  await call(null, "09:01:00", "wakeflow_plan_target_task", implementation, ok200("committed"));
  await call(null, "09:02:00", "wakeflow_plan_target_task", implementation, ok200("committed"));
  await call(null, "09:03:00", "wakeflow_prepare_delivery", c, ok200("committed"));
  await call(null, "09:04:00", "wakeflow_record_delivery_outcome", outcomeFile, ok200("recorded"));
  await call(null, "09:05:00", "wakeflow_prepare_delivery", c, ok200("committed"));
  await call(null, "09:06:00", "wakeflow_record_delivery_outcome", outcomeFile, ok200("recorded"));
  await call("product", "09:40:00", "wakeflow_import_target_result", imported, ok200("committed"));
  await call(
    null,
    "09:41:00",
    "wakeflow_inspect_target_result_review",
    { ...c, detail: "summary" },
    ok200("current"),
  );
  // 并行的第二个目标：上一份导入之后它仍在干活。
  await call("product", "10:00:00", "wakeflow_import_target_result", imported, ok200("committed"));
  await decide("10:01:00", "escalate", ok200("committed"));
  await decide("10:01:30", "escalate", ok200("idempotent"));
  await call(null, "10:02:00", "wakeflow_status", c, ok200());
  const answer = { ...c, action: "record-decision" };
  await call(
    null,
    "10:20:00",
    "wakeflow_continue_demand",
    { ...answer, mode: "preview" },
    ok200("ready"),
  );
  await call(null, "10:21:00", "wakeflow_continue_demand", { ...answer, mode: "apply" }, ok200());
  await decide("10:22:00", "accept", ok200("committed"));
  await decide("10:23:00", "blocked", ok200("committed"));
  await decide("10:24:00", "accept", refused("precondition-failed", "resumption-missing"));
  await decide("10:40:00", "accept", ok200("committed"));
  await call(
    null,
    "10:41:00",
    "wakeflow_plan_target_task",
    { ...c, taskPackage: { workType: "test" } },
    ok200("committed"),
  );
  await call(null, "10:42:00", "wakeflow_prepare_delivery", c, ok200("committed"));
  await call(
    null,
    "10:43:00",
    "wakeflow_record_delivery_outcome",
    { ...c, attempt: { status: "sent" } },
    ok200("recorded"),
  );
  await call(
    "test",
    "10:50:00",
    "wakeflow_import_target_result",
    { ...c, report: { workType: "test" } },
    ok200("committed"),
  );
  await call(
    null,
    "10:51:00",
    "wakeflow_record_test_review_decision",
    { ...c, decision: "escalate" },
    ok200("committed"),
  );
  await call(null, "10:52:00", "wakeflow_prepare_delivery", c, ok200("committed"));
  await call(null, "10:53:00", "wakeflow_record_delivery_outcome", outcomeFile, ok200("recorded"));
  await call("product", "11:10:00", "wakeflow_import_target_result", imported, ok200("committed"));
  await decide("11:11:00", "accept", ok200("committed"));
  await call(null, "11:30:00", "wakeflow_complete_demand", { ...c, mode: "apply" }, ok200());

  const e = { demandId: DEMAND_E };
  await call(
    null,
    "12:00:00",
    "wakeflow_create_demand",
    { mode: "apply" },
    ok200("ready", DEMAND_E),
  );
  await call(
    null,
    "12:01:00",
    "wakeflow_record_implementation_review_decision",
    { ...e, decision: "blocked" },
    ok200("committed"),
  );
  await call(
    null,
    "12:02:00",
    "wakeflow_record_implementation_review_decision",
    { ...e, decision: "escalate" },
    ok200("committed"),
  );
  await call(null, "12:30:00", "wakeflow_status", e, ok200());
}

test("停下等用户、空档的种类与需求阶段：只从前后的记录判断", async (t) => {
  const built = fixture(t);
  await populateStops(built, built.workspace);
  const report = measure(built.workspace);
  const [c, e] = report.perDemand;
  deepEqual(
    [c?.number, c?.state, c?.elapsedSeconds, e?.number, e?.state, e?.elapsedSeconds],
    [1, "archived completed", 9000, 2, "open", 1800],
  );
  deepEqual(c?.gaps, [
    { seconds: 2039, endedBy: "product", tool: "import_target_result", kind: "target-working" },
    { seconds: 1139, endedBy: "product", tool: "import_target_result", kind: "target-working" },
    { seconds: 1139, endedBy: "controller", tool: "complete_demand", kind: "other" },
    { seconds: 1079, endedBy: "controller", tool: "continue_demand", kind: "waiting-for-user" },
    { seconds: 1019, endedBy: "product", tool: "import_target_result", kind: "target-working" },
    {
      seconds: 959,
      endedBy: "controller",
      tool: "record_implementation_review_decision",
      kind: "other",
    },
  ]);
  deepEqual(c?.gapsByKind, gapTotals([3, 4197], [1, 1079], [2, 2098]));
  deepEqual(c?.gapsTenMinutes, { count: 6, seconds: 7374, share: 7374 / 9000 });
  // 升级 10:01:00 到回答的预览开始 10:19:59；搁下的结果与测试升级都不是停下。
  deepEqual(
    [c?.stops, c?.parkedAsBlocked],
    [{ count: 1, open: 0, seconds: 1139, longestSeconds: 1139 }, 1],
  );
  deepEqual(e?.gaps, [
    {
      seconds: 1679,
      endedBy: "controller",
      tool: "status",
      kind: "waiting-for-user",
    },
  ]);
  deepEqual(
    [e?.stops, e?.parkedAsBlocked],
    [{ count: 1, open: 1, seconds: 0, longestSeconds: null }, 1],
  );
  deepEqual(report.waiting.byKind, gapTotals([3, 4197], [2, 2758], [2, 2098]));
  deepEqual(report.waiting.stops, {
    demands: 2,
    count: 2,
    open: 1,
    seconds: 1139,
    longestSeconds: 1139,
  });
  equal(report.waiting.parkedAsBlocked, 2);
  deepEqual(report.requirements, {
    published: 2,
    secondsMedian: 1350,
    previewsMedian: 2.5,
    runs: [
      { seconds: 1800, previews: 3 },
      { seconds: 900, previews: 2 },
    ],
  });

  const text = renderUsageReport(report);
  assertNoIdentifierOrPath(text, built.workspace);
  const lines = text.split("\n");
  const waiting = lines.findIndex((line) => line.startsWith(" 5  Waiting"));
  deepEqual(lines.slice(waiting + 2, waiting + 7), [
    "                       gaps of 10 min or more by kind: target working 3 for 1 h 9 min (46%);",
    "                       waiting for user 2 for 45 min 58 s (30%); other 2 for 34 min 58 s (23%)",
    "                       stops for the user: 2 in 2 Demands (1 open, not timed), 18 min 59 s in total,",
    "                       longest 18 min 59 s; questions parked for the user: not recorded before 1.4.8;",
    "                       results parked as blocked: 2",
  ]);
  const phase = lines.findIndex((line) => line.startsWith("13"));
  deepEqual(lines.slice(phase, phase + 2), [
    "13  Requirement phase  2 requirements published: first design call to the publish apply median 22 min 30 s;",
    "                       previews per publish median 2.5",
  ]);
  deepEqual(lines.slice(lines.findIndex((line) => line.startsWith("Per Demand")) + 2), [
    "  1  archived completed     29          25       1  2 h 30 min   6, 2 h 2 min (82%)        none",
    "     gaps by kind: target working 3 for 1 h 9 min; waiting for user 1 for 17 min 59 s; other 2 for 34 min 58 s",
    "     gaps ended: 33 min 59 s by product import_target_result (target working);",
    "     18 min 59 s by product import_target_result (target working);",
    "     18 min 59 s by controller complete_demand (other);",
    "     17 min 59 s by controller continue_demand (waiting for user);",
    "     16 min 59 s by product import_target_result (target working);",
    "     15 min 59 s by controller record_implementation_review_decision (other)",
    "     stops for the user: 1, 18 min 59 s in total, longest 18 min 59 s",
    "     questions parked for the user: not recorded before 1.4.8",
    "     results parked as blocked: 1",
    "  2  open                    4           4       0  30 min       1, 27 min 59 s (93%)      none",
    "     gaps by kind: target working 0; waiting for user 1 for 27 min 59 s; other 0",
    "     gaps ended: 27 min 59 s by controller status (waiting for user)",
    "     stops for the user: 1 (1 open, not timed)",
    "     questions parked for the user: not recorded before 1.4.8",
    "     results parked as blocked: 1",
    "",
  ]);
  for (const line of lines) ok(line.length <= 110, line);
});

test("四个数：归档了的 Demand 给出归档里的三个数，还开着的照实说，不打印零", async (t) => {
  const built = fixture(t);
  await populateStops(built, built.workspace);
  const archived = measure(built.workspace, { scoreboard: 1 });
  // 这份夹具全是 1.4.7 写的行：搁置的问题与质量护栏照实说没有记下，不印零。
  const notRecordedQuality = {
    completedDemands: 2,
    archivesNotRead: 0,
    continuations: { applied: 0, verifiedBug: null, kindNotRecorded: 0 },
    publications: { applied: 2, bug: null, typeNotRecorded: 2 },
    defectsAfterAcceptance: null,
  };
  deepEqual(archived.scoreboard, {
    demand: 1,
    state: "archived completed",
    stops: { count: 1, open: 0, seconds: 1139, longestSeconds: 1139 },
    questionsParkedForUser: { count: null, unclassified: 1 },
    // D17：t1 先升级、t2 先搁置，随后都在第一份结果上接受，算一次通过；t3 没有被接受。旧的"第一个决定就是
    // accept"在这里是 0 of 3（升级、搁置、升级）。
    archiveProblem: null,
    archive: {
      firstPassAccepted: 2,
      targetsWithResult: 3,
      reviewSecondsMedian: 1320,
      leadSeconds: 9060,
    },
    quality: notRecordedQuality,
  });
  ok(archived.scoreboard !== null);
  const archivedText = renderUsageScoreboard(archived.scoreboard);
  assertNoIdentifierOrPath(archivedText, built.workspace);
  deepEqual(archivedText.split("\n"), [
    "Scoreboard of Demand 1 (archived completed)",
    "  stops for the user              1, 18 min 59 s in total",
    "  questions parked for the user   not recorded before 1.4.8",
    "  accepted on their first result  2 of 3 targets",
    "  median review time              22 min",
    "  publish to archive              2 h 31 min",
    "  defects found after acceptance  not recorded before 1.4.8 (2 completed Demands in this window)",
    "",
  ]);
  const open = measure(built.workspace, { scoreboard: "latest" });
  deepEqual(open.scoreboard, {
    demand: 2,
    state: "open",
    stops: { count: 1, open: 1, seconds: 0, longestSeconds: null },
    questionsParkedForUser: { count: null, unclassified: 1 },
    archiveProblem: null,
    archive: null,
    quality: notRecordedQuality,
  });
  ok(open.scoreboard !== null);
  deepEqual(renderUsageScoreboard(open.scoreboard).split("\n"), [
    "Scoreboard of Demand 2 (open)",
    "  stops for the user              1 (1 open, not timed)",
    "  questions parked for the user   not recorded before 1.4.8",
    "  accepted on their first result  not yet: the Demand is still open",
    "  median review time              not yet: the Demand is still open",
    "  publish to archive              not yet: the Demand is still open",
    "  defects found after acceptance  not recorded before 1.4.8 (2 completed Demands in this window)",
    "",
  ]);
  const both = measure(built.workspace, { scoreboard: 7, timeline: 7 });
  equal(both.status, "failed");
  equal(
    both.problem,
    "No recorded call for Demand 7 in this window (Demands with recorded calls: 2).",
  );
  assertNoIdentifierOrPath(JSON.stringify(archived), built.workspace);
});

const DEMAND_F = "demand_ffffffff-ffff-4fff-8fff-ffffffffffff";

/**
 * 照第一个真实的多仓库 Demand 搭的：两个目标同时在干活，先回来的一份以阻塞搁下，Controller 接着做另一个目标，
 * 八分钟后接受它（与搁下的那份无关）；之后两次升级各等用户回答。
 */
async function populateParkedThenEscalated({ record }: Fixture): Promise<void> {
  const call = (
    role: Role,
    time: string,
    tool: WakeflowToolName,
    request: Record<string, unknown>,
    outcome: ToolUsageOutcome,
  ) =>
    record("claude-code", role, "1.4.7", `2026-12-04T${time}.000Z`, tool, request, outcome, 1000);
  const f = { demandId: DEMAND_F };
  const implementation = { ...f, taskPackage: { workType: "implementation" } };
  const imported = { ...f, report: { workType: "implementation" } };
  const outcomeFile = { ...f, outcome: { file: "outcome.json" } };
  const decide = (time: string, decision: string) =>
    call(
      null,
      time,
      "wakeflow_record_implementation_review_decision",
      { ...f, decision },
      ok200("committed"),
    );
  const answer = (time: string, mode: string, status?: string) =>
    call(
      null,
      time,
      "wakeflow_continue_demand",
      { ...f, mode, action: "record-decision" },
      ok200(status),
    );
  await call(
    null,
    "09:00:00",
    "wakeflow_create_demand",
    { mode: "apply" },
    ok200("ready", DEMAND_F),
  );
  await call(null, "09:01:00", "wakeflow_plan_target_task", implementation, ok200("committed"));
  await call(null, "09:02:00", "wakeflow_plan_target_task", implementation, ok200("committed"));
  await call(null, "09:03:00", "wakeflow_prepare_delivery", f, ok200("committed"));
  await call(null, "09:04:00", "wakeflow_record_delivery_outcome", outcomeFile, ok200("recorded"));
  await call(null, "09:05:00", "wakeflow_prepare_delivery", f, ok200("committed"));
  await call(null, "09:06:00", "wakeflow_record_delivery_outcome", outcomeFile, ok200("recorded"));
  await call("product", "09:30:00", "wakeflow_import_target_result", imported, ok200("committed"));
  await decide("09:31:00", "blocked");
  await call("product", "09:38:00", "wakeflow_import_target_result", imported, ok200("committed"));
  await decide("09:39:00", "accept");
  await decide("09:41:00", "escalate");
  await answer("09:47:00", "preview", "ready");
  await answer("09:48:00", "apply");
  await decide("09:49:00", "accept");
  await decide("09:50:00", "escalate");
  await answer("10:00:30", "preview", "ready");
  await answer("10:01:00", "apply");
  await decide("10:02:00", "accept");
}

test("搁下的结果不是停下：两个目标在途、一份以阻塞搁下、另一份之后接受、再两次升级，是两次停下、一份搁下", async (t) => {
  const built = fixture(t);
  await populateParkedThenEscalated(built);
  const report = measure(built.workspace, { scoreboard: "latest" });
  const [row] = report.perDemand;
  // 两次升级：09:41:00 到 09:46:59，09:50:00 到 10:00:29。搁下之后八分钟的接受不结束任何东西。
  deepEqual(
    [row?.stops, row?.parkedAsBlocked],
    [{ count: 2, open: 0, seconds: 988, longestSeconds: 629 }, 1],
  );
  deepEqual(row?.gaps, [
    { seconds: 1439, endedBy: "product", tool: "import_target_result", kind: "target-working" },
    { seconds: 629, endedBy: "controller", tool: "continue_demand", kind: "waiting-for-user" },
  ]);
  deepEqual([report.waiting.stops.count, report.waiting.parkedAsBlocked], [2, 1]);
  const text = renderUsageReport(report);
  assertNoIdentifierOrPath(text, built.workspace);
  const lines = text.split("\n");
  deepEqual(lines.slice(-4), [
    "     stops for the user: 2, 16 min 28 s in total, longest 10 min 29 s",
    "     questions parked for the user: not recorded before 1.4.8",
    "     results parked as blocked: 1",
    "",
  ]);
  ok(report.scoreboard !== null);
  equal(
    renderUsageScoreboard(report.scoreboard).split("\n")[1],
    "  stops for the user              2, 16 min 28 s in total",
  );
});

const DEMAND_K = "demand_77777777-7777-4777-8777-777777777777";

/**
 * 1.4.12 批 N2 起升级只停被升级的目标：等回答时别的目标的实现规划、投递准备与重发照样成功，不再证明没有升级在等；
 * 测试规划与完成仍证明。一次新写下的升级证明前一次没有问用户（等着时第二次升级被拒），停下从它算起。
 */
test("升级等回答时别的目标照样规划、准备、重发，停下不因此结束；新的升级从它算起；测试规划认出没有问用户的那次", async (t) => {
  const built = fixture(t);
  const call = (time: string, tool: WakeflowToolName, request: object, outcome: ToolUsageOutcome) =>
    built.record(
      "claude-code",
      null,
      "1.4.12",
      `2026-12-07T${time}.000Z`,
      tool,
      { demandId: DEMAND_K, ...request },
      outcome,
      1000,
    );
  const plan = (time: string, workType: string) =>
    call(time, "wakeflow_plan_target_task", { taskPackage: { workType } }, ok200("committed"));
  const escalate = (time: string, tool: WakeflowToolName) =>
    call(time, tool, { decision: "escalate" }, ok200("committed"));
  const answer = (time: string, mode: string) =>
    call(time, "wakeflow_continue_demand", { mode, action: "record-decision" }, ok200("ready"));
  await call("09:00:00", "wakeflow_create_demand", { mode: "apply" }, ok200("ready", DEMAND_K));
  await escalate("09:31:00", "wakeflow_record_implementation_review_decision");
  await plan("09:32:00", "implementation");
  await call("09:33:00", "wakeflow_prepare_delivery", {}, ok200("committed"));
  await call("09:34:00", "wakeflow_rearm_delivery", {}, ok200("rearmed"));
  await answer("09:45:00", "preview");
  // 产品缺陷的测试升级（没有问用户），修复的准备不认出它；之后一次真的升级从它自己算起。
  await escalate("09:50:00", "wakeflow_record_test_review_decision");
  await call("09:51:00", "wakeflow_prepare_delivery", {}, ok200("committed"));
  await escalate("10:10:00", "wakeflow_record_implementation_review_decision");
  await answer("10:20:00", "preview");
  // 又一次产品缺陷的测试升级，随后的测试规划认出它：完成前不算停下。
  await escalate("10:30:00", "wakeflow_record_test_review_decision");
  await plan("10:31:00", "test");
  await call("10:40:00", "wakeflow_complete_demand", { mode: "apply" }, ok200());
  const [row] = measure(built.workspace).perDemand;
  // 09:31:00 到 09:44:59 与 10:10:00 到 10:19:59。
  deepEqual(row?.stops, { count: 2, open: 0, seconds: 1438, longestSeconds: 839 });
});

const DEMAND_G = "demand_99999999-9999-4999-8999-999999999999";
const DEMAND_H = "demand_88888888-8888-4888-8888-888888888888";

/**
 * 1.4.8 起多记的三个成员。12 月 5 日只有 1.4.7 写的行：一次发布、G 的一份搁下的结果、G 的一次续接，三者都没带
 * 新成员。12 月 6 日是 1.4.8：一次类型为 bug 的发布与一次普通发布（另有一次 bug 的预览与一次被拒的应用，都不算），
 * H 的三份搁下的结果（等使用者、等条件、没写等谁），G 以 verified-bug 重开、H 以 optimization 续接（另有一次
 * verified-bug 的预览与一次回答升级的 record-decision，都不算）。12 月 7 日一行 1.4.8 开发构建写的续接没带种类。
 * G 在 12 月 5 日完成归档，H 在 12 月 6 日。
 */
async function populateQuality({ record }: Fixture, workspace: string): Promise<void> {
  const ledger = path.join(path.dirname(workspace), "ledger");
  for (const [demand, day] of [
    [DEMAND_G, "05"],
    [DEMAND_H, "06"],
  ] as const) {
    writeArchive(ledger, demand, "0000000006", [
      event("publication.demand-published", `2026-12-${day}T09:00:00.000Z`, {}),
      event("lifecycle.demand-completed", `2026-12-${day}T12:00:00.000Z`, {}),
    ]);
  }
  const call = (
    version: string,
    role: Role,
    at: string,
    tool: WakeflowToolName,
    request: Record<string, unknown>,
    outcome: ToolUsageOutcome,
  ) => record("claude-code", role, version, `2026-12-${at}.000Z`, tool, request, outcome, 1000);
  const publish = (demandType: string) => ({
    mode: "apply",
    action: "publish",
    package: { demandType, title: "Fix the crash" },
  });
  const blocked = (demandId: string, waitingOn?: Record<string, unknown>) => ({
    demandId,
    decision: "blocked",
    ...(waitingOn === undefined ? {} : { waitingOn }),
  });
  const reopen = (demandId: string, kind?: string) => ({
    demandId,
    mode: "apply",
    action: "continue",
    continuation: { ...(kind === undefined ? {} : { kind }), summary: "Reopen." },
  });
  const review = "wakeflow_record_implementation_review_decision";
  // 12 月 5 日：1.4.7。发布与续接的应用没带种类，搁下的结果没写等谁。
  await call(
    "1.4.7",
    "design",
    "05T08:00:00",
    "wakeflow_publish_requirement",
    { mode: "apply", action: "publish" },
    ok200(),
  );
  await call(
    "1.4.7",
    null,
    "05T09:00:00",
    "wakeflow_create_demand",
    { mode: "apply" },
    ok200("ready", DEMAND_G),
  );
  await call(
    "1.4.7",
    null,
    "05T10:00:00",
    review,
    { demandId: DEMAND_G, decision: "blocked" },
    ok200("committed"),
  );
  await call(
    "1.4.7",
    null,
    "05T13:00:00",
    "wakeflow_continue_demand",
    { demandId: DEMAND_G, mode: "apply", action: "continue" },
    ok200(),
  );
  // 12 月 6 日：1.4.8。
  await call(
    "1.4.8",
    "design",
    "06T08:00:00",
    "wakeflow_publish_requirement",
    { ...publish("bug"), mode: "preview" },
    ok200("ready"),
  );
  await call(
    "1.4.8",
    "design",
    "06T08:01:00",
    "wakeflow_publish_requirement",
    publish("bug"),
    refused("precondition-failed", "plan-drift"),
  );
  await call(
    "1.4.8",
    "design",
    "06T08:02:00",
    "wakeflow_publish_requirement",
    publish("bug"),
    ok200(),
  );
  await call(
    "1.4.8",
    "design",
    "06T08:30:00",
    "wakeflow_publish_requirement",
    publish("requirement"),
    ok200(),
  );
  await call(
    "1.4.8",
    null,
    "06T09:00:00",
    "wakeflow_create_demand",
    { mode: "apply" },
    ok200("ready", DEMAND_H),
  );
  await call(
    "1.4.8",
    null,
    "06T10:00:00",
    review,
    blocked(DEMAND_H, { party: "user", question: "Keep it?" }),
    ok200("committed"),
  );
  await call(
    "1.4.8",
    null,
    "06T10:10:00",
    review,
    blocked(DEMAND_H, { party: "condition" }),
    ok200("committed"),
  );
  await call("1.4.8", null, "06T10:20:00", review, blocked(DEMAND_H), ok200("committed"));
  await call(
    "1.4.8",
    null,
    "06T13:00:00",
    "wakeflow_continue_demand",
    { ...reopen(DEMAND_G, "verified-bug"), mode: "preview" },
    ok200("ready"),
  );
  await call(
    "1.4.8",
    null,
    "06T13:01:00",
    "wakeflow_continue_demand",
    reopen(DEMAND_G, "verified-bug"),
    ok200(),
  );
  await call(
    "1.4.8",
    null,
    "06T13:30:00",
    "wakeflow_continue_demand",
    reopen(DEMAND_H, "optimization"),
    ok200(),
  );
  await call(
    "1.4.8",
    null,
    "06T13:40:00",
    "wakeflow_continue_demand",
    { demandId: DEMAND_H, mode: "apply", action: "record-decision" },
    ok200(),
  );
  // 12 月 7 日：1.4.8 的开发构建在操作表加上续接的种类之前写的一行。版本够新，种类照样算"没记下"。
  await call("1.4.8", null, "07T09:00:00", "wakeflow_continue_demand", reopen(DEMAND_H), ok200());
}

test("质量护栏与搁置的问题：1.4.8 起才记下的数，只有更早的行时不印零，混在一起时只给下限", async (t) => {
  const built = fixture(t);
  await populateQuality(built, built.workspace);
  const day = (from: string, to: string) =>
    measure(built.workspace, {
      since: `2026-12-${from}T00:00:00Z`,
      until: `2026-12-${to}T23:59:59Z`,
    });

  const old = day("05", "05");
  deepEqual(old.quality, {
    completedDemands: 1,
    archivesNotRead: 0,
    continuations: { applied: 1, verifiedBug: null, kindNotRecorded: 1 },
    publications: { applied: 1, bug: null, typeNotRecorded: 1 },
    defectsAfterAcceptance: null,
  });
  deepEqual(old.waiting.questionsParkedForUser, { count: null, unclassified: 1 });
  const oldText = renderUsageReport(old).split("\n");
  const oldQuality = oldText.findIndex((line) => line.startsWith("14"));
  deepEqual(oldText.slice(oldQuality, oldQuality + 3), [
    "14  Quality            defects found after acceptance: not recorded before 1.4.8 (1 completed Demand)",
    "                       applied continuations 1; applied publications 1;",
    "                       their kind and type are not recorded before 1.4.8",
  ]);

  const recent = day("06", "06");
  deepEqual(recent.quality, {
    completedDemands: 1,
    archivesNotRead: 0,
    continuations: { applied: 2, verifiedBug: 1, kindNotRecorded: 0 },
    publications: { applied: 2, bug: 1, typeNotRecorded: 0 },
    defectsAfterAcceptance: 2,
  });
  // 等条件的与没写等谁的搁置都不是问使用者；写于 1.4.8 的行分得清。
  deepEqual(recent.waiting.questionsParkedForUser, { count: 1, unclassified: 0 });
  deepEqual(recent.waiting.parkedAsBlocked, 3);
  const recentText = renderUsageReport(recent);
  assertNoIdentifierOrPath(recentText, built.workspace);
  const recentLines = recentText.split("\n");
  const recentQuality = recentLines.findIndex((line) => line.startsWith("14"));
  deepEqual(recentLines.slice(recentQuality, recentQuality + 3), [
    "14  Quality            defects found after acceptance: 2 (reopened 1,",
    "                       bug requirements 1) over 1 completed Demand",
    "                       applied continuations 2 (verified-bug 1); applied publications 2 (bug 1)",
  ]);
  const stops = recentLines.findIndex((line) => line.includes("stops for the user:"));
  deepEqual(recentLines.slice(stops, stops + 4), [
    "                       stops for the user: none; questions parked for the user: 1;",
    "                       results parked as blocked: 3",
    "                       stops count escalations to the user;",
    "                       parked questions count blocked results waiting on the user's answer",
  ]);
  ok(
    recentText.includes(
      "\n     questions parked for the user: 1\n     results parked as blocked: 3\n",
    ),
  );

  // 整段时间（夹具共有的归档里还有一个完成的 Demand）：两个续接与两个发布记下了种类，两个续接与一个发布没有
  // （写于 1.4.8 之前，或者 1.4.8 的开发构建）。
  const all = measure(built.workspace, { scoreboard: "latest" });
  deepEqual(all.quality, {
    completedDemands: 3,
    archivesNotRead: 0,
    continuations: { applied: 4, verifiedBug: 1, kindNotRecorded: 2 },
    publications: { applied: 3, bug: 1, typeNotRecorded: 1 },
    defectsAfterAcceptance: 2,
  });
  deepEqual(all.waiting.questionsParkedForUser, { count: 1, unclassified: 1 });
  const allLines = renderUsageReport(all).split("\n");
  const allQuality = allLines.findIndex((line) => line.startsWith("14"));
  deepEqual(allLines.slice(allQuality, allQuality + 4), [
    "14  Quality            defects found after acceptance: at least 2 (reopened 1,",
    "                       bug requirements 1) over 3 completed Demands",
    "                       applied continuations 4 (verified-bug 1, 2 written before 1.4.8 without a kind);",
    "                       applied publications 3 (bug 1, 1 written before 1.4.8 without a type)",
  ]);
  const allStops = allLines.findIndex((line) => line.includes("stops for the user:"));
  deepEqual(allLines.slice(allStops, allStops + 3), [
    "                       stops for the user: none;",
    "                       questions parked for the user: at least 1 (1 blocked decision written before 1.4.8,",
    "                       not saying whom it waited for); results parked as blocked: 4",
  ]);
  // Lines of the total table keep the width (the per-Demand table's columns are fixed and not checked here).
  for (const line of allLines.slice(0, allLines.indexOf(""))) ok(line.length <= 110, line);
  for (const line of allLines.slice(allLines.indexOf("") + 1, allQuality + 4)) {
    ok(line.length <= 110, line);
  }
  ok(all.scoreboard !== null);
  deepEqual(renderUsageScoreboard(all.scoreboard).split("\n"), [
    "Scoreboard of Demand 2 (archived completed)",
    "  stops for the user              none",
    "  questions parked for the user   1",
    "  accepted on their first result  0 of 0 targets",
    "  median review time              n/a",
    "  publish to archive              3 h",
    "  defects found after acceptance  at least 2 (reopened 1, bug requirements 1) over 3 completed Demands in this window",
    "",
  ]);
  assertNoIdentifierOrPath(JSON.stringify(all), built.workspace);
});

test("还没有用量文件的工作区：零次调用，并说明记录从什么时候开始", (t) => {
  const built = fixture(t);
  const report = measure(built.workspace);
  deepEqual(
    [report.sources.calls, report.sources.monthFiles, report.demands.recorded, report.status],
    [0, 0, 0, "passed"],
  );
  deepEqual(renderUsageReport(report).split("\n"), [
    "Wakeflow usage   no recorded call   0 active days",
    "Sources: 0 calls recorded (0 dropped, 0 unreadable lines), 2 archives, 2 incidents",
    "No usage file yet: records start with the first call from a window whose server runs",
    "this version, once the host's observations directory exists (after its first hook record).",
    "",
  ]);
  // 配置读不出、目录不在：照样是一份空报告，不是错误。
  const empty = measure(path.join(built.workspace, "absent"));
  deepEqual([empty.sources.calls, empty.sources.archives, empty.status], [0, 0, "passed"]);
});

test("调用窗口的 pod 位置（1.4.10，清单 A6）：带了位置的行按位置分开第 12 行，没带的照旧", async (t) => {
  const built = fixture(t);
  const at = () => new Date("2026-12-03T09:00:00.000Z");
  const recorder = createToolUsageRecorder("claude-code", { role: null, version: "1.4.10" }, at);
  const status = (caller?: {
    role: "controller" | "product";
    podPlacement: "primary" | "worktree";
  }) =>
    recorder.record(built.workspace, {
      tool: "wakeflow_status",
      request: {},
      outcome: ok200(),
      milliseconds: 10,
      ...(caller === undefined ? {} : { caller }),
    });
  await status({ role: "controller", podPlacement: "primary" });
  await status({ role: "controller", podPlacement: "primary" });
  await status({ role: "controller", podPlacement: "worktree" });
  await status({ role: "product", podPlacement: "worktree" });
  // 认不出调用窗口的 Controller 进程与 1.4.10 之前的产品进程：行里没有位置。
  await status();
  await createToolUsageRecorder("claude-code", { role: "product", version: "1.4.9" }, at).record(
    built.workspace,
    { tool: "wakeflow_status", request: {}, outcome: ok200(), milliseconds: 10 },
  );
  const report = measure(built.workspace);
  deepEqual(report.byRole, { controller: 4, product: 2, design: 0, test: 0 });
  deepEqual(report.byRolePlacement, {
    controller: { primary: 2, worktree: 1 },
    product: { primary: 0, worktree: 1 },
    design: { primary: 0, worktree: 0 },
    test: { primary: 0, worktree: 0 },
  });
  const text = renderUsageReport(report);
  assertNoIdentifierOrPath(text, built.workspace);
  const lines = text.split("\n");
  const at12 = lines.findIndex((line) => line.startsWith("12  By window role"));
  deepEqual(lines.slice(at12, at12 + 2), [
    "12  By window role     Controller 4 (primary pod 2 / worktree pod 1 / placement not recorded 1),",
    "                       product 2 (worktree pod 1 / placement not recorded 1), design 0, test 0",
  ]);
});

test("从结果里抄的四样（1.4.12）：读进槽、判断、前沿、责任方与计数；更早的行这几项为 null，对不上词法的当作没有，报告不印它们", async (t) => {
  const built = fixture(t);
  const at = () => new Date("2026-12-07T09:00:00.000Z");
  const recorder = createToolUsageRecorder("claude-code", { role: null, version: "1.4.12" }, at);
  const repository = "repository_33333333-3333-4333-8333-333333333333";
  await recorder.record(built.workspace, {
    tool: "wakeflow_register_window_binding",
    request: { operation: "inspect", liveness: { kind: "unobserved" } },
    outcome: {
      ok: true,
      result: {
        kind: "WakeflowWindowBindingInspection",
        role: "product",
        launchIntent: {
          podPlacement: "worktree",
          root: { kind: "repository", rootId: repository },
        },
        judgment: { condition: "switched", action: "ask-user", reason: "session-switched" },
        next: { frontier: "window-registration", owner: "controller" },
      },
    },
    milliseconds: 10,
  });
  const recording = { recorded: 2, alreadyRecorded: 0, unobserved: 1, blocked: 0, failed: 0 };
  await recorder.record(built.workspace, {
    tool: "wakeflow_import_target_result",
    request: { demandId: DEMAND_B, report: { workType: "implementation" } },
    outcome: {
      ok: true,
      result: { status: "committed", commitRecording: { ...recording, skipped: 0 } },
    },
    milliseconds: 10,
  });
  // 1.4.11 的写入方：同一种调用，行里没有这几项。
  await createToolUsageRecorder("claude-code", { role: null, version: "1.4.11" }, at).record(
    built.workspace,
    { tool: "wakeflow_status", request: {}, outcome: ok200(), milliseconds: 10 },
  );
  // 被改过的成员：槽里塞了路径、判断里有空格、责任方不认得、计数写坏、前沿是一段 UUID。
  appendFileSync(
    built.usageFile("claude-code", "2026-12"),
    `${JSON.stringify({ v: 1, at: "2026-12-07T09:00:01.000Z", ms: 1, tool: "wakeflow_status", ok: true, window: "product:/Users/x", judgment: "a b/c", next: "11111111-1111-4111-8111-111111111111", nextOwner: "everyone", commits: "recorded=2,recorded=3", version: null })}\n`,
  );
  const files = readUsageFiles(built.workspace);
  equal(files.unreadableLines, 0);
  deepEqual(
    files.calls.map((call) => [
      call.tool,
      call.op,
      call.window,
      call.judgment,
      call.next,
      call.nextOwner,
      call.commits,
    ]),
    [
      [
        "register_window_binding",
        "operation=inspect,liveness=present",
        `product:${repository}@worktree`,
        "switched/ask-user/session-switched",
        "window-registration",
        "controller",
        null,
      ],
      [
        "import_target_result",
        "report.workType=implementation",
        null,
        null,
        null,
        null,
        { recorded: 2, unobserved: 1 },
      ],
      ["status", null, null, null, null, null, null],
      ["status", null, null, null, null, null, null],
    ],
  );
  // 报告照旧：这几项不进输出，仓库键也不。
  const text = renderUsageReport(measure(built.workspace));
  assertNoIdentifierOrPath(text, built.workspace);
  equal(text.includes(repository), false);
});

test("读不出的归档不是没有归档：--scoreboard 说读不出并给出原因，完成的 Demand 不把它当作零；账本打不开时照实说", async (t) => {
  const built = fixture(t);
  await populate(built);
  const request = {
    workspace: built.workspace,
    since: null,
    until: null,
    timeline: null,
    scoreboard: 1,
  } as const;
  const byDemand = new Map(archivesOf(built.workspace).byDemand);
  byDemand.delete(DEMAND_A);
  const reason = "wakeflow-demand-event-store/stream-invalid at $commits/2";
  const refused = measureUsageWith(request, {
    byDemand,
    unreadable: new Map([[DEMAND_A, reason]]),
    problem: null,
  });
  deepEqual(
    [refused.perDemand[0]?.state, refused.sources.archives, refused.sources.archivesUnreadable],
    ["archive unreadable", 1, 1],
  );
  deepEqual(
    [
      refused.scoreboard?.archiveProblem,
      refused.scoreboard?.archive,
      refused.quality.archivesNotRead,
    ],
    [reason, null, 1],
  );
  equal(refused.quality.completedDemands, 0);
  ok(refused.scoreboard !== null);
  const refusedText = renderUsageScoreboard(refused.scoreboard);
  assertNoIdentifierOrPath(refusedText, built.workspace);
  deepEqual(refusedText.split("\n").slice(3), [
    "  accepted on their first result  n/a: the archive could not be read strictly",
    "  median review time              n/a: the archive could not be read strictly",
    "  publish to archive              n/a: the archive could not be read strictly",
    `  why the archive was not read    ${reason}`,
    "  defects found after acceptance  not recorded before 1.4.8 (0 completed Demands read strictly in this window, 1 archive not read (not counted))",
    "",
  ]);
  // 账本打不开：不说完成了几个，也不说账本里没有这个 Demand 的归档。
  const problem = "wakeflow-rooted-directory/root-not-found at $ledger";
  const unreadableLedger = measureUsageWith(request, {
    byDemand: new Map(),
    unreadable: new Map(),
    problem,
  });
  deepEqual(
    [
      unreadableLedger.scoreboard?.state,
      unreadableLedger.scoreboard?.archiveProblem,
      unreadableLedger.quality.archivesNotRead,
    ],
    ["unknown", `ledger not readable: ${problem}`, null],
  );
  ok(unreadableLedger.scoreboard !== null);
  deepEqual(renderUsageScoreboard(unreadableLedger.scoreboard).split("\n").slice(-3), [
    `  why the archive was not read    ledger not readable: ${problem}`,
    "  defects found after acceptance  not recorded before 1.4.8 (completed Demands unknown: the Ledger could not be read)",
    "",
  ]);
});

test("时长的写法", () => {
  deepEqual([0, 59, 60, 170, 3599, 3600, 6540, 86_399, 86_400, 190_800].map(formatSeconds), [
    "0 s",
    "59 s",
    "1 min",
    "2 min 50 s",
    "59 min 59 s",
    "1 h",
    "1 h 49 min",
    "23 h 59 min",
    "1 d",
    "2 d 5 h",
  ]);
  equal(formatSeconds(null), "n/a");
});

test("wf metrics usage 的接线：缺省给文字，--json 给同一组数字，归档经制品的运行时读，参数不对即拒绝", async (t) => {
  const built = fixture(t);
  await populate(built);
  const repository = path.dirname(built.workspace);
  const usage = (...args: readonly string[]) =>
    runToolingCli(["metrics", "usage", ...args, "--candidate", ARTIFACT], repository);
  const printed = (await usage("--root", "Workspace", "--timeline", "latest")) as {
    kind: string;
    status: string;
    text: string;
  };
  equal(printed.kind, "WakeflowToolingText");
  equal(printed.status, "passed");
  // 手写的归档文件没有清单与摘要链：运行时的严格读法读不出它们，报告不退回别的读法，照实说出来。
  ok(
    printed.text.startsWith(
      EXPECTED_REPORT.replace(
        "2 archives, 2 incidents\n",
        "0 archives, 2 incidents\nArchives not read strictly: 2 (wf metrics demands names the reasons)\n",
      ),
    ),
    printed.text,
  );
  ok(printed.text.includes("\nTimeline of Demand 2 (open): 3 calls over 4 min 50 s\n"));
  assertNoIdentifierOrPath(printed.text, built.workspace);
  const json = (await usage(
    "--root",
    built.workspace,
    "--json",
    "--since",
    "2026-12-01T00:00:00Z",
  )) as UsageReport;
  equal(json.kind, "WakeflowUsageReport");
  deepEqual(
    [json.sources.calls, json.sources.archives, json.sources.archivesUnreadable],
    [17, 0, 2],
  );
  deepEqual(
    json,
    await measureUsage({
      workspace: built.workspace,
      since: "2026-12-01T00:00:00Z",
      until: null,
      timeline: null,
      scoreboard: null,
      artifact: ARTIFACT,
    }),
  );
  assertNoIdentifierOrPath(JSON.stringify(json), built.workspace);
  const missing = (await usage("--root", built.workspace, "--timeline", "9")) as {
    status: string;
    text: string;
  };
  equal(missing.status, "failed");
  ok(
    missing.text.endsWith(
      "No recorded call for Demand 9 in this window (Demands with recorded calls: 2).\n",
    ),
  );
  // --scoreboard：文字只给那个 Demand 的四个数，--json 带上同一组数。经命令行 Demand 1 的归档在、却读不出：
  // 照实说读不出并给出原因（与 wf metrics demands 印的同一个），不说账本里没有它；读不出的两份不算进完成的
  // Demand，也不当作零。
  const board = (await usage("--root", "Workspace", "--scoreboard", "1")) as {
    status: string;
    text: string;
  };
  equal(board.status, "passed");
  const boardLines = board.text.split("\n");
  deepEqual(boardLines.slice(0, 6), [
    "Scoreboard of Demand 1 (archive unreadable)",
    "  stops for the user              none",
    "  questions parked for the user   not recorded before 1.4.8",
    "  accepted on their first result  n/a: the archive could not be read strictly",
    "  median review time              n/a: the archive could not be read strictly",
    "  publish to archive              n/a: the archive could not be read strictly",
  ]);
  ok(/^ {2}why the archive was not read {4}\S/u.test(boardLines[6] ?? ""), boardLines[6]);
  deepEqual(boardLines.slice(7), [
    "  defects found after acceptance  not recorded before 1.4.8 (0 completed Demands read strictly in this window, 2 archives not read (not counted))",
    "",
  ]);
  ok(!board.text.includes("holds no archive"));
  const boardJson = (await usage(
    "--root",
    "Workspace",
    "--scoreboard",
    "latest",
    "--json",
  )) as UsageReport;
  deepEqual(
    [boardJson.scoreboard?.demand, boardJson.scoreboard?.state, boardJson.scoreboard?.archive],
    [2, "open", null],
  );
  assertNoIdentifierOrPath(JSON.stringify(boardJson), built.workspace);
  const noBoard = (await usage("--root", "Workspace", "--scoreboard", "9")) as {
    status: string;
    text: string;
  };
  equal(noBoard.status, "failed");
  equal(
    noBoard.text,
    "No recorded call for Demand 9 in this window (Demands with recorded calls: 2).\n",
  );
  for (const args of [
    ["metrics", "usage"],
    ["metrics", "usage", "--root", "Workspace", "--dir", "x"],
    ["metrics", "usage", "--root", "Workspace", "--since", "yesterday"],
    ["metrics", "usage", "--root", "Workspace", "--timeline", "0"],
    ["metrics", "usage", "--root", "Workspace", "--timeline", "first"],
    ["metrics", "usage", "--root", "Workspace", "--scoreboard", "0"],
    ["metrics", "usage", "--root", "Workspace", "--scoreboard"],
    ["metrics", "usage", "--root", "Workspace", "--json", "yes"],
  ]) {
    await rejects(runToolingCli(args, repository), /Invalid command/u, args.join(" "));
  }
});
