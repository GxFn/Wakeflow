/**
 * 级别 4（维护者工具）：`wf metrics usage` 的读取与报告（ADR-0034）。纯文件读取，不起子进程。
 *
 * 夹具是一个临时目录里的合成工作区：两个宿主的月文件由真正的记录器写出（所以写入方与读取方的格式在这里
 * 对上），再手工添上读的一方必须扛住的东西——写到一半的末行、不是 JSON 的行、别的版本的行、被改过的字段、
 * 认不得的成员；Ledger 里一个完成的归档与一个取消的归档，活动根里一个还开着的 Demand。钉住报告的每个数、
 * 时间线、时间窗，以及输出里没有任何标识与路径。另外核对读取方照抄的操作表与路径同写入方逐项相同。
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
import {
  measureUsage,
  USAGE_DIRECTORY_IN_HOST,
  USAGE_HOSTS_ROOT,
  USAGE_OPERATION_UNIVERSE,
  type UsageReport,
} from "../../../tooling/metrics/usage-metrics.js";
import {
  formatSeconds,
  renderUsageReport,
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

function writeArchive(
  ledger: string,
  demand: string,
  revision: string,
  events: readonly unknown[],
) {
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
      taskPackage: { workType: "implementation" },
    }),
    event("delivery.delivery-outcome-recorded", "2026-12-01T09:03:00.000Z", {
      outcome: { deliveryId: "d1" },
    }),
    event("result.target-result-recorded", "2026-12-01T10:33:00.000Z", {
      result: { deliveryId: "d1", targetResultId: "r1" },
    }),
    event("review.target-result-decided", "2026-12-01T10:40:00.000Z", decision("rework", "r1")),
    event("delivery.delivery-outcome-recorded", "2026-12-01T10:41:00.000Z", {
      outcome: { deliveryId: "d2" },
    }),
    event("result.target-result-recorded", "2026-12-01T10:45:00.000Z", {
      result: { deliveryId: "d2", targetResultId: "r2" },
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
      taskPackage: { workType: "test" },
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

function measure(workspace: string, overrides: Partial<Parameters<typeof measureUsage>[0]> = {}) {
  return measureUsage({ workspace, since: null, until: null, timeline: null, ...overrides });
}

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
  deepEqual(report.sentBack, {
    decisions: 2,
    sentBack: 1,
    byDecision: { rework: 1, accept: 1 },
    decidedTargets: 1,
    firstPassAccepted: 0,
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
    [21, 76, 61],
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
        { seconds: 5400, endedBy: "product", tool: "import_target_result" },
        { seconds: 900, endedBy: "controller", tool: "inspect_target_result_review" },
      ],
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
    },
  ]);
  equal(report.timeline, null);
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
  equal(
    lines[lines.indexOf(row("Waiting")) + 1],
    "                       in gaps of 1 h or more: median 41% (2 Demands with two or more calls)",
  );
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
    "     gaps ended: 1 h 30 min by product import_target_result; 15 min by controller inspect_target_result_review",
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

test("wf metrics usage 的接线：缺省给文字，--json 给同一组数字，参数不对即拒绝", async (t) => {
  const built = fixture(t);
  await populate(built);
  const repository = path.dirname(built.workspace);
  const printed = (await runToolingCli(
    ["metrics", "usage", "--root", "Workspace", "--timeline", "latest"],
    repository,
  )) as { kind: string; status: string; text: string };
  equal(printed.kind, "WakeflowToolingText");
  equal(printed.status, "passed");
  ok(printed.text.startsWith(EXPECTED_REPORT));
  ok(printed.text.includes("\nTimeline of Demand 2 (open): 3 calls over 4 min 50 s\n"));
  assertNoIdentifierOrPath(printed.text, built.workspace);
  const json = (await runToolingCli(
    ["metrics", "usage", "--root", built.workspace, "--json", "--since", "2026-12-01T00:00:00Z"],
    repository,
  )) as UsageReport;
  equal(json.kind, "WakeflowUsageReport");
  equal(json.sources.calls, 17);
  assertNoIdentifierOrPath(JSON.stringify(json), built.workspace);
  const missing = (await runToolingCli(
    ["metrics", "usage", "--root", built.workspace, "--timeline", "9"],
    repository,
  )) as { status: string; text: string };
  equal(missing.status, "failed");
  ok(
    missing.text.endsWith(
      "No recorded call for Demand 9 in this window (Demands with recorded calls: 2).\n",
    ),
  );
  for (const args of [
    ["metrics", "usage"],
    ["metrics", "usage", "--root", "Workspace", "--dir", "x"],
    ["metrics", "usage", "--root", "Workspace", "--since", "yesterday"],
    ["metrics", "usage", "--root", "Workspace", "--timeline", "0"],
    ["metrics", "usage", "--root", "Workspace", "--timeline", "first"],
    ["metrics", "usage", "--root", "Workspace", "--json", "yes"],
  ]) {
    await rejects(runToolingCli(args, repository), /Invalid command/u, args.join(" "));
  }
});
