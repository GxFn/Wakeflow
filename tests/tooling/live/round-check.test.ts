/**
 * 级别 4（维护者工具；在本进程里跑，读已提交 Claude Code 制品的运行时，不起子进程）：现场一轮的标记与判定
 * （`wf live mark`、`wf live check`，1.4.11 批 T2 与它评审之后的修正）。
 *
 * 夹具是窗口判断的一次性工作区（`window-judgment-workspace.fixture.ts`：真的 fresh-initialize 与 pod），写记录的都是
 * 真正决定写不写的那一方（RC-26）：hook 记录经真实的 hook 观察器（`runWakeflowHookObserver`，带权限模式与推理强度的
 * 宿主输入；没有绑定的会话它只写起止），绑定与强制释放认领经登记工具（register、replace、release-claim，回执是
 * 工具自己写的），认领经治理的 `takeWorkClaim`，用量行经入口的 `renderToolUsageLine`（写入方丢掉的行也经它记下），
 * 出路的 Demand 经治理夹具与测试决定工具。手写的只有两样：助手的续跑短句记录（助手是要 tmux 或桌面进程视图、按
 * 墙钟落时刻的自包含脚本，进程内没有写入方；同一格式由 `claude-code-desktop-asset.test.ts` 跑发布的助手字节钉住），
 * 与评审 M1 那一类读不出的东西（经文件系统写坏一条真记录、一个真 Demand 的副本，这正是要测的）；另有一处经文件
 * 系统改配置：1.4.12 批 R 评审 SF2 那一例加第二个工作树 pod，让两个窗口共用一个槽，第二眼 F1 那一例再把 `feature-x`
 * 去掉。标记由 `mark` 写；没有快照的标记，以及 F1 那一例把 Controller 槽映射到 pod 里的标记，照驱动者手写的格式写。
 *
 * 一次运行用提交的走查一轮（`walk-1.4.11`）的行 id 当段的标签：`mark` 真的写标记与快照；各谓词在这些段上经
 * `evaluateAssertion` 判，每个谓词一例通过、一例不过（RC-05：`kept` 的取值等于配置时不过）。评审的几条各有一例：
 * 判决只建立在读到的东西上（`verdictOnRead` 的表；一条读不出的记录与一行丢掉的用量之后，没读到的记录能改变的判决
 * 未观察，改变不了的照判——缺席、恰好、次序、取值四族，M1、S3；次序反了也未观察，找到触碰照判不过，修正轮 SF1）；
 * 换过对话又被清空的窗口被助手推过一句，`untouched` 不过（M2）；驱动者打的那句话只在 Controller 槽的会话里找（S1）；
 * 没有结束标记、段是空的（S2）；没有快照的 pod 窗口不归属会话（S9）；出路连到那一步（S10）；有一个读不出的 Demand
 * 时按次序点名的 Demand 未观察（修正轮 MF2）。`mark` 与 `check` 前后工作区的整棵树（路径、大小、修改时刻）不变，
 * 也没有多出用量文件；文字回执里没有标识与路径；回执的比较；行的判决（驱动者陈述从不算通过，驱动者答"否"标为
 * "FAILED (driver)"）；参数的拒绝。1.4.12：`calls` 的 `slot`、`judgment`、`next`、`nextOwner` 各一例通过、一例不过，
 * 行由入口的渲染器从真的 inspect 结果抄出；pod 里的槽只数它自己的 inspect，行里缺那一项（槽与判断，以及按 `next`
 * 筛时成功的行没有责任方）、两个窗口共用一个槽、槽的窗口在判定那一刻不在配置里时未观察（批 R 评审 SF1、SF2、SF3，
 * 第二眼 F1、F4）。落地与归档上的 Demand 量读真投递与真归档，在
 * `tests/tooling/metrics/archive-metrics.load.test.ts` 与 `round-demand.load.test.ts`（lab 的工作区）。
 * 绑定会话恢复后在下一段再次清空，前一段仍数得到清空接替的会话和原会话的恢复。
 */
import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import {
  appendFileSync,
  cpSync,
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
import type { TestReviewDecisionRequest } from "../../../src/capabilities/result-review/contract.js";
import { TEST_REVIEW_DECISION_TOOL } from "../../../src/capabilities/result-review/tool.js";
import {
  createWakeflowDurableId,
  parseWakeflowDurableIdOfKind,
} from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseWakeflowWindowHostBindingId } from "../../../src/contracts/identity/wakeflow-window-host-binding-id.js";
import {
  WAKEFLOW_HOOK_HOST_ARGUMENT,
  WAKEFLOW_HOOK_OBSERVER_MARKER,
} from "../../../src/contracts/vocabulary/wakeflow-hook-protocol.js";
import {
  type HookObserverWrittenRecord,
  runWakeflowHookObserver,
} from "../../../src/entrypoints/wakeflow-hook-observer.js";
import { renderToolUsageLine } from "../../../src/entrypoints/wakeflow-tool-usage-record.js";
import { parseSha256Digest, type Sha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { createWorkClaim, takeWorkClaim } from "../../../src/governance/delivery/work-claims.js";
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
import {
  type CheckFacts,
  readCheckFacts,
  rowScope,
  segmentsOf,
} from "../../../tooling/live/round-facts.js";
import {
  liveRunDirectory,
  markLiveRound,
  readLiveMarkers,
} from "../../../tooling/live/round-mark.js";
import {
  type AssertionOutcome,
  evaluateAssertion,
  SAVED_NOT_SUPPORTED,
  verdictOnRead,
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
import { decisionOptions } from "../../capabilities/result-review/service.fixture.js";
import {
  cleanupTestDeliveryWorkspaceFixture,
  createTestDeliveryWorkspaceFixture,
  deliverFixtureTestTarget,
} from "../../governance/delivery/test-delivery-workspace.fixture.js";
import {
  currentFixtureStreamRevision,
  inspectFixtureReview,
  landFixtureTargetCompletion,
} from "../../governance/review/controller-implementation-review-decision-service.fixture.js";
import {
  failingStep,
  fixtureTestDecisionRequest,
  importFixtureTestResult,
  passingStep,
  TEST_REVIEW_DECIDED_AT,
  TEST_REVIEW_INSPECTED_AT,
  TEST_TARGET_STOPPED_AT,
} from "../../governance/review/controller-test-review-decision-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import {
  CLAUDE_CODE_TEST_HOST_RUNTIME,
  CODEX_TEST_HOST_RUNTIME,
  withCurrentHost,
} from "../../support/host-runtimes.js";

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
  designSuccessor: "d2d2d2d2-2222-4222-8222-222222222222",
  test: "e1e1e1e1-1111-4111-8111-111111111111",
  first: "a1a1a1a1-1111-4111-8111-111111111111",
  cleared: "a2a2a2a2-2222-4222-8222-222222222222",
  relaunched: "a3a3a3a3-3333-4333-8333-333333333333",
  other: "f1f1f1f1-1111-4111-8111-111111111111",
  successor: "f2f2f2f2-2222-4222-8222-222222222222",
};

const at = (time: string) => `2026-12-01T${time}.000Z`;
const ms = (time: string) => Date.parse(at(time));

/** 宿主的一次 hook 输入，经真实的观察器写（它自己决定写不写、写进哪个工作区）；交回写下的记录。 */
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
}): Promise<readonly Readonly<HookObserverWrittenRecord>[]> {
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
  return result.written;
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

/** 一行用量，经入口的渲染器；`dropped` 是写入方记在这一行上的、此前丢掉的行数。 */
function usage(
  workspace: JudgmentWorkspace,
  time: string,
  tool: Parameters<typeof renderToolUsageLine>[0]["tool"],
  request: unknown,
  outcome: Parameters<typeof renderToolUsageLine>[0]["outcome"],
  role: "controller" | "product" = "controller",
  dropped = 0,
): void {
  const line = renderToolUsageLine(
    { tool, request, outcome, milliseconds: 12, caller: { role, podPlacement: "primary" } },
    { role: null, version: "1.4.11" },
    new Date(at(time)),
    dropped,
  );
  ok(line !== null);
  const directory = path.join(
    workspace.root,
    ".wakeflow-local/runtime/hosts/claude-code/observations/usage",
  );
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  appendFileSync(path.join(directory, "calls-2026-12.jsonl"), line);
}

/** 助手推了一句之后留下的记录，照它的写法写（见文件头：进程内没有写入方）。 */
function helperNudge(
  workspace: JudgmentWorkspace,
  windowId: string,
  time: string,
  uuid: string,
): void {
  const helper = path.join(
    workspace.root,
    ".wakeflow-local/runtime/hosts/claude-code/observations/helper",
  );
  mkdirSync(helper, { recursive: true, mode: 0o700 });
  writeFileSync(
    path.join(helper, `${at(time).replace(/[-:.]/gu, "")}-nudge-${uuid}.json`),
    `${JSON.stringify({ kind: "WakeflowWindowNudge", windowId, textDigest: `sha256:${"a".repeat(64)}`, sentAt: at(time) })}\n`,
    { mode: 0o600 },
  );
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

/** 驱动者手写的标记（没有快照、没有打的那句话）。 */
function handMarkers(
  repository: string,
  run: string,
  markers: readonly Readonly<Record<string, unknown>>[],
): void {
  const directory = liveRunDirectory(repository, run);
  mkdirSync(directory, { recursive: true });
  writeFileSync(
    path.join(directory, "markers.jsonl"),
    markers
      .map(
        (marker) =>
          `${JSON.stringify({ kind: "WakeflowLiveMarker", schemaVersion: 1, ...marker })}\n`,
      )
      .join(""),
  );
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
  readonly roots: Readonly<Record<"controller" | "design" | "test" | "product", string>>;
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
  // 驱动者在 Controller 里打的那一句（观察器给每条提示记录的都是这一句）。
  const typed = path.join(workspace.base, "typed.txt");
  writeFileSync(typed, "work on it\n");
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

  // 段一：P1 切到手动走一轮、`/clear`、认下接替的会话、重开（新进程里的新会话）、投一件小事。P1 的那条提示与
  // 驱动者打的那句摘要相同，但它不在 Controller 槽的会话里：段首留在驱动者的时刻（S1）。
  equal(
    (await mark({ row: { id: SEGMENT.relaunch, typed } }, "10:20:00")).typed,
    "digest-recorded",
  );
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

  // 段二（评审 M2 的次序）：P1 绑着 A，它的进程里 `/resume` 了一段没有绑定的对话 B，B 又被 `/clear` 成 C；观察器
  // 只写 B 与 C 的起止，不写进去的提示；助手往这个窗口推了一句；投递被拒。
  await mark({ row: { id: SEGMENT.switched } }, "10:40:00");
  const resumed = await hook({
    event: "SessionStart",
    sessionId: SESSION.other,
    cwd: product,
    time: "10:41:00",
    pid: 200,
    source: "resume",
  });
  equal(resumed.length, 1);
  const intoOther = await hook({
    event: "UserPromptSubmit",
    sessionId: SESSION.other,
    cwd: product,
    time: "10:41:30",
    pid: 200,
    permissionMode: "auto",
  });
  equal(intoOther.length, 0, "the observer writes no prompt of an unbound session");
  await hook({
    event: "SessionEnd",
    sessionId: SESSION.other,
    cwd: product,
    time: "10:42:00",
    pid: 200,
    reason: "clear",
  });
  await hook({
    event: "SessionStart",
    sessionId: SESSION.successor,
    cwd: product,
    time: "10:42:01",
    pid: 200,
    source: "clear",
  });
  const intoSuccessor = await hook({
    event: "UserPromptSubmit",
    sessionId: SESSION.successor,
    cwd: product,
    time: "10:42:30",
    pid: 200,
    permissionMode: "auto",
  });
  equal(intoSuccessor.length, 0, "nor of its cleared successor");
  helperNudge(
    workspace,
    window("product").windowId,
    "10:43:00",
    "22222222-3333-4444-8555-666666666666",
  );
  usage(
    workspace,
    "10:44:00",
    "wakeflow_prepare_delivery",
    {},
    {
      ok: false,
      code: "precondition-failed",
      reason: "window-session-switched",
    },
  );
  // 1.4.12：Controller 随后 inspect 了 P1，行里抄着真的 inspect 结果的配置槽、判断与 next。
  const inspected = await inspectWindow(workspace, RUNTIME, window("product").windowId);
  usage(
    workspace,
    "10:44:30",
    "wakeflow_register_window_binding",
    { operation: "inspect", windowId: window("product").windowId },
    { ok: true, result: inspected },
  );

  // 段三：T 持有工作时插件更新：Controller 先以新制品重启自己（驱动者打的那一句先落在它的会话里，段首移到那条
  // 记录上），T 等它的结果导入之后才原地重启；推了一句；那段清空接替的对话结束了；孤儿认领经登记工具强制释放。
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
  await mark({ row: { id: SEGMENT.update, typed } }, "10:50:00");
  const typedPrompt = await hook({
    event: "UserPromptSubmit",
    sessionId: SESSION.controller,
    cwd: roots.controller,
    time: "10:50:20",
    pid: 50,
    permissionMode: "auto",
  });
  equal(typedPrompt.length, 1);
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
  helperNudge(
    workspace,
    window("test").windowId,
    "10:52:30",
    "11111111-2222-4333-8444-555555555555",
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
    sessionId: SESSION.successor,
    cwd: product,
    time: "10:55:00",
    pid: 200,
    reason: "prompt_input_exit",
  });
  const released = await WINDOW_BINDING_TOOL.run(
    RUNTIME,
    {
      root: workspace.root,
      operation: "release-claim",
      windowId: window("test").windowId,
      expectedClaimDigest: claim.claimDigest,
      evidence: { liveness: { kind: "unobserved" } },
    },
    { clock: () => parseUtcInstant(at("10:56:00")) },
  );
  equal(
    released.kind === "WakeflowWindowBindingMutation" && released.disposition,
    "claim-released",
  );
  await mark({ end: true }, "11:00:00");
  return { workspace, repository, run, configuredTestEffort, current, roots };
}

interface Where {
  readonly workspace: string;
  readonly repository: string;
  readonly run: string;
  readonly now: number;
}

const whereOf = (facts: Scenario, run = facts.run): Where => ({
  workspace: facts.workspace.root,
  repository: facts.repository,
  run,
  now: ms("11:30:00"),
});

async function withFacts<Value>(
  where: Where,
  round: LiveRound,
  use: (facts: CheckFacts) => Promise<Value>,
): Promise<Value> {
  const runtime = await loadRoundRuntime(ARTIFACT);
  const root = await runtime.archive.openRoot(where.workspace, "$workspace");
  try {
    const markers = readLiveMarkers(liveRunDirectory(where.repository, where.run));
    return await use(
      await readCheckFacts(runtime, where.workspace, round, markers, where.now, root),
    );
  } finally {
    await root.close();
  }
}

async function judgeRound(
  where: Where,
  round: LiveRound,
): Promise<ReadonlyMap<string, readonly AssertionOutcome[]>> {
  return withFacts(where, round, async (read) => {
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
  });
}

function judge(
  facts: Scenario,
  rows: Readonly<Record<string, readonly LiveAssertion[]>>,
  run = facts.run,
): Promise<ReadonlyMap<string, readonly AssertionOutcome[]>> {
  return judgeRound(whereOf(facts, run), testRound(rows));
}

function verdicts(judged: ReadonlyMap<string, readonly AssertionOutcome[]>, id: string) {
  return (judged.get(id) ?? []).map((entry) => entry.verdict);
}

test("mark writes markers with read-only snapshots, the typed prompt anchors a segment only in the Controller's sessions, and every predicate passes on what happened and fails on what did not", {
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
  equal(markers[4]?.snapshot?.windows.T?.claimed, false);
  equal(markers[4]?.snapshot?.windows.P1?.binding?.handle, SESSION.relaunched);
  equal(markers[4]?.snapshot?.windows.P1?.binding?.carried.permissionMode, "default");

  // S1：段一里 P1 的那条提示与打的那句摘要相同，不算；段三里 Controller 会话的那条算，段首移到它上面。
  const segments = await withFacts(whereOf(facts), testRound({}), async (read) => segmentsOf(read));
  const anchorOf = (id: string) => {
    const segment = segments.get(id)?.segment;
    return segment === undefined
      ? null
      : [segment.anchor, new Date(segment.from).toISOString(), segment.problem];
  };
  deepEqual(anchorOf(SEGMENT.relaunch), ["driver-clock", at("10:20:00"), null]);
  deepEqual(anchorOf(SEGMENT.switched), ["driver-clock", at("10:40:00"), null]);
  deepEqual(anchorOf(SEGMENT.update), ["typed-prompt", at("10:50:20"), null]);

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
      { kind: "prompts", slot: "P1", session: "any", count: 0 },
      {
        kind: "calls",
        tool: "prepare_delivery",
        ok: false,
        reason: "window-session-switched",
        count: 1,
      },
      // 1.4.12：inspect 的是 P1 的槽，判断与真的 inspect 结果相同；它没有显示前沿，责任方是 none。
      {
        kind: "calls",
        tool: "register_window_binding",
        op: "operation=inspect",
        slot: "P1",
        judgment: "switched/ask-user/session-switched",
        nextOwner: "none",
        count: 1,
      },
    ],
    [SEGMENT.update]: [
      { kind: "startOrder", slot: "C", before: ["T", "P1", "D"] },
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
  equal(detail(SEGMENT.update, 0), "C first starts under this artifact at +00:40");
  ok(
    detail(SEGMENT.switched, 4).includes(
      "register_window_binding operation=inspect on P1 judging switched/ask-user/session-switched owned by none",
    ),
    detail(SEGMENT.switched, 4),
  );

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
      // M2：没有一条提示记录、没有一次开始，助手推的那一句照样是碰过。
      { kind: "untouched", slots: ["P1"] },
      // 1.4.12：inspect 的不是 T；P1 的判断不是 nominal；结果没有显示前沿；责任方不是 Controller。
      { kind: "calls", tool: "register_window_binding", slot: "T", count: 1 },
      {
        kind: "calls",
        tool: "register_window_binding",
        slot: "P1",
        judgment: "nominal/none",
        count: 1,
      },
      { kind: "calls", tool: "register_window_binding", next: "window-launch", count: 1 },
      { kind: "calls", tool: "register_window_binding", nextOwner: "controller", count: 1 },
    ],
    [SEGMENT.update]: [
      { kind: "startOrder", slot: "T", before: ["C"] },
      { kind: "startOrder", slot: "P1", before: ["C"] },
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
  equal(
    fail.get(SEGMENT.switched)?.[2]?.detail,
    "P1: 0 user-prompt-submit, 0 session-start, 1 helper push record(s), binding unchanged",
  );
  ok(
    fail
      .get(SEGMENT.update)?.[1]
      ?.detail.endsWith(
        "this artifact is the --candidate given to check, which must be the artifact the round ran",
      ),
  );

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

test("a later clear of the bound session keeps the earlier row's clear successor in the slot (the resume count is the control)", {
  timeout: 120_000,
}, async (t) => {
  const facts = await scenario(t);
  const cwd = facts.roots.design;
  const bound = { cwd, sessionId: SESSION.design };
  const successor = { cwd, sessionId: SESSION.designSuccessor, pid: 40 };
  // D 的绑定不变。段二里清空后原地恢复，段三里在恢复的进程中再次清空。
  await hook({ ...bound, event: "SessionEnd", time: "10:41:00", pid: 40, reason: "clear" });
  await hook({ ...successor, event: "SessionStart", time: "10:41:01", source: "clear" });
  await hook({ ...successor, event: "SessionEnd", time: "10:42:40", reason: "prompt_input_exit" });
  await hook({ ...bound, event: "SessionStart", time: "10:42:42", pid: 41, source: "resume" });
  await hook({ ...bound, event: "SessionEnd", time: "10:55:00", pid: 41, reason: "clear" });

  const judged = await judge(facts, {
    [SEGMENT.switched]: [
      { kind: "sessionStarts", slot: "D", source: "clear", count: { atLeast: 1 } },
      {
        kind: "sessionStarts",
        slot: "D",
        source: "resume",
        sameConversation: true,
        count: { atLeast: 1 },
      },
    ],
  });
  const [clear, resume] = judged.get(SEGMENT.switched) ?? [];
  equal(clear?.verdict, "passed", clear?.detail);
  equal(resume?.verdict, "passed", resume?.detail);
});

test("after a garbled hook record and a dropped usage line, a verdict an unread record could change is not observed and one it could not change stays", {
  timeout: 120_000,
}, async (t) => {
  const facts = await scenario(t);
  const rows: Readonly<Record<string, readonly LiveAssertion[]>> = {
    [SEGMENT.update]: [
      // 缺席、恰好、次序、取值：没读到的记录能改变它们。
      { kind: "untouched", slots: ["D"] },
      { kind: "sessionStarts", slot: "T", currentArtifact: true, count: 1 },
      { kind: "startOrder", slot: "C", before: ["T", "P1", "D"] },
      {
        kind: "sessionValue",
        slot: "T",
        field: "effort",
        pick: "after-last-start",
        expect: { configured: true },
      },
      // 已满足的"至少"、已超出的"恰好"：没读到的记录改变不了。
      { kind: "sessionStarts", slot: "C", count: { atLeast: 1 } },
      { kind: "sessionStarts", slot: "T", currentArtifact: true, count: 0 },
      // 次序反了：T 自己更早的一次启动可能没读到，没读全时未观察（修正轮评审 SF1）。
      { kind: "startOrder", slot: "T", before: ["C"] },
    ],
    // 找到一次触碰的 `untouched`（助手推过 P1）：没读全也照判不过。
    [SEGMENT.switched]: [{ kind: "untouched", slots: ["P1"] }],
    [SEGMENT.relaunch]: [
      {
        kind: "calls",
        tool: "register_window_binding",
        op: "operation=replace",
        ok: true,
        count: 2,
      },
      {
        kind: "calls",
        tool: "register_window_binding",
        op: "operation=replace",
        ok: true,
        count: { atLeast: 1 },
      },
      {
        kind: "calls",
        tool: "register_window_binding",
        op: "operation=replace",
        ok: true,
        count: { atMost: 1 },
      },
    ],
  };
  const before = await judge(facts, rows);
  deepEqual(verdicts(before, SEGMENT.update), [
    "passed",
    "passed",
    "passed",
    "passed",
    "passed",
    "failed",
    "failed",
  ]);
  deepEqual(verdicts(before, SEGMENT.relaunch), ["passed", "passed", "failed"]);
  deepEqual(verdicts(before, SEGMENT.switched), ["failed"]);

  // D 的一条提示经观察器写进段三，再经文件系统写坏（评审 M1：手写的记录在这里正是要测的）；写入方此前丢掉的
  // 一行由用量的渲染器记在下一行上。
  const [written, ...more] = await hook({
    event: "UserPromptSubmit",
    sessionId: SESSION.design,
    cwd: facts.roots.design,
    time: "10:57:00",
    pid: 40,
    permissionMode: "auto",
  });
  ok(written !== undefined && more.length === 0);
  writeFileSync(recordFile(facts.workspace.root, written.recordId), "{");
  usage(
    facts.workspace,
    "10:58:00",
    "wakeflow_status",
    {},
    { ok: true, result: {} },
    "controller",
    1,
  );

  const after = await judge(facts, rows);
  deepEqual(verdicts(after, SEGMENT.update), [
    "not-observed",
    "not-observed",
    "not-observed",
    "not-observed",
    "passed",
    "failed",
    "not-observed",
  ]);
  deepEqual(verdicts(after, SEGMENT.relaunch), ["not-observed", "passed", "failed"]);
  deepEqual(verdicts(after, SEGMENT.switched), ["failed"]);
  for (const entry of (after.get(SEGMENT.update) ?? []).slice(0, 4)) {
    ok(
      entry.detail.startsWith("the hook records were not read completely (1 unreadable)"),
      entry.detail,
    );
  }
  ok(
    after
      .get(SEGMENT.relaunch)?.[0]
      ?.detail.startsWith("the usage lines were not read completely (1 dropped by the writer"),
  );
  const receipt = await checkLiveRound({
    repository: facts.repository,
    run: facts.run,
    workspace: facts.workspace.root,
    artifact: ARTIFACT,
    now: ms("11:30:00"),
  });
  deepEqual(
    [receipt.hooks.complete, receipt.sources],
    [false, { usageComplete: false, helperRecordsComplete: true, releasesComplete: true }],
  );
  ok(
    renderLiveCheckReceipt(receipt).includes(
      "Usage lines INCOMPLETE; helper records complete; forced-release receipts complete",
    ),
  );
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
  // 走查一轮的行读 Demand，这个工作区没有：标了的三行未观察，没标的两行也是；`saved` 那一条照样写明；第一行
  // 读用量的那一条（确认之前没有失败的 apply）通过。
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
  for (const row of receipt.rows.slice(0, 3)) {
    for (const entry of row.assertions) {
      equal(
        entry.verdict,
        entry.kind === "calls" ? "passed" : "not-observed",
        `${row.id} ${entry.kind}`,
      );
    }
  }
  deepEqual(
    [receipt.hooks.complete, receipt.sources],
    [true, { usageComplete: true, helperRecordsComplete: true, releasesComplete: true }],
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
  ok(
    text.includes(
      "Rows: 0 passed, 0 failed, 5 not observed, 0 attested by the driver (never counted as passed)",
    ),
    text,
  );
  ok(
    text.includes(
      "Usage lines complete; helper records complete; forced-release receipts complete (a verdict an unread record could change is not observed)",
    ),
    text,
  );
  ok(
    text.includes(
      `  segment from ${at("10:50:20")} for 9m40s (anchored on the typed prompt's record)`,
    ),
    text,
  );
  ok(text.includes(`  segment from ${at("10:20:00")} for 20m00s (on the driver's clock)`), text);
  ok(text.includes("  not marked in this run"), text);
  ok(text.includes("driver missing  answered-as-user:"), text);

  // 一行只因驱动者答"否"而不过标"FAILED (driver)"；要记下的宿主事实单列。
  const [first] = receipt.rows;
  ok(first !== undefined);
  const driverText = renderLiveCheckReceipt({
    ...receipt,
    rows: [
      {
        ...first,
        verdict: "failed",
        attest: [{ key: "confirmed-after-yes", text: "applied after the yes", answer: "no" }],
        notes: ["whether the settings key list changed"],
      },
    ],
  });
  ok(driverText.includes(`FAILED (driver)  ${SEGMENT.relaunch}`), driverText);
  ok(driverText.includes("  FAILED (driver)  confirmed-after-yes: applied after the yes"));
  ok(driverText.includes("  note to record: whether the settings key list changed"));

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

test("a row without an end marker or with an empty segment is not judged even with the driver's yes, without a snapshot a pod window's sessions are not attributed, and a calls slot counts only its own window's inspects", {
  timeout: 120_000,
}, async (t) => {
  const facts = await scenario(t);
  const markRun = (
    run: string,
    action: Parameters<typeof markLiveRound>[0]["action"],
    time: string,
  ) =>
    markLiveRound({
      repository: facts.repository,
      run,
      workspace: facts.workspace.root,
      artifact: ARTIFACT,
      action,
      now: ms(time),
    });
  const begin = { begin: { round: "walk-1.4.11", slots: { P1: "ProductA" } } };
  await markRun("open-run", begin, "10:10:00");
  await markRun("open-run", { row: { id: SEGMENT.relaunch } }, "10:20:00");
  await markRun("empty-run", begin, "10:10:00");
  await markRun("empty-run", { row: { id: SEGMENT.relaunch } }, "10:20:00");
  await markRun("empty-run", { end: true }, "10:20:00");
  for (const [run, problem] of [
    ["open-run", "no end marker"],
    ["empty-run", "empty segment"],
  ] as const) {
    writeFileSync(
      path.join(liveRunDirectory(facts.repository, run), "attest.json"),
      JSON.stringify({
        [SEGMENT.relaunch]: { "confirmed-after-yes": "yes", "summary-whole": "yes" },
      }),
    );
    const receipt = await checkLiveRound({
      repository: facts.repository,
      run,
      workspace: facts.workspace.root,
      artifact: ARTIFACT,
      now: ms("11:30:00"),
    });
    const row = receipt.rows.find((entry) => entry.id === SEGMENT.relaunch);
    ok(row !== undefined);
    deepEqual([row.verdict, row.segment?.problem], ["not-observed", problem]);
    deepEqual(
      row.assertions.map((entry) => [entry.verdict, entry.detail]),
      row.assertions.map(() => ["not-observed", problem]),
    );
    deepEqual(
      row.attest.map((entry) => entry.answer),
      ["yes", "yes"],
    );
    ok(
      renderLiveCheckReceipt(receipt).includes(
        `  segment from ${at("10:20:00")}: not judged (${problem})`,
      ),
    );
  }

  // S9：手写的标记没有快照，会话按第一条记录的工作目录归给槽；pod 的产品窗口的根是仓库的主检出，分不出来。
  const hand = (run: string, slots: Readonly<Record<string, string>>) =>
    handMarkers(facts.repository, run, [
      { mark: "begin", at: at("10:10:00"), round: "walk-1.4.11", slots },
      { mark: "row", at: at("10:20:00"), row: SEGMENT.relaunch },
      { mark: "end", at: at("10:40:00") },
    ]);
  hand("hand-pod", { P1: "feature-x/ProductA" });
  hand("hand-primary", { P1: "ProductA" });
  const rows: Readonly<Record<string, readonly LiveAssertion[]>> = {
    [SEGMENT.relaunch]: [
      { kind: "prompts", slot: "P1", session: "any", count: 2 },
      { kind: "sessionStarts", slot: "P1", count: 2 },
    ],
  };
  const pod = (await judge(facts, rows, "hand-pod")).get(SEGMENT.relaunch) ?? [];
  deepEqual(
    pod.map((entry) => [entry.verdict, entry.detail]),
    [0, 1].map(() => [
      "not-observed",
      "session ownership unclear: without a binding snapshot a pod window cannot be told from the primary checkout",
    ]),
  );
  deepEqual(verdicts(await judge(facts, rows, "hand-primary"), SEGMENT.relaunch), [
    "passed",
    "passed",
  ]);

  // 1.4.12：P1 在 pod 里时 `calls` 的槽带工作树的标记，只数那个窗口的 inspect；主检出的 P1 不数它。
  const podProduct = judgmentWindow(facts.workspace, "feature-x", "product").windowId;
  const inspectLine = (time: string, result: unknown) =>
    usage(
      facts.workspace,
      time,
      "wakeflow_register_window_binding",
      { operation: "inspect", windowId: podProduct },
      { ok: true, result },
    );
  inspectLine("10:25:00", await inspectWindow(facts.workspace, RUNTIME, podProduct));
  // 主 Controller 的一次真的 inspect（F1 用，配置改动之前取结果，行在后面写）。
  const mainController = judgmentWindow(facts.workspace, "main", "controller").windowId;
  const mainInspection = await inspectWindow(facts.workspace, RUNTIME, mainController);
  type CallsRow = Extract<LiveAssertion, { kind: "calls" }>;
  const inspects = (
    count: CallsRow["count"],
    filter: Pick<CallsRow, "slot" | "judgment">,
  ): Readonly<Record<string, readonly LiveAssertion[]>> => ({
    [SEGMENT.relaunch]: [
      { kind: "calls", tool: "register_window_binding", op: "operation=inspect", ...filter, count },
    ],
  });
  deepEqual(
    verdicts(await judge(facts, inspects(1, { slot: "P1" }), "hand-pod"), SEGMENT.relaunch),
    ["passed"],
  );
  deepEqual(
    verdicts(await judge(facts, inspects(0, { slot: "P1" }), "hand-primary"), SEGMENT.relaunch),
    ["passed"],
  );
  // SF1：一行 inspect 没有槽与判断（更早的写入方）：不是对不上，按没读到判，回执说出几行。
  inspectLine("10:30:00", {});
  const lacking = (await judge(facts, inspects(0, { slot: "P1" }), "hand-primary")).get(
    SEGMENT.relaunch,
  );
  deepEqual(
    lacking?.map((entry) => [entry.verdict, entry.detail.split("; read:")[0]]),
    [["not-observed", "1 call(s) passing the other filters lack a member this row filters on"]],
  );
  deepEqual(
    verdicts(
      await judge(facts, inspects({ atLeast: 2 }, { judgment: "nominal/none" }), "hand-pod"),
      SEGMENT.relaunch,
    ),
    ["not-observed"],
  );
  // SF2：第二个工作树 pod 里同一个仓库的窗口与 P1 共用一个槽：行分不出是哪一个，未观察。
  const configPath = path.join(facts.workspace.root, "wakeflow.config.json");
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  const featurePod = config.pods.find((pod: { name?: string }) => pod.name === "feature-x");
  const featureWindow = config.topology.windows.find(
    (window: { windowId: string }) => window.windowId === podProduct,
  );
  const secondPod = "pod_99999999-9999-4999-8999-999999999999";
  config.pods.push({ ...featurePod, podId: secondPod, name: "feature-y" });
  config.topology.windows.push({
    ...featureWindow,
    windowId: "window_99999999-9999-4999-8999-999999999999",
    podId: secondPod,
  });
  writeFileSync(configPath, JSON.stringify(config));
  const shared = (await judge(facts, inspects(1, { slot: "P1" }), "hand-pod")).get(
    SEGMENT.relaunch,
  );
  deepEqual(
    shared?.map((entry) => [entry.verdict, entry.detail]),
    [
      [
        "not-observed",
        "2 configured windows share P1's usage slot, the lines cannot tell them apart",
      ],
    ],
  );

  // 第二眼 F1：C 映射到 feature-x 的 Controller，快照里也是它；段里只有主 Controller 的一行 inspect。pod 在配置里时
  // C 的槽是 `controller@worktree`，那一行不算（不过）；pod 从配置里去掉之后，按快照的标识推出的槽会是主 pod 的
  // `controller`，所以槽只从配置里找得到的窗口取，找不到就未观察，不是通过。段从 10:32 开始，前面那几行不在里面。
  const podController = judgmentWindow(facts.workspace, "feature-x", "controller").windowId;
  handMarkers(facts.repository, "hand-pod-controller", [
    {
      mark: "begin",
      at: at("10:10:00"),
      round: "walk-1.4.11",
      slots: { C: "feature-x/ProductA" },
      snapshot: {
        windows: { C: { windowId: podController, binding: null, claimed: false } },
        boundHandles: [],
      },
    },
    { mark: "row", at: at("10:32:00"), row: SEGMENT.relaunch },
    { mark: "end", at: at("10:40:00") },
  ]);
  usage(
    facts.workspace,
    "10:35:00",
    "wakeflow_register_window_binding",
    { operation: "inspect", windowId: mainController },
    { ok: true, result: mainInspection },
  );
  const onC = inspects(1, { slot: "C" });
  deepEqual(verdicts(await judge(facts, onC, "hand-pod-controller"), SEGMENT.relaunch), ["failed"]);
  config.pods = config.pods.filter((pod: { podId: string }) => pod.podId !== featurePod.podId);
  config.topology.windows = config.topology.windows.filter(
    (window: { podId: string }) => window.podId !== featurePod.podId,
  );
  writeFileSync(configPath, JSON.stringify(config));
  deepEqual(
    (await judge(facts, onC, "hand-pod-controller"))
      .get(SEGMENT.relaunch)
      ?.map((entry) => [entry.verdict, entry.detail]),
    [["not-observed", "C has no window with a usage slot in the configuration"]],
  );

  // 第二眼 F4（B8）：按 `next` 筛时，一行成功的 status 没有责任方（更早的写入方，或写入方丢掉了那一对）：不是对不上，
  // 按没读到判；"恰好 0 次"因此未观察，不是通过。
  usage(facts.workspace, "10:36:00", "wakeflow_status", {}, { ok: true, result: {} });
  const lackingNext = (
    await judge(
      facts,
      { [SEGMENT.relaunch]: [{ kind: "calls", tool: "status", next: "window-launch", count: 0 }] },
      "hand-pod-controller",
    )
  ).get(SEGMENT.relaunch);
  deepEqual(
    lackingNext?.map((entry) => [entry.verdict, entry.detail.split("; read:")[0]]),
    [["not-observed", "1 call(s) passing the other filters lack a member this row filters on"]],
  );
});

test("verdictOnRead: a complete source compares as read; an incomplete one keeps only the verdicts no unread record can change", () => {
  const cases: readonly (readonly [Parameters<typeof verdictOnRead>[0], boolean, string])[] = [
    [{ found: 2, count: 2 }, true, "passed"],
    [{ found: 1, count: 2 }, true, "failed"],
    [{ found: 2, count: 2 }, false, "not-observed"],
    [{ found: 1, count: 2 }, false, "not-observed"],
    [{ found: 3, count: 2 }, false, "failed"],
    [{ found: 0, count: 0 }, true, "passed"],
    [{ found: 0, count: 0 }, false, "not-observed"],
    [{ found: 2, count: { atLeast: 1 } }, false, "passed"],
    [{ found: 0, count: { atLeast: 1 } }, false, "not-observed"],
    [{ found: 0, count: { atLeast: 1 } }, true, "failed"],
    [{ found: 1, count: { atMost: 1 } }, true, "passed"],
    [{ found: 1, count: { atMost: 1 } }, false, "not-observed"],
    [{ found: 2, count: { atMost: 1 } }, false, "failed"],
    [{ holds: true }, true, "passed"],
    [{ holds: false }, true, "failed"],
    [{ holds: true }, false, "not-observed"],
    [{ holds: false }, false, "not-observed"],
  ];
  for (const [comparison, complete, expected] of cases) {
    equal(verdictOnRead(comparison, complete), expected, JSON.stringify([comparison, complete]));
  }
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

test("harness-escalated-failed-steps counts the steps an escalate{harness-defect} names that the reviewed result failed as a harness defect, and an unreadable Demand leaves a row that names the n-th Demand not observed", {
  timeout: 120_000,
}, async (t) => {
  // 出路的 Demand 经治理夹具与测试决定工具写下：第二步判为步骤写错了，升级点名它（T2 评审 S10）。
  const fixture = await createTestDeliveryWorkspaceFixture({ maxAttempts: 2 });
  t.after(() => cleanupTestDeliveryWorkspaceFixture(fixture));
  const [first, second] = fixture.testStepIds;
  ok(first !== undefined && second !== undefined);
  const delivered = await deliverFixtureTestTarget(fixture);
  await importFixtureTestResult(fixture, delivered, {
    steps: [
      passingStep(first, fixture.evidence),
      failingStep(second, fixture.evidence, "harness-defect"),
    ],
  });
  await landFixtureTargetCompletion(fixture, fixture.testRoute, TEST_TARGET_STOPPED_AT);
  const inspection = await inspectFixtureReview(fixture, fixture.testTargetTaskId, {
    clock: () => TEST_REVIEW_INSPECTED_AT,
  });
  const escalation: NonNullable<TestReviewDecisionRequest["escalation"]> = {
    classification: "harness-defect",
    stepIds: [second],
    userDecision: {
      issue: "The failed step's expected value contradicts the acceptance criterion.",
      requirementRefs: [],
      evidence: [],
      recommendation: "Replace the contract: change only that step's expected value.",
    },
  };
  const escalated = await TEST_REVIEW_DECISION_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    {
      ...fixtureTestDecisionRequest(
        fixture,
        inspection,
        await currentFixtureStreamRevision(fixture),
        "live-harness-escalate",
      ),
      decision: "escalate",
      assessment: { conclusion: "inconclusive", evidenceSufficiency: "sufficient" },
      independentChecks: [
        {
          checkId: "controller-harness-check",
          method: "Read the failed step's expected value against the acceptance criterion.",
          outcome: "failed",
          observation: "The expected value is wrong; the product meets the criterion.",
        },
      ],
      escalation,
    },
    decisionOptions(TEST_REVIEW_DECIDED_AT, "b4b4b4b4-b4b4-44b4-84b4-b4b4b4b4b4b4"),
  );
  equal(escalated.status, "committed");

  const repository = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-live-harness-")));
  t.after(() => rmSync(repository, { recursive: true, force: true }));
  const row = "walk.wrong-step-way-out";
  handMarkers(repository, "harness-run", [
    { mark: "begin", at: "2000-01-01T00:00:00.000Z", round: "walk-1.4.11", slots: {} },
    { mark: "row", at: "2000-01-01T00:00:01.000Z", row },
    { mark: "end", at: "2100-01-01T00:00:00.000Z" },
  ]);
  const round: LiveRound = {
    id: "walk-1.4.11",
    title: "test",
    transport: "any",
    slots: {},
    rows: [
      {
        id: row,
        title: row,
        class: 1,
        setup: "test",
        demand: { run: 1 },
        assert: [
          { kind: "demand", measure: "harness-escalated-failed-steps", count: 1 },
          { kind: "demand", measure: "harness-escalated-failed-steps", count: 0 },
        ],
      },
    ],
  };
  const where = {
    workspace: fixture.workspacePath,
    repository,
    run: "harness-run",
    now: Date.parse("2100-01-01T00:00:00.000Z"),
  };
  const judged = await judgeRound(where, round);
  deepEqual(verdicts(judged, row), ["passed", "failed"], JSON.stringify(judged.get(row)));

  // 修正轮评审 MF2：再有一个读不出的 Demand（同一条提交序列的副本，经文件系统写坏；手写的只有写坏的那一下）。它
  // 开始的时刻不知道，`run: 1` 可能就是它：两个断言都未观察，不拿读得出的那一个顶替。
  const current = path.join(fixture.workspacePath, ".wakeflow-active", "current");
  const [demand] = readdirSync(current).filter((name) => name.startsWith("demand_"));
  ok(demand !== undefined);
  const copy = path.join(current, createWakeflowDurableId("demand"));
  cpSync(path.join(current, demand), copy, { recursive: true });
  for (const name of readdirSync(copy, { recursive: true }).map(String)) {
    const file = path.join(copy, name);
    if (lstatSync(file).isFile()) writeFileSync(file, "{");
  }
  const unread = await judgeRound(where, round);
  deepEqual(verdicts(unread, row), ["not-observed", "not-observed"]);
  for (const entry of unread.get(row) ?? []) equal(entry.detail, "1 Demand(s) could not be read");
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
