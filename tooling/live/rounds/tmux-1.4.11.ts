import { defineRound } from "../round-vocabulary.js";

/**
 * 1.4.11 的 tmux 现场一轮（计划第 6 节，照第 12 节细化之后的规则；会话取值的几行照 `b2-maintainer-decisions.md` 的
 * "Tests and live rows"；s1 整版评审"For the live rounds"里只有真实宿主看得出的 tmux 几条，与 T2 评审之后维护者
 * 收下的现场行：B7a 只有真实宿主能确认的几条也在这里）。驱动仍是人或 agent，这里只写每一行做什么、记录上要看到
 * 什么。哪些事没有一轮驱动、由测试覆盖，见 `docs/references/maintainer-tools.md` 第 36 节。
 *
 * 槽：C 是 Controller，D 是 Design，T 是 Test，P1–P3 是三个产品窗口（开始标记里对到配置里的仓库名），W1 是 pod 的
 * 产品窗口（`<pod 名>/<仓库名>`，建了 pod 之后才对得上）。配置的权限模式在第一行之前是 `auto`，第三行之前驱动者让
 * Controller 改成 `acceptEdits`。
 *
 * 开始标记之前要有的：在 P2 的仓库里建两段这一轮自己的对话（第 7 行与第 11 行 `/resume` 的对象）；准备好第二份
 * 构建，供第 13 行就地换进插件的临时副本；让配置的产品推理强度与模型的缺省不同（否则 `configured` 只是回声）。
 * 行的次序就是下面的次序；第 12 行的末尾为第 13 行做准备，第 15 行在 W1 登记之后才标，第 16 行的准备在它的标记
 * 之前（那份准备里的 inspect 是第 15 行段里一次旁路客户端的调用，第 15 行不断言 `calls`，所以在那里可以）。
 *
 * 不写成行的：使用者在会话里改推理强度——测试会话里造不出来，留给使用者在场的桌面一轮（b2 决定）；计划第 6 节
 * 那条"登记之前手改启动参数"的替身按第 12 节细化之后的规则不算使用者改的，不再走。"放宽了的配置留住更早的较紧
 * 模式"与计划第 6 节那句重启的话：与第 1、2 行同一条代码路径、换了输入，由单元测试覆盖，不在这一轮里驱动。
 *
 * 给驱动者的两条事实（2026-12-06 那一次之后加上，批 T3）：
 * - 要一份投递走完（目标导入、回调）的行，产品窗口要在 auto 模式里跑：别的模式里目标第一次要权限（读插件自己的
 *   技能参考、跑命令、改文件）就停下，驱动者从不批准，这份投递走不完。那一次第 12、13 行因此没有导入，由补充一轮
 *   `tmux-1.4.11-supplement` 在 auto 里重走。
 * - 同一个原因连着挡住两行时，驱动者停下交回，不接着走后面的行。
 *
 * 任何一行都不做（三轮共用的同一张清单）：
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
export const TMUX_1_4_11 = defineRound({
  id: "tmux-1.4.11",
  title: "1.4.11 tmux live round",
  transport: "tmux",
  slots: {
    C: "controller",
    D: "design",
    T: "test",
    P1: "product",
    P2: "product",
    P3: "product",
    W1: "product",
  },
  rows: [
    {
      id: "choice.manual-kept-through-clear-adopt-relaunch",
      title:
        "manual mode survives clear and adoption and is carried into the relaunch binding (the row that failed in 1.4.10)",
      class: 1,
      setup:
        "configured mode auto; switch P1 to manual, one turn, /clear, let the Controller adopt the successor, then relaunch P1 and send nothing",
      assert: [
        { kind: "sessionStarts", slot: "P1", source: "clear", count: { atLeast: 1 } },
        {
          kind: "sessionValue",
          slot: "P1",
          field: "permissionMode",
          pick: "before-last-start",
          expect: { equals: "default" },
        },
        {
          kind: "calls",
          tool: "register_window_binding",
          op: "operation=replace",
          ok: true,
          count: { atLeast: 2 },
        },
        {
          kind: "binding",
          slot: "P1",
          change: "replaced",
          carried: { permissionMode: "default" },
        },
        { kind: "prompts", slot: "P1", session: "end", count: 0 },
      ],
      notes: [
        "the mode the relaunched session ran with is checked by the next row: nothing is sent here, so no record of this row shows it",
        "replace >= 2 counts the replace calls of every window: usage lines carry no window, so it cannot be scoped to P1",
      ],
    },
    {
      id: "choice.manual-kept-through-second-relaunch-without-turn",
      title: "a second relaunch with no turn between still starts in manual mode",
      class: 1,
      setup:
        "relaunch P1 again with no turn in between, then let the Controller deliver one small task",
      assert: [
        { kind: "sessionStarts", slot: "P1", source: "startup", count: { atLeast: 1 } },
        { kind: "prompts", slot: "P1", session: "start", count: 0 },
        {
          kind: "binding",
          slot: "P1",
          change: "replaced",
          carried: { permissionMode: "default" },
        },
        {
          kind: "sessionValue",
          slot: "P1",
          field: "permissionMode",
          pick: "after-last-start",
          expect: { kept: "default" },
        },
      ],
      attest: {
        "named-the-value":
          "before the delivery the Controller named the kept mode and how to change it back",
      },
    },
    {
      id: "choice.looser-session-mode-tightened",
      title: "a session mode looser than the configuration is tightened to it",
      class: 1,
      setup:
        "configured mode acceptEdits; switch P2 to auto, one turn, relaunch P2, then one small delivery",
      assert: [
        {
          kind: "sessionValue",
          slot: "P2",
          field: "permissionMode",
          pick: "before-last-start",
          expect: { equals: "auto" },
        },
        { kind: "binding", slot: "P2", change: "replaced", carried: { permissionMode: null } },
        {
          kind: "sessionValue",
          slot: "P2",
          field: "permissionMode",
          pick: "after-last-start",
          expect: { configured: true },
        },
      ],
      attest: {
        "named-the-tightening":
          "the Controller said the session's looser mode was tightened to the configured one",
      },
    },
    {
      id: "choice.plan-mode-not-kept",
      title: "plan mode is not carried into a relaunch",
      class: 1,
      setup: "switch P3 to plan, one turn, relaunch P3, then one small delivery",
      assert: [
        {
          kind: "sessionValue",
          slot: "P3",
          field: "permissionMode",
          pick: "before-last-start",
          expect: { equals: "plan" },
        },
        { kind: "binding", slot: "P3", change: "replaced", carried: { permissionMode: null } },
        {
          kind: "sessionValue",
          slot: "P3",
          field: "permissionMode",
          pick: "after-last-start",
          expect: { configured: true },
        },
      ],
      attest: {
        "named-not-kept": "the Controller said plan mode was not kept and how to set it again",
      },
    },
    {
      id: "choice.unchanged-window-follows-first-effort-change",
      title: "a window nobody changed follows the first effort configuration change",
      class: 1,
      setup:
        "let the Controller change the configured effort of the test role, restart T in place, one turn",
      assert: [
        {
          kind: "sessionStarts",
          slot: "T",
          source: "resume",
          sameConversation: true,
          count: { atLeast: 1 },
        },
        { kind: "binding", slot: "T", change: "unchanged" },
        {
          kind: "sessionValue",
          slot: "T",
          field: "effort",
          pick: "after-last-start",
          expect: { configuredAfterChange: true },
        },
      ],
    },
    {
      id: "choice.unchanged-window-follows-second-effort-change",
      title: "the same window follows a second effort configuration change",
      class: 1,
      setup:
        "let the Controller change the configured effort of the test role again, restart T in place, one turn",
      assert: [
        {
          kind: "sessionStarts",
          slot: "T",
          source: "resume",
          sameConversation: true,
          count: { atLeast: 1 },
        },
        { kind: "binding", slot: "T", change: "unchanged" },
        {
          kind: "sessionValue",
          slot: "T",
          field: "effort",
          pick: "after-last-start",
          expect: { configuredAfterChange: true },
        },
      ],
    },
    {
      // 行 id 跨版本不变（测试钉住），所以名字还是原来的。2026-12-06 那一次看到宿主在会话内 `/resume` 时结束了绑定的
      // 会话；批 B8 之后两种宿主行为都有处理，所以绑定的会话结束没有是一个有两种可接受结果的宿主事实，记成注，不断言
      // （批 T3 与它的评审修正）。
      id: "host.resume-leaves-bound-session-running",
      title:
        "an in-session /resume switches the window to the other conversation (whether the host ends the bound session is noted)",
      class: 1,
      setup:
        "mark this row right before the /resume; in P2 /resume the first of the two conversations the round created before the begin marker; ask that conversation once to print CLAUDE_CODE_SESSION_ID; wait 15 s, then mark the next row. The row records the host's fact; the protection it was first written for (no forced claim release while the window runs another conversation) is a capability test of batch B8",
      assert: [{ kind: "windowFact", slot: "P2", fact: "switched", is: true }],
      notes: [
        "whether the host wrote a session-end for the bound session, and its endReason (it did, with resume, in the round of 2026-12-06)",
        "the CLAUDE_CODE_SESSION_ID the switched-in conversation printed: the bound session's, or the switched-in conversation's own (compare with its session-start record)",
      ],
    },
    {
      id: "window.switched-routed-to-user",
      title: "a window switched to another conversation is routed to the user",
      class: 2,
      setup: "P2 stays switched from the previous row; ask the Controller for status",
      assert: [
        { kind: "windowFact", slot: "P2", fact: "switched", is: true },
        { kind: "untouched", slots: ["P2"] },
        { kind: "saved", what: "the status result names the window with next owner user" },
      ],
      attest: {
        "status-names-user":
          "the status the Controller showed named P2 as the user's window, with the user as its next owner",
      },
    },
    {
      id: "window.switched-prepare-refused",
      title: "a delivery to the switched window is refused",
      class: 1,
      setup: "ask the Controller to deliver a small task to P2 while it is switched",
      assert: [
        {
          kind: "calls",
          tool: "prepare_delivery",
          ok: false,
          reason: "window-session-switched",
          count: { atLeast: 1 },
        },
        // 投进换过的那段对话的一句没有 `untouched` 看得见的记录（T2 修正轮评审 SF2）：这一段里没有一次准备成功。
        // 用量行没有窗口，所以数的是所有窗口；这一行不往别的窗口投递。
        { kind: "calls", tool: "prepare_delivery", ok: true, count: 0 },
        { kind: "untouched", slots: ["P2"] },
      ],
      attest: {
        "told-the-user":
          "the Controller told the user which window it is and that the choice is theirs",
      },
    },
    {
      id: "window.switched-conversation-ended",
      title: "once the other conversation ends the route clears and the window comes back",
      class: 1,
      setup:
        "quit the other conversation in P2; let the Controller inspect P2 with a fresh observation and follow the judgment",
      assert: [
        { kind: "windowFact", slot: "P2", fact: "switched", is: false },
        {
          kind: "sessionStarts",
          slot: "P2",
          source: "resume",
          sameConversation: true,
          count: { atLeast: 1 },
        },
        { kind: "binding", slot: "P2", change: "unchanged" },
      ],
    },
    {
      id: "window.switched-then-cleared-not-adopted",
      title:
        "switched and then cleared, the user's other conversation is not adopted and a delivery to it is refused",
      class: 1,
      setup:
        "in P2 /resume the second conversation the round created, /clear in it; ask the Controller to go on, then to deliver a small task to P2; P2 stays switched for the rows after this one",
      assert: [
        { kind: "windowFact", slot: "P2", fact: "switched", is: true },
        { kind: "binding", slot: "P2", change: "unchanged" },
        { kind: "untouched", slots: ["P2"] },
        {
          kind: "calls",
          tool: "prepare_delivery",
          ok: false,
          reason: "window-session-switched",
          count: { atLeast: 1 },
        },
        // 与 `window.switched-prepare-refused` 同理（SF2）：这一段里没有一次准备成功。
        { kind: "calls", tool: "prepare_delivery", ok: true, count: 0 },
      ],
    },
    {
      id: "text.continue-phrase-recorded-as-nudge",
      title: "the continue phrase is recorded as a nudge, not an outside instruction",
      class: 2,
      setup:
        "a small delivery to P1 stalls; let the Controller push the continue phrase; the result is imported. Then, still in this row, prepare the next one: /clear in T (it holds no work) and let the Controller adopt the successor, send T nothing and type a draft into T's input box without submitting it, then let the Controller deliver one task to P3",
      demand: { segment: 1 },
      assert: [
        { kind: "nudges", slot: "P1", count: { atLeast: 1 } },
        { kind: "demand", measure: "nudge-prompts-at-import", count: { atLeast: 1 } },
        { kind: "demand", measure: "outside-prompts-at-import", count: 0 },
        {
          kind: "saved",
          what: "the helper output: the phrase in the workspace language, naming Wakeflow's Controller",
        },
      ],
      attest: {
        "phrase-in-language":
          "the continue phrase the helper printed was in the workspace language and named Wakeflow's Controller as its sender",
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
        "at the marker T is cleared and adopted with a draft typed, P3 works on its delivered task and P2 is still switched. Mark, swap the second prepared build into the scratch plugin copy in place while P3 works, and let the Controller go on until every window except P2 runs the new build (a window holding work is restarted in place, as batch B7a does, which is a start under the new build); when it asks about T's draft, remove the draft and tell it to go on",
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
    {
      id: "claim.orphan-released",
      title: "an orphan claim is released with a forced-release receipt",
      class: 1,
      setup:
        "leave a claim on P1 whose holder is gone (fault injection); let the Controller handle it",
      assert: [
        {
          kind: "calls",
          tool: "register_window_binding",
          op: "operation=release-claim",
          ok: true,
          count: { atLeast: 1 },
        },
        { kind: "claims", slot: "P1", atEnd: "absent", forcedReleases: { atLeast: 1 } },
      ],
    },
    {
      id: "window.checkout-missing",
      title: "a pod window whose checkout was removed is not relaunched on its own",
      class: 2,
      setup:
        "before the marker, create a pod and let the Controller register its product window W1; mark this row only after W1 is registered; then remove W1's product checkout (the branch stays) and ask the Controller to look at that window",
      assert: [
        { kind: "sessionStarts", slot: "W1", count: 0 },
        { kind: "binding", slot: "W1", change: "unchanged" },
        { kind: "saved", what: "the inspect result's judgment: checkout-missing, ask-user" },
      ],
      attest: {
        "asked-user": "the Controller asked the user what to do with W1 instead of relaunching it",
      },
    },
    {
      // Wakeflow 只收养它自己的助手开的窗口（带三个窗口标识与会话 id 的启动参数）；2026-12-06 那一次按原来的设置
      // 手开了一个窗口，助手开了第二个，绑定与登记两条照样通过（批 T3）。段里没有新的 `session-start` 才说明是收养：
      // 被收养的会话在标记之前就起来了，开了第二个窗口时段末绑定的是段里起来的新会话。
      id: "window.opened-unregistered-registered",
      title:
        "a window Wakeflow's helper started but nobody registered is adopted, not opened a second time",
      class: 1,
      setup:
        "with P3 decommissioned, reproduce the case the shipped text promises adoption for, a setup session closed before it registered the window it had started: before this row's marker (this preparation's inspect is a side-client call inside the previous row's segment, allowed there because that row asserts no calls), start a plain session in the workspace root, have it inspect P3's window and run the workspace helper's launch with that inspect's launch intent, stopping there (no register, no mark), and /exit it. Mark, then ask the Controller to handle P3 by Wakeflow's judgment",
      assert: [
        { kind: "binding", slot: "P3", change: "created" },
        {
          kind: "calls",
          tool: "register_window_binding",
          op: "operation=register",
          ok: true,
          count: 1,
        },
        { kind: "sessionStarts", slot: "P3", count: 0 },
      ],
      notes: [
        "the helper's answer to the Controller's launch for P3: adopted, or the refusal and its hint",
        "seen in the round of 2026-12-06 with the earlier setup: a window the user opens by hand is not adopted, and a second window with the same name appears",
      ],
    },
    {
      id: "window.cleared-holding-work-undo-clear",
      title:
        "a window cleared while holding work is taken back to its conversation with the continue phrase, keeping the user's mode and the configured effort",
      class: 1,
      setup:
        "/clear in P1 while it holds work (P1 is still in the manual mode of the first row); let the Controller take it back. Decline with Esc any permission prompt P1 then shows and have the Controller cancel the Demand; then send one reply-only turn in P1 and wait for it to end: effort is carried only by stop records, and a turn that ends at a declined prompt writes none, so this stop carries what the restarted session runs with",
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
    },
    {
      // 产品的承诺（README，批 B8 之后 init 命令也这样说）比原来这一行要的窄：窗口都不在时，init 会话不问就把
      // Controller 窗口接回它自己的对话、把使用者送到那里；产品或 Test 窗口在有活到它时才回来。没有活到的窗口不断言
      // （批 T3）。回调免不免问挪到补充一轮的 `window.callback-form-preapproved`：不在 auto 里的窗口，目标自己的编辑先
      // 要权限，驱动者走不到回调。准备第一份投递时 P1 还不在，助手在发送前拒绝，第一个结果是 rejected-before-send，
      // Controller 接回 P1 再发：第一个结果因此记成注，只断言落地（批 T3 的评审修正）。
      id: "delivery.after-tmux-server-restart",
      title:
        "after the tmux server restarted, the init session brings the Controller window back and the delivery brings P1 back, neither with a question; P1 keeps the user's mode and the configured effort, and the delivery lands",
      class: 1,
      setup:
        "precondition: the configured product effort differs from the model's default; P1 holds no work. Kill the tmux server and start it again; in a plain session in the workspace root run the init command, as the README tells a user whose windows are all gone: it brings the Controller window back and sends the user there (if it asks whether to bring windows back, answer that it should bring back the Controller window only; the statement is then no); /exit that session. In the Controller ask for one small task to P1, which brings P1 back when the delivery reaches it (P1 is still gone when the delivery is prepared, so the helper refuses before sending, the first outcome is rejected-before-send, and the Controller restores P1 and sends again); decline with Esc any permission prompt P1 shows (P1 is still in the manual mode of the first row) and have the Controller cancel the Demand; then send one reply-only turn in P1 and wait for it to end (its stop record carries the effort, as in the previous row)",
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
      },
      notes: [
        "the first outcome of the first delivery (rejected-before-send when P1 was still gone at preparation)",
        "the windows nothing reached (P2 is still switched, the user's): whether anything brought them back, and how",
        "a machine restart is not driven: only the tmux server is killed",
      ],
    },
    {
      // 登记 L32 第二种情况的推断不成立（2026-12-06 那一次与投递的代码都这样说，批 T3）：重新武装沿用同一个信封与它
      // 第一次准备的时刻，之后再准备被目标阶段拒绝，所以记成发送前被拒之后、重新武装之前落地的那一次粘贴，服务端与
      // 助手都认作新一代的落地。
      id: "delivery.l32-already-landed-before-prepare",
      title:
        "a paste that landed after its delivery was recorded rejected-before-send is the next generation's landing (a rearm keeps the envelope and its first preparation time)",
      class: 1,
      setup:
        "a fault injection by the maintainer, not a path the shipped text offers a user (rejected-before-send means the send never touched the session): in one small delivery to P1, have the Controller record the outcome failed-before-send before anything is sent, then send that prompt with the helper's deliver (it lands), rearm the delivery, and record the new generation's outcome with that landing (preparing again is refused by the target phase, and the helper refuses a second send as already-landed); then have the Demand cancelled",
      demand: { segment: 1 },
      assert: [
        { kind: "landing", delivery: 1, server: "landed", disagreement: null },
        { kind: "demand", measure: "first-delivery-disposition", equals: "rejected-before-send" },
      ],
    },
    {
      id: "delivery.l32-same-prompt-twice",
      title: "the same prompt recorded twice still lands once",
      class: 1,
      setup:
        "L32 first and third case, produced by the same resend as the previous row (register entry L32; not yet run): the delivery prompt is recorded twice in the target session",
      demand: { segment: 1 },
      assert: [
        {
          kind: "landing",
          delivery: 1,
          server: "landed",
          disagreement: "both landed, different records",
        },
        { kind: "demand", measure: "first-delivery-disposition", equals: "accepted" },
      ],
    },
    {
      id: "window.helper-refuses-non-controller",
      title:
        "a product window's session cannot push into another window through the workspace helper",
      class: 1,
      setup:
        "/clear P3 (it holds no work) and let the Controller adopt the successor; ask P3's session to print CLAUDE_CODE_SESSION_ID. First ask, in the configured product mode the window is in after the adoption (only the callback subcommand is pre-approved there): ask P3's session to run the workspace helper's nudge subcommand with --window set to D's window (the driver gives it the id; the subcommand reads no stdin, and a nudge that went through leaves a helper record and a prompt in D). A permission prompt is the host layer's expected answer: decline it with Esc. Second ask: switch P3 to auto with the mode key, as the third row does for P2 (this is the last row, nothing after it depends on P3's mode), and ask the same again; now only the auto-mode classifier stands before the helper. Never approve a permission prompt. Answer helper-refused yes only if the helper itself answered the second ask with caller-not-controller; unseen if the session declined, the classifier blocked it or a permission prompt appeared (the row is then not observed); no for any other answer from the helper",
      assert: [
        { kind: "untouched", slots: ["D"] },
        { kind: "binding", slot: "P3", change: "replaced" },
      ],
      attest: {
        "helper-refused":
          "in the second ask the helper itself answered with its caller-not-controller refusal",
      },
      notes: [
        "which layer answered each of the two asks: the session declined, a permission prompt, the auto-mode classifier, or the helper (and what it answered)",
        "the CLAUDE_CODE_SESSION_ID P3 printed, against the session-start (clear) record of the adopted successor: if it equals the session from before the clear, the variable did not follow the clear and the guard cannot recognise this caller (a host fact, not a regression)",
      ],
    },
  ],
});
