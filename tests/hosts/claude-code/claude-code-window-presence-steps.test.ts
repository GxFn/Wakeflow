import { deepEqual } from "node:assert/strict";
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

test("桌面的在场：会话清单里未归档的行在场（忙为 working）；只有会话清单能说不在场——归档的可以恢复，不在清单的不能", () => {
  const row = (extra: Record<string, unknown> = {}) => ({
    sessionId: BINDING.handleValue,
    status: "idle",
    ...extra,
  });
  deepEqual(DESKTOP.observePresence(input(sessions("session-list", [row()]), "desktop")), {
    kind: "present",
    hostProcessId: null,
    sessionId: BINDING.handleValue,
    screen: "idle",
  });
  deepEqual(
    DESKTOP.observePresence(input(sessions(null, [row({ status: "busy" })]), "desktop")).kind,
    "present",
  );
  // 按桌面 id 对上的行：在场，但说不出里面跑的是哪个会话。
  deepEqual(
    DESKTOP.observePresence(
      input(
        sessions("session-list", [
          {
            sessionId: "1b1b1b1b-1b1b-4b1b-8b1b-1b1b1b1b1b1b",
            desktopSessionId: DESKTOP_SESSION_ID,
            status: "busy",
          },
        ]),
        "desktop",
      ),
    ),
    { kind: "present", hostProcessId: null, sessionId: null, screen: "working" },
  );
  deepEqual(
    DESKTOP.observePresence(input(sessions("session-list", [row({ archived: true })]), "desktop")),
    { kind: "absent", restorable: "archived" },
  );
  deepEqual(DESKTOP.observePresence(input(sessions("session-list", []), "desktop")), {
    kind: "absent",
    restorable: "no",
  });
  // 进程视图与不带来源的观察：空闲的进程会自己退出，没有这一行不说明不在场。
  for (const source of ["process-view", null] as const) {
    deepEqual(DESKTOP.observePresence(input(sessions(source, []), "desktop")), {
      kind: "unknown",
    });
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
    "recover-session": [
      `helper resume ${W} <inspect`,
      "register:relocate <helper-output",
      `helper mark ${W}`,
    ],
    "recover-session-and-continue": [
      `helper resume ${W} <inspect`,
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
      "tool:wakeflow_record_delivery_outcome",
      `helper close ${W}`,
      `helper launch ${W} --wait 60 <inspect`,
      "register:replace <helper-output",
      `helper mark ${W}`,
      "tool:wakeflow_prepare_delivery",
    ],
    "adopt-session": [
      `helper rebind ${W} <inspect`,
      "register:replace <helper-output",
      `helper mark ${W}`,
    ],
    "return-to-session": [`helper resume ${W} --in-place --undo-clear <inspect`],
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

test("桌面的步骤：助手只有 launch，其余是 app 的工具；没有原地重启、也还没有清空之后重新接上的做法（X37），这几个动作没有步骤", () => {
  const launch = [
    `helper launch ${W} <inspect`,
    "register:replace <helper-output",
    "app:set_session_permission_mode(session,permission-mode)",
    "app:set_session_title(session,title)",
  ];
  const expected: Readonly<Record<(typeof WAKEFLOW_WINDOW_ACTIONS)[number], readonly Brief[]>> = {
    "ask-user": ["ask:dialog"],
    "recover-session": ["app:unarchive_session(session)"],
    "recover-session-and-continue": [
      "app:unarchive_session(session)",
      "app:send_message(session,continue-text)",
    ],
    "launch-and-bind": launch,
    "release-claim-and-launch": [
      "register:release-claim <inspect-liveness",
      "tool:wakeflow_record_delivery_outcome",
      ...launch,
      "tool:wakeflow_prepare_delivery",
    ],
    "adopt-session": [],
    "return-to-session": [],
    "restart-in-place": [],
    "wait-for-turn": [],
    continue: ["app:send_message(session,continue-text)"],
    none: [],
  };
  for (const action of WAKEFLOW_WINDOW_ACTIONS) {
    deepEqual(stepsOf(DESKTOP, action, true, "dialog"), expected[action], action);
  }
  deepEqual(stepsOf(DESKTOP, "launch-and-bind", false)[1], "register:register <helper-output");
});
