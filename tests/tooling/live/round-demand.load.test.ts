/**
 * 级别 4（维护者工具，真实子进程与已构建制品，带 `loadSensitive` 标签）：`wf live check` 的 Demand 量在一份有测试
 * 目标的真归档上（T2 评审 S7(b)：提交的行用到的每个量一例通过、一例不过）。
 *
 * 夹具是 lab 的 `dual-product` 实验用提交的 Claude Code 制品写出的真工作区与归档：两个产品各一份实现、一份测试投递、
 * 一次尝试、两步各带自己的证据、结局完成。手写的标记（没有快照，这种格式驱动者也可以手写）把 lab 的那一次运行框成
 * 走查一轮里读 Test 半边的那一行的段，开始标记之后第一个开始的 Demand 就是 lab 的那一个。不为零的几个量在这里
 * 通过、改一个数就不过；出路的三个量（升级、换合同、换了的被接受）在这个有测试目标的归档上为零（修正轮评审 SF4）。
 * 没有测试目标的那一边在 `tests/tooling/metrics/archive-metrics.load.test.ts` 的 judgment 归档上，出路连到那一步的
 * 量在 `round-check.test.ts`。最后经内核的写入方写一条 31 天之后的 hook 记录：段早于保留期，`landing` 与别的 hook
 * 谓词一样未观察（修正轮第二次复看 SA：落地记录可能已被修剪，找不到会话不能当作"没落地"）。
 */
import { deepEqual, equal, ok } from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import {
  readHostHookObservations,
  writeHostHookObservation,
} from "../../../src/kernel/hook-observations.js";
import { runToolingCli } from "../../../tooling/cli.js";
import { readCheckFacts, rowScope, segmentsOf } from "../../../tooling/live/round-facts.js";
import { liveRunDirectory, readLiveMarkers } from "../../../tooling/live/round-mark.js";
import { evaluateAssertion } from "../../../tooling/live/round-predicates.js";
import { loadRoundRuntime } from "../../../tooling/live/round-runtime.js";
import type { LiveAssertion, LiveRound } from "../../../tooling/live/round-vocabulary.js";
import { loadSensitive } from "../../support/load-sensitive.js";
import { DISPOSABLE_ROOT_OPTIONS } from "../../support/prepared-workspace.js";

const ARTIFACT = path.join(process.cwd(), "plugins/claude-code-wakeflow");
const ROW = "walk.test-half-read";
const DAY = 24 * 60 * 60 * 1000;

test("the Test half of a real archive passes the walk's measures where they are not zero, fails when a count is changed, and a segment older than the hook retention leaves landing not observed", {
  timeout: 240_000,
}, async (t) => {
  if (
    loadSensitive(
      t,
      "lab dual-product experiment with real product sessions against a built artifact",
    )
  )
    return;
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-live-demand-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const repository = path.join(base, "Reports");
  mkdirSync(repository);
  const root = path.join(base, "Lab");
  const labStarted = Date.now();
  const lab = await runToolingCli(
    ["lab", "run", "--scenario", "dual-product", "--dir", root, "--candidate", ARTIFACT],
    repository,
  );
  equal(lab.status, "passed");
  const workspace = path.join(root, "Workspace");
  const directory = liveRunDirectory(repository, "lab-run");
  mkdirSync(directory, { recursive: true });
  const marker = (mark: string, at: number, extra: Record<string, unknown>) =>
    `${JSON.stringify({ kind: "WakeflowLiveMarker", schemaVersion: 1, mark, at: new Date(at).toISOString(), ...extra })}\n`;
  writeFileSync(
    path.join(directory, "markers.jsonl"),
    marker("begin", labStarted - 2_000, { round: "walk-1.4.11", slots: {} }) +
      marker("row", labStarted - 1_000, { row: ROW }) +
      marker("end", Date.now(), {}),
  );
  const runtime = await loadRoundRuntime(ARTIFACT);
  const judge = async (assert: readonly LiveAssertion[]) => {
    const round: LiveRound = {
      id: "walk-1.4.11",
      title: "test",
      transport: "any",
      slots: {},
      rows: [{ id: ROW, title: ROW, class: 1, setup: "test", demand: { run: 1 }, assert }],
    };
    const rootDirectory = await runtime.archive.openRoot(workspace, "$workspace");
    try {
      const facts = await readCheckFacts(
        runtime,
        workspace,
        round,
        readLiveMarkers(directory),
        Date.now(),
        rootDirectory,
      );
      const marked = segmentsOf(facts).get(ROW);
      const [row] = round.rows;
      if (marked === undefined || row === undefined) throw new Error("Expected the row's segment.");
      const scope = rowScope(facts, row, marked);
      const outcomes = [];
      for (const assertion of assert) outcomes.push(await evaluateAssertion(scope, assertion));
      return outcomes;
    } finally {
      await rootDirectory.close();
    }
  };
  const passing: LiveAssertion[] = [
    { kind: "demand", measure: "outcome", equals: "completed" },
    { kind: "demand", measure: "implementation-accepted", count: 2 },
    { kind: "demand", measure: "test-deliveries", count: 1 },
    { kind: "demand", measure: "test-attempts", count: 1 },
    { kind: "demand", measure: "test-step-verdicts", count: 2 },
    { kind: "demand", measure: "steps-citing-returned-evidence", count: 2 },
    { kind: "demand", measure: "steps-citing-other-evidence", count: 0 },
    // 有测试目标、尝试被接受、没有出路：出路的三个量在这里为零（T2 修正轮评审 SF4；一个归档了的换合同没有便宜的
    // 夹具，它们不为零的第一次读数是走查）。
    { kind: "demand", measure: "test-escalations", count: 0 },
    { kind: "demand", measure: "contract-replacements", count: 0 },
    { kind: "demand", measure: "replacement-accepted", count: 0 },
  ];
  const passed = await judge(passing);
  deepEqual(
    passed.map((entry) => entry.verdict),
    passing.map(() => "passed"),
    JSON.stringify(passed),
  );
  const failing: LiveAssertion[] = [
    { kind: "demand", measure: "test-deliveries", count: 0 },
    { kind: "demand", measure: "test-attempts", count: { atLeast: 2 } },
    { kind: "demand", measure: "test-step-verdicts", count: { atMost: 1 } },
    { kind: "demand", measure: "steps-citing-returned-evidence", count: 0 },
    { kind: "demand", measure: "steps-citing-other-evidence", count: { atLeast: 1 } },
    { kind: "demand", measure: "test-escalations", count: { atLeast: 1 } },
    { kind: "demand", measure: "contract-replacements", count: { atLeast: 1 } },
    { kind: "demand", measure: "replacement-accepted", count: { atLeast: 1 } },
  ];
  const failed = await judge(failing);
  deepEqual(
    failed.map((entry) => entry.verdict),
    failing.map(() => "failed"),
    JSON.stringify(failed),
  );

  // SA：落地两边一致时通过；一条 31 天之后的记录经内核的写入方写下（它的修剪以目录里原来最新的一条为基准，lab 的
  // 记录都留着），段就早于保留期，落地未观察，原因与别的 hook 谓词相同。
  const landing: LiveAssertion[] = [
    { kind: "landing", delivery: 1, server: "landed", disagreement: null },
  ];
  const landed = await judge(landing);
  deepEqual(
    landed.map((entry) => entry.verdict),
    ["passed"],
    JSON.stringify(landed),
  );
  const rooted = await RootedDirectory.open(workspace, "$workspace", DISPOSABLE_ROOT_OPTIONS);
  try {
    const [like] = (await readHostHookObservations(rooted, "claude-code", { limit: 16384 }))
      .records;
    ok(like !== undefined);
    await writeHostHookObservation(rooted, {
      hostId: "claude-code",
      event: "stop",
      sessionId: like.sessionId,
      cwd: like.cwd,
      recordedAt: parseUtcInstant(new Date(Date.now() + 31 * DAY).toISOString()),
    });
  } finally {
    await rooted.close();
  }
  const [aged] = await judge(landing);
  equal(aged?.verdict, "not-observed", JSON.stringify(aged));
  ok(aged?.detail.includes("older than the 30-day retention of hook records"), aged?.detail);
});
