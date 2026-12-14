import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { STATUS_TOOL, VERIFY_TOOL } from "../../../src/capabilities/observation/tool.js";
import { parseSha256Digest, type Sha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { renderClaudeCodeWindowLaunchValues } from "../../../src/hosts/claude-code/claude-code-window-launch-instructions.js";
import type { WakeflowHostRuntime } from "../../../src/workspace/host/wakeflow-host.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CLAUDE_CODE_TEST_HOST_RUNTIME, withCurrentHost } from "../../support/host-runtimes.js";
import {
  addFeatureCheckout,
  createJudgmentWorkspace,
  inspectWindow,
  JUDGMENT_CLOCK,
  type JudgmentWorkspace,
  judgmentWindow,
  registerJudgmentWindow,
  removeFeatureCheckout,
  writeJudgmentRecord,
} from "./window-judgment-workspace.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：status 的窗口经同一份事实与同一个判断挑出（1.4.10 批 1），路线的名字、次序与结果形状不变，
 * 有意的不同只有三处：
 *
 * (a) 启动取值漂移不再让窗口留在摘要档里（`launchIntent` 字段照报）；
 * (b) 开着的 worktree pod 里，当前绑定那一代回执说检出没了的产品窗口，在助手开窗口的传输上得到 `window-launch`
 *     （subject 是窗口，open-items Y26）；
 * (c) tmux 上绑定会话以清空以外的方式结束、此后没有再开始的窗口，即使版本是当前的，也走已有的逐窗口过期路线：
 *     对话过的 `stale-window-resume`（窗格不在时它的步骤就是在新窗格里恢复），没对话过的
 *     `stale-window-relaunch`；版本不旧时不出汇总项 `window-artifact-stale`（故障表 R1）。桌面会话的结束不说明
 *     窗口不在（空闲的进程会自己退出），不出路线。
 *
 * 1.4.12 批 E2a：路线的属主与工具跟随判断的动作（G20：分支还在的检出没了是请使用者）；不在场的窗口版本旧了也不算
 * 过期、不出汇总项，不持有认领时排在 Demand 前沿之后（L12 E1）。
 *
 * 1.4.13 第 S 批（H19）：窗口 `session.model.observed` 是绑定会话最近一次报告的模型（会话开始或一轮结束时），与配置
 * 的并排，不比较、不产生下一步；换绑之后不借前一个会话的。
 */

const INSTALLED = parseSha256Digest(`sha256:${"d".repeat(64)}`);
const OLDER = parseSha256Digest(`sha256:${"c".repeat(64)}`);
const PROCESS = 5150;

/** 与组合根一致的 Claude 进程：带启动取值渲染器与制品身份（1.4.10、磁盘上的摘要是 INSTALLED）。 */
const CLAUDE: Readonly<WakeflowHostRuntime> = Object.freeze({
  ...withCurrentHost(CLAUDE_CODE_TEST_HOST_RUNTIME, {
    renderLaunchValues: renderClaudeCodeWindowLaunchValues,
  }),
  artifact: Object.freeze({
    version: "1.4.10",
    manifestDigest: INSTALLED,
    readCurrentManifestDigest: (): Sha256Digest => INSTALLED,
    assertUnchanged: () => {},
  }),
});

let pane = 0;

function tmuxCoordinates() {
  pane += 1;
  return { socketName: null, sessionName: "wakeflow", windowId: `@${pane}`, paneId: `%${pane}` };
}

interface BindOptions {
  readonly cwd?: string;
  readonly conversed?: boolean;
  readonly stale?: boolean;
  readonly observation?: Readonly<Record<string, unknown>>;
}

/** 在一个窗口的根里开始会话（当前或旧的制品）、登记它，按需对话一次。 */
async function bind(
  workspace: JudgmentWorkspace,
  runtime: Readonly<WakeflowHostRuntime>,
  windowId: string,
  sessionId: string,
  options: Readonly<BindOptions> = {},
) {
  const window = workspace.windows.find((entry) => entry.windowId === windowId);
  const cwd = options.cwd ?? window?.root ?? workspace.root;
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "session-start",
    sessionId,
    cwd,
    at: "2026-12-01T09:00:00.000Z",
    startSource: "startup",
    hostProcessId: PROCESS,
    artifactManifestDigest: options.stale === true ? OLDER : INSTALLED,
    artifactVersion: options.stale === true ? "1.4.9" : "1.4.10",
  });
  const binding = await registerJudgmentWindow(
    workspace,
    runtime,
    windowId,
    { kind: "claude-session", value: sessionId },
    options.observation ?? { tmux: tmuxCoordinates() },
  );
  if (options.conversed !== false) {
    await writeJudgmentRecord(workspace, {
      hostId: "claude-code",
      event: "user-prompt-submit",
      sessionId,
      cwd,
      at: "2026-12-01T09:05:00.000Z",
    });
  }
  return binding;
}

async function endSession(
  workspace: JudgmentWorkspace,
  sessionId: string,
  at: string,
  endReason: string | null = "prompt_input_exit",
): Promise<void> {
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "session-end",
    sessionId,
    cwd: workspace.root,
    at,
    endReason,
    hostProcessId: PROCESS,
  });
}

type Row = readonly [string, string | null, string, string | null];

async function statusOf(
  workspace: JudgmentWorkspace,
  runtime: Readonly<WakeflowHostRuntime> = CLAUDE,
  detail: "full" | "summary" = "full",
) {
  const status = await STATUS_TOOL.run(runtime, { root: workspace.root, detail }, JUDGMENT_CLOCK);
  return {
    status,
    rows: status.nextActions.map(
      (action): Row => [action.owner, action.tool, action.reason, action.subject],
    ),
    listed: status.windows.map((window): string => window.windowId),
  };
}

function windowRows(rows: readonly Row[], windowId: string): readonly Row[] {
  return rows.filter((row) => row[3] === windowId);
}

test("(c) tmux：绑定会话以清空以外的方式结束、此后没有再开始的窗口走逐窗口过期路线，版本当前时不出汇总项，摘要档列出它；清空的结束与恢复之后的结束不出路线", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CLAUDE);
  const controller = judgmentWindow(workspace, "main", "controller");
  const design = judgmentWindow(workspace, "main", "design");
  const testWindow = judgmentWindow(workspace, "main", "test");
  const product = judgmentWindow(workspace, "main", "product");
  await bind(workspace, CLAUDE, controller.windowId, "a0a0a0a0-0000-4000-8000-000000000000");
  await bind(workspace, CLAUDE, design.windowId, "a1a1a1a1-1111-4111-8111-111111111111");
  await bind(workspace, CLAUDE, testWindow.windowId, "a2a2a2a2-2222-4222-8222-222222222222", {
    conversed: false,
  });
  await bind(workspace, CLAUDE, product.windowId, "a3a3a3a3-3333-4333-8333-333333333333");
  const before = await statusOf(workspace);
  for (const window of [controller, design, testWindow, product]) {
    deepEqual(
      windowRows(before.rows, window.windowId),
      [],
      "a current, running window has no route",
    );
  }

  // 窗格被关掉：对话过的设计窗口与从未对话过的测试窗口各写下一条结束。
  await endSession(workspace, "a1a1a1a1-1111-4111-8111-111111111111", "2026-12-01T09:30:00.000Z");
  await endSession(workspace, "a2a2a2a2-2222-4222-8222-222222222222", "2026-12-01T09:31:00.000Z");
  // 产品窗口被清空（没有接续的开始记录）：清空结束的是会话，不是窗口。
  await endSession(
    workspace,
    "a3a3a3a3-3333-4333-8333-333333333333",
    "2026-12-01T09:32:00.000Z",
    "clear",
  );
  // Controller 的会话结束过、随后又被恢复（同一个会话的开始晚于结束）。
  await endSession(workspace, "a0a0a0a0-0000-4000-8000-000000000000", "2026-12-01T09:33:00.000Z");
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "session-start",
    sessionId: "a0a0a0a0-0000-4000-8000-000000000000",
    cwd: workspace.root,
    at: "2026-12-01T09:34:00.000Z",
    startSource: "resume",
    hostProcessId: PROCESS + 1,
    artifactManifestDigest: INSTALLED,
    artifactVersion: "1.4.10",
  });

  const after = await statusOf(workspace);
  deepEqual(windowRows(after.rows, design.windowId), [
    ["controller", null, "stale-window-resume", design.windowId],
  ]);
  deepEqual(windowRows(after.rows, testWindow.windowId), [
    [
      "controller",
      "wakeflow_register_window_binding",
      "stale-window-relaunch",
      testWindow.windowId,
    ],
  ]);
  deepEqual(windowRows(after.rows, product.windowId), []);
  deepEqual(windowRows(after.rows, controller.windowId), []);
  equal(
    after.rows.some((row) => row[2] === "window-artifact-stale"),
    false,
    "no window's artifact is stale",
  );
  // 两条路线紧挨着、按 windowId 排在最前（制品与维护都没有事）；建到一半的 feature-x 的登记排在它们之前，与主 pod
  // 的登记同一处（1.4.12 E3d，L11 G1；下一条用例钉住那个次序）。
  deepEqual(
    after.rows
      .filter((row) => row[2] !== "pod-window-registration")
      .slice(0, 2)
      .map((row) => row[3]),
    [design.windowId, testWindow.windowId].sort(),
  );
  const summary = await statusOf(workspace, CLAUDE, "summary");
  equal(summary.listed.includes(design.windowId), true);
  equal(summary.listed.includes(testWindow.windowId), true);
  equal(summary.listed.includes(product.windowId), false);
});

test("(c) 不在了又版本旧了：同一条逐窗口路线，不算过期、不出汇总项、不让 runtime 门不通过、排在 pod 窗口登记之后（1.4.12 E2a，L12 E1）；桌面会话的结束不说明窗口不在，不出路线", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CLAUDE);
  const design = judgmentWindow(workspace, "main", "design");
  await bind(workspace, CLAUDE, design.windowId, "b1b1b1b1-1111-4111-8111-111111111111", {
    stale: true,
  });
  await endSession(workspace, "b1b1b1b1-1111-4111-8111-111111111111", "2026-12-01T09:30:00.000Z");
  const tmux = await statusOf(workspace);
  // 1.4.12 批 E2a（L12 E1）：不在场的窗口没有在跑的服务，版本旧了也不算过期、不出汇总项；不持有认领时排在
  // Demand 前沿与 pod 窗口登记之后。
  deepEqual(windowRows(tmux.rows, design.windowId), [
    ["controller", null, "stale-window-resume", design.windowId],
  ]);
  equal(
    tmux.rows.some((row) => row[2] === "window-artifact-stale"),
    false,
  );
  const resumeAt = tmux.rows.findIndex((row) => row[3] === design.windowId);
  equal(
    tmux.rows.some((row, index) => row[2] === "pod-window-registration" && index > resumeAt),
    false,
  );
  equal(
    tmux.rows.some((row) => row[2] === "pod-window-registration"),
    true,
  );
  // 它也不让 verify 的 runtime-artifact 门因 windows-stale 不通过。
  const verify = await VERIFY_TOOL.run(CLAUDE, { root: workspace.root }, JUDGMENT_CLOCK);
  const runtimeGate = verify.gates.find((gate) => gate.name === "runtime-artifact");
  equal(runtimeGate?.code?.includes("windows-stale") ?? false, false, runtimeGate?.code ?? "");

  const desktopWorkspace = await createJudgmentWorkspace(t, CLAUDE, {
    "claude-code": { windowTransport: "desktop" },
  });
  const desktopDesign = judgmentWindow(desktopWorkspace, "main", "design");
  await bind(
    desktopWorkspace,
    CLAUDE,
    desktopDesign.windowId,
    "b2b2b2b2-2222-4222-8222-222222222222",
    {
      observation: { desktop: { sessionId: "local_b2b2b2b2-2222-4222-8222-222222222222" } },
    },
  );
  await endSession(
    desktopWorkspace,
    "b2b2b2b2-2222-4222-8222-222222222222",
    "2026-12-01T09:30:00.000Z",
  );
  deepEqual(windowRows((await statusOf(desktopWorkspace)).rows, desktopDesign.windowId), []);
});

test("(b) worktree pod 的产品窗口检出被删掉：tmux 上得到 window-launch，分支还在时归使用者、不带工具（1.4.12 E2a，G20），摘要档列出它；它版本旧了也不再走过期路线；检出还在时没有路线", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CLAUDE);
  const feature = judgmentWindow(workspace, "feature-x", "product");
  const checkout = addFeatureCheckout(workspace);
  await bind(workspace, CLAUDE, feature.windowId, "c1c1c1c1-1111-4111-8111-111111111111", {
    cwd: checkout.checkout,
    stale: true,
    observation: {
      tmux: tmuxCoordinates(),
      worktree: { porcelain: checkout.porcelain, commonDir: checkout.commonDir },
    },
  });
  const present = await statusOf(workspace);
  deepEqual(windowRows(present.rows, feature.windowId), [
    ["controller", null, "stale-window-resume", feature.windowId],
  ]);

  removeFeatureCheckout(workspace, checkout.checkout);
  const missing = await statusOf(workspace);
  // 1.4.12 批 E2a（G20）：检出的分支还在，判断请使用者（`checkout-branch-exists`），status 说同一个属主、不带工具。
  deepEqual(windowRows(missing.rows, feature.windowId), [
    ["user", null, "window-launch", feature.windowId],
  ]);
  // 这是唯一一个过期的窗口，它改走 window-launch 之后汇总项也不再出现。
  equal(
    missing.rows.some((row) => row[2] === "window-artifact-stale"),
    false,
  );
  const summary = await statusOf(workspace, CLAUDE, "summary");
  equal(summary.listed.includes(feature.windowId), true);
});

test("(a) 启动取值漂移不再让一个其余都安静的窗口留在摘要档里；完整档的 launchIntent 照报 drifted", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CLAUDE);
  const design = judgmentWindow(workspace, "main", "design");
  await bind(workspace, CLAUDE, design.windowId, "d1d1d1d1-1111-4111-8111-111111111111");
  // 现在的启动取值换了模型：绑定记下的取值与之不同，窗口漂移。
  const reconfigured = withCurrentHost(CLAUDE, {
    renderLaunchValues: (input) => ({
      ...renderClaudeCodeWindowLaunchValues(input),
      model: "other",
    }),
  });
  const full = await statusOf(workspace, reconfigured);
  const window = full.status.windows.find((entry) => entry.windowId === design.windowId);
  equal((window?.launchIntent as { status: string } | null)?.status, "drifted");
  const summary = await statusOf(workspace, reconfigured, "summary");
  equal(summary.listed.includes(design.windowId), false);
  equal(
    Number((summary.status as { windowsQuiet?: number }).windowsQuiet) >= 1,
    true,
    "the drifted window is counted as quiet",
  );
});

test("H19（1.4.13 第 S 批）：session.model.observed 是绑定会话最近一次报告的模型——开始、一轮结束时换了的、不带模型的恢复、再带模型的开始，按记录次序取最后一个；与配置的别名并排、不产生下一步；认下清空之后的新会话没报过就是 null", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CLAUDE, {
    "claude-code": { launch: { modelByRole: { design: "opus" } } },
  });
  const design = judgmentWindow(workspace, "main", "design");
  const S1 = "e1e1e1e1-1111-4111-8111-111111111111";
  const S2 = "e2e2e2e2-2222-4222-8222-222222222222";
  const tmux = {
    tmux: { socketName: null, sessionName: "wakeflow", windowId: "@91", paneId: "%91" },
  };
  const record = (
    input: Omit<Parameters<typeof writeJudgmentRecord>[1], "hostId" | "sessionId" | "cwd">,
  ) =>
    writeJudgmentRecord(workspace, {
      hostId: "claude-code",
      sessionId: S1,
      cwd: design.root,
      ...input,
    });
  const observedModel = async () => {
    const { status } = await statusOf(workspace);
    const window = status.windows.find((entry) => entry.windowId === design.windowId);
    // 结果是准入后的无原型对象：转成普通对象再比较。
    return JSON.parse(
      JSON.stringify((window?.session as { model: unknown } | null)?.model ?? null),
    );
  };
  await record({
    event: "session-start",
    at: "2026-12-01T09:00:00.000Z",
    startSource: "startup",
    hostProcessId: PROCESS,
    model: "claude-opus-5",
    artifactManifestDigest: INSTALLED,
    artifactVersion: "1.4.10",
  });
  await registerJudgmentWindow(
    workspace,
    CLAUDE,
    design.windowId,
    { kind: "claude-session", value: S1 },
    tmux,
  );
  deepEqual(await observedModel(), { configured: "opus", observed: "claude-opus-5" });
  // 使用者在窗口里换了模型、做完一轮：Stop 报的是新模型。
  await record({ event: "user-prompt-submit", at: "2026-12-01T09:05:00.000Z", prompt: "Go on." });
  await record({ event: "stop", at: "2026-12-01T09:05:30.000Z", model: "claude-sonnet-5" });
  deepEqual(await observedModel(), { configured: "opus", observed: "claude-sonnet-5" });
  // 不带模型的恢复与不带模型的 Stop（更早的宿主）：空报告不抹掉先前的值。
  await record({
    event: "session-start",
    at: "2026-12-01T09:10:00.000Z",
    startSource: "resume",
    hostProcessId: PROCESS + 1,
    artifactManifestDigest: INSTALLED,
    artifactVersion: "1.4.10",
  });
  await record({ event: "stop", at: "2026-12-01T09:12:00.000Z", effort: "high" });
  deepEqual(await observedModel(), { configured: "opus", observed: "claude-sonnet-5" });
  // 之后又一次带模型的开始：按记录次序它是最后一个。
  await record({
    event: "session-start",
    at: "2026-12-01T09:20:00.000Z",
    startSource: "resume",
    hostProcessId: PROCESS + 2,
    model: "claude-opus-5",
    artifactManifestDigest: INSTALLED,
    artifactVersion: "1.4.10",
  });
  deepEqual(await observedModel(), { configured: "opus", observed: "claude-opus-5" });
  // 模型与配置的不同不产生下一步，摘要档不为它列出这个窗口。
  const { rows } = await statusOf(workspace);
  deepEqual(windowRows(rows, design.windowId), []);
  await record({ event: "stop", at: "2026-12-01T09:25:00.000Z", model: "claude-sonnet-5" });
  equal((await statusOf(workspace, CLAUDE, "summary")).listed.includes(design.windowId), false);

  // 清空、认下接替的会话：新会话的开始不带模型（宿主在 /clear 之后不送），换绑之后不借 S1 的。
  await record({
    event: "session-end",
    at: "2026-12-01T09:30:00.000Z",
    endReason: "clear",
    hostProcessId: PROCESS + 2,
  });
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "session-start",
    sessionId: S2,
    cwd: design.root,
    at: "2026-12-01T09:30:01.000Z",
    startSource: "clear",
    hostProcessId: PROCESS + 2,
    artifactManifestDigest: INSTALLED,
    artifactVersion: "1.4.10",
  });
  const cleared = await inspectWindow(workspace, CLAUDE, design.windowId);
  if (cleared.binding.status !== "registered") throw new Error("Expected a binding.");
  const adopted = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    {
      root: workspace.root,
      operation: "replace",
      windowId: design.windowId,
      observation: {
        handle: { kind: "claude-session", value: S2 },
        launchIntentDigest: cleared.launchIntent.intentDigest,
        observedAt: "2026-12-01T10:01:00.000Z",
        ...tmux,
      },
      expectedBindingId: cleared.binding.bindingId,
      expectedBindingDigest: cleared.binding.bindingDigest,
    },
    { clock: () => parseUtcInstant("2026-12-01T10:01:00.000Z") },
  );
  equal(adopted.kind, "WakeflowWindowBindingMutation");
  deepEqual(await observedModel(), { configured: "opus", observed: null });
});
