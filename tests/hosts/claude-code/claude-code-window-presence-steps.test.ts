import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import type { LivenessObservation } from "../../../src/contracts/generated/entrypoints/wakeflow-window-host-binding-registration-request.generated.js";
import { WAKEFLOW_WINDOW_ACTIONS } from "../../../src/contracts/vocabulary/wakeflow-window-judgment.js";
import type { TmuxPaneObservation } from "../../../src/hosts/claude-code/claude-code-tmux-pane-classification.js";
import {
  claudeCodeDesktopWindowTransportPort,
  claudeCodeTmuxWindowTransportPort,
} from "../../../src/hosts/claude-code/claude-code-window-transport-ports.js";
import { codexWindowTransportPort } from "../../../src/hosts/codex/codex-window-transport-port.js";
import type {
  WakeflowWindowLivenessInput,
  WakeflowWindowLocator,
  WakeflowWindowStep,
} from "../../../src/workspace/host-runtime/wakeflow-window-transport-port.js";
import { fixturePrefixedId } from "../../support/typed-fixture-values.js";

/**
 * 级别 0（纯逻辑）：窗口传输端口在 1.4.10 批 2 多出的两面。
 *
 * - `observePresence`：一份存活观察对窗口判断说了什么。tmux 的活窗格在场，带窗格里 claude 的进程号与屏幕类别
 *   （没带就是 null 与 unknown，与今天一样）；窗格没了或已死是不在场、对话过才能恢复；定位属于别的绑定代际、观察
 *   种类不对、没有定位是没有覆盖这个窗口。桌面只有 app 的会话清单能说不在场（归档、不在清单），进程视图与不带来源的
 *   观察里没有那一行什么也证明不了（挑错 F2）。Codex 一律说不出。
 * - `renderSteps`：动作在这种传输上的步骤。每一个动作在 tmux 与桌面上都有答案（可以是空的），Codex 一律没有。
 *   桌面开窗的步骤带这一次解析出的权限模式与推理强度（1.4.11；强度 1.4.13 X40），次序是模式、强度、标题：模式不再
 *   一律是 `auto`，也从不是 bypassPermissions。tmux 的步骤不带取值（参数在 inspect 的执行说明里）。
 */

const WINDOW = "window_55555555-5555-4555-8555-555555555555";
const BINDING = {
  bindingId: "window_binding_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  handleValue: "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f",
};
const DESKTOP_SESSION_ID = fixturePrefixedId("local", "local_9a9a9a9a-9a9a-4a9a-8a9a-9a9a9a9a9a9a");
const COORDINATES = { socketName: null, sessionName: "wakeflow", windowId: "@3", paneId: "%7" };

function locator(
  provider: "tmux" | "desktop",
  bindingId = BINDING.bindingId,
): WakeflowWindowLocator {
  return {
    programId: "p",
    hostId: "claude-code",
    windowId: WINDOW,
    bindingId,
    locatorId: "loc-1",
    provider,
    payload: provider === "tmux" ? COORDINATES : { sessionId: DESKTOP_SESSION_ID },
  };
}

function pane(overrides: Partial<TmuxPaneObservation> = {}): TmuxPaneObservation {
  return {
    ...COORDINATES,
    paneWindowId: "@3",
    paneDead: false,
    currentCommand: "claude",
    options: {
      programId: "p",
      hostId: "claude-code",
      windowId: WINDOW,
      bindingId: BINDING.bindingId,
      locatorId: "loc-1",
    },
    ...overrides,
  };
}

function input(
  observation: LivenessObservation,
  provider: "tmux" | "desktop",
  overrides: Partial<WakeflowWindowLivenessInput> = {},
): WakeflowWindowLivenessInput {
  return {
    windowId: WINDOW,
    binding: BINDING,
    locator: locator(provider),
    observation,
    hosts: {},
    ...overrides,
  };
}

function panes(...rows: TmuxPaneObservation[]): LivenessObservation {
  return { kind: "tmux-panes", panes: rows } as LivenessObservation;
}

function sessions(
  source: "session-list" | "process-view" | null,
  rows: readonly Record<string, unknown>[],
): LivenessObservation {
  return {
    kind: "desktop-sessions",
    ...(source === null ? {} : { source }),
    sessions: rows,
  } as unknown as LivenessObservation;
}

const TMUX = claudeCodeTmuxWindowTransportPort;
const DESKTOP = claudeCodeDesktopWindowTransportPort;

test("tmux 的在场：活窗格带进程号与屏幕类别；没带两项时进程号为 null、屏幕说不出；窗格没了或已死是不在场", () => {
  deepEqual(TMUX.observePresence(input(panes(pane({ pid: 4242, screen: "idle" })), "tmux")), {
    kind: "present",
    hostProcessId: 4242,
    sessionId: null,
    screen: "idle",
  });
  deepEqual(TMUX.observePresence(input(panes(pane()), "tmux")), {
    kind: "present",
    hostProcessId: null,
    sessionId: null,
    screen: "unknown",
  });
  deepEqual(TMUX.observePresence(input(panes(), "tmux")), {
    kind: "absent",
    restorable: "if-conversed",
  });
  deepEqual(TMUX.observePresence(input(panes(pane({ paneDead: true })), "tmux")), {
    kind: "absent",
    restorable: "if-conversed",
  });
  // 对不上的窗格什么也证明不了。
  deepEqual(TMUX.observePresence(input(panes(pane(), pane({ paneId: "%8" })), "tmux")), {
    kind: "unknown",
  });
});

test("tmux 的清单为谁取、截没截过（1.4.10）：为这个窗口取的清单缺了它是不在场，截没截过都一样；为别的窗口取的清单没有覆盖这个窗口；没写为谁取而截过的清单缺了这一行说不出在不在，没截过照旧是不在场", () => {
  const OTHER_WINDOW = "window_66666666-6666-4666-8666-666666666666";
  const listed = (
    scope: { readonly windowId?: string; readonly truncated?: boolean },
    ...rows: TmuxPaneObservation[]
  ): LivenessObservation => ({ kind: "tmux-panes", ...scope, panes: rows }) as LivenessObservation;
  const presence = (observation: LivenessObservation) =>
    TMUX.observePresence(input(observation, "tmux"));
  const absent = { kind: "absent", restorable: "if-conversed" };
  const working = { kind: "present", hostProcessId: 4242, sessionId: null, screen: "working" };
  for (const truncated of [true, false]) {
    deepEqual(presence(listed({ windowId: WINDOW, truncated })), absent);
    deepEqual(
      presence(listed({ windowId: WINDOW, truncated }, pane({ pid: 4242, screen: "working" }))),
      working,
    );
    deepEqual(presence(listed({ windowId: OTHER_WINDOW, truncated })), { kind: "unobservable" });
    deepEqual(presence(listed({ windowId: OTHER_WINDOW, truncated }, pane())), {
      kind: "unobservable",
    });
  }
  deepEqual(presence(listed({ truncated: false })), absent);
  deepEqual(presence(listed({ truncated: true })), { kind: "unknown" });
  deepEqual(presence(listed({ truncated: true }, pane({ pid: 4242, screen: "working" }))), working);
  deepEqual(presence(listed({ truncated: true }, pane({ paneDead: true }))), absent);
});

test("tmux 的观察没有覆盖这个窗口：定位属于别的绑定代际、种类不是窗格清单、没有定位或绑定", () => {
  const unobservable = { kind: "unobservable" };
  deepEqual(
    TMUX.observePresence(
      input(panes(pane()), "tmux", { locator: locator("tmux", "window_binding_other") }),
    ),
    unobservable,
  );
  deepEqual(TMUX.observePresence(input(sessions("session-list", []), "tmux")), unobservable);
  deepEqual(TMUX.observePresence(input(panes(pane()), "tmux", { locator: null })), unobservable);
  deepEqual(TMUX.observePresence(input(panes(pane()), "tmux", { binding: null })), unobservable);
  deepEqual(
    TMUX.observePresence(input(panes(pane()), "tmux", { locator: locator("desktop") })),
    unobservable,
  );
});

test("桌面的在场（1.4.10）：未归档的行在场（忙为 working），说不出里面跑的是哪个会话；只有归档的行是归档了（可以恢复）；一行也没有时只有为这个窗口查过的会话清单说得出不在了（不能恢复）；为别的窗口取的观察没有覆盖这个窗口；其余什么也证明不了", () => {
  const OTHER_WINDOW = "window_66666666-6666-4666-8666-666666666666";
  const row = (extra: Record<string, unknown> = {}) => ({
    sessionId: BINDING.handleValue,
    status: "idle",
    ...extra,
  });
  const scoped = (rows: readonly Record<string, unknown>[], windowId = WINDOW) =>
    ({
      kind: "desktop-sessions",
      source: "session-list",
      windowId,
      sessions: rows,
    }) as unknown as LivenessObservation;
  const presence = (observation: LivenessObservation) =>
    DESKTOP.observePresence(input(observation, "desktop"));
  // 行的会话就是句柄时也说不出：清空之后桌面 id 不变，行的 sessionId 就是桌面 id 去掉前缀（X37），换了谁由记录说。
  for (const observation of [sessions("session-list", [row()]), scoped([row()])]) {
    deepEqual(presence(observation), {
      kind: "present",
      hostProcessId: null,
      sessionId: null,
      screen: "idle",
    });
  }
  deepEqual(presence(sessions(null, [row({ status: "busy" })])).kind, "present");
  // 按桌面 id 对上的行：在场。
  deepEqual(
    presence(
      sessions("session-list", [
        {
          sessionId: "1b1b1b1b-1b1b-4b1b-8b1b-1b1b1b1b1b1b",
          desktopSessionId: DESKTOP_SESSION_ID,
          status: "busy",
        },
      ]),
    ),
    { kind: "present", hostProcessId: null, sessionId: null, screen: "working" },
  );
  for (const observation of [
    sessions("session-list", [row({ archived: true })]),
    scoped([row({ archived: true })]),
  ]) {
    deepEqual(presence(observation), { kind: "absent", restorable: "archived" });
  }
  deepEqual(presence(scoped([])), { kind: "absent", restorable: "no" });
  deepEqual(presence(scoped([], OTHER_WINDOW)), { kind: "unobservable" });
  deepEqual(presence(scoped([row()], OTHER_WINDOW)), { kind: "unobservable" });
  // 默认的会话清单只给最近的 20 行、不列归档的；进程视图与不带来源的观察里空闲的进程会自己退出：没有这一行都不说明
  // 不在场。
  for (const source of ["session-list", "process-view", null] as const) {
    deepEqual(presence(sessions(source, [])), { kind: "unknown" });
  }
  deepEqual(DESKTOP.observePresence(input(panes(pane()), "desktop")), { kind: "unobservable" });
  deepEqual(
    DESKTOP.observePresence(input(sessions("session-list", []), "desktop", { locator: null })),
    { kind: "unobservable" },
  );
});

test("Codex：窗口判断说不出在不在（线程状态只服务于释放认领与退役），也没有步骤", () => {
  deepEqual(
    codexWindowTransportPort.observePresence({
      windowId: WINDOW,
      binding: BINDING,
      locator: null,
      observation: { kind: "codex-thread", status: "archived" },
      hosts: {},
    }),
    { kind: "unknown" },
  );
  for (const action of WAKEFLOW_WINDOW_ACTIONS) {
    deepEqual(
      codexWindowTransportPort.renderSteps({ action, reason: null, windowId: WINDOW, bound: true }),
      [],
      action,
    );
  }
});

type Brief = string;

/** 一步写成一个短记号，好把整串步骤钉成一行。 */
function brief(step: Readonly<WakeflowWindowStep>): Brief {
  switch (step.kind) {
    case "helper":
      return `helper ${step.command} ${step.arguments.join(" ")}${step.input === null ? "" : " <inspect"}`;
    case "registration":
      return `register:${step.operation} <${step.observation}`;
    case "tool":
      return `tool:${step.tool}`;
    case "host-tool":
      return `app:${step.tool}(${step.needs.join(",")})`;
    case "ask-user":
      return `ask:${step.reason}`;
  }
}

function stepsOf(
  port: typeof TMUX,
  action: (typeof WAKEFLOW_WINDOW_ACTIONS)[number],
  bound = true,
  reason: "dialog" | null = null,
): readonly Brief[] {
  return port.renderSteps({ action, reason, windowId: WINDOW, bound }).map(brief);
}

const W = `--window ${WINDOW}`;

test("tmux 的步骤：每一个动作照助手今天接受的子命令与参数写，与记下结果的登记操作交错", () => {
  const expected: Readonly<Record<(typeof WAKEFLOW_WINDOW_ACTIONS)[number], readonly Brief[]>> = {
    "ask-user": ["ask:dialog"],
    // 恢复与开窗口等一样久（1.4.12 E3c，L03 E1）：worktree 窗口续上之后要等它的开始记录。
    "recover-session": [
      `helper resume ${W} --wait 60 <inspect`,
      "register:relocate <helper-output",
      `helper mark ${W}`,
    ],
    "recover-session-and-continue": [
      `helper resume ${W} --wait 60 <inspect`,
      "register:relocate <helper-output",
      `helper mark ${W}`,
      `helper nudge ${W}`,
    ],
    "launch-and-bind": [
      `helper close ${W}`,
      `helper launch ${W} --wait 60 <inspect`,
      "register:replace <helper-output",
      `helper mark ${W}`,
    ],
    "release-claim-and-launch": [
      "register:release-claim <inspect-liveness",
      `helper close ${W}`,
      `helper launch ${W} --wait 60 <inspect`,
      "register:replace <helper-output",
      `helper mark ${W}`,
      "tool:wakeflow_prepare_delivery",
    ],
    // 窗口还在、投递没落地：先记结局（换绑之前，换过绑之后记结局被拒），再照没有认领时重开、重新准备。
    "withdraw-delivery-and-launch": [
      "tool:wakeflow_record_delivery_outcome",
      `helper close ${W}`,
      `helper launch ${W} --wait 60 <inspect`,
      "register:replace <helper-output",
      `helper mark ${W}`,
      "tool:wakeflow_prepare_delivery",
    ],
    // 换绑之后、重新准备之前停下的步骤（1.4.12 E3c，H40）：只剩重新准备。
    "prepare-delivery": ["tool:wakeflow_prepare_delivery"],
    "adopt-session": [
      `helper rebind ${W} <inspect`,
      "register:replace <helper-output",
      `helper mark ${W}`,
    ],
    "return-to-session": [`helper resume ${W} --in-place --undo-clear <inspect`],
    "return-to-session-quietly": [
      `helper resume ${W} --in-place --undo-clear --no-continue <inspect`,
    ],
    "restart-in-place": [`helper resume ${W} --in-place <inspect`],
    "wait-for-turn": [],
    continue: [`helper nudge ${W}`],
    none: [],
  };
  for (const action of WAKEFLOW_WINDOW_ACTIONS) {
    deepEqual(stepsOf(TMUX, action, true, "dialog"), expected[action], action);
  }
  // 没有登记的窗口：开一个、登记它，不先关。
  deepEqual(stepsOf(TMUX, "launch-and-bind", false), [
    `helper launch ${W} --wait 60 <inspect`,
    "register:register <helper-output",
    `helper mark ${W}`,
  ]);
});

test("桌面的步骤（1.4.10）：助手有 launch、清空之后的 rebind 与让它继续之前的 nudge，其余是 app 的工具；没有原地重启，也没有量过回到被清空的对话的办法（判断请使用者），这几个动作没有步骤", () => {
  const launch = [
    `helper launch ${W} <inspect`,
    "register:replace <helper-output",
    "app:set_session_permission_mode(session,permission-mode)",
    "app:set_session_effort(session,effort)",
    "app:set_session_title(session,title)",
  ];
  const expected: Readonly<Record<(typeof WAKEFLOW_WINDOW_ACTIONS)[number], readonly Brief[]>> = {
    "ask-user": ["ask:dialog"],
    "recover-session": ["app:unarchive_session(session)"],
    "recover-session-and-continue": [
      "app:unarchive_session(session)",
      `helper nudge ${W}`,
      "app:send_message(session,continue-text)",
    ],
    "launch-and-bind": launch,
    "release-claim-and-launch": [
      "register:release-claim <inspect-liveness",
      ...launch,
      "tool:wakeflow_prepare_delivery",
    ],
    "withdraw-delivery-and-launch": [
      "tool:wakeflow_record_delivery_outcome",
      ...launch,
      "tool:wakeflow_prepare_delivery",
    ],
    "prepare-delivery": ["tool:wakeflow_prepare_delivery"],
    "adopt-session": [`helper rebind ${W} <inspect`, "register:replace <helper-output"],
    "return-to-session": [],
    "return-to-session-quietly": [],
    "restart-in-place": [],
    "wait-for-turn": [],
    continue: [`helper nudge ${W}`, "app:send_message(session,continue-text)"],
    none: [],
  };
  for (const action of WAKEFLOW_WINDOW_ACTIONS) {
    deepEqual(stepsOf(DESKTOP, action, true, "dialog"), expected[action], action);
  }
  deepEqual(stepsOf(DESKTOP, "launch-and-bind", false)[1], "register:register <helper-output");
  // 持有认领时被清空：只有请使用者这一步，原因说明发生了什么。
  deepEqual(
    DESKTOP.renderSteps({
      action: "ask-user",
      reason: "cleared-holding-work",
      windowId: WINDOW,
      bound: true,
    }).map(brief),
    ["ask:cleared-holding-work"],
  );
});

test("桌面设权限模式与强度的两步带解析出的取值（1.4.11；强度 1.4.13 X40），次序是模式、强度、标题：会话的手动带过去、配置的 bypassPermissions 设 auto，会话的 low 带过去；设强度只在开窗口的那一串里；没有解析结果时不带取值；tmux 没有设强度的步骤，步骤也不带取值", () => {
  const resolved = (used: string, source: "session" | "transport") =>
    Object.freeze({
      permissionMode: Object.freeze({
        configured: source === "transport" ? "bypassPermissions" : "auto",
        observed: source === "transport" ? null : used,
        used,
        source,
      }),
      effort: Object.freeze({
        configured: "xhigh",
        observed: "low",
        used: "low",
        source: "session" as const,
      }),
    });
  const permissionStep = (launchValues: ReturnType<typeof resolved> | null, bound: boolean) =>
    DESKTOP.renderSteps({
      action: "launch-and-bind",
      reason: null,
      windowId: WINDOW,
      bound,
      launchValues,
    }).filter((step) => step.kind === "host-tool");
  deepEqual(permissionStep(resolved("default", "session"), true), [
    {
      kind: "host-tool",
      tool: "set_session_permission_mode",
      needs: ["session", "permission-mode"],
      value: "default",
    },
    { kind: "host-tool", tool: "set_session_effort", needs: ["session", "effort"], value: "low" },
    { kind: "host-tool", tool: "set_session_title", needs: ["session", "title"] },
  ]);
  deepEqual(
    permissionStep(resolved("auto", "transport"), false).map((step) =>
      step.kind === "host-tool" ? (step.value ?? null) : null,
    ),
    ["auto", "low", null],
  );
  deepEqual(
    permissionStep(null, true).map((step) => (step.kind === "host-tool" ? step.value : "?")),
    [undefined, undefined, undefined],
  );
  // 重开之前先释放认领的那一串也是同一个开窗口的步骤。
  const releasing = DESKTOP.renderSteps({
    action: "release-claim-and-launch",
    reason: null,
    windowId: WINDOW,
    bound: true,
    launchValues: resolved("acceptEdits", "session"),
  });
  deepEqual(
    releasing.flatMap((step) =>
      step.kind === "host-tool" && step.tool !== "set_session_title" ? [step.value] : [],
    ),
    ["acceptEdits", "low"],
  );
  const launches = new Set([
    "launch-and-bind",
    "release-claim-and-launch",
    "withdraw-delivery-and-launch",
  ]);
  const setters = new Set(["set_session_permission_mode", "set_session_effort"]);
  for (const action of WAKEFLOW_WINDOW_ACTIONS) {
    const steps = [
      ...DESKTOP.renderSteps({
        action,
        reason: "dialog",
        windowId: WINDOW,
        bound: true,
        launchValues: resolved("default", "session"),
      }),
      ...TMUX.renderSteps({
        action,
        reason: "dialog",
        windowId: WINDOW,
        bound: true,
        launchValues: resolved("default", "session"),
      }),
    ];
    const efforts = steps.filter(
      (step) => step.kind === "host-tool" && step.tool === "set_session_effort",
    );
    // 设强度：桌面开窗口的那一串里恰好一次，别的动作（恢复、认下、让它继续）与 tmux 都没有。
    equal(efforts.length, launches.has(action) ? 1 : 0, action);
    for (const step of steps) {
      if (step.kind === "host-tool" && !setters.has(step.tool))
        equal("value" in step, false, `${action} ${step.tool}`);
    }
  }
});
