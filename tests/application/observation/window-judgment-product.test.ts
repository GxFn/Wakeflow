import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import {
  judgeWindow,
  WINDOW_CONDITIONS,
  WINDOW_STALL_QUIET_MILLISECONDS,
  type WindowDeliveryFacts,
  type WindowFacts,
  type WindowPresence,
  type WindowVerdict,
} from "../../../src/application/observation/window-judgment.js";
import {
  WAKEFLOW_WINDOW_ACTIONS,
  WAKEFLOW_WINDOW_ASK_REASONS,
  WAKEFLOW_WINDOW_SCREENS,
} from "../../../src/contracts/vocabulary/wakeflow-window-judgment.js";
import { CLAUDE_CODE_HOST } from "../../../src/hosts/claude-code/claude-code-host.js";
import { CODEX_HOST } from "../../../src/hosts/codex/codex-host.js";

/**
 * 级别 0（纯逻辑）：窗口判断在事实的乘积上穷举（1.4.12 T0a，调研 s8 #11）。同目录的 `window-judgment.test.ts` 逐行
 * 钉住表；这里不重述表，只核对横跨各行的几条安全性质（其中一条：屏幕等着使用者就请使用者，先于它的几行是有名字的
 * 例外），并要求每个状况、动作、原因与例外都走得到（死行即失败）。乘积只取
 * `assembleWindowFacts` 交得出的组合：三种真实传输的判断事实取自宿主值；没有绑定的窗口没有清空、换会话、对话过、
 * 在等与版本旧；清空与换会话只在凭进程认得出会话的传输上、互斥，在场且跑的就是绑定会话时都不成立；没有认领时没有
 * 投递事实；检出的分支只在检出没了时有值。
 */

const BOUND = "session-bound";
/** 判断读的三条，与汇集读的那一条（凭进程认不认得出会话）。 */
const TRANSPORTS = [
  CLAUDE_CODE_HOST.transports.tmux,
  CLAUDE_CODE_HOST.transports.desktop,
  CODEX_HOST.transports["project-thread"],
].map(({ restartInPlace, windowLaunch, clearedSessionReturn, clearedSessionRebind }) => ({
  judgment: { restartInPlace, windowLaunch, clearedSessionReturn },
  rebind: clearedSessionRebind === "helper-observation",
}));
const CHECKOUTS = [
  ["not-applicable", "unknown"],
  ["present", "unknown"],
  ["unknown", "unknown"],
  ["missing", "present"],
  ["missing", "absent"],
  ["missing", "unknown"],
] as const;
const DELIVERIES: readonly (Readonly<WindowDeliveryFacts> | null)[] = [
  null,
  ...[null, { recordId: "landing", recordedAt: "2026-12-07T08:00:00.000Z" }].flatMap((landing) =>
    [false, true].flatMap((resultImported) =>
      [0, 1].flatMap((outsidePromptsSinceLanding) =>
        [WINDOW_STALL_QUIET_MILLISECONDS - 1, WINDOW_STALL_QUIET_MILLISECONDS].map(
          (quietMilliseconds) => ({
            landing,
            resultImported,
            outsidePromptsSinceLanding,
            quietMilliseconds,
          }),
        ),
      ),
    ),
  ),
];

function presences(bound: boolean): WindowPresence[] {
  const running = bound ? [BOUND, null, "session-other"] : [null, "session-other"];
  return [
    { kind: "unknown" },
    { kind: "unobservable" },
    { kind: "absent", resumable: false },
    { kind: "absent", resumable: true },
    ...running.flatMap((sessionId) =>
      WAKEFLOW_WINDOW_SCREENS.map((screen) => ({ kind: "present" as const, sessionId, screen })),
    ),
  ];
}

const flags = (varies: boolean) => (varies ? [false, true] : [false]);

type SessionFacts = Pick<
  WindowFacts,
  "presence" | "cleared" | "switched" | "conversed" | "hostAwaitingUser" | "stale"
>;

/** 会话一面：没有绑定的窗口只有在场；清空与换会话互斥，只在认得出会话、跑的不是绑定会话时成立。 */
function sessionFacts(bound: boolean, rebind: boolean): SessionFacts[] {
  return presences(bound).flatMap((presence) => {
    const runsBound = presence.kind === "present" && presence.sessionId === BOUND;
    const changes: [boolean, boolean][] =
      bound && rebind && !runsBound
        ? [
            [false, false],
            [true, false],
            [false, true],
          ]
        : [[false, false]];
    return changes.flatMap(([cleared, switched]) =>
      flags(bound).flatMap((conversed) =>
        flags(bound).flatMap((hostAwaitingUser) =>
          flags(bound).map((stale) => ({
            presence,
            cleared,
            switched,
            conversed,
            hostAwaitingUser,
            stale,
          })),
        ),
      ),
    );
  });
}

/** 认领一面：检出、是不是自己、认领与（只在有认领时的）投递事实。 */
const HOLDINGS = CHECKOUTS.flatMap(([checkout, checkoutBranch]) =>
  [false, true].flatMap((self) =>
    [false, true].flatMap((claimHeld) =>
      (claimHeld ? DELIVERIES : [null]).map((delivery) => ({
        checkout,
        checkoutBranch,
        self,
        claimHeld,
        delivery,
      })),
    ),
  ),
);

function* product(): Generator<WindowFacts> {
  for (const { judgment: transport, rebind } of TRANSPORTS)
    for (const binding of ["registered", "unregistered", "unobserved"] as const) {
      const bound = binding === "registered";
      for (const session of sessionFacts(bound, rebind))
        for (const holding of HOLDINGS)
          yield {
            binding,
            boundSessionId: bound ? BOUND : null,
            transport,
            ...session,
            ...holding,
          };
    }
}

const screenOf = (facts: WindowFacts) =>
  facts.presence.kind === "present" ? facts.presence.screen : "unknown";

/** 已绑定、在场、不是自己的窗口，屏幕等着使用者（对话框、菜单、输入框里有字）。 */
const showsBlockingScreen = (facts: WindowFacts) =>
  facts.binding === "registered" &&
  !facts.self &&
  ["dialog", "menu", "input-not-empty"].includes(screenOf(facts));

/**
 * 这样的窗口不按屏幕请使用者的情形：每条是表里先于"在等使用者"的一行，按表的次序，写明它给的判断与为什么。其中
 * `cleared-holding-work-returns` 与 `stale-nothing-in-flight` 是登记了的产品缺口，不是想要的行为（1.4.12 T0a 的复看，
 * 维护者登记给批次 E3）。例外里的窗口若已按屏幕请使用者，这条例外就不再需要，测试因此失败：E3 修好它们时这两条
 * 必须删掉。
 */
const BLOCKING_SCREEN_EXCEPTIONS: readonly {
  readonly name: string;
  readonly condition: string;
  readonly action?: string;
  readonly reason?: string;
  readonly why: string;
  readonly when: (facts: WindowFacts) => boolean;
}[] = [
  {
    name: "checkout-missing",
    condition: "checkout-missing",
    why: "the checkout is gone: the window is relaunched, which needs no answer on the old screen",
    when: (facts) => facts.checkout === "missing" && facts.transport.windowLaunch === "helper",
  },
  {
    name: "cleared-free",
    condition: "cleared",
    action: "adopt-session",
    why: "cleared and holding no claim: the successor is adopted, which types nothing into the window",
    when: (facts) => facts.cleared && !facts.claimHeld,
  },
  {
    name: "cleared-holding-work-asks",
    condition: "cleared",
    reason: "cleared-holding-work",
    why: "cleared and holding a claim where the helper cannot return to the session: the user is asked about the work",
    when: (facts) =>
      facts.cleared && facts.claimHeld && facts.transport.clearedSessionReturn !== "helper",
  },
  {
    name: "cleared-holding-work-returns",
    condition: "cleared",
    action: "return-to-session",
    why: "registered gap (E3): cleared and holding a claim where the helper returns: return-to-session on the blocking screen, which the helper refuses with window-busy",
    when: (facts) =>
      facts.cleared && facts.claimHeld && facts.transport.clearedSessionReturn === "helper",
  },
  {
    name: "switched",
    condition: "switched",
    reason: "session-switched",
    why: "the window runs another conversation: the user is asked about that",
    when: (facts) => facts.switched,
  },
  {
    name: "stale-nothing-in-flight",
    condition: "stale",
    action: "none",
    why: "registered gap (E3): stale on a transport that moves on at the host's next message, with no delivered work in flight: none (window-judgment.ts:252-253), where the same window not stale is asked",
    when: (facts) =>
      facts.stale &&
      facts.transport.restartInPlace !== "helper" &&
      !(facts.claimHeld && facts.delivery?.landing != null && !facts.delivery.resultImported),
  },
];

/** 横跨各行的性质：违反时给出名字，否则为 null。 */
function violation(
  facts: WindowFacts,
  { condition, action, reason }: WindowVerdict,
): string | null {
  if ((action === "ask-user") !== (reason !== null)) return "a reason exactly when asking the user";
  if (showsBlockingScreen(facts)) {
    const asksAboutScreen = reason === screenOf(facts);
    const exception = BLOCKING_SCREEN_EXCEPTIONS.find((entry) => entry.when(facts));
    if (exception !== undefined && asksAboutScreen)
      return `the blocking-screen exception ${exception.name} is no longer needed`;
    if (
      exception === undefined
        ? !asksAboutScreen
        : condition !== exception.condition ||
          (exception.action ?? action) !== action ||
          (exception.reason ?? reason) !== reason
    )
      return "a blocking screen asks the user about that screen, unless a named earlier row applies";
  }
  if (
    facts.switched &&
    [
      "continue",
      "adopt-session",
      "return-to-session",
      "restart-in-place",
      "wait-for-turn",
    ].includes(action)
  )
    return "a switched window is never driven as if the bound session were running";
  if (
    !facts.claimHeld &&
    [
      "release-claim-and-launch",
      "recover-session-and-continue",
      "continue",
      "return-to-session",
    ].includes(action)
  )
    return "no claim, no action that carries or releases one";
  if (facts.claimHeld && ["launch-and-bind", "recover-session", "adopt-session"].includes(action))
    return "a held claim is never dropped silently";
  if (action === "continue") {
    const delivery = facts.delivery;
    const quietLanded =
      delivery?.landing != null &&
      !delivery.resultImported &&
      delivery.outsidePromptsSinceLanding === 0 &&
      delivery.quietMilliseconds >= WINDOW_STALL_QUIET_MILLISECONDS;
    const idleBound =
      facts.presence.kind === "present" &&
      facts.presence.screen === "idle" &&
      (facts.presence.sessionId === null || facts.presence.sessionId === facts.boundSessionId);
    if (!quietLanded || !idleBound || (facts.hostAwaitingUser && !facts.self))
      return "continue only into an idle bound session whose landed delivery went quiet";
  }
  if (action === "restart-in-place") {
    if (facts.transport.restartInPlace !== "helper" || !facts.conversed)
      return "restart in place only by the helper, only a conversed session";
    if (
      !facts.self &&
      (["dialog", "menu", "input-not-empty", "working"].includes(screenOf(facts)) ||
        facts.hostAwaitingUser)
    )
      return "restart in place only a window that is not busy and not waiting for the user";
  }
  if (
    action === "return-to-session" &&
    facts.transport.restartInPlace !== "helper" &&
    facts.transport.clearedSessionReturn !== "helper"
  )
    return "return to the session only where the helper can";
  if (
    (reason === "observation-unavailable") !==
      (facts.binding === "unobserved" || facts.presence.kind === "unobservable") &&
    facts.binding !== "unregistered"
  )
    return "observation-unavailable exactly when the window cannot be observed";
  return null;
}

test("窗口判断在事实乘积上穷举：横跨各行的性质处处成立，每个状况、动作与原因都走得到", () => {
  const seen = {
    conditions: new Set<string>(),
    actions: new Set<string>(),
    reasons: new Set<string>(),
    blocking: new Set<string>(),
  };
  let cells = 0;
  for (const facts of product()) {
    const verdict = judgeWindow(facts);
    const broken = violation(facts, verdict);
    if (broken !== null) throw new Error(`${broken}: ${JSON.stringify({ facts, verdict })}`);
    seen.conditions.add(verdict.condition);
    seen.actions.add(verdict.action);
    if (verdict.reason !== null) seen.reasons.add(verdict.reason);
    if (showsBlockingScreen(facts))
      seen.blocking.add(
        BLOCKING_SCREEN_EXCEPTIONS.find((entry) => entry.when(facts))?.name ?? "asks",
      );
    cells += 1;
  }
  equal(cells, 245_376);
  deepEqual([...seen.conditions].sort(), [...WINDOW_CONDITIONS].sort());
  deepEqual([...seen.actions].sort(), [...WAKEFLOW_WINDOW_ACTIONS].sort());
  deepEqual([...seen.reasons].sort(), [...WAKEFLOW_WINDOW_ASK_REASONS].sort());
  deepEqual(
    [...seen.blocking].sort(),
    ["asks", ...BLOCKING_SCREEN_EXCEPTIONS.map((entry) => entry.name)].sort(),
  );
});
