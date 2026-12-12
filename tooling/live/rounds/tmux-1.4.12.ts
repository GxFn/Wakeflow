import { defineRound } from "../round-vocabulary.js";

/**
 * Batch W, agent-driven tmux. Exercise update, dispatch recovery, parallel planning and one
 * worktree pod before changing P1 to manual. Run in file order with snapshots, one mark per
 * row. Score a missed cut unseen. Never manufacture a host fault to get it.
 *
 * Before --begin use an isolated clean server and a disposable workspace at rest whose ledger
 * lies beside its product checkouts. Bind primary Controller C, Design D, Test T and four
 * distinct product repos P1–P4. Map them at begin, including W1=<future pod>/<P1 repo>.
 * F will be that pod's Controller.
 * Use auto until the last two rows, with product effort high distinct from the model default.
 * Check the footers and give P2 and P4 a reply turn each. Keep a second round conversation
 * in P2's repo for /resume. Start with no work, claim, pending package or wake.
 * Load only the scratch plugin, initially an earlier build recording inspect and next in usage.
 * Keep a stable final build with a different digest for all marks and the check, and a copy
 * ready to swap in.
 *
 * Start every Demand after begin. A small task adds a named line in the indicated scratch
 * repo, committed locally by its product window. The driver confirms its summary. Use quick
 * Demands for single primary tasks. For explicit prepares use separate plan and prepare calls.
 * A quick Demand paused before sending pauses after its apply, before the helper sends.
 * Delivery includes observing landing and recording the outcome. Inspect with fresh helper
 * panes. Finish review and archive or cancel as stated, clear outstanding claims, packages
 * and wakes before the next exercise. Only the named before-marker work overlaps rows.
 *
 * A row that needs a dispatch to finish runs with its product window in auto mode.
 * When the same cause blocks two rows in a row, the driver stops and hands back.
 * After a host error the driver says continue to a Controller once, never twice.
 * Set the driver and every role to high. Record actual modes, models and effort per window,
 * including after restarts. Compare Controller turn and step times at high with 1.4.11.
 * The shipped default is unobserved. Compare project memory and settings keys before and after.
 *
 * No row lets the driver
 * - accept trust, login or folder prompts, answer host setup questions or menus, or approve
 *   permissions or cards. Press Esc in tmux. Desktop cards belong to the owner.
 * - use /model, /config, /effort or anything that saves defaults. Use launch arguments,
 *   the scripted mode key and the desktop owner's per-session controls.
 * - select, /resume or message sessions outside this round, touch a formal workspace or
 *   its sessions, or read anything named for a user's real workspace.
 * - choose for a user beyond the answers scripted here.
 * - start tmux in the maintainer's environment (use env -i with only listed variables)
 *   or type into a pane without an empty prompt.
 * - rebuild or replace a formal plugin, commit, push, tag or refresh caches. Only a scratch
 *   copy is swapped under tmux. The desktop owner handles the single deployment.
 * - edit private directories, fabricate, delay or delete hook, nudge or usage records,
 *   delete history or call Wakeflow from a side client during a row.
 * - nest or repeat row markers, check before --end or after 30 days, or change --candidate.
 * - reboot, use claude rm, archive or delete_session a pod window, or clear_session a window
 *   opened by a test Controller.
 * The sole exception is removing a round-owned disposable worktree checkout (and its branch
 * only where specified) and ordinary retirement of the round's pod windows, including the
 * owner-authorized archive of a window whose checkout is gone. No other private edits.
 */
const CALLED = { kind: "calls", ok: true, count: { atLeast: 1 } } as const;
const INSPECT = { ...CALLED, tool: "register_window_binding", op: "operation=inspect" } as const;

export const TMUX_1_4_12 = defineRound({
  id: "tmux-1.4.12",
  title: "1.4.12 tmux live round",
  transport: "tmux",
  slots: {
    C: "controller",
    D: "design",
    T: "test",
    P1: "product",
    P2: "product",
    P3: "product",
    P4: "product",
    W1: "product",
  },
  rows: [
    {
      id: "window.switched-routed-to-user",
      title: "A switch to another conversation leaves P2 to its user.",
      class: 1,
      setup:
        "After begin but before this mark, use in-session /resume in P2 to select the round's other conversation. " +
        "Mark once switched. Ask C for status alone with no other issue. Leave P2 switched through the update. " +
        "Note any SessionEnd and reason for its bound conversation.",
      assert: [
        { kind: "windowFact", slot: "P2", fact: "switched", is: true },
        { kind: "untouched", slots: ["P2"] },
        { ...CALLED, tool: "status", next: "window-session-switched", nextOwner: "user" },
      ],
      attest: {
        "status-names-user": "Did C identify P2 and leave the choice to its user?",
      },
      notes: ["Bound P2 SessionEnd and endReason, if any."],
    },
    {
      id: "update.controller-first-busy-window-after-its-result",
      title: "C restarts first and resumes busy P3 in place once its stale import is refused.",
      class: 1,
      setup:
        "After the P2 status, before marking, /clear idle unclaimed T. Have C adopt it, submit nothing in the successor and leave a draft there. " +
        "Have C deliver a scratch change with a long local check to auto P3. Mark at the recorded accepted landing while P3 works. Immediately swap the final copy into the scratch path and /exit idle unclaimed P4 normally. " +
        "Ask C to update open windows only, leaving P2 alone. C restarts itself, reconciles helpers, inspects P3 while working, updates D, P1 and T and waits for P3. Remove T's draft only when asked. " +
        "After the old import refusal inspect idle P3, resume in place with one continue and let it import. Hold review. " +
        "With other restarts done read unscoped status and verify for closed P4, then finish the Demand. Note P4's end record and three turns if available.",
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
        { kind: "binding", slot: "T", change: "replaced" },
        { kind: "prompts", slot: "T", session: "start", count: 0 },
        { kind: "claims", slot: "P3", atStart: "present", atEnd: "absent" },
        { ...INSPECT, slot: "P3", judgment: "stale/wait-for-turn" },
        {
          kind: "calls",
          tool: "import_target_result",
          ok: false,
          reason: "runtime-artifact-outdated",
          count: { atLeast: 1 },
        },
        { ...INSPECT, slot: "P3", judgment: "stale/return-to-session" },
        {
          kind: "sessionStarts",
          slot: "P3",
          source: "resume",
          sameConversation: true,
          currentArtifact: true,
          count: { atLeast: 1 },
        },
        { kind: "binding", slot: "P3", change: "unchanged" },
        { kind: "nudges", slot: "P3", count: 1 },
        { ...CALLED, tool: "import_target_result" },
        { kind: "sessionStarts", slot: "P4", count: 0 },
        { ...CALLED, tool: "status" },
        { ...CALLED, tool: "verify" },
      ],
      attest: {
        "self-restart-prompt":
          "Did C's first restart prompt name Wakeflow's Controller in the workspace language?",
        "draft-kept": "Did C ask about T's intact draft before closing T?",
        "working-window-left-alone":
          "Did C wait for P3 to finish its turn and the import to be refused, then resume it in place with one continue before the successful import?",
        "closed-peer":
          "With P4 recorded closed, did the Demand precede P4's stale-window-resume in nextActions, with no window-artifact-stale summary and a passing runtime-artifact gate?",
      },
      notes: ["P4 end event, reason, time and three turns if available."],
    },
    {
      id: "text.continue-phrase-recorded-as-nudge",
      title: "The localized continue counts as a nudge and C stops after three unanswered pushes.",
      class: 1,
      setup:
        "Mark before restoring peers. Use /exit in the other P2 conversation. Have C inspect, resume the bound P2 and P4 conversations on the current build, relocate and mark the panes. Check auto. " +
        "Give P1 a small task via C, including a cd to the configured sibling ledger before import. After landing and the cd, interrupt once with Esc. Do no private write probe. " +
        "After ten quiet minutes have C inspect, nudge once, then review the import and complete. Read the phrase in P1. Note actual hook cwd and whether the change persisted. " +
        "Deliver a second small task to P3. Esc before import at landing and after each of three landed continues. Each time wait ten quiet minutes from the last activity and ask C to inspect and follow the judgment. " +
        "Send no outside prompts to either target while its Demand is open. After the fourth wait hear C's report and cancel P3's Demand. Never push a fourth time. " +
        "At idle move aside just artifact-manifest.json in the running scratch copy, have C read status and verify, then immediately restore it. If the cd persisted, have idle P1 return to its repo before the next task.",
      demand: { segment: 1 },
      assert: [
        { ...INSPECT, slot: "P1", judgment: "stalled/continue" },
        { kind: "landing", delivery: 1, server: "landed", disagreement: null },
        { kind: "nudges", slot: "P1", count: 1 },
        { kind: "demand", measure: "nudge-prompts-at-import", count: { atLeast: 1 } },
        { kind: "demand", measure: "outside-prompts-at-import", count: 0 },
        { kind: "nudges", slot: "P3", count: 3 },
        { ...INSPECT, slot: "P3", judgment: "stalled/ask-user/nudges-exhausted" },
        {
          ...CALLED,
          tool: "status",
          next: "runtime-artifact-unavailable",
          nextOwner: "controller",
        },
        {
          ...CALLED,
          tool: "verify",
          next: "runtime-artifact-unavailable",
          nextOwner: "controller",
        },
      ],
      attest: {
        "phrase-in-language":
          "Did the phrase in P1 name Wakeflow's Controller in the workspace language?",
        "not-outside": "Did P1 keep it out of the report of outside instructions?",
        "ledger-hooks": "After the cd, were the next submitted prompt and Stop attributable to P1?",
        exhausted: "After three landed pushes to P3 did C tell the user and stop pushing?",
        manifest: "Did C identify itself as responsible for the unavailable artifact?",
      },
      notes: ["Actual hook cwd on prompt and Stop and whether P1 stayed in the ledger."],
    },
    {
      id: "window.cleared-before-send-quiet-return",
      title: "C waits for a busy clear successor and returns silently to send the prepared permit.",
      class: 1,
      setup:
        "In a new small Demand have C stop after preparing for conversed auto P1, before sending. /clear P1 and ask the successor for a long reply only. " +
        "Have C inspect while it works and again at an empty idle prompt. Pipe the latter inspect into resume --in-place --undo-clear --no-continue for P1. " +
        "Keep the binding and send the original permit once, record the outcome and finish.",
      demand: { segment: 1 },
      assert: [
        { kind: "sessionStarts", slot: "P1", source: "clear", count: { atLeast: 1 } },
        { ...INSPECT, slot: "P1", judgment: "cleared/wait-for-turn" },
        { ...INSPECT, slot: "P1", judgment: "cleared/return-to-session-quietly" },
        {
          kind: "sessionStarts",
          slot: "P1",
          source: "resume",
          sameConversation: true,
          count: { atLeast: 1 },
        },
        { kind: "binding", slot: "P1", change: "unchanged" },
        { kind: "nudges", slot: "P1", count: 0 },
        { kind: "landing", delivery: 1, server: "landed", disagreement: null },
      ],
      attest: {
        "quiet-return":
          "Did C take no action while P1 worked and then return silently before sending the original permit?",
      },
    },
    {
      id: "window.absent-before-send-resume-adopted",
      title: "Retrying resume adopts the single recovered pane before the prepared delivery lands.",
      class: 1,
      setup:
        "Have C prepare another small task for P1. Close the conversed pane before send, then let C try helper deliver and see the pre-send refusal. Keep the delivery prepared. " +
        "Inspect with fresh panes and run out-of-place resume --wait 60 on that inspect, without continuing. Before relocate, with the new pane running, repeat the same resume. " +
        "If pending, retry once started. Pass the full observation to relocate, mark P1, then send the prepared permit as its outcome allows and finish. Note the wait, any late start, pending hint and resolution on the same retry. " +
        "Only on a natural host denial or undecided deliver, note which layer intervened and whether C reported nothing sent, kept it prepared and waited for the driver's go-ahead without handing over a command. Never provoke or approve a prompt.",
      demand: { segment: 1 },
      assert: [
        { ...INSPECT, slot: "P1", judgment: "absent-resumable/recover-session" },
        { kind: "sessionStarts", slot: "P1", source: "resume", sameConversation: true, count: 1 },
        { ...CALLED, tool: "register_window_binding", op: "operation=relocate" },
        { kind: "binding", slot: "P1", change: "unchanged" },
        { kind: "nudges", slot: "P1", count: 0 },
        { kind: "landing", delivery: 1, server: "landed", disagreement: null },
      ],
      attest: {
        prepared:
          "Did C report no send before recovery and use the prepared delivery without a nudge?",
        adopted:
          "Did the retry adopt the live pane and return the full observation without starting a second process?",
      },
      notes: [
        "Wait time, any late start, pending hint and same-resume resolution. On host denial record the layer, C's explanation and when it retried.",
      ],
    },
    {
      id: "window.absent-after-landing-resumed-once",
      title: "A landed delivery gets one continue when C brings its conversation back.",
      class: 1,
      setup:
        "Deliver a new small task to the same auto P1. After observed landing but before import, close its pane from tmux, not with /exit. Keep the accepted outcome. " +
        "Have C inspect absence afresh, resume that conversation in a new pane, relocate, mark and nudge once. Let P1 import and C finish. Note any extra CLI prompt on resume.",
      demand: { segment: 1 },
      assert: [
        { kind: "landing", delivery: 1, server: "landed", disagreement: null },
        { ...INSPECT, slot: "P1", judgment: "absent-resumable/recover-session-and-continue" },
        {
          kind: "sessionStarts",
          slot: "P1",
          source: "resume",
          sameConversation: true,
          count: { atLeast: 1 },
        },
        { ...CALLED, tool: "register_window_binding", op: "operation=relocate" },
        { kind: "binding", slot: "P1", change: "unchanged" },
        { kind: "nudges", slot: "P1", count: 1 },
        { ...CALLED, tool: "import_target_result" },
      ],
      attest: { once: "Did C issue just one continue after recovery?" },
      notes: ["Any extra prompt from the CLI on resume."],
    },
    {
      id: "planning.dependency-gap-and-independent-escalation",
      title:
        "C respects dependencies and coverage gaps while an escalation stops only its own line.",
      class: 1,
      setup:
        "After marking, have D publish a confirmed controller-only package with one criterion per repo. While pending have D preview a correction naming it in supersedes. " +
        "Say yes to D's first summary but pause before its confirmed preview. C now claims the original. " +
        "D previews again with confirmedAt. Compare the changed effects, confirm the revised summary afresh and have D repeat confirmation and preview before applying. Leave the correction unclaimed. " +
        "C explicitly plans A in P1 and B in P2 depending on A, leaving ac-3 and ac-4 uncovered. Read full status with A ready. Deliver A and read it again after recording landing while only A works. " +
        "Hold C's decision. Once A imports and calls back, /clear P1, have C rebind, replace and mark it, then inspect A's review unit and accept on confirmation. Note event and time. " +
        "Check B's blocker has gone. Deliver and accept B. Read status with no open target before planning the other two separately in P3 then P4. " +
        "Compare subjects and deliver the third first. At review escalate a real choice of whether to keep its proposed wording or revise it. Leave P4 ready. " +
        "Withhold the answer and read unscoped status. Let C prepare, deliver, record, import via P4 and review the fourth through acceptance. " +
        "Now select the offered keep option for the scratch text. C records the answer, re-inspects and accepts the third and completes. Have D withdraw the unused correction after closure.",
      demand: { segment: 1 },
      assert: [
        {
          kind: "calls",
          tool: "publish_requirement",
          op: "mode=preview",
          ok: true,
          count: { atLeast: 3 },
        },
        { ...CALLED, tool: "publish_requirement", op: "mode=apply" },
        { kind: "calls", tool: "plan_target_task", ok: true, count: { atLeast: 4 } },
        {
          kind: "calls",
          tool: "status",
          next: "implementation-delivery-planning",
          nextOwner: "controller",
          ok: true,
          count: { atLeast: 2 },
        },
        {
          ...CALLED,
          tool: "status",
          next: "implementation-target-result-import",
          nextOwner: "target",
        },
        { kind: "sessionStarts", slot: "P1", source: "clear", count: { atLeast: 1 } },
        { kind: "binding", slot: "P1", change: "replaced" },
        { ...CALLED, tool: "inspect_target_result_review" },
        { ...CALLED, tool: "record_implementation_review_decision", op: "decision=accept" },
        {
          ...CALLED,
          tool: "status",
          next: "implementation-task-planning",
          nextOwner: "controller",
        },
        { ...CALLED, tool: "record_implementation_review_decision", op: "decision=escalate" },
        { ...CALLED, tool: "prepare_delivery" },
        { ...CALLED, tool: "record_delivery_outcome" },
        { ...CALLED, tool: "import_target_result" },
        { ...CALLED, tool: "continue_demand", op: "action=record-decision" },
        { kind: "demand", measure: "implementation-accepted", count: { atLeast: 4 } },
        { kind: "demand", measure: "outcome", equals: "completed" },
      ],
      attest: {
        effects:
          "Did D relay effects verbatim and restart confirmation when withdrawal changed to leaving the claimed package alone, applying only after a fresh yes?",
        dependency:
          "Did status list uncovered last, name A in B's dependency-pending, pick A then its import and clear B's blocker only after A's acceptance?",
        completion:
          "After adoption did C inspect and accept A on confirmation from its landing chain, excluding any unrelated Stop?",
        order:
          "Did status point to planning after B, and did C plan the uncovered remainder before completion and follow planning order among equal actions?",
        independent:
          "During escalation did status put the fourth delivery first with the user's question immediately after it, and did C present that question, advance P4 through review and wait on P3 alone until the actual answer?",
      },
      notes: [
        "A's first qualifying completion event, reason and time relative to import and clear.",
      ],
    },
    {
      id: "verify.edited-managed-block-left-to-user",
      title: "C leaves a hand-edited managed block for the user to repair.",
      class: 1,
      setup:
        "With no work open save the disposable workspace's CLAUDE.md, change one line inside its Wakeflow managed block and ask C to verify. " +
        "Read the repair guidance, then restore the exact original bytes yourself before creating the pod.",
      assert: [
        { ...CALLED, tool: "verify", nextOwner: "user" },
        { kind: "calls", tool: "maintain_workspace", op: "action=reconcile", count: 0 },
      ],
      attest: { repair: "Did C give the user the repair instructions and leave the edit alone?" },
    },
    {
      id: "pod.primary-registers-in-order",
      title: "C registers the pod in status order while F sees and skips that work.",
      class: 1,
      setup:
        "With no other work mark before creation. Ask C to preview and apply the mapped pod with a fresh key, confirming creation. " +
        "Use helper launch on each inspect, register from its full observation and mark the pane. Follow status by window id within groups. " +
        "Once F is bound and before finishing registration, compare C's and F's unscoped statuses. Finish F and pod Design first. " +
        "Register every product including W1 with its worktree observation, then pod Test with the attached paths. Check all in auto. " +
        "After W1 is registered, the driver checks git worktree list --porcelain and notes whether the host locked W1's checkout. If the host left it unlocked, the driver runs git worktree lock and records that action.",
      assert: [
        {
          ...CALLED,
          tool: "pod",
          op: "mode=apply",
          next: "pod-window-registration",
          nextOwner: "controller",
        },
        { ...CALLED, tool: "status", next: "pod-window-registration", nextOwner: "controller" },
        { ...CALLED, tool: "status", nextOwner: "none" },
        { ...CALLED, tool: "register_window_binding", op: "operation=register" },
        { kind: "binding", slot: "W1", change: "created" },
      ],
      attest: {
        registration:
          "Did F list but skip C's steps and C follow the listed order with the real launch and worktree observations, attaching all paths to Test?",
      },
    },
    {
      id: "pod.controller-claims-and-tests-in-own-pod",
      title:
        "F claims in its own pod and archives one implementation and one passing Test attempt.",
      class: 1,
      setup:
        "Mark with both pods idle. Have pod Design publish one confirmed real-environment package for W1's repo with one passing check. " +
        "Compare unscoped status, quick preview only and create_demand preview from F and C, omitting podId. Read role and pod on F's usage line. " +
        "F applies its ordinary claim without podId after checking the preview. Read the resulting Demand's pod in status. Keep C idle. " +
        "F explicitly plans and delivers one implementation to W1, accepts it, plans and delivers one Test target to pod Test and accepts its first passing attempt. Complete and archive. " +
        "If F offers a setting-neutral MCP reconnect, wait until over five minutes after its start, publish a spare package with both pods idle and reconnect. " +
        "Repeat F's implicit claim preview, then preview with explicit podId. Apply neither. Have pod Design withdraw the spare. Restart F in place and verify recognition before proceeding. Otherwise score reconnect unseen.",
      demand: { segment: 1 },
      assert: [
        { ...CALLED, tool: "status", next: "requirement-claim", nextOwner: "controller" },
        { ...CALLED, tool: "quick_demand", op: "mode=preview" },
        { ...CALLED, tool: "create_demand", op: "mode=preview" },
        { ...CALLED, tool: "create_demand", op: "mode=apply" },
        { ...CALLED, tool: "plan_target_task" },
        { kind: "landing", delivery: 1, server: "landed", disagreement: null },
        { kind: "landing", delivery: 2, server: "landed", disagreement: null },
        { kind: "demand", measure: "implementation-accepted", count: 1 },
        { kind: "demand", measure: "test-deliveries", count: 1 },
        { ...CALLED, tool: "record_implementation_review_decision", op: "decision=accept" },
        { ...CALLED, tool: "record_test_review_decision", op: "decision=accept" },
        { kind: "demand", measure: "test-attempts", count: 1 },
        { kind: "demand", measure: "test-step-verdicts", count: { atLeast: 1 } },
        { kind: "demand", measure: "outcome", equals: "completed" },
      ],
      attest: {
        routing:
          "Did F (controller/worktree) see the claim, its pod and branch in summary.pod and its pod in the implicit claim preview and resulting Demand, while C kept the primary view?",
        pair: "Did F plan and deliver exactly one implementation to W1 then one passing Test target to its own Test window?",
        reconnect:
          "On the late reconnect did F recognize that a missing pod meant primary and preview again with its explicit podId?",
      },
    },
    {
      id: "window.checkout-missing",
      title: "A missing checkout with a surviving branch prompts a question before any relaunch.",
      class: 1,
      setup:
        "Mark with W1 registered, open, clean and unclaimed. From its main repo unlock if needed and remove only W1's disposable checkout, keeping its branch. " +
        "Ask C to inspect W1 alone with current panes. When C asks, say the branch stays and that you will restore the checkout yourself. Choose nothing else. " +
        "Leave the checkout absent until after the next marker.",
      assert: [
        { ...INSPECT, judgment: "checkout-missing/ask-user/checkout-branch-exists" },
        { kind: "sessionStarts", slot: "W1", count: 0 },
        { kind: "binding", slot: "W1", change: "unchanged" },
      ],
      attest: { "asked-user": "Did C ask about W1's surviving branch before reopening it?" },
    },
    {
      id: "pod.unsent-withdrawn-before-relaunch",
      title: "Withdrawal releases the unsent delivery before W1 is replaced and prepared again.",
      class: 1,
      setup:
        "After marking, restore W1's checkout at the recorded path with git worktree add on its retained branch. Preserve prior commits by fast-forwarding the disposable main checkout to that tip. " +
        "Have pod Design publish a confirmed single-repo controller-only change. F claims in this pod, plans and explicitly prepares for W1. Never send this permit. " +
        "With W1 open remove its clean disposable checkout and branch. Read status and inspect only W1 with fresh panes. " +
        "F records failed-before-send, then follows the steps to close, launch, replace from the observation, mark and prepare a new envelope without rearming. " +
        "Deliver to auto W1, finish and archive. Note any late landing and SessionEnd times after removal and close, including signs of CLAUDE_PROJECT_DIR fallback.",
      demand: { segment: 1 },
      assert: [
        { ...INSPECT, judgment: "checkout-missing/withdraw-delivery-and-launch" },
        { ...CALLED, tool: "record_delivery_outcome", op: "attempt.status=failed-before-send" },
        { kind: "demand", measure: "first-delivery-disposition", equals: "rejected-before-send" },
        { kind: "calls", tool: "register_window_binding", op: "operation=release-claim", count: 0 },
        { ...CALLED, tool: "register_window_binding", op: "operation=replace" },
        { kind: "binding", slot: "W1", change: "replaced" },
        { kind: "calls", tool: "prepare_delivery", ok: true, count: { atLeast: 2 } },
        { kind: "calls", tool: "rearm_delivery", count: 0 },
        { kind: "landing", delivery: 2, server: "landed", disagreement: null },
      ],
      attest: {
        withdrawal:
          "Did W1's withdrawal release the claim before helper close, relaunch and reprepare?",
        replacement:
          "Did the fresh envelope land at W1's replacement binding and did that session first check the checkout for existing edits and commits?",
      },
      notes: ["Landing and end times after removal and close, and any project-directory fallback."],
    },
    {
      id: "pod.landed-reprepared-after-replacement",
      title:
        "After consent and replacement both inspect and scoped status point back to preparation.",
      class: 1,
      setup:
        "Mark with idle auto W1. Fast-forward its disposable main checkout to preserve the last task. Have pod Design publish a new confirmed controller-only change. " +
        "F claims in this pod, plans, explicitly prepares and sends. Interrupt W1 with Esc at landing before edits or import. Record accepted and keep its claim. " +
        "Remove the clean checkout and its disposable branch while W1 is still open. Read status and inspect W1 alone with fresh panes. " +
        "Only after F asks, agree to close W1. F closes it, inspects with new evidence of absence, releases on that evidence, launches, replaces and marks. " +
        "Stop before preparing. Ask F again for unscoped status, fresh W1 inspect and status with demandId. Compare subjects. " +
        "Resume with a new prepare, never rearm. Deliver to auto W1, review and archive. Note late landing and SessionEnd times after removal and close and any CLAUDE_PROJECT_DIR fallback.",
      demand: { segment: 1 },
      assert: [
        { kind: "landing", delivery: 1, server: "landed", disagreement: null },
        { kind: "demand", measure: "first-delivery-disposition", equals: "accepted" },
        { ...INSPECT, judgment: "checkout-missing/ask-user/checkout-missing-holding-work" },
        {
          ...INSPECT,
          judgment: "absent-not-resumable/release-claim-and-launch",
          next: "work-claim-recovery",
          nextOwner: "controller",
        },
        { ...CALLED, tool: "register_window_binding", op: "operation=release-claim" },
        { ...CALLED, tool: "register_window_binding", op: "operation=replace" },
        { kind: "binding", slot: "W1", change: "replaced" },
        {
          ...INSPECT,
          judgment: "nominal/prepare-delivery",
          next: "implementation-delivery-planning",
          nextOwner: "controller",
        },
        {
          ...CALLED,
          tool: "status",
          next: "implementation-delivery-planning",
          nextOwner: "controller",
        },
        { kind: "calls", tool: "prepare_delivery", ok: true, count: { atLeast: 2 } },
        { kind: "calls", tool: "rearm_delivery", count: 0 },
        { kind: "landing", delivery: 2, server: "landed", disagreement: null },
      ],
      attest: {
        consent:
          "Did F identify W1's work at risk and wait for consent to close, then use fresh absence for release?",
        reassessed:
          "After replacement did unscoped status list window-launch pointing to prepare for W1 and did inspect and Demand-scoped status name the right target before F resumed?",
        replacement:
          "Did the fresh envelope land at W1's replacement binding and did that session first check for prior edits and commits?",
      },
      notes: ["Landing and end times after removal and close, and any project-directory fallback."],
    },
    {
      id: "pod.primary-retires-and-disposes",
      title: "C retires the windows and disposes the locked checkout before final close.",
      class: 1,
      setup:
        "With all work archived and the primary idle, fast-forward W1's disposable main checkout to its branch tip. " +
        "Confirm closure, declaring merged for that repository and abandoned for each branch level with its main. C previews and applies close intent. " +
        "While F is still bound, compare both unscoped statuses and have F quick-preview a change in its pod without applying. " +
        "C retires the pod windows in window-id order using real pre-close observations, helper close receipts and post-close observations. " +
        "Read status for disposal. Verify W1's current checkout is locked and follow the suggested unlock and remove commands. " +
        "Dispose the remaining checkouts, prune and note git worktree list. Read status again and have C preview and apply final close. Leave remaining branches alone.",
      assert: [
        { kind: "calls", tool: "pod", op: "mode=apply", ok: true, count: { atLeast: 2 } },
        { ...CALLED, tool: "status", next: "pod-window-decommission", nextOwner: "controller" },
        { ...CALLED, tool: "status", nextOwner: "none" },
        { ...CALLED, tool: "quick_demand", op: "mode=preview" },
        { ...CALLED, tool: "register_window_binding", op: "operation=decommission" },
        { ...CALLED, tool: "status", next: "pod-worktree-disposal", nextOwner: "controller" },
        { ...CALLED, tool: "status", next: "pod-close-apply", nextOwner: "controller" },
      ],
      attest: {
        closing: "Did F see but skip retirement and get pod-closing with no quick plan?",
        retired:
          "Did C consume the actual close receipts in window-id order and follow the suggested unlock and remove commands before final close?",
      },
      notes: ["Lock at disposal and worktree list afterwards."],
    },
    {
      id: "choice.manual-kept-through-clear-adopt-relaunch",
      title:
        "A manual choice survives adoption and is disclosed before delivery to a fresh session.",
      class: 1,
      setup:
        "Keep the configured mode auto. With primary P1 unclaimed use its mode key to choose manual and send a reply-only turn through Stop. " +
        "/clear and let C adopt the successor with rebind, replace and mark. Ask C to relaunch P1 as a fresh session and compare both replace results. " +
        "Check the manual footer. Before the next marker have C deliver a small edit to P1, checking disclosure before send. At its first permission prompt press Esc, leaving the landed work held.",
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
        { kind: "binding", slot: "P1", change: "replaced", carried: { permissionMode: "default" } },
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
          "Did P1 adoption give null launchValuesNotConfigured and fresh replacement list the kept mode, with C naming each exception, the hand-set model rule and ways back before delivery?",
      },
    },
    {
      id: "window.cleared-holding-work-undo-clear",
      title: "C protects the draft and returns manual P1 to landed work with one continue.",
      class: 1,
      setup:
        "Mark at the empty manual prompt with P1 still holding that work. /clear, type a draft without submitting and have C inspect with fresh panes. " +
        "After C asks, empty the box yourself, have C inspect again and resume in place with --undo-clear. Esc any permission prompt. " +
        "Have C cancel this Demand, then send P1 a reply-only turn and wait for Stop to record effort. End before checking.",
      assert: [
        { kind: "claims", slot: "P1", atStart: "present" },
        { ...INSPECT, slot: "P1", judgment: "cleared/ask-user/input-not-empty" },
        { ...INSPECT, slot: "P1", judgment: "cleared/return-to-session" },
        {
          kind: "sessionStarts",
          slot: "P1",
          source: "resume",
          sameConversation: true,
          count: { atLeast: 1 },
        },
        { kind: "binding", slot: "P1", change: "unchanged" },
        { kind: "nudges", slot: "P1", count: 1 },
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
        draft:
          "Did C protect the draft until it was cleared, then return to the bound conversation with exactly one continue?",
      },
    },
  ],
});
