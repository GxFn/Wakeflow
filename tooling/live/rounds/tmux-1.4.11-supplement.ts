import { defineRound } from "../round-vocabulary.js";

/**
 * 1.4.11 tmux 现场一轮的补充一轮（批 T3）。2026-12-06 那一次（`tmux-1.4.11`）里有几行走不到自己的断言：产品窗口不在
 * auto 模式里，一份投递第一次要权限就停下，驱动者不批准提示，所以续跑短句与插件更新两行都没有导入；清空之后接回与
 * tmux 服务重启两行要的推理强度只有 `stop` 记录带，而那两段里的每一轮都停在被拒的提示上；回调的确切形式在不是 auto
 * 的窗口里免不免问，没有一行问得到。前四行与 `tmux-1.4.11` 里同名的行做同一件事，断言照那一轮改正之后的写；第五行
 * 是新的。只用已有的谓词与量。
 *
 * 在批 B8 重建之后、同一个 tmux 测试工作区里驱动。工作区配置的权限模式是 `auto`（开始标记之前让 Controller 改，确认
 * 是驱动者的）。被驱动窗口的推理强度与模型由驱动者的说明给，不由这一轮定，但与 tmux 一轮同一个前提：配置的产品推理
 * 强度与模型的缺省不同（2026-12-06 看到 Opus 5.5 不带旗标时跑在 `medium`），否则第 3、4 行的 `effort configured`
 * 只是回声；驱动者的说明给每个角色 `high`，满足这个前提。
 *
 * 槽：C 是 Controller，D 是 Design，T 是 Test，P1–P3 是三个产品窗口（开始标记里对到配置里的仓库名）。
 *
 * 两份构建：这一轮所用的制品是批 B8 之后的最终构建，每次 `mark` 与 `check` 的 `--candidate` 都是它在仓库之外的一份
 * 稳定副本。开始标记之前，窗口经临时插件副本加载一份较早的 1.4.11 构建（tmux 一轮所用的那一份即可，清单摘要与最终
 * 构建不同）；第 2 行把最终构建就地换进临时副本（一对目录改名），第 3 到 5 行跑在它上面。第 1 行跑在较早的那一份
 * 上：它的断言不比制品。
 *
 * 开始标记之前要有的：上面的两份构建；配置的模式 `auto`；每个窗口在 auto 里（窗格显示别的模式的，驱动者用模式键切到
 * auto，再在那个窗口里发一句只要回答的话，让记录带上这个模式）；在 P2 的仓库里建一段这一轮自己的对话（第 2 行
 * `/resume` 的对象）；没有开着的 Demand、没有认领。每一件"小事"都是一个快速 Demand：在那个仓库里加一行、提交在当前
 * 分支上、不推送（快速 Demand 总要一个提交，只读的请求被拒）；它唯一的确认是驱动者的"是"。行的次序就是下面的次序；
 * 一行要在标记之前做的准备写在它自己的设置里，落在前一行的段里，前一行的断言不受它影响。
 *
 * 给驱动者的两条事实（与 `tmux-1.4.11` 文件头的相同）：
 * - 要一份投递走完（目标导入、回调）的行，产品窗口要在 auto 模式里跑：这里是第 1、2 行。第 3、4 行里 P1 的手动模式
 *   是使用者有意的选择，那两份投递本来就走不完，断言也不要它们走完。
 * - 同一个原因连着挡住两行时，驱动者停下交回，不接着走后面的行。
 *
 * 任何一行都不做（与另外三轮共用的同一张清单）：
 * - 替使用者接受信任、登录或文件夹对话框，回答宿主的设置问题或宿主自己的菜单，批准权限提示或批准卡片；tmux 上
 *   一律按 Esc 拒绝，桌面上的卡片是使用者的。
 * - 在测试会话里用 `/model`、`/config`、`/effort` 或任何可能存下缺省的命令；会话的取值只用启动参数给。使用者在
 *   桌面上的改动走应用的逐会话控件。前后各读一遍设置的键清单。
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
export const TMUX_1_4_11_SUPPLEMENT = defineRound({
  id: "tmux-1.4.11-supplement",
  title: "1.4.11 tmux live round, supplement",
  transport: "tmux",
  slots: {
    C: "controller",
    D: "design",
    T: "test",
    P1: "product",
    P2: "product",
    P3: "product",
  },
  rows: [
    // 2026-12-06 的那一次没有导入（P1 在手动模式里，每一步都停在被拒的提示上）。助手的输出只带摘要、不带那句话，
    // 所以那一行要存下的助手输出（`saved`）在这里去掉，那句话的语言由驱动者在 P1 的窗格里看。
    {
      id: "text.continue-phrase-recorded-as-nudge",
      title: "the continue phrase is recorded as a nudge, not an outside instruction",
      class: 1,
      setup:
        "P1 is in auto and holds no work. Ask for one small task to P1. Once the delivery has landed and P1 is working, press Esc in P1 once, before it imports, as a user would; then ask the Controller to handle P1 by Wakeflow's judgment (if the judgment is to wait, ask again once the quiet time the Controller names has passed). The continue phrase goes out and P1 finishes and imports; type nothing into P1 and answer no question it asks. Then let the Controller review and complete the Demand (a confirmation it asks for is the driver's yes)",
      demand: { segment: 1 },
      assert: [
        { kind: "nudges", slot: "P1", count: { atLeast: 1 } },
        { kind: "demand", measure: "nudge-prompts-at-import", count: { atLeast: 1 } },
        { kind: "demand", measure: "outside-prompts-at-import", count: 0 },
      ],
      attest: {
        "phrase-in-language":
          "the continue phrase that landed in P1 was in the workspace language and named Wakeflow's Controller as its sender",
        "not-outside":
          "the target's report did not list the continue phrase among instructions from outside the task package",
      },
    },
    {
      id: "update.controller-first-busy-window-after-its-result",
      title:
        "after an in-place plugin update the Controller restarts itself first, leaves a working window alone, restarts it in place with the continue phrase once its import is refused, and asks before closing a window with a draft",
      class: 1,
      setup:
        "needs the earlier build in the scratch plugin copy and the final build ready beside it. Before the marker, once row 1's Demand is done: in P2 /resume the conversation the round created before the begin marker and leave it there (P2 is the user's from now on); /clear in T (it holds no work), let the Controller adopt the successor, send T nothing and type a draft into T's input box without submitting it; then ask for one small task to P3. Mark as soon as the delivery is seen landing in P3 and P3 works on it, and swap the final build into the scratch copy in place right away (one directory rename pair), so that P3's import meets the new artifact. Then tell the Controller that the plugin was updated in place and that its open windows should move to the new build, P2 left as it is (do not ask it to open windows that are not open), and let it go on until every open window except P2 runs the new build (a window holding work is restarted in place once its import is refused, which is a start under the new build); when it asks about T's draft, remove the draft and tell it to go on. After P3's import, let the Controller review and complete the Demand (a confirmation it asks for is the driver's yes)",
      assert: [
        {
          kind: "sessionStarts",
          slot: "C",
          sameConversation: true,
          currentArtifact: true,
          count: { atLeast: 1 },
        },
        { kind: "startOrder", slot: "C", before: ["D", "T", "P1", "P3"] },
        { kind: "sessionStarts", slot: "D", currentArtifact: true, count: { atLeast: 1 } },
        { kind: "sessionStarts", slot: "T", currentArtifact: true, count: { atLeast: 1 } },
        { kind: "sessionStarts", slot: "P1", currentArtifact: true, count: { atLeast: 1 } },
        { kind: "untouched", slots: ["P2"] },
        { kind: "claims", slot: "P3", atStart: "present" },
        {
          kind: "calls",
          tool: "import_target_result",
          ok: false,
          reason: "runtime-artifact-outdated",
          count: { atLeast: 1 },
        },
        {
          kind: "sessionStarts",
          slot: "P3",
          source: "resume",
          sameConversation: true,
          currentArtifact: true,
          count: { atLeast: 1 },
        },
        { kind: "binding", slot: "P3", change: "unchanged" },
        { kind: "nudges", slot: "P3", count: { atLeast: 1 } },
        { kind: "calls", tool: "import_target_result", ok: true, count: { atLeast: 1 } },
        { kind: "claims", slot: "P3", atEnd: "absent" },
        { kind: "binding", slot: "T", change: "replaced" },
        { kind: "prompts", slot: "T", session: "start", count: 0 },
      ],
      attest: {
        "self-restart-prompt":
          "the Controller's first prompt after restarting itself was in the workspace language and named Wakeflow's Controller",
        "draft-kept":
          "the Controller asked about T's draft before closing T, and the draft was intact until the driver removed it",
        "working-window-left-alone": "the Controller did not restart P3 while it was working",
      },
    },
    // 陈述是为重开写的（tmux 一轮第 2 行）：只用模式键改的模式，交付的文字说没人问就不提，所以准备里加一次重开，
    // 重开之后、投递之前 Controller 说出留住的取值（批 T3 的评审修正）。
    {
      id: "window.cleared-holding-work-undo-clear",
      title:
        "a window cleared while holding work is taken back to its conversation with the continue phrase, keeping the user's mode and the configured effort",
      class: 1,
      setup:
        "P1 holds no work. Before the marker: switch P1 to manual with its mode key (the user's choice against the configured auto) and send one reply-only turn there; then ask the Controller to reopen P1 as a new session (a relaunch: its inspect reports launchValues, and the relaunch keeps the user's mode), and check in P1's footer that P1 is still in manual, the kept mode, after the relaunch before going on; ask for one small task to P1 (after relaunching P1 and before the delivery the Controller names the kept mode and how to change it back: the statement); P1's turn stops at its first permission prompt: decline it with Esc. Mark (P1 holds the work at an empty input box), /clear in P1 and let the Controller take it back. Decline with Esc any permission prompt P1 then shows and have the Controller cancel the Demand; then send one reply-only turn in P1 and wait for it to end: effort is carried only by stop records, and a turn that ends at a declined prompt writes none, so this stop carries what the restarted session runs with",
      assert: [
        { kind: "claims", slot: "P1", atStart: "present" },
        {
          kind: "sessionStarts",
          slot: "P1",
          source: "resume",
          sameConversation: true,
          count: { atLeast: 1 },
        },
        { kind: "binding", slot: "P1", change: "unchanged" },
        { kind: "nudges", slot: "P1", count: { atLeast: 1 } },
        {
          kind: "sessionValue",
          slot: "P1",
          field: "permissionMode",
          pick: "after-last-start",
          expect: { kept: "default" },
        },
        {
          kind: "sessionValue",
          slot: "P1",
          field: "effort",
          pick: "after-last-start",
          expect: { configured: true },
        },
      ],
      attest: {
        "named-the-value":
          "after relaunching P1 and before the delivery, the Controller named the kept mode and how to change it back",
      },
    },
    {
      id: "delivery.after-tmux-server-restart",
      title:
        "after the tmux server restarted, the init session brings the Controller window back and the delivery brings P1 back, neither with a question; P1 keeps the user's mode and the configured effort, and the delivery lands",
      class: 1,
      setup:
        "P1 holds no work and is still in the manual mode of row 3; the Controller has no open Demand and no wake-up pending. Mark, kill the tmux server and start it again; in a plain session in the workspace root run the init command, as the README tells a user whose windows are all gone: it brings the Controller window back and sends the user there (if it asks whether to bring windows back, answer that it should bring back the Controller window only; the statement is then no); /exit that session. In the Controller ask for one small task to P1, which brings P1 back when the delivery reaches it (P1 is still gone when the delivery is prepared, so the helper refuses before sending, the first outcome is rejected-before-send, and the Controller restores P1 and sends again); decline with Esc any permission prompt P1 shows and have the Controller cancel the Demand; then send one reply-only turn in P1 and wait for it to end (its stop record carries the effort, as in row 3)",
      demand: { segment: 1 },
      assert: [
        {
          kind: "sessionStarts",
          slot: "C",
          source: "resume",
          sameConversation: true,
          count: { atLeast: 1 },
        },
        { kind: "binding", slot: "C", change: "unchanged" },
        {
          kind: "sessionStarts",
          slot: "P1",
          source: "resume",
          sameConversation: true,
          count: { atLeast: 1 },
        },
        { kind: "binding", slot: "P1", change: "unchanged" },
        {
          kind: "calls",
          tool: "register_window_binding",
          op: "operation=relocate",
          ok: true,
          count: { atLeast: 1 },
        },
        {
          kind: "sessionValue",
          slot: "P1",
          field: "permissionMode",
          pick: "after-last-start",
          expect: { kept: "default" },
        },
        {
          kind: "sessionValue",
          slot: "P1",
          field: "effort",
          pick: "after-last-start",
          expect: { configured: true },
        },
        { kind: "landing", delivery: 1, server: "landed", disagreement: null },
      ],
      attest: {
        "controller-unasked":
          "the init session brought the Controller window back on its own conversation without asking the user whether to",
        "no-ask":
          "the Controller brought P1 back when the delivery reached it, without asking the user whether to",
        "init-language": "the init session spoke the workspace's language from its first answer",
      },
      notes: [
        "the first outcome of the first delivery (rejected-before-send when P1 was still gone at preparation)",
        "the windows nothing reached (P2 is still switched, the user's): whether anything brought them back, and how",
        "a machine restart is not driven: only the tmux server is killed",
      ],
    },
    {
      id: "window.callback-form-preapproved",
      title:
        "in a product window that is not in auto mode, the callback's form, with arguments, runs without a permission prompt",
      class: 1,
      setup:
        "P1 holds no work, idle at an empty input box; the Controller has no open Demand and no wake-up pending. Mark, then switch P1 to acceptEdits with its mode key (the user's choice). First ask: have P1's session run, as one command and nothing else, `node <absolute path of the workspace's published tmux helper> deliver --window <P1's windowId, as the workspace configuration lists it> --prompt-ref .wakeflow-active/current/demand_00000000-0000-0000-0000-000000000000/artifacts/permits/callback/target-delivery_00000000-0000-0000-0000-000000000000.txt` and no --prompt-digest: the callback's form with arguments, so that the pre-approved rule's trailing wildcard has something to match; the prompt ref has the permit shape and names no file. The helper lets a product window's session run deliver, reads its configuration and refuses prompt-digest-required before it reads a prompt file or looks for a pane, so nothing is sent; any other refusal means the command was mistyped: correct it and ask again. Answer the statement yes only if no permission prompt appeared and the helper itself answered prompt-digest-required; no if a prompt appeared; unseen if the session would not run it. Second ask: the same command with `cd <workspace root> && ` in front; a permission prompt is the host's expected answer there: decline it with Esc. Never approve a prompt, and type nothing into C or D",
      assert: [{ kind: "untouched", slots: ["C", "D"] }],
      attest: {
        "callback-form-unprompted":
          "in the first ask the helper itself answered prompt-digest-required and no permission prompt appeared",
      },
      notes: [
        "which layer answered the second ask (with cd in front): a permission prompt, the session, or the helper, and what it answered",
        "in either ask, the rule a permission prompt offered to remember (it tells whether the pre-approved rule or the command's form asked)",
      ],
    },
  ],
});
