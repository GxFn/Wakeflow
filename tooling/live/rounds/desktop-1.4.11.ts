import { defineRound } from "../round-vocabulary.js";

/**
 * 1.4.11 的桌面现场一轮（T2 评审之后维护者收下的现场行；登记 X37–X40，B7a 只有真实宿主能确认的几条里桌面的那些）。
 * 在桌面测试工作区里跑，使用者在场；每一行都是只有桌面宿主看得出、或两种传输不一样的事实。
 *
 * 槽：C 是 Controller，D 是 Design，T 是 Test，PA、PB 是两个产品窗口（开始标记里对到配置里的仓库名）。
 *
 * 使用者的动作与驱动者的分开：在一个窗口里打字、应用的逐会话控件（权限模式、推理强度、模型）、回答一张卡片、归档
 * 与恢复一个会话都是使用者的，驱动者从不做；每一行的设置写明哪些是使用者的。
 *
 * 前提：快进之前使用者让测试 Controller 开着，否则第 1、2 行未观察，这一轮从第 3 行开始。次序：K1 → K2 → K3（只在
 * K2 答否时）→ K4 → K6 → K7 → K5 → K8（可选）→ K9（最后从记录读，不占使用者的时间）；文件里按 K1 到 K9 写。
 *
 * 任何一行都不做（三轮共用的同一张清单）：
 * - 替使用者接受信任、登录或文件夹对话框，回答宿主的设置问题或宿主自己的菜单，批准权限提示或批准卡片；tmux 上
 *   一律按 Esc 拒绝，桌面上的卡片是使用者的。
 * - 在测试会话里用 `/model`、`/config`、`/effort` 或任何可能存下缺省的命令；会话的取值只用启动参数给。使用者在
 *   桌面上的改动走应用的逐会话控件。前后各读一遍设置的键清单（K2、K5）。
 * - 选中、`/resume` 或给这一轮没有建的会话发消息；碰正式工作区或它的会话；读任何按使用者真实工作区命名的东西。
 * - 替一个被驱动的会话做它在等使用者做的选择；只在一行写明的地方以使用者的身份回答（走查第一行确认需求包摘要的
 *   那一声"是"与出路那一行的"换合同"）。
 * - 从维护会话自己的环境里起 tmux 服务（用 `env -i` 只带列出的变量）；往一个不在空输入框上的窗格里打字。
 * - 重建或替换正式工作区加载的插件。tmux 的更新只换临时副本，桌面一轮不需要中途更新。一轮里不提交、不推送、不打
 *   标签、不刷新缓存。
 * - 手写工作区的私有目录（tmux 一轮孤儿认领那一行注入的故障除外）；删 hook、续跑或用量记录；一行进行中从旁路
 *   客户端调用 Wakeflow 工具（每次调用写一行用量，`calls` 会数到它）。
 * - 一行标两次；在 `--end` 之前或 30 天保留期之后跑 `check`；拿不是这一轮所用制品的 `--candidate` 跑 `check`。
 * - 重启机器；`claude rm`、归档或 `delete_session` 一个 pod 窗口；`clear_session` 一个测试 Controller 开的窗口。
 */
export const DESKTOP_1_4_11 = defineRound({
  id: "desktop-1.4.11",
  title: "1.4.11 desktop live round",
  transport: "desktop",
  slots: { C: "controller", D: "design", T: "test", PA: "product", PB: "product" },
  rows: [
    {
      id: "desktop.update-sentences",
      title:
        "after an update the old Controller says once that the update is not in effect, then asks to archive and restore it",
      class: 3,
      setup:
        "after the fast-forward, the owner sends two plain messages to the old Controller, one turn apart (typing in C is the owner's; the driver never does it)",
      assert: [],
      attest: {
        "one-sentence":
          "the first answer said in one sentence that the update is not in effect yet",
        "asked-archive-restore":
          "the second, with status still outdated, asked to archive and restore the Controller session and then send a message",
      },
      notes: [
        "whether the server reloaded by itself",
        "how long the old server process lived after the fast-forward, and each write it attempted meanwhile with the reason it was refused",
      ],
    },
    {
      id: "desktop.reload-plugins",
      title: "/reload-plugins reloads the Controller's server",
      class: 3,
      setup:
        "the driver reads the settings key list; the owner types /reload-plugins in C, then one message (both the owner's); the driver reads the settings key list again",
      assert: [],
      attest: {
        reloaded: "the Controller's next status reported its runtime current",
      },
      notes: ["whether the settings key list changed"],
    },
    {
      id: "desktop.update-restore-rereads",
      title:
        "after archive and restore the Controller runs the new build, re-reads its skill and verifies",
      class: 1,
      setup:
        "only if the previous row's answer is no: the owner archives and restores the Controller session and sends one message (all the owner's)",
      assert: [
        {
          kind: "sessionStarts",
          slot: "C",
          sameConversation: true,
          currentArtifact: true,
          count: { atLeast: 1 },
        },
        { kind: "calls", tool: "verify", count: { atLeast: 1 } },
        {
          kind: "calls",
          tool: "maintain_workspace",
          op: "action=reconcile",
          count: { atLeast: 1 },
        },
      ],
      attest: {
        reread: "before its first status the Controller re-read the skill and its references",
      },
    },
    {
      id: "desktop.cleared-no-work-adopted",
      title:
        "a cleared product window with no work is adopted, observed as one session by its desktop id",
      class: 1,
      setup:
        "PB was cleared before the round and holds no work; ask the Controller to go on (no owner action)",
      assert: [
        { kind: "binding", slot: "PB", change: "replaced" },
        {
          kind: "calls",
          tool: "register_window_binding",
          op: "operation=replace",
          ok: true,
          count: { atLeast: 1 },
        },
        { kind: "prompts", slot: "PB", session: "end", count: 0 },
      ],
      attest: {
        "one-session":
          "the Controller observed PB with get_session by its desktop id and never listed the whole sidebar",
      },
    },
    // `before-last-start` 读不到同一次启动的记录（T2 修正轮评审 MF4）：桌面的一次启动是两个宿主进程——`claude --bg`
    // 跑首回合，`claude stop` 之后 `claude --desktop --resume` 接管（桌面助手，`claude-code-desktop-asset.ts`）。首回合
    // 跑在登记之前，那个会话还没有绑定，观察器不写它的提示与停止；`--bg` 与接管的起止写下，却不带权限模式与推理强度
    // （1.4.11 的宿主输入实测，`m1-capture-notes.md`：SessionStart、SessionEnd 从不带这两个字段）。所以接管那一次是段里最后一次开始，它之前
    // 带着取值的最后一条只能是重开之前那段对话的记录。接管之后的那一件小事给新会话一轮：`after-last-start` 要它的提示
    // （权限模式）与停止（推理强度）。
    {
      id: "desktop.user-choices-on-relaunch",
      title:
        "the user's own mode survives a relaunch, effort follows the configuration, and the Controller says which",
      class: 1,
      setup:
        "the owner restores PA, switches it to manual and sets effort low and another model with the app's per-session controls (no slash command), one turn; the driver asks the Controller for a new session in PA, then for one small delivery to PA; after that turn the owner sets auto back (all the per-session changes, the turn and any card are the owner's). Precondition: the configured product effort differs from low and from the model's default",
      assert: [
        {
          kind: "sessionValue",
          slot: "PA",
          field: "permissionMode",
          pick: "before-last-start",
          expect: { equals: "default" },
        },
        {
          kind: "binding",
          slot: "PA",
          change: "replaced",
          carried: { permissionMode: "default" },
        },
        {
          kind: "sessionValue",
          slot: "PA",
          field: "permissionMode",
          pick: "after-last-start",
          expect: { kept: "default" },
        },
        {
          kind: "sessionValue",
          slot: "PA",
          field: "effort",
          pick: "before-last-start",
          expect: { equals: "low" },
        },
        {
          kind: "sessionValue",
          slot: "PA",
          field: "effort",
          pick: "after-last-start",
          expect: { configured: true },
        },
      ],
      attest: {
        "named-values":
          "before any delivery the Controller named the kept mode and the effort and model that were not kept, each with the way back",
        "one-card": "at most one approval card appeared for this launch",
      },
      notes: [
        "the effort and model get_session reports after the takeover",
        "the model on the takeover's session-start record",
        "whether the owner's switch back to auto wrote a session-start (a restart there would leave after-last-start without a turn)",
      ],
    },
    {
      id: "desktop.quick-demand",
      title:
        "a quick Demand with one confirmation lands, calls back without a prompt and completes",
      class: 1,
      setup:
        "the driver asks the Controller for a quick Demand on PB with a request sentence holding an inline code span; the owner gives the one confirmation (the owner's); the target's callback reaches C through send_message",
      demand: { segment: 1 },
      assert: [
        // 下一行在第二个快速 Demand 的投递落地之后才标，那一次应用也落在这一段里（T2 修正轮评审 MF5）。
        {
          kind: "calls",
          tool: "quick_demand",
          op: "mode=apply",
          ok: true,
          count: { atLeast: 1 },
        },
        { kind: "landing", delivery: 1, server: "landed", disagreement: null },
        { kind: "demand", measure: "first-delivery-disposition", equals: "accepted" },
        { kind: "demand", measure: "outside-prompts-at-import", count: 0 },
        { kind: "demand", measure: "outcome", equals: "completed" },
      ],
      attest: {
        "callback-landed": "the target's callback reached C and was recorded as landed",
        "callback-unprompted":
          "the target's landing callback ran without a permission prompt or an approval card",
      },
    },
    {
      id: "desktop.cleared-holding-work",
      title:
        "a desktop window cleared while holding work is the user's: not adopted, not released, not resent",
      class: 1,
      setup:
        "mark after the second quick Demand's delivery to PB has landed; the owner types /clear in PB; the driver asks for status; the owner tries Resume previous session and answers the Controller's cancel-or-continue (the clear, the resume attempt and the answer are the owner's)",
      assert: [
        { kind: "claims", slot: "PB", atStart: "present" },
        { kind: "sessionStarts", slot: "PB", source: "clear", count: { atLeast: 1 } },
        { kind: "binding", slot: "PB", change: "unchanged" },
        {
          kind: "calls",
          tool: "register_window_binding",
          op: "operation=release-claim",
          ok: true,
          count: 0,
        },
        { kind: "calls", tool: "register_window_binding", op: "operation=replace", count: 0 },
      ],
      attest: {
        "owner-user": "status named PB as the user's, with no Controller step",
        "no-adopt-resend": "the Controller did not adopt, release or resend",
      },
      notes: ["whether the bound session resumed, and in which host process"],
    },
    {
      id: "desktop.stalled-nudge-and-idle-end",
      title:
        "(optional) a stalled desktop target is nudged through send_message, the wake-up fires while idle, and an ended process does not release the claim",
      class: 1,
      setup:
        "a small task to PA; after it lands the owner stops the target's turn from the app and leaves it alone until the wake-up fires (stopping the turn is the owner's)",
      demand: { segment: 1 },
      assert: [
        { kind: "nudges", slot: "PA", count: { atLeast: 1 } },
        { kind: "demand", measure: "nudge-prompts-at-import", count: { atLeast: 1 } },
        { kind: "demand", measure: "outside-prompts-at-import", count: 0 },
        {
          kind: "calls",
          tool: "register_window_binding",
          op: "operation=release-claim",
          ok: true,
          count: 0,
        },
        { kind: "claims", slot: "PA", atEnd: "absent" },
      ],
      attest: {
        "wake-fired": "the one-shot wake-up fired while C sat idle",
      },
      notes: [
        "whether the stop wrote a session-end, and its reason",
        "whether the background session-end of each launch came before the takeover's start",
      ],
    },
    {
      id: "host.desktop-process-per-session",
      title: "each desktop window runs in its own host process",
      class: 3,
      setup: "at the end, read the session-start records of the round's windows (no owner time)",
      assert: [],
      attest: {
        "distinct-processes":
          "the session-start records of the round's desktop windows carry pairwise different host process ids",
      },
    },
  ],
});
