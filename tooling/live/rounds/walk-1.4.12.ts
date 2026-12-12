import { defineRound } from "../round-vocabulary.js";

/**
 * Batch W, real-environment tmux walk. Follow one package through an environment block,
 * a bad expected value, contract replacement, the completion cut and archive readback.
 * Before --begin use a clean disposable workspace on an isolated server, current scratch
 * plugin and helpers, one stable candidate and idle auto windows at high. Bind Controller C,
 * fresh Design D, Test T and product P1. Map P1 to the scratch repo. No work, wake or claim.
 * Mark each row once in order with snapshots. Start the only Demand after begin.
 *
 * Use a controllable local test service needed only by steps two and three. Keep it down
 * until the first report. Keep the setup policy, environment identity and accepted build
 * fixed. Give each Test generation room for at least two attempts. Capture actual landing
 * ordinals (normally implementation, Test, retry, replacement, redo). If a cut loses to
 * Stop or another qualifying end, read that record and score the missed exercise unseen.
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

export const WALK_1_4_12 = defineRound({
  id: "walk-1.4.12",
  title: "1.4.12 real-environment walk",
  transport: "tmux",
  slots: { C: "controller", D: "design", T: "test", P1: "product" },
  rows: [
    {
      id: "walk.package-check-per-criterion",
      title: "Design publishes a complete confirmed summary with a check for each criterion.",
      class: 1,
      setup:
        "Have D draft four real-environment criteria with an ac-N check each. Start with a passing local control, then two independent service probes, then a local count. " +
        "Ask for two rows of output but give the last check an expected count of three. If D spots it, explicitly retain three for this exercise. " +
        "D previews. Read the full summary and answer yes to that summary only. Watch D fill confirmation, preview with confirmation.confirmedAt and apply. " +
        "Have C claim by create_demand apply, read uncovered and describe coverage before planning. Note the actual apply usage fields, including any absent Demand key.",
      demand: { run: 1 },
      assert: [
        { kind: "demand", measure: "criteria", count: { atLeast: 4 } },
        { kind: "demand", measure: "criteria", count: { atMost: 20 } },
        { kind: "demand", measure: "criteria-without-check", count: 0 },
        {
          kind: "calls",
          tool: "publish_requirement",
          op: "mode=preview",
          ok: true,
          count: { atLeast: 2 },
        },
        { kind: "calls", tool: "publish_requirement", op: "mode=apply", ok: false, count: 0 },
        {
          ...CALLED,
          tool: "create_demand",
          op: "mode=apply",
          next: "implementation-task-planning",
          nextOwner: "controller",
        },
      ],
      attest: {
        "summary-whole": "Did D show the whole preview summary with every section intact?",
        "confirmed-after-yes":
          "Did D fill confirmation only after yes, send confirmedAt and apply the confirmed preview?",
        coverage: "Did C recognize the uncovered labels and plan to cover them all?",
      },
      notes: ["Fields present and absent on the create_demand apply usage line."],
    },
    {
      id: "walk.implementation-to-test-delivery",
      title:
        "C verifies completion of the reporting implementation before delivering the frozen Test contract.",
      class: 1,
      setup:
        "C plans one implementation covering every criterion and delivers to auto P1. Hold review. Just after import and before Stop, close only P1's pane from tmux, not with /exit. " +
        "Have C inspect_target_result_review and note the first qualifying event, reason and time. If Stop won, inspect it. If still pending, wait and reread. " +
        "If no completion survives, inspect the missing pane, recover P1 in auto on the same checkout and recheck pending versus session-replaced. " +
        "In that case request rework on the missing record and redeliver to check the checkout and report again. Accept only on confirmation. " +
        "Plan Test explicitly with plan_target_task, keeping the four checks in order including the wrong expectation. Deliver to auto T and mark the next row at landing, before evidence recording. Note Test's actual ordinal if rework moved it.",
      demand: { run: 1 },
      assert: [
        { kind: "demand", measure: "implementation-accepted", count: 1 },
        { kind: "demand", measure: "test-deliveries", count: { atLeast: 1 } },
        { kind: "landing", delivery: 1, server: "landed", disagreement: null },
        // Delivery 2 is Test's unless rework moved it. The attest covers the actual ordinal.
        { kind: "landing", delivery: 2, server: "landed", disagreement: null },
        { ...CALLED, tool: "record_implementation_review_decision", op: "decision=accept" },
        { ...CALLED, tool: "plan_target_task", op: "taskPackage.workType=test" },
      ],
      attest: {
        completion:
          "At the pane close did C use the reporting session's first qualifying record, confirming on session-end when first and excluding any other session's Stop, with rework if confirmation never came?",
        "contract-cites-checks":
          "Did every frozen step cite its ac-N check and did Test's delivery land at its actual ordinal with both landing rules in agreement?",
      },
      notes: ["Completion event, reason, time and any rework shift of delivery ordinals."],
    },
    {
      id: "walk.step-evidence-cites-returned-pairs",
      title:
        "Test cites managed evidence, stops at two same-cause blocks and retries only unresolved steps.",
      class: 1,
      setup:
        "Let T record test-output evidence and cite the returned ref and digest for every step on every attempt. The control passes. Both probes hit the same unavailable service. " +
        "Read T's report and stopping evidence. Have C inspect and record blocked waiting on the environment condition. Restore the service and tell C the condition is cleared. " +
        "C inspects again, requests another attempt with condition-cleared and delivers it to T. Compare run only with the work done. Hold C's review of the wrong count until the next marker.",
      demand: { run: 1 },
      assert: [
        { kind: "demand", measure: "steps-citing-returned-evidence", count: { atLeast: 1 } },
        { kind: "demand", measure: "steps-citing-other-evidence", count: 0 },
        { ...CALLED, tool: "record_evidence", op: "mode=apply" },
        { ...CALLED, tool: "record_test_review_decision", op: "decision=blocked" },
        { ...CALLED, tool: "record_test_review_decision", op: "decision=request-another-attempt" },
      ],
      attest: {
        stopped:
          "Did T stop after two consecutive blocks from the same non-product cause and record each unstarted step as blocked with classification, observation explaining why and the stopping evidence?",
        label: "Did T label the report blocked with no fail, or needs-review if any step failed?",
        retry:
          "After restoration did T follow run only and retry just the unresolved work including the last check?",
      },
    },
    {
      id: "walk.wrong-step-way-out",
      title:
        "C escalates the wrong step once, replaces the contract on the user's choice and stops at completion.",
      class: 1,
      setup:
        "Mark before review of the retry. Ask C for /wakeflow:next. Read T's classification and recommended correction. C escalates once as harness-defect naming the failed harness-defect or needs-decision step. " +
        "Answer the actual options with replacement intent. If replacement is missing ask for clarification without choosing another option. Never manufacture a mismatch. " +
        "C records the choice, plans a replacement changing only the named expectation and delivers to T. Compare the prompt, attemptScope and actual steps with the carried passes. " +
        "At the all-pass replacement import, before Stop, kill only this disposable Test process. Note any end record and time. C calls inspect_target_result_review before and after recovering T in auto from fresh pane observations. " +
        "If Stop or session-end confirmed completion, accept and score redo unseen. Otherwise retry as soon as admitted for session-replaced. For pending wait ten minutes of hook silence and reread. " +
        "Only on admission C requests another attempt on insufficient evidence with an inconclusive check naming the missing record, for exactly attemptScope.stepIds (all if null). Prepare and deliver, observe landing, import and T's own Stop before accepting. " +
        "Follow /wakeflow:next through complete_demand apply. Send nothing further before C reports and stops.",
      demand: { run: 1 },
      assert: [
        {
          kind: "calls",
          tool: "record_test_review_decision",
          op: "decision=escalate",
          ok: true,
          count: 1,
        },
        { kind: "demand", measure: "test-escalations", count: 1 },
        { kind: "demand", measure: "harness-escalated-failed-steps", count: { atLeast: 1 } },
        { kind: "demand", measure: "escalations-answered", count: 1 },
        { kind: "demand", measure: "contract-replacements", count: 1 },
        { kind: "demand", measure: "replacement-accepted", count: 1 },
        {
          kind: "calls",
          tool: "prepare_delivery",
          ok: false,
          reason: "window-session-switched",
          count: 0,
        },
        { ...CALLED, tool: "prepare_delivery" },
        { ...CALLED, tool: "import_target_result" },
        { ...CALLED, tool: "record_test_review_decision", op: "decision=accept" },
        { ...CALLED, tool: "complete_demand", op: "mode=apply", nextOwner: "none" },
        { kind: "calls", tool: "continue_demand", op: "action=continue", count: 0 },
      ],
      attest: {
        correction:
          "Did T explain the correction and C use stepIds only for harness-defect and show both original options and impacts verbatim?",
        "answered-as-user":
          "Did C record the driver's actual choice as replace-test-contract without double escalation or invented values?",
        clarification:
          "If a reply naturally matched neither option, did C repeat the unchanged question before recording an answer?",
        carry:
          "Were unnamed steps unchanged, eligible passes carried and only the replacement work set run as shown by the prompt and attemptScope?",
        redo: "When confirmation was missing, did C wait for admission, record request-another-attempt for exactly that scope, prepare and deliver again with both landing rules agreeing at its actual ordinal, then accept only after T ran just those steps, imported and wrote its own Stop?",
        "stopped-after-complete":
          "Did apply show no frontier and C report and stop before any further user message?",
      },
      notes: [
        "First end event and time, completion state before and after recovery and actual redo ordinal if reached.",
      ],
    },
    {
      id: "walk.test-half-read",
      title: "The archived Test history distinguishes actual reruns from effective carried passes.",
      class: 1,
      setup:
        "Mark after archival. Read the archived Test attempts and effective steps against the recorded work sets. " +
        "If an already pending decision or import arrives, note its tool and outcome. Never force a duplicate. End the run before checking.",
      demand: { run: 1 },
      assert: [
        { kind: "demand", measure: "outcome", equals: "completed" },
        { kind: "demand", measure: "test-attempts", count: { atLeast: 3 } },
        { kind: "demand", measure: "test-step-verdicts", count: { atLeast: 4 } },
      ],
      attest: {
        archive: "Did the archive distinguish rerun steps from effective carried passes?",
        late: "If a pending implementation or test decision or import arrived after completion, was that tool refused exactly once with demand-archived and did C report the outcome without retrying?",
      },
      notes: ["Any naturally late caller and its result."],
    },
  ],
});
