import { deepEqual, equal } from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import {
  assembleWindowFacts,
  NO_WINDOW_TRANSPORT_FACTS,
  type WindowFactsSource,
  type WindowTransportFacts,
  windowCheckoutFacts,
  windowGoneByRecords,
} from "../../../src/application/observation/window-facts.js";
import {
  WAKEFLOW_WINDOW_ACTIONS,
  WAKEFLOW_WINDOW_ASK_REASONS,
} from "../../../src/contracts/vocabulary/wakeflow-window-judgment.js";
import {
  judgeWindow,
  WINDOW_CONDITIONS,
  WINDOW_JUDGMENT_TABLE,
  WINDOW_NUDGE_LIMIT,
  WINDOW_STALL_QUIET_MILLISECONDS,
  type WindowFacts,
  type WindowPresence,
} from "../../../src/application/observation/window-judgment.js";
import {
  createWindowSessionFactsBuilder,
  type WindowSessionRecordFacts,
} from "../../../src/application/observation/window-session-facts.js";
import { CLAUDE_CODE_HOST } from "../../../src/hosts/claude-code/claude-code-host.js";
import { CODEX_HOST } from "../../../src/hosts/codex/codex-host.js";
import type { HostHookEvent } from "../../../src/kernel/hook-observations.js";

/**
 * 级别 0（纯逻辑）：窗口判断（1.4.10 设计 4.2）。判断是一张表加一个求值：每一行在有、没有认领时的动作；能同时
 * 成立的几行之间的先后（不在场与版本旧了、检出没了与不在场、被清空与版本旧了，等等）；没有观察（在场说不定）时
 * 要观察的行不成立。汇集把记录与传输的事实压成判断的输入：tmux 上结束记录说明不在场，桌面与 Codex 上不说明；
 * 清空与换会话只在能凭进程认出会话的传输上成立。传输的事实取自宿主值，Codex 的三条把新动作全部关掉。
 */

const TMUX: Readonly<WindowTransportFacts> = Object.freeze({
  clearedSessionRebind: "helper-observation",
  clearedSessionReturn: "helper",
  sessionEndMeansGone: true,
  restartInPlace: "helper",
  windowLaunch: "helper",
  windowClose: "helper",
});

/** 一个已登记、在场说不定、什么都正常的 tmux 窗口；每个用例只改它要的那几项。 */
const NOMINAL: Readonly<WindowFacts> = Object.freeze<WindowFacts>({
  binding: "registered",
  boundSessionId: "session-a",
  self: false,
  presence: { kind: "unknown" },
  cleared: false,
  switched: false,
  conversed: true,
  hostAwaitingUser: false,
  stale: false,
  checkout: "not-applicable",
  checkoutBranch: "unknown",
  claimHeld: false,
  delivery: null,
  earlierBindingDelivery: false,
  transport: {
    restartInPlace: "helper",
    windowLaunch: "helper",
    windowClose: "helper",
    clearedSessionReturn: "helper",
  },
});

/**
 * 桌面的四条判断事实（宿主下一条消息换代、助手开窗口、归档要使用者同意、没有量过回到被清空的对话的办法）。
 */
const DESKTOP_JUDGMENT_TRANSPORT = Object.freeze({
  restartInPlace: "host-next-message",
  windowLaunch: "helper",
  windowClose: "user-agreement",
  clearedSessionReturn: "none",
} as const);

/** Codex 的四条：全部关掉。 */
const CODEX_JUDGMENT_TRANSPORT = Object.freeze({
  restartInPlace: "none",
  windowLaunch: "host-tool",
  windowClose: "user-agreement",
  clearedSessionReturn: "none",
} as const);

function facts(overrides: Partial<WindowFacts>): Readonly<WindowFacts> {
  return { ...NOMINAL, ...overrides };
}

function verdict(overrides: Partial<WindowFacts>): readonly [string, string, string | null] {
  const result = judgeWindow(facts(overrides));
  return [result.condition, result.action, result.reason];
}

const ABSENT_RESUMABLE: WindowPresence = { kind: "absent", resumable: true };
const ABSENT_GONE: WindowPresence = { kind: "absent", resumable: false };

function present(screen: "idle" | "working" | "dialog" | "menu" | "input-not-empty") {
  return { kind: "present", sessionId: "session-a", screen } as const;
}

const STALLED_DELIVERY = Object.freeze({
  landing: Object.freeze({ recordId: "landing-record", recordedAt: "2026-12-01T09:10:00.000Z" }),
  resultImported: false,
  outsidePromptsSinceLanding: 0,
  nudgesSinceLanding: 0,
  quietMilliseconds: WINDOW_STALL_QUIET_MILLISECONDS,
});
/** 准备好、还没落地的投递（读得出）。 */
const NOT_LANDED = Object.freeze({ ...STALLED_DELIVERY, landing: null });

test("表的每一行：状况与没有认领、手里有认领时的动作（设计 4.2 的十行，加没有登记的那一行）", () => {
  const rows: readonly [
    string,
    Partial<WindowFacts>,
    readonly [string, string, string | null],
    readonly [string, string, string | null],
  ][] = [
    [
      "0 unregistered",
      { binding: "unregistered", boundSessionId: null },
      ["unregistered", "launch-and-bind", null],
      ["unregistered", "release-claim-and-launch", null],
    ],
    [
      "1 bindings unreadable",
      { binding: "unobserved", boundSessionId: null },
      ["unobservable", "ask-user", "observation-unavailable"],
      ["unobservable", "ask-user", "observation-unavailable"],
    ],
    [
      "1 host observation unreadable",
      { presence: { kind: "unobservable" } },
      ["unobservable", "ask-user", "observation-unavailable"],
      ["unobservable", "ask-user", "observation-unavailable"],
    ],
    // 手里的投递没落地（这里没有投递事实）：只把会话找回来，不带继续的那一句（1.4.12 E3b）。
    [
      "2 absent, resumable",
      { presence: ABSENT_RESUMABLE },
      ["absent-resumable", "recover-session", null],
      ["absent-resumable", "recover-session", null],
    ],
    [
      "2 absent, resumable, holding a landed delivery",
      { presence: ABSENT_RESUMABLE, delivery: STALLED_DELIVERY },
      ["absent-resumable", "recover-session", null],
      ["absent-resumable", "recover-session-and-continue", null],
    ],
    [
      "3 absent, not resumable",
      { presence: ABSENT_GONE },
      ["absent-not-resumable", "launch-and-bind", null],
      ["absent-not-resumable", "release-claim-and-launch", null],
    ],
    // 手里有认领时先看投递（1.4.12 E3b）：读不出或落地了请使用者，没落地先记结局再重开。
    [
      "4 checkout missing, branch gone",
      { checkout: "missing", checkoutBranch: "absent" },
      ["checkout-missing", "launch-and-bind", null],
      ["checkout-missing", "ask-user", "checkout-missing-holding-work"],
    ],
    [
      "4 checkout missing, branch gone, holding a landed delivery",
      { checkout: "missing", checkoutBranch: "absent", delivery: STALLED_DELIVERY },
      ["checkout-missing", "launch-and-bind", null],
      ["checkout-missing", "ask-user", "checkout-missing-holding-work"],
    ],
    [
      "4 checkout missing, branch gone, holding a delivery that has not landed",
      { checkout: "missing", checkoutBranch: "absent", delivery: NOT_LANDED },
      ["checkout-missing", "launch-and-bind", null],
      ["checkout-missing", "withdraw-delivery-and-launch", null],
    ],
    [
      "4 checkout missing, branch still there",
      { checkout: "missing", checkoutBranch: "present" },
      ["checkout-missing", "ask-user", "checkout-branch-exists"],
      ["checkout-missing", "ask-user", "checkout-branch-exists"],
    ],
    // 助手关不掉还在的窗口（桌面归档要使用者同意）：先请使用者同意关掉；持有落地了的活照旧（1.4.12 E3c，决定 4）。
    [
      "4 checkout missing, branch gone, the window is closed only with the user's agreement",
      { checkout: "missing", checkoutBranch: "absent", transport: DESKTOP_JUDGMENT_TRANSPORT },
      ["checkout-missing", "ask-user", "checkout-missing-window-open"],
      ["checkout-missing", "ask-user", "checkout-missing-holding-work"],
    ],
    [
      "4 checkout missing, branch gone, not landed, the window is closed only with the user's agreement",
      {
        checkout: "missing",
        checkoutBranch: "absent",
        delivery: NOT_LANDED,
        transport: DESKTOP_JUDGMENT_TRANSPORT,
      },
      ["checkout-missing", "ask-user", "checkout-missing-window-open"],
      ["checkout-missing", "ask-user", "checkout-missing-window-open"],
    ],
    [
      "4 checkout missing, branch still there, the window is closed only with the user's agreement",
      { checkout: "missing", checkoutBranch: "present", transport: DESKTOP_JUDGMENT_TRANSPORT },
      ["checkout-missing", "ask-user", "checkout-branch-exists"],
      ["checkout-missing", "ask-user", "checkout-branch-exists"],
    ],
    [
      "5 cleared",
      { cleared: true },
      ["cleared", "adopt-session", null],
      ["cleared", "return-to-session-quietly", null],
    ],
    [
      "5 cleared, holding a landed delivery",
      { cleared: true, delivery: STALLED_DELIVERY },
      ["cleared", "adopt-session", null],
      ["cleared", "return-to-session", null],
    ],
    [
      "5 cleared, on a transport with no measured way back to the bound conversation",
      { cleared: true, transport: DESKTOP_JUDGMENT_TRANSPORT },
      ["cleared", "adopt-session", null],
      ["cleared", "ask-user", "cleared-holding-work"],
    ],
    [
      "6 switched by /resume",
      { switched: true },
      ["switched", "ask-user", "session-switched"],
      ["switched", "ask-user", "session-switched"],
    ],
    // 认领没有已落地的投递（这里没有投递事实）：手里的认领不是窗口在做的活，与没有认领一样（1.4.11）。
    [
      "7 stale, restarted by the helper",
      { stale: true },
      ["stale", "restart-in-place", null],
      ["stale", "restart-in-place", null],
    ],
    // 宿主下一条消息自己换代、手里没有在做的活：这一行不成立，与不过期的同一个窗口一样（1.4.12 E3b）。
    [
      "7 stale, the host restarts on the next message",
      { stale: true, transport: DESKTOP_JUDGMENT_TRANSPORT },
      ["nominal", "none", null],
      ["nominal", "none", null],
    ],
    [
      "7 stale, holding delivered work, restarted by the helper",
      { stale: true, delivery: STALLED_DELIVERY },
      ["stale", "restart-in-place", null],
      ["stale", "return-to-session", null],
    ],
    [
      "7 stale, holding delivered work, the host restarts on the next message",
      { stale: true, delivery: STALLED_DELIVERY, transport: DESKTOP_JUDGMENT_TRANSPORT },
      ["nominal", "none", null],
      ["stale", "ask-user", "stale-holding-work"],
    ],
    [
      "9 dialog on screen",
      { presence: present("dialog") },
      ["awaiting-user", "ask-user", "dialog"],
      ["awaiting-user", "ask-user", "dialog"],
    ],
    [
      "9 menu on screen",
      { presence: present("menu") },
      ["awaiting-user", "ask-user", "menu"],
      ["awaiting-user", "ask-user", "menu"],
    ],
    [
      "9 typed input",
      { presence: present("input-not-empty") },
      ["awaiting-user", "ask-user", "input-not-empty"],
      ["awaiting-user", "ask-user", "input-not-empty"],
    ],
    ["10 nominal", {}, ["nominal", "none", null], ["nominal", "none", null]],
  ];
  for (const [name, overrides, free, held] of rows) {
    deepEqual(verdict({ ...overrides, claimHeld: false }), free, `${name} without a claim`);
    deepEqual(verdict({ ...overrides, claimHeld: true }), held, `${name} with a claim`);
  }
  // 第 8 行只在手里有认领、投递落地之后才有意义：没有认领时它不成立。
  const stalled = { presence: present("idle"), delivery: STALLED_DELIVERY };
  deepEqual(verdict({ ...stalled, claimHeld: true }), ["stalled", "continue", null]);
  deepEqual(verdict({ ...stalled, claimHeld: false }), ["nominal", "none", null]);
});

test("第 7 行的动作：从未对话过的重开；先确认空闲——在忙等这一轮，屏幕等着使用者就请使用者；Controller 重启自己不等", () => {
  deepEqual(verdict({ stale: true, conversed: false }), ["stale", "launch-and-bind", null]);
  deepEqual(verdict({ stale: true, presence: present("working") }), [
    "stale",
    "wait-for-turn",
    null,
  ]);
  deepEqual(verdict({ stale: true, presence: present("menu") }), ["stale", "ask-user", "menu"]);
  deepEqual(verdict({ stale: true, presence: present("idle") }), [
    "stale",
    "restart-in-place",
    null,
  ]);
  deepEqual(verdict({ stale: true, presence: present("working"), self: true }), [
    "stale",
    "restart-in-place",
    null,
  ]);
  deepEqual(verdict({ stale: true, transport: CODEX_JUDGMENT_TRANSPORT }), [
    "nominal",
    "none",
    null,
  ]);
});

test("版本旧了又持有在做的活（1.4.11，V2 L02 D1）：只在忙时等这一轮；屏幕等着使用者就请使用者；空闲时原地重启带一句继续的话（桌面请使用者归档再恢复）；投递没落地或结果已导入时与没有认领一样", () => {
  const holding = { stale: true, claimHeld: true, delivery: STALLED_DELIVERY } as const;
  // 插件原地更新之后窗口自己的服务拒绝导入，它停在空闲的输入框上：此前每次唤醒都是 wait-for-turn，永远不变。
  deepEqual(verdict({ ...holding, presence: present("idle") }), [
    "stale",
    "return-to-session",
    null,
  ]);
  deepEqual(verdict({ ...holding, presence: present("working") }), [
    "stale",
    "wait-for-turn",
    null,
  ]);
  for (const screen of ["dialog", "menu", "input-not-empty"] as const) {
    deepEqual(verdict({ ...holding, presence: present(screen) }), ["stale", "ask-user", screen]);
  }
  deepEqual(verdict({ ...holding, hostAwaitingUser: true }), ["stale", "ask-user", "dialog"]);
  // 落地之后还静得不够久也一样：等它不会改变什么（拒绝的导入之后它不会自己再动）。
  deepEqual(
    verdict({
      ...holding,
      presence: present("idle"),
      delivery: { ...STALLED_DELIVERY, quietMilliseconds: 0 },
    }),
    ["stale", "return-to-session", null],
  );
  // 投递还没落地、或结果已经导入：认领不是窗口在做的活，原地重启不带那一句。
  for (const delivery of [
    { ...STALLED_DELIVERY, landing: null },
    { ...STALLED_DELIVERY, resultImported: true },
    null,
  ]) {
    deepEqual(verdict({ ...holding, delivery, presence: present("idle") }), [
      "stale",
      "restart-in-place",
      null,
    ]);
  }
  // 从未对话过而持有认领：投递还没落地，重开会被 replace 以 claim-held 拒绝，等它。
  deepEqual(verdict({ ...holding, conversed: false, delivery: null }), [
    "stale",
    "wait-for-turn",
    null,
  ]);
  // 桌面：旧进程可能还活着好几个小时，请使用者；在忙时等，屏幕等着使用者照它说。
  const desktop = { ...holding, transport: DESKTOP_JUDGMENT_TRANSPORT } as const;
  const row = (screen: "idle" | "working") =>
    ({ kind: "present", sessionId: null, screen }) as const;
  deepEqual(verdict({ ...desktop, presence: row("idle") }), [
    "stale",
    "ask-user",
    "stale-holding-work",
  ]);
  deepEqual(verdict({ ...desktop, presence: row("working") }), ["stale", "wait-for-turn", null]);
  deepEqual(verdict({ ...desktop, hostAwaitingUser: true }), ["stale", "ask-user", "dialog"]);
  deepEqual(verdict({ ...desktop, delivery: NOT_LANDED }), ["nominal", "none", null]);
  // Codex 的会话从不判为旧（staleness unverified）；即使判了，那里也没有这一步。
  deepEqual(verdict({ ...holding, transport: CODEX_JUDGMENT_TRANSPORT }), [
    "stale",
    "ask-user",
    "stale-holding-work",
  ]);
});

test("一句继续的话只给已落地而结果没导入的投递；被清空而持有认领时屏幕等着使用者先请使用者；宿主自己换代的过期窗口没有在做的活时照屏幕请使用者；检出没了先看投递（1.4.12 E3b）", () => {
  const imported = { ...STALLED_DELIVERY, resultImported: true };
  const screens = ["dialog", "menu", "input-not-empty"] as const;
  const successor = (screen: (typeof screens)[number]) =>
    ({ kind: "present", sessionId: "session-b", screen }) as const;
  // 找回来与回到被清空的对话：结果已导入时也不带那一句。
  deepEqual(verdict({ presence: ABSENT_RESUMABLE, claimHeld: true, delivery: imported }), [
    "absent-resumable",
    "recover-session",
    null,
  ]);
  deepEqual(verdict({ cleared: true, claimHeld: true, delivery: imported }), [
    "cleared",
    "return-to-session-quietly",
    null,
  ]);
  // 被清空而持有认领：屏幕等着使用者时先请使用者（助手会以 window-busy 拒绝回去），落没落地都一样。
  for (const screen of screens) {
    for (const delivery of [NOT_LANDED, STALLED_DELIVERY]) {
      deepEqual(
        verdict({ cleared: true, claimHeld: true, delivery, presence: successor(screen) }),
        ["cleared", "ask-user", screen],
      );
    }
  }
  // 接替的会话在忙：等这一轮结束再回去（助手只在空闲时回去）。
  for (const delivery of [NOT_LANDED, STALLED_DELIVERY]) {
    deepEqual(
      verdict({
        cleared: true,
        claimHeld: true,
        delivery,
        presence: { kind: "present", sessionId: "session-b", screen: "working" },
      }),
      ["cleared", "wait-for-turn", null],
    );
  }
  // 宿主下一条消息才换代、手里的投递没落地：与不过期的同一个窗口一样，屏幕或记录说在等就请使用者。
  const desktopStale = {
    stale: true,
    claimHeld: true,
    delivery: NOT_LANDED,
    transport: DESKTOP_JUDGMENT_TRANSPORT,
  } as const;
  for (const screen of screens) {
    deepEqual(
      verdict({ ...desktopStale, presence: { kind: "present", sessionId: null, screen } }),
      ["awaiting-user", "ask-user", screen],
    );
  }
  deepEqual(verdict({ ...desktopStale, hostAwaitingUser: true }), [
    "awaiting-user",
    "ask-user",
    "dialog",
  ]);
  // 检出没了：分支还在时先问分支；在场时没落地的照样先记结局再重开（重开不必回答旧屏幕）。
  const missing = { checkout: "missing", claimHeld: true } as const;
  deepEqual(verdict({ ...missing, checkoutBranch: "present", delivery: STALLED_DELIVERY }), [
    "checkout-missing",
    "ask-user",
    "checkout-branch-exists",
  ]);
  deepEqual(
    verdict({
      ...missing,
      checkoutBranch: "unknown",
      delivery: NOT_LANDED,
      presence: present("menu"),
    }),
    ["checkout-missing", "withdraw-delivery-and-launch", null],
  );
  deepEqual(verdict({ ...missing, checkoutBranch: "absent", delivery: imported }), [
    "checkout-missing",
    "ask-user",
    "checkout-missing-holding-work",
  ]);
});

test("从未对话过、版本旧了的窗口在场且屏幕上有字或对话框：不关掉重开，请使用者（L03 G3）；在忙时等这一轮", () => {
  const never = { stale: true, conversed: false } as const;
  for (const screen of ["dialog", "menu", "input-not-empty"] as const) {
    deepEqual(verdict({ ...never, presence: present(screen) }), ["stale", "ask-user", screen]);
  }
  deepEqual(verdict({ ...never, hostAwaitingUser: true }), ["stale", "ask-user", "dialog"]);
  deepEqual(verdict({ ...never, presence: present("working") }), ["stale", "wait-for-turn", null]);
  deepEqual(verdict({ ...never, presence: present("idle") }), ["stale", "launch-and-bind", null]);
  deepEqual(verdict(never), ["stale", "launch-and-bind", null]);
});

test("第 8 行的每个条件都要成立：结果已导入、落地之后有外来提示、还没静够、不是绑定的会话、屏幕不空闲都不让它继续", () => {
  const base = { claimHeld: true, presence: present("idle"), delivery: STALLED_DELIVERY };
  const misses: readonly [string, Partial<WindowFacts>][] = [
    ["not landed", { delivery: { ...STALLED_DELIVERY, landing: null } }],
    ["result imported", { delivery: { ...STALLED_DELIVERY, resultImported: true } }],
    ["an outside prompt", { delivery: { ...STALLED_DELIVERY, outsidePromptsSinceLanding: 1 } }],
    [
      "not quiet long enough",
      { delivery: { ...STALLED_DELIVERY, quietMilliseconds: WINDOW_STALL_QUIET_MILLISECONDS - 1 } },
    ],
    ["another session", { presence: { kind: "present", sessionId: "session-x", screen: "idle" } }],
    ["working", { presence: present("working") }],
    ["no delivery facts", { delivery: null }],
  ];
  for (const [name, overrides] of misses) {
    equal(judgeWindow(facts({ ...base, ...overrides })).condition === "stalled", false, name);
  }
});

test("第 8 行推过上限次之后请使用者（L07 GP3）：上限之下照旧让它继续，到了上限请使用者，不再推", () => {
  const stalledAfter = (nudgesSinceLanding: number) =>
    verdict({
      claimHeld: true,
      presence: present("idle"),
      delivery: { ...STALLED_DELIVERY, nudgesSinceLanding },
    });
  deepEqual(stalledAfter(WINDOW_NUDGE_LIMIT - 1), ["stalled", "continue", null]);
  deepEqual(stalledAfter(WINDOW_NUDGE_LIMIT), ["stalled", "ask-user", "nudges-exhausted"]);
  deepEqual(stalledAfter(WINDOW_NUDGE_LIMIT + 1), ["stalled", "ask-user", "nudges-exhausted"]);
});

test("记录说宿主在等使用者（A7，1.4.10）：第 8 行不成立、落到第 9 行请使用者（对话框），有没有认领都一样；屏幕说得出时用屏幕的那一种；版本旧了的原地重启先请使用者；排在被清空与换了会话之后", () => {
  const waiting = { hostAwaitingUser: true } as const;
  // 投递落地、静够了、会话空闲（桌面的会话清单只说得出空闲），而宿主停在权限提示上：不往提示里推字。
  deepEqual(
    verdict({ ...waiting, claimHeld: true, presence: present("idle"), delivery: STALLED_DELIVERY }),
    ["awaiting-user", "ask-user", "dialog"],
  );
  for (const claimHeld of [false, true]) {
    deepEqual(verdict({ ...waiting, claimHeld }), ["awaiting-user", "ask-user", "dialog"]);
  }
  deepEqual(verdict({ ...waiting, presence: present("menu") }), [
    "awaiting-user",
    "ask-user",
    "menu",
  ]);
  deepEqual(verdict({ ...waiting, stale: true }), ["stale", "ask-user", "dialog"]);
  deepEqual(verdict({ ...waiting, cleared: true }), ["cleared", "adopt-session", null]);
  deepEqual(verdict({ ...waiting, switched: true }), ["switched", "ask-user", "session-switched"]);
});

test("记录里的在等使用者有两种情形不算数：正在调用的窗口自己、观察看到正在工作的窗口；空闲的输入框上仍然算", () => {
  const waiting = { hostAwaitingUser: true } as const;
  // 使用者答复之后到这一轮结束之间宿主不写记录：答复过、正在接着做的窗口不再被报成在等。
  deepEqual(verdict({ ...waiting, presence: present("working") }), ["nominal", "none", null]);
  // Controller 查看自己：它正在跑这一步，重启自己也不因这条旧通知去问使用者。
  deepEqual(verdict({ ...waiting, self: true }), ["nominal", "none", null]);
  deepEqual(verdict({ ...waiting, self: true, stale: true }), ["stale", "restart-in-place", null]);
  // 通知之后没有一轮结束的记录而回到了空的输入框：使用者拒绝或打断了那一步，仍然请他来说。
  deepEqual(verdict({ ...waiting, presence: present("idle") }), [
    "awaiting-user",
    "ask-user",
    "dialog",
  ]);
  deepEqual(
    verdict({ ...waiting, claimHeld: true, presence: present("idle"), delivery: STALLED_DELIVERY }),
    ["awaiting-user", "ask-user", "dialog"],
  );
});

test("第 8 行在观察说不出窗口里是哪个会话时照常成立（桌面的会话清单认的是桌面会话）：被清空与换会话已由前两行按记录排除", () => {
  const desktopRow = { kind: "present", sessionId: null, screen: "idle" } as const;
  const base = {
    claimHeld: true,
    presence: desktopRow,
    delivery: STALLED_DELIVERY,
    transport: DESKTOP_JUDGMENT_TRANSPORT,
  };
  deepEqual(verdict(base), ["stalled", "continue", null]);
  deepEqual(verdict({ ...base, cleared: true }), ["cleared", "ask-user", "cleared-holding-work"]);
  deepEqual(verdict({ ...base, switched: true }), ["switched", "ask-user", "session-switched"]);
  deepEqual(verdict({ ...base, hostAwaitingUser: true }), ["awaiting-user", "ask-user", "dialog"]);
});

test("宿主在等使用者从记录来：绑定会话最近一条记录是空闲提示以外的通知才算；之后任何一条记录都把它清掉；没有绑定不算", () => {
  const waitingFor = (records: readonly WindowSessionRecordFacts[]) =>
    assembleWindowFacts(source(records)).hostAwaitingUser;
  const permission = record("session-a", "notification", 40, {
    notificationType: "permission_prompt",
  });
  equal(waitingFor([STARTED, PROMPTED, permission]), true);
  equal(waitingFor([STARTED, PROMPTED, permission, record("session-a", "stop", 50)]), false);
  equal(
    waitingFor([
      STARTED,
      PROMPTED,
      record("session-a", "notification", 40, { notificationType: "idle_prompt" }),
    ]),
    false,
  );
  // 别的会话的通知不算这个窗口的。
  equal(
    waitingFor([
      STARTED,
      record("session-x", "notification", 40, { notificationType: "permission_prompt" }),
    ]),
    false,
  );
  equal(
    assembleWindowFacts(source([STARTED, permission], { binding: null })).hostAwaitingUser,
    false,
  );
  // 汇集交给判断：手里有认领、投递落地、静够了、会话空闲，仍请使用者。
  deepEqual(
    judgeWindow(
      assembleWindowFacts(
        source([STARTED, PROMPTED, permission], {
          claimHeld: true,
          delivery: STALLED_DELIVERY,
          observation: {
            kind: "present",
            hostProcessId: null,
            sessionId: "session-a",
            screen: "idle",
          },
        }),
      ),
    ),
    { condition: "awaiting-user", action: "ask-user", reason: "dialog" },
  );
  // 同样的窗口，通知之后又有一条记录：宿主不再等，第 8 行让它继续。
  deepEqual(
    judgeWindow(
      assembleWindowFacts(
        source([STARTED, PROMPTED, permission, record("session-a", "stop", 50)], {
          claimHeld: true,
          delivery: STALLED_DELIVERY,
          observation: {
            kind: "present",
            hostProcessId: null,
            sessionId: "session-a",
            screen: "idle",
          },
        }),
      ),
    ),
    { condition: "stalled", action: "continue", reason: null },
  );
});

test("能同时成立的几行之间的先后：第一个成立的行说了算", () => {
  const pairs: readonly [string, Partial<WindowFacts>, readonly [string, string, string | null]][] =
    [
      [
        "absent and stale: bring the session back (it starts on the current artifact)",
        { presence: ABSENT_RESUMABLE, stale: true },
        ["absent-resumable", "recover-session", null],
      ],
      [
        "absent with a missing checkout: never resume, relaunch",
        { presence: ABSENT_RESUMABLE, checkout: "missing", checkoutBranch: "absent" },
        ["absent-not-resumable", "launch-and-bind", null],
      ],
      [
        "absent with a missing checkout whose branch remains: ask",
        { presence: ABSENT_RESUMABLE, checkout: "missing", checkoutBranch: "present" },
        ["absent-not-resumable", "ask-user", "checkout-branch-exists"],
      ],
      [
        "checkout missing and stale: relaunch, not restart in place",
        { checkout: "missing", checkoutBranch: "unknown", stale: true },
        ["checkout-missing", "launch-and-bind", null],
      ],
      [
        "cleared and stale: adopt the successor, a restart would undo the clear",
        { cleared: true, stale: true },
        ["cleared", "adopt-session", null],
      ],
      [
        "switched and stale: ask",
        { switched: true, stale: true },
        ["switched", "ask-user", "session-switched"],
      ],
      [
        "unobservable beats everything below it",
        { presence: { kind: "unobservable" }, stale: true, checkout: "missing" },
        ["unobservable", "ask-user", "observation-unavailable"],
      ],
      [
        "unregistered beats an unreadable observation",
        { binding: "unregistered", boundSessionId: null, presence: { kind: "unobservable" } },
        ["unregistered", "launch-and-bind", null],
      ],
      [
        "stale with a dialog on screen: ask, the restart would be refused",
        { stale: true, presence: present("dialog") },
        ["stale", "ask-user", "dialog"],
      ],
    ];
  for (const [name, overrides, expected] of pairs) deepEqual(verdict(overrides), expected, name);
});

test("在场说不定（没有观察）：要观察的行一律不成立，只剩记录与配置说得清的行", () => {
  for (const overrides of [
    { claimHeld: true, delivery: STALLED_DELIVERY },
    { claimHeld: false },
  ] satisfies Partial<WindowFacts>[]) {
    deepEqual(verdict(overrides), ["nominal", "none", null]);
  }
  // 检出没了而传输不由助手开窗口（Codex）：第 4 行不成立。
  deepEqual(verdict({ checkout: "missing", transport: CODEX_JUDGMENT_TRANSPORT }), [
    "nominal",
    "none",
    null,
  ]);
});

test("表就是数据：十一行按设计的次序，最后一行总成立；状况、动作与原因的闭合集与结果 Schema 的枚举一致", () => {
  deepEqual(
    WINDOW_JUDGMENT_TABLE.map((rule) => rule.condition),
    [...WINDOW_CONDITIONS],
  );
  equal(WINDOW_JUDGMENT_TABLE.at(-1)?.holds(NOMINAL), true);
  const schema = JSON.parse(
    readFileSync(
      path.join(
        process.cwd(),
        "src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json",
      ),
      "utf8",
    ),
  ) as {
    $defs: {
      askReason: { enum: string[] };
      inspectionResult: {
        properties: {
          judgment: {
            properties: {
              condition: { enum: string[] };
              action: { enum: string[] };
            };
          };
        };
      };
    };
  };
  const judgment = schema.$defs.inspectionResult.properties.judgment.properties;
  deepEqual(judgment.condition.enum, [...WINDOW_CONDITIONS]);
  deepEqual(judgment.action.enum, [...WAKEFLOW_WINDOW_ACTIONS]);
  deepEqual(schema.$defs.askReason.enum, [...WAKEFLOW_WINDOW_ASK_REASONS]);
});

test("判断旁边的 `sinceLanding`（1.4.13 J1，H54）：可省、封闭，`outsidePrompts` 必有、整数、0 到 16384（与存下的 `sessionPrompts` 计数同一个上限）", () => {
  const inspection = (
    JSON.parse(
      readFileSync(
        path.join(
          process.cwd(),
          "src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json",
        ),
        "utf8",
      ),
    ) as {
      $defs: {
        inspectionResult: {
          required: string[];
          properties: Record<string, Record<string, unknown>>;
        };
      };
    }
  ).$defs.inspectionResult;
  equal(inspection.required.includes("sinceLanding"), false);
  const { description, properties, ...shape } = inspection.properties.sinceLanding ?? {};
  equal(typeof description, "string");
  deepEqual(shape, { type: "object", additionalProperties: false, required: ["outsidePrompts"] });
  const { description: countDescription, ...count } =
    (properties as Record<string, Record<string, unknown>>).outsidePrompts ?? {};
  equal(typeof countDescription, "string");
  deepEqual(count, { type: "integer", minimum: 0, maximum: 16384 });
  deepEqual(Object.keys(properties as object), ["outsidePrompts"]);
});

// ---- 汇集 ----------------------------------------------------------------------

let sequence = 0;

function record(
  sessionId: string,
  event: HostHookEvent,
  second: number,
  extra: Partial<
    Pick<
      WindowSessionRecordFacts,
      "startSource" | "endReason" | "hostProcessId" | "notificationType"
    >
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
    notificationType: extra.notificationType ?? null,
    artifactManifestDigest: null,
    artifactVersion: null,
  };
}

function source(
  records: readonly WindowSessionRecordFacts[],
  overrides: Partial<WindowFactsSource> = {},
): WindowFactsSource {
  const builder = createWindowSessionFactsBuilder(64);
  for (const entry of records) builder.add(entry);
  return {
    binding: { sessionId: "session-a" },
    boundSessionIds: new Set(["session-a"]),
    sessions: builder.build(),
    stale: false,
    checkout: { checkout: "not-applicable", checkoutBranch: "unknown" },
    claimHeld: false,
    delivery: null,
    earlierBindingDelivery: false,
    observation: null,
    self: false,
    transport: TMUX,
    ...overrides,
  };
}

const STARTED = record("session-a", "session-start", 0, {
  startSource: "startup",
  hostProcessId: 42,
});
const PROMPTED = record("session-a", "user-prompt-submit", 5);
const ENDED = record("session-a", "session-end", 20, { hostProcessId: 42 });

test("汇集：tmux 上绑定会话以清空以外的方式结束、进程没有接着跑别的会话即不在场，能不能恢复看对话过没有", () => {
  deepEqual(assembleWindowFacts(source([STARTED, PROMPTED, ENDED])).presence, {
    kind: "absent",
    resumable: true,
  });
  deepEqual(assembleWindowFacts(source([STARTED, ENDED])).presence, {
    kind: "absent",
    resumable: false,
  });
  // 清空的结束不是窗口不在；结束之后又开始了（resume）也不是。
  const cleared = record("session-a", "session-end", 20, { endReason: "clear", hostProcessId: 42 });
  deepEqual(assembleWindowFacts(source([STARTED, cleared])).presence, { kind: "unknown" });
  const resumed = record("session-a", "session-start", 30, {
    startSource: "resume",
    hostProcessId: 43,
  });
  deepEqual(assembleWindowFacts(source([STARTED, ENDED, resumed])).presence, { kind: "unknown" });
  // 结束之后同一个进程在会话内恢复了另一段对话：窗口还在，换了会话。
  const switched = record("session-x", "session-start", 30, {
    startSource: "resume",
    hostProcessId: 42,
  });
  const moved = assembleWindowFacts(source([STARTED, ENDED, switched]));
  deepEqual([moved.presence, moved.switched], [{ kind: "unknown" }, true]);
  // 调用方给了观察就用观察。
  const observed = {
    kind: "present",
    hostProcessId: null,
    sessionId: "session-a",
    screen: "idle",
  } as const;
  deepEqual(
    assembleWindowFacts(source([STARTED, ENDED], { observation: observed })).presence,
    present("idle"),
  );
});

test("汇集：桌面与 Codex 上结束记录不说明不在场；清空与换会话只在能凭进程认出会话的传输上成立——tmux 与桌面（X37，1.4.10），Codex 不；桌面上持有认领时被清空请使用者", () => {
  const desktop = CLAUDE_CODE_HOST.transports.desktop;
  const codex = CODEX_HOST.transports["project-thread"];
  deepEqual(assembleWindowFacts(source([STARTED, ENDED], { transport: desktop })).presence, {
    kind: "unknown",
  });
  const clearEnd = record("session-a", "session-end", 20, {
    endReason: "clear",
    hostProcessId: 42,
  });
  const successor = record("session-b", "session-start", 21, {
    startSource: "clear",
    hostProcessId: 42,
  });
  equal(assembleWindowFacts(source([STARTED, clearEnd, successor])).cleared, true);
  equal(
    assembleWindowFacts(source([STARTED, clearEnd, successor], { transport: desktop })).cleared,
    true,
  );
  equal(
    assembleWindowFacts(source([STARTED, clearEnd, successor], { transport: codex })).cleared,
    false,
  );
  // 桌面：没有认领时认下接替的会话；持有认领时没有量过的办法回到原来的对话，请使用者。
  for (const [claimHeld, expected] of [
    [false, { condition: "cleared", action: "adopt-session", reason: null }],
    [true, { condition: "cleared", action: "ask-user", reason: "cleared-holding-work" }],
  ] as const) {
    deepEqual(
      judgeWindow(
        assembleWindowFacts(
          source([STARTED, clearEnd, successor], { transport: desktop, claimHeld }),
        ),
      ),
      expected,
    );
  }
  const switched = record("session-x", "session-start", 30, {
    startSource: "resume",
    hostProcessId: 42,
  });
  equal(assembleWindowFacts(source([STARTED, switched])).switched, true);
  equal(assembleWindowFacts(source([STARTED, switched], { transport: desktop })).switched, true);
  equal(assembleWindowFacts(source([STARTED, switched], { transport: codex })).switched, false);
  // 被清空的窗口不同时算换了会话。
  equal(assembleWindowFacts(source([STARTED, clearEnd, successor])).switched, false);
  // 对端宿主的窗口：新动作一律不给。
  const peer = assembleWindowFacts(
    source([STARTED, PROMPTED, ENDED, switched], { transport: NO_WINDOW_TRANSPORT_FACTS }),
  );
  deepEqual([peer.presence, peer.switched, peer.cleared], [{ kind: "unknown" }, false, false]);
});

test("只凭记录说窗口不在了（windowGoneByRecords，1.4.11 批 B8）：会话内 /resume 写下的结束在换进来的那段对话还在跑时不算、它结束了又算，在场与之一致；桌面与 Codex 的宿主值上结束一律不算", () => {
  const tmux = CLAUDE_CODE_HOST.transports.tmux;
  const desktop = CLAUDE_CODE_HOST.transports.desktop;
  const codex = CODEX_HOST.transports["project-thread"];
  const gone = (records: readonly WindowSessionRecordFacts[], transport: WindowTransportFacts) =>
    windowGoneByRecords(source(records).sessions, "session-a", new Set(["session-a"]), transport);
  // 宿主在会话内 `/resume` 时写的一对记录：绑定会话的结束（原因 resume），同一个进程里换进来的会话以 resume 开始。
  const resumedAway = record("session-a", "session-end", 20, {
    endReason: "resume",
    hostProcessId: 42,
  });
  const resumedIn = record("session-x", "session-start", 21, {
    startSource: "resume",
    hostProcessId: 42,
  });
  const otherEnded = record("session-x", "session-end", 40, {
    endReason: "prompt_input_exit",
    hostProcessId: 42,
  });
  const cleared = record("session-a", "session-end", 20, { endReason: "clear", hostProcessId: 42 });
  equal(gone([STARTED, PROMPTED, ENDED], tmux), true);
  equal(gone([STARTED, PROMPTED], tmux), false, "a session that has not ended");
  equal(
    gone([STARTED, PROMPTED, cleared], tmux),
    false,
    "a clear ends the session, not the window",
  );
  equal(gone([STARTED, PROMPTED, resumedAway, resumedIn], tmux), false, "switched away");
  equal(gone([STARTED, PROMPTED, resumedAway, resumedIn, otherEnded], tmux), true, "it ended");
  // 只凭记录的在场读同一个判断：换走时说不定、换了对话；那段对话结束之后不在场。
  const switched = assembleWindowFacts(source([STARTED, PROMPTED, resumedAway, resumedIn]));
  deepEqual([switched.presence, switched.switched], [{ kind: "unknown" }, true]);
  const closed = assembleWindowFacts(
    source([STARTED, PROMPTED, resumedAway, resumedIn, otherEnded]),
  );
  deepEqual([closed.presence, closed.switched], [{ kind: "absent", resumable: true }, false]);
  for (const transport of [desktop, codex]) {
    equal(gone([STARTED, PROMPTED, ENDED], transport), false);
    equal(gone([STARTED, PROMPTED, resumedAway, resumedIn, otherEnded], transport), false);
  }
});

test("汇集：没有登记、登记表读不出时没有会话事实；版本旧了只对已登记的窗口成立", () => {
  const unregistered = assembleWindowFacts(
    source([STARTED, ENDED], { binding: null, stale: true }),
  );
  deepEqual(
    [unregistered.binding, unregistered.boundSessionId, unregistered.stale, unregistered.presence],
    ["unregistered", null, false, { kind: "unknown" }],
  );
  equal(assembleWindowFacts(source([], { binding: "unobserved" })).binding, "unobserved");
});

test("换绑之后还没重新准备（1.4.12 E3c，H40）：没有别的事的窗口只差重新准备；窗口不在、等着使用者、版本旧了、被清空时先做那些；持有认领时不成立；汇集只给已登记、不持有认领的窗口", () => {
  const waits = { earlierBindingDelivery: true } as const;
  // status 与只凭记录的 inspect（在场说不定）、带观察而空闲或在忙的 inspect：都是重新准备。
  deepEqual(verdict(waits), ["nominal", "prepare-delivery", null]);
  deepEqual(verdict({ ...waits, presence: present("idle") }), [
    "nominal",
    "prepare-delivery",
    null,
  ]);
  deepEqual(verdict({ ...waits, presence: present("working") }), [
    "nominal",
    "prepare-delivery",
    null,
  ]);
  // 先做窗口自己的事；做完再判断才到这里。
  deepEqual(verdict({ ...waits, presence: ABSENT_GONE }), [
    "absent-not-resumable",
    "launch-and-bind",
    null,
  ]);
  deepEqual(verdict({ ...waits, presence: ABSENT_RESUMABLE }), [
    "absent-resumable",
    "recover-session",
    null,
  ]);
  deepEqual(verdict({ ...waits, presence: present("dialog") }), [
    "awaiting-user",
    "ask-user",
    "dialog",
  ]);
  deepEqual(verdict({ ...waits, stale: true, presence: present("idle") }), [
    "stale",
    "restart-in-place",
    null,
  ]);
  deepEqual(verdict({ ...waits, cleared: true }), ["cleared", "adopt-session", null]);
  // 桌面上版本旧了而没有在做的活：与不过期的窗口一样判断，下一条消息（就是这份投递）让 app 换代。
  deepEqual(
    verdict({
      ...waits,
      stale: true,
      presence: present("idle"),
      transport: DESKTOP_JUDGMENT_TRANSPORT,
    }),
    ["nominal", "prepare-delivery", null],
  );
  // 认领在手（另一份投递占着窗口）：不重新准备这一份。
  deepEqual(verdict({ ...waits, claimHeld: true }), ["nominal", "none", null]);
  // 汇集：没有绑定或持有认领时这件事不成立。
  equal(assembleWindowFacts(source([STARTED], waits)).earlierBindingDelivery, true);
  equal(
    assembleWindowFacts(source([STARTED], { ...waits, binding: null })).earlierBindingDelivery,
    false,
  );
  equal(
    assembleWindowFacts(source([STARTED], { ...waits, claimHeld: true })).earlierBindingDelivery,
    false,
  );
});

test("检出事实（Y26）：只有开着的 worktree pod、当前绑定那一代的回执说话；unknown 不冒充缺席；分支看得全才说在不在", () => {
  const repository = {
    repositoryId: "repository-1",
    status: "observed",
    issue: null,
    head: null,
    branch: "main",
    detached: false,
    branches: [{ name: "wakeflow-feature-x", tip: "0".repeat(40) }],
    worktrees: [],
  } as const;
  const base = {
    worktreeWindowOfOpenPod: true,
    currentBindingId: "binding-1",
    receipt: { bindingId: "binding-1", branch: "wakeflow-feature-x" },
    checkout: "absent",
    repository,
  } as const;
  deepEqual(windowCheckoutFacts(base), { checkout: "missing", checkoutBranch: "present" });
  deepEqual(windowCheckoutFacts({ ...base, repository: { ...repository, branches: [] } }), {
    checkout: "missing",
    checkoutBranch: "absent",
  });
  deepEqual(
    windowCheckoutFacts({ ...base, repository: { ...repository, issue: "branches-incomplete" } }),
    { checkout: "missing", checkoutBranch: "unknown" },
  );
  deepEqual(windowCheckoutFacts({ ...base, checkout: "unknown" }), {
    checkout: "unknown",
    checkoutBranch: "unknown",
  });
  deepEqual(windowCheckoutFacts({ ...base, checkout: "present" }), {
    checkout: "present",
    checkoutBranch: "unknown",
  });
  deepEqual(windowCheckoutFacts({ ...base, currentBindingId: "binding-2" }), {
    checkout: "unknown",
    checkoutBranch: "unknown",
  });
  deepEqual(windowCheckoutFacts({ ...base, worktreeWindowOfOpenPod: false }), {
    checkout: "not-applicable",
    checkoutBranch: "unknown",
  });
});

test("传输的事实取自宿主值：tmux 结束即不在、助手原地重启、开与关窗口、清空之后接上与回去都由助手；桌面结束不说明不在、宿主下一条消息换代、助手开窗口而归档要使用者同意、清空之后能接上（X37）但回不去；Codex 全关", () => {
  const pick = (transport: WindowTransportFacts) => [
    transport.sessionEndMeansGone,
    transport.restartInPlace,
    transport.windowLaunch,
    transport.clearedSessionRebind,
    transport.clearedSessionReturn,
    transport.windowClose,
  ];
  deepEqual(pick(CLAUDE_CODE_HOST.transports.tmux), [
    true,
    "helper",
    "helper",
    "helper-observation",
    "helper",
    "helper",
  ]);
  deepEqual(pick(CLAUDE_CODE_HOST.transports.desktop), [
    false,
    "host-next-message",
    "helper",
    "helper-observation",
    "none",
    "user-agreement",
  ]);
  deepEqual(pick(CODEX_HOST.transports["project-thread"]), [
    false,
    "none",
    "host-tool",
    "unsupported",
    "none",
    "user-agreement",
  ]);
  deepEqual(pick(NO_WINDOW_TRANSPORT_FACTS), [
    false,
    "none",
    "host-tool",
    "unsupported",
    "none",
    "user-agreement",
  ]);
  // Codex 的取值交给汇集与判断：结束、清空、换会话与检出没了都只剩"不用动"。
  const codex = CODEX_HOST.transports["project-thread"];
  const clearEnd = record("session-a", "session-end", 20, {
    endReason: "clear",
    hostProcessId: 42,
  });
  const successor = record("session-b", "session-start", 21, {
    startSource: "clear",
    hostProcessId: 42,
  });
  for (const records of [
    [STARTED, PROMPTED, ENDED],
    [STARTED, clearEnd, successor],
    [
      STARTED,
      record("session-x", "session-start", 30, { startSource: "resume", hostProcessId: 42 }),
    ],
  ]) {
    deepEqual(
      judgeWindow(
        assembleWindowFacts(
          source(records, {
            transport: codex,
            checkout: { checkout: "missing", checkoutBranch: "absent" },
          }),
        ),
      ),
      { condition: "nominal", action: "none", reason: null },
    );
  }
});
