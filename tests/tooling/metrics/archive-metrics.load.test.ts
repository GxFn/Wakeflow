/**
 * 级别 4（维护者工具，真实子进程与已构建制品，带 `loadSensitive` 标签）：`wf metrics demands` 与 `wf metrics next`
 * 只经制品的运行时读归档（登记 L34，测量清单第 7 节工具批次 1、2）。
 *
 * 夹具是 lab 的 `judgment` 实验用提交的 Claude Code 制品写出的真归档（两个目标、一次升级并回答、一次搁置并回答、
 * 一份带依据与一份不带依据的接受、五行"需要你看的"）。钉住：各行的数与判断给的种类一致；与现有的宽松解析
 * （`measureArchivedDemand`、`measureArchivedDemandOutcome`）在同一归档上相同的那几个数；重放的四类与 A2；文字里
 * 没有任何标识与路径。再在一份副本账本里放一个提交被改过的归档、一个没有修订的 Demand 目录、一份坏清单：三个都
 * 带原因列出，F10 说出两个读取器的分歧，整次运行照常给出报告。参数的拒绝与制品核对在 `archive-metrics.test.ts`。
 */
import { deepEqual, equal, ok } from "node:assert/strict";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";
import { runToolingCli } from "../../../tooling/cli.js";
import type { ArchivedDemandReport } from "../../../tooling/metrics/archive-metrics.js";
import {
  measureArchivedDemand,
  measureArchivedDemandOutcome,
} from "../../../tooling/metrics/demand-metrics.js";
import type { NextAdherenceReport } from "../../../tooling/metrics/next-adherence.js";
import { loadSensitive } from "../../support/load-sensitive.js";

const ARTIFACT = path.join(process.cwd(), "plugins/claude-code-wakeflow");
const NO_REVISION = "demand_00000000-0000-4000-8000-000000000000";
const BAD_MANIFEST = "demand_11111111-1111-4111-8111-111111111111";

function fixture(t: TestContext) {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-archive-metrics-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const repository = path.join(base, "Reports");
  mkdirSync(repository);
  return { base, repository, root: path.join(base, "Lab") };
}

/** 任何带 UUID 的标识（Demand、目标、窗口、投递、结果、认领、会话……）、临时根、家目录。 */
const IDENTIFIER = /[a-z-]+_[0-9a-f]{8}-[0-9a-f]{4}-/u;

function assertNoIdentifierOrPath(text: string, base: string): void {
  equal(IDENTIFIER.exec(text)?.[0], undefined);
  for (const secret of [base, os.homedir(), "/Users/"]) equal(text.includes(secret), false, secret);
}

/** 账本里唯一一个归档的最新修订目录。 */
function revisionOf(ledger: string): string {
  const archives = path.join(ledger, "archives");
  const [demand] = readdirSync(archives);
  ok(demand !== undefined);
  const revision = readdirSync(path.join(archives, demand))
    .filter((name) => /^\d{10}$/u.test(name))
    .at(-1);
  ok(revision !== undefined);
  return path.join(archives, demand, revision);
}

const sorted = (values: readonly number[]) => [...values].sort((left, right) => left - right);

/** 副本账本：第 2 条提交的命令摘要改掉一位（格式不变，宽松的读取器照读），再加两个读不出的 Demand 目录。 */
function damagedCopy(ledger: string, base: string): string {
  const damaged = path.join(base, "damaged-ledger");
  cpSync(ledger, damaged, { recursive: true });
  const commit = path.join(
    revisionOf(damaged),
    "payload",
    "event-sourcing",
    "commits",
    "0000000000000002.json",
  );
  const text = readFileSync(commit, "utf8");
  const changed = text.replace(
    /("commandDigest": "sha256:)([0-9a-f])/u,
    (_match, head: string, digit: string) => `${head}${digit === "0" ? "1" : "0"}`,
  );
  ok(changed !== text);
  writeFileSync(commit, changed);
  mkdirSync(path.join(damaged, "archives", NO_REVISION));
  mkdirSync(path.join(damaged, "archives", BAD_MANIFEST, "0000000002"), { recursive: true });
  writeFileSync(
    path.join(damaged, "archives", BAD_MANIFEST, "0000000002", "manifest.json"),
    "{}\n",
  );
  return damaged;
}

test("demands and next read a lab ledger only through the committed artifact's runtime, name every unreadable archive and print no identifier", {
  timeout: 240_000,
}, async (t) => {
  if (
    loadSensitive(t, "lab judgment experiment with real product sessions against a built artifact")
  )
    return;
  const { base, repository, root } = fixture(t);
  const lab = await runToolingCli(
    ["lab", "run", "--scenario", "judgment", "--dir", root, "--candidate", ARTIFACT],
    repository,
  );
  equal(lab.status, "passed");
  const ledger = path.join(root, "ledger");

  const report = (await runToolingCli(
    ["metrics", "demands", "--ledger", ledger, "--json"],
    process.cwd(),
  )) as ArchivedDemandReport;
  equal(report.status, "passed");
  equal(report.candidate.hostId, "claude-code");
  deepEqual(report.archives, { listed: 1, read: 1, unreadable: [] });
  deepEqual(report.F10, { compared: 1, same: 1, differences: [] });
  const [demand] = report.demands;
  ok(demand !== undefined);
  deepEqual(
    [demand.number, demand.outcome, demand.targets],
    [1, "completed", { implementation: 2, test: 0 }],
  );
  deepEqual(
    demand.B1.map((delivery) => [delivery.target, delivery.firstDisposition, delivery.rearms]),
    [
      [1, "accepted", 0],
      [2, "accepted", 0],
    ],
  );
  // 目标 1 先升级（回答之后）再搁置等使用者，带回回答后接受；目标 2 第一份决定就接受。
  deepEqual(demand.C1, {
    targetsWithResult: 2,
    acceptedOnFirstResult: 2,
    decidedTargets: 2,
    firstDecisionAccept: 1,
  });
  deepEqual(
    demand.C2.map((target) => [
      target.target,
      target.results,
      target.reworks,
      target.blocked,
      target.escalations,
    ]),
    [
      [1, 1, 0, 1, 1],
      [2, 1, 0, 0, 0],
    ],
  );
  deepEqual(demand.C4, {
    judgmentFacts: "recorded",
    byKind: {
      "accepted-unchecked": 1,
      "bound-commit-unreported": 1,
      "outside-prompts-undeclared": 1,
      "commits-unobserved": 1,
      "changed-paths-truncated": 1,
    },
    acceptsBeforeJudgmentFacts: 0,
  });
  // 没写依据的那几个与判断提的第一、二种一一对上；写了依据（交出去的事项）的那个不提，这里照样数。
  deepEqual(demand.C5, {
    acceptedUnits: 3,
    targetsNotRecorded: 0,
    acceptedNotMet: { withGrounds: 1, withoutGrounds: 0, by: { target: 1 } },
    acceptedUnchecked: { withGrounds: 0, withoutGrounds: 1 },
    ownNotMetButChecked: 0,
  });
  deepEqual(
    [
      demand.D2.escalations.count,
      demand.D2.escalations.answered,
      demand.D2.escalations.waits.length,
    ],
    [1, 1, 1],
  );
  deepEqual(
    [demand.D2.parks.count, demand.D2.parks.answered, demand.D2.parks.waits.length],
    [1, 1, 1],
  );
  ok(
    demand.D7.every(
      (target) => "host-effect-accepted" in target.seconds && "result-reported" in target.seconds,
    ),
  );
  ok(
    "escalated" in (demand.D7[0]?.seconds ?? {}) &&
      "review-blocked" in (demand.D7[0]?.seconds ?? {}),
  );
  // 现有的宽松解析也算的那几个数：在这个归档上相同。
  const revision = revisionOf(ledger);
  const loose = measureArchivedDemand(revision);
  const outcome = measureArchivedDemandOutcome(revision);
  deepEqual(sorted(demand.B3), sorted(loose.targetWorkSeconds.values));
  deepEqual(sorted(demand.C3.eachDecision), sorted(loose.reviewSeconds.values));
  deepEqual(
    [demand.C1.firstDecisionAccept, demand.C1.decidedTargets, demand.D4],
    [outcome.firstPassAccepted, outcome.decidedTargets, outcome.leadSeconds],
  );

  const text = (await runToolingCli(["metrics", "demands", "--ledger", ledger], process.cwd())) as {
    kind: string;
    text: string;
  };
  equal(text.kind, "WakeflowToolingText");
  assertNoIdentifierOrPath(text.text, base);
  for (const id of [
    "B1 ",
    "B2 ",
    "B3 ",
    "B5 ",
    "C1 ",
    "C2 ",
    "C3 ",
    "C4 ",
    "C5 ",
    "D2 ",
    "D4 ",
    "D7 ",
    "F10 ",
  ]) {
    ok(text.text.includes(`\n${id}`), id);
  }
  ok(text.text.includes("agree on 1 of 1 archive"));

  const next = (await runToolingCli(
    ["metrics", "next", "--ledger", ledger, "--json"],
    process.cwd(),
  )) as NextAdherenceReport;
  deepEqual(next.archives, { listed: 1, replayed: 1, unreadable: [] });
  const [replayed] = next.demands;
  ok(replayed !== undefined);
  equal(replayed.commits, demand.commits);
  deepEqual(replayed.routeUnavailable, []);
  // 规划第二个目标时路线指着完成（路线只在没有实现目标时点名规划）：那一条是"没有前沿要它做"。
  deepEqual(replayed.classes, {
    named: 12,
    "other-frontier": 0,
    "no-frontier": demand.commits - 14,
    "not-called-for": 1,
  });
  deepEqual(replayed.notNextPairs, {
    "demand-completion-preflight -> implementation-task-planning": 1,
  });
  equal(replayed.noFrontier["escalation answer"], 1);
  deepEqual(
    replayed.recurrences.map((entry) => [entry.target, entry.frontier, entry.afterAnswer]),
    [[1, "implementation-result-review", true]],
  );
  const nextText = (await runToolingCli(
    ["metrics", "next", "--ledger", ledger],
    process.cwd(),
  )) as {
    text: string;
  };
  assertNoIdentifierOrPath(nextText.text, base);
  ok(nextText.text.includes("\nA1 "));
  ok(nextText.text.includes("\nA2 "));

  const damaged = damagedCopy(ledger, base);
  const broken = (await runToolingCli(
    ["metrics", "demands", "--ledger", damaged, "--json"],
    process.cwd(),
  )) as ArchivedDemandReport;
  equal(broken.status, "passed");
  deepEqual([broken.archives.listed, broken.archives.read, broken.demands.length], [3, 0, 0]);
  const reasons = broken.archives.unreadable;
  deepEqual(
    reasons.map((entry) => entry.number),
    [1, 2, 3],
  );
  ok(/stream-invalid/u.test(reasons[0]?.reason ?? ""), reasons[0]?.reason);
  equal(reasons[1]?.reason, "no-archive-revision");
  ok(/archive-manifest/u.test(reasons[2]?.reason ?? ""), reasons[2]?.reason);
  assertNoIdentifierOrPath(JSON.stringify(reasons), base);
  equal(broken.F10.compared, 1);
  equal(broken.F10.same, 0);
  ok(
    /^strict reader refused \(.+\); lenient reader read \d+ commits, \d+ events$/u.test(
      broken.F10.differences[0]?.difference ?? "",
    ),
    broken.F10.differences[0]?.difference,
  );
  const brokenNext = (await runToolingCli(
    ["metrics", "next", "--ledger", damaged, "--json"],
    process.cwd(),
  )) as NextAdherenceReport;
  deepEqual(
    [brokenNext.archives.replayed, brokenNext.archives.unreadable.map((entry) => entry.number)],
    [0, [1, 2, 3]],
  );
  const brokenText = (await runToolingCli(
    ["metrics", "demands", "--ledger", damaged],
    process.cwd(),
  )) as {
    text: string;
  };
  assertNoIdentifierOrPath(brokenText.text, base);
  ok(brokenText.text.includes("Demand 2 unreadable: no-archive-revision"));
});
