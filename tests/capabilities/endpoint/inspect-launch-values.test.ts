import { deepEqual, equal } from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import { MAINTAIN_WORKSPACE_TOOL } from "../../../src/capabilities/workspace/tool.js";
import { parseSha256Digest, type Sha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { CLAUDE_CODE_HOST } from "../../../src/hosts/claude-code/claude-code-host.js";
import type { WakeflowHostRuntime } from "../../../src/workspace/host/wakeflow-host.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CLAUDE_CODE_TEST_HOST_RUNTIME, withCurrentHost } from "../../support/host-runtimes.js";
import {
  createJudgmentWorkspace,
  inspectWindow,
  JUDGMENT_CLOCK,
  type JudgmentWorkspace,
  judgmentWindow,
  registerJudgmentWindow,
  writeJudgmentRecord,
} from "../observation/window-judgment-workspace.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：inspect 解析的启动取值（1.4.11，open-items H18、L36；B2 设计与维护者的决定）。1.4.10 现场没过的
 * 那一行写成记录：窗口被切到手动、走一轮、清空、认下接替的会话、插件更新使它变旧——inspect 给出重开，启动参数带
 * `--permission-mode default`，`launchValues` 说它来自会话；重开（换绑）把带上的手动写进绑定取值表，新会话还没对话
 * 就再看一次，仍是手动（挑错 B1）；段内改过的推理强度走同一条路。会话回到配置的取值之后，下一次换绑不再带过去的
 * 名字。带上的名字不让 status 显示漂移，配置真变了时漂移只点名配置的取值。配置
 * `acceptEdits` 对会话的 `auto` 是收紧；段内改过的推理强度带进参数；1.4.10 形状的绑定（没有这两个名字）照旧。
 * 桌面：设权限模式的那一步带解析出的取值，配置的 bypassPermissions 在那里是 auto；没有设强度的步骤。
 */

const INSTALLED = parseSha256Digest(`sha256:${"d".repeat(64)}`);
const OLDER = parseSha256Digest(`sha256:${"c".repeat(64)}`);

/** 有制品身份（判窗口旧不旧）、记启动事实（绑定带 `launch`）的 Claude Code 测试宿主。 */
const RUNTIME: Readonly<WakeflowHostRuntime> = withCurrentHost(
  Object.freeze({
    ...CLAUDE_CODE_TEST_HOST_RUNTIME,
    artifact: Object.freeze({
      version: "1.4.11",
      manifestDigest: INSTALLED,
      readCurrentManifestDigest: (): Sha256Digest => INSTALLED,
      assertUnchanged: () => {},
    }),
  }),
  { renderLaunchValues: CLAUDE_CODE_HOST.renderLaunchValues },
);

const S1 = "a1a1a1a1-1111-4111-8111-111111111111";
const S2 = "b2b2b2b2-2222-4222-8222-222222222222";
const S3 = "c3c3c3c3-3333-4333-8333-333333333333";
const S4 = "d4d4d4d4-4444-4444-8444-444444444444";

const tmuxAt = (pane: number) => ({
  tmux: { socketName: null, sessionName: "wakeflow", windowId: `@${pane}`, paneId: `%${pane}` },
});

function clock(at: string) {
  return { clock: () => parseUtcInstant(at) };
}

function flag(execution: unknown, name: string): string | undefined {
  const args = (execution as { readonly arguments: readonly string[] }).arguments;
  return args[args.indexOf(name) + 1];
}

/** 结果是准入后的无原型对象：转成普通对象再比较。 */
function plain(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value));
}

function bindingFile(workspace: JudgmentWorkspace, windowId: string): Record<string, unknown> {
  const file = path.join(
    workspace.root,
    ".wakeflow-local/runtime/hosts/claude-code/identity/window-bindings",
    `${windowId}.json`,
  );
  const binding = JSON.parse(readFileSync(file, "utf8")) as {
    readonly launch?: { readonly values: Record<string, unknown> };
  };
  return binding.launch?.values ?? {};
}

async function start(
  workspace: JudgmentWorkspace,
  sessionId: string,
  at: string,
  source: "startup" | "clear",
  hostProcessId: number,
  digest: Sha256Digest = INSTALLED,
) {
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "session-start",
    sessionId,
    cwd: judgmentWindow(workspace, "main", "design").root,
    at,
    startSource: source,
    hostProcessId,
    artifactManifestDigest: digest,
    artifactVersion: digest === INSTALLED ? "1.4.11" : "1.4.10",
  });
}

/** 一轮：提交带权限模式，停止带权限模式与推理强度。 */
async function turn(
  workspace: JudgmentWorkspace,
  sessionId: string,
  at: number,
  permissionMode: string,
  effort: string,
) {
  const cwd = judgmentWindow(workspace, "main", "design").root;
  const instant = (second: number) => new Date(Date.UTC(2026, 11, 1, 9, 0, second)).toISOString();
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "user-prompt-submit",
    sessionId,
    cwd,
    at: instant(at),
    permissionMode,
  });
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "stop",
    sessionId,
    cwd,
    at: instant(at + 1),
    permissionMode,
    effort,
  });
}

async function replace(
  workspace: JudgmentWorkspace,
  windowId: string,
  sessionId: string,
  observation: Readonly<Record<string, unknown>>,
  at: string,
) {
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
        observedAt: at,
        ...observation,
      },
      expectedBindingId: inspected.binding.bindingId,
      expectedBindingDigest: inspected.binding.bindingDigest,
    },
    clock(at),
  );
  if (result.kind !== "WakeflowWindowBindingMutation" || result.disposition !== "replaced") {
    throw new Error("Expected a replaced binding.");
  }
  return result;
}

async function reconfigureClaude(root: string, claude: Record<string, unknown>) {
  const desired = JSON.parse(readFileSync(path.join(root, "wakeflow.config.json"), "utf8")) as {
    hosts?: Record<string, unknown>;
  };
  desired.hosts = { ...(desired.hosts ?? {}), "claude-code": claude };
  const request = {
    root,
    action: "reconfigure",
    mode: "preview",
    request: { desiredConfig: desired },
  } as const;
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(RUNTIME, request);
  if (preview.mode !== "preview" || preview.planDigest === null) {
    throw new Error("Expected a ready reconfigure preview.");
  }
  await MAINTAIN_WORKSPACE_TOOL.run(RUNTIME, {
    ...request,
    mode: "apply",
    planDigest: preview.planDigest,
  });
}

async function launchIntentOf(workspace: JudgmentWorkspace, windowId: string) {
  const status = await STATUS_TOOL.run(RUNTIME, { root: workspace.root }, JUDGMENT_CLOCK);
  const window = status.windows.find((entry) => entry.windowId === windowId);
  if (window === undefined || window.launchIntent === null) throw new Error("Expected a window.");
  return plain({
    status: window.launchIntent.status,
    comparison: window.launchIntent.comparison,
    changes: window.launchIntent.changes,
  });
}

test("tmux，现场没过的那一行（L36）：手动与改过的强度、一轮、清空、认下、变旧——inspect 给出重开并带上两者；换绑写进绑定，重开之后没对话再看仍是它们（B1）；带上的名字不让 status 漂移，配置变了只点名配置的取值；会话回到配置的取值之后，下一次换绑不再带过去的名字", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, RUNTIME);
  const windowId = judgmentWindow(workspace, "main", "design").windowId;
  await start(workspace, S1, "2026-12-01T09:00:00.000Z", "startup", 100, OLDER);
  await registerJudgmentWindow(
    workspace,
    RUNTIME,
    windowId,
    { kind: "claude-session", value: S1 },
    tmuxAt(1),
  );
  await turn(workspace, S1, 300, "auto", "xhigh");
  // 使用者在窗口里 Shift+Tab 切到手动、把推理强度改成 low，走一轮。
  await turn(workspace, S1, 1200, "default", "low");
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "session-end",
    sessionId: S1,
    cwd: workspace.root,
    at: "2026-12-01T09:30:00.000Z",
    endReason: "clear",
    hostProcessId: 100,
  });
  await start(workspace, S2, "2026-12-01T09:30:01.000Z", "clear", 100, OLDER);
  const cleared = await inspectWindow(workspace, RUNTIME, windowId);
  deepEqual([cleared.judgment.condition, cleared.judgment.action], ["cleared", "adopt-session"]);
  const adopted = await replace(workspace, windowId, S2, tmuxAt(1), "2026-12-01T10:01:00.000Z");
  // 认下清空之后接着跑的会话不是重开：结果不列启动取值（1.4.12 E3b）。
  equal(adopted.launchValuesNotConfigured, null);
  equal(bindingFile(workspace, windowId).sessionPermissionMode, "default");
  equal(bindingFile(workspace, windowId).sessionEffort, "low");

  // 下一次插件更新：S2 跑在旧制品上、认下之后没对话过，恢复不了——重开。
  const stale = await inspectWindow(workspace, RUNTIME, windowId);
  deepEqual([stale.judgment.condition, stale.judgment.action], ["stale", "launch-and-bind"]);
  equal(flag(stale.launchIntent.execution, "--permission-mode"), "default");
  equal(flag(stale.launchIntent.execution, "--effort"), "low");
  deepEqual(plain(stale.launchValues?.permissionMode), {
    configured: "auto",
    observed: "default",
    used: "default",
    source: "session",
  });
  deepEqual(plain(stale.launchValues?.effort), {
    configured: "xhigh",
    observed: "low",
    used: "low",
    source: "session",
  });

  // 重开：新进程里的新会话 S3，换绑把带上的手动写进绑定取值表。
  await start(workspace, S3, "2026-12-01T10:01:30.000Z", "startup", 200);
  const relaunched = await replace(workspace, windowId, S3, tmuxAt(2), "2026-12-01T10:02:00.000Z");
  // 重开的换绑结果列出来源不是 configured 的每一项，Controller 在投递之前说一次（1.4.12 E3b）；模型照配置，不列。
  deepEqual(plain(relaunched.launchValuesNotConfigured), {
    permissionMode: { configured: "auto", observed: "default", used: "default", source: "session" },
    effort: { configured: "xhigh", observed: "low", used: "low", source: "session" },
  });
  const values = bindingFile(workspace, windowId);
  equal(values.sessionPermissionMode, "default");
  equal(values.sessionEffort, "low");
  equal(values.permissionMode, "auto", "the binding still records the configured value");
  // S3 还没对话：链上没有观察，取绑定里带过去的（第二次重开不再丢掉手动）。
  const again = await inspectWindow(workspace, RUNTIME, windowId);
  equal(flag(again.launchIntent.execution, "--permission-mode"), "default");
  equal(flag(again.launchIntent.execution, "--effort"), "low");
  deepEqual(plain(again.launchValues?.permissionMode), {
    configured: "auto",
    observed: "default",
    used: "default",
    source: "session",
  });
  deepEqual(plain(again.launchValues?.effort), {
    configured: "xhigh",
    observed: "low",
    used: "low",
    source: "session",
  });

  // 执行摘要只覆盖配置的取值：带上的名字不让窗口显得漂移。
  deepEqual(await launchIntentOf(workspace, windowId), {
    status: "current",
    comparison: "window",
    changes: [],
  });
  // 配置真变了：漂移只点名配置的取值，带上的那个名字不在里面；手动仍比 acceptEdits 紧，照样带上。
  await reconfigureClaude(workspace.root, { launch: { permissionMode: "acceptEdits" } });
  deepEqual(await launchIntentOf(workspace, windowId), {
    status: "drifted",
    comparison: "window",
    changes: [{ field: "permissionMode", registered: "auto", current: "acceptEdits" }],
  });
  const reconfigured = await inspectWindow(workspace, RUNTIME, windowId);
  deepEqual(plain(reconfigured.launchValues?.permissionMode), {
    configured: "acceptEdits",
    observed: "default",
    used: "default",
    source: "session",
  });

  // 使用者在 S3 里回到配置的取值（模式 acceptEdits，强度改回 xhigh），走两轮；再一次换绑不再带过去的名字。
  await turn(workspace, S3, 3700, "acceptEdits", "low");
  await turn(workspace, S3, 3710, "acceptEdits", "xhigh");
  await start(workspace, S4, "2026-12-01T10:02:30.000Z", "startup", 300);
  const settledReplace = await replace(
    workspace,
    windowId,
    S4,
    tmuxAt(3),
    "2026-12-01T10:03:00.000Z",
  );
  // 都是配置的取值：没有要说的。
  equal(settledReplace.launchValuesNotConfigured, null);
  const cleaned = bindingFile(workspace, windowId);
  equal("sessionPermissionMode" in cleaned, false, "a carried mode equal to the config is gone");
  equal("sessionEffort" in cleaned, false, "a carried effort equal to the config is gone");
  const settled = await inspectWindow(workspace, RUNTIME, windowId);
  for (const name of ["permissionMode", "effort", "model"]) {
    equal(settled.launchValues?.[name]?.source, "configured", name);
  }
  equal(flag(settled.launchIntent.execution, "--permission-mode"), "acceptEdits");
  equal(flag(settled.launchIntent.execution, "--effort"), "xhigh");
});

test("tmux：1.4.10 形状的绑定（没有带过去的名字、没有观察）照配置；会话的 auto 比配置的 acceptEdits 松，收紧；段内改过的推理强度带进参数", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, RUNTIME, {
    "claude-code": {
      launch: { permissionMode: "acceptEdits", reasoningEffortByRole: { design: "high" } },
    },
  });
  const windowId = judgmentWindow(workspace, "main", "design").windowId;
  await start(workspace, S1, "2026-12-01T09:00:00.000Z", "startup", 100);
  await registerJudgmentWindow(
    workspace,
    RUNTIME,
    windowId,
    { kind: "claude-session", value: S1 },
    tmuxAt(1),
  );
  const values = bindingFile(workspace, windowId);
  equal("sessionPermissionMode" in values, false);
  equal("sessionEffort" in values, false);
  const fresh = await inspectWindow(workspace, RUNTIME, windowId);
  for (const name of ["permissionMode", "effort", "model"]) {
    equal(fresh.launchValues?.[name]?.source, "configured", name);
  }
  equal(flag(fresh.launchIntent.execution, "--permission-mode"), "acceptEdits");
  equal(flag(fresh.launchIntent.execution, "--effort"), "high");

  await turn(workspace, S1, 300, "auto", "high");
  await turn(workspace, S1, 600, "auto", "low");
  const changed = await inspectWindow(workspace, RUNTIME, windowId);
  deepEqual(plain(changed.launchValues?.permissionMode), {
    configured: "acceptEdits",
    observed: "auto",
    used: "acceptEdits",
    source: "tightened",
  });
  deepEqual(plain(changed.launchValues?.effort), {
    configured: "high",
    observed: "low",
    used: "low",
    source: "session",
  });
  // 恢复、原地重启与 --undo-clear 由助手照这里的参数起进程（丢掉模型与权限模式）：强度是 low。
  equal(flag(changed.launchIntent.execution, "--effort"), "low");
  equal(flag(changed.launchIntent.execution, "--permission-mode"), "acceptEdits");
});

test("桌面：设权限模式的那一步带解析出的取值——配置的 bypassPermissions 设 auto（来源 transport），会话的手动带过去；没有设强度的步骤", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, RUNTIME, {
    "claude-code": { windowTransport: "desktop", launch: { permissionMode: "bypassPermissions" } },
  });
  const windowId = judgmentWindow(workspace, "main", "design").windowId;
  const permissionSteps = (steps: readonly unknown[]) =>
    plain(
      steps.filter(
        (step) =>
          (step as { kind: string; tool?: string }).kind === "host-tool" &&
          (step as { tool?: string }).tool === "set_session_permission_mode",
      ),
    );
  const unregistered = await inspectWindow(workspace, RUNTIME, windowId);
  equal(unregistered.judgment.action, "launch-and-bind");
  deepEqual(permissionSteps(unregistered.judgment.steps), [
    {
      kind: "host-tool",
      tool: "set_session_permission_mode",
      needs: ["session", "permission-mode"],
      value: "auto",
    },
  ]);
  deepEqual(plain(unregistered.launchValues?.permissionMode), {
    configured: "bypassPermissions",
    observed: null,
    used: "auto",
    source: "transport",
  });
  equal(flag(unregistered.launchIntent.execution, "--permission-mode"), "auto");
  equal(
    unregistered.judgment.steps.some((step) => JSON.stringify(step).includes("effort")),
    false,
  );

  await start(workspace, S1, "2026-12-01T09:00:00.000Z", "startup", 100);
  const registered = await WINDOW_BINDING_TOOL.run(
    RUNTIME,
    {
      root: workspace.root,
      operation: "register",
      windowId,
      observation: {
        handle: { kind: "claude-session", value: S1 },
        launchIntentDigest: unregistered.launchIntent.intentDigest,
        observedAt: "2026-12-01T09:00:30.000Z",
        desktop: { sessionId: `local_${S1}` },
      },
    },
    JUDGMENT_CLOCK,
  );
  if (registered.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected register.");
  // 第一次开窗口的登记结果也列出这种传输改了的取值（1.4.12 E3b）：设的是 auto，不是配置的 bypassPermissions。
  deepEqual(plain(registered.launchValuesNotConfigured), {
    permissionMode: {
      configured: "bypassPermissions",
      observed: null,
      used: "auto",
      source: "transport",
    },
  });
  await turn(workspace, S1, 300, "default", "xhigh");
  // 为这个窗口查过、查无此会话：重开并换绑，设的是会话的手动。
  const gone = await WINDOW_BINDING_TOOL.run(
    RUNTIME,
    {
      root: workspace.root,
      operation: "inspect",
      windowId,
      liveness: { kind: "desktop-sessions", source: "session-list", windowId, sessions: [] },
    },
    JUDGMENT_CLOCK,
  );
  if (gone.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
  equal(gone.judgment.action, "launch-and-bind");
  deepEqual(permissionSteps(gone.judgment.steps), [
    {
      kind: "host-tool",
      tool: "set_session_permission_mode",
      needs: ["session", "permission-mode"],
      value: "default",
    },
  ]);
  equal(gone.launchValues?.permissionMode?.source, "session");
});
