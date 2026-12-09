import { deepEqual, equal } from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { STATUS_TOOL, VERIFY_TOOL } from "../../../src/capabilities/observation/tool.js";
import {
  createWakeflowDurableId,
  parseWakeflowDurableIdOfKind,
} from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseWakeflowWindowHostBindingId } from "../../../src/contracts/identity/wakeflow-window-host-binding-id.js";
import { parseSha256Digest, type Sha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { createWorkClaim, takeWorkClaim } from "../../../src/governance/delivery/work-claims.js";
import { renderClaudeCodeWindowLaunchValues } from "../../../src/hosts/claude-code/claude-code-window-launch-instructions.js";
import type { WakeflowHostRuntime } from "../../../src/workspace/host/wakeflow-host.js";
import { observeClaudeHook } from "../../support/claude-hook-observer.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CLAUDE_CODE_TEST_HOST_RUNTIME, withCurrentHost } from "../../support/host-runtimes.js";
import {
  createJudgmentWorkspace,
  JUDGMENT_CLOCK,
  type JudgmentWorkspace,
  judgmentWindow,
  registerJudgmentWindow,
  writeJudgmentRecord,
} from "./window-judgment-workspace.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：status 把换成了别的对话的窗口交给使用者（open-items L37，1.4.11）。窗口判断早已给出 `switched`
 * （请使用者），status 却没有这条路线，版本旧了的这种窗口还落到 Controller 的 `stale-window-resume`——恢复会把绑定的
 * 会话换回来，换掉使用者换进去的那一段。现在：
 *
 * - 记录认得出的（绑定会话的开始记录带着宿主进程号，同一个进程之后又以 `resume` 开始了一个没有绑定的会话）给
 *   `window-session-switched`，归使用者、不带工具；进程新的与旧的都一样，旧的不再给过期路线（先于它），摘要档列出；
 *   只有它要做时它就是 `next`。使用者换回绑定的会话之后路线消失。
 * - verify 只把路线是 Controller 换代的窗口算进 `windows-stale`（1.4.12 批 E2a，与 status 的汇总项同一组）：版本旧了
 *   的这种窗口交给使用者，不算，verify 的 `next` 不点名重启。
 * - 绑定会话的开始记录没有宿主进程号（1.4.7 之前的观察器写的）认不出：照旧走过期路线。
 * - 换进来的那段对话结束了（使用者退出了它、关掉了窗格）就不再算换了对话：没有路线，或者绑定会话自己也以清空以外的
 *   方式结束了时，是不在场窗口的找回路线（独立评审第 1 条）。窗口持有工作认领时、Controller 自己的窗口，路线照样归
 *   使用者（status 不认调用者自己的窗口）。
 * - `/resume` 之后又在换进来的那段对话里 `/clear`：仍是换了对话（沿清空链往回走不到绑定的会话，评审 2 第 1 条）；
 *   换进来的会话没留结束记录就死了，按观察找回来之后（绑定会话在新进程里有了更新的开始）不再是换了对话（评审 2
 *   第 2 条）。
 * - 桌面会话同一条规则（桌面传输同样凭进程认出会话）。
 */

const INSTALLED = parseSha256Digest(`sha256:${"d".repeat(64)}`);
const OLDER = parseSha256Digest(`sha256:${"c".repeat(64)}`);

/** 与组合根一致的 Claude 进程：带启动取值渲染器与制品身份（磁盘上的摘要是 INSTALLED）。 */
const CLAUDE: Readonly<WakeflowHostRuntime> = Object.freeze({
  ...withCurrentHost(CLAUDE_CODE_TEST_HOST_RUNTIME, {
    renderLaunchValues: renderClaudeCodeWindowLaunchValues,
  }),
  artifact: Object.freeze({
    version: "1.4.11",
    manifestDigest: INSTALLED,
    readCurrentManifestDigest: (): Sha256Digest => INSTALLED,
    assertUnchanged: () => {},
  }),
});

let pane = 0;

interface BindOptions {
  /** 开始记录上的宿主进程号；null 是不带这一项的旧记录。 */
  readonly hostProcessId: number | null;
  readonly stale?: boolean;
  readonly observation?: Readonly<Record<string, unknown>>;
}

/** 在一个窗口的根里开始会话（当前或旧的制品）、登记它、对话一次。 */
async function bind(
  workspace: JudgmentWorkspace,
  windowId: string,
  sessionId: string,
  options: Readonly<BindOptions>,
): Promise<string> {
  const window = workspace.windows.find((entry) => entry.windowId === windowId);
  const cwd = window?.root ?? workspace.root;
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "session-start",
    sessionId,
    cwd,
    at: "2026-12-01T09:00:00.000Z",
    startSource: "startup",
    ...(options.hostProcessId === null ? {} : { hostProcessId: options.hostProcessId }),
    artifactManifestDigest: options.stale === true ? OLDER : INSTALLED,
    artifactVersion: options.stale === true ? "1.4.9" : "1.4.11",
  });
  pane += 1;
  const binding = await registerJudgmentWindow(
    workspace,
    CLAUDE,
    windowId,
    { kind: "claude-session", value: sessionId },
    options.observation ?? {
      tmux: { socketName: null, sessionName: "wakeflow", windowId: `@${pane}`, paneId: `%${pane}` },
    },
  );
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "user-prompt-submit",
    sessionId,
    cwd,
    at: "2026-12-01T09:05:00.000Z",
  });
  return binding.bindingId;
}

/** 会话的一条结束记录（缺省是使用者退出 claude、关掉窗格；`clear` 是 `/clear`）。 */
async function endIn(
  workspace: JudgmentWorkspace,
  sessionId: string,
  hostProcessId: number,
  at: string,
  endReason = "prompt_input_exit",
): Promise<void> {
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "session-end",
    sessionId,
    cwd: workspace.root,
    at,
    endReason,
    hostProcessId,
  });
}

/** 同一个宿主进程里由 `/clear` 开始的会话。 */
async function clearedInto(
  workspace: JudgmentWorkspace,
  sessionId: string,
  hostProcessId: number,
  at: string,
): Promise<void> {
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "session-start",
    sessionId,
    cwd: workspace.root,
    at,
    startSource: "clear",
    hostProcessId,
    artifactManifestDigest: INSTALLED,
    artifactVersion: "1.4.11",
  });
}

/** 一份活着的认领：持有者在共享活动根下有目录，窗口当前绑定就是认领记下的那一代。 */
async function takeLiveClaim(
  workspace: JudgmentWorkspace,
  windowId: string,
  bindingId: string,
): Promise<void> {
  const demandId = createWakeflowDurableId("demand");
  mkdirSync(path.join(workspace.root, ".wakeflow-active", "current", demandId), {
    recursive: true,
    mode: 0o700,
  });
  await takeWorkClaim(
    workspace.rooted,
    createWorkClaim({
      claimId: createWakeflowDurableId("work-claim"),
      hostId: "claude-code",
      windowId: parseWakeflowDurableIdOfKind(windowId, "window"),
      bindingId: parseWakeflowWindowHostBindingId(bindingId),
      holder: {
        demandId,
        targetTaskId: createWakeflowDurableId("target-task"),
        deliveryId: createWakeflowDurableId("target-delivery"),
        generation: 1,
      },
      claimedAt: parseUtcInstant("2026-12-01T09:50:00.000Z"),
    }),
  );
}

/** 同一个宿主进程里 `/resume` 进来一个会话（新的观察器写，带进程号）。 */
async function resumeIn(
  workspace: JudgmentWorkspace,
  sessionId: string,
  hostProcessId: number,
  at: string,
): Promise<void> {
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "session-start",
    sessionId,
    cwd: workspace.root,
    at,
    startSource: "resume",
    hostProcessId,
    artifactManifestDigest: INSTALLED,
    artifactVersion: "1.4.11",
  });
}

type Row = readonly [string, string | null, string, string | null];

async function statusOf(workspace: JudgmentWorkspace, detail: "full" | "summary" = "full") {
  const status = await STATUS_TOOL.run(CLAUDE, { root: workspace.root, detail }, JUDGMENT_CLOCK);
  return {
    status,
    rows: status.nextActions.map(
      (action): Row => [action.owner, action.tool, action.reason, action.subject],
    ),
  };
}

function windowRows(rows: readonly Row[], windowId: string): readonly Row[] {
  return rows.filter((row) => row[3] === windowId);
}

const SWITCHED = (windowId: string): Row => ["user", null, "window-session-switched", windowId];

test("tmux：换了对话的窗口归使用者，进程新旧都一样、先于过期路线，摘要档列出，只有它时它就是 next；verify 不再算它过期；换回去之后路线消失；开始记录没有进程号的认不出、照旧走过期路线", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CLAUDE);
  const design = judgmentWindow(workspace, "main", "design").windowId;
  const testWindow = judgmentWindow(workspace, "main", "test").windowId;
  const product = judgmentWindow(workspace, "main", "product").windowId;
  await bind(workspace, design, "a1a1a1a1-1111-4111-8111-111111111111", { hostProcessId: 7001 });
  await bind(workspace, testWindow, "a2a2a2a2-2222-4222-8222-222222222222", {
    hostProcessId: 7002,
    stale: true,
  });
  // 换对话之前：版本旧了的窗口照旧是 Controller 的过期路线。
  const before = await statusOf(workspace);
  deepEqual(windowRows(before.rows, testWindow), [
    ["controller", null, "stale-window-resume", testWindow],
  ]);
  deepEqual(windowRows(before.rows, design), []);

  // 使用者在两个窗口里各 `/resume` 了另一段对话。
  await resumeIn(
    workspace,
    "b1b1b1b1-1111-4111-8111-111111111111",
    7001,
    "2026-12-01T09:20:00.000Z",
  );
  await resumeIn(
    workspace,
    "b2b2b2b2-2222-4222-8222-222222222222",
    7002,
    "2026-12-01T09:21:00.000Z",
  );
  const switched = await statusOf(workspace);
  deepEqual(windowRows(switched.rows, design), [SWITCHED(design)]);
  // 版本旧了也只有归使用者的这一条：过期路线让位，唯一的过期窗口改走它之后汇总项也不出。
  deepEqual(windowRows(switched.rows, testWindow), [SWITCHED(testWindow)]);
  equal(
    switched.rows.some((row) => row[2] === "window-artifact-stale"),
    false,
  );
  // 两条按 windowId 排在最前（制品、维护与别的窗口都没有事），所以 next 归使用者、不建议工具。
  deepEqual(
    switched.rows.slice(0, 2).map((row) => row[3]),
    [design, testWindow].sort(),
  );
  deepEqual(
    [switched.status.next.frontier, switched.status.next.owner, switched.status.next.suggestedTool],
    ["window-session-switched", "user", null],
  );
  // 它的运行身份照实报 stale；摘要档列出两个窗口。
  equal(
    switched.status.windows.find((window) => window.windowId === testWindow)?.runtime.status,
    "stale",
  );
  const summary = await statusOf(workspace, "summary");
  const listed = summary.status.windows.map((window): string => window.windowId);
  equal(listed.includes(design), true);
  equal(listed.includes(testWindow), true);
  // verify 只数路线是 Controller 换代的窗口：这扇交给使用者，不算，next 不点名重启。
  const verify = await VERIFY_TOOL.run(CLAUDE, { root: workspace.root }, JUDGMENT_CLOCK);
  const gate = verify.gates.find((entry) => entry.name === "runtime-artifact");
  deepEqual([gate?.status, gate?.code?.includes("windows-stale") ?? false], ["pass", false]);
  equal(verify.next.frontier === "window-artifact-stale", false);

  // 使用者把设计窗口换回绑定的会话：路线消失。
  await resumeIn(
    workspace,
    "a1a1a1a1-1111-4111-8111-111111111111",
    7001,
    "2026-12-01T09:30:00.000Z",
  );
  deepEqual(windowRows((await statusOf(workspace)).rows, design), []);

  // 开始记录没有进程号（1.4.7 之前的观察器）的会话：之后同一个窗口里换进来的会话即使带着进程号也认不出，
  // 版本旧了照旧是 Controller 的过期路线。
  await bind(workspace, product, "a3a3a3a3-3333-4333-8333-333333333333", {
    hostProcessId: null,
    stale: true,
  });
  await resumeIn(
    workspace,
    "b3b3b3b3-3333-4333-8333-333333333333",
    7003,
    "2026-12-01T09:31:00.000Z",
  );
  const older = await statusOf(workspace);
  deepEqual(windowRows(older.rows, product), [
    ["controller", null, "stale-window-resume", product],
  ]);
  deepEqual(older.rows[0], ["controller", null, "window-artifact-stale", null]);
  deepEqual(windowRows(older.rows, testWindow), [SWITCHED(testWindow)]);
});

test("换进来的那段对话结束之后不再归使用者：没有路线，绑定会话也结束了时是找回路线；持有认领的窗口与 Controller 自己的窗口照样归使用者", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CLAUDE);
  const controller = judgmentWindow(workspace, "main", "controller").windowId;
  const design = judgmentWindow(workspace, "main", "design").windowId;
  const testWindow = judgmentWindow(workspace, "main", "test").windowId;
  await bind(workspace, design, "e1e1e1e1-1111-4111-8111-111111111111", { hostProcessId: 7201 });
  await resumeIn(
    workspace,
    "f1f1f1f1-1111-4111-8111-111111111111",
    7201,
    "2026-12-01T09:20:00.000Z",
  );
  deepEqual(windowRows((await statusOf(workspace)).rows, design), [SWITCHED(design)]);
  // 使用者退出了换进来的那段对话：进程不再跑它，路线消失，也不挡后面的路线。
  await endIn(workspace, "f1f1f1f1-1111-4111-8111-111111111111", 7201, "2026-12-01T09:25:00.000Z");
  deepEqual(windowRows((await statusOf(workspace)).rows, design), []);
  // 绑定的会话也以清空以外的方式结束了（窗格关了）：是不在场、能恢复的窗口，路线归 Controller、版本不旧不出汇总项。
  await endIn(workspace, "e1e1e1e1-1111-4111-8111-111111111111", 7201, "2026-12-01T09:26:00.000Z");
  const gone = await statusOf(workspace);
  deepEqual(windowRows(gone.rows, design), [["controller", null, "stale-window-resume", design]]);
  equal(
    gone.rows.some((row) => row[2] === "window-artifact-stale"),
    false,
  );

  // 持有工作认领的窗口换了对话：路线照样归使用者（认领不改变它，投递那一边由准备投递的拒绝守住）。
  const testBinding = await bind(workspace, testWindow, "e2e2e2e2-2222-4222-8222-222222222222", {
    hostProcessId: 7202,
  });
  await takeLiveClaim(workspace, testWindow, testBinding);
  await resumeIn(
    workspace,
    "f2f2f2f2-2222-4222-8222-222222222222",
    7202,
    "2026-12-01T09:30:00.000Z",
  );
  deepEqual(windowRows((await statusOf(workspace)).rows, testWindow), [SWITCHED(testWindow)]);

  // Controller 自己的窗口：status 不认调用者是谁，同样点名它归使用者。
  await bind(workspace, controller, "e3e3e3e3-3333-4333-8333-333333333333", {
    hostProcessId: 7203,
  });
  await resumeIn(
    workspace,
    "f3f3f3f3-3333-4333-8333-333333333333",
    7203,
    "2026-12-01T09:31:00.000Z",
  );
  deepEqual(windowRows((await statusOf(workspace)).rows, controller), [SWITCHED(controller)]);

  // `/resume B` 之后在 B 里 `/clear` 得到 C：进程跑的 C 是 B 的清空接续，不是绑定会话的，仍归使用者。
  const product = judgmentWindow(workspace, "main", "product").windowId;
  await bind(workspace, product, "e4e4e4e4-4444-4444-8444-444444444444", { hostProcessId: 7204 });
  await resumeIn(
    workspace,
    "f4f4f4f4-4444-4444-8444-444444444444",
    7204,
    "2026-12-01T09:32:00.000Z",
  );
  await endIn(
    workspace,
    "f4f4f4f4-4444-4444-8444-444444444444",
    7204,
    "2026-12-01T09:33:00.000Z",
    "clear",
  );
  await clearedInto(
    workspace,
    "a4a4a4a4-4444-4444-8444-444444444444",
    7204,
    "2026-12-01T09:33:00.100Z",
  );
  deepEqual(windowRows((await statusOf(workspace)).rows, product), [SWITCHED(product)]);

  // 换进来的会话没留结束记录就死了（窗格被杀）：记录仍说换了对话；按观察找回来——绑定的会话在一个新进程里
  // `--resume`——之后它有了更新的开始，不再是换了对话。
  const feature = judgmentWindow(workspace, "feature-x", "design").windowId;
  await bind(workspace, feature, "e5e5e5e5-5555-4555-8555-555555555555", { hostProcessId: 7205 });
  await resumeIn(
    workspace,
    "f5f5f5f5-5555-4555-8555-555555555555",
    7205,
    "2026-12-01T09:34:00.000Z",
  );
  deepEqual(windowRows((await statusOf(workspace)).rows, feature), [SWITCHED(feature)]);
  await resumeIn(
    workspace,
    "e5e5e5e5-5555-4555-8555-555555555555",
    7305,
    "2026-12-01T09:40:00.000Z",
  );
  deepEqual(windowRows((await statusOf(workspace)).rows, feature), []);
});

/**
 * 一个窗口的会话全经真实的 hook 观察器写下（1.4.11 整版评审 M1）：开始（会话在宿主进程 `pid` 里启动）、登记、对话一次。
 */
async function bindObserved(
  workspace: JudgmentWorkspace,
  windowId: string,
  sessionId: string,
  pid: number,
): Promise<string> {
  const window = workspace.windows.find((entry) => entry.windowId === windowId);
  const cwd = window?.root ?? workspace.root;
  await observeClaudeHook({
    event: "SessionStart",
    sessionId,
    cwd,
    at: "2026-12-01T09:00:00.000Z",
    hostProcessId: pid,
    source: "startup",
    artifactManifestDigest: INSTALLED,
    artifactVersion: "1.4.11",
  });
  pane += 1;
  await registerJudgmentWindow(
    workspace,
    CLAUDE,
    windowId,
    { kind: "claude-session", value: sessionId },
    {
      tmux: { socketName: null, sessionName: "wakeflow", windowId: `@${pane}`, paneId: `%${pane}` },
    },
  );
  await observeClaudeHook({
    event: "UserPromptSubmit",
    sessionId,
    cwd,
    at: "2026-12-01T09:05:00.000Z",
    hostProcessId: pid,
    prompt: "hello",
  });
  return cwd;
}

test("经真实的观察器：换进来的对话退出之后不再归使用者；在它里面 `/clear` 之后仍归使用者；清空、换对话、再清空也不交给 Controller 认下（整版评审 M1、S2）", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CLAUDE);
  const design = judgmentWindow(workspace, "main", "design").windowId;
  const testWindow = judgmentWindow(workspace, "main", "test").windowId;
  const product = judgmentWindow(workspace, "main", "product").windowId;
  const hook = (
    event: "SessionStart" | "SessionEnd",
    sessionId: string,
    cwd: string,
    at: string,
    pid: number,
    sourceOrReason: string,
  ) =>
    observeClaudeHook({
      event,
      sessionId,
      cwd,
      at,
      hostProcessId: pid,
      ...(event === "SessionStart" ? { source: sourceOrReason } : { reason: sourceOrReason }),
    });

  // 规则一：`/resume B`，然后使用者退出 B。观察器为没有绑定的 B 也写结束，路线随之消失。
  const designRoot = await bindObserved(
    workspace,
    design,
    "a7a7a7a7-1111-4111-8111-111111111111",
    7501,
  );
  await hook(
    "SessionStart",
    "b7b7b7b7-1111-4111-8111-111111111111",
    designRoot,
    "2026-12-01T09:20:00.000Z",
    7501,
    "resume",
  );
  deepEqual(windowRows((await statusOf(workspace)).rows, design), [SWITCHED(design)]);
  const ended = await hook(
    "SessionEnd",
    "b7b7b7b7-1111-4111-8111-111111111111",
    designRoot,
    "2026-12-01T09:25:00.000Z",
    7501,
    "prompt_input_exit",
  );
  equal(ended.written.length, 1, "the observer writes the end of a session nothing binds");
  deepEqual(windowRows((await statusOf(workspace)).rows, design), []);

  // 规则二：`/resume B`，在 B 里 `/clear` 得到 C。B 的清空结束由观察器写下，C 的清空链走到 B 就到头，仍归使用者。
  const testRoot = await bindObserved(
    workspace,
    testWindow,
    "a8a8a8a8-2222-4222-8222-222222222222",
    7502,
  );
  await hook(
    "SessionStart",
    "b8b8b8b8-2222-4222-8222-222222222222",
    testRoot,
    "2026-12-01T09:20:00.000Z",
    7502,
    "resume",
  );
  await hook(
    "SessionEnd",
    "b8b8b8b8-2222-4222-8222-222222222222",
    testRoot,
    "2026-12-01T09:21:00.000Z",
    7502,
    "clear",
  );
  await hook(
    "SessionStart",
    "c8c8c8c8-2222-4222-8222-222222222222",
    testRoot,
    "2026-12-01T09:21:00.100Z",
    7502,
    "clear",
  );
  deepEqual(windowRows((await statusOf(workspace)).rows, testWindow), [SWITCHED(testWindow)]);

  // 清空（还没认下）、`/resume B`、在 B 里再 `/clear` 得到 D：D 是 B 的接续，不是绑定会话的——不是被清空的窗口，
  // 不交给 Controller 认下，仍归使用者。
  const productRoot = await bindObserved(
    workspace,
    product,
    "a9a9a9a9-3333-4333-8333-333333333333",
    7503,
  );
  await hook(
    "SessionEnd",
    "a9a9a9a9-3333-4333-8333-333333333333",
    productRoot,
    "2026-12-01T09:20:00.000Z",
    7503,
    "clear",
  );
  await hook(
    "SessionStart",
    "c9c9c9c9-3333-4333-8333-333333333333",
    productRoot,
    "2026-12-01T09:20:00.100Z",
    7503,
    "clear",
  );
  deepEqual(windowRows((await statusOf(workspace)).rows, product), [
    ["controller", "wakeflow_register_window_binding", "window-session-cleared", product],
  ]);
  await hook(
    "SessionStart",
    "b9b9b9b9-3333-4333-8333-333333333333",
    productRoot,
    "2026-12-01T09:22:00.000Z",
    7503,
    "resume",
  );
  await hook(
    "SessionEnd",
    "b9b9b9b9-3333-4333-8333-333333333333",
    productRoot,
    "2026-12-01T09:23:00.000Z",
    7503,
    "clear",
  );
  await hook(
    "SessionStart",
    "d9d9d9d9-3333-4333-8333-333333333333",
    productRoot,
    "2026-12-01T09:23:00.100Z",
    7503,
    "clear",
  );
  deepEqual(windowRows((await statusOf(workspace)).rows, product), [SWITCHED(product)]);
});

test("桌面会话：同一条规则，换了对话的窗口归使用者", { timeout: 90_000 }, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CLAUDE, {
    "claude-code": { windowTransport: "desktop" },
  });
  const design = judgmentWindow(workspace, "main", "design").windowId;
  await bind(workspace, design, "c1c1c1c1-1111-4111-8111-111111111111", {
    hostProcessId: 7101,
    observation: { desktop: { sessionId: "local_c1c1c1c1-1111-4111-8111-111111111111" } },
  });
  deepEqual(windowRows((await statusOf(workspace)).rows, design), []);
  await resumeIn(
    workspace,
    "d1d1d1d1-1111-4111-8111-111111111111",
    7101,
    "2026-12-01T09:20:00.000Z",
  );
  deepEqual(windowRows((await statusOf(workspace)).rows, design), [SWITCHED(design)]);
});
