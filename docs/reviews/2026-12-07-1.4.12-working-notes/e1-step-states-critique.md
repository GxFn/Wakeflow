BLOCKING 1 / SERIOUS 4 / MINOR 7 - critique of e1-step-states-design.md (read-only, tree 63807aed + uncommitted docs, 2026-12-07)

Scope read: the design note and its brief; open-items H23-H30; roadmap s.3, s.6, s.8; V6 L09 C1/D1/F1; B4 note, critique, decisions;
B7b review; n1-brief and s4; the code below. Every file:line the note rests on was opened; those not named here were correct.

## BLOCKING

**B1. "Not started, not recorded" for every stop removes the only way out of a wrong contract setup.**
The note extends the omission rule to every stop and says a report "can have no step at all" when the environment does not
come up (note 6.2). Counter-example (public tools; contract ts-1..ts-6, maxAttempts 2, the package's setup line is wrong):
1. prepare/outcome; Test: setup fails, environment cannot be brought up, stop; per 6.2 nothing started ->
   `import_target_result{outcome: blocked, steps: []}` is admitted: `steps` needs minItems only for `completed`
   (`wakeflow-target-result-import-request.schema.json:167-200`), coverage is checked only for `completed`
   (`test-target-result.ts:93-98`); the report verdict is `cannot-conclude` (`test-target-result-report.ts:172`).
2. inspect: six undecided steps. `escalate{harness-defect, stepIds:[ts-1]}` -> `harness-step:ts-1`; without stepIds ->
   `harness-steps-missing`: only recorded failed steps are nameable (`decide.ts:642-656`; the replay audit reads the same
   records, `demand-event-sourcing-repository.ts:262-276`). `request-another-attempt` IS admitted (no failed step means no
   classification blocker, `decide.ts:583-600`) and repeats the same setup failure.
3. attempt 2 the same -> `attempt-capacity:2`; blocked/resume changes nothing; only `escalate{needs-decision}`, then cancel.
Today `test-execution.md:48-52` + `:234` record every step `blocked`/`harness-defect`, so step 2 allows the replacement.
Same root, environment variant: with no recorded `environment` step the guard that makes environment failures wait for
the user (`decide.ts:587-597`, "blocks rather than reruns" `test-execution.md:126-127`) is gone; the Controller may rerun
straight into the broken environment and burn the budget.
Should say: a stop never leaves zero records. Either keep `:234` for every stop (my P2 below), or at minimum record the step
the run could not start with the cause's classification and the setup output as its evidence; H30 then applies after it.

## SERIOUS

**S1. The H30 corner is per round, not once (note 6.4 bullet 3).** If the shared defect sits in every step's `given` (B5
allows setup text there), H30 stops after two steps, only those two are nameable (`decide.ts:644-656`), the others stay
word for word (`tasking/decide.ts:412-431`); the next generation runs, blocks on the next two, stops again. n affected steps
cost about n/2 replacements, each a user question and a fresh generation. Should say: P2 alternative (all nameable in one
escalation), or allow a replacement to change steps that have no record and no valid pass in the replaced generation (they
run anyway and, by 1.2, a changed step never carries) - or state the cost and register it.

**S2. The H30 text change leaves four shipped sentences contradicting it (same text on both hosts).** The note edits only
`test-execution.md:234` and the Stop conditions. Still saying the opposite: `test-execution.md:226-227` "none is missing";
`test-execution.md:77-78` "an unrun step is reported as unrun, with the reason"; `SKILL.md:39` "do not skip steps";
`SKILL.md:136-141` "`needs-review` only when a step is unreported ... so report every step in scope" (note 6.3 says import
`blocked`). Should say: list and rewrite all of them, or avoid the reversal altogether (P2 alternative needs none of them).

**S3. The count rule counts `blocked` verdicts only (note 6.1), but the same obstruction is often recorded as `fail`.**
The schema accepts `fail` with `environment` or `harness-defect` (`test-target-result-report-v2.schema.json:184-251`);
"connection refused" can honestly be either (`test-execution.md:93`). Then the rule never fires, and one `fail` also flips
6.3's label to `needs-review`. A Test window has to guess which verdict makes the rule apply. Should say: count consecutive
non-passing steps with the same classification and the same obstruction, any verdict, product-defect excluded.

**S4. Option B creates a second meaning of "scope" that three readers do not follow.** The run-only set of a replacement's
first attempt lives only in the prompt (`delivery/service.ts:665`, `prompt.ts:462-466` keyed on `rerunStepIds`) and in the
import's subtraction; the attempt record stays `initial`/null (`test-execution-attempt.ts:186-203`), so the inspection's
`attemptScope.stepIds` shows null (`service.ts:1242-1245`, `:1526`) while Test was told "run only ts-2"; `SKILL.md:137`,
`test-execution.md:226` and `review-and-completion.md:191` all speak of "the attempt's scope". Should say it once, as a
projection of the step-state function: the work set of an attempt = contract steps not in valid pass when it starts. For a
rerun it equals the decision's scope (stepIds required, `wakeflow-test-review-decision-request.schema.json:119-134`); for a
first generation, every step; after a replacement, the non-carried steps. The prompt line, the `completed` coverage, the
inspection's `attemptScope` and the three texts read it. This removes the "lineage first attempt" special case from the
import and the prompt (item 9) at no extra size.

## MINOR

M1. Readers that follow automatically but change visibly, not in the note: `wf metrics` loads the compiled judgment modules
(`tooling/metrics/archive-runtime.ts:500-501`, `:805-807`), so its counts on old archives move; an L09 C1-path target gets an
`accepted-unchecked` line (`demand-judgment.ts:566-581`) in the completion return (`lifecycle.ts:1570-1585`) and in the
idempotent replay of its old accept (`service.ts:1724-1729`). Note 5.1 says only "met becomes unknown". Name them.
M2. Archive page version (5.2): `demand-archive-page.ts:71` says bump when the rendering changes; the output changes. Without
a bump, a page re-rendered later (language) or by the other server in a race (`ledger-reading-pages.ts:438-449`) differs under
the same marker. Do a read-only census of L09 C1-path archives first; bump only if any exist.
M3. Update-moment cases 5.3.2 (old-rule scope, budget then spent: cancel only) and 5.3.4 (the user answered "new contract
runs from the start", `decide.ts:843,851`, and gets carried passes): a changed consent premise, not "harmless". Both need an
active Demand at deployment, which the formal workspace never has; say they are test-workspace cases.
M4. The note justifies baselines over lineage kind by future routes; on such a route every step may carry, the run-only set is
empty and `completed` needs one step (`test-target-result-report-v2.schema.json:86-103`). Accept still works on a zero-step
`needs-review`, but the delivery is pointless; state what planning does then.
M5. "Undecided and budget spent is the user's" (table s.3) holds only as the D4 class (`scenario-acceptance.md:44`): the
user's sole act is cancel. Acceptable, but say it in those words rather than as an open choice.
M6. Tests: capability test 3 passes on today's code (first-generation unrecorded steps are already pending,
`decide.ts:572-576`) - a pin, not a proof; the B1 sequence and one chained carry through public tools are untested.
M7. Not load-bearing: B4 critique M2 only asked to document the one-generation depth (`b4-design-critique.md:86-87`), it
did not choose it for the reason the note gives (s.4); the retest lookup is `test-step-view.ts:113-121`, not `:122-129`.

## Attacked, holds

- Equal `implementationBaselines` = product unchanged on every Wakeflow route: implementation planning is refused while any
  current test target or pending retest exists, in capability and reducer (`tasking/decide.ts:456-466`,
  `demand-aggregate-state-lifecycle.ts:401`); N1 lists planning only where admitted (s4 table: "test generation running or
  retest pending -> no gap frontier"); N2 only adds refusals. Holds after N1.
- Remediation always changes at least one baseline (`controller-product-defect-remediation-authorization.schema.json:47-50`,
  `demand-aggregate-state-review.ts:268-286`; the accept is on the rework's new result). Rework rejected and reworked again:
  same. Several repositories, one reworked: whole-set compare, everything reruns - strict, as ruled.
- Supplement between generations: continuation only from `completed` (`demand-aggregate-state-lifecycle.ts:167`), lineage
  null afterwards (`tasking/decide.ts:386-387`). Target superseded/replaced mid-retest: needs planning, refused.
- Checkout moved past the baseline, commits unobserved, edits outside Wakeflow: invisible to every rule (R33); the new rule
  is strictly stronger than today's.
- Chaining is pairwise per link; a step reworded in generation 2 and back in 3 cannot pick up generation 1 (3 vs 2 fails);
  unnamed steps cannot change on the replacement route (`tasking/decide.ts:412-431`), remediation breaks the chain anyway.
- Step 2 ("latest record wins") is needed: without it a generation-2 failure on the same product would be overridden by a
  generation-1 pass. The note's own cell (fail in attempt 1, omitted in attempt 2) is a real dead end today
  (`test-step-view.ts:113-121` falls through to generation 1; `decide.ts:720` blocks accept).
- Readers in `src`: every decision reader goes through `testUnitView` (`service.ts:1200-1247`); judgment, page, completion
  and acceptance return through `stepUnitsOf` (`demand-judgment-records.ts:269-301`); status and route read no step
  (`next-projection.ts:115-126`, `demand-controller-route.ts:271-289`); flaky-repeat and the stream audit read the result's
  own records (`demand-event-sourcing-repository.ts:218-280`) and agree with the new rule.
- No stored digest, snapshot or event moves: review unit digest from records (`service.ts:1124-1135`); result-review snapshot
  is zero-write (`demand-result-review-snapshot.ts:27-33`); replay recomputes neither coverage nor verdict
  (`createTestTargetResult` only at `service.ts:645`); the prompt is rendered only at prepare (`delivery/service.ts:1096`)
  and reused by replay/rearm (`:768-797`). Two servers at once: an outdated server's writes are refused (H26), only reads differ.
- Controller-only and quick Demands have no test target (`tasking/decide.ts:475`). Text budgets as stated
  (`agent-text-honesty.test.ts:73,80,90`; 165, 239, 475, 391 lines). Sizes honest (tests over the roadmap, said why).

## The exits matrix (item 3), compressed

In every review cell `next` names `test-result-review` or `test-review-blocked` (`next-projection.ts:115-126`); N1 does not
touch these. Valid pass: accept when all are valid and completion is confirmed; never nameable. Failed and rerunnable
(harness, first flaky, missing-evidence) with budget: rerun. Harness, needs-decision, out-of-scope, second flaky: escalate
{harness-defect}, replace gives a fresh budget. Environment: blocked, resume, rerun inside the budget. Product-defect:
remediation, then a generation where everything is undecided. Undecided: rerun with budget; otherwise it follows the failed
step's route in the same result. Cancel-only cells: budget spent with no nameable failed step (D4 class, pre-existing) and
the new zero-record stop (B1). Report kind matters only through `blocked` (admits the `blocked` decision) and `completed`
(coverage at import); accept ignores the label (B7b).

## P1 - how the carry takes effect

Recommend B, written as the single work-set projection of S4, impact line "unnamed steps that passed keep their passes".
For A: half the runtime, a pure import, no prompt or impact change, and a full rerun re-observes passes made under a setup
the user just called wrong. B wins: the ruling states the carry as its consequence; under A it happens only when Test errs.

## P2 - steps not started under H30

Recommend the alternative: record each as `blocked` with the shared cause, `observed` "not started: stopped after ts-a, ts-b
were blocked by ...", citing one managed record of the stop (steps may share evidence, `test-target-result-report.ts:194-203`).
Zero runtime, no reversal of `:77-78/:226-227/:234` or SKILL `:39/:136-141`; B1 and S1 vanish; failed now, undecided next generation.

## P3 - what "the step unchanged" covers

Recommend given/when/then and criterion plus `environment` (recordDigest, memberRef) and `setupPolicy`: the structural members
a setup fix touches (B4 decision 3 lets them change). Strongest case for the note: passes observed product behaviour and the
environment rarely changes inside a Demand. In doubt the ruling reruns. Residual: setup prose in `confirmedContext` (register).

## What the maintainer should decide before implementation

1. P2, and with it whether any stop may leave zero records (B1) - the only blocking point.
2. P1 A or B; if B, the single work-set rule (S4) instead of a lineage-first-attempt case in import and prompt.
3. P3 members; whether `confirmedContext` changes are registered or compared.
4. If P2 stays as the note has it: the replacement guard for never-recorded steps (S1) and the four sentences (S2).
5. The H30 count over classification, not verdict (S3).
6. Archive page: census of L09 C1-path archives first, then bump or not (M2).
7. Confirm "undecided + budget spent -> cancel" as the D4 class (M5).
