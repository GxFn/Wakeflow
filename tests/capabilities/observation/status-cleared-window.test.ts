import { deepEqual, equal } from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { WINDOW_SESSION_CLEARED } from "../../../src/capabilities/observation/decide.js";
import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import { MAINTAIN_WORKSPACE_TOOL } from "../../../src/capabilities/workspace/tool.js";
import { parseWakeflowConfig } from "../../../src/configuration/wakeflow-config.js";
import {
  createWakeflowDurableId,
  parseWakeflowDurableIdOfKind,
} from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseSha256Digest, type Sha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { createWorkClaim, takeWorkClaim } from "../../../src/governance/delivery/work-claims.js";
import { renderClaudeCodeWindowLaunchValues } from "../../../src/hosts/claude-code/claude-code-window-launch-instructions.js";
import {
  type HostHookObservationInput,
  writeHostHookObservation,
} from "../../../src/kernel/hook-observations.js";
import type { WakeflowHostRuntime } from "../../../src/workspace/host/wakeflow-host.js";
import { createMinimalWakeflowFreshConfigSelection } from "../../configuration/wakeflow-fresh-config-selection.fixture.js";
import { observeClaudeHook } from "../../support/claude-hook-observer.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { runGit } from "../../support/git-fixture.js";
import {
  CLAUDE_CODE_TEST_HOST_RUNTIME,
  CODEX_TEST_HOST_RUNTIME,
  withCurrentHost,
  withCurrentTransport,
} from "../../support/host-runtimes.js";

useDisposableDurability();

/**
 * 级别 2（能力）：status 认出被 `/clear` 清空的绑定窗口（open-items Y22）。Claude Code tmux 工作区，清空的两条 hook 记录经真实的
 * 观察器写下：绑定会话 A 以 `endReason: "clear"` 结束、同一个宿主进程随后以 `startSource: "clear"` 开始会话 B，status 给出
 * `window-session-cleared`（工具是登记工具），这个窗口的过期路线让位，摘要档也列出它；`replace` 登记 B
 * 之后路线消失，而窗口仍按 A 所在进程的旧制品判为 stale（运行时身份沿清空链继承，否则它会悄悄变成 unverified）。
 * 窗口持有工作认领时路线不带工具；传输不支持（桌面会话还没观察过）或窗口属于对端宿主时没有路线。会话在另一种
 * 权限模式里只在窗口的 `session` 里报出，不出动作（使用者 2026-12-01）。
 */

const PROCESS = 4242;
const SESSION_A = "a1a1a1a1-1111-4111-8111-111111111111";
const SESSION_B = "b2b2b2b2-2222-4222-8222-222222222222";
const OLDER = parseSha256Digest(`sha256:${"c".repeat(64)}`);
const INSTALLED = parseSha256Digest(`sha256:${"d".repeat(64)}`);
const CLOCK = { clock: () => parseUtcInstant("2026-11-30T10:00:00.000Z") };
const TMUX = Object.freeze({
  socketName: null,
  sessionName: "wakeflow",
  windowId: "@1",
  paneId: "%1",
});

/** 与组合根一致的 Claude 进程：带启动取值渲染器（权限模式可比）与制品身份（窗口可判过期）。 */
const CLAUDE: Readonly<WakeflowHostRuntime> = Object.freeze({
  ...withCurrentHost(CLAUDE_CODE_TEST_HOST_RUNTIME, {
    renderLaunchValues: renderClaudeCodeWindowLaunchValues,
  }),
  artifact: Object.freeze({
    version: "1.4.7",
    manifestDigest: INSTALLED,
    readCurrentManifestDigest: (): Sha256Digest => INSTALLED,
    assertUnchanged: () => {},
  }),
});

interface Prepared {
  readonly controllerWindowId: string;
  readonly designWindowId: string;
  readonly designPath: string;
}

interface Workspace extends Prepared {
  readonly root: string;
  readonly rooted: RootedDirectory;
}

/**
 * Claude Code 的 fresh-initialize 把状态栏命令连同工作区的绝对路径写进 `settings.local.json`，基线不可搬家，
 * 预备基线复制不了它；与 `tests/capabilities/endpoint/desktop-liveness.test.ts` 一样逐用例初始化。
 */
async function workspace(t: TestContext): Promise<Workspace> {
  const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-status-cleared-window-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  runGit(root, "init", "--quiet");
  const selection = createMinimalWakeflowFreshConfigSelection();
  (selection.storage as Record<string, unknown>).ledgerRoot = "Ledger";
  const request = { root, action: "fresh-initialize", request: { selection } } as const;
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CLAUDE_CODE_TEST_HOST_RUNTIME, {
    ...request,
    mode: "preview",
  });
  if (preview.mode !== "preview" || preview.planDigest === null)
    throw new Error("Expected a ready Fresh plan.");
  await MAINTAIN_WORKSPACE_TOOL.run(CLAUDE_CODE_TEST_HOST_RUNTIME, {
    ...request,
    mode: "apply",
    planDigest: preview.planDigest,
  });
  const config = parseWakeflowConfig(
    JSON.parse(readFileSync(path.join(root, "wakeflow.config.json"), "utf8")),
  );
  const controller = config.topology.windows.find((window) => window.role === "controller");
  const design = config.topology.windows.find((window) => window.role === "design");
  const surface = config.topology.supportSurfaces.find((entry) => entry.capability === "design");
  if (controller === undefined || design === undefined || surface === undefined)
    throw new Error("Fresh config lacks the expected windows.");
  const rooted = await RootedDirectory.open(root);
  t.after(() => rooted.close());
  return {
    root,
    rooted,
    controllerWindowId: controller.windowId,
    designWindowId: design.windowId,
    designPath: surface.path,
  };
}

async function record(
  current: Workspace,
  input: Omit<HostHookObservationInput, "hostId" | "recordedAt"> & { readonly at: string },
): Promise<void> {
  const { at, ...rest } = input;
  await writeHostHookObservation(current.rooted, {
    hostId: "claude-code",
    recordedAt: parseUtcInstant(at),
    ...rest,
  });
}

/** 在旧制品下启动、对话过一次（权限模式不是启动要求的 auto）、已登记的窗口；返回登记的绑定。 */
async function registerStaleWindow(
  current: Workspace,
  windowId: string,
  cwd: string,
  runtime: Readonly<WakeflowHostRuntime> = CLAUDE,
  locator: Readonly<Record<string, unknown>> = { tmux: TMUX },
) {
  await record(current, {
    event: "session-start",
    sessionId: SESSION_A,
    cwd,
    at: "2026-11-30T09:00:00.000Z",
    startSource: "startup",
    hostProcessId: PROCESS,
    artifactManifestDigest: OLDER,
    artifactVersion: "1.4.6",
  });
  const inspected = await WINDOW_BINDING_TOOL.run(
    runtime,
    { root: current.root, operation: "inspect", windowId },
    CLOCK,
  );
  if (inspected.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
  const registered = await WINDOW_BINDING_TOOL.run(
    runtime,
    {
      root: current.root,
      operation: "register",
      windowId,
      observation: {
        handle: { kind: "claude-session", value: SESSION_A },
        launchIntentDigest: inspected.launchIntent.intentDigest,
        observedAt: "2026-11-30T09:00:30.000Z",
        ...locator,
      },
    },
    CLOCK,
  );
  if (registered.kind !== "WakeflowWindowBindingMutation" || registered.binding === null)
    throw new Error("Expected a registered binding.");
  await record(current, {
    event: "user-prompt-submit",
    sessionId: SESSION_A,
    cwd,
    at: "2026-11-30T09:05:00.000Z",
    permissionMode: "default",
  });
  return { binding: registered.binding, intentDigest: inspected.launchIntent.intentDigest };
}

/**
 * 用户输入 `/clear`：A 以 clear 结束，同一个进程 0.15 秒后以 clear 开始 B（摘要与版本是新的）。两条都经真实的
 * hook 观察器写下（RC-26，B7a 评审 M4）：路线读的记录是观察器在这个状态下真会写的。
 */
async function clearWindow(cwd: string): Promise<void> {
  for (const input of [
    {
      event: "SessionEnd",
      sessionId: SESSION_A,
      cwd,
      at: "2026-11-30T09:30:00.000Z",
      reason: "clear",
      hostProcessId: PROCESS,
    },
    {
      event: "SessionStart",
      sessionId: SESSION_B,
      cwd,
      at: "2026-11-30T09:30:00.150Z",
      source: "clear",
      hostProcessId: PROCESS,
      artifactManifestDigest: INSTALLED,
      artifactVersion: "1.4.7",
    },
  ] as const) {
    const outcome = await observeClaudeHook(input);
    if (outcome.written.length !== 1) throw new Error(`Expected one ${input.event} record.`);
  }
}

type ActionRow = readonly [string, string | null, string, string | null];

async function statusOf(
  current: Workspace,
  runtime: Readonly<WakeflowHostRuntime> = CLAUDE,
  detail: "full" | "summary" = "full",
) {
  const status = await STATUS_TOOL.run(runtime, { root: current.root, detail }, CLOCK);
  return {
    actions: status.nextActions.map(
      (action): ActionRow => [action.owner, action.tool, action.reason, action.subject],
    ),
    windows: status.windows.map((window) => ({
      windowId: window.windowId,
      runtime: (window.runtime as { status: string }).status,
      permissionMode: window.session?.permissionMode ?? null,
    })),
  };
}

function about(rows: readonly ActionRow[], windowId: string): readonly ActionRow[] {
  return rows.filter((row) => row[3] === windowId);
}

test("清空的 Controller 窗口：路线带登记工具并替代过期路线，摘要档列出它；replace 之后路线消失、窗口仍是 stale；另一种权限模式只在窗口的 session 里报出，不出动作", {
  timeout: 60_000,
}, async (t) => {
  const current = await workspace(t);
  const windowId = current.controllerWindowId;
  const { binding, intentDigest } = await registerStaleWindow(current, windowId, current.root);

  const before = await statusOf(current);
  // 会话在另一种权限模式里：两个值并排照报、不加结论，这是使用者有意改的，status 不为它出动作（使用者 2026-12-01）。
  deepEqual(
    about(before.actions, windowId).map((row) => row[2]),
    ["stale-window-resume"],
  );
  equal(before.windows.find((window) => window.windowId === windowId)?.runtime, "stale");
  deepEqual(
    JSON.parse(
      JSON.stringify(
        before.windows.find((window) => window.windowId === windowId)?.permissionMode ?? null,
      ),
    ),
    { configured: "auto", observed: "default" },
  );

  await clearWindow(current.root);
  const cleared = await statusOf(current);
  deepEqual(about(cleared.actions, windowId), [
    ["controller", "wakeflow_register_window_binding", WINDOW_SESSION_CLEARED, windowId],
  ]);
  // 路线紧跟过期窗口的汇总项之后（这里没有别的过期窗口，汇总项也不再出现）。
  equal(
    cleared.actions.some((row) => row[2] === "window-artifact-stale"),
    false,
  );
  const summary = await statusOf(current, CLAUDE, "summary");
  equal(
    summary.windows.some((window) => window.windowId === windowId),
    true,
    "the summary tier lists the cleared window",
  );

  const replaced = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    {
      root: current.root,
      operation: "replace",
      windowId,
      expectedBindingId: binding.bindingId,
      expectedBindingDigest: binding.bindingDigest,
      observation: {
        handle: { kind: "claude-session", value: SESSION_B },
        launchIntentDigest: intentDigest,
        observedAt: "2026-11-30T09:31:00.000Z",
        tmux: TMUX,
      },
    },
    // 登记时刻单调：替换晚于登记。
    { clock: () => parseUtcInstant("2026-11-30T10:01:00.000Z") },
  );
  equal(replaced.kind, "WakeflowWindowBindingMutation");
  const rebound = await statusOf(current);
  equal(
    rebound.actions.some((row) => row[2] === WINDOW_SESSION_CLEARED),
    false,
    "the route is gone once the new session is bound",
  );
  // 进程没有重启：B 继承 A 的启动记录，窗口仍是 stale，过期路线回来（B 还没有对话过，所以是重开）。
  equal(rebound.windows.find((window) => window.windowId === windowId)?.runtime, "stale");
  deepEqual(
    about(rebound.actions, windowId).map((row) => row[2]),
    ["stale-window-relaunch"],
  );
});

test("清空的窗口持有工作认领时路线不带工具：replace 会以 claim-held 拒绝，先了结在途的投递", {
  timeout: 60_000,
}, async (t) => {
  const current = await workspace(t);
  const windowId = current.designWindowId;
  const cwd = path.join(current.root, current.designPath);
  const { binding } = await registerStaleWindow(current, windowId, cwd);
  await clearWindow(cwd);
  await takeWorkClaim(
    current.rooted,
    createWorkClaim({
      claimId: createWakeflowDurableId("work-claim"),
      hostId: "claude-code",
      windowId: parseWakeflowDurableIdOfKind(windowId, "window"),
      bindingId: binding.bindingId,
      holder: {
        demandId: createWakeflowDurableId("demand"),
        targetTaskId: createWakeflowDurableId("target-task"),
        deliveryId: createWakeflowDurableId("target-delivery"),
        generation: 1,
      },
      claimedAt: parseUtcInstant("2026-11-30T09:20:00.000Z"),
    }),
  );
  // 这份认领的持有者不是活动 Demand（夹具里没有这个 Demand），所以它也是孤儿：status 在重新接上的路线之后给它
  // 一条认领恢复（R25）；释放之后重新接上的路线就带上工具。
  deepEqual(about((await statusOf(current)).actions, windowId), [
    ["controller", null, WINDOW_SESSION_CLEARED, windowId],
    ["controller", "wakeflow_register_window_binding", "work-claim-recovery", windowId],
  ]);
});

test("桌面上清空的窗口持有工作认领：路线归使用者、不带工具，与 inspect 的判断（请使用者，cleared-holding-work）是同一个责任方；没有认领时仍归 Controller、带登记工具（1.4.11，V3 L04 C2）", {
  timeout: 60_000,
}, async (t) => {
  const current = await workspace(t);
  const desktop = withCurrentHost(CLAUDE, { defaultTransport: "desktop" });
  const windowId = current.designWindowId;
  const cwd = path.join(current.root, current.designPath);
  const { binding } = await registerStaleWindow(current, windowId, cwd, desktop, {
    desktop: { sessionId: `local_${SESSION_A}` },
  });
  await clearWindow(cwd);
  deepEqual(about((await statusOf(current, desktop)).actions, windowId), [
    ["controller", "wakeflow_register_window_binding", WINDOW_SESSION_CLEARED, windowId],
  ]);
  const holderDemandId = createWakeflowDurableId("demand");
  // 持有者是活动 Demand（共享活动根下有它的目录）：认领不是孤儿，路线只有这一条。
  mkdirSync(path.join(current.root, ".wakeflow-active", "current", holderDemandId), {
    recursive: true,
    mode: 0o700,
  });
  await takeWorkClaim(
    current.rooted,
    createWorkClaim({
      claimId: createWakeflowDurableId("work-claim"),
      hostId: "claude-code",
      windowId: parseWakeflowDurableIdOfKind(windowId, "window"),
      bindingId: binding.bindingId,
      holder: {
        demandId: holderDemandId,
        targetTaskId: createWakeflowDurableId("target-task"),
        deliveryId: createWakeflowDurableId("target-delivery"),
        generation: 1,
      },
      claimedAt: parseUtcInstant("2026-11-30T09:20:00.000Z"),
    }),
  );
  deepEqual(about((await statusOf(current, desktop)).actions, windowId), [
    ["user", null, WINDOW_SESSION_CLEARED, windowId],
  ]);
  const inspected = await WINDOW_BINDING_TOOL.run(
    desktop,
    { root: current.root, operation: "inspect", windowId },
    CLOCK,
  );
  if (inspected.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
  deepEqual(
    [inspected.judgment.condition, inspected.judgment.action, inspected.judgment.reason],
    ["cleared", "ask-user", "cleared-holding-work"],
  );
});

test("传输不支持、或窗口属于对端宿主时没有这条路线：过期路线照旧", {
  timeout: 60_000,
}, async (t) => {
  const current = await workspace(t);
  const windowId = current.controllerWindowId;
  await registerStaleWindow(current, windowId, current.root);
  await clearWindow(current.root);
  const unsupported = withCurrentTransport(CLAUDE, "tmux", { clearedSessionRebind: "unsupported" });
  const plain = await statusOf(current, unsupported);
  deepEqual(
    about(plain.actions, windowId).map((row) => row[2]),
    ["stale-window-resume"],
  );
  // Codex 进程看这个工作区：Claude 的窗口是对端宿主的，它的助手不归这个进程。
  equal(
    (await statusOf(current, CODEX_TEST_HOST_RUNTIME)).actions.some(
      (row) => row[2] === WINDOW_SESSION_CLEARED,
    ),
    false,
  );
});
