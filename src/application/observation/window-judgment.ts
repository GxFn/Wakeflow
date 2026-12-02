import type { WakeflowHostTransport } from "../../workspace/host/wakeflow-host.js";

/**
 * Wakeflow Application / Observation：一个窗口该做哪一个动作（1.4.10 设计 4.2；挑错 F6、F7）。
 *
 * 判断是事实上的一个纯函数：`facts → { condition, action, reason }`。状况按下面这张表的次序取第一个成立的，动作是
 * 一组闭合的值，"请使用者"带它的原因。表是数据：每一行一个状况、一个成立条件、一个动作列（手里有认领时动作不同
 * 的行写两个），求值只是从上往下找第一个成立的行。下一批把一份观察交进来（窗口在不在、跑的是哪个会话、屏幕是
 * 哪一类），表不用改。
 *
 * | 行 | 状况 | 动作（没有认领 / 有认领） |
 * | --- | --- | --- |
 * | 0 | 没有登记（R14：认下或重开，同一个判断） | 开窗口并登记 / 先释放认领再开 |
 * | 1 | 观察不了（登记表读不出，或宿主的观察读不出） | 请使用者 |
 * | 2 | 不在场，会话还能恢复 | 把会话找回来 / 找回来之后带一句继续的话 |
 * | 3 | 不在场，恢复不了（没对话过、被删除、检出没了） | 重开并换绑 / 先释放认领再重开 |
 * | 4 | 检出没了（pod 的产品窗口，助手开窗口的传输） | 重开并换绑，分支还在时请使用者；不走恢复 |
 * | 5 | 进程里换成了别的会话，是清空造成的 | 认下接替的会话 / 回到原来的会话接着做 |
 * | 6 | 进程里换成了别的会话，不是清空（`/resume`） | 请使用者 |
 * | 7 | 版本旧了 | 助手原地重启（从未对话过的重开）/ 等它这一轮结束；宿主下一条消息自己换的传输不用动 |
 * | 8 | 在场、是绑定的会话、空闲，投递已落地而没有结果，静了一段时间，其间没有外来的提示 | 让它继续 |
 * | 9 | 屏幕上是对话框、菜单，或输入框里有字 | 请使用者，说明是哪一种 |
 * | 10 | 以上都不是 | 不用动 |
 *
 * - 第 0 行在设计的十行之前：设计的表判断一个已登记的窗口，没有登记的窗口还没有身份可偏（设计第 5 节 R14 把它
 *   归到同一个判断）。助手的 `launch` 遇到已经开着、带标记的窗口会认下它，所以动作是同一个"开窗口并登记"。
 * - "会话还能恢复"排除检出没了的窗口：恢复时宿主会从远端的默认分支另建一个检出（第 4 行"不走恢复"），所以
 *   不在场又检出没了的窗口落到第 3 行重开，分支还在时同样请使用者——启动会因 `worktree-branch-exists` 拒绝。
 * - 版本旧了而从未对话过的会话不能恢复（W41）：助手的原地重启会以 `resume-never-conversed` 拒绝，动作是重开。
 * - 原地重启先确认空闲：屏幕在忙就等这一轮结束，屏幕上是对话框、菜单或有字就请使用者（与第 9 行同一个原因）。
 *   **Controller 重启自己**是唯一的例外：它此刻正在运行这一步。
 * - 丢不丢一段还能继续的对话是分界线：保留对话的动作归 Controller；`/resume` 换进来的对话可能是使用者自己的，
 *   认下它就成了角色窗口，所以请使用者。
 */

/** 观察里屏幕的类别；`unknown` 是观察没有说。 */
export type WindowScreen = "idle" | "working" | "dialog" | "menu" | "input-not-empty" | "unknown";

/**
 * 窗口在不在场。`unknown`：没有观察，记录也说不定（这一批里 status 与 inspect 都不带观察）；`unobservable`：
 * 去观察了，读不出；`absent`：确定不在了，会话能不能恢复；`present`：在，进程跑的是哪个会话、屏幕是哪一类。
 */
export type WindowPresence =
  | Readonly<{ kind: "unknown" }>
  | Readonly<{ kind: "unobservable" }>
  | Readonly<{ kind: "absent"; resumable: boolean }>
  | Readonly<{ kind: "present"; sessionId: string | null; screen: WindowScreen }>;

/** 手里那份认领的投递：落地了没有、结果导入了没有、落地之后外来的提示数、静了多久。 */
export interface WindowDeliveryFacts {
  readonly landed: boolean;
  readonly resultImported: boolean;
  readonly outsidePromptsSinceLanding: number;
  readonly quietMilliseconds: number;
}

/** 判断读的传输事实：原地重启怎么做、窗口由谁开（宿主值里的传输条目；共享代码不认传输名）。 */
export type WindowJudgmentTransport = Pick<
  WakeflowHostTransport,
  "restartInPlace" | "windowLaunch"
>;

export interface WindowFacts {
  readonly binding: "registered" | "unregistered" | "unobserved";
  /** 绑定的会话；没有绑定为 null。 */
  readonly boundSessionId: string | null;
  /** 被判断的就是调用者自己的窗口（Controller 重启自己不先确认空闲）。 */
  readonly self: boolean;
  readonly presence: WindowPresence;
  /** 绑定会话被清空，同一个进程里接着它的会话没有绑定（第 5 行）。 */
  readonly cleared: boolean;
  /** 进程里换成了别的、没有绑定的会话，不是清空（第 6 行）。 */
  readonly switched: boolean;
  /** 绑定会话对话过（W41）。 */
  readonly conversed: boolean;
  /** 会话在旧制品下启动、此后没有重启过（`deriveWindowRuntime` 判为 stale）。 */
  readonly stale: boolean;
  /** pod 产品窗口当前绑定那一代回执的检出；不是开着的 worktree pod 的产品窗口为 not-applicable。 */
  readonly checkout: "present" | "missing" | "unknown" | "not-applicable";
  /** 检出没了时它的分支还在不在仓库里。 */
  readonly checkoutBranch: "present" | "absent" | "unknown";
  readonly claimHeld: boolean;
  /** 认领的投递事实；没有认领或这一批不读时为 null。 */
  readonly delivery: Readonly<WindowDeliveryFacts> | null;
  readonly transport: Readonly<WindowJudgmentTransport>;
}

export const WINDOW_CONDITIONS = Object.freeze([
  "unregistered",
  "unobservable",
  "absent-resumable",
  "absent-not-resumable",
  "checkout-missing",
  "cleared",
  "switched",
  "stale",
  "stalled",
  "awaiting-user",
  "nominal",
] as const);
export type WindowCondition = (typeof WINDOW_CONDITIONS)[number];

export const WINDOW_ACTIONS = Object.freeze([
  "ask-user",
  "recover-session",
  "recover-session-and-continue",
  "launch-and-bind",
  "release-claim-and-launch",
  "adopt-session",
  "return-to-session",
  "restart-in-place",
  "wait-for-turn",
  "continue",
  "none",
] as const);
export type WindowAction = (typeof WINDOW_ACTIONS)[number];

export const WINDOW_ASK_REASONS = Object.freeze([
  "observation-unavailable",
  "checkout-branch-exists",
  "session-switched",
  "dialog",
  "menu",
  "input-not-empty",
] as const);
export type WindowAskReason = (typeof WINDOW_ASK_REASONS)[number];

export interface WindowVerdict {
  readonly condition: WindowCondition;
  readonly action: WindowAction;
  /** 动作是"请使用者"时为什么；其余为 null。 */
  readonly reason: WindowAskReason | null;
}

/**
 * 投递落地之后静多久才让它继续（第 8 行）。暂定十分钟：短于设计 4.4 的一次性唤醒（约二十分钟），长于一轮正常
 * 回答的停顿；现场量过之后再调。
 */
export const WINDOW_STALL_QUIET_MILLISECONDS = 10 * 60 * 1000;

type Outcome = Readonly<Pick<WindowVerdict, "action" | "reason">>;

interface WindowRule {
  readonly condition: WindowCondition;
  readonly holds: (facts: Readonly<WindowFacts>) => boolean;
  readonly act: (facts: Readonly<WindowFacts>) => Outcome;
}

function plain(action: Exclude<WindowAction, "ask-user">): Outcome {
  return { action, reason: null };
}

function ask(reason: WindowAskReason): Outcome {
  return { action: "ask-user", reason };
}

/** 动作列：没有认领时一个动作，手里有认领时另一个。 */
function byClaim(
  free: Exclude<WindowAction, "ask-user">,
  held: Exclude<WindowAction, "ask-user">,
): (facts: Readonly<WindowFacts>) => Outcome {
  return (facts) => plain(facts.claimHeld ? held : free);
}

const BLOCKING_SCREENS: Readonly<Record<WindowScreen, WindowAskReason | null>> = Object.freeze({
  idle: null,
  working: null,
  dialog: "dialog",
  menu: "menu",
  "input-not-empty": "input-not-empty",
  unknown: null,
});

function screenOf(facts: Readonly<WindowFacts>): WindowScreen {
  return facts.presence.kind === "present" ? facts.presence.screen : "unknown";
}

/** 屏幕上等着使用者的那一种（对话框、菜单、输入框里有字）；没有为 null。 */
function blockingScreen(facts: Readonly<WindowFacts>): WindowAskReason | null {
  return BLOCKING_SCREENS[screenOf(facts)];
}

function resumable(facts: Readonly<WindowFacts>): boolean {
  return (
    facts.presence.kind === "absent" && facts.presence.resumable && facts.checkout !== "missing"
  );
}

/** 重开并换绑；检出没了而分支还在时启动会拒绝，先请使用者。 */
function relaunch(facts: Readonly<WindowFacts>): Outcome {
  if (facts.checkout === "missing" && facts.checkoutBranch === "present") {
    return ask("checkout-branch-exists");
  }
  return byClaim("launch-and-bind", "release-claim-and-launch")(facts);
}

/** 助手原地重启：有活等这一轮结束，从未对话过的重开，先确认空闲（Controller 重启自己除外）。 */
function restartByHelper(facts: Readonly<WindowFacts>): Outcome {
  if (facts.claimHeld) return plain("wait-for-turn");
  if (!facts.conversed) return plain("launch-and-bind");
  if (facts.self) return plain("restart-in-place");
  const blocking = blockingScreen(facts);
  if (blocking !== null) return ask(blocking);
  return plain(screenOf(facts) === "working" ? "wait-for-turn" : "restart-in-place");
}

function staleAction(facts: Readonly<WindowFacts>): Outcome {
  return facts.transport.restartInPlace === "helper" ? restartByHelper(facts) : plain("none");
}

/** 投递落地了、结果没导入、其间没有外来的提示、静够了（第 8 行的投递一半）。 */
function deliveryStalled(delivery: Readonly<WindowDeliveryFacts> | null): boolean {
  if (delivery === null) return false;
  return (
    delivery.landed &&
    !delivery.resultImported &&
    delivery.outsidePromptsSinceLanding === 0 &&
    delivery.quietMilliseconds >= WINDOW_STALL_QUIET_MILLISECONDS
  );
}

function stalled(facts: Readonly<WindowFacts>): boolean {
  return (
    facts.claimHeld &&
    facts.presence.kind === "present" &&
    facts.presence.sessionId === facts.boundSessionId &&
    facts.presence.screen === "idle" &&
    deliveryStalled(facts.delivery)
  );
}

/** 这张表就是判断：从上往下第一个成立的行给出状况与动作；最后一行总成立。 */
export const WINDOW_JUDGMENT_TABLE: readonly Readonly<WindowRule>[] = Object.freeze([
  {
    condition: "unregistered",
    holds: (facts) => facts.binding === "unregistered",
    act: byClaim("launch-and-bind", "release-claim-and-launch"),
  },
  {
    condition: "unobservable",
    holds: (facts) => facts.binding === "unobserved" || facts.presence.kind === "unobservable",
    act: () => ask("observation-unavailable"),
  },
  {
    condition: "absent-resumable",
    holds: resumable,
    act: byClaim("recover-session", "recover-session-and-continue"),
  },
  {
    condition: "absent-not-resumable",
    holds: (facts) => facts.presence.kind === "absent",
    act: relaunch,
  },
  {
    condition: "checkout-missing",
    holds: (facts) => facts.checkout === "missing" && facts.transport.windowLaunch === "helper",
    act: relaunch,
  },
  {
    condition: "cleared",
    holds: (facts) => facts.cleared,
    act: byClaim("adopt-session", "return-to-session"),
  },
  {
    condition: "switched",
    holds: (facts) => facts.switched,
    act: () => ask("session-switched"),
  },
  { condition: "stale", holds: (facts) => facts.stale, act: staleAction },
  { condition: "stalled", holds: stalled, act: () => plain("continue") },
  {
    condition: "awaiting-user",
    holds: (facts) => blockingScreen(facts) !== null,
    act: (facts) => ask(blockingScreen(facts) ?? "observation-unavailable"),
  },
  { condition: "nominal", holds: () => true, act: () => plain("none") },
]);

export function judgeWindow(facts: Readonly<WindowFacts>): Readonly<WindowVerdict> {
  for (const rule of WINDOW_JUDGMENT_TABLE) {
    if (!rule.holds(facts)) continue;
    const outcome = rule.act(facts);
    return Object.freeze({ condition: rule.condition, ...outcome });
  }
  // 最后一行总成立；走到这里说明表被改坏了。
  return Object.freeze({ condition: "nominal", action: "none", reason: null });
}
