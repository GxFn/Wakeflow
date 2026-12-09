import { deepEqual, equal } from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { RootedDirectory } from "../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../src/foundation/time/utc-instant.js";
import {
  CALLER_START_TOLERANCE_MILLISECONDS,
  callerSessionCandidates,
  createWakeflowCallerWindowResolver,
} from "../../src/entrypoints/wakeflow-caller-window.js";
import { renderToolUsageLine } from "../../src/entrypoints/wakeflow-tool-usage-record.js";
import { writeHostHookObservation } from "../../src/kernel/hook-observations.js";
import { createMinimalWakeflowConfig } from "../configuration/wakeflow-config.fixture.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import { DISPOSABLE_ROOT_OPTIONS } from "../support/prepared-workspace.js";
import { disposableRoot } from "../support/temp-root.js";

useDisposableDurability();

/**
 * 级别 1（组件）：服务进程认出自己属于哪个窗口（1.4.10 设计 4.5）。一次性根上放一份配置、绑定文件与 hook 的开始
 * 记录：父进程号开始过的、不早于服务进程启动前容差的会话，绑定在哪个窗口，那个窗口的角色与 pod 位置就是调用窗口。
 * 进程号被复用（记录早于服务进程启动太多）、会话没有绑定、宿主认不出（Codex）都认不出；认不出的下一次调用再试，
 * 认出的按工作区根记住窗口，每次调用拿当前配置核对（1.4.12 批 E3a：窗口或它的 pod 不在配置里就是认不出，从不
 * 抛出）。调用者带它的 pod 标识；用量记录的角色以认出的窗口为准（Controller 从此记成 `controller`）并带 pod 的
 * 位置，窗口、pod 与会话的标识都不进行。
 */

const PARENT = 31337;
const STARTED_AT = Date.parse("2026-12-01T10:00:00.000Z");
const CONTROLLER_WINDOW = "window_55555555-5555-4555-8555-555555555555";
const DESIGN_WINDOW = "window_66666666-6666-4666-8666-666666666666";
const SESSION = "c0c0c0c0-0000-4000-8000-000000000000";
const PRIMARY_POD = "pod_99999999-9999-4999-8999-999999999999";

interface Workspace {
  readonly root: string;
  readonly rooted: RootedDirectory;
}

async function workspace(t: TestContext): Promise<Workspace> {
  const root = disposableRoot(t, "wakeflow-caller-window-");
  writeFileSync(
    path.join(root, "wakeflow.config.json"),
    JSON.stringify(createMinimalWakeflowConfig()),
  );
  const rooted = await RootedDirectory.open(root, "$root", DISPOSABLE_ROOT_OPTIONS);
  t.after(() => rooted.close());
  return { root, rooted };
}

function bind(current: Workspace, windowId: string, sessionId: string): void {
  const directory = path.join(
    current.root,
    ".wakeflow-local/runtime/hosts/claude-code/identity/window-bindings",
  );
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  writeFileSync(
    path.join(directory, `${windowId}.json`),
    JSON.stringify({ windowId, handle: { kind: "claude-session", value: sessionId } }),
  );
}

async function start(
  current: Workspace,
  sessionId: string,
  at: string,
  hostProcessId: number,
): Promise<void> {
  await writeHostHookObservation(current.rooted, {
    hostId: "claude-code",
    event: "session-start",
    sessionId,
    cwd: current.root,
    recordedAt: parseUtcInstant(at),
    startSource: "startup",
    hostProcessId,
  });
}

function resolver(enabled = true) {
  return createWakeflowCallerWindowResolver({
    hostId: "claude-code",
    enabled,
    parentPid: PARENT,
    startedAt: STARTED_AT,
  });
}

test("父进程开始过的会话：只认带父进程号、不早于启动前容差的记录，新的在前、去重", () => {
  const record = (
    sessionId: string,
    at: string,
    hostProcessId: number | null,
    recordId: string,
  ) => ({
    sessionId,
    recordedAt: at,
    recordId,
    hostProcessId,
  });
  const floor = new Date(STARTED_AT - CALLER_START_TOLERANCE_MILLISECONDS).toISOString();
  const before = new Date(STARTED_AT - CALLER_START_TOLERANCE_MILLISECONDS - 1).toISOString();
  deepEqual(
    callerSessionCandidates(
      [
        record("a", floor, PARENT, "1"),
        record("b", "2026-12-01T10:05:00.000Z", PARENT, "2"),
        record("a", "2026-12-01T10:01:00.000Z", PARENT, "3"),
        record("old", before, PARENT, "4"),
        record("elsewhere", "2026-12-01T10:02:00.000Z", PARENT + 1, "5"),
        record("anonymous", "2026-12-01T10:03:00.000Z", null, "6"),
      ],
      PARENT,
      STARTED_AT,
    ),
    ["b", "a"],
  );
});

test("认出：父进程的会话绑定在 Controller 窗口上——角色与主 pod；认出之后按根记住窗口，不再读会话记录与绑定", async (t) => {
  const current = await workspace(t);
  await start(current, SESSION, "2026-12-01T09:59:58.000Z", PARENT);
  bind(current, CONTROLLER_WINDOW, SESSION);
  const callers = resolver();
  deepEqual(await callers.resolve(current.root), {
    windowId: CONTROLLER_WINDOW,
    role: "controller",
    podId: PRIMARY_POD,
    podPlacement: "primary",
  });
  // 同一个会话后来又出现在别的窗口的绑定里也不影响：一个服务进程一生只属于一个窗口。
  bind(current, DESIGN_WINDOW, SESSION);
  deepEqual((await callers.resolve(current.root))?.windowId, CONTROLLER_WINDOW);
});

test("认不出：进程号被复用（记录早于服务进程启动太多）、会话没有绑定、宿主认不出、没有根；没有绑定的下一次再试", async (t) => {
  const current = await workspace(t);
  await start(current, SESSION, "2026-12-01T08:00:00.000Z", PARENT);
  bind(current, DESIGN_WINDOW, SESSION);
  equal(await resolver().resolve(current.root), null, "pid reused");

  const fresh = await workspace(t);
  await start(fresh, SESSION, "2026-12-01T10:00:01.000Z", PARENT);
  const callers = resolver();
  equal(await callers.resolve(fresh.root), null, "not bound yet");
  bind(fresh, DESIGN_WINDOW, SESSION);
  deepEqual(await callers.resolve(fresh.root), {
    windowId: DESIGN_WINDOW,
    role: "design",
    podId: PRIMARY_POD,
    podPlacement: "primary",
  });
  equal(await resolver(false).resolve(fresh.root), null, "the host cannot tell (Codex)");
  equal(await resolver().resolve(null), null);
  equal(await resolver().resolve(path.join(fresh.root, "missing")), null);
});

function writeConfig(current: Workspace, edit: (config: Record<string, unknown>) => void): void {
  const config = createMinimalWakeflowConfig();
  edit(config);
  writeFileSync(path.join(current.root, "wakeflow.config.json"), JSON.stringify(config));
}

test("每次调用拿当前配置核对记住的窗口：窗口或它的 pod 不在配置里就是这一次认不出，不抛；窗口回到配置里再认出", async (t) => {
  const current = await workspace(t);
  await start(current, SESSION, "2026-12-01T09:59:58.000Z", PARENT);
  bind(current, CONTROLLER_WINDOW, SESSION);
  const callers = resolver();
  equal((await callers.resolve(current.root))?.podId, PRIMARY_POD);
  const topology = (config: Record<string, unknown>) =>
    config.topology as { windows: { windowId: string }[] };
  writeConfig(current, (config) => {
    topology(config).windows = topology(config).windows.filter(
      (window) => window.windowId !== CONTROLLER_WINDOW,
    );
  });
  equal(await callers.resolve(current.root), null, "window retired");
  writeConfig(current, (config) => {
    config.pods = [];
  });
  equal(await callers.resolve(current.root), null, "pod gone");
  writeConfig(current, () => {});
  equal((await callers.resolve(current.root))?.windowId, CONTROLLER_WINDOW, "back in the config");
});

test("用量记录：认出调用窗口时角色以它为准（Controller 记成 controller）并带 pod 的位置；认不出时照旧", () => {
  const render = (
    caller: {
      role: "controller" | "design";
      podId?: string;
      podPlacement: "primary" | "worktree";
    } | null,
  ) =>
    JSON.parse(
      renderToolUsageLine(
        {
          tool: "wakeflow_status",
          request: {},
          outcome: { ok: true, result: {} },
          milliseconds: 5,
          caller,
        },
        { role: null, version: "1.4.10" },
        new Date("2026-12-01T10:00:00.000Z"),
        0,
      ) ?? "null",
    ) as Record<string, unknown>;
  const controller = render({ role: "controller", podId: PRIMARY_POD, podPlacement: "primary" });
  deepEqual([controller.role, controller.pod], ["controller", "primary"]);
  const worktree = render({ role: "design", podPlacement: "worktree" });
  deepEqual([worktree.role, worktree.pod], ["design", "worktree"]);
  const unresolved = render(null);
  deepEqual(["role" in unresolved, "pod" in unresolved], [false, false]);
  equal(JSON.stringify(controller).includes("window_"), false);
  equal(JSON.stringify(controller).includes("pod_"), false);
});
