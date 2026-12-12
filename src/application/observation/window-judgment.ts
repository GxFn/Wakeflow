import type {
  WakeflowWindowAction,
  WakeflowWindowAskReason,
  WakeflowWindowScreen,
} from "../../contracts/vocabulary/wakeflow-window-judgment.js";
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
 * | 2 | 不在场，会话还能恢复 | 把会话找回来 / 投递已落地时找回来之后带一句继续的话 |
 * | 3 | 不在场，恢复不了（没对话过、被删除、检出没了） | 重开并换绑 / 先释放认领再重开 |
 * | 4 | 检出没了（pod 的产品窗口，助手开窗口的传输） | 重开并换绑，分支还在时请使用者；不走恢复 / 发出去了、落地了或读不出请使用者，没记下发送先记下结局再重开 |
 * | 5 | 进程里换成了别的会话，是清空造成的 | 认下接替的会话 / 屏幕等着使用者先请使用者，在忙等这一轮结束，否则回到原来的会话，投递已落地时带一句继续的话（没有办法回去的传输请使用者） |
 * | 6 | 进程里换成了别的会话，不是清空（`/resume`） | 请使用者 |
 * | 7 | 版本旧了（宿主下一条消息自己换的传输：只在持有在做的活时） | 助手原地重启（从未对话过的重开）/ 在忙时等这一轮结束，否则原地重启并带一句继续的话；宿主下一条消息自己换的传输请使用者 |
 * | 8 | 在场、是绑定的会话、空闲，投递已落地而没有结果，静了一段时间，其间没有外来的提示，宿主不在等使用者 | 让它继续；推过三次之后请使用者 |
 * | 9 | 屏幕上是对话框、菜单，或输入框里有字；或者记录说宿主在等使用者（按对话框说） | 请使用者，说明是哪一种 |
 * | 10 | 以上都不是 | 不用动；目标还等着一份签发给先前绑定的投递时重新准备（没有认领时） |
 *
 * - 第 0 行在设计的十行之前：设计的表判断一个已登记的窗口，没有登记的窗口还没有身份可偏（设计第 5 节 R14 把它
 *   归到同一个判断）。助手的 `launch` 遇到已经开着、带标记的窗口会认下它，所以动作是同一个"开窗口并登记"。
 * - "会话还能恢复"排除检出没了的窗口：恢复时宿主会从远端的默认分支另建一个检出（第 4 行"不走恢复"），所以
 *   不在场又检出没了的窗口落到第 3 行重开，分支还在时同样请使用者——启动会因 `worktree-branch-exists` 拒绝。
 * - 版本旧了而从未对话过的会话不能恢复（W41）：助手的原地重启会以 `resume-never-conversed` 拒绝，动作是重开。
 * - 一句继续的话只给已落地、结果还没导入的投递（找回来、回到被清空的对话、版本旧了的重启）：认领在准备投递时就
 *   有了，那时提示还没到过窗口，对话里"当前的任务"是上一件——做完的或取消了的。没落地时只把会话带回来，准备好的
 *   投递照常送。投递事实读不出时同样不带；第 8 行读的是同一份事实，读不出期间也不让它继续，下一步由 Demand 的前沿说。
 * - 检出没了而手里有认领（第 4 行）：先看投递，再放掉任何东西。在场或说不出在不在（status 不带观察）时：落地了，那份活
 *   在没了检出的会话里，重开会丢掉它，请使用者；读不出落没落地时同样，发出去而结局未定也是读不出——发送证明不了落地，
 *   之后没有记录也证明不了没落地。没记下发送（准备好、还没发），先把那次投递照实记下（发送前失败的是被拒，认领随之
 *   放掉），再照没有认领时重开并重新准备。记下的结局若仍留着认领（落地记录到了是 accepted，发出去了是 indeterminate），
 *   步骤停下、再判断一次，那时请使用者。
 * - 版本旧了的那一行只在它有动作时才先于第 9 行：助手能原地重启，或手里有在做的活；否则这个窗口与不过期的同一个窗口
 *   一样判断（屏幕等着使用者就请使用者）。
 * - 原地重启先确认空闲：屏幕在忙就等这一轮结束，屏幕上是对话框、菜单或有字、或记录说宿主在等使用者，就请使用者
 *   （与第 9 行同一个原因）。**Controller 重启自己**是唯一的例外：它此刻正在运行这一步。从未对话过的窗口也先看屏幕：
 *   重开从关掉它开始，输入框里的字或对话框会随它一起没了（L03 G3）。
 * - 版本旧了又持有一份已落地、结果还没导入的投递（1.4.11，V2 L02 D1）：插件在原地更新之后，这个窗口自己的服务拒绝
 *   它的导入，窗口停在认领上。等它这一轮结束不会改变什么，所以只在它在忙时等；空闲时原地重启并带上继续的那一句
 *   （助手记为 Controller 推的，与回到被清空的会话同一组步骤）。宿主下一条消息才换代的传输上，旧进程可能还活着好几个
 *   小时，一句继续的话只会落进旧服务：请使用者（桌面上同意归档那个会话——归档了它就是不在场、能恢复的窗口，恢复并
 *   继续的那组步骤在当前插件上起新进程）。投递还没落地或结果已经导入时，
 *   手里的认领不是窗口在做的活：与没有认领一样原地重启（宿主自己换代的传输上这一行不成立）。
 * - 宿主在等使用者（第 9 行的记录一半）排在被清空、换了会话与版本旧了之后：被清空之后绑定会话最近一条记录是清空的
 *   结束，这个事实不成立；换了会话本来就请使用者；版本旧了的原地重启按上一条先请使用者。
 * - 丢不丢一段还能继续的对话是分界线：保留对话的动作归 Controller；`/resume` 换进来的对话可能是使用者自己的，
 *   认下它就成了角色窗口，所以请使用者。
 * - 重新准备（1.4.12 E3c，H40）：放掉认领、重开并换绑之后步骤停下，目标仍在投递已准备、已接受或说不定的阶段，那份
 *   投递签发给了窗口先前的绑定，再也等不到结局或导入；窗口本身没有别的事要做时只差重新准备这一步。它在最后一行：
 *   窗口不在、等着使用者、版本旧了要重启时先做那些，做完再判断就到这里。
 */

type WindowScreen = WakeflowWindowScreen;
type WindowAction = WakeflowWindowAction;
type WindowAskReason = WakeflowWindowAskReason;

/**
 * 窗口在不在场。`unknown`：没有观察，记录也说不定（status 不带观察；inspect 没有带）；`unobservable`：去观察了，
 * 读不出或没有覆盖这个窗口；`absent`：确定不在了，会话能不能恢复；`present`：在，进程跑的是哪个会话（说不出为
 * null）、屏幕是哪一类。
 */
export type WindowPresence =
  | Readonly<{ kind: "unknown" }>
  | Readonly<{ kind: "unobservable" }>
  | Readonly<{ kind: "absent"; resumable: boolean }>
  | Readonly<{ kind: "present"; sessionId: string | null; screen: WindowScreen }>;

/**
 * 手里那份认领的投递（第 8 行）：落地的那条 hook 记录与它的时刻（还没落地为 null）、这份认领的结果导入了没有、
 * 落地之后会话里不是 Controller 发的提示条数与 Controller 推过的续跑短句条数（与评审单元同一个归类）、会话静了多久。
 */
export interface WindowDeliveryFacts {
  readonly landing: Readonly<{ recordId: string; recordedAt: string }> | null;
  readonly resultImported: boolean;
  readonly outsidePromptsSinceLanding: number;
  readonly nudgesSinceLanding: number;
  readonly quietMilliseconds: number;
}

/**
 * 判断读的传输事实：原地重启怎么做、窗口由谁开、还在的窗口由谁关、持有认领时被清空的窗口能不能回到原来的对话
 * （宿主值里的传输条目；共享代码不认传输名）。
 */
export type WindowJudgmentTransport = Pick<
  WakeflowHostTransport,
  "restartInPlace" | "windowLaunch" | "windowClose" | "clearedSessionReturn"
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
  /**
   * 记录说宿主在等使用者（A7：绑定会话最近一条记录是空闲提示以外的通知，等权限、登录或用量提示；1.4.10）。与屏幕的
   * 类别并列：它在每种传输上都有，桌面的会话清单说不出这一点。
   */
  readonly hostAwaitingUser: boolean;
  /** 会话在旧制品下启动、此后没有重启过（`deriveWindowRuntime` 判为 stale）。 */
  readonly stale: boolean;
  /** pod 产品窗口当前绑定那一代回执的检出；不是开着的 worktree pod 的产品窗口为 not-applicable。 */
  readonly checkout: "present" | "missing" | "unknown" | "not-applicable";
  /** 检出没了时它的分支还在不在仓库里。 */
  readonly checkoutBranch: "present" | "absent" | "unknown";
  readonly claimHeld: boolean;
  /** 认领的投递事实；没有认领或这一批不读时为 null。 */
  readonly delivery: Readonly<WindowDeliveryFacts> | null;
  /**
   * 不持有认领的已登记窗口：它的目标有一份签发给了窗口先前绑定、准备换得掉的投递（还在飞或发送前被拒，
   * `targetAwaitingNewEnvelope`，1.4.12 E3c，H40）。别的窗口为 false。
   */
  readonly earlierBindingDelivery: boolean;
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

export interface WindowVerdict {
  readonly condition: WindowCondition;
  readonly action: WindowAction;
  /** 动作是"请使用者"时为什么；其余为 null。 */
  readonly reason: WindowAskReason | null;
}

/**
 * 投递落地之后静多久才让它继续（第 8 行）。暂定十分钟：短于设计 4.4 的一次性唤醒（约二十分钟），长于一轮正常
 * 回答的停顿；现场量过之后再调。结果评审也读它：完成记录没来时，再做一遍等读的会话静满这一段才准入
 * （`deriveCompletionQuiet`，1.4.12 E1c），调它时两处一起动。
 */
export const WINDOW_STALL_QUIET_MILLISECONDS = 10 * 60 * 1000;

/**
 * 一份投递落地之后至多推几次继续的话（第 8 行；1.4.12 E1a，L07 GP3）。推过这么多次它仍停下，再推也一样：请使用者
 * （`nudges-exhausted`）。次数就是落地之后目标会话里认作 Controller 推的提示条数，从已有的记录数，不另存。
 */
export const WINDOW_NUDGE_LIMIT = 3;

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

/**
 * 窗口在等着使用者的那一种：屏幕上的对话框、菜单、输入框里有字，或者记录说宿主在等使用者（宿主自己的提示，按对话框
 * 说，1.4.10）。屏幕说得出时用屏幕的那一种。没有为 null。
 */
function awaitingUserReason(facts: Readonly<WindowFacts>): WindowAskReason | null {
  return BLOCKING_SCREENS[screenOf(facts)] ?? (recordsSayAwaitingUser(facts) ? "dialog" : null);
}

/**
 * 记录里的"宿主在等使用者"算不算数。那条通知只被会话的下一条记录清掉，而使用者答复之后到这一轮结束之间宿主不写
 * 记录：答复过、正在接着做的窗口，记录里仍然是"在等"。所以有两种情形不算——正在发起这次调用的窗口自己（它在跑），
 * 与观察看到正在工作的窗口。屏幕是空闲的输入框时仍然算：通知之后没有"一轮结束"的记录而回到了输入框，是使用者
 * 拒绝或打断了那一步，该由他来说下一步。
 */
function recordsSayAwaitingUser(facts: Readonly<WindowFacts>): boolean {
  return facts.hostAwaitingUser && !facts.self && screenOf(facts) !== "working";
}

function resumable(facts: Readonly<WindowFacts>): boolean {
  return (
    facts.presence.kind === "absent" && facts.presence.resumable && facts.checkout !== "missing"
  );
}

/** 检出没了而分支还在：启动会拒绝，先请使用者。 */
function checkoutBranchBlocks(facts: Readonly<WindowFacts>): boolean {
  return facts.checkout === "missing" && facts.checkoutBranch === "present";
}

/** 重开并换绑（不在场的窗口）；手里有认领时先释放它。 */
function relaunch(facts: Readonly<WindowFacts>): Outcome {
  if (checkoutBranchBlocks(facts)) return ask("checkout-branch-exists");
  return byClaim("launch-and-bind", "release-claim-and-launch")(facts);
}

/** 手里的认领是窗口在做的活：它的投递落地了，结果还没导入（说不出投递事实时不算）。 */
function deliveredWorkInFlight(facts: Readonly<WindowFacts>): boolean {
  return (
    facts.claimHeld &&
    facts.delivery !== null &&
    facts.delivery.landing !== null &&
    !facts.delivery.resultImported
  );
}

/**
 * 检出没了的窗口还在或说不出在不在：手里有认领时先看投递。落地了或读不出（发出去而结局未定也是），请使用者。助手
 * 关不掉还在的窗口的传输上（桌面归档要使用者同意）接着请使用者同意关掉它，关掉之后按不在场的窗口重开（1.4.12 E3c，
 * 决定 4）；助手关得掉时没有认领就关掉重开，没记下发送先照实记下结局再重开。
 */
function relaunchMissingCheckout(facts: Readonly<WindowFacts>): Outcome {
  if (checkoutBranchBlocks(facts)) return ask("checkout-branch-exists");
  if (facts.claimHeld && (facts.delivery === null || facts.delivery.landing !== null))
    return ask("checkout-missing-holding-work");
  if (facts.transport.windowClose !== "helper") return ask("checkout-missing-window-open");
  return plain(facts.claimHeld ? "withdraw-delivery-and-launch" : "launch-and-bind");
}

/**
 * 助手原地重启：先确认空闲（Controller 重启自己除外）——屏幕等着使用者就请使用者，在忙就等这一轮结束；从未对话过的
 * 重开（手里有认领时投递还没落地，等它）；持有在做的活时重启带上继续的那一句。
 */
function restartByHelper(facts: Readonly<WindowFacts>): Outcome {
  if (!facts.self) {
    const blocking = awaitingUserReason(facts);
    if (blocking !== null) return ask(blocking);
    if (screenOf(facts) === "working") return plain("wait-for-turn");
  }
  if (!facts.conversed) return plain(facts.claimHeld ? "wait-for-turn" : "launch-and-bind");
  return plain(deliveredWorkInFlight(facts) ? "return-to-session" : "restart-in-place");
}

/**
 * 被清空（第 5 行）：没有认领时认下接替的会话（不往窗口里打字）；手里有认领时在途的投递属于原来的对话，没有量过
 * 办法回去的传输请使用者（桌面）；能回去的传输上屏幕等着使用者先请使用者、在忙就等这一轮结束（助手只在空闲时回去，
 * 否则以 window-busy 拒绝），否则回去，投递已落地时带上继续的那一句。
 */
function clearedAction(facts: Readonly<WindowFacts>): Outcome {
  if (!facts.claimHeld) return plain("adopt-session");
  if (facts.transport.clearedSessionReturn !== "helper") return ask("cleared-holding-work");
  const blocking = awaitingUserReason(facts);
  if (blocking !== null) return ask(blocking);
  if (screenOf(facts) === "working") return plain("wait-for-turn");
  return plain(deliveredWorkInFlight(facts) ? "return-to-session" : "return-to-session-quietly");
}

/** 版本旧了的那一行有动作：助手能原地重启，或手里有在做的活。 */
function staleActs(facts: Readonly<WindowFacts>): boolean {
  return (
    facts.stale && (facts.transport.restartInPlace === "helper" || deliveredWorkInFlight(facts))
  );
}

/**
 * 宿主下一条消息才换代的传输上只有持有在做的活时走到这里：在忙等这一轮结束，屏幕等着使用者照它说，否则请使用者
 * 让那个会话换到当前插件上（`stale-holding-work`）。
 */
function staleAction(facts: Readonly<WindowFacts>): Outcome {
  if (facts.transport.restartInPlace === "helper") return restartByHelper(facts);
  const blocking = awaitingUserReason(facts);
  if (blocking !== null) return ask(blocking);
  return screenOf(facts) === "working" ? plain("wait-for-turn") : ask("stale-holding-work");
}

/** 投递落地了、结果没导入、其间没有外来的提示、静够了（第 8 行的投递一半）。 */
function deliveryStalled(delivery: Readonly<WindowDeliveryFacts> | null): boolean {
  if (delivery === null) return false;
  return (
    delivery.landing !== null &&
    !delivery.resultImported &&
    delivery.outsidePromptsSinceLanding === 0 &&
    delivery.quietMilliseconds >= WINDOW_STALL_QUIET_MILLISECONDS
  );
}

/**
 * 第 8 行：宿主在等使用者时不成立（落到第 9 行请使用者），不往等着权限的提示里推字。观察说不出窗口里跑的是哪个
 * 会话时（桌面的会话清单认的是桌面会话，不是里面的会话）不因此否定：被清空与换了会话在前两行已经按记录排除，
 * 走到这一行，记录认的就是绑定的那个会话。
 */
function stalled(facts: Readonly<WindowFacts>): boolean {
  return (
    facts.claimHeld &&
    !recordsSayAwaitingUser(facts) &&
    facts.presence.kind === "present" &&
    (facts.presence.sessionId === null || facts.presence.sessionId === facts.boundSessionId) &&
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
    act: (facts) =>
      plain(deliveredWorkInFlight(facts) ? "recover-session-and-continue" : "recover-session"),
  },
  {
    condition: "absent-not-resumable",
    holds: (facts) => facts.presence.kind === "absent",
    act: relaunch,
  },
  {
    condition: "checkout-missing",
    holds: (facts) => facts.checkout === "missing" && facts.transport.windowLaunch === "helper",
    act: relaunchMissingCheckout,
  },
  { condition: "cleared", holds: (facts) => facts.cleared, act: clearedAction },
  {
    condition: "switched",
    holds: (facts) => facts.switched,
    act: () => ask("session-switched"),
  },
  { condition: "stale", holds: staleActs, act: staleAction },
  {
    condition: "stalled",
    holds: stalled,
    act: (facts) =>
      (facts.delivery?.nudgesSinceLanding ?? 0) >= WINDOW_NUDGE_LIMIT
        ? ask("nudges-exhausted")
        : plain("continue"),
  },
  {
    condition: "awaiting-user",
    holds: (facts) => awaitingUserReason(facts) !== null,
    act: (facts) => ask(awaitingUserReason(facts) ?? "observation-unavailable"),
  },
  {
    condition: "nominal",
    holds: () => true,
    act: (facts) =>
      plain(facts.earlierBindingDelivery && !facts.claimHeld ? "prepare-delivery" : "none"),
  },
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
