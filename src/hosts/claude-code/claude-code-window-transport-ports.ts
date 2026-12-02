import type { CreationObservation } from "../../contracts/generated/entrypoints/wakeflow-window-host-binding-registration-request.generated.js";
import type { JsonObject } from "../../foundation/data/json-value.js";
import {
  type WakeflowWindowLiveness,
  type WakeflowWindowLivenessInput,
  type WakeflowWindowLocator,
  type WakeflowWindowLocatorCodec,
  type WakeflowWindowPresenceObservation,
  type WakeflowWindowTransportPort,
  wakeflowWindowLivenessWithoutEvidence,
} from "../../workspace/host-runtime/wakeflow-window-transport-port.js";
import {
  classifyDesktopSessions,
  type DesktopSessionObservation,
  matchingDesktopSessions,
} from "./claude-code-desktop-session-classification.js";
import {
  classifyTmuxPanes,
  relatedTmuxPane,
  type TmuxLocator,
  type TmuxPaneExpectation,
  type TmuxPaneListing,
  type TmuxPaneStatus,
} from "./claude-code-tmux-pane-classification.js";
import {
  renderClaudeCodeDesktopWindowSteps,
  renderClaudeCodeTmuxWindowSteps,
} from "./claude-code-window-steps.js";

/**
 * Wakeflow Host / Claude Code：两种窗口传输的端口（open-items L6；ADR-0025 D2、D3）。
 *
 * tmux 传输的定位是 socket、session、window、pane 四元组，存活由 `tmux list-panes` 的行证明；桌面传输的
 * 定位是桌面 app 的会话 id，存活由 app 的会话清单证明。两份端口同形，执行端点切片只调用。两种传输的定位
 * 载荷都交给两份端口：工作区换过传输之后，磁盘上留着的上一种记录仍然读得回，并且对当前传输只算"不是我的
 * 定位"。
 *
 * 别的传输或别的宿主的观察（桌面工作区里的 pane 清单、Claude 窗口上的 Codex 线程状态）在这里什么也证明
 * 不了：端口只认自己那一种。
 */

const TMUX_PROVIDER = "tmux";
const DESKTOP_PROVIDER = "desktop";
const HOST_CONFIG_KEY = "claude-code";
const LOCATOR_TEXT_MAXIMUM_LENGTH = 256;

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, path: string, invalid: (path: string) => never): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > LOCATOR_TEXT_MAXIMUM_LENGTH
  ) {
    invalid(path);
  }
  return value;
}

/** tmux 定位的载荷：四个坐标；默认 socket 记成 null。 */
const tmuxLocatorCodec: Readonly<WakeflowWindowLocatorCodec> = Object.freeze({
  provider: TMUX_PROVIDER,
  parsePayload(value: unknown, invalid: (path: string) => never): Readonly<JsonObject> {
    if (!isRecord(value)) invalid("$locator");
    return Object.freeze({
      socketName:
        value.socketName === null
          ? null
          : text(value.socketName, "$locator.tmux.socketName", invalid),
      sessionName: text(value.sessionName, "$locator.tmux.sessionName", invalid),
      windowId: text(value.windowId, "$locator.tmux.windowId", invalid),
      paneId: text(value.paneId, "$locator.tmux.paneId", invalid),
    });
  },
  identitySeed(payload: Readonly<JsonObject>) {
    return Object.freeze({
      namespace: "wakeflow-window-locator",
      parts: Object.freeze([
        typeof payload.socketName === "string" ? payload.socketName : "",
        String(payload.sessionName),
        String(payload.windowId),
        String(payload.paneId),
      ]),
    });
  },
});

/** 桌面定位的载荷：桌面会话 id（`local_<uuid>`），由 Agent 的观察显式给出，不从句柄派生。 */
const desktopLocatorCodec: Readonly<WakeflowWindowLocatorCodec> = Object.freeze({
  provider: DESKTOP_PROVIDER,
  parsePayload(value: unknown, invalid: (path: string) => never): Readonly<JsonObject> {
    if (!isRecord(value)) invalid("$locator");
    return Object.freeze({
      sessionId: text(value.sessionId, "$locator.desktop.sessionId", invalid),
    });
  },
  identitySeed(payload: Readonly<JsonObject>) {
    return Object.freeze({
      namespace: "wakeflow-window-locator-desktop",
      parts: Object.freeze([String(payload.sessionId)]),
    });
  },
});

const CLAUDE_CODE_LOCATOR_CODECS = Object.freeze([tmuxLocatorCodec, desktopLocatorCodec]);

/** 一条 tmux 定位记录变成 pane 分类器要的形状。 */
function toTmuxLocator(locator: Readonly<WakeflowWindowLocator>): TmuxLocator {
  const payload = locator.payload;
  return Object.freeze({
    socketName: typeof payload.socketName === "string" ? payload.socketName : null,
    sessionName: String(payload.sessionName),
    windowId: String(payload.windowId),
    paneId: String(payload.paneId),
    identity: Object.freeze({
      programId: locator.programId,
      hostId: locator.hostId,
      windowId: locator.windowId,
      bindingId: locator.bindingId,
      locatorId: locator.locatorId,
    }),
  });
}

/** 配置里的 tmux socket（`hosts.claude-code.tmux.socketName`）；没有声明即默认 socket，记成 null。 */
function configuredTmuxSocketName(hosts: unknown): string | null {
  if (!isRecord(hosts)) return null;
  const host = hosts[HOST_CONFIG_KEY];
  if (!isRecord(host) || !isRecord(host.tmux)) return null;
  return typeof host.tmux.socketName === "string" ? host.tmux.socketName : null;
}

/** 这一个窗口对清单的期待：在判断的窗口、当前绑定、配置的 socket。 */
function tmuxExpectation(
  input: Readonly<WakeflowWindowLivenessInput>,
  binding: Readonly<{ readonly bindingId: string }>,
): TmuxPaneExpectation {
  return {
    windowId: input.windowId,
    bindingId: binding.bindingId,
    socketName: configuredTmuxSocketName(input.hosts),
  };
}

function classifyTmuxLiveness(
  input: Readonly<WakeflowWindowLivenessInput>,
): Readonly<WakeflowWindowLiveness> {
  const { binding, locator, observation } = input;
  if (observation.kind !== "tmux-panes") return wakeflowWindowLivenessWithoutEvidence(observation);
  if (locator === null || binding === null || locator.provider !== TMUX_PROVIDER) {
    return wakeflowWindowLivenessWithoutEvidence(observation);
  }
  const status = classifyTmuxPanes(
    toTmuxLocator(locator),
    tmuxExpectation(input, binding),
    observation as TmuxPaneListing,
  );
  // pane 没了或已死是确定不在；只有 live 是确定还在；其余状态说明对不上，什么也证明不了——为别的窗口取的清单与
  // 截过的清单里缺了这一行（1.4.10）也在其中：释放认领与退役在不全的清单上不放行。
  const presence =
    status === "live"
      ? "alive"
      : status === "missing" || status === "pane-dead"
        ? "absent"
        : "unknown";
  return Object.freeze({ kind: "tmux-panes" as const, status, presence });
}

function classifyDesktopLiveness(
  input: Readonly<WakeflowWindowLivenessInput>,
): Readonly<WakeflowWindowLiveness> {
  const { binding, locator, observation } = input;
  if (observation.kind !== "desktop-sessions") {
    return wakeflowWindowLivenessWithoutEvidence(observation);
  }
  if (locator === null || binding === null || locator.provider !== DESKTOP_PROVIDER) {
    return wakeflowWindowLivenessWithoutEvidence(observation);
  }
  // 句柄是 Claude 会话 id，定位器里是桌面 id；`list_sessions` 的行按两者之一匹配（ADR-0025 D3，X17）。
  const status = classifyDesktopSessions(
    { sessionId: binding.handleValue, desktopSessionId: String(locator.payload.sessionId) },
    observation.sessions as readonly DesktopSessionObservation[],
  );
  return Object.freeze({
    kind: "desktop-sessions" as const,
    status,
    presence: status === "absent" ? ("absent" as const) : ("alive" as const),
  });
}

const UNOBSERVABLE: Readonly<WakeflowWindowPresenceObservation> = Object.freeze({
  kind: "unobservable",
});
const UNKNOWN_PRESENCE: Readonly<WakeflowWindowPresenceObservation> = Object.freeze({
  kind: "unknown",
});

/** 分类说观察没有覆盖这个窗口：定位属于别的绑定代际、别的 socket，或清单是为别的窗口取的。 */
const NOT_COVERING_STATUSES: readonly TmuxPaneStatus[] = Object.freeze([
  "binding-mismatch",
  "host-context-drift",
  "list-for-other-window",
]);

/**
 * tmux 窗格清单对窗口判断说了什么（1.4.10）：活着的窗格在场，带窗格里 claude 的进程号与屏幕类别（没写就是 null
 * 与 unknown）；窗格没了或已死是不在场，会话对话过才能在新窗格里恢复；截过的清单缺了这一行（分类的
 * missing-from-truncated-list）什么也证明不了；定位属于别的绑定代际或别的 socket、清单是为别的窗口取的、观察不是
 * 窗格清单、没有定位可对照，都是没有覆盖这个窗口；其余对不上的状态什么也证明不了。
 */
function observeTmuxPresence(
  input: Readonly<WakeflowWindowLivenessInput>,
): Readonly<WakeflowWindowPresenceObservation> {
  const { binding, locator, observation } = input;
  if (observation.kind !== "tmux-panes" || binding === null) return UNOBSERVABLE;
  if (locator === null || locator.provider !== TMUX_PROVIDER) return UNOBSERVABLE;
  const tmuxLocator = toTmuxLocator(locator);
  const listing = observation as TmuxPaneListing;
  const status = classifyTmuxPanes(tmuxLocator, tmuxExpectation(input, binding), listing);
  if (NOT_COVERING_STATUSES.includes(status)) return UNOBSERVABLE;
  if (status === "missing" || status === "pane-dead") {
    return Object.freeze({ kind: "absent", restorable: "if-conversed" });
  }
  if (status !== "live") return UNKNOWN_PRESENCE;
  const pane = relatedTmuxPane(tmuxLocator, listing.panes);
  return Object.freeze({
    kind: "present",
    hostProcessId: pane?.pid ?? null,
    sessionId: null,
    screen: pane?.screen ?? "unknown",
  });
}

/**
 * 桌面会话清单对窗口判断说了什么（1.4.10；挑错 F2）：清单里未归档的行即在场（忙为 working、空闲为 idle；行的会话
 * 就是句柄时认出会话，按桌面 id 对上的说不出里面跑的是哪个会话）。只有 app 的会话清单（`source: session-list`）
 * 能说不在场：只剩归档的行是归档了（可以恢复），没有行是不在清单里（删除了，不能恢复）。助手的进程视图与不带来源的
 * 观察里没有这一行什么也证明不了——空闲的会话进程会自己退出，会话还在侧栏里。
 */
function observeDesktopPresence(
  input: Readonly<WakeflowWindowLivenessInput>,
): Readonly<WakeflowWindowPresenceObservation> {
  const { binding, locator, observation } = input;
  if (observation.kind !== "desktop-sessions" || binding === null) return UNOBSERVABLE;
  if (locator === null || locator.provider !== DESKTOP_PROVIDER) return UNOBSERVABLE;
  const rows = matchingDesktopSessions(
    { sessionId: binding.handleValue, desktopSessionId: String(locator.payload.sessionId) },
    observation.sessions as readonly DesktopSessionObservation[],
  );
  const live = rows.filter((row) => row.archived !== true);
  if (live.length > 0) {
    return Object.freeze({
      kind: "present",
      hostProcessId: null,
      sessionId: live.some((row) => row.sessionId === binding.handleValue)
        ? binding.handleValue
        : null,
      screen: live.some((row) => row.status === "busy") ? "working" : "idle",
    });
  }
  if (observation.source !== "session-list") return UNKNOWN_PRESENCE;
  return Object.freeze({ kind: "absent", restorable: rows.length > 0 ? "archived" : "no" });
}

/**
 * 一条定位记录里的桌面会话 id；记录属于另一种传输时为 null。许可与回调的 hostAction 用它给出接收窗口与
 * Controller 窗口的桌面会话（open-items X15、X29）。
 */
function desktopSessionIdOf(locator: Readonly<WakeflowWindowLocator>): string | null {
  if (locator.provider !== DESKTOP_PROVIDER) return null;
  const sessionId = locator.payload.sessionId;
  return typeof sessionId === "string" ? sessionId : null;
}

/** tmux 传输：创建观察必须带 tmux 坐标，不能带桌面会话；同一会话换 pane 可以 relocate。 */
export const claudeCodeTmuxWindowTransportPort: Readonly<WakeflowWindowTransportPort> =
  Object.freeze({
    provider: TMUX_PROVIDER,
    hasLocator: true,
    relocation: "supported" as const,
    locatorCodecs: CLAUDE_CODE_LOCATOR_CODECS,
    admitCreationLocator(observation: Readonly<CreationObservation>) {
      if (observation.desktop !== undefined) {
        return Object.freeze({
          reason: "locator-kind-mismatch",
          path: "$request.observation.desktop",
        });
      }
      if (observation.tmux === undefined) {
        return Object.freeze({
          reason: "tmux-coordinates-required",
          path: "$request.observation.tmux",
        });
      }
      return null;
    },
    locatorOf(observation: Readonly<CreationObservation>) {
      if (observation.tmux === undefined) return null;
      return Object.freeze({
        provider: TMUX_PROVIDER,
        payload: Object.freeze({
          socketName: observation.tmux.socketName,
          sessionName: observation.tmux.sessionName,
          windowId: observation.tmux.windowId,
          paneId: observation.tmux.paneId,
        }),
      });
    },
    classifyLiveness: classifyTmuxLiveness,
    observePresence: observeTmuxPresence,
    renderSteps: renderClaudeCodeTmuxWindowSteps,
    // tmux 的定位是 pane 坐标，没有会话 id 可给。
    sessionIdOf: () => null,
  });

/**
 * 桌面会话传输：创建观察必须带桌面会话 id，不能带 tmux 坐标；会话发消息即续，没有可换的位置，所以
 * relocate 不成立。
 */
export const claudeCodeDesktopWindowTransportPort: Readonly<WakeflowWindowTransportPort> =
  Object.freeze({
    provider: DESKTOP_PROVIDER,
    hasLocator: true,
    relocation: "not-applicable" as const,
    locatorCodecs: CLAUDE_CODE_LOCATOR_CODECS,
    admitCreationLocator(observation: Readonly<CreationObservation>) {
      if (observation.tmux !== undefined) {
        return Object.freeze({
          reason: "locator-kind-mismatch",
          path: "$request.observation.tmux",
        });
      }
      if (observation.desktop === undefined) {
        return Object.freeze({
          reason: "desktop-session-required",
          path: "$request.observation.desktop",
        });
      }
      return null;
    },
    locatorOf(observation: Readonly<CreationObservation>) {
      if (observation.desktop === undefined) return null;
      return Object.freeze({
        provider: DESKTOP_PROVIDER,
        payload: Object.freeze({ sessionId: observation.desktop.sessionId }),
      });
    },
    classifyLiveness: classifyDesktopLiveness,
    observePresence: observeDesktopPresence,
    renderSteps: renderClaudeCodeDesktopWindowSteps,
    sessionIdOf: desktopSessionIdOf,
  });
