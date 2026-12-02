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
} from "../../../src/application/observation/window-facts.js";
import {
  WAKEFLOW_WINDOW_ACTIONS,
  WAKEFLOW_WINDOW_ASK_REASONS,
} from "../../../src/contracts/vocabulary/wakeflow-window-judgment.js";
import {
  judgeWindow,
  WINDOW_CONDITIONS,
  WINDOW_JUDGMENT_TABLE,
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
  sessionEndMeansGone: true,
  restartInPlace: "helper",
  windowLaunch: "helper",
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
  stale: false,
  checkout: "not-applicable",
  checkoutBranch: "unknown",
  claimHeld: false,
  delivery: null,
  transport: { restartInPlace: "helper", windowLaunch: "helper" },
});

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
  quietMilliseconds: WINDOW_STALL_QUIET_MILLISECONDS,
});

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
    [
      "2 absent, resumable",
      { presence: ABSENT_RESUMABLE },
      ["absent-resumable", "recover-session", null],
      ["absent-resumable", "recover-session-and-continue", null],
    ],
    [
      "3 absent, not resumable",
      { presence: ABSENT_GONE },
      ["absent-not-resumable", "launch-and-bind", null],
      ["absent-not-resumable", "release-claim-and-launch", null],
    ],
    [
      "4 checkout missing, branch gone",
      { checkout: "missing", checkoutBranch: "absent" },
      ["checkout-missing", "launch-and-bind", null],
      ["checkout-missing", "release-claim-and-launch", null],
    ],
    [
      "4 checkout missing, branch still there",
      { checkout: "missing", checkoutBranch: "present" },
      ["checkout-missing", "ask-user", "checkout-branch-exists"],
      ["checkout-missing", "ask-user", "checkout-branch-exists"],
    ],
    [
      "5 cleared",
      { cleared: true },
      ["cleared", "adopt-session", null],
      ["cleared", "return-to-session", null],
    ],
    [
      "6 switched by /resume",
      { switched: true },
      ["switched", "ask-user", "session-switched"],
      ["switched", "ask-user", "session-switched"],
    ],
    [
      "7 stale, restarted by the helper",
      { stale: true },
      ["stale", "restart-in-place", null],
      ["stale", "wait-for-turn", null],
    ],
    [
      "7 stale, the host restarts on the next message",
      { stale: true, transport: { restartInPlace: "host-next-message", windowLaunch: "helper" } },
      ["stale", "none", null],
      ["stale", "none", null],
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
  deepEqual(
    verdict({ stale: true, transport: { restartInPlace: "none", windowLaunch: "host-tool" } }),
    ["stale", "none", null],
  );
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
  deepEqual(
    verdict({
      checkout: "missing",
      transport: { restartInPlace: "none", windowLaunch: "host-tool" },
    }),
    ["nominal", "none", null],
  );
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

// ---- 汇集 ----------------------------------------------------------------------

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

test("汇集：桌面与 Codex 上结束记录不说明不在场；清空与换会话只在能凭进程认出会话的传输上成立", () => {
  const desktop = {
    ...TMUX,
    clearedSessionRebind: "unsupported",
    sessionEndMeansGone: false,
  } as const;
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
    false,
  );
  const switched = record("session-x", "session-start", 30, {
    startSource: "resume",
    hostProcessId: 42,
  });
  equal(assembleWindowFacts(source([STARTED, switched])).switched, true);
  equal(assembleWindowFacts(source([STARTED, switched], { transport: desktop })).switched, false);
  // 被清空的窗口不同时算换了会话。
  equal(assembleWindowFacts(source([STARTED, clearEnd, successor])).switched, false);
  // 对端宿主的窗口：新动作一律不给。
  const peer = assembleWindowFacts(
    source([STARTED, PROMPTED, ENDED, switched], { transport: NO_WINDOW_TRANSPORT_FACTS }),
  );
  deepEqual([peer.presence, peer.switched, peer.cleared], [{ kind: "unknown" }, false, false]);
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

test("传输的事实取自宿主值：tmux 结束即不在、助手原地重启与开窗口；桌面结束不说明不在、宿主下一条消息换代、助手开窗口；Codex 三条全关", () => {
  const pick = (transport: WindowTransportFacts) => [
    transport.sessionEndMeansGone,
    transport.restartInPlace,
    transport.windowLaunch,
  ];
  deepEqual(pick(CLAUDE_CODE_HOST.transports.tmux), [true, "helper", "helper"]);
  deepEqual(pick(CLAUDE_CODE_HOST.transports.desktop), [false, "host-next-message", "helper"]);
  deepEqual(pick(CODEX_HOST.transports["project-thread"]), [false, "none", "host-tool"]);
  deepEqual(pick(NO_WINDOW_TRANSPORT_FACTS), [false, "none", "host-tool"]);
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
