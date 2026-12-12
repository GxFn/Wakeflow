import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import {
  judgeWindow,
  WINDOW_CONDITIONS,
  WINDOW_NUDGE_LIMIT,
  WINDOW_STALL_QUIET_MILLISECONDS,
  type WindowFacts,
  type WindowVerdict,
} from "../../../src/application/observation/window-judgment.js";
import {
  WAKEFLOW_WINDOW_ACTIONS,
  WAKEFLOW_WINDOW_ASK_REASONS,
} from "../../../src/contracts/vocabulary/wakeflow-window-judgment.js";
import { product } from "./window-judgment-product.fixture.js";

/**
 * 级别 0（纯逻辑）：窗口判断在事实的乘积上穷举（1.4.12 T0a，调研 s8 #11）。同目录的 `window-judgment.test.ts` 逐行
 * 钉住表；这里不重述表，只核对横跨各行的几条安全性质（其中一条：屏幕等着使用者就请使用者，先于它的几行是有名字的
 * 例外），并要求每个状况、动作、原因与例外都走得到（死行即失败）。乘积只取
 * `assembleWindowFacts` 交得出的组合：三种真实传输的判断事实取自宿主值；没有绑定的窗口没有清空、换会话、对话过、
 * 在等与版本旧；清空与换会话只在凭进程认得出会话的传输上、互斥，在场且跑的就是绑定会话时都不成立；没有认领时没有
 * 投递事实，已登记的窗口可以有一份签发给先前绑定的在飞投递（1.4.12 E3c）；检出的分支只在检出没了时有值。
 */

const screenOf = (facts: WindowFacts) =>
  facts.presence.kind === "present" ? facts.presence.screen : "unknown";

/** 已绑定、在场、不是自己的窗口，屏幕等着使用者（对话框、菜单、输入框里有字）。 */
const showsBlockingScreen = (facts: WindowFacts) =>
  facts.binding === "registered" &&
  !facts.self &&
  ["dialog", "menu", "input-not-empty"].includes(screenOf(facts));

/**
 * 这样的窗口不按屏幕请使用者的情形：每条是表里先于"在等使用者"的一行，按表的次序，写明它给的判断与为什么。例外里的
 * 窗口若已按屏幕请使用者，这条例外就不再需要，测试因此失败。T0a 的复看登记的两条产品缺口（被清空而持有认领时
 * 回到原对话、过期而没有在做的活时不用动）在 1.4.12 E3b 修好，它们的例外随之删掉。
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
    why: "the checkout is gone: the window is relaunched (closed first by the helper, or after the user agreed to close it), which needs no answer on the old screen",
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
    name: "switched",
    condition: "switched",
    reason: "session-switched",
    why: "the window runs another conversation: the user is asked about that",
    when: (facts) => facts.switched,
  },
];

/**
 * 手里的投递落没落地定的性质（1.4.12 E3b）：一句继续的话只给已落地而结果没导入的投递，这样的投递被带回来时总带上
 * 它；撤回只给检出没了、读得出而没落地的投递；请使用者的那个新原因只在检出没了的那一行。
 */
function deliveredWorkViolation(
  facts: WindowFacts,
  { condition, action, reason }: WindowVerdict,
): string | null {
  const workInFlight =
    facts.claimHeld && facts.delivery?.landing != null && !facts.delivery.resultImported;
  if (
    ["recover-session-and-continue", "return-to-session", "continue"].includes(action) &&
    !workInFlight
  )
    return "the continue phrase only for a landed delivery whose result is not in";
  if (["recover-session", "return-to-session-quietly"].includes(action) && workInFlight)
    return "landed work whose result is not in comes back with the continue phrase";
  if (
    action === "withdraw-delivery-and-launch" &&
    (condition !== "checkout-missing" || facts.delivery === null || facts.delivery.landing !== null)
  )
    return "withdraw only a delivery that has not landed by readable facts, where the checkout is gone";
  if (reason === "checkout-missing-holding-work" && condition !== "checkout-missing")
    return "checkout-missing-holding-work only where the checkout is gone";
  return null;
}

/**
 * 还在的窗口由谁关（1.4.12 E3c，决定 4）：助手关不掉的传输上，检出没了那一行从不在一个没人关掉的窗口旁边重开，
 * 请使用者同意关掉的那个原因只在那里。
 */
function windowCloseViolation(facts: WindowFacts, { condition, action, reason }: WindowVerdict) {
  const helperCloses = facts.transport.windowClose === "helper";
  if (
    condition === "checkout-missing" &&
    !helperCloses &&
    ["launch-and-bind", "release-claim-and-launch", "withdraw-delivery-and-launch"].includes(action)
  )
    return "a window the helper cannot close is never relaunched beside itself";
  if (
    reason === "checkout-missing-window-open" &&
    (condition !== "checkout-missing" || helperCloses)
  )
    return "checkout-missing-window-open only where the checkout is gone and the helper cannot close the window";
  return null;
}

/**
 * 等一份新信封的目标（1.4.12 E3c，H40）：放掉认领、重开并换绑之后停下的窗口没有别的事时只差重新准备，从不被判为
 * 不用动；重新准备只给这样的窗口。
 */
function earlierBindingViolation(facts: WindowFacts, { condition, action }: WindowVerdict) {
  const waits = facts.earlierBindingDelivery && !facts.claimHeld;
  if (action === "prepare-delivery" && (!waits || condition !== "nominal"))
    return "prepare-delivery only for an otherwise nominal window holding no claim whose target waits on a delivery issued to an earlier binding";
  if (waits && action === "none")
    return "a window whose target waits on a delivery issued to an earlier binding is never judged to need nothing";
  return null;
}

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
      "return-to-session-quietly",
      "restart-in-place",
      "wait-for-turn",
    ].includes(action)
  )
    return "a switched window is never driven as if the bound session were running";
  if (
    !facts.claimHeld &&
    [
      "release-claim-and-launch",
      "withdraw-delivery-and-launch",
      "recover-session-and-continue",
      "continue",
      "return-to-session",
      "return-to-session-quietly",
    ].includes(action)
  )
    return "no claim, no action that carries or releases one";
  if (facts.claimHeld && ["launch-and-bind", "adopt-session"].includes(action))
    return "a held claim is never dropped silently";
  const delivered =
    deliveredWorkViolation(facts, { condition, action, reason }) ??
    windowCloseViolation(facts, { condition, action, reason }) ??
    earlierBindingViolation(facts, { condition, action, reason });
  if (delivered !== null) return delivered;
  if (action === "continue") {
    const delivery = facts.delivery;
    const quietLanded =
      delivery?.landing != null &&
      !delivery.resultImported &&
      delivery.outsidePromptsSinceLanding === 0 &&
      delivery.nudgesSinceLanding < WINDOW_NUDGE_LIMIT &&
      delivery.quietMilliseconds >= WINDOW_STALL_QUIET_MILLISECONDS;
    const idleBound =
      facts.presence.kind === "present" &&
      facts.presence.screen === "idle" &&
      (facts.presence.sessionId === null || facts.presence.sessionId === facts.boundSessionId);
    if (!quietLanded || !idleBound || (facts.hostAwaitingUser && !facts.self))
      return "continue only into an idle bound session whose landed delivery went quiet, below the nudge limit";
  }
  if (reason === "nudges-exhausted" && condition !== "stalled")
    return "nudges-exhausted only where the window would otherwise be continued";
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
    ["return-to-session", "return-to-session-quietly"].includes(action) &&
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
  // 1.4.12 E3c（H40）：已登记、不持有认领的窗口多了"目标等着一份签发给先前绑定的投递"这一维（354,432 起）。
  equal(cells, 366_912);
  deepEqual([...seen.conditions].sort(), [...WINDOW_CONDITIONS].sort());
  deepEqual([...seen.actions].sort(), [...WAKEFLOW_WINDOW_ACTIONS].sort());
  deepEqual([...seen.reasons].sort(), [...WAKEFLOW_WINDOW_ASK_REASONS].sort());
  deepEqual(
    [...seen.blocking].sort(),
    ["asks", ...BLOCKING_SCREEN_EXCEPTIONS.map((entry) => entry.name)].sort(),
  );
});

test("投递说不出与读得出而没落地只在检出没了的那一行分开：撤回（助手关不掉窗口的传输上是请使用者同意关掉）换成请使用者，别的行不动（1.4.12 E3b：发出去而结局未定读成说不出；E3c）", () => {
  let moved = 0;
  for (const facts of product()) {
    if (!facts.claimHeld || facts.delivery === null || facts.delivery.landing !== null) continue;
    const readable = judgeWindow(facts);
    const unread = judgeWindow({ ...facts, delivery: null });
    const pair = [readable, unread].flatMap(({ condition, action, reason }) => [
      condition,
      action,
      reason,
    ]);
    if (pair.slice(0, 3).every((value, index) => value === pair[index + 3])) continue;
    deepEqual(pair, [
      "checkout-missing",
      ...(facts.transport.windowClose === "helper"
        ? ["withdraw-delivery-and-launch", null]
        : ["ask-user", "checkout-missing-window-open"]),
      "checkout-missing",
      "ask-user",
      "checkout-missing-holding-work",
    ]);
    moved += 1;
  }
  equal(moved > 0, true, "the checkout-missing row is reached");
});
