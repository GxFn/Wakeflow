/**
 * 级别 4（维护者工具；不起子进程，读已提交制品的运行时）：工作区普查（`wf metrics census`，测量清单第 7 节的
 * 工具批次 3），以及普查与整张表（`wf metrics table`）的参数拒绝；整张表读真账本的那一半在
 * `archive-metrics.load.test.ts`。
 *
 * - 助手的落地规则照写的那一份（`helperLanding`）与两边结论的比对（`landingDisagreement`）：同一会话里摘要相符的
 *   最新一条、没有再取带许可标识的最新一条、不限时间；比对在每个方向上说出种类（只有助手说落地、只有服务端说落地、
 *   助手读不出、同为落地而记录不同）。经真投递与真记录的分歧在 `archive-metrics.load.test.ts`（lab 工作区的副本），
 *   照写的一份与发布的助手字节的对照在 `tests/hosts/claude-code/claude-code-landing-conversed-rule.test.ts`。
 * - 一次性工作区（`durability: "none"` 的根，hook 记录经内核写入）：E5 按窗口角色的会话、提示、压缩与清空，F9 助手
 *   观察目录，F11 草稿与夹具，账本打不开时带原因；文字里没有会话标识与路径；普查不往工作区写任何东西。
 * - hook 记录多于一次读取的上限时，F7 的文字与整张表的 F7 都写明是下界（`at least`），不当作读全了。
 * - 读不出的输入：工作区不在、配置读不出，各带原因给出报告（`status: failed`），不抛出。参数不对即拒绝。
 */
import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { writeHostHookObservation } from "../../../src/kernel/hook-observations.js";
import { runToolingCli } from "../../../tooling/cli.js";
import type { RuntimeHookRecord } from "../../../tooling/metrics/archive-runtime.js";
import { renderWorkspaceCensus } from "../../../tooling/metrics/census-report-text.js";
import {
  helperLanding,
  landingDisagreement,
  measureWorkspaceCensus,
} from "../../../tooling/metrics/workspace-census.js";
import {
  createMinimalWakeflowConfig,
  serializeWakeflowConfigFixture,
} from "../../configuration/wakeflow-config.fixture.js";
import { DISPOSABLE_ROOT_OPTIONS } from "../../support/prepared-workspace.js";

const ARTIFACT = path.join(process.cwd(), "plugins/claude-code-wakeflow");
const RUNTIME = [".wakeflow-local", "runtime", "hosts", "claude-code"];
const DIGEST = `sha256:${"1".repeat(64)}`;
const PERMIT = "target-delivery_11111111-1111-4111-8111-111111111111";

function record(
  recordId: string,
  recordedAt: string,
  overrides: Partial<RuntimeHookRecord> = {},
): RuntimeHookRecord {
  return {
    recordId,
    event: "user-prompt-submit",
    sessionId: "session",
    cwd: "/workspace",
    recordedAt,
    promptDigest: DIGEST,
    promptPermitIds: [PERMIT],
    startSource: null,
    ...overrides,
  };
}

test("the helper's rule takes the latest matching record of the session, digest first, then the permit id, with no time bound", () => {
  const before = record("before", "2026-12-01T09:00:00.000Z");
  const after = record("after", "2026-12-01T10:00:00.000Z");
  const altered = record("altered", "2026-12-01T11:00:00.000Z", { promptDigest: null });
  const picked = (records: readonly RuntimeHookRecord[], permits: readonly string[]) => {
    const landed = helperLanding(records, DIGEST, permits);
    return landed === null ? null : [landed.record.recordId, landed.match];
  };
  deepEqual(picked([before, after, altered], [PERMIT]), ["after", "digest"]);
  // 只有被宿主改过的那条：按许可标识认它；prompt 里没有许可行时认不出。
  deepEqual(picked([altered], [PERMIT]), ["altered", "identity"]);
  equal(picked([altered], []), null);
  // 不限时间：签发之前的那条也算（服务端从准备时刻起才算，这是两边分歧的第一种）。
  deepEqual(picked([before], [PERMIT]), ["before", "digest"]);
  equal(picked([], [PERMIT]), null);
  // 发布的助手字节与这一份在同一组向量上的对照在 claude-code-landing-conversed-rule.test.ts。
});

test("two landing verdicts disagree in each direction, and agree when both land on one record or neither lands", () => {
  const first = record("first", "2026-12-01T10:00:00.000Z");
  const second = record("second", "2026-12-01T10:00:01.000Z");
  const landed = (picked: RuntimeHookRecord) => ({ verdict: "landed" as const, record: picked });
  const notLanded = { verdict: "not-landed" as const, record: null };
  const cannotRead = { verdict: "cannot-read" as const, record: null };
  equal(landingDisagreement(landed(first), notLanded), "helper landed / server not-landed");
  equal(landingDisagreement(notLanded, landed(first)), "helper not-landed / server landed");
  equal(landingDisagreement(cannotRead, landed(first)), "helper cannot-read / server landed");
  equal(landingDisagreement(landed(first), cannotRead), "helper landed / server cannot-read");
  equal(landingDisagreement(landed(second), landed(first)), "both landed, different records");
  equal(landingDisagreement(landed(first), landed(first)), null);
  equal(landingDisagreement(notLanded, notLanded), null);
});

interface Workspace {
  readonly base: string;
  readonly root: string;
}

function workspaceFixture(t: TestContext): Workspace {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-census-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = path.join(base, "workspace");
  for (const directory of ["Design/drafts", "Test/fixtures", "../ProductA", "../Elsewhere"]) {
    mkdirSync(path.join(root, directory), { recursive: true });
  }
  const config = createMinimalWakeflowConfig();
  config.storage = { ledgerRoot: "../ledger" };
  writeFileSync(path.join(root, "wakeflow.config.json"), serializeWakeflowConfigFixture(config));
  mkdirSync(path.join(root, ...RUNTIME, "observations", "hooks"), { recursive: true, mode: 0o700 });
  return { base, root };
}

async function writeRecords(
  root: string,
  records: readonly Readonly<{
    sessionId: string;
    cwd: string;
    at: string;
    event: "session-start" | "user-prompt-submit" | "stop";
    startSource?: string;
  }>[],
): Promise<void> {
  const rooted = await RootedDirectory.open(root, "$workspace", DISPOSABLE_ROOT_OPTIONS);
  try {
    for (const entry of records) {
      await writeHostHookObservation(rooted, {
        hostId: "claude-code",
        event: entry.event,
        sessionId: entry.sessionId,
        cwd: entry.cwd,
        recordedAt: parseUtcInstant(`2026-12-01T${entry.at}.000Z`),
        ...(entry.startSource === undefined ? {} : { startSource: entry.startSource }),
      });
    }
  } finally {
    await rooted.close();
  }
}

const SESSIONS = {
  controller: "0a0a0a0a-1111-4111-8111-111111111111",
  design: "0b0b0b0b-2222-4222-8222-222222222222",
  product: "0c0c0c0c-3333-4333-8333-333333333333",
  other: "0d0d0d0d-4444-4444-8444-444444444444",
};

/** 一棵目录树里的文件名（相对路径）与修改时刻：普查前后逐项相同，证明它没有写任何东西。 */
function snapshot(directory: string): readonly string[] {
  return readdirSync(directory, { recursive: true })
    .map(String)
    .sort()
    .map((name) => `${name} ${statSync(path.join(directory, name)).mtimeMs}`);
}

test("a disposable workspace yields the census rows without writing into it: roles from the window roots, helper files, drafts and fixtures", async (t) => {
  const { base, root } = workspaceFixture(t);
  const product = path.join(base, "ProductA");
  await writeRecords(root, [
    {
      sessionId: SESSIONS.controller,
      cwd: root,
      at: "09:00:00",
      event: "session-start",
      startSource: "startup",
    },
    { sessionId: SESSIONS.controller, cwd: root, at: "09:01:00", event: "user-prompt-submit" },
    { sessionId: SESSIONS.controller, cwd: root, at: "09:02:00", event: "user-prompt-submit" },
    {
      sessionId: SESSIONS.controller,
      cwd: root,
      at: "09:03:00",
      event: "session-start",
      startSource: "compact",
    },
    { sessionId: SESSIONS.controller, cwd: root, at: "09:04:00", event: "user-prompt-submit" },
    { sessionId: SESSIONS.controller, cwd: root, at: "09:05:00", event: "stop" },
    {
      sessionId: SESSIONS.design,
      cwd: path.join(root, "Design"),
      at: "09:10:00",
      event: "user-prompt-submit",
    },
    {
      sessionId: SESSIONS.product,
      cwd: product,
      at: "09:20:00",
      event: "session-start",
      startSource: "clear",
    },
    { sessionId: SESSIONS.product, cwd: product, at: "09:21:00", event: "user-prompt-submit" },
    { sessionId: SESSIONS.product, cwd: product, at: "09:22:00", event: "user-prompt-submit" },
    {
      sessionId: SESSIONS.other,
      cwd: path.join(base, "Elsewhere"),
      at: "09:30:00",
      event: "user-prompt-submit",
    },
  ]);
  const helper = path.join(root, ...RUNTIME, "observations", "helper");
  mkdirSync(helper, { recursive: true });
  const now = Date.parse("2026-12-02T12:00:00.000Z");
  for (const [name, bytes] of [
    ["a.json", 10],
    ["b.json", 30],
  ] as const) {
    writeFileSync(path.join(helper, name), "x".repeat(bytes));
    utimesSync(path.join(helper, name), new Date(now - 7_200_000), new Date(now - 7_200_000));
  }
  writeFileSync(path.join(root, "Design/drafts/requirement.md"), "# draft\n");
  writeFileSync(path.join(root, "Test/fixtures/one.json"), "{}");
  writeFileSync(path.join(root, "Test/fixtures/two.json"), "[]");
  const before = snapshot(root);

  const census = await measureWorkspaceCensus({ workspace: root, artifact: ARTIFACT, now });
  equal(census.status, "passed");
  equal(census.problem, null);
  deepEqual(
    [census.hooks.records, census.hooks.sessions, census.hooks.unreadable, census.hooks.complete],
    [11, 4, 0, true],
  );
  deepEqual([census.hooks.oldestDay, census.hooks.newestDay], ["2026-12-01", "2026-12-01"]);
  // 账本目录不在：带原因，普查照常给出其余各行。
  ok(census.demands.ledgerProblem !== null);
  deepEqual([census.demands.archived, census.demands.open, census.F7.deliveries], [0, 0, 0]);
  deepEqual(census.E5.byRole, {
    controller: { sessions: 1, prompts: 3, compactions: 1, clears: 0, maxPromptsPerSession: 3 },
    design: { sessions: 1, prompts: 1, compactions: 0, clears: 0, maxPromptsPerSession: 1 },
    product: { sessions: 1, prompts: 2, compactions: 0, clears: 1, maxPromptsPerSession: 2 },
    other: { sessions: 1, prompts: 1, compactions: 0, clears: 0, maxPromptsPerSession: 1 },
  });
  deepEqual(census.F9, { present: true, files: 2, bytes: 40, oldestAgeSeconds: 7200 });
  deepEqual(
    census.F11.map((entry) => [entry.surface, entry.directory, entry.present, entry.files]),
    [
      ["design", "drafts", true, 1],
      ["test", "harnesses", false, 0],
      ["test", "fixtures", true, 2],
    ],
  );
  deepEqual(
    census.notMeasured.map((entry) => entry.id),
    ["F8"],
  );
  deepEqual(snapshot(root), before);

  const text = renderWorkspaceCensus(census);
  for (const secret of [
    ...Object.values(SESSIONS),
    base,
    os.homedir(),
    "/Users/",
    "window_",
    "demand_",
  ]) {
    equal(text.includes(secret), false, secret);
  }
  for (const id of ["B4 ", "E5 ", "F7 ", "F8 ", "F9 ", "F11 "]) ok(text.includes(`\n${id}`), id);
  ok(
    text.includes(
      "controller 1 session, 3 prompts (at most 3 in one session), 1 compaction, 0 clears",
    ),
  );
  for (const line of text.split("\n")) ok(line.length <= 112, line);
  // 读到上限（最新的记录没读）时 F7 不当作读全：写明不全，各个数前面是 at least。
  equal(census.F7.complete, true);
  equal(text.includes("incomplete"), false);
  const truncated = renderWorkspaceCensus({ ...census, F7: { ...census.F7, complete: false } });
  ok(truncated.includes("incomplete: the prompt records reached the reading cap"), truncated);
  ok(truncated.includes("at least 0 without a kept record"), truncated);
  for (const line of truncated.split("\n")) ok(line.length <= 112, line);

  // 有了（空的）账本：没有归档，也没有原因。
  mkdirSync(path.join(base, "ledger", "archives"), { recursive: true });
  const withLedger = await measureWorkspaceCensus({ workspace: root, artifact: ARTIFACT, now });
  deepEqual([withLedger.demands.ledgerProblem, withLedger.demands.archived], [null, 0]);
});

test("a workspace that cannot be read is reported with its reason, not a crash", async (t) => {
  const { base, root } = workspaceFixture(t);
  const missing = await measureWorkspaceCensus({
    workspace: path.join(base, "absent"),
    artifact: ARTIFACT,
  });
  equal(missing.status, "failed");
  ok(missing.problem?.startsWith("workspace-unreadable"), missing.problem ?? "");
  rmSync(path.join(root, "wakeflow.config.json"));
  const unconfigured = await measureWorkspaceCensus({ workspace: root, artifact: ARTIFACT });
  deepEqual([unconfigured.status, unconfigured.problem], ["failed", "config-unreadable"]);
  ok(renderWorkspaceCensus(unconfigured).endsWith("Workspace not readable: config-unreadable\n"));
  const viaCli = (await runToolingCli(
    ["metrics", "census", "--root", root, "--candidate", ARTIFACT],
    process.cwd(),
  )) as { kind: string; status: string; text: string };
  deepEqual([viaCli.kind, viaCli.status], ["WakeflowToolingText", "failed"]);
  equal(viaCli.text, renderWorkspaceCensus(unconfigured));
});

test("census and table refuse invalid arguments", async (t) => {
  const { base, root } = workspaceFixture(t);
  for (const args of [
    ["metrics", "census"],
    ["metrics", "census", "--root", root, "--ledger", base],
    ["metrics", "census", "--root", root, "--json", "yes"],
    ["metrics", "table"],
    ["metrics", "table", "--root", root],
    ["metrics", "table", "--ledger", base, "--dir", base],
  ]) {
    await rejects(runToolingCli(args, process.cwd()), /Invalid command/u, args.join(" "));
  }
});
