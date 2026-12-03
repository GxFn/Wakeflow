/**
 * 级别 4（维护者工具；在本进程里跑，读已提交 Claude Code 制品的运行时，不起子进程）：现场一轮的标记与判定
 * （`wf live mark`、`wf live check`，1.4.11 批 T2）。
 *
 * 夹具是窗口判断的一次性工作区（`window-judgment-workspace.fixture.ts`：真的 fresh-initialize 与 pod），写记录的都是
 * 真正决定写不写的那一方（RC-26）：hook 记录经真实的 hook 观察器（`runWakeflowHookObserver`，带权限模式与推理强度的
 * 宿主输入；没有绑定的会话它只写起止），绑定经登记工具（register、replace），认领经治理的 `takeWorkClaim` 与
 * `releaseWorkClaim`，用量行经入口的 `renderToolUsageLine`。没有进程内写入方的两种照它们的写法写：助手的续跑短句
 * 记录（助手是要 tmux 或桌面进程视图的自包含脚本；同一格式由 `claude-code-desktop-asset.test.ts` 跑发布的助手字节
 * 钉住）与强制释放认领的回执（端点的私有函数写，只有维护者手工读）。
 *
 * 一次运行用提交的走查一轮（`walk-1.4.11`）的行 id 当段的标签：`mark` 真的写标记与快照；各谓词在这些段上经
 * `evaluateAssertion` 判，每个谓词一例通过、一例不过（RC-05：`kept` 的取值等于配置时不过）。`mark` 与 `check` 前后
 * 工作区的整棵树（路径、大小、修改时刻）不变，也没有多出用量文件；文字回执里没有标识与路径；回执的比较；行的判决
 * （驱动者陈述从不算通过）；参数的拒绝。Demand 与落地两个谓词读真投递与真归档，在
 * `tests/tooling/metrics/archive-metrics.load.test.ts`（lab 的工作区）。
 */
import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import {
  appendFileSync,
  lstatSync,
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
import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import {
  createWakeflowDurableId,
  parseWakeflowDurableIdOfKind,
} from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseWakeflowWindowHostBindingId } from "../../../src/contracts/identity/wakeflow-window-host-binding-id.js";
import {
  WAKEFLOW_HOOK_HOST_ARGUMENT,
  WAKEFLOW_HOOK_OBSERVER_MARKER,
} from "../../../src/contracts/vocabulary/wakeflow-hook-protocol.js";
import { runWakeflowHookObserver } from "../../../src/entrypoints/wakeflow-hook-observer.js";
import { renderToolUsageLine } from "../../../src/entrypoints/wakeflow-tool-usage-record.js";
import { parseSha256Digest, type Sha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import {
  createWorkClaim,
  releaseWorkClaim,
  takeWorkClaim,
} from "../../../src/governance/delivery/work-claims.js";
import { CLAUDE_CODE_HOOK_OBSERVATION } from "../../../src/hosts/claude-code/claude-code-hook-observation.js";
import { CLAUDE_CODE_HOST } from "../../../src/hosts/claude-code/claude-code-host.js";
import type { WakeflowHostRuntime } from "../../../src/workspace/host/wakeflow-host.js";
import { runToolingCli } from "../../../tooling/cli.js";
import {
  checkLiveRound,
  compareReceipts,
  type LiveCheckReceipt,
  rowVerdict,
} from "../../../tooling/live/round-check.js";
import { readCheckFacts, rowScope, segmentsOf } from "../../../tooling/live/round-facts.js";
import {
  liveRunDirectory,
  markLiveRound,
  readLiveMarkers,
} from "../../../tooling/live/round-mark.js";
import {
  type AssertionOutcome,
  evaluateAssertion,
  SAVED_NOT_SUPPORTED,
} from "../../../tooling/live/round-predicates.js";
import { renderLiveCheckReceipt } from "../../../tooling/live/round-report-text.js";
import { loadRoundRuntime } from "../../../tooling/live/round-runtime.js";
import type { LiveAssertion, LiveRound } from "../../../tooling/live/round-vocabulary.js";
import {
  createJudgmentWorkspace,
  inspectWindow,
  type JudgmentWorkspace,
  judgmentWindow,
  registerJudgmentWindow,
} from "../../capabilities/observation/window-judgment-workspace.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CLAUDE_CODE_TEST_HOST_RUNTIME, withCurrentHost } from "../../support/host-runtimes.js";

useDisposableDurability();

const ARTIFACT = path.join(process.cwd(), "plugins/claude-code-wakeflow");
const OLDER = parseSha256Digest(`sha256:${"c".repeat(64)}`);

const RUNTIME: Readonly<WakeflowHostRuntime> = withCurrentHost(
  Object.freeze({
    ...CLAUDE_CODE_TEST_HOST_RUNTIME,
    artifact: Object.freeze({
      version: "1.4.11",
      manifestDigest: OLDER,
      readCurrentManifestDigest: (): Sha256Digest => OLDER,
      assertUnchanged: () => {},
    }),
  }),
  { renderLaunchValues: CLAUDE_CODE_HOST.renderLaunchValues },
);

const SESSION = {
  controller: "c1c1c1c1-1111-4111-8111-111111111111",
  design: "d1d1d1d1-1111-4111-8111-111111111111",
  test: "e1e1e1e1-1111-4111-8111-111111111111",
  first: "a1a1a1a1-1111-4111-8111-111111111111",
  cleared: "a2a2a2a2-2222-4222-8222-222222222222",
  relaunched: "a3a3a3a3-3333-4333-8333-333333333333",
  other: "f1f1f1f1-1111-4111-8111-111111111111",
};

const at = (time: string) => `2026-12-01T${time}.000Z`;
const ms = (time: string) => Date.parse(at(time));

/** 宿主的一次 hook 输入，经真实的观察器写（它自己决定写不写、写进哪个工作区）。 */
async function hook(input: {
  readonly event: "SessionStart" | "SessionEnd" | "UserPromptSubmit" | "Stop";
  readonly sessionId: string;
  readonly cwd: string;
  readonly time: string;
  readonly pid: number;
  readonly source?: string;
  readonly reason?: string;
  readonly permissionMode?: string;
  readonly effort?: string;
  readonly artifact?: string;
}): Promise<number> {
  const result = await runWakeflowHookObserver({
    profile: { ...CLAUDE_CODE_HOOK_OBSERVATION, projectWindowState: () => {} },
    argv: [WAKEFLOW_HOOK_OBSERVER_MARKER, WAKEFLOW_HOOK_HOST_ARGUMENT, "claude-code"],
    env: {},
    stdin: JSON.stringify({
      session_id: input.sessionId,
      cwd: input.cwd,
      transcript_path: null,
      hook_event_name: input.event,
      ...(input.source === undefined ? {} : { source: input.source }),
      ...(input.reason === undefined ? {} : { reason: input.reason }),
      ...(input.event === "UserPromptSubmit" ? { prompt: "work on it" } : {}),
      ...(input.permissionMode === undefined ? {} : { permission_mode: input.permissionMode }),
      ...(input.effort === undefined ? {} : { effort: { level: input.effort } }),
    }),
    clock: () => new Date(at(input.time)),
    hostProcessId: input.pid,
    artifactManifestDigest: parseSha256Digest(input.artifact ?? OLDER),
    artifactVersion: "1.4.11",
  });
  equal(result.code, null);
  return result.written.length;
}

const tmuxAt = (pane: number) => ({
  tmux: { socketName: null, sessionName: "wakeflow", windowId: `@${pane}`, paneId: `%${pane}` },
});

async function replace(
  workspace: JudgmentWorkspace,
  windowId: string,
  sessionId: string,
  pane: number,
  time: string,
): Promise<void> {
  const inspected = await inspectWindow(workspace, RUNTIME, windowId);
  if (inspected.binding.status !== "registered") throw new Error("Expected a binding.");
  const result = await WINDOW_BINDING_TOOL.run(
    RUNTIME,
    {
      root: workspace.root,
      operation: "replace",
      windowId,
      observation: {
        handle: { kind: "claude-session", value: sessionId },
        launchIntentDigest: inspected.launchIntent.intentDigest,
        observedAt: at(time),
        ...tmuxAt(pane),
      },
      expectedBindingId: inspected.binding.bindingId,
      expectedBindingDigest: inspected.binding.bindingDigest,
    },
    { clock: () => parseUtcInstant(at(time)) },
  );
  equal(result.kind === "WakeflowWindowBindingMutation" && result.disposition, "replaced");
}

/** 一行用量，经入口的渲染器。 */
function usage(
  workspace: JudgmentWorkspace,
  time: string,
  tool: Parameters<typeof renderToolUsageLine>[0]["tool"],
  request: unknown,
  outcome: Parameters<typeof renderToolUsageLine>[0]["outcome"],
  role: "controller" | "product" = "controller",
): void {
  const line = renderToolUsageLine(
    { tool, request, outcome, milliseconds: 12, caller: { role, podPlacement: "primary" } },
    { role: null, version: "1.4.11" },
    new Date(at(time)),
    0,
  );
  ok(line !== null);
  const directory = path.join(
    workspace.root,
    ".wakeflow-local/runtime/hosts/claude-code/observations/usage",
  );
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  appendFileSync(path.join(directory, "calls-2026-12.jsonl"), line);
}

/** 一棵目录树的路径、大小与修改时刻：前后逐项相同就是没有写。 */
function treeOf(directory: string): readonly string[] {
  return readdirSync(directory, { recursive: true })
    .map(String)
    .sort()
    .map((name) => {
      const stats = lstatSync(path.join(directory, name));
      return `${name} ${stats.size} ${stats.mtimeMs}`;
    });
}

/** 段的标签：提交的走查一轮的行 id（`mark` 只认目录里一轮的行）。 */
const SEGMENT = {
  relaunch: "walk.package-check-per-criterion",
  switched: "walk.implementation-to-test-delivery",
  update: "walk.step-evidence-cites-returned-pairs",
} as const;

/** 判定用的一轮：槽与走查一轮相同，行是这里各段上要判的断言。 */
function testRound(rows: Readonly<Record<string, readonly LiveAssertion[]>>): LiveRound {
  return {
    id: "walk-1.4.11",
    title: "test",
    transport: "tmux",
    slots: { C: "controller", D: "design", T: "test", P1: "product" },
    rows: Object.entries(rows).map(([id, assert]) => ({
      id,
      title: id,
      class: 1,
      setup: "test",
      assert,
    })),
  };
}

interface Scenario {
  readonly workspace: JudgmentWorkspace;
  readonly repository: string;
  readonly run: string;
  readonly configuredTestEffort: string;
  readonly current: string;
}

async function scenario(t: TestContext): Promise<Scenario> {
  const workspace = await createJudgmentWorkspace(t, RUNTIME, {
    "claude-code": { launch: { permissionMode: "auto" } },
  });
  const repository = path.join(workspace.base, "Repository");
  mkdirSync(repository);
  const run = "unit-run";
  const current = (await loadRoundRuntime(ARTIFACT)).archive.candidate.manifestDigest;
  const window = (role: string) => judgmentWindow(workspace, "main", role);
  const roots = {
    controller: window("controller").root,
    design: window("design").root,
    test: window("test").root,
    product: window("product").root,
  };
  const start = async (role: keyof typeof roots, sessionId: string, pid: number, pane: number) => {
    await hook({
      event: "SessionStart",
      sessionId,
      cwd: roots[role],
      time: "10:00:00",
      pid,
      source: "startup",
    });
    return registerJudgmentWindow(
      workspace,
      RUNTIME,
      window(role).windowId,
      { kind: "claude-session", value: sessionId },
      tmuxAt(pane),
    );
  };
  await start("controller", SESSION.controller, 50, 1);
  await start("design", SESSION.design, 40, 2);
  const testBinding = await start("test", SESSION.test, 30, 3);
  await start("product", SESSION.first, 100, 4);
  const bindingFile = path.join(
    workspace.root,
    ".wakeflow-local/runtime/hosts/claude-code/identity/window-bindings",
    `${window("test").windowId}.json`,
  );
  const configuredTestEffort = (
    JSON.parse(readFileSync(bindingFile, "utf8")) as { launch: { values: { effort: string } } }
  ).launch.values.effort;
  const mark = async (action: Parameters<typeof markLiveRound>[0]["action"], time: string) => {
    const before = [...treeOf(workspace.root), ...treeOf(workspace.product)];
    const marked = await markLiveRound({
      repository,
      run,
      workspace: workspace.root,
      artifact: ARTIFACT,
      action,
      now: ms(time),
    });
    equal(marked.snapshot, "taken");
    deepEqual(
      [...treeOf(workspace.root), ...treeOf(workspace.product)],
      before,
      "mark wrote nothing",
    );
    return marked;
  };
  await mark({ begin: { round: "walk-1.4.11", slots: { P1: "ProductA" } } }, "10:10:00");

  // 段一：P1 切到手动走一轮、`/clear`、认下接替的会话、重开（新进程里的新会话）、投一件小事。
  await mark({ row: { id: SEGMENT.relaunch } }, "10:20:00");
  const product = roots.product;
  await hook({
    event: "UserPromptSubmit",
    sessionId: SESSION.first,
    cwd: product,
    time: "10:21:00",
    pid: 100,
    permissionMode: "default",
  });
  await hook({
    event: "Stop",
    sessionId: SESSION.first,
    cwd: product,
    time: "10:21:30",
    pid: 100,
    permissionMode: "default",
    effort: "low",
  });
  await hook({
    event: "SessionEnd",
    sessionId: SESSION.first,
    cwd: product,
    time: "10:22:00",
    pid: 100,
    reason: "clear",
  });
  await hook({
    event: "SessionStart",
    sessionId: SESSION.cleared,
    cwd: product,
    time: "10:22:01",
    pid: 100,
    source: "clear",
  });
  await replace(workspace, window("product").windowId, SESSION.cleared, 4, "10:25:00");
  usage(
    workspace,
    "10:25:00",
    "wakeflow_register_window_binding",
    { operation: "replace" },
    { ok: true, result: {} },
  );
  await hook({
    event: "SessionStart",
    sessionId: SESSION.relaunched,
    cwd: product,
    time: "10:30:00",
    pid: 200,
    source: "startup",
  });
  await replace(workspace, window("product").windowId, SESSION.relaunched, 5, "10:30:30");
  usage(
    workspace,
    "10:30:30",
    "wakeflow_register_window_binding",
    { operation: "replace" },
    { ok: true, result: {} },
  );
  await hook({
    event: "UserPromptSubmit",
    sessionId: SESSION.relaunched,
    cwd: product,
    time: "10:31:00",
    pid: 200,
    permissionMode: "default",
  });

  // 段二：P1 的进程里 `/resume` 了一段没有绑定的对话（观察器只写它的起止）；投递被拒。
  await mark({ row: { id: SEGMENT.switched } }, "10:40:00");
  equal(
    await hook({
      event: "SessionStart",
      sessionId: SESSION.other,
      cwd: product,
      time: "10:41:00",
      pid: 200,
      source: "resume",
    }),
    1,
  );
  equal(
    await hook({
      event: "UserPromptSubmit",
      sessionId: SESSION.other,
      cwd: product,
      time: "10:41:30",
      pid: 200,
      permissionMode: "auto",
    }),
    0,
    "the observer writes no prompt of an unbound session",
  );
  usage(
    workspace,
    "10:42:00",
    "wakeflow_prepare_delivery",
    {},
    {
      ok: false,
      code: "precondition-failed",
      reason: "window-session-switched",
    },
  );

  // 段三：T 持有工作时插件更新：Controller 先以新制品重启自己，T 等它的结果导入之后才原地重启；推了一句；认领被
  // 强制释放；那段别的对话结束了。
  const claim = createWorkClaim({
    claimId: createWakeflowDurableId("work-claim"),
    hostId: "claude-code",
    windowId: parseWakeflowDurableIdOfKind(window("test").windowId, "window"),
    bindingId: parseWakeflowWindowHostBindingId(testBinding.bindingId),
    holder: {
      demandId: createWakeflowDurableId("demand"),
      targetTaskId: createWakeflowDurableId("target-task"),
      deliveryId: createWakeflowDurableId("target-delivery"),
      generation: 1,
    },
    claimedAt: parseUtcInstant(at("10:45:00")),
  });
  await takeWorkClaim(workspace.rooted, claim);
  await mark({ row: { id: SEGMENT.update } }, "10:50:00");
  await hook({
    event: "SessionStart",
    sessionId: SESSION.controller,
    cwd: roots.controller,
    time: "10:51:00",
    pid: 51,
    source: "resume",
    artifact: current,
  });
  usage(
    workspace,
    "10:52:00",
    "wakeflow_import_target_result",
    { report: { workType: "test" } },
    { ok: true, result: {} },
    "product",
  );
  const helper = path.join(
    workspace.root,
    ".wakeflow-local/runtime/hosts/claude-code/observations/helper",
  );
  mkdirSync(helper, { recursive: true, mode: 0o700 });
  writeFileSync(
    path.join(helper, "20261201T105230000Z-nudge-11111111-2222-4333-8444-555555555555.json"),
    `${JSON.stringify({ kind: "WakeflowWindowNudge", windowId: window("test").windowId, textDigest: `sha256:${"a".repeat(64)}`, sentAt: at("10:52:30") })}\n`,
    { mode: 0o600 },
  );
  await hook({
    event: "SessionStart",
    sessionId: SESSION.test,
    cwd: roots.test,
    time: "10:53:00",
    pid: 31,
    source: "resume",
    artifact: current,
  });
  await hook({
    event: "UserPromptSubmit",
    sessionId: SESSION.test,
    cwd: roots.test,
    time: "10:54:00",
    pid: 31,
    permissionMode: "auto",
  });
  await hook({
    event: "Stop",
    sessionId: SESSION.test,
    cwd: roots.test,
    time: "10:54:30",
    pid: 31,
    permissionMode: "auto",
    effort: configuredTestEffort,
  });
  await hook({
    event: "SessionEnd",
    sessionId: SESSION.other,
    cwd: product,
    time: "10:55:00",
    pid: 200,
    reason: "prompt_input_exit",
  });
  await releaseWorkClaim(workspace.rooted, claim);
  const releases = path.join(
    workspace.root,
    ".wakeflow-local/runtime/hosts/claude-code/observations/claim-releases",
  );
  mkdirSync(releases, { recursive: true, mode: 0o700 });
  writeFileSync(
    path.join(releases, `${claim.claimId}.json`),
    `${JSON.stringify({ kind: "WakeflowWorkClaimForcedRelease", schemaVersion: 1, hostId: "claude-code", windowId: claim.windowId, claimId: claim.claimId, releasedAt: at("10:56:00") }, null, 2)}\n`,
  );
  await mark({ end: true }, "11:00:00");
  return { workspace, repository, run, configuredTestEffort, current };
}

async function judge(
  facts: Scenario,
  rows: Readonly<Record<string, readonly LiveAssertion[]>>,
): Promise<ReadonlyMap<string, readonly AssertionOutcome[]>> {
  const runtime = await loadRoundRuntime(ARTIFACT);
  const round = testRound(rows);
  const root = await runtime.archive.openRoot(facts.workspace.root, "$workspace");
  try {
    const markers = readLiveMarkers(liveRunDirectory(facts.repository, facts.run));
    const read = await readCheckFacts(
      runtime,
      facts.workspace.root,
      round,
      markers,
      ms("11:30:00"),
      root,
    );
    const segments = segmentsOf(read);
    const judged = new Map<string, readonly AssertionOutcome[]>();
    for (const row of round.rows) {
      const marked = segments.get(row.id);
      ok(marked !== undefined, row.id);
      const scope = rowScope(read, row, marked);
      const outcomes: AssertionOutcome[] = [];
      for (const assertion of row.assert) outcomes.push(await evaluateAssertion(scope, assertion));
      judged.set(row.id, outcomes);
    }
    return judged;
  } finally {
    await root.close();
  }
}

function verdicts(judged: ReadonlyMap<string, readonly AssertionOutcome[]>, id: string) {
  return (judged.get(id) ?? []).map((entry) => entry.verdict);
}

test("mark writes markers with read-only snapshots, and every predicate passes on what happened and fails on what did not", {
  timeout: 120_000,
}, async (t) => {
  const facts = await scenario(t);
  const markers = readLiveMarkers(liveRunDirectory(facts.repository, facts.run));
  deepEqual(
    markers.map((marker) => [marker.mark, marker.row ?? null, marker.at]),
    [
      ["begin", null, at("10:10:00")],
      ["row", SEGMENT.relaunch, at("10:20:00")],
      ["row", SEGMENT.switched, at("10:40:00")],
      ["row", SEGMENT.update, at("10:50:00")],
      ["end", null, at("11:00:00")],
    ],
  );
  const relaunchSnapshot = markers[1]?.snapshot;
  equal(relaunchSnapshot?.windows.P1?.binding?.handle, SESSION.first);
  equal(relaunchSnapshot?.windows.P1?.configured?.permissionMode, "auto");
  equal(markers[3]?.snapshot?.windows.T?.claimed, true);
  equal(markers[4]?.snapshot?.windows.P1?.binding?.handle, SESSION.relaunched);
  equal(markers[4]?.snapshot?.windows.P1?.binding?.carried.permissionMode, "default");

  const pass = await judge(facts, {
    [SEGMENT.relaunch]: [
      { kind: "sessionStarts", slot: "P1", source: "clear", count: 1 },
      { kind: "sessionStarts", slot: "P1", source: "startup", count: { atLeast: 1 } },
      {
        kind: "sessionValue",
        slot: "P1",
        field: "permissionMode",
        pick: "before-last-start",
        expect: { equals: "default" },
      },
      {
        kind: "sessionValue",
        slot: "P1",
        field: "permissionMode",
        pick: "after-last-start",
        expect: { kept: "default" },
      },
      { kind: "binding", slot: "P1", change: "replaced", carried: { permissionMode: "default" } },
      { kind: "prompts", slot: "P1", session: "end", count: 1 },
      { kind: "prompts", slot: "P1", session: "start", count: 1 },
      {
        kind: "calls",
        tool: "register_window_binding",
        op: "operation=replace",
        ok: true,
        count: 2,
      },
      { kind: "untouched", slots: ["D"] },
    ],
    [SEGMENT.switched]: [
      { kind: "windowFact", slot: "P1", fact: "switched", is: true },
      { kind: "windowFact", slot: "P1", fact: "ended", is: false },
      { kind: "untouched", slots: ["P1"] },
      {
        kind: "calls",
        tool: "prepare_delivery",
        ok: false,
        reason: "window-session-switched",
        count: 1,
      },
    ],
    [SEGMENT.update]: [
      { kind: "startOrder", slot: "C", before: ["T", "P1", "D"] },
      { kind: "startOrder", slot: "T", afterCall: { tool: "import_target_result", ok: true } },
      {
        kind: "sessionStarts",
        slot: "T",
        source: "resume",
        sameConversation: true,
        currentArtifact: true,
        count: 1,
      },
      { kind: "claims", slot: "T", atStart: "present", atEnd: "absent", forcedReleases: 1 },
      { kind: "nudges", slot: "T", count: 1 },
      {
        kind: "sessionValue",
        slot: "T",
        field: "effort",
        pick: "after-last-start",
        expect: { configured: true },
      },
      { kind: "windowFact", slot: "P1", fact: "switched", is: false },
      { kind: "binding", slot: "T", change: "unchanged" },
    ],
  });
  for (const [id, outcomes] of pass) {
    for (const entry of outcomes)
      equal(entry.verdict, "passed", `${id} ${entry.kind}: ${entry.detail}`);
  }
  const detail = (id: string, index: number) => pass.get(id)?.[index]?.detail ?? "";
  equal(
    detail(SEGMENT.relaunch, 3),
    "permissionMode default on user-prompt-submit at +11:00; expected default, kept against the configured auto",
  );
  equal(
    detail(SEGMENT.relaunch, 4),
    "binding replaced; registered at +10:30; carries sessionPermissionMode=default",
  );
  equal(detail(SEGMENT.update, 0), "C first starts under this artifact at +01:00");

  const fail = await judge(facts, {
    [SEGMENT.relaunch]: [
      { kind: "sessionStarts", slot: "P1", source: "clear", count: 0 },
      {
        kind: "sessionValue",
        slot: "P1",
        field: "permissionMode",
        pick: "before-last-start",
        expect: { equals: "auto" },
      },
      { kind: "binding", slot: "P1", change: "unchanged" },
      { kind: "binding", slot: "P1", change: "replaced", carried: { permissionMode: null } },
      { kind: "prompts", slot: "P1", session: "end", count: 0 },
      {
        kind: "calls",
        tool: "register_window_binding",
        op: "operation=replace",
        ok: true,
        count: { atLeast: 3 },
      },
      { kind: "untouched", slots: ["P1"] },
    ],
    [SEGMENT.switched]: [
      { kind: "windowFact", slot: "P1", fact: "switched", is: false },
      { kind: "calls", tool: "prepare_delivery", ok: true, count: { atLeast: 1 } },
    ],
    [SEGMENT.update]: [
      { kind: "startOrder", slot: "T", before: ["C"] },
      { kind: "startOrder", slot: "C", afterCall: { tool: "import_target_result", ok: true } },
      { kind: "startOrder", slot: "P1" },
      { kind: "sessionStarts", slot: "T", sameConversation: true, currentArtifact: true, count: 2 },
      { kind: "claims", slot: "T", atEnd: "present" },
      { kind: "claims", slot: "T", forcedReleases: 0 },
      { kind: "nudges", slot: "T", count: 0 },
      // RC-05：会话的取值就是配置的取值时，那只是回声，不算"留住了使用者的选择"。
      {
        kind: "sessionValue",
        slot: "T",
        field: "effort",
        pick: "after-last-start",
        expect: { kept: facts.configuredTestEffort },
      },
      // 配置在段里没变：跟上的不是一次改动。
      {
        kind: "sessionValue",
        slot: "T",
        field: "effort",
        pick: "after-last-start",
        expect: { configuredAfterChange: true },
      },
      { kind: "untouched", slots: ["T"] },
    ],
  });
  for (const [id, outcomes] of fail) {
    for (const entry of outcomes)
      equal(entry.verdict, "failed", `${id} ${entry.kind}: ${entry.detail}`);
  }

  const unobserved = await judge(facts, {
    [SEGMENT.switched]: [
      {
        kind: "sessionValue",
        slot: "T",
        field: "effort",
        pick: "after-last-start",
        expect: { configured: true },
      },
      { kind: "saved", what: "the status result" },
      { kind: "demand", measure: "criteria", count: 1 },
      { kind: "landing", delivery: 1, server: "landed" },
    ],
  });
  deepEqual(verdicts(unobserved, SEGMENT.switched), [
    "not-observed",
    "not-observed",
    "not-observed",
    "not-observed",
  ]);
  const reasons = (unobserved.get(SEGMENT.switched) ?? []).map((entry) => entry.detail);
  equal(reasons[0], "no session-start in the segment");
  equal(reasons[1], `${SAVED_NOT_SUPPORTED} (the status result)`);
  equal(reasons[2], "the row names no Demand");
});

test("check reads the workspace without writing to it, prints no identifier or path, writes its receipt beside the markers and compares receipts by row id", {
  timeout: 120_000,
}, async (t) => {
  const facts = await scenario(t);
  const before = [...treeOf(facts.workspace.root), ...treeOf(facts.workspace.product)];
  const usageFile = path.join(
    facts.workspace.root,
    ".wakeflow-local/runtime/hosts/claude-code/observations/usage/calls-2026-12.jsonl",
  );
  const usageBefore = readFileSync(usageFile, "utf8");
  const receipt = await checkLiveRound({
    repository: facts.repository,
    run: facts.run,
    workspace: facts.workspace.root,
    artifact: ARTIFACT,
    now: ms("11:30:00"),
  });
  deepEqual([...treeOf(facts.workspace.root), ...treeOf(facts.workspace.product)], before);
  equal(readFileSync(usageFile, "utf8"), usageBefore, "no usage line: no MCP tool was called");
  // 走查一轮的行读 Demand，这个工作区没有：标了的三行未观察，没标的两行也是；`saved` 那一条照样写明。
  equal(receipt.status, "incomplete");
  deepEqual(
    receipt.rows.map((row) => [row.id, row.verdict, row.marked]),
    [
      [SEGMENT.relaunch, "not-observed", true],
      [SEGMENT.switched, "not-observed", true],
      [SEGMENT.update, "not-observed", true],
      ["walk.wrong-step-way-out", "not-observed", false],
      ["walk.test-half-read", "not-observed", false],
    ],
  );
  ok(
    receipt.rows
      .slice(0, 3)
      .every((row) => row.assertions.every((entry) => entry.verdict === "not-observed")),
  );
  const directory = liveRunDirectory(facts.repository, facts.run);
  const written = readdirSync(directory).filter((name) => name.startsWith("receipt-"));
  deepEqual(written, ["receipt-20261201T113000000Z.json"]);
  const text = renderLiveCheckReceipt(receipt);
  const json = JSON.stringify(receipt);
  for (const secret of [
    ...Object.values(SESSION),
    facts.workspace.base,
    os.homedir(),
    "/Users/",
    "window_",
    "demand_",
    "work-claim_",
  ]) {
    equal(text.includes(secret), false, secret);
    equal(json.includes(secret), false, secret);
  }
  ok(text.includes("Rows: 0 passed, 0 failed, 5 not observed, 0 attested by the driver"), text);
  ok(text.includes("  not marked in this run"), text);
  ok(text.includes("driver missing  answered-as-user:"), text);

  // 比较：同一份定义、判决变了的标出来，定义改了的不比，增删的列出。
  const older: LiveCheckReceipt["comparable"] = {
    ...receipt.comparable,
    checkedAt: "2026-11-30T00:00:00.000Z",
    rows: [
      {
        ...(receipt.comparable.rows[0] ?? { id: "", digest: "", verdict: "passed" }),
        verdict: "passed",
      },
      {
        ...(receipt.comparable.rows[1] ?? { id: "", digest: "", verdict: "passed" }),
        digest: "sha256:old",
      },
      ...receipt.comparable.rows.slice(2, 4),
      { id: "walk.retired-row", digest: "sha256:old", verdict: "passed" },
    ],
  };
  const comparison = compareReceipts(older, receipt.comparable.rows);
  deepEqual(comparison.changed, [
    { id: SEGMENT.relaunch, from: "passed", to: "not-observed", regression: true },
  ]);
  deepEqual(
    [comparison.unchanged, comparison.definitionChanged, comparison.added, comparison.removed],
    [2, [SEGMENT.switched], ["walk.test-half-read"], ["walk.retired-row"]],
  );
  const olderFile = path.join(facts.workspace.base, "older.json");
  writeFileSync(olderFile, JSON.stringify({ ...receipt, comparable: older }));
  const viaCli = (await runToolingCli(
    [
      "live",
      "check",
      "--run",
      facts.run,
      "--root",
      facts.workspace.root,
      "--candidate",
      ARTIFACT,
      "--compare",
      olderFile,
    ],
    facts.repository,
  )) as { kind: string; status: string; text: string };
  deepEqual([viaCli.kind, viaCli.status], ["WakeflowToolingText", "incomplete"]);
  ok(viaCli.text.includes(`REGRESSION ${SEGMENT.relaunch}: PASSED -> NOT OBSERVED`), viaCli.text);
  ok(viaCli.text.includes("removed: walk.retired-row"), viaCli.text);
  deepEqual([...treeOf(facts.workspace.root), ...treeOf(facts.workspace.product)], before);
});

test("a row's verdict: a failed assertion or a driver's no fails it, a missing record leaves it not observed, a driver's word never makes it passed", () => {
  const assertion = (verdict: AssertionOutcome["verdict"]): AssertionOutcome => ({
    kind: "calls",
    verdict,
    detail: "",
  });
  const passed = [assertion("passed")];
  equal(rowVerdict(passed, []), "passed");
  equal(rowVerdict(passed, [{ answer: "yes" }]), "attested");
  equal(rowVerdict(passed, [{ answer: "no" }]), "failed");
  equal(rowVerdict(passed, [{ answer: "unseen" }]), "not-observed");
  equal(rowVerdict(passed, [{ answer: "missing" }]), "not-observed");
  equal(
    rowVerdict([assertion("failed"), assertion("not-observed")], [{ answer: "yes" }]),
    "failed",
  );
  equal(rowVerdict([assertion("not-observed")], [{ answer: "yes" }]), "not-observed");
  equal(rowVerdict([], [{ answer: "yes" }]), "attested");
});

test("mark and check refuse what they cannot use", async (t) => {
  // 没有工作区被读：每一种拒绝都发生在读之前。
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-live-refusals-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  for (const args of [
    ["live", "mark", "--run", "r", "--root", base],
    ["live", "mark", "--run", "r", "--root", base, "--begin"],
    ["live", "mark", "--run", "r", "--root", base, "--begin", "--round", "x", "--end"],
    ["live", "mark", "--run", "r", "--root", base, "--row", "a", "--slots", "P1=A"],
    ["live", "mark", "--run", "r", "--root", base, "--begin", "--round", "x", "--slots", "p1=A"],
    ["live", "check", "--run", "r"],
    ["live", "check", "--run", "r", "--root", base, "--row", "a"],
  ]) {
    await rejects(runToolingCli(args, base), /Invalid command/u, args.join(" "));
  }
  await rejects(
    runToolingCli(["live", "check", "--run", "Bad Name", "--root", base], base),
    (error: unknown) => (error as { code?: string }).code === "live-run-invalid",
  );
  await rejects(
    runToolingCli(["live", "check", "--run", "never", "--root", base], base),
    (error: unknown) => (error as { code?: string }).code === "live-run-not-begun",
  );
  await rejects(
    runToolingCli(
      [
        "live",
        "mark",
        "--run",
        "r",
        "--root",
        base,
        "--begin",
        "--round",
        "tmux-1.4.11",
        "--slots",
        "P1=A",
      ],
      base,
    ),
    (error: unknown) => (error as { code?: string }).code === "live-slot-unmapped",
  );
  await rejects(
    runToolingCli(
      ["live", "mark", "--run", "r", "--root", base, "--row", "walk.test-half-read"],
      base,
    ),
    (error: unknown) => (error as { code?: string }).code === "live-run-not-begun",
  );
});
