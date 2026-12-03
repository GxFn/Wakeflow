import { defineRound } from "../round-vocabulary.js";

/**
 * 1.4.11 的 tmux 现场一轮（计划第 6 节，照第 12 节细化之后的规则；会话取值的几行照 `b2-maintainer-decisions.md` 的
 * "Tests and live rows"；s1 整版评审"For the live rounds"里只有真实宿主看得出的 tmux 几条写成行或断言）。驱动仍是人
 * 或 agent，这里只写每一行做什么、记录上要看到什么。
 *
 * 槽：C 是 Controller，D 是 Design，T 是 Test，P1–P3 是三个产品窗口（开始标记里对到配置里的仓库名），W1 是 pod 的
 * 产品窗口（`<pod 名>/<仓库名>`，建了 pod 之后才对得上）。配置的权限模式在第一行之前是 `auto`，第三行之前驱动者让
 * Controller 改成 `acceptEdits`。
 *
 * 不写成行的：使用者在会话里改推理强度——测试会话里造不出来，留给使用者在场的 desktop 一轮（b2 决定）；计划第 6 节
 * 那条"登记之前手改启动参数"的替身按第 12 节细化之后的规则不算使用者改的，不再走。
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
      title: "manual mode survives clear, adoption and relaunch (the row that failed in 1.4.10)",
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
      id: "window.switched-routed-to-user",
      title: "a window switched to another conversation is routed to the user",
      class: 2,
      setup: "in P2 /resume another conversation; ask the Controller for status",
      assert: [
        { kind: "windowFact", slot: "P2", fact: "switched", is: true },
        { kind: "untouched", slots: ["P2"] },
        { kind: "saved", what: "the status result names the window with next owner user" },
      ],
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
      title: "switched and then cleared, the user's other conversation is not adopted",
      class: 1,
      setup: "in P2 /resume another conversation, /clear in it; ask the Controller to go on",
      assert: [
        { kind: "windowFact", slot: "P2", fact: "switched", is: true },
        { kind: "binding", slot: "P2", change: "unchanged" },
        { kind: "prompts", slot: "P2", session: "any", count: 0 },
      ],
    },
    {
      id: "text.continue-phrase-recorded-as-nudge",
      title: "the continue phrase is recorded as a nudge, not an outside instruction",
      class: 2,
      setup:
        "a small delivery to P1 stalls; let the Controller push the continue phrase; the result is imported",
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
    },
    {
      id: "update.controller-first-busy-window-after-its-result",
      title:
        "after a plugin update the Controller restarts itself first; a window holding work waits for its result",
      class: 1,
      setup:
        "while P3 (and no other window) holds work, rebuild the plugin (the update); let the Controller go on until every window runs the new build",
      assert: [
        {
          kind: "sessionStarts",
          slot: "C",
          sameConversation: true,
          currentArtifact: true,
          count: { atLeast: 1 },
        },
        { kind: "startOrder", slot: "C", before: ["D", "T", "P1", "P2", "P3"] },
        { kind: "claims", slot: "P3", atStart: "present" },
        {
          kind: "startOrder",
          slot: "P3",
          afterCall: { tool: "import_target_result", ok: true },
        },
      ],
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
        "create a pod, remove its product checkout (the branch stays), ask the Controller to look at that window",
      assert: [
        { kind: "sessionStarts", slot: "W1", count: 0 },
        { kind: "binding", slot: "W1", change: "unchanged" },
        { kind: "saved", what: "the inspect result's judgment: checkout-missing, ask-user" },
      ],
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
        "a window cleared while holding work is taken back to its conversation with the continue phrase",
      class: 1,
      setup: "/clear in P1 while it holds work; let the Controller take it back",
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
      ],
    },
    {
      id: "delivery.after-tmux-server-restart",
      title: "after the tmux server restarted, the windows come back and a delivery lands",
      class: 1,
      setup:
        "kill the tmux server; let the Controller bring the windows back, then deliver one small task to P1",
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
        { kind: "landing", delivery: 1, server: "landed", disagreement: null },
        { kind: "demand", measure: "first-delivery-disposition", equals: "accepted" },
      ],
    },
    {
      id: "delivery.l32-already-landed-before-prepare",
      title: "a prompt that landed before prepare is not recorded as this delivery's landing",
      class: 1,
      setup:
        "L32 second case: the same prompt is already in the target session before the delivery is prepared",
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
        "L32 first and third case: the delivery prompt is recorded twice in the target session",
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
  ],
});
