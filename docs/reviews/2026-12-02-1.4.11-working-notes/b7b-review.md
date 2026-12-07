MUST-FIX 1 / SHOULD-FIX 3 / NIT 4

# 1.4.11 batch B7b - independent review (HEAD 63651c88 plus the uncommitted batch, read 2026-12-06)
Tests run: `verify quick --files` on the two new tests, decide, required-evidence-gate, controller-test-review-decision and
agent-text-honesty: 28/28 passed (`.build/verification/run-hmatT5/receipt.json`). No gate, smoke or rebuild.

## MUST-FIX
**M1 T4 grants a decision the aggregate refuses** - `assets/agent-text/skills/wakeflow-controller/references/planning-and-delivery.md:169`
- False sentence: while an escalation waits, "... and the other targets' decisions are not" refused.
- Counter-example: target A is escalated (`awaitingDecision` set); the Controller records `escalate` on test target B (say
  harness-defect, the only route to a contract replacement). The review slice has no awaiting check (no `awaitingDecision`
  under `src/capabilities/result-review/`); the decider calls `escalateDemandAggregateState` (`demand-event-sourcing-decider.ts:820`),
  which fails on `current.awaitingDecision !== undefined` (`demand-aggregate-state-lifecycle.ts:44-49`), surfaced as
  `decision-rejected` (`demand-event-sourcing-command-handler.ts:251,266`), a code `refusals.md` gives no guidance for.
- Clean refusal, no stuck state; but the brief said "as the code has it", and a window acting on it meets an unexplained refusal.
- Fix: "... evidence and the other targets' accept, rework and blocked decisions are not; a second escalation is."

## SHOULD-FIX
**S1 Accept coverage is checked by the slice only; replay lost its proxy** - `src/governance/review/controller-test-review-decision.ts:243-248`
- The schema dropped `then.reviewed.targetResultOutcome const completed` (its `$comment` now says the slice checks coverage).
  Before, `completed` was the proxy: the import refuses `completed` with an unreported step (`test-target-result.ts:93-98`).
- A hand-built or buggy accept on a `needs-review` result with an unreported in-scope step now passes the schema, the governance
  assert and replay (`demand-event-sourcing-repository.ts:899` audits only harness-defect naming). Decide, the one writer,
  refuses it (`decide.ts:720`), so this is defence in depth - which the harness-defect audit already does for its rule.
- Fix: beside `assertHarnessDefectStepsNamed` (repository `:899`) refuse an accept whose result has non-empty
  `unreportedTestStepIds(report, taskPackage, testExecution.stepIds)` - the same function, so no second rule can drift.

**S2 RC-01 not registered: 1.4.10 cannot read an accept on a non-completed test result**
- 1.4.10's assert requires `completed` (`main:src/governance/review/controller-test-review-decision.ts:242`); the decision is
  parsed in the upcast (`demand-event-sourcing-event.ts:516`) and an upcast failure fails the whole stream (repository
  `:615-618`, main `:474-477`): after a downgrade such a Demand is unreadable. Older records still validate and replay the same.
- Fix: one dated register line naming the record kind and the accepted forward incompatibility, as H23 carries for B4.

**S3 The archive report asserts what the page says it cannot know** - `.../references/review-and-completion.md:368`
- "that nothing was pushed or merged" vs the page: "this page cannot tell whether it has been merged"
  (`src/governance/observation/demand-archive-page.ts:679-680`). Counter-example: the user merges or pushes the branch before
  completion; the Controller reports nothing was merged. (The brief's draft "not pushed" has the same gap.)
- Fix: "and that Wakeflow pushed and merged nothing - those steps are the user's" (as `assets/agent-text/README.md:59`).

## NIT
**N1 H29 names an unreachable source** - `docs/references/open-items.md:801` "同目标更早的尝试…通过过": a step that passed is
not pending (`decide.ts:572-576` names failed steps and unreported ones without a baseline) and its pass stays in the prior
attempts (`demand-test-step-views.ts:63-71`), so it never re-enters a same-target rerun scope; only the previous retest
generation's baseline produces the case. Fix: drop the same-target clause; "只在复测里遇到" instead of "最容易".
**N2 Design Step 3 vs the first preview's standing blocker** - `assets/agent-text/skills/wakeflow-design/SKILL.md:98` "If preview
reports a blocker, fix the draft"; the first preview always carries `user-confirmation-missing` (`requirement/decide.ts:379-380`).
Step 3's "not yours to ... answer" and Step 4 keep it safe. Fix: "a blocker other than `user-confirmation-missing`".
**N3 The Test reference keeps the old nameable set** - `assets/agent-text/skills/wakeflow-test/references/test-execution.md:138-143`
names only `harness-defect` and `needs-decision`; since item 2 a repeated `flaky` and an `out-of-scope` step are named too
(`test-step-vocabulary.ts:52-62`) and the user reads their `recommendedAction`. Fix: one clause naming them.
**N4 Completion inlines `currentTargetsOf`** - `demand-aggregate-state-lifecycle.ts:470-476` computes the same set as
`demand-aggregate-state-model.ts:468-480`, a second copy beside the gate and coverage. Fix: call `currentTargetsOf` there.

## Per item
- **1 Closed with a reservation** (S1, S2; dead end registered as H29). One check, two callers: `unreportedTestStepIds`
  (`test-target-result.ts:58-70`) from the import (`:93-98`, equivalent to the old inline check) and from the review view
  (`result-review/service.ts:1224-1228` → `decide.ts:720`). Newly admitted: `needs-review` or `blocked` with every in-scope step
  reported and the union verdict pass - right, the verdict derives from the records; a failed step still gives `verdict:fail`
  (`decide.ts:719`); a baseline-only pass is accepted as before (the H29 inconsistency); superseded results: item 3.
  The governance assert admits more than decide (S1).
- **2 Closed** - `test-step-vocabulary.ts:52`, `decide.ts:644-653`, repository `:218-275`. A first `flaky` is not nameable:
  "repeat" comes from the previous attempt's standing result (`previousAttemptFlakyStepIds`). replace-test-contract → a retest
  package by the Controller; keep-test-contract → the same review without a rerun (`decide.ts:847`), then another escalation
  or a cancel. `test-contract-replacement-routes.test.ts` drives both through the tools; the old set (harness-defect,
  needs-decision) would refuse its escalate on a repeated flaky step.
- **3 Closed** - `demand-test-step-views.ts:63-71`. The superseded set gathers every `supersedes`: a chain of two drops both
  earlier results; a superseded result of another attempt drops out of both lookups; a rework generation is a new target.
  The repository's ~50 lines add the previous-flaky lookup and the wider predicate (`:218-275`), a superset of B4's, so Demands
  from 1.4.10 or `ce442ea6` replay without refusal; derived views change only where a supersede chain exists (the fix).
  The hand-back's "accept refused either way" is a claim about the attempt the test drives, not needed for the fix.
- **4 Closed** - `demand-aggregate-state-model.ts:468`, gate `demand-verify-gates.ts:268`, coverage
  `demand-acceptance-coverage.ts:178`: the same set as both old inline hunks; completion reads the same set (N4); status and
  the board do not read coverage per target.
- **5 Closed** - `src/capabilities/tasking/contract.ts:29`.
- **6 Closed** - `tooling/codegen/refusal-reference.ts:163`, matching the release on replay (`delivery/decide.ts:261`,
  `delivery/service.ts:1614`).
- **7 Closed in the right place** - `src/capabilities/requirement/contract.ts:30` and the `confirmation` schema description;
  the implementer is right that the blocker has no guidance text and `next` is structural (`src/kernel/next-projection.ts:25-32`).
- **T1 Closed** (N2 nearby) - `wakeflow-design/SKILL.md:107-112`; two previews, apply on the second digest
  (`requirement/service.ts:584-656`).
- **T2 Closed** - the content-column rule `src/kernel/markdown-sections.ts:126-133` matches both places in `requirement-package.md`.
- **T3 Closed** - `wakeflow-test/SKILL.md:136-141`, `review-and-completion.md:190,198`.
- **T4 Not closed** (M1) - `planning-and-delivery.md:169`; the implementation-planning half is right (`tasking/decide.ts:477`).
- **T5 Closed** - `first-run.md:22-31`; reservation: "signed in" cannot be checked by name, the window must ask.
- **T6 Closed** - Controller `SKILL.md:154-158`; the demand section sits outside `ok` (`observation/service.ts:2117-2135`).
- **T7 Closed with a reservation** (S3). Commit facts hold, README EN/zh say the same; the red `?` is `permission_prompt` →
  attention (`claude-code-hook-observation.ts:89`), only in the claude profile's tmux part; the Node line is hedged "may"
  (`build-plugin-artifacts.ts:577` prints it; where the host shows it is unobserved).
- **T8 Closed** - E7 (`open-items.md:529`) is narrowed to the server's own limits and says a host cut is not covered.
- **Caps paragraph: closed with a reservation.** The failure rule is rewrapped (~78 columns) with `references/` restored; B7a
  touched only that paragraph (`git show 080c2ce2`), so its squeeze is undone. Each of the five constants has a dated comment:
  lines 210→220 (needed 220), bytes 12.5→13 KiB (13,293), reference lines 470→480 (475), rendered 15.5→16 KiB (16,141),
  words 2,350→2,450 (2,411; two of B7a's 50-word steps). Nothing squeezed; the long line at `SKILL.md:158` predates B7a.
  Reservation: the source is at both caps again (220/220 lines, 13,293/13,312 bytes); the next sentence needs another step.
- **Beyond the brief**: each is justified (fixture options for the new tests; the H23 line; H29 a real gap, N1; the tasking
  comment; the reflow is the caps paragraph; the keep text names the case, not the step). The roadmap hunk and H29's ruling
  line record the owner's 2026-12-06 rulings; they are not in the hand-back and were not judged as batch work.

## Checklist (`docs/standards/review-checklist.md`)
- RC-01 yes: S2; backward, old records validate and replay the same.
- RC-02 no: no new entry kind in a strict inventory.
- RC-03 yes: catalog 109,301 B, budget unchanged, digest test updated for the two changed descriptions.
- RC-04 yes: no tool, member or reference removed; descriptions only gained text.
- RC-05 no: no read-back of our own writes.
- RC-06 yes: views are derived, no stored state; a Demand from `ce442ea6` reaches the new views on replay.
- RC-07 no: no new mutation path.
- RC-08 no: no launch parameters.
- RC-09 no: nothing under `src/hosts/claude-code/assets/` changed.
- RC-10 no: no tool reading artifacts by file name.
- RC-11 yes: the red `?` follows from the hook code; the Node log is hedged and listed for the live round.
- RC-12 no: no window reported from status alone.
- RC-13 no: no user window choice touched.
- RC-14 yes: pinned sentences still pin their rules; one dated step per budget.
- RC-15 yes: both renders read; the red `?` sits behind the claude profile's tmux part; README EN/zh equal in content.
- RC-16 yes: schema `$comment` updated; M1 and S3 are text-versus-code mismatches.
- RC-17 no: no new path-reading test.
- RC-18 yes: the old NAMEABLE constant removed with no registry residue.
- RC-19 yes: no comment between arguments.
- RC-20 no: nothing varies with the Node version.
- RC-21 n/a: uncommitted; the rebuilt bytes are in the tree.
- RC-22 yes: one import change, needed (`unreportedTestStepIds`); no reorder.
- RC-26 yes: the new tests go through the tools; the decide test is level 0 and pure; the governance test calls the writer.
- RC-23 n/a: no gate yet.
- RC-24 n/a: no version change.
- RC-25 yes: register and roadmap lines carry no personal circumstances.

## The implementer's two questions
- **H29 direction.** The owner ruled on 2026-12-06 (`open-items.md:803`, roadmap E1): a pass counts only while the step and the
  product are unchanged, otherwise the step is pending and named. From the code this is the consistent direction: it keeps
  `step-unreported` at accept (`decide.ts:720`) and only widens `pendingViews` (`decide.ts:572-576`), so every state keeps a route.
  The ruling's open point (whether the two generations' implementation results can be compared) I did not check.
- **Keep after a repeated flaky or an out-of-scope step leads only to another escalation or a cancel - acceptable?** Yes, for
  this version: it is the keep `needs-decision` has had since B4, strictly better than the earlier cancel-only, and no product
  route exists (escalate{product-defect} needs a product-defect step, `decide.ts:669-670`). The text tells the truth at the moment
  of choice ("the only ways on are another escalation or cancelling", `decide.ts:847`, zh `:855`) and the H23 line registers it;
  N3 is the one place the Test window is not told about the new named steps.

## Not checked
- Live hosts: the two-preview publish, the red `?`, where "outside the supported range" appears, the `window-claimed` replay.
- The full gate, the smoke and `check:architecture` (not allowed / not run).
