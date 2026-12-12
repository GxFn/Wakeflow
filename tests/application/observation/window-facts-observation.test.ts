import { deepEqual } from "node:assert/strict";
import { test } from "node:test";

import {
  assembleWindowFacts,
  type WindowFactsSource,
  type WindowTransportFacts,
} from "../../../src/application/observation/window-facts.js";
import {
  judgeWindow,
  WINDOW_STALL_QUIET_MILLISECONDS,
} from "../../../src/application/observation/window-judgment.js";
import {
  createWindowSessionFactsBuilder,
  type WindowSessionRecordFacts,
} from "../../../src/application/observation/window-session-facts.js";
import type { HostHookEvent } from "../../../src/kernel/hook-observations.js";
import type { WakeflowWindowPresenceObservation } from "../../../src/workspace/host-runtime/wakeflow-window-transport-port.js";

/**
 * 级别 0（纯逻辑）：窗口判断里要观察才成立的那几行（1.4.10 批 2）。汇集把窗口传输端口分类好的观察换成判断的在场：
 * 窗格里 claude 的进程号查出进程现在跑的会话（是绑定的会话、是清空之后的接续、还是 `/resume` 换进来的），屏幕类别
 * 决定"等着使用者"与"先确认空闲"，不在场时会话还留不留决定找回来还是重开；观察说不出时退回记录，观察不了时不猜。
 * 手里有认领、投递落地后静够了、其间没有外来提示的绑定会话被让它继续；Controller 看的是自己的窗口时原地重启不等。
 */

const TMUX: Readonly<WindowTransportFacts> = Object.freeze({
  clearedSessionRebind: "helper-observation",
  clearedSessionReturn: "helper",
  sessionEndMeansGone: true,
  restartInPlace: "helper",
  windowLaunch: "helper",
  windowClose: "helper",
});
const BOUND = "aaaaaaaa-1111-4111-8111-111111111111";
const SUCCESSOR = "bbbbbbbb-2222-4222-8222-222222222222";
const OTHER = "cccccccc-3333-4333-8333-333333333333";
const PROCESS = 4242;

let sequence = 0;

function record(
  sessionId: string,
  event: HostHookEvent,
  second: number,
  extra: Partial<
    Pick<WindowSessionRecordFacts, "startSource" | "endReason" | "hostProcessId">
  > = {},
): WindowSessionRecordFacts {
  sequence += 1;
  return {
    sessionId,
    event,
    recordedAt: new Date(Date.UTC(2026, 11, 1, 9, 0, second)).toISOString(),
    recordId: `00000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`,
    startSource: extra.startSource ?? null,
    endReason: extra.endReason ?? null,
    hostProcessId: extra.hostProcessId ?? null,
    artifactManifestDigest: null,
    artifactVersion: null,
  };
}

const STARTED = record(BOUND, "session-start", 0, {
  startSource: "startup",
  hostProcessId: PROCESS,
});
const PROMPTED = record(BOUND, "user-prompt-submit", 5);

function verdictOf(
  records: readonly WindowSessionRecordFacts[],
  observation: Readonly<WakeflowWindowPresenceObservation> | null,
  overrides: Partial<WindowFactsSource> = {},
): readonly [string, string, string | null] {
  const builder = createWindowSessionFactsBuilder(64);
  for (const entry of records) builder.add(entry);
  const verdict = judgeWindow(
    assembleWindowFacts({
      binding: { sessionId: BOUND },
      boundSessionIds: new Set([BOUND]),
      sessions: builder.build(),
      stale: false,
      checkout: { checkout: "not-applicable", checkoutBranch: "unknown" },
      claimHeld: false,
      delivery: null,
      earlierBindingDelivery: false,
      observation,
      self: false,
      transport: TMUX,
      ...overrides,
    }),
  );
  return [verdict.condition, verdict.action, verdict.reason];
}

function pane(
  screen: "idle" | "working" | "dialog" | "menu" | "input-not-empty" | "unknown",
  hostProcessId: number | null = PROCESS,
): Readonly<WakeflowWindowPresenceObservation> {
  return { kind: "present", hostProcessId, sessionId: null, screen };
}

const STALLED = Object.freeze({
  landing: Object.freeze({ recordId: "landing", recordedAt: "2026-12-01T09:00:05.000Z" }),
  resultImported: false,
  outsidePromptsSinceLanding: 0,
  nudgesSinceLanding: 0,
  quietMilliseconds: WINDOW_STALL_QUIET_MILLISECONDS,
});

test("观察不了（读不出或没有覆盖这个窗口）：请使用者，压过记录说的一切", () => {
  const ended = record(BOUND, "session-end", 20, { hostProcessId: PROCESS });
  deepEqual(verdictOf([STARTED, PROMPTED, ended], { kind: "unobservable" }, { stale: true }), [
    "unobservable",
    "ask-user",
    "observation-unavailable",
  ]);
});

test("在场、窗格的进程跑的就是绑定的会话、空闲，手里有认领且投递落地后静够了：让它继续；屏幕说不出或在忙时不推", () => {
  const holding = { claimHeld: true, delivery: STALLED };
  deepEqual(verdictOf([STARTED, PROMPTED], pane("idle"), holding), ["stalled", "continue", null]);
  deepEqual(verdictOf([STARTED, PROMPTED], pane("working"), holding), ["nominal", "none", null]);
  deepEqual(verdictOf([STARTED, PROMPTED], pane("unknown"), holding), ["nominal", "none", null]);
  // 没带进程号：观察说不出窗格里跑的是哪个会话，由记录说了算（1.4.10 批 4；桌面的会话清单一向如此）。记录没有
  // 清空也没有换会话，就是绑定的那个：推。tmux 助手只对认出 claude 进程的窗格写屏幕类别，空闲而没有进程号的行它
  // 不会写出来。
  deepEqual(verdictOf([STARTED, PROMPTED], pane("idle", null), holding), [
    "stalled",
    "continue",
    null,
  ]);
  // 记录说它被清空了：前面的行先成立，不推。
  const cleared = [
    STARTED,
    PROMPTED,
    record(BOUND, "session-end", 20, { endReason: "clear", hostProcessId: PROCESS }),
    record(SUCCESSOR, "session-start", 21, { startSource: "clear", hostProcessId: PROCESS }),
  ];
  deepEqual(verdictOf(cleared, pane("idle", null), holding).slice(0, 2), [
    "cleared",
    "return-to-session",
  ]);
});

test("屏幕上是对话框、菜单或输入框里有字：请使用者，说明是哪一种", () => {
  for (const screen of ["dialog", "menu", "input-not-empty"] as const) {
    deepEqual(verdictOf([STARTED, PROMPTED], pane(screen)), ["awaiting-user", "ask-user", screen]);
  }
});

test("窗格的进程现在跑的是清空之后的接续：认下它；跑的是 /resume 换进来的、没有绑定的会话：请使用者", () => {
  const cleared = [
    STARTED,
    PROMPTED,
    record(BOUND, "session-end", 20, { endReason: "clear", hostProcessId: PROCESS }),
    record(SUCCESSOR, "session-start", 21, { startSource: "clear", hostProcessId: PROCESS }),
  ];
  deepEqual(verdictOf(cleared, pane("idle")), ["cleared", "adopt-session", null]);
  const switched = [
    STARTED,
    PROMPTED,
    record(OTHER, "session-start", 30, { startSource: "resume", hostProcessId: PROCESS }),
  ];
  deepEqual(verdictOf(switched, pane("idle")), ["switched", "ask-user", "session-switched"]);
  // 记录说换过，窗格的进程跑回了绑定的会话：两样都不成立。
  const back = [
    ...switched,
    record(BOUND, "session-start", 40, { startSource: "resume", hostProcessId: PROCESS }),
  ];
  deepEqual(verdictOf(back, pane("idle")), ["nominal", "none", null]);
});

test("版本旧了：先确认空闲——在忙的窗口等这一轮结束；Controller 看的是自己的窗口时不等", () => {
  deepEqual(verdictOf([STARTED, PROMPTED], pane("working"), { stale: true }), [
    "stale",
    "wait-for-turn",
    null,
  ]);
  deepEqual(verdictOf([STARTED, PROMPTED], pane("working"), { stale: true, self: true }), [
    "stale",
    "restart-in-place",
    null,
  ]);
});

test("不在场：窗格没了的会话对话过才能恢复；归档的会话总能恢复；不在清单的不能", () => {
  const ifConversed = { kind: "absent", restorable: "if-conversed" } as const;
  deepEqual(verdictOf([STARTED, PROMPTED], ifConversed), [
    "absent-resumable",
    "recover-session",
    null,
  ]);
  deepEqual(verdictOf([STARTED], ifConversed), ["absent-not-resumable", "launch-and-bind", null]);
  deepEqual(verdictOf([STARTED], { kind: "absent", restorable: "archived" }), [
    "absent-resumable",
    "recover-session",
    null,
  ]);
  deepEqual(verdictOf([STARTED, PROMPTED], { kind: "absent", restorable: "no" }), [
    "absent-not-resumable",
    "launch-and-bind",
    null,
  ]);
});

test("观察说不出：退回记录（tmux 上绑定会话以清空以外的方式结束即不在场）", () => {
  const ended = record(BOUND, "session-end", 20, { hostProcessId: PROCESS });
  deepEqual(verdictOf([STARTED, PROMPTED, ended], { kind: "unknown" }), [
    "absent-resumable",
    "recover-session",
    null,
  ]);
});
