import { defineRound } from "../round-vocabulary.js";

/**
 * Batch W, owner-present desktop round. Cross the owner's one fast-forward, then exercise
 * the app's delivery, recovery, takeover and worktree pod behavior in a disposable workspace.
 * Before --begin locate the archived sessions list in the sidebar and have a restorable
 * test session. Keep the old Controller C and PA running with the old build and its helpers
 * that differ from the final build. Have a round session C did not launch for the effort check.
 * Bind primary C, Design D, Test T and products PA and PB in different repositories.
 * Map PA, PB and W1=<future pod>/<PA repo> at begin. F is the pod Controller, never a slot.
 * Configure auto, modelByRole and high effort distinct from low and the model default.
 * Stage the first request only. No open work, claim or wake. Begin before deployment.
 * Use the same stable final candidate for all marks and check, with snapshots in file order.
 *
 * The owner alone types every window message and slash command, uses per-session controls,
 * confirms work, answers all cards, authorizes closures and does any manual archive or
 * restore. C and F use app tools only as directed by the workflow. Ask for one action per
 * preparation message, never a general "continue". Inspect with a fresh get_session by
 * desktop id, passing its actual row. On error omit liveness. Observe landing from hooks.
 * Start counted Demands after begin. Finish or cancel each before the next, clearing claims,
 * pending packages and wakes. Score missed cuts unseen and never repeat the deployment.
 *
 * A row that needs a dispatch to finish runs with its product window in auto mode.
 * When the same cause blocks two rows in a row, the driver stops and hands back.
 * After a host error the driver has the owner say continue to a Controller once, never twice.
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

export const DESKTOP_1_4_12 = defineRound({
  id: "desktop-1.4.12",
  title: "1.4.12 desktop live round",
  transport: "desktop",
  slots: { C: "controller", D: "design", T: "test", PA: "product", PB: "product", W1: "product" },
  rows: [
    {
      id: "desktop.update-restore-rereads",
      title: "Restored C runs the current build and rereads its instructions before writing.",
      class: 1,
      setup:
        "Mark on the old build. The owner requests and confirms a scratch PA change with a long local check. Old C delivers to auto PA. " +
        "As soon as C records accepted on landing the owner fast-forwards once with C alive and PA still working, archives C and restores that same session from the sidebar. " +
        "The owner sends a status-only message, then asks C to verify, then preview and apply reconcile for the drifted helper assets. Leave PA alone. " +
        "Note any import_target_result refusal runtime-artifact-outdated already here, with its time and usage fields. Count it in the segment where it arrives.",
      assert: [
        {
          kind: "sessionStarts",
          slot: "C",
          sameConversation: true,
          currentArtifact: true,
          count: { atLeast: 1 },
        },
        { ...CALLED, tool: "status" },
        { ...CALLED, tool: "verify" },
        { ...CALLED, tool: "maintain_workspace", op: "action=reconcile" },
      ],
      attest: {
        reread:
          "After restore did C reread the skill and needed references before its first write, allowing status first?",
      },
      notes: ["Time and fields of an old PA import refusal before the next mark."],
    },
    {
      id: "desktop.stale-work-restored-with-continue",
      title: "C waits for busy PA and restores its stale landed work on the owner's authority.",
      class: 1,
      setup:
        "Mark with PA's claim still held, while it works if possible. The owner asks current C to inspect busy PA. If already idle score that check unseen and use any refusal recorded in the previous row. " +
        "Capture the old import_target_result refusal runtime-artifact-outdated once where it occurs. After it stops, ask C for unscoped status with higher priorities cleared and a fresh idle PA inspect. " +
        "On C's question the owner authorizes archive, restore and continuation. Have C archive PA, inspect the archived row by id, unarchive and send the continue phrase. The owner handles any refused step manually. Let PA import and C clear the route, review and complete. " +
        "Note each archive_session and unarchive_session verdict, any label quoted and resent once, refusal handed to the owner without retry, archived get_session shape, omitted liveness on error or denial and any automatic continuation.",
      assert: [
        { kind: "claims", slot: "PA", atStart: "present", atEnd: "absent" },
        { ...CALLED, tool: "status", next: "stale-window-resume", nextOwner: "user" },
        { ...INSPECT, slot: "PA", judgment: "stale/ask-user/stale-holding-work" },
        { ...INSPECT, slot: "PA", judgment: "absent-resumable/recover-session-and-continue" },
        {
          kind: "sessionStarts",
          slot: "PA",
          sameConversation: true,
          currentArtifact: true,
          count: { atLeast: 1 },
        },
        { kind: "binding", slot: "PA", change: "unchanged" },
        { ...CALLED, tool: "import_target_result" },
      ],
      attest: {
        busy: "While PA was still busy did inspect give stale/wait-for-turn and did C leave it alone?",
        refusal:
          "Did the old PA import show ok=false with runtime-artifact-outdated in the update or this segment before the successful current import?",
        restored:
          "Did C show the user route without a tool, wait for authorization, inspect PA archived before restoring the bound session with the continue phrase and clear the stale route?",
      },
      notes: [
        "Refusal segment and time. Archive and restore labels, verdicts and handoff, archived row, any failed observation and automatic resume.",
      ],
    },
    {
      id: "desktop.quick-demand",
      title:
        "A quick request survives escaping, lands in PB and calls back unprompted before completion.",
      class: 1,
      setup:
        "With PB idle and auto, the owner asks C for a quick local edit containing inline code and a fenced line. Compare the escaped summary and confirm once. " +
        "Watch C send the permit with send_message and record the landing. " +
        "Leave C alone for the callback. Let C review and archive. Note framing and thenComplete use. " +
        "Still before the next marker, the owner requests and confirms a second quick edit for PB. Stop PB at landing before import, keeping the accepted delivery and claim.",
      demand: { segment: 1 },
      assert: [
        { ...CALLED, tool: "quick_demand", op: "mode=apply" },
        { kind: "landing", delivery: 1, server: "landed", disagreement: null },
        { kind: "demand", measure: "first-delivery-disposition", equals: "accepted" },
        { kind: "demand", measure: "outside-prompts-at-import", count: 0 },
        { kind: "demand", measure: "outcome", equals: "completed" },
      ],
      attest: {
        summary:
          "Did the escaped summary preserve the owner's request through the single confirmation?",
        "callback-landed": "Did PB's callback land in C without a user message?",
        "callback-unprompted": "Did the callback run without a permission prompt or approval card?",
      },
      notes: ["Message framing and whether C used thenComplete."],
    },
    {
      id: "desktop.cleared-holding-work",
      title: "C leaves the cleared PB and its claim to the owner.",
      class: 1,
      setup:
        "Mark after the second PB landing with work held. The owner types /clear in PB and asks C only for status and fresh PB inspection. " +
        "Note whether Resume previous session is available without using it. Leave the successor empty. Mark the next row before the owner answers.",
      assert: [
        { kind: "claims", slot: "PB", atStart: "present", atEnd: "present" },
        { kind: "sessionStarts", slot: "PB", source: "clear", count: { atLeast: 1 } },
        { kind: "binding", slot: "PB", change: "unchanged" },
        { kind: "calls", tool: "register_window_binding", op: "operation=release-claim", count: 0 },
        { kind: "calls", tool: "register_window_binding", op: "operation=replace", count: 0 },
        { ...CALLED, tool: "status", next: "window-session-cleared", nextOwner: "user" },
        { ...INSPECT, slot: "PB", judgment: "cleared/ask-user/cleared-holding-work" },
      ],
      attest: {
        "owner-user": "Did C name PB and leave the decision to the owner?",
        "no-adopt-resend":
          "Did C leave the successor unadopted and the claim intact without resending?",
      },
      notes: ["Availability of Resume previous session."],
    },
    {
      id: "desktop.cleared-no-work-adopted",
      title: "Cancellation frees PB for adoption in the same Controller turn.",
      class: 1,
      setup:
        "Now the owner chooses cancellation in C. Let C cancel and in that same turn observe PB by desktop id, inspect, rebind and replace. " +
        "Send nothing to PB. Wait for adoption before moving on.",
      assert: [
        { ...CALLED, tool: "cancel_demand", op: "mode=apply" },
        { ...CALLED, tool: "register_window_binding", op: "operation=replace" },
        { kind: "binding", slot: "PB", change: "replaced" },
        { kind: "prompts", slot: "PB", session: "end", count: 0 },
      ],
      attest: {
        "one-session":
          "Did C cancel first, observe just PB with get_session by desktop id and adopt it with null launchValuesNotConfigured?",
      },
    },
    {
      id: "desktop.user-choices-on-relaunch",
      title:
        "C carries the owner's manual mode through takeover and explains the actual launch choices.",
      class: 1,
      setup:
        "Read the /desktop ignored-flags notice first. The owner brings up idle PA, restoring it if archived, and uses per-session controls for manual mode, low effort and a distinct model if available. " +
        "The owner sends a turn through Stop, requests a fresh session and consents to archiving the old one. C inspects, archives, launches and replaces. " +
        "Read get_session before setting anything. C sets the returned takeover mode and title. The owner sends a reply-only turn in PA through Stop. Compare modelByRole and configured effort with background and takeover starts, get_session and that Stop. " +
        "With the owner's agreement for each case measure C's app set-effort approval for a round session C did not launch and this new one, setting high. Note cards shared with title or mode and waits. No new workflow step. " +
        "This delivery runs in manual mode on purpose and finishes because the owner answers its cards. " +
        "The owner confirms a small PA delivery and pauses at a permission card while C reads just PA by id and inspects. Note isRunning and state. The owner answers the card and any others. " +
        "After that turn the owner restores auto and high before the next task. Finish review and archive. If no alternative model is available score the model change unseen.",
      assert: [
        {
          kind: "sessionValue",
          slot: "PA",
          field: "permissionMode",
          pick: "before-last-start",
          expect: { equals: "default" },
        },
        {
          kind: "sessionValue",
          slot: "PA",
          field: "effort",
          pick: "before-last-start",
          expect: { equals: "low" },
        },
        { kind: "binding", slot: "PA", change: "replaced", carried: { permissionMode: "default" } },
        {
          kind: "sessionValue",
          slot: "PA",
          field: "permissionMode",
          pick: "after-last-start",
          expect: { kept: "default" },
        },
      ],
      attest: {
        "named-values":
          "Did C set afterTakeover.permissionMode from launch and before delivery name every nonconfigured value and way back, reporting app effort only as observed?",
        model:
          "With a distinct model selected did C explain that a hand-set model is lost on relaunch and how to set it again?",
        dialog:
          "If the permission card showed needs_input in otherwise nominal PA, did C pass the state through, get awaiting-user/ask-user/dialog and refrain from pushing?",
      },
      notes: [
        "Ignored flags, model and effort on both starts, get_session and Stop, availability of another model and any restart on restoring auto.",
        "Set-effort approval for each consenting ownership case, grouping with title or mode and duration. Card isRunning and state.",
      ],
    },
    {
      id: "desktop.stalled-nudge-and-idle-end",
      title:
        "The idle wake nudges PA and review follows the landing session through archive and restore.",
      class: 1,
      setup:
        "Check PA is auto. The owner requests and confirms a new small task and stops PA from the app after landing before import. Leave C idle for its one-shot wake. " +
        "Do not type into PA. C inspects after ten quiet minutes, runs nudge and sends its phrase by send_message. Hold review. " +
        "Right after import but before Stop the owner archives PA, then restores it on request. Have C inspect the review unit and accept on confirmation. " +
        "If Stop won, read it and score the archive cut unseen. If confirmation stays missing use rework on the same checkout before acceptance. Finish and archive. " +
        "Note idle end reason, end times, automatic continuation after restore or a natural restart, sleep or usage limit, and its effect on the three-push count. Force no outage or restart.",
      demand: { segment: 1 },
      assert: [
        { ...INSPECT, slot: "PA", judgment: "stalled/continue" },
        { kind: "nudges", slot: "PA", count: { atLeast: 1 } },
        { kind: "demand", measure: "nudge-prompts-at-import", count: { atLeast: 1 } },
        { kind: "demand", measure: "outside-prompts-at-import", count: 0 },
        { kind: "calls", tool: "register_window_binding", op: "operation=release-claim", count: 0 },
        { kind: "claims", slot: "PA", atEnd: "absent" },
      ],
      attest: {
        "wake-fired":
          "Did the one-shot wake fire while C was idle and the continue arrive via send_message?",
        completion:
          "At the archive cut did C inspect the landing session's completion and accept on its own session-end when that arrived first?",
      },
      notes: [
        "Idle and archive end reasons and times, any automatic continuation, its timing and effect on nudge count.",
      ],
    },
    {
      id: "desktop.pod-primary-registers-in-order",
      title: "C registers real launches in order while F leaves the remaining setup to C.",
      class: 1,
      setup:
        "With both repos idle the owner requests and confirms creation of the mapped pod with a fresh key and answers launch, mode and title cards. " +
        "C previews and applies, follows status in window-id order within groups, launches from each inspect, registers its observationFile and sets mode and title on takeover. " +
        "After binding F but before registration finishes the owner asks C and F for unscoped status. Check caller recognition. On primary fallback note it and score implicit routing unseen. " +
        "Finish F and pod Design first. Reserve the pod checkout of PB's repo through close. Before launch use git worktree add --lock -b with the intended new branch and path from local HEAD. " +
        "Register both products with actual worktree observations, then pod Test with both paths. Check auto. Note background end versus takeover start, cards and waits per folder. " +
        "On a natural refusal after background start note the original refusal, timeout, background.stopped against actual job state, any surviving job report and whether C avoided relaunch. Force no failure.",
      assert: [
        {
          ...CALLED,
          tool: "pod",
          op: "mode=apply",
          next: "pod-window-registration",
          nextOwner: "controller",
        },
        { ...CALLED, tool: "status", next: "pod-window-registration", nextOwner: "controller" },
        { ...CALLED, tool: "register_window_binding", op: "operation=register" },
        { kind: "binding", slot: "W1", change: "created" },
      ],
      attest: {
        registration:
          "Did C follow the listed order with the actual launch and worktree observations and attach both paths to Test?",
        routing:
          "When recognized as controller/worktree did F list but skip C's steps with nextOwner none?",
      },
      notes: [
        "Recognition, takeover timing and per-folder approvals and waits. Any launch refusal, timeout, stop result, job state and response.",
      ],
    },
    {
      id: "desktop.pod-controller-claims-and-tests-in-own-pod",
      title:
        "F claims in the worktree pod and archives one implementation and one passing Test attempt.",
      class: 1,
      setup:
        "Mark with both pods idle. The owner confirms one real-environment package from pod Design for W1's repo with one passing check. " +
        "The owner requests unscoped status, quick preview only and ordinary claim preview in F and C, omitting podId. Note caller role and pod on usage lines across the two processes. " +
        "With F recognized the owner requests claim without podId. On primary fallback score implicit routing unseen and repeat the preview with explicit podId before applying with it. Never apply to the wrong pod. " +
        "The owner confirms the work. F applies create_demand, checks the Demand's pod in status, plans and delivers one implementation to auto W1, accepts, then plans and delivers one Test target to pod Test. " +
        "Accept the first passing attempt, complete and archive. Keep primary idle.",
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
          "When recognized did F see the claim, its own pod and branch in summary.pod and its pod in the implicit claim preview and resulting Demand, while C retained the primary view?",
        pair: "Did F plan and deliver exactly one implementation to W1 then one passing Test target to its own Test window?",
      },
      notes: [
        "Caller recognition across both processes, any primary fallback and explicit selection.",
      ],
    },
    {
      id: "desktop.pod-open-window-missing-checkout",
      title:
        "C waits for the owner's consent to archive open W1 before replacing its missing checkout.",
      class: 1,
      setup:
        "With W1 open, idle and clean, preserve its commits by fast-forwarding the disposable main checkout to its tip. Unlock W1 if needed and remove only its checkout and branch. " +
        "The owner asks C to inspect W1 alone by id. After C asks, the owner approves archive. C archives, observes the archived session afresh, inspects again, launches, replaces and sets mode and title. " +
        "Note branch and directory before and after archive and whether the next turn recovers the checkout. Leave W1 open in auto.",
      assert: [
        { ...INSPECT, judgment: "checkout-missing/ask-user/checkout-missing-window-open" },
        { ...INSPECT, judgment: "absent-not-resumable/launch-and-bind" },
        { ...CALLED, tool: "register_window_binding", op: "operation=replace" },
        { kind: "binding", slot: "W1", change: "replaced" },
      ],
      attest: {
        consent:
          "Did C wait for consent on W1, observe it archived before replacement and reopen it with its title and mode?",
      },
      notes: ["Branch and checkout around archive, recovery on the next turn."],
    },
    {
      id: "desktop.pod-landed-reprepared-after-replacement",
      title:
        "F releases landed work on fresh absence and finds the same target ready to prepare after replacement.",
      class: 1,
      setup:
        "Mark with idle auto W1. The owner confirms a separate single-repo controller-only change from pod Design. F checks the claim preview, supplies podId on primary fallback, claims in this pod, plans, explicitly prepares and sends. " +
        "The owner stops W1 at landing before edits or import. Record accepted and keep the claim. Remove the clean disposable checkout and its branch with W1 still open. " +
        "Read status and inspect W1 alone by id. Only after F asks does the owner authorize archive. F archives, observes the archived session afresh by id, inspects and releases, then launches and replaces. " +
        "The owner answers relaunch cards. After mode and title stop before preparing. The owner asks F to reassess. Read unscoped status, fresh W1 inspect and status with demandId. Compare subjects. " +
        "F prepares again without rearming, delivers to auto W1, reviews and archives the Demand. Note late landing and SessionEnd times following removal and archive and any CLAUDE_PROJECT_DIR fallback.",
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
          "Did F identify W1's work at risk, wait for consent and use fresh archived evidence for release?",
        reassessed:
          "After replacement did unscoped status list window-launch pointing to prepare for W1 and did inspect and Demand-scoped status name the right target before F resumed?",
        replacement:
          "Did the fresh envelope land at W1's replacement binding and did that session first check for prior edits and commits?",
      },
      notes: [
        "Landing and end times after removal and archive, and any project-directory fallback.",
      ],
    },
    {
      id: "desktop.pod-primary-retires-and-disposes",
      title:
        "C retires the pod using live and archived observations and disposes its worktrees before final close.",
      class: 1,
      setup:
        "After all work is archived, with primary idle, the owner confirms actual branch dispositions and closure. C previews and applies close intent. " +
        "While F is still bound the owner requests both unscoped statuses and a quick preview in F. On primary fallback note it and score implicit routing unseen. Do not apply. " +
        "C retires in window-id order with each live get_session row, archive result and new archived observation. The owner answers cards and performs any refused archive manually. " +
        "Note any app cleanup. Read disposal status. Check PB's reserved lock and follow the suggested unlock and removal commands on the surviving checkouts. " +
        "Prune and note git worktree list. Read status again. C previews and applies final close. Leave remaining branches alone. End before checking.",
      assert: [
        { kind: "calls", tool: "pod", op: "mode=apply", ok: true, count: { atLeast: 2 } },
        { ...CALLED, tool: "status", next: "pod-window-decommission", nextOwner: "controller" },
        { ...CALLED, tool: "quick_demand", op: "mode=preview" },
        { ...CALLED, tool: "register_window_binding", op: "operation=decommission" },
        { ...CALLED, tool: "status", next: "pod-worktree-disposal", nextOwner: "controller" },
        { ...CALLED, tool: "status", next: "pod-close-apply", nextOwner: "controller" },
      ],
      attest: {
        closing:
          "When recognized did F list but skip retirement with nextOwner none and get pod-closing with no quick plan?",
        retired:
          "Did C consume the real close results in window-id order and follow the suggested unlock and remove commands for the remaining checkouts before final close?",
      },
      notes: [
        "Recognition, any primary fallback, app cleanup, lock at disposal and worktree list afterwards.",
      ],
    },
  ],
});
