import { equal, rejects } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { MAINTAIN_WORKSPACE_TOOL } from "../../../src/capabilities/workspace/tool.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import { writeHostHookObservation } from "../../../src/kernel/hook-observations.js";
import { createMinimalWakeflowFreshConfigSelection } from "../../configuration/wakeflow-fresh-config-selection.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CLAUDE_CODE_TEST_HOST_RUNTIME, withCurrentHost } from "../../support/host-runtimes.js";

useDisposableDurability();

/**
 * 桌面传输的存活观察（第 2 级，能力；ADR-0025 D3，open-items X17，gate-log §13.223 L18）：`desktop-sessions`
 * 的行取自桌面的 `list_sessions`。界面建的会话（Controller 自己）句柄与桌面 id 不同，按定位器的桌面 id 匹配；
 * 进程已空闲退出、仍在侧栏的会话是在场的，退役因此被挡住；归档之后的行（或清单里没有它）才是缺席，
 * 加上 session-end 记录即机器核实。
 */

/** 桌面传输作为本宿主的缺省传输：夹具配置没有声明传输，端点解析出桌面的 profile 与端口。 */
const CLAUDE_DESKTOP = withCurrentHost(CLAUDE_CODE_TEST_HOST_RUNTIME, {
  defaultTransport: "desktop",
});
const HANDLE = "3d3d3d3d-3d3d-4d3d-8d3d-3d3d3d3d3d3d";
const DESKTOP_UUID = "a803a7ae-e8b8-4399-aa21-6c6536f77744";
const DESKTOP_ID = `local_${DESKTOP_UUID}`;

interface Intent {
  readonly windowId: string;
  readonly root: { readonly configuredPlacement: string };
}

async function fixture(t: TestContext) {
  const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-desktop-liveness-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  if (spawnSync("git", ["init", "--quiet"], { cwd: root, shell: false }).status !== 0)
    throw new Error("Cannot initialize fixture Git.");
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
  const rooted = await RootedDirectory.open(root);
  t.after(() => rooted.close());
  const intents = preview.launchIntents as unknown as readonly Intent[];
  const intent = intents[0];
  if (intent === undefined) throw new Error("Expected a launch intent.");
  return { root, rooted, intent, intents };
}

/** 一行 `list_sessions` 按合同映射（去前缀的 UUID、原样的桌面 id、isRunning → busy、isArchived → archived）。 */
function listRow(isRunning: boolean, isArchived: boolean) {
  return {
    sessionId: DESKTOP_UUID,
    desktopSessionId: DESKTOP_ID,
    status: isRunning ? "busy" : "idle",
    archived: isArchived,
    cwd: null,
    name: "Controller",
  };
}

test("list_sessions 行：界面建的会话按桌面 id 匹配，空闲退出仍在侧栏的会话挡住退役，归档后的行加 session-end 即机器核实", {
  timeout: 60_000,
}, async (t) => {
  const { root, rooted, intent } = await fixture(t);
  const cwd = path.resolve(root, intent.root.configuredPlacement);
  const clock = () => parseUtcInstant("2026-11-01T10:00:00.000Z");
  // 意图摘要按门面选出的桌面 profile 重算：取 inspect 的结果，不取 fresh 预览（按配置的缺省传输）里的。
  const inspected = await WINDOW_BINDING_TOOL.run(
    CLAUDE_DESKTOP,
    { root, operation: "inspect", windowId: intent.windowId },
    { clock },
  );
  if (inspected.kind !== "WakeflowWindowBindingInspection")
    throw new Error("Expected an inspection.");
  await writeHostHookObservation(rooted, {
    hostId: "claude-code",
    event: "session-start",
    sessionId: HANDLE,
    cwd,
    recordedAt: parseUtcInstant("2026-11-01T09:58:00.000Z"),
  });
  const registered = await WINDOW_BINDING_TOOL.run(
    CLAUDE_DESKTOP,
    {
      root,
      operation: "register",
      windowId: intent.windowId,
      observation: {
        handle: { kind: "claude-session", value: HANDLE },
        launchIntentDigest: inspected.launchIntent.intentDigest,
        observedAt: "2026-11-01T09:59:00.000Z",
        desktop: { sessionId: DESKTOP_ID },
      },
    },
    { clock },
  );
  if (registered.kind !== "WakeflowWindowBindingMutation" || registered.binding === null)
    throw new Error("Expected a mutation.");
  const decommission = (postClose: unknown) =>
    WINDOW_BINDING_TOOL.run(
      CLAUDE_DESKTOP,
      {
        root,
        operation: "decommission",
        windowId: intent.windowId,
        expectedBindingId: registered.binding?.bindingId,
        expectedBindingDigest: registered.binding?.bindingDigest,
        closure: {
          preClose: { kind: "desktop-sessions", sessions: [listRow(false, false)] },
          closeResult: { status: "closed" },
          postClose,
        },
      },
      { clock },
    );
  await rejects(
    decommission({ kind: "desktop-sessions", sessions: [listRow(false, false)] }),
    (error: unknown) =>
      error instanceof WakeflowError &&
      `${error.code}/${error.reason}` === "precondition-failed/closure-blocked",
    "a session whose process ended but is still in the sidebar is present",
  );
  await writeHostHookObservation(rooted, {
    hostId: "claude-code",
    event: "session-end",
    sessionId: HANDLE,
    cwd,
    recordedAt: parseUtcInstant("2026-11-01T10:01:00.000Z"),
  });
  const verified = await decommission({
    kind: "desktop-sessions",
    sessions: [listRow(false, true)],
  });
  if (verified.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected a mutation.");
  equal(verified.disposition, "decommissioned");
  equal(verified.verification, "machine-verified");
});

test("退役的关闭证据（1.4.10）：关闭之后默认的会话清单里没有这一行不再算机器核实（只到 manual-host-gate）；为这个窗口按桌面 id 查过、查无此会话的观察（带 windowId，一行也没有），或归档的行，加 session-end 才机器核实", {
  timeout: 60_000,
}, async (t) => {
  const { root, rooted, intents } = await fixture(t);
  const clock = () => parseUtcInstant("2026-11-01T10:00:00.000Z");
  /** 登记一个桌面窗口、写下它会话的结束，用给定的关闭后观察退役它，返回核实方式。 */
  const decommissionWith = async (
    intent: Intent,
    uuid: string,
    postClose: (windowId: string) => unknown,
  ): Promise<unknown> => {
    const cwd = path.resolve(root, intent.root.configuredPlacement);
    const inspected = await WINDOW_BINDING_TOOL.run(
      CLAUDE_DESKTOP,
      { root, operation: "inspect", windowId: intent.windowId },
      { clock },
    );
    if (inspected.kind !== "WakeflowWindowBindingInspection")
      throw new Error("Expected an inspection.");
    await writeHostHookObservation(rooted, {
      hostId: "claude-code",
      event: "session-start",
      sessionId: uuid,
      cwd,
      recordedAt: parseUtcInstant("2026-11-01T09:58:00.000Z"),
    });
    const registered = await WINDOW_BINDING_TOOL.run(
      CLAUDE_DESKTOP,
      {
        root,
        operation: "register",
        windowId: intent.windowId,
        observation: {
          handle: { kind: "claude-session", value: uuid },
          launchIntentDigest: inspected.launchIntent.intentDigest,
          observedAt: "2026-11-01T09:59:00.000Z",
          desktop: { sessionId: `local_${uuid}` },
        },
      },
      { clock },
    );
    if (registered.kind !== "WakeflowWindowBindingMutation" || registered.binding === null)
      throw new Error("Expected a mutation.");
    await writeHostHookObservation(rooted, {
      hostId: "claude-code",
      event: "session-end",
      sessionId: uuid,
      cwd,
      recordedAt: parseUtcInstant("2026-11-01T09:59:30.000Z"),
    });
    const row = { sessionId: uuid, desktopSessionId: `local_${uuid}`, status: "idle" };
    const result = await WINDOW_BINDING_TOOL.run(
      CLAUDE_DESKTOP,
      {
        root,
        operation: "decommission",
        windowId: intent.windowId,
        expectedBindingId: registered.binding.bindingId,
        expectedBindingDigest: registered.binding.bindingDigest,
        closure: {
          preClose: { kind: "desktop-sessions", source: "session-list", sessions: [row] },
          closeResult: { status: "closed" },
          postClose: postClose(intent.windowId),
        },
      },
      { clock },
    );
    if (result.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected a mutation.");
    equal(result.disposition, "decommissioned");
    return result.verification;
  };
  const [first, second, third] = intents;
  if (first === undefined || second === undefined || third === undefined)
    throw new Error("Expected three launch intents.");
  // 默认的 `list_sessions` 只给最近的 20 行、不列归档的：没有这一行什么也证明不了。
  equal(
    await decommissionWith(first, "4e4e4e4e-4e4e-4e4e-8e4e-4e4e4e4e4e4e", () => ({
      kind: "desktop-sessions",
      source: "session-list",
      sessions: [],
    })),
    "manual-host-gate",
  );
  // `get_session` 按桌面 id 查这一个会话，查无此会话：写下这个窗口、一行也不写。
  equal(
    await decommissionWith(second, "5f5f5f5f-5f5f-4f5f-8f5f-5f5f5f5f5f5f", (windowId) => ({
      kind: "desktop-sessions",
      source: "session-list",
      windowId,
      sessions: [],
    })),
    "machine-verified",
  );
  // 归档之后查到的那一行（`get_session` 或带归档的清单）：归档了。
  equal(
    await decommissionWith(third, "6a6a6a6a-6a6a-4a6a-8a6a-6a6a6a6a6a6a", (windowId) => ({
      kind: "desktop-sessions",
      source: "session-list",
      windowId,
      sessions: [
        {
          sessionId: "6a6a6a6a-6a6a-4a6a-8a6a-6a6a6a6a6a6a",
          desktopSessionId: "local_6a6a6a6a-6a6a-4a6a-8a6a-6a6a6a6a6a6a",
          status: "idle",
          archived: true,
        },
      ],
    })),
    "machine-verified",
  );
});
