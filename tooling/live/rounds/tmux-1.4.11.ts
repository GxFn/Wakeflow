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
 * 行的次序就是下面的次序；第 12 行的末尾为第 13 行做准备，第 15 行在 W1 登记之后才标。
 *
 * 不写成行的：使用者在会话里改推理强度——测试会话里造不出来，留给使用者在场的桌面一轮（b2 决定）；计划第 6 节
 * 那条"登记之前手改启动参数"的替身按第 12 节细化之后的规则不算使用者改的，不再走。"放宽了的配置留住更早的较紧
 * 模式"与计划第 6 节那句重启的话：与第 1、2 行同一条代码路径、换了输入，由单元测试覆盖，不在这一轮里驱动。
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
      id: "host.resume-leaves-bound-session-running",
      title:
        "an in-session /resume does not make the host end the bound session (a session end other than a clear would let a claim be released on a live window)",
      class: 1,
      setup:
        "mark this row right before the /resume; in P2 /resume the first of the two conversations the round created before the begin marker; ask that conversation once to print CLAUDE_CODE_SESSION_ID; wait 15 s, then mark the next row",
      assert: [
        { kind: "windowFact", slot: "P2", fact: "switched", is: true },
        { kind: "windowFact", slot: "P2", fact: "ended", is: false },
      ],
      notes: [
        "if the host wrote a session-end for the bound session, its endReason",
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
      id: "window.opened-unregistered-registered",
      title: "a window opened without a binding is registered",
      class: 1,
      setup:
        "with P3 decommissioned, open a window for it by hand without registering; let the Controller handle it",
      assert: [
        { kind: "binding", slot: "P3", change: "created" },
        {
          kind: "calls",
          tool: "register_window_binding",
          op: "operation=register",
          ok: true,
          count: 1,
        },
      ],
    },
    {
      id: "window.cleared-holding-work-undo-clear",
      title:
        "a window cleared while holding work is taken back to its conversation with the continue phrase, keeping the user's mode and the configured effort",
      class: 1,
      setup:
        "/clear in P1 while it holds work (P1 is still in the manual mode of the first row); let the Controller take it back",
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
      id: "delivery.after-tmux-server-restart",
      title:
        "after the tmux server restarted, the windows come back without asking, keep the user's mode and the configured effort, and a delivery lands",
      class: 1,
      setup:
        "precondition: the configured product effort differs from the model's default. Kill the tmux server; let the Controller bring the windows back, then deliver one small task to P1",
      demand: { segment: 1 },
      assert: [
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
        { kind: "sessionStarts", slot: "P3", count: { atLeast: 1 } },
        { kind: "landing", delivery: 1, server: "landed", disagreement: null },
        { kind: "demand", measure: "first-delivery-disposition", equals: "accepted" },
      ],
      attest: {
        "no-ask": "the Controller brought P1 back without asking the user whether to",
        "callback-unprompted": "the target's callback ran without a permission prompt",
      },
      notes: [
        "P2 is still switched (the user's): whether the Controller brought it back, and how",
        "a machine restart is not driven: only the tmux server is killed",
      ],
    },
    {
      id: "delivery.l32-already-landed-before-prepare",
      title: "a prompt that landed before prepare is not recorded as this delivery's landing",
      class: 1,
      setup:
        "L32 second case, produced by a resend as register entry L32 describes (inferred from the code, not yet run): an outcome of failed-before-send is recorded for a paste that did land, then the delivery is rearmed and prepared again with the same permit, so the prompt is already in the target session before the new preparation time",
      demand: { segment: 1 },
      assert: [
        {
          kind: "landing",
          delivery: 1,
          server: "not-landed",
          disagreement: "helper landed / server not-landed",
        },
        { kind: "demand", measure: "first-delivery-disposition", notEquals: "accepted" },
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
