import { equal } from "node:assert/strict";
import { test } from "node:test";

import {
  classifyDesktopSessions,
  type DesktopSessionListing,
  type DesktopSessionObservation,
} from "../../../src/hosts/claude-code/claude-code-desktop-session-classification.js";

/**
 * 桌面会话分类（第 0 级，纯逻辑；ADR-0025 D3，open-items X17）：会话在侧栏里（未归档）就在场——进程空闲退出
 * （`isRunning: false`，映射为 idle）不再被判不在；按句柄或定位器的桌面 id 匹配，界面建的会话两者不同也能对上。
 * 1.4.10："没有这一行"证明了什么看观察的来源与它是为哪个窗口取的——`list_sessions` 默认只给最近的 20 行、不列
 * 归档的；只有为这个窗口查过（`get_session`）的会话清单能说"不在了"。
 */

const WINDOW = "window_55555555-5555-4555-8555-555555555555";
const OTHER_WINDOW = "window_66666666-6666-4666-8666-666666666666";
const HELPER_SESSION = "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f";
const UI_HANDLE = "1e1e1e1e-1e1e-4e1e-8e1e-1e1e1e1e1e1e";
const UI_DESKTOP_UUID = "2d2d2d2d-2d2d-4d2d-8d2d-2d2d2d2d2d2d";

/** 一行 `list_sessions` 按合同映射：去前缀的 UUID、原样的桌面 id、isRunning → busy、isArchived → archived。 */
function row(
  uuid: string,
  isRunning: boolean,
  isArchived = false,
): Readonly<DesktopSessionObservation> {
  return {
    sessionId: uuid,
    desktopSessionId: `local_${uuid}`,
    status: isRunning ? "busy" : "idle",
    archived: isArchived,
    cwd: "/workspace/Alembic",
    name: "Alembic",
  };
}

const HELPER = {
  windowId: WINDOW,
  sessionId: HELPER_SESSION,
  desktopSessionId: `local_${HELPER_SESSION}`,
};

function listing(
  scope: Omit<DesktopSessionListing, "sessions">,
  ...sessions: Readonly<DesktopSessionObservation>[]
): DesktopSessionListing {
  return { ...scope, sessions };
}

test("会话清单、为这个窗口取的：未归档的行在场（空闲退出也在），只有归档的行是归档了，没有行是不在了", () => {
  const scoped = { source: "session-list" as const, windowId: WINDOW };
  equal(
    classifyDesktopSessions(HELPER, listing(scoped, row(HELPER_SESSION, false))),
    "present-idle",
  );
  equal(
    classifyDesktopSessions(HELPER, listing(scoped, row(HELPER_SESSION, true))),
    "present-busy",
  );
  equal(
    classifyDesktopSessions(HELPER, listing(scoped, row(HELPER_SESSION, false, true))),
    "archived",
  );
  equal(classifyDesktopSessions(HELPER, listing(scoped)), "absent");
  equal(classifyDesktopSessions(HELPER, listing(scoped, row(UI_DESKTOP_UUID, true))), "absent");
});

test("会话清单、没写为谁取的：未归档的行在场，归档的行是归档了，没有行什么也证明不了（默认只列最近的 20 行、不列归档的）", () => {
  const unscoped = { source: "session-list" as const };
  equal(
    classifyDesktopSessions(HELPER, listing(unscoped, row(HELPER_SESSION, true))),
    "present-busy",
  );
  equal(
    classifyDesktopSessions(HELPER, listing(unscoped, row(HELPER_SESSION, false, true))),
    "archived",
  );
  equal(classifyDesktopSessions(HELPER, listing(unscoped)), "not-listed");
  equal(
    classifyDesktopSessions(HELPER, listing(unscoped, row(UI_DESKTOP_UUID, false))),
    "not-listed",
  );
});

test("为别的窗口取的观察不覆盖这个窗口，行在不在都一样；进程视图与不带来源的观察里没有行什么也证明不了，归档的行（只有 app 的清单给得出）照样是归档了", () => {
  for (const source of ["session-list", "process-view", undefined] as const) {
    const other = { windowId: OTHER_WINDOW, ...(source === undefined ? {} : { source }) };
    equal(classifyDesktopSessions(HELPER, listing(other)), "list-for-other-window");
    equal(
      classifyDesktopSessions(HELPER, listing(other, row(HELPER_SESSION, true))),
      "list-for-other-window",
    );
  }
  for (const scope of [
    { source: "process-view" as const },
    { source: "process-view" as const, windowId: WINDOW },
    {},
    { windowId: WINDOW },
  ]) {
    // 助手的 sessions（进程视图）没有桌面 id 与归档位：按句柄匹配，缺省即未归档。
    equal(
      classifyDesktopSessions(
        HELPER,
        listing(scope, { sessionId: HELPER_SESSION, status: "busy" }),
      ),
      "present-busy",
    );
    equal(classifyDesktopSessions(HELPER, listing(scope)), "not-listed");
    equal(
      classifyDesktopSessions(HELPER, listing(scope, row(HELPER_SESSION, false, true))),
      "archived",
    );
  }
});

test("界面建的会话（Controller 自己）句柄与桌面 id 不同：只按定位器的桌面 id 对上；没有定位器的桌面 id 时对不上", () => {
  const scoped = { source: "session-list" as const, windowId: WINDOW };
  const ui = {
    windowId: WINDOW,
    sessionId: UI_HANDLE,
    desktopSessionId: `local_${UI_DESKTOP_UUID}`,
  };
  equal(classifyDesktopSessions(ui, listing(scoped, row(UI_DESKTOP_UUID, false))), "present-idle");
  equal(
    classifyDesktopSessions(
      { ...ui, desktopSessionId: null },
      listing(scoped, row(UI_DESKTOP_UUID, false)),
    ),
    "absent",
  );
  equal(
    classifyDesktopSessions(ui, listing(scoped, row(UI_DESKTOP_UUID, false, true))),
    "archived",
  );
});

test("app 的 state（1.4.12 E3c，决定 16）：未归档的行带 needs_input 是在而等着使用者，哪怕它在跑；别的 state 或没有 state 照旧；归档的行带它也只是归档了（没有量过，等桌面一轮）", () => {
  const scoped = { source: "session-list" as const, windowId: WINDOW };
  const withState = (isRunning: boolean, state: string | null, isArchived = false) => ({
    ...row(HELPER_SESSION, isRunning, isArchived),
    state,
  });
  equal(
    classifyDesktopSessions(HELPER, listing(scoped, withState(true, "needs_input"))),
    "present-needs-input",
  );
  equal(
    classifyDesktopSessions(HELPER, listing(scoped, withState(false, "needs_input"))),
    "present-needs-input",
  );
  equal(
    classifyDesktopSessions(HELPER, listing(scoped, withState(true, "working"))),
    "present-busy",
  );
  equal(classifyDesktopSessions(HELPER, listing(scoped, withState(false, null))), "present-idle");
  equal(
    classifyDesktopSessions(HELPER, listing(scoped, withState(false, "needs_input", true))),
    "archived",
  );
});
