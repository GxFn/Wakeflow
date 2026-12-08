/**
 * 级别 4（维护者工具）：`wf metrics demands` 与 `wf metrics next` 的接线——参数不对即拒绝，`--candidate` 指向的
 * 目录不是一份与清单相符的制品时不加载任何运行时模块就失败。不起子进程；读真归档的那一半在
 * `archive-metrics.load.test.ts`。1.4.12：`next` 一步之前显示的前沿从用量行里怎么取（行由真的记录器写出；verify、
 * 预览——被阻塞的预览也是——与窗口一级的前沿不算，快速 Demand 的应用按它真的结果形状算，批 R 的评审 MF2、第二眼 F3、
 * F4），显示的前沿与重放的不同时一条提交怎么归类（只比种类，SF3），以及这一条经重放本身接上：一个换上假运行时的
 * 两步归档里，显示的前沿让推进另一个目标的提交算作点名的那件（第二眼 F4）。
 */
import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { WAKEFLOW_PUBLIC_TOOLS } from "../../../src/entrypoints/wakeflow-public-mcp-catalog.js";
import {
  createToolUsageRecorder,
  type ToolUsageOutcome,
} from "../../../src/entrypoints/wakeflow-tool-usage-record.js";
import {
  createRuntimeJsonSchemaValidator,
  type RuntimeJsonSchema,
} from "../../../src/foundation/schema/runtime-json-schema.js";
import { NEXT_FRONTIER_TABLE } from "../../../src/kernel/next-projection.js";
import { runToolingCli } from "../../../tooling/cli.js";
import type { StrictArchive } from "../../../tooling/metrics/archive-reading.js";
import type { ArchiveRuntime } from "../../../tooling/metrics/archive-runtime.js";
import {
  classify,
  DEMAND_NEXT_FRONTIERS,
  replayDemand,
  shownNextBetween,
} from "../../../tooling/metrics/next-adherence.js";
import { readUsageFiles } from "../../../tooling/metrics/usage-metrics.js";

test("the next shown before a commit is the last usage line of that Demand between the two commits from a tool whose next is the Demand's, not verify, a preview or a window or workspace frontier; without one the step is replayed", async (t) => {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-shown-next-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  mkdirSync(path.join(base, ".wakeflow-local/runtime/hosts/claude-code/observations"), {
    recursive: true,
  });
  const demand = "demand_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const other = "demand_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const record = async (
    at: string,
    demandId: string,
    result: Record<string, unknown>,
    tool: "wakeflow_status" | "wakeflow_verify" | "wakeflow_complete_demand" = "wakeflow_status",
  ) => {
    const outcome: ToolUsageOutcome = { ok: true, result: { demandId, ...result } };
    await createToolUsageRecorder(
      "claude-code",
      { role: null, version: "1.4.12" },
      () => new Date(at),
    ).record(base, {
      tool,
      request: tool === "wakeflow_complete_demand" ? { demandId, mode: "preview" } : { demandId },
      outcome,
      milliseconds: 5,
    });
  };
  const shown = (frontier: string | null, owner = "controller") => ({ next: { frontier, owner } });
  await record("2026-12-07T09:00:10.000Z", demand, shown("implementation-delivery-planning"));
  await record("2026-12-07T09:00:20.000Z", demand, shown("implementation-host-effect-execution"));
  // 另一个 Demand 的行、没有责任方的行（更早的写入方）不算。
  await record("2026-12-07T09:00:30.000Z", other, shown("demand-completion-preflight"));
  await record("2026-12-07T09:00:40.000Z", demand, {});
  // verify 的 next 是工作区一级的：门全过时没有前沿，门没过时是维护（评审 MF2 的反例）；status 显示的窗口一级的
  // 前沿也不是这个 Demand 的下一步。
  await record("2026-12-07T09:00:44.000Z", demand, shown(null, "none"), "wakeflow_verify");
  await record(
    "2026-12-07T09:00:46.000Z",
    demand,
    shown("workspace-maintenance"),
    "wakeflow_verify",
  );
  await record("2026-12-07T09:00:48.000Z", demand, shown("window-launch"));
  deepEqual(
    readUsageFiles(base)
      .calls.slice(-3)
      .map((call) => [call.tool, call.demand, call.next, call.nextOwner]),
    [
      ["verify", demand, null, "none"],
      ["verify", demand, "workspace-maintenance", "controller"],
      ["status", demand, "window-launch", "controller"],
    ],
  );
  // 预览的行不算，按模式排除：被阻塞的预览显示 Controller 而没有前沿（`blockedNext`），不排除就读成显示了"没有前沿"。
  await record("2026-12-07T09:00:50.000Z", demand, shown(null), "wakeflow_complete_demand");
  deepEqual(
    [readUsageFiles(base).calls.at(-1)?.op, readUsageFiles(base).calls.at(-1)?.nextOwner],
    ["mode=preview", "controller"],
  );
  // 显示了"没有前沿"：前沿为 null，仍算显示过。
  await record("2026-12-07T09:01:10.000Z", demand, shown(null, "none"));
  // 快速 Demand 的应用显示的是这个 Demand 的 next（请求不带 demandId，行从结果顶层取）；结果是它真的形状（停在
  // 规划那一步），先经工具的结果 Schema 核对（第二眼 F3：建立 Demand 的应用的结果只在 `publication` 里带 id）。
  const quick = {
    kind: "WakeflowQuickDemandMutation",
    schemaVersion: 1,
    tool: "wakeflow_quick_demand",
    mode: "apply",
    status: "stopped",
    stoppedAt: "plan",
    requirementId: "requirement_cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    demandId: demand,
    targetTaskId: null,
    steps: [
      { step: "publish", status: "created" },
      { step: "claim", status: "created" },
      {
        step: "plan",
        status: "refused",
        error: { code: "concurrency-conflict", reason: "stream-revision" },
      },
    ],
    next: {
      subject: { demandId: demand, streamRevision: 1 },
      frontier: "implementation-task-planning",
      owner: "controller",
      suggestedTool: "wakeflow_plan_target_task",
      blockers: [],
    },
  };
  const quickTool = WAKEFLOW_PUBLIC_TOOLS.find((tool) => tool.name === "wakeflow_quick_demand");
  ok(quickTool !== undefined);
  const admitted = createRuntimeJsonSchemaValidator(
    quickTool.resultSchema as unknown as RuntimeJsonSchema<unknown>,
  )(quick);
  ok(admitted.ok, JSON.stringify(admitted));
  await createToolUsageRecorder(
    "claude-code",
    { role: null, version: "1.4.12" },
    () => new Date("2026-12-07T09:02:10.000Z"),
  ).record(base, {
    tool: "wakeflow_quick_demand",
    request: { mode: "apply", title: "t", request: "r", planDigest: "sha256:0" },
    outcome: { ok: true, result: quick },
    milliseconds: 5,
  });
  deepEqual(
    [readUsageFiles(base).calls.at(-1)?.op, readUsageFiles(base).calls.at(-1)?.demand],
    ["mode=apply", demand],
  );
  const calls = readUsageFiles(base).calls;
  const at = (time: string) => Date.parse(`2026-12-07T${time}.000Z`);
  equal(
    shownNextBetween(calls, demand, at("09:02:00"), at("09:03:00")),
    "implementation-task-planning",
  );
  equal(
    shownNextBetween(calls, demand, at("09:00:00"), at("09:01:00")),
    "implementation-host-effect-execution",
  );
  equal(
    shownNextBetween(calls, demand, at("09:00:00"), at("09:00:20")),
    "implementation-delivery-planning",
  );
  equal(shownNextBetween(calls, demand, at("09:01:00"), at("09:02:00")), null);
  equal(shownNextBetween(calls, demand, at("09:00:21"), at("09:01:00")), undefined);
  equal(
    shownNextBetween(calls, other, at("09:00:00"), at("09:01:00")),
    "demand-completion-preflight",
  );
  equal(shownNextBetween(calls, demand, Number.NaN, at("09:01:00")), undefined);
});

test("the frontiers a line may show as the Demand's next are the status route kinds, the recovery, the unreadable planning facts and the continuation", () => {
  const status = WAKEFLOW_PUBLIC_TOOLS.find((tool) => tool.name === "wakeflow_status");
  ok(status !== undefined);
  const defs = (status.resultSchema as unknown as { $defs: Readonly<Record<string, unknown>> })
    .$defs;
  const kinds = new Set<string>();
  const visit = (node: unknown): void => {
    if (typeof node !== "object" || node === null) return;
    const schema = node as Readonly<Record<string, unknown>>;
    if (typeof schema.$ref === "string") {
      visit(defs[schema.$ref.split("/").at(-1) ?? ""]);
      return;
    }
    for (const branch of [schema.oneOf, schema.anyOf].flat()) visit(branch);
    const kind = (schema.properties as { kind?: { enum?: string[]; const?: string } } | undefined)
      ?.kind;
    for (const value of [...(kind?.enum ?? []), ...(kind?.const === undefined ? [] : [kind.const])])
      kinds.add(value);
  };
  visit(defs.frontier);
  equal(kinds.size, 18);
  deepEqual(
    [...kinds, "demand-recovery", "planning-facts-unreadable", "demand-continuation"].sort(),
    [...DEMAND_NEXT_FRONTIERS].sort(),
    "a Demand-level next changed: DEMAND_NEXT_FRONTIERS in tooling/metrics/next-adherence.ts follows the route kinds",
  );
  for (const kind of DEMAND_NEXT_FRONTIERS) ok(Object.hasOwn(NEXT_FRONTIER_TABLE, kind), kind);
});

test("a shown next that differs from the replayed one is compared by kind on every alternative: the commit that advances that kind on another target is the named one", () => {
  const frontier = (kind: string, targetTaskId: string) => ({
    scope: "target",
    kind,
    target: { targetTaskId },
  });
  const route = {
    disposition: "work-available",
    frontiers: [
      frontier("implementation-result-review", "target-1"),
      frontier("implementation-delivery-planning", "target-2"),
    ],
    blockers: [],
  };
  const replayed = {
    frontier: "implementation-result-review",
    owner: "controller",
    suggestedTool: "wakeflow_record_implementation_review_decision",
    subject: { targetTaskId: "target-1" },
  };
  const delivery = {
    advance: { kinds: ["implementation-delivery-planning"], targetTaskId: "target-2" },
  };
  const shown = { ...replayed, frontier: "implementation-delivery-planning" };
  deepEqual(classify(route, shown, delivery, true), {
    class: "named",
    done: "implementation-delivery-planning",
    frontier: "implementation-delivery-planning",
  });
  // 没有显示的行时重放点名 target-1 的评审：target-2 的投递是推进了另一个开着的前沿。
  equal(classify(route, replayed, delivery, false).class, "other-frontier");
  // 取代 target-1 的规划：显示的是 target-1 的评审（重放点名别的），第二个备选（被取代目标的前沿）照种类比上。
  const replacement = {
    advance: {
      kinds: ["implementation-task-planning"],
      targetTaskId: null,
      replaced: { kinds: ["implementation-result-review"], targetTaskId: "target-1" },
    },
  };
  const other = { ...replayed, frontier: "implementation-delivery-planning", subject: {} };
  equal(
    classify(route, { ...other, frontier: "implementation-result-review" }, replacement, true)
      .class,
    "named",
  );
});

test("through the replay: a shown next that differs from the replayed one counts as shown and differing, and a commit that advances the shown kind on another target is the named one", async (t) => {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-shown-replay-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  mkdirSync(path.join(base, ".wakeflow-local/runtime/hosts/claude-code/observations"), {
    recursive: true,
  });
  const demand = "demand_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const at = (time: string) => Date.parse(`2026-12-07T${time}.000Z`);
  // 两条提交：发布；为目标 2 准备投递。第一条之后目标 1 等评审、目标 2 等投递规划，重放的 next 点名目标 1 的评审。
  const route = {
    disposition: "work-available",
    frontiers: [
      {
        scope: "target",
        kind: "implementation-result-review",
        target: { targetTaskId: "target-1" },
      },
      {
        scope: "target",
        kind: "implementation-delivery-planning",
        target: { targetTaskId: "target-2" },
      },
    ],
    blockers: [],
  };
  const replayedNext = {
    frontier: "implementation-result-review",
    owner: "controller",
    suggestedTool: "wakeflow_record_implementation_review_decision",
    subject: { targetTaskId: "target-1" },
  };
  const runtime = {
    auditCommits: (commits: readonly unknown[]) => commits,
    route: async () => ({ route, next: replayedNext, gap: [] }),
  } as unknown as ArchiveRuntime;
  const strict = {
    archiveRef: "archive",
    terminalRevision: 2,
    commits: [{}, {}],
    events: [
      {
        commit: 1,
        revision: 1,
        at: at("09:00:00"),
        event: { eventType: "publication.demand-published", data: {} },
      },
      {
        commit: 2,
        revision: 2,
        at: at("09:01:00"),
        event: {
          eventType: "delivery.delivery-prepared",
          data: {
            envelope: {
              deliveryId: "delivery-2",
              workType: "implementation",
              target: { targetTaskId: "target-2" },
            },
          },
        },
      },
    ],
    history: null,
  } as unknown as StrictArchive;
  await createToolUsageRecorder(
    "claude-code",
    { role: null, version: "1.4.12" },
    () => new Date(at("09:00:30")),
  ).record(base, {
    tool: "wakeflow_status",
    request: { demandId: demand },
    outcome: {
      ok: true,
      result: {
        demandId: demand,
        next: { frontier: "implementation-delivery-planning", owner: "controller" },
      },
    },
    milliseconds: 5,
  });
  const usage = readUsageFiles(base).calls;
  const replay = (lines: typeof usage | null) =>
    replayDemand(runtime, {} as never, {} as never, 1, demand, strict, lines);
  const shown = await replay(usage);
  deepEqual(shown.shown, { steps: 1, differs: 1 });
  deepEqual(shown.steps, [
    {
      commit: 2,
      class: "named",
      next: "implementation-delivery-planning",
      done: "implementation-delivery-planning",
    },
  ]);
  // 没有用量行：重放点名目标 1 的评审，目标 2 的投递是推进了另一个开着的前沿。
  const replayed = await replay(null);
  deepEqual(replayed.shown, { steps: 0, differs: 0 });
  deepEqual(
    replayed.steps.map((step) => [step.class, step.next]),
    [["other-frontier", "implementation-result-review"]],
  );
});

test("demands and next refuse invalid arguments and an artifact that does not match its manifest", async (t) => {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-archive-metrics-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const ledger = path.join(base, "ledger");
  mkdirSync(ledger);
  for (const args of [
    ["metrics", "demands"],
    ["metrics", "next"],
    ["metrics", "demands", "--ledger", ledger, "--root", base],
    ["metrics", "next", "--ledger", ledger, "--dir", base],
    ["metrics", "demands", "--ledger", ledger, "--json", "yes"],
    ["metrics", "next", "--ledger"],
    ["metrics", "next", "--ledger", ledger, "--since", "yesterday"],
    ["metrics", "demands", "--ledger", ledger, "--since", "2026-12-07T00:00:00Z"],
  ]) {
    await rejects(runToolingCli(args, process.cwd()), /Invalid command/u, args.join(" "));
  }
  const notAnArtifact = {
    name: "PluginArtifactCheckError",
    code: "wakeflow-artifact-check-missing",
  };
  await rejects(
    runToolingCli(["metrics", "demands", "--ledger", ledger, "--candidate", base], process.cwd()),
    notAnArtifact,
  );
  await rejects(
    runToolingCli(["metrics", "next", "--ledger", ledger, "--candidate", base], process.cwd()),
    notAnArtifact,
  );
});
