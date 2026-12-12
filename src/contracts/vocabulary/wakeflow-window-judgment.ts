/**
 * Wakeflow Contracts / Vocabulary：窗口判断的公共词汇（1.4.10 设计 4.2、4.3）。
 *
 * 登记工具的 inspect 结果给出窗口唯一的动作、"请使用者"的原因与做这个动作的步骤；tmux 窗格的观察可以带屏幕的
 * 类别。这三份闭合集在结果与请求 Schema 里以枚举出现，判断（application）、窗口传输端口（workspace）与宿主的
 * 步骤渲染（hosts）都只认这一份。
 */

/** 观察里屏幕的类别：空闲在空的输入框、在忙、对话框、菜单、输入框里有字、说不出。 */
export const WAKEFLOW_WINDOW_SCREENS = Object.freeze([
  "idle",
  "working",
  "dialog",
  "menu",
  "input-not-empty",
  "unknown",
] as const);
export type WakeflowWindowScreen = (typeof WAKEFLOW_WINDOW_SCREENS)[number];

/**
 * 一个窗口的动作，闭合的一组；手里有认领时的动作是成对的另一个。`return-to-session` 回到原来的对话并带上继续的
 * 那一句，`return-to-session-quietly` 回去而不带（手里的投递还没落地，没有可接着做的）。
 * `withdraw-delivery-and-launch`：先把还没发送的投递记下结局（发送前被拒），认领随之放掉，再照没有认领时重开、
 * 重新准备。`prepare-delivery`：窗口不持有认领，而它的目标有一份签发给了窗口先前绑定的投递（还在飞或发送前被拒）
 * ——放掉认领或撤回、重开并换绑之后步骤停下了，只差重新准备（1.4.12 E3c，H40）。值只增不改：用量记录按值记下判断，旧记录里的值仍是
 * 原来的意思。
 */
export const WAKEFLOW_WINDOW_ACTIONS = Object.freeze([
  "ask-user",
  "recover-session",
  "recover-session-and-continue",
  "launch-and-bind",
  "release-claim-and-launch",
  "withdraw-delivery-and-launch",
  "prepare-delivery",
  "adopt-session",
  "return-to-session",
  "return-to-session-quietly",
  "restart-in-place",
  "wait-for-turn",
  "continue",
  "none",
] as const);
export type WakeflowWindowAction = (typeof WAKEFLOW_WINDOW_ACTIONS)[number];

/**
 * 动作是"请使用者"时为什么。`cleared-holding-work`：窗口在持有工作认领时被清空，而这种传输上没有量过的办法回到
 * 原来的对话（1.4.10，X37）。`stale-holding-work`：窗口在旧插件下运行、持有一份已落地而结果没导入的投递（它自己的旧服务
 * 拒绝那次导入），而这种传输上助手不能原地重启它，旧进程还活着时一句继续的话只落进旧服务——由使用者决定让那个会话
 * 换到当前插件上（桌面：同意归档它，之后的 inspect 恢复它并带上继续的那一句；Codex：重启 app）（1.4.11，V2 L02 D1）。
 * `nudges-exhausted`：投递落地之后已经推过三次继续的话，它又停下了——再推一次也是同样的结果，由使用者看那个窗口
 * 决定下一步（1.4.12 E1a，L07 GP3）。`checkout-missing-holding-work`：pod 的检出没了，窗口还持有一份已落地（或落没落地
 * 读不出）的投递——那份活在没了检出的会话里，放掉认领重开会丢掉它，由使用者决定：取消这个 Demand，或同意关掉那个
 * 窗口（之后它按不在场的窗口放掉认领、重开并重新准备）。`checkout-missing-window-open`：pod 的检出没了，窗口还在
 * （或说不出），而这种传输上只有使用者同意之后才关得掉它（桌面归档会话）——由使用者同意关掉，之后它按不在场的窗口
 * 重开（1.4.12 E3c，决定 4）。
 */
export const WAKEFLOW_WINDOW_ASK_REASONS = Object.freeze([
  "observation-unavailable",
  "checkout-branch-exists",
  "session-switched",
  "cleared-holding-work",
  "stale-holding-work",
  "nudges-exhausted",
  "checkout-missing-holding-work",
  "checkout-missing-window-open",
  "dialog",
  "menu",
  "input-not-empty",
] as const);
export type WakeflowWindowAskReason = (typeof WAKEFLOW_WINDOW_ASK_REASONS)[number];
