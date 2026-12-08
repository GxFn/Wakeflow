/**
 * 级别 4（维护者工具，真实子进程与已构建制品，带 `loadSensitive` 标签）：`wf metrics demands`、`next`、`usage`、
 * `census` 与 `table` 只经制品的运行时读归档与工作区（登记 L34、D17，测量清单第 7 节工具批次 1、2、3、5）。
 *
 * 夹具是 lab 的 `judgment` 实验用提交的 Claude Code 制品写出的真工作区与归档（两个目标、一次升级并回答、一次搁置
 * 并回答、一份带依据与一份不带依据的接受、五行"需要你看的"，Beta 报告十个提交、导入时记下八个）。钉住：各行的数
 * 与判断给的种类一致；与宽松解析（`measureArchivedDemand`）在同一归档上相同的那几个数；用量报告读的归档结局与
 * `wf metrics demands` 逐项相同（1.4.11 起同一个读法，D17：原来比对的是 `measureArchivedDemandOutcome` 的"第一个
 * 决定就是 accept"，那个函数随宽松的读法一起去掉了）；Test 半边（没有测试目标、controller-only、三条验收条目、
 * 测试决策一节不是列表）与"提交没有观察到"（十个里八个有观察）；重放的四类与 A2；普查在 lab 工作区上两条落地规则
 * 逐份投递一致，在三份改过 hook 记录的副本里各说出一种分歧（只有准备之前的记录：助手说落地、服务端不说；同一句
 * 提示记了两次：两边指向不同的记录；hook 目录里有一份读不出的记录文件：服务端照样落地、助手读不出），`wf live
 * check` 的落地断言在落地记录读不出的一份副本上未观察（手写的只有写坏记录的那一下，评审 M1 的例外）；整张表按
 * 清单的次序给出各行；文字里没有任何标识与路径。再在一份副本账本里放一个提交被改过的归档、一个没有修订的 Demand
 * 目录、一份坏清单：三个都带原因列出，F10 说出两个读取器的分歧，整次运行照常给出报告。参数的拒绝与制品核对在
 * `archive-metrics.test.ts` 与 `workspace-census.test.ts`。
 *
 * 1.4.12：制品的入口写下的用量行带着显示的 `next`，`next --root` 有 15 步拿它比、与重放的处处相同，四类不变（完成
 * 之前那一行是完成的预览，点名它自己的应用，不算）；Beta 的导入那一行带着它的提交计数。
 */
import { deepEqual, equal, ok } from "node:assert/strict";
import {
  chmodSync,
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
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import {
  type HostHookObservation,
  readHostHookObservations,
  writeHostHookObservation,
} from "../../../src/kernel/hook-observations.js";
import { runToolingCli } from "../../../tooling/cli.js";
import type { LiveCheckReceipt } from "../../../tooling/live/round-check.js";
import { readCheckFacts, rowScope, segmentsOf } from "../../../tooling/live/round-facts.js";
import { liveRunDirectory, readLiveMarkers } from "../../../tooling/live/round-mark.js";
import { evaluateAssertion } from "../../../tooling/live/round-predicates.js";
import { loadRoundRuntime } from "../../../tooling/live/round-runtime.js";
import type { LiveAssertion, LiveRound } from "../../../tooling/live/round-vocabulary.js";
import type { ArchivedDemandReport } from "../../../tooling/metrics/archive-metrics.js";
import type { CatalogueTable } from "../../../tooling/metrics/catalogue-table.js";
import { renderWorkspaceCensus } from "../../../tooling/metrics/census-report-text.js";
import { measureArchivedDemand } from "../../../tooling/metrics/demand-metrics.js";
import type { NextAdherenceReport } from "../../../tooling/metrics/next-adherence.js";
import { readUsageFiles, type UsageReport } from "../../../tooling/metrics/usage-metrics.js";
import type { WorkspaceCensus } from "../../../tooling/metrics/workspace-census.js";
import { loadSensitive } from "../../support/load-sensitive.js";
import { DISPOSABLE_ROOT_OPTIONS } from "../../support/prepared-workspace.js";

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

async function censusOf(workspace: string): Promise<WorkspaceCensus> {
  return (await runToolingCli(
    ["metrics", "census", "--root", workspace, "--json"],
    process.cwd(),
  )) as WorkspaceCensus;
}

/** lab 目录的一份副本（工作区、账本与产品检出；不带制品副本）：普查只读它，各副本可以改 hook 记录。 */
async function labCopy(root: string, base: string, name: string): Promise<string> {
  const copy = path.join(base, name);
  const artifact = path.join(root, "Artifact");
  cpSync(root, copy, {
    recursive: true,
    filter: (source) => source !== artifact && !source.startsWith(`${artifact}${path.sep}`),
  });
  return path.join(copy, "Workspace");
}

async function withHookRoot<Value>(
  workspace: string,
  use: (root: RootedDirectory) => Promise<Value>,
): Promise<Value> {
  const rooted = await RootedDirectory.open(workspace, "$workspace", DISPOSABLE_ROOT_OPTIONS);
  try {
    return await use(rooted);
  } finally {
    await rooted.close();
  }
}

/** 一份投递在产品会话里的落地记录：带许可标识的提示，会话的工作目录不是工作区根（那是 Controller 的回调）。 */
async function productLandingRecord(workspace: string): Promise<HostHookObservation> {
  const records = await withHookRoot(workspace, async (rooted) =>
    readHostHookObservations(rooted, "claude-code", { event: "user-prompt-submit", limit: 16384 }),
  );
  const landing = records.records.find(
    (record) =>
      (record.promptPermitIds?.length ?? 0) > 0 && path.basename(record.cwd) !== "Workspace",
  );
  ok(landing !== undefined);
  return landing;
}

/** hook 目录里这条记录的文件。 */
function recordFile(workspace: string, recordId: string): string {
  const hooks = path.join(
    workspace,
    ".wakeflow-local/runtime/hosts/claude-code/observations/hooks",
  );
  const name = readdirSync(hooks, { recursive: true }).find(
    (entry) => typeof entry === "string" && entry.endsWith(`${recordId}.json`),
  );
  ok(typeof name === "string");
  return path.join(hooks, name);
}

/**
 * 经内核写一条与 `like` 同会话的记录，换一个时刻；提示记录带同一句提示，`stop` 记录不带。返回它的文件。
 */
async function writeRecordLike(
  workspace: string,
  like: HostHookObservation,
  recordedAt: ReturnType<typeof parseUtcInstant>,
  event: "user-prompt-submit" | "stop" = "user-prompt-submit",
): Promise<string> {
  const written = await withHookRoot(workspace, (rooted) =>
    writeHostHookObservation(rooted, {
      hostId: "claude-code",
      event,
      sessionId: like.sessionId,
      cwd: like.cwd,
      recordedAt,
      ...(event === "stop"
        ? {}
        : { promptDigest: like.promptDigest, promptPermitIds: like.promptPermitIds }),
    }),
  );
  return path.join(workspace, ...written.resourceRef.split("/"));
}

/**
 * 把账本里那份归档的提交序列放进活动根，当作一个还开着的 Demand：目录 0700、文件 0600（事件存储的私有节点
 * 政策）。普查经运行时的读取器读它，不经归档的读法。
 */
function openDemandFromArchive(workspace: string, ledger: string): void {
  const revision = revisionOf(ledger);
  const demandId = path.basename(path.dirname(revision));
  const target = path.join(workspace, ".wakeflow-active/current", demandId);
  const commits = path.join(target, "event-sourcing", "commits");
  mkdirSync(commits, { recursive: true, mode: 0o700 });
  for (const directory of [target, path.join(target, "event-sourcing"), commits]) {
    chmodSync(directory, 0o700);
  }
  const source = path.join(revision, "payload", "event-sourcing", "commits");
  for (const name of readdirSync(source)) {
    cpSync(path.join(source, name), path.join(commits, name));
    chmodSync(path.join(commits, name), 0o600);
  }
}

/**
 * `wf live check` 的 Demand 与落地两个谓词读真投递与真归档（1.4.11 批 T2）：手写的标记（没有快照，这种格式驱动者也
 * 可以手写）把 lab 的那一次运行框成 tmux 一轮里 L32 那一行的段，段里第一个开始的 Demand 就是 lab 的那一个。各谓词在
 * lab 工作区与三份改过 hook 记录的副本上判：落地两边一致时通过，两份副本里说出分歧的种类，落地记录读不出的那一份
 * 未观察（T2 修正轮评审 MF1：准备之后的落地记录写坏、准备之前的一条还在）；Demand 的每个量（T2 评审
 * S7(b)：提交的行用到的每一个）在真归档上一例通过、一例不过，测试一半与出路的数在没有测试目标的归档上为零。再经
 * CLI 判提交的那一行：同一句提示记了两次的副本上它通过。
 */
async function judgeLabDeliveries(lab: {
  readonly base: string;
  readonly labStarted: number;
  readonly workspace: string;
  readonly early: string;
  readonly twice: string;
  readonly unread: string;
}): Promise<void> {
  const row = "delivery.l32-same-prompt-twice";
  const directory = liveRunDirectory(lab.base, "lab-run");
  mkdirSync(directory, { recursive: true });
  const marker = (mark: string, at: number, extra: Record<string, unknown>) =>
    `${JSON.stringify({ kind: "WakeflowLiveMarker", schemaVersion: 1, mark, at: new Date(at).toISOString(), ...extra })}\n`;
  writeFileSync(
    path.join(directory, "markers.jsonl"),
    marker("begin", lab.labStarted - 2_000, { round: "tmux-1.4.11", slots: {} }) +
      marker("row", lab.labStarted - 1_000, { row }) +
      marker("end", Date.now(), {}),
  );
  const runtime = await loadRoundRuntime(ARTIFACT);
  const judge = async (workspace: string, assert: readonly LiveAssertion[]) => {
    const round: LiveRound = {
      id: "tmux-1.4.11",
      title: "test",
      transport: "tmux",
      slots: {},
      rows: [{ id: row, title: row, class: 1, setup: "test", demand: { segment: 1 }, assert }],
    };
    const root = await runtime.archive.openRoot(workspace, "$workspace");
    try {
      const facts = await readCheckFacts(
        runtime,
        workspace,
        round,
        readLiveMarkers(directory),
        Date.now(),
        root,
      );
      const marked = segmentsOf(facts).get(row);
      const [liveRow] = round.rows;
      ok(marked !== undefined && liveRow !== undefined);
      const scope = rowScope(facts, liveRow, marked);
      const outcomes = [];
      for (const assertion of assert) outcomes.push(await evaluateAssertion(scope, assertion));
      return outcomes;
    } finally {
      await root.close();
    }
  };
  const agree: LiveAssertion[] = [1, 2].map((delivery) => ({
    kind: "landing",
    delivery,
    server: "landed",
    disagreement: null,
  }));
  const passing: LiveAssertion[] = [
    ...agree,
    { kind: "demand", measure: "outcome", equals: "completed" },
    { kind: "demand", measure: "first-delivery-disposition", equals: "accepted" },
    { kind: "demand", measure: "implementation-accepted", count: 2 },
    { kind: "demand", measure: "escalations-answered", count: { atLeast: 1 } },
    { kind: "demand", measure: "test-deliveries", count: 0 },
    { kind: "demand", measure: "criteria", count: 3 },
    { kind: "demand", measure: "criteria", count: { atMost: 20 } },
    { kind: "demand", measure: "criteria-without-check", count: 3 },
    // 没有测试目标、没有出路：Test 半边的各数为零（不为零的那一边在 `tests/tooling/live/round-demand.load.test.ts`）。
    { kind: "demand", measure: "test-attempts", count: 0 },
    { kind: "demand", measure: "test-step-verdicts", count: 0 },
    { kind: "demand", measure: "test-escalations", count: 0 },
    { kind: "demand", measure: "contract-replacements", count: 0 },
    { kind: "demand", measure: "replacement-accepted", count: 0 },
    { kind: "demand", measure: "steps-citing-returned-evidence", count: 0 },
    { kind: "demand", measure: "steps-citing-other-evidence", count: 0 },
    { kind: "demand", measure: "harness-escalated-failed-steps", count: 0 },
    { kind: "demand", measure: "nudge-prompts-at-import", count: 0 },
    // judgment 实验里一份结果导入时记下一条任务包之外来的提示。
    { kind: "demand", measure: "outside-prompts-at-import", count: 1 },
  ];
  const original = await judge(lab.workspace, passing);
  deepEqual(
    original.map((entry) => entry.verdict),
    passing.map(() => "passed"),
    JSON.stringify(original),
  );
  const failing: LiveAssertion[] = [
    { kind: "demand", measure: "test-deliveries", count: { atLeast: 1 } },
    { kind: "demand", measure: "contract-replacements", count: { atLeast: 1 } },
    { kind: "demand", measure: "first-delivery-disposition", notEquals: "accepted" },
    { kind: "landing", delivery: 1, server: "not-landed" },
    { kind: "demand", measure: "outcome", notEquals: "completed" },
    { kind: "demand", measure: "implementation-accepted", count: { atLeast: 3 } },
    { kind: "demand", measure: "escalations-answered", count: 0 },
    { kind: "demand", measure: "criteria", count: { atLeast: 4 } },
    { kind: "demand", measure: "criteria-without-check", count: 0 },
    { kind: "demand", measure: "test-attempts", count: { atLeast: 1 } },
    { kind: "demand", measure: "test-step-verdicts", count: { atLeast: 1 } },
    { kind: "demand", measure: "test-escalations", count: { atLeast: 1 } },
    { kind: "demand", measure: "replacement-accepted", count: { atLeast: 1 } },
    { kind: "demand", measure: "steps-citing-returned-evidence", count: { atLeast: 1 } },
    { kind: "demand", measure: "steps-citing-other-evidence", count: { atLeast: 1 } },
    { kind: "demand", measure: "harness-escalated-failed-steps", count: { atLeast: 1 } },
    { kind: "demand", measure: "nudge-prompts-at-import", count: { atLeast: 1 } },
    { kind: "demand", measure: "outside-prompts-at-import", count: 0 },
  ];
  const failed = await judge(lab.workspace, failing);
  deepEqual(
    failed.map((entry) => entry.verdict),
    failing.map(() => "failed"),
    JSON.stringify(failed),
  );
  // 两份副本：落地的那一份投递说出分歧，另一份照旧一致。
  const kinds = async (workspace: string) =>
    (await judge(workspace, agree)).map((entry) => /\((.+)\)$/u.exec(entry.detail)?.[1] ?? null);
  deepEqual(await kinds(lab.early), ["helper landed / server not-landed", null]);
  deepEqual(await kinds(lab.twice), ["both landed, different records", null]);
  // 落地记录读不出：提交的 L32 那一行（服务端没落地、助手说落地）与相反的断言都未观察，不拿没读到的去判（MF1）。
  const unreadable = await judge(lab.unread, [
    {
      kind: "landing",
      delivery: 1,
      server: "not-landed",
      disagreement: "helper landed / server not-landed",
    },
    { kind: "landing", delivery: 1, server: "landed" },
  ]);
  deepEqual(
    unreadable.map((entry) => entry.verdict),
    ["not-observed", "not-observed"],
    JSON.stringify(unreadable),
  );
  for (const entry of unreadable) {
    ok(entry.detail.startsWith("the hook records were not read completely ("), entry.detail);
  }
  const receipt = (await runToolingCli(
    ["live", "check", "--run", "lab-run", "--root", lab.twice, "--candidate", ARTIFACT, "--json"],
    lab.base,
  )) as LiveCheckReceipt;
  const judged = receipt.rows.find((entry) => entry.id === row);
  equal(judged?.verdict, "passed", JSON.stringify(judged));
  equal(receipt.status, "incomplete");
  assertNoIdentifierOrPath(JSON.stringify(receipt), lab.base);
}

test("demands, next, usage, census and table read a lab workspace only through the committed artifact's runtime, name every unreadable archive, tell the two landing rules apart and print no identifier", {
  timeout: 240_000,
}, async (t) => {
  if (
    loadSensitive(t, "lab judgment experiment with real product sessions against a built artifact")
  )
    return;
  const { base, repository, root } = fixture(t);
  const labStarted = Date.now();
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
  // 宽松解析（`metrics archive --dir`）也算的那两段时长：在这个归档上相同。
  const loose = measureArchivedDemand(revisionOf(ledger));
  deepEqual(sorted(demand.B3), sorted(loose.targetWorkSeconds.values));
  deepEqual(sorted(demand.C3.eachDecision), sorted(loose.reviewSeconds.values));
  // 用量报告读的归档结局经同一个运行时读出，口径与 demands 逐项相同（D17）。
  const workspace = path.join(root, "Workspace");
  const usage = (await runToolingCli(
    ["metrics", "usage", "--root", workspace, "--json"],
    process.cwd(),
  )) as UsageReport;
  deepEqual(
    [usage.sources.archives, usage.sources.archivesUnreadable, usage.sources.ledgerProblem],
    [1, 0, null],
  );
  deepEqual(
    [
      usage.sentBack.targetsWithResult,
      usage.sentBack.firstPassAccepted,
      usage.sentBack.decidedTargets,
      usage.sentBack.firstDecisionAccept,
      usage.time.leadSeconds.median,
    ],
    [
      demand.C1.targetsWithResult,
      demand.C1.acceptedOnFirstResult,
      demand.C1.decidedTargets,
      demand.C1.firstDecisionAccept,
      demand.D4,
    ],
  );
  // Test 半边：controller-only、没有测试目标；三条验收条目，测试决策一节是一段话而不是按 ac-N 的列表。
  deepEqual(demand.testing, {
    mode: "controller-only",
    criteria: 3,
    keyedChecks: 0,
    unreadable: null,
  });
  deepEqual(demand.designTest.testTargets, []);
  // 第 7 节：Beta 报告十个提交，导入时记下八个；它的改动大小来自提交证据（第一个提交改了 501 个路径）。
  deepEqual(demand.designTest.commitsUnobserved, [{ target: 2, reported: 10, observed: 8 }]);
  deepEqual(report.aggregate.designTest.commitsUnobserved.aboveImportCap, 1);
  const beta = demand.designTest.reviewAgainstSize.find((entry) => entry.target === 2);
  ok(beta !== undefined && beta.commits === 10 && beta.observedCommits === 8);
  ok((beta.files ?? 0) >= 501, String(beta.files));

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
  ok(text.text.includes("\nC6 "));
  ok(text.text.includes("commits not observed: 1 result in 1 Demand"));

  const next = (await runToolingCli(
    ["metrics", "next", "--ledger", ledger, "--json"],
    process.cwd(),
  )) as NextAdherenceReport;
  deepEqual(next.archives, { listed: 1, beforeSince: 0, replayed: 1, unreadable: [] });
  equal(next.since, null);
  const [replayed] = next.demands;
  ok(replayed !== undefined);
  equal(replayed.commits, demand.commits);
  deepEqual(replayed.routeUnavailable, []);
  // 三条验收条目、第一个目标只锚了一部分（1.4.12 批 N1）：规划缺口一直列着，目标还开着时不被选中——第一个目标在
  // 窗口里与搁置着的时候 `next` 照旧点名导入与搁置后的评审；它被接受之后 `next` 点名规划，规划第二个目标是点名的那件
  // （此前路线指着完成，那一条是"没有前沿要它做"）。
  deepEqual(replayed.classes, {
    named: 13,
    "other-frontier": 0,
    "no-frontier": demand.commits - 14,
    "not-called-for": 0,
  });
  deepEqual(replayed.notNextPairs, {});
  equal(replayed.nextPastGap?.length, 0);
  equal(next.aggregate.nextPastGap, 0);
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
  ok(nextText.text.includes("while the planning gap was open (must be 0): 0 steps"));
  ok(nextText.text.includes("\nA2 "));
  // `--since` 在修订 1 之后：那份归档不重放，计入 beforeSince。
  const later = (await runToolingCli(
    ["metrics", "next", "--ledger", ledger, "--since", "2999-01-01T00:00:00Z", "--json"],
    process.cwd(),
  )) as NextAdherenceReport;
  deepEqual(later.archives, { listed: 1, beforeSince: 1, replayed: 0, unreadable: [] });
  deepEqual(later.demands, []);
  equal(next.aggregate.shown, null);
  const shown = (await runToolingCli(
    ["metrics", "next", "--ledger", ledger, "--root", workspace, "--json"],
    process.cwd(),
  )) as NextAdherenceReport;
  deepEqual(shown.aggregate.shown, { steps: 15, differs: 0 });
  deepEqual(shown.demands[0]?.classes, replayed.classes);
  deepEqual(
    readUsageFiles(workspace)
      .calls.filter((call) => call.commits !== null)
      .map((call) => call.commits),
    [{ recorded: 1 }, { recorded: 8, skipped: 2 }],
  );

  // 普查：lab 工作区上两条落地规则逐份投递一致；三份改过 hook 记录的副本各说出一种分歧。
  const census = await censusOf(workspace);
  deepEqual(
    [census.status, census.demands.archived, census.hooks.unreadable, census.F7.deliveries],
    ["passed", 1, 0, 2],
  );
  deepEqual(
    [
      census.F7.deliveriesCompared,
      census.F7.compared,
      census.F7.same,
      census.F7.withoutRecords,
      census.F7.complete,
    ],
    [2, 2, 2, 0, true],
  );
  deepEqual([census.B4.landed, census.B4.endedTurnBeforeImport], [2, 0]);
  ok(
    (census.E5.byRole.controller?.prompts ?? 0) > 0 && (census.E5.byRole.product?.prompts ?? 0) > 0,
  );
  const censusText = (await runToolingCli(
    ["metrics", "census", "--root", workspace],
    process.cwd(),
  )) as { text: string };
  assertNoIdentifierOrPath(censusText.text, base);
  for (const id of ["B4 ", "E5 ", "F7 ", "F8 ", "F9 ", "F11 "]) {
    ok(censusText.text.includes(`\n${id}`), id);
  }

  const landed = await productLandingRecord(workspace);
  const shifted = (record: HostHookObservation, milliseconds: number) =>
    parseUtcInstant(new Date(Date.parse(record.recordedAt) + milliseconds).toISOString());
  // 只有准备之前的记录：服务端自准备时刻起找不到落地，助手不限时间、取到它。
  const early = await labCopy(root, base, "early");
  rmSync(recordFile(early, landed.recordId));
  await writeRecordLike(early, landed, shifted(landed, -3_600_000));
  const earlyCensus = await censusOf(early);
  deepEqual(earlyCensus.F7.byKind, { "helper landed / server not-landed": 1 });
  equal(earlyCensus.F7.disagreements[0]?.number, 1);
  // 同一句提示记了两次：服务端取准备之后最早的一条，助手取最新的一条。
  const twice = await labCopy(root, base, "twice");
  await writeRecordLike(twice, landed, shifted(landed, 1_000));
  deepEqual((await censusOf(twice)).F7.byKind, { "both landed, different records": 1 });
  // 修正轮评审 MF1 的反例：准备之后的落地记录读不出、准备之前的一条还在（手写的只有写坏的那一下）。
  const unread = await labCopy(root, base, "unread");
  await writeRecordLike(unread, landed, shifted(landed, -3_600_000));
  writeFileSync(recordFile(unread, landed.recordId), "{");
  await judgeLabDeliveries({ base, labStarted, workspace, early, twice, unread });
  // 一份读不出的记录文件（早于每份投递）：服务端按时刻筛掉它照样落地，助手读到它整次拒绝。
  const garbled = await labCopy(root, base, "garbled");
  const stray = await writeRecordLike(garbled, landed, shifted(landed, -3_600_000));
  writeFileSync(stray, "{");
  const garbledCensus = await censusOf(garbled);
  deepEqual(
    [garbledCensus.hooks.unreadable, garbledCensus.F7.helperRefuses, garbledCensus.F7.byKind],
    [1, true, { "helper cannot-read / server landed": 2 }],
  );
  // 一份读不出的 stop 记录文件：助手的落地查询只列 user-prompt-submit 的名字，碰不到它，两边照样一致；同一份副本
  // 里落地之后、导入之前写一条 stop：目标在导入之前结束过一轮（B4）。
  const stops = await labCopy(root, base, "stops");
  const brokenStop = await writeRecordLike(stops, landed, shifted(landed, -3_600_000), "stop");
  writeFileSync(brokenStop, "{");
  await writeRecordLike(stops, landed, shifted(landed, 1), "stop");
  const stopsCensus = await censusOf(stops);
  deepEqual(
    [
      stopsCensus.hooks.unreadable,
      stopsCensus.F7.helperRefuses,
      stopsCensus.F7.same,
      stopsCensus.F7.byKind,
    ],
    [1, false, 2, {}],
  );
  deepEqual(
    [stopsCensus.B4.endedTurnBeforeImport, stopsCensus.B4.withoutResult, stopsCensus.B4.turnsEnded],
    [1, 0, 1],
  );
  // 活动根里还开着的 Demand（这里是同一条提交序列）：经运行时的事件存储读取器读出，它的两份投递也比了。
  const open = await labCopy(root, base, "open");
  openDemandFromArchive(open, path.join(path.dirname(open), "ledger"));
  const openCensus = await censusOf(open);
  deepEqual(
    [
      openCensus.demands.archived,
      openCensus.demands.open,
      openCensus.demands.unreadable,
      openCensus.F7.deliveries,
      openCensus.F7.same,
    ],
    [1, 1, [], 4, 4],
  );
  const openText = renderWorkspaceCensus(openCensus);
  ok(openText.includes("Demands: 1 archived, 1 open"), openText);

  // 整张表：清单第 5 节的每一行按次序，算得出的给值，其余写明为什么没有。
  const table = (await runToolingCli(
    ["metrics", "table", "--ledger", ledger, "--root", workspace, "--json"],
    process.cwd(),
  )) as CatalogueTable;
  deepEqual(
    table.rows.map((entry) => entry.id),
    [
      ...["A1", "A2", "A3", "A4", "A5", "A6"],
      ...["B1", "B2", "B3", "B4", "B5"],
      ...["C1", "C2", "C3", "C4", "C5", "C6", "C7", "C8", "C9", "C10", "C11"],
      ...["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8", "D9"],
      ...["E1", "E2", "E3", "E4", "E5", "E6", "E7", "E8", "E9"],
      ...["F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11"],
      ...["G1", "G2", "G3", "G4", "G5", "G6", "G7"],
    ],
  );
  const statusOf = (id: string) => table.rows.find((entry) => entry.id === id)?.status;
  deepEqual(["A1", "B4", "C1", "D6", "E5", "F7", "F10", "C10", "F8", "F1"].map(statusOf), [
    ...["computed", "computed", "computed", "computed", "computed", "computed", "computed"],
    ...["needs a live round", "no tool", "not run here"],
  ]);
  const tableText = (await runToolingCli(
    ["metrics", "table", "--ledger", ledger, "--root", workspace],
    process.cwd(),
  )) as { text: string };
  assertNoIdentifierOrPath(tableText.text, base);
  ok(
    tableText.text.includes("\nF7   2 deliveries compared in 2 comparisons: 2 same, 0 differ"),
    tableText.text,
  );
  const ledgerOnly = (await runToolingCli(
    ["metrics", "table", "--ledger", ledger, "--json"],
    process.cwd(),
  )) as CatalogueTable;
  deepEqual(
    ["A3", "B4", "F7"].map((id) => ledgerOnly.rows.find((entry) => entry.id === id)?.status),
    ["needs --root", "needs --root", "needs --root"],
  );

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
