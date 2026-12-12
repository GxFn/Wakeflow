import { deepEqual, rejects } from "node:assert/strict";
import { test } from "node:test";

import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CLAUDE_CODE_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import {
  createJudgmentWorkspace,
  JUDGMENT_CLOCK,
  type JudgmentWorkspace,
  judgmentWindow,
  registerJudgmentWindow,
  writeJudgmentRecord,
} from "../observation/window-judgment-workspace.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：桌面会话行带 app 的 `state`（1.4.12 E3c，决定 16；L04 A1）。会话停在权限卡片上时 app 的清单
 * 仍说它在跑（`busy`），在场的屏幕是"在忙"，判断不算宿主记下的"在等使用者"，窗口被判正常——Controller 不知道它在等。
 * 行带 `state: needs_input` 时它是屏幕上的对话框：请使用者。没有 `state` 的行与今天一样。使用者答过之后（又有一条
 * 记录、app 不再报 needs_input）窗口回到正常。窗口经公共登记工具登记，记录经真实的观察器写下；status 不带观察，
 * 读的是记录，与带着 needs_input 那一行的 inspect 一样说它在等使用者（`attention`）。存活的门把它读作活着：退役
 * 拒绝。没有量过，等桌面一轮（设计第 6 节第 2 行）。
 */

const CLAUDE = CLAUDE_CODE_TEST_HOST_RUNTIME;
const SESSION = "e9e9e9e9-9999-4999-8999-999999999999";
const PROCESS = 7171;

async function bindDesktopDesign(workspace: JudgmentWorkspace): Promise<string> {
  const design = judgmentWindow(workspace, "main", "design");
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "session-start",
    sessionId: SESSION,
    cwd: design.root,
    at: "2026-12-01T09:00:00.000Z",
    startSource: "startup",
    hostProcessId: PROCESS,
  });
  await registerJudgmentWindow(
    workspace,
    CLAUDE,
    design.windowId,
    { kind: "claude-session", value: SESSION },
    { desktop: { sessionId: `local_${SESSION}` } },
  );
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "user-prompt-submit",
    sessionId: SESSION,
    cwd: design.root,
    at: "2026-12-01T09:05:00.000Z",
  });
  return design.windowId;
}

test("needs_input 是屏幕上的对话框：在跑而停在权限卡片上的会话请使用者，没有 state 的行照旧；答过之后回到正常；status 读记录，与 inspect 一样说它在等使用者", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CLAUDE, {
    "claude-code": { windowTransport: "desktop" },
  });
  const windowId = await bindDesktopDesign(workspace);
  const design = judgmentWindow(workspace, "main", "design");
  const row = (status: "busy" | "idle", state?: string) => ({
    kind: "desktop-sessions",
    source: "session-list",
    windowId,
    sessions: [
      {
        sessionId: SESSION,
        desktopSessionId: `local_${SESSION}`,
        status,
        archived: false,
        ...(state === undefined ? {} : { state }),
      },
    ],
  });
  const judge = async (liveness: unknown) => {
    const result = await WINDOW_BINDING_TOOL.run(
      CLAUDE,
      { root: workspace.root, operation: "inspect", windowId, liveness },
      JUDGMENT_CLOCK,
    );
    if (result.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
    const { condition, action, reason, steps } = result.judgment;
    return [condition, action, reason, steps.map((step) => step.kind).join(",")];
  };
  /** status 为这个窗口说的：要使用者看一眼的提示（`attention`）与路线。 */
  const status = async () => {
    const read = await STATUS_TOOL.run(CLAUDE, { root: workspace.root }, JUDGMENT_CLOCK);
    return {
      attention:
        read.windows.find((window) => window.windowId === windowId)?.attention?.status ?? null,
      routes: read.nextActions.filter((action) => action.subject === windowId).length,
    };
  };
  const asks = ["awaiting-user", "ask-user", "dialog", "ask-user"];
  const nominal = ["nominal", "none", null, ""];

  // 进来：宿主停在权限提示上（绑定会话最近一条记录是通知）。
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "notification",
    sessionId: SESSION,
    cwd: design.root,
    at: "2026-12-01T09:10:00.000Z",
    notificationType: "permission_prompt",
  });
  // 没有 state 的在跑的行：与今天一样是"在忙"，不算那条记录。
  deepEqual(await judge(row("busy")), nominal);
  // 带 needs_input：请使用者，在跑的与空闲的行都一样；别的 state 不改变什么。
  deepEqual(await judge(row("busy", "needs_input")), asks);
  deepEqual(await judge(row("idle", "needs_input")), asks);
  deepEqual(await judge(row("busy", "working")), nominal);
  // status 不带观察、读记录：同样说这个窗口在等使用者（它的 attention），不给 Controller 路线。
  deepEqual(await status(), { attention: "needed", routes: 0 });

  // 出去：使用者答过，会话接着跑完这一轮（又有一条记录），app 不再报 needs_input。
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "stop",
    sessionId: SESSION,
    cwd: design.root,
    at: "2026-12-01T09:11:00.000Z",
  });
  deepEqual(await judge(row("idle", "idle")), nominal);
  deepEqual(await judge(row("idle")), nominal);
  deepEqual((await status()).attention === "needed", false);
  // app 又报 needs_input（侧边聊天里的提问也算）：记录里没有在等，仍按它请使用者。
  deepEqual(await judge(row("idle", "needs_input")), asks);

  // 存活的门也读它（第二评审 T2）：等着使用者的会话活着，关掉之后仍报 needs_input 时退役拒绝 closure-blocked。
  const bound = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    { root: workspace.root, operation: "inspect", windowId },
    JUDGMENT_CLOCK,
  );
  if (bound.kind !== "WakeflowWindowBindingInspection" || bound.binding.status !== "registered")
    throw new Error("Expected a binding.");
  const waiting = row("idle", "needs_input");
  const closure = { preClose: waiting, closeResult: { status: "closed" }, postClose: waiting };
  await rejects(
    WINDOW_BINDING_TOOL.run(
      CLAUDE,
      {
        root: workspace.root,
        operation: "decommission",
        windowId,
        expectedBindingId: bound.binding.bindingId,
        expectedBindingDigest: bound.binding.bindingDigest,
        closure,
      },
      JUDGMENT_CLOCK,
    ),
    { reason: "closure-blocked" },
  );
});
