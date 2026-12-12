/**
 * Wakeflow Host / Claude Code：桌面会话观察的分类器（ADR-0025 D3，open-items X17；open-items L6 起住在宿主层）。
 *
 * 输入是 Agent 交回的会话行，输出是封闭的状态词汇。行有两种来源：桌面自己的会话清单（`source: session-list`——
 * `list_sessions` 或按桌面 id 查一个会话的 `get_session`），与助手 `sessions` 的进程视图（`source: process-view`，
 * `claude agents --json` 只列进程活着的会话，空闲退出的会话不在其中，L18）。
 *
 * 匹配：行的 `sessionId`（去掉 `local_` 前缀的会话 UUID）等于绑定句柄，或行的 `desktopSessionId` 等于定位器
 * 记下的桌面 id——界面建的会话（Controller 自己）两者不同，只能按桌面 id 对上。
 *
 * "没有这一行"证明了什么（1.4.10，只在这里定）：`list_sessions` 默认只给最近的 20 行、不列归档的，所以默认的清单里
 * 没有这一行什么也证明不了，与截过的窗格清单同一类问题。为一个窗口取的观察（Controller 按桌面 id 查那一个会话，
 * 写下那一行，查无此会话时一行不写）带上那个窗口的 `windowId`：
 *
 * - 为别的窗口取的：不覆盖这个窗口（list-for-other-window）。
 * - 有未归档的行：在（present-busy / present-idle），任何来源都一样；行带 app 的 `state: needs_input` 时是在而等着
 *   使用者（present-needs-input，1.4.12 E3c，决定 16：会话停在权限卡片或侧边聊天的提问上，`isRunning` 可能仍是真）。
 * - 只有归档的行：归档了（archived，可以恢复）。归档位只有 app 的会话清单给，行本身就是证据，所以与来源无关。
 * - 会话清单、为这个窗口取的，一行也没有：不在了（absent，删除了，不能恢复）。
 * - 会话清单、没写为谁取的，一行也没有：什么也证明不了（not-listed）。
 * - 进程视图或不带来源，一行也没有：什么也证明不了（not-listed）。
 *
 * 存活结论（释放认领与退役的门）与窗口判断的在场都经这一个分类，所以"这份观察覆盖不覆盖这个窗口"只有一个答案。
 * 与 tmux pane 分类器同形：纯函数，不读文件、不执行 claude，Agent 不判存活。
 */

const DESKTOP_SESSION_STATUSES = Object.freeze([
  "list-for-other-window",
  "present-busy",
  "present-idle",
  "present-needs-input",
  "archived",
  "absent",
  "not-listed",
] as const);

export type DesktopSessionStatus = (typeof DESKTOP_SESSION_STATUSES)[number];

/**
 * 一行会话观察。`status` 由 Agent 按清单原样映射：`list_sessions` 的 `isRunning: true` 是 `busy`、否则 `idle`；
 * `archived` 是它的 `isArchived`；`state` 是 `get_session` 报的侧栏标记（`needs_input`、`working`、`idle` 等，app
 * 说不出时不报），分类只认 `needs_input`。cwd、name 与 pid 只是随行信息，分类不读它们。
 */
export interface DesktopSessionObservation {
  readonly sessionId: string;
  readonly desktopSessionId?: string | null;
  readonly status: "busy" | "idle";
  readonly archived?: boolean;
  readonly state?: string | null;
  readonly cwd?: string | null;
  readonly name?: string | null;
  readonly pid?: number | null;
}

/** 一份会话观察（登记合同里的 `desktop-sessions`）：行、来源与为哪个窗口取的。 */
export interface DesktopSessionListing {
  readonly sessions: readonly DesktopSessionObservation[];
  readonly source?: "session-list" | "process-view";
  readonly windowId?: string;
}

/** 这一个窗口对观察的期待：在判断的窗口、句柄（Claude 会话 id）与定位器里的桌面 id（`local_…`，没有为 null）。 */
export interface DesktopSessionExpectation {
  readonly windowId: string;
  readonly sessionId: string;
  readonly desktopSessionId: string | null;
}

function matches(
  expectation: Readonly<DesktopSessionExpectation>,
  session: Readonly<DesktopSessionObservation>,
): boolean {
  if (session.sessionId === expectation.sessionId) return true;
  return (
    expectation.desktopSessionId !== null &&
    typeof session.desktopSessionId === "string" &&
    session.desktopSessionId === expectation.desktopSessionId
  );
}

/**
 * 没有未归档的行时，这份观察说明了什么（见模块说明的后三条）。归档的行本身就是 app 会话清单给的证据（进程视图从不
 * 带归档位），所以它在哪种观察里都是归档了；只有"一行也没有"要看来源与为谁取的。
 */
function withoutLiveRow(
  listing: Readonly<DesktopSessionListing>,
  archived: boolean,
): DesktopSessionStatus {
  if (archived) return "archived";
  if (listing.source !== "session-list") return "not-listed";
  return listing.windowId === undefined ? "not-listed" : "absent";
}

/**
 * 按固定顺序分类；同一会话出现多行时只要有一行等着使用者就是 present-needs-input，否则只要有一行 busy 就是
 * present-busy。
 */
export function classifyDesktopSessions(
  expectation: Readonly<DesktopSessionExpectation>,
  listing: Readonly<DesktopSessionListing>,
): DesktopSessionStatus {
  if (listing.windowId !== undefined && listing.windowId !== expectation.windowId) {
    return "list-for-other-window";
  }
  const rows = listing.sessions.filter((session) => matches(expectation, session));
  const live = rows.filter((session) => session.archived !== true);
  if (live.length === 0) return withoutLiveRow(listing, rows.length > 0);
  if (live.some((session) => session.state === "needs_input")) return "present-needs-input";
  return live.some((session) => session.status === "busy") ? "present-busy" : "present-idle";
}
