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

/** 一个窗口的动作，闭合的一组；手里有认领时的动作是成对的另一个。 */
export const WAKEFLOW_WINDOW_ACTIONS = Object.freeze([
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
export type WakeflowWindowAction = (typeof WAKEFLOW_WINDOW_ACTIONS)[number];

/**
 * 动作是"请使用者"时为什么。`cleared-holding-work`：窗口在持有工作认领时被清空，而这种传输上没有量过的办法回到
 * 原来的对话（1.4.10，X37）。`stale-holding-work`：窗口在旧插件下运行、持有一份已落地而结果没导入的投递（它自己的旧服务
 * 拒绝那次导入），而这种传输上助手不能原地重启它，旧进程还活着时一句继续的话只落进旧服务——由使用者决定让那个会话
 * 换到当前插件上（桌面：同意归档它，之后的 inspect 恢复它并带上继续的那一句；Codex：重启 app）（1.4.11，V2 L02 D1）。
 * `nudges-exhausted`：投递落地之后已经推过三次继续的话，它又停下了——再推一次也是同样的结果，由使用者看那个窗口
 * 决定下一步（1.4.12 E1a，L07 GP3）。
 */
export const WAKEFLOW_WINDOW_ASK_REASONS = Object.freeze([
  "observation-unavailable",
  "checkout-branch-exists",
  "session-switched",
  "cleared-holding-work",
  "stale-holding-work",
  "nudges-exhausted",
  "dialog",
  "menu",
  "input-not-empty",
] as const);
export type WakeflowWindowAskReason = (typeof WAKEFLOW_WINDOW_ASK_REASONS)[number];
