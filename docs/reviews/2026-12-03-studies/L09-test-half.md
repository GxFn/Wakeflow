# L09 - The test half of a Demand (real-environment)

Read-only review of the committed state at `857a9c9c` (`dev/1.4.11`). None of the files `git status` lists as modified
lie on this line. Builds on gate-log 13.338 (walk) and study S6. Tags: READ = read in code/text; INFER = sequence
derived from read code, not run. Paths are repository-relative.

## 1. Step table

| # | Actor, tool | Checks and refusals | Writes | `next` afterwards | Shipped sentence |
|---|---|---|---|---|---|
| 0 | Design, `wakeflow_publish_requirement` | testing decision `real-environment`; more than 20 criteria -> `real-environment-criteria-exceeded:<n>:<max>` (H25) | requirement record | `pending` package -> Controller claims | Design reference (out of scope here) |
| 1 | Controller, implementation review | every non-superseded implementation target must be `accepted` before testing | review decisions | `test-task-planning` (demand scope, no target id) | `review-and-completion.md:73` |
| 2 | Controller, `wakeflow_plan_target_task` (`workType: test`) | `testing-mode:*`, `demand-lifecycle:*`, `awaiting-decision`, `implementation-targets-missing`, `implementation-target-not-accepted:<id>`, `test-target-open:<id>`, `lineage-retest-required/-target:<id>`, `test-retest-not-authorized`, `lineage-unexpected` (`tasking/decide.ts:351-390,472-480`); `step-record-drift`, `step-section`, `step-item-unknown` + `acceptance-items:<n>` (`:291-310`); `test-contract-uncovered:<item>` (`:318-339`); duplicate criterion -> `invalid-request/task-package` with the step's path (`task-package.ts:397-398`, `tasking/service.ts:105-111`); `contract-step-changed:<id>` on a replacement (`tasking/decide.ts:412-432`); `task-plan-review-not-requested` if `planReview` sent (`tasking/service.ts:436-438`); `test-environment-authority` | `tasking.target-task-planned` with Wakeflow-derived window, environment (source landing), baselines (all accepted implementation targets, `tasking/decide.ts:483-506`) and lineage (`retest` or `contract-replacement`, `tasking/service.ts:378-395`); projection | `test-delivery-planning`, owner `test-delivery-preparation` | `planning-and-delivery.md:65-66,79-115` |
| 3 | Controller, `wakeflow_prepare_delivery` | phase `planned` / `test-another-attempt-requested` / rejected after 3 re-arms; `prompt-capacity` (`prompt.ts:527-529`) | envelope with attempt: initial, or rerun scoped to the decision's `stepIds`; setup directive from `setupPolicy` (`test-execution-attempt.ts:101-108`); ordinal <= `maxAttempts` (`:214`) | `test-host-effect-execution` (agent host) | `planning-and-delivery.md:204-221,257-262` |
| 4 | Controller + helper / `send_message`, `wakeflow_record_delivery_outcome` | landing by hook record | outcome | `test-target-result-import`, owner the Test window | `planning-and-delivery.md:268-311` |
| 5 | Test, `wakeflow_status`, `wakeflow_record_evidence` | role gate allows import, evidence, status (`wakeflow-role-tool-access.ts:28-32`) | one `test-output` record per step from `fixtures/` | - | Test `SKILL.md:94-117`; `test-execution.md:17-75,168-188` |
| 6 | Test, `wakeflow_import_target_result` | `target-phase:test-delivery-prepared`, `fence-mismatch`, `evidence-*` (`result-review/service.ts:497-600`), `privacy:*`, report outside scope / `completed` missing a scoped step -> `relation` (`test-target-result.ts:58-78`), `blocked` with a `fail` step; `supersedes` once before a decision | target result (verdict derived), callback; claim released | `test-result-review`, owner Controller | Test `SKILL.md:126-142` |
| 7 | Controller, `wakeflow_inspect_target_result_review` | read only | - | unchanged | `review-and-completion.md:6-15` |
| 8a | Controller, `wakeflow_record_test_review_decision` `accept` | union verdict pass, outcome `completed`, Stop record (`result-review/decide.ts:709-716`; `controller-test-review-decision.ts:242-248`) | decision | `completion-preflight` | `review-and-completion.md:175-181` |
| 8b | same, `request-another-attempt` | `no-pending-step`, `attempt-capacity:<n>`, `classification:<id>:<c>`, `flaky-repeat:<id>`, `step-scope`, `step-uncovered` (`decide.ts:572-614`); env rerunnable only when resumed | decision | `test-delivery-rerun-planning` -> step 3 | `review-and-completion.md:182-191` |
| 8c | same, `blocked` | `blocked-basis` unless outcome blocked or an `environment` step | decision | `test-review-blocked` -> `condition-cleared` -> 8 | same |
| 8d | same, `escalate{product-defect}` | `product-defect-missing`, `remediation-step/-uncovered:<id>` (`decide.ts:658-676`) | decision + remediation authorization, same commit; generation `test-product-defect`; pending retest | `implementation-delivery-planning` (prepare the fix) -> accept -> step 2 with `{kind:"retest"}` | `review-and-completion.md:193-201,318-319` |
| 8e | same, `escalate{needs-decision}` | `escalation-options-missing` | decision + escalation | `awaiting-decision` (user) -> record-decision -> 8 | `review-and-completion.md:180` |
| 8f | same, `escalate{harness-defect}` | `harness-steps-missing`, `harness-step:<id>`, `harness-product-defect:<id>`, `escalation-options-fixed` (`decide.ts:635-655`) | options written by Wakeflow in the workspace language (`result-review/service.ts:2037-2079`) | `awaiting-decision` | `review-and-completion.md:203-222` |
| 9 | Controller, `wakeflow_continue_demand` record-decision | `decision-option-missing/-unknown` (`demand/decide.ts:400-402`) | replace: generation `test-contract-replaced` + pending replacement (`demand-aggregate-state-lifecycle.ts:93-140`); keep: wait ends | replace -> `test-task-planning`; keep -> `test-result-review` | `review-and-completion.md:216-222` |
| 10 | Controller, `wakeflow_complete_demand` | `requirement-coverage`: only steps of `test-accepted` current-generation contracts count (`demand-acceptance-coverage.ts:158-205`) | archive | idle | `review-and-completion.md:377-389` |
| 11 | Controller, `wakeflow_continue_demand` requirement-supplement | `supplement-package-required`, `real-environment-criteria-exceeded` | earlier test targets become history (`demand-aggregate-state-model.ts:450-460`); next contract must cover source + supplement criteria, written `<requirementId>/ac-N` | new package first | `review-and-completion.md:414-432` |

## 2. Findings, most severe first

### DEAD END

**D1 (NEW). A test result imported as `needs-review` (or `blocked`) with nothing pending can never be accepted or rerun.**
READ `result-review/decide.ts:713` (accept needs `completed`), `:566-570,579` (rerun needs a pending step), `:719-723`
(`blocked-basis`); `controller-test-review-decision.ts:243`. Sequence (INFER): Test runs every in-scope step, all pass,
and imports `needs-review` (e.g. because its risks list departures). Allowed decisions = `[escalate]`; the user's answer
unlocks nothing; supersede is refused once a decision exists (`result-review/service.ts:424-425`). Only cancel remains.
No test text tells Test which outcome to import: Test `SKILL.md:126-138` and `test-execution.md:220-234` only say a
`completed` report needs every step; the target skill Test reads first presents `needs-review` as "a normal ending"
(`wakeflow-target/SKILL.md:146-149`), and "Do not decide the test outcome for the Demand" (Test `SKILL.md:51`) invites
it. Gate-log 13.126 shows the rule "accept only `completed`" was known; the text never carried it to Test. No test
imports an all-pass `needs-review` test report (`tests/capabilities/result-review/test-review-rerun-scope.test.ts:191-269`
always leaves a pending step). Smallest correction: let a test `accept` require union verdict `pass` and every in-scope
step recorded instead of `outcome === completed` (two places), or at least one Test sentence: "import `completed` when
every step in this attempt's scope has a record; `needs-review` only when you leave a step out; `blocked` only when the
environment stopped you".

**D2 (NEW). A test contract too long for one prompt is planned but can never be delivered.** READ: each step's
given/when/then is up to 16,384 characters, 20 steps, plus question, boundary and 8 stop conditions of the same size
(planning request and `task-package.schema.json` `humanText`); the test prompt prints all of them unabridged
(`prompt.ts:454-477`) and refuses above 65,536 characters (`prompt.ts:527-529`, `kernel/prompt-digest.ts:20`); the
request bound is 2 MiB (`kernel/limits.ts:15`). Sequence (INFER): 20 criteria, steps that carry the check, environment
and runs as B5 asks (`planning-and-delivery.md:90-108`), about 3,300 characters each -> plan commits -> every prepare is
refused `capacity-exceeded/prompt-capacity` -> a `planned` test target blocks another test plan (`test-target-open`,
`tasking/decide.ts:376`) and nothing replaces a planned test target (replacement lineage excludes tests, `:171-173`;
harness-defect needs a result). Cancel only. No test. Smallest correction: render the prompt's test section at planning
and refuse there with a blocker, or print long steps by reference to the task package as anchors already are
(`prompt.ts:311-329`).

**D3 (NEW for `flaky-repeat`; capacity part by design). A failed step whose class is not `harness-defect` or
`needs-decision` has no way on once its rerun is refused.** READ `decide.ts:589-590` (`flaky-repeat`), `:580`
(`attempt-capacity`), `:624-627,643-650` (only harness-defect/needs-decision steps are nameable for replacement).
Sequence: ts-3 `flaky` in attempt 1 -> rerun -> `flaky` again -> rerun refused, `harness-step:ts-3`, accept refused ->
escalate, answer, same set -> cancel. Exactly the H23 dead end, for a class B4 left out; a measured step whose
spread rule is too tight is the likely case (S6 2.3 relies on this refusal). No text names `flaky-repeat`. The
capacity case ends in cancel in `card-07/bug-attempt-capacity` (D4, §13.241), so it is accepted design.
Smallest correction: make a failed `flaky` (and `missing-evidence`) step nameable in `escalate{harness-defect}` once
its rerun is refused, so the user can choose a replaced contract.

### DEFECT

**F1 (NEW). Superseded test reports feed the step view: baselines and the flaky rule read a withdrawn record.**
READ `demand-test-step-views.ts:62-81` takes every test result of the target and of the retested target from
`history.targetResults`, which keeps superseded results (`demand-event-sourcing-repository.ts:556-632`);
`passedStep` returns the first `pass` in any of them (`test-step-view.ts:60-77`); `previouslyFlakyStepIds` uses
`priorAttempts.find(ordinal - 1)`, i.e. the first result of that attempt in history order - the superseded one
(`result-review/service.ts:1215-1231`). Sequence (INFER): generation 1 imports R1 {ts-1 pass}, then R2 superseding it
{ts-1 fail, product-defect}; product-defect escalation, fix, retest generation 2; attempt 1 is `needs-review` with ts-1
left out and ts-2 failing `harness-defect`. ts-1 gets R1's pass as "approved baseline", so it is not pending; the rerun
scope excludes it; attempt 2 `completed` -> accept, and `requirement-coverage` counts ts-1's criterion on a pass Test
itself withdrew. The same root makes `flaky-repeat` fire (or not fire) on the superseded record. No test combines
`supersedes` with test step views. Smallest correction: drop results that another result `supersedes` before building
`priorAttempts` and `retested`.

### CONTRADICTION

**C1 (NEW). "The steps that already passed may stay unrun and are accepted on the previous generation's baseline."**
Text `review-and-completion.md:196-199`; same claim in `tasking/decide.ts:315`. Code: a retest's first attempt is
`initial` with scope = all steps (`test-execution-attempt.ts:186-204`), so `completed` needs every step
(`test-target-result.ts:75-77`) and accept needs `completed` (`decide.ts:713`). A previously passed step left unrun
gives `needs-review`; if the recorded steps all pass, that is D1; only when some recorded step fails rerunnably does the
baseline carry. Test `SKILL.md:132-134` ("a step you leave out ... is pending, not waived") is false for such steps,
and the retest prompt says nothing about generations (`prompt.ts:454-477`). Correction: say the retest runs every step
(the replacement option text already says "runs from the start", `result-review/decide.ts:835-836`), or adopt D1's fix.

**C2 (NEW). "A product-defect repair authorization ... returns the Demand to `implementation-delivery-planning`: plan
the repair target from there"** (`review-and-completion.md:318-319`). The affected targets move to
`product-defect-rework-requested`, whose frontier is delivery preparation (`wakeflow-target-phases.ts:182-186`); a new
plan is refused `test-retest-pending` / `test-target-present:<id>` (`tasking/decide.ts:456-466`).
`planning-and-delivery.md:257-258` has it right. Correction: "prepare the repair delivery of each affected target".

**C3 (NEW, low).** `test-execution.md:136-137` "Only harness defects, flakiness and missing evidence can justify another
attempt"; code also reruns `environment` steps once resumed (`decide.ts:583-586`, H9), as the Controller text says
(`review-and-completion.md:182-185`). Correction: add "and environment steps once the user cleared the condition".

**C4 (NEW, low).** Tool description "lineage=retest in remediation" (`tasking/contract.ts:29`) omits the retest after
`replace-test-contract`, which needs the same lineage (`tasking/decide.ts:377-383`).

**C5 (NEW, low).** Parking a result the user must settle as `blocked` (`planning-and-delivery.md:159-166`) is refused for
a test result without an environment step or blocked outcome (`blocked-basis`, `decide.ts:719-723`); for tests the
user question goes through `escalate`. One clause in the parked-results section.

### GAP

- **G1 (NEW).** The setup directive the test prompt prints (`- setup: prepare-fresh-environment` /
  `reuse-confirmed-environment`, `prompt.ts:468`, `test-execution-attempt.ts:101-108`) appears in no Test text (grep of
  `wakeflow-test/` finds neither token). A rerun under `fresh-per-attempt` therefore depends on Test guessing that it
  must apply the testing decision's reset text (walk 13.338 item 2). Correction: two lines in `test-execution.md`
  "Before the first step".
- **G2 (NEW, INFER).** The test prompt's reading order is "the selected members when any supplement member is selected,
  otherwise all source members" (`prompt.ts:128-148`). Nothing makes a test package select the landing document of each
  package its steps cite, and the derived `environment` document (source landing) drops out of the reading order when
  only supplement members are selected; Test then has a member ref without a path. Correction: always add the
  environment member, and every cited package's landing, to a test prompt's reading order.
- **G3 (not in register; S6 item 3).** Nothing tells Test what to do with `allowedSkills` (load them, missing one =
  `environment`); Test `SKILL.md:24-27` only lists them in the reading order.
- **G4 (NEW, low).** A step may cite any managed evidence of the Demand (an earlier attempt's, the Controller's, a
  commit record); only existence, digest and a locator-declared kind are checked (`result-review/service.ts:575-600`).
  Freshness of step evidence rests on Test's honesty; record it as a known limit.
- **G5 (NEW, low).** `next` for `test-task-planning` carries no retest target (`demand-controller-route.ts:393-399`);
  the id comes only from the decision just recorded or the refusal `lineage-retest-required:<id>`.
- **G6.** Untested: D1, D2, F1, the retest-generation omission of C1, `flaky-repeat` followed by escalation.

### SIMPLIFY

- `escalationWithFixedOptions` returns early on `userDecision === undefined` for harness-defect
  (`result-review/service.ts:2043`); the request schema's `else` branch requires `userDecision` for every
  non-product-defect escalation, so the branch is dead. Drop the second condition.
- `next === undefined` in `deriveContractReplacementStepBlockers` (`tasking/decide.ts:424`) cannot happen after the
  coverage check (`tasking/service.ts:474-482`) within one generation; keep only if continuations could ever reach it.

### Registered, re-confirmed (not repeated above)

H24 (1)-(6) (criterion-keyed baselines across changed wording, one generation back, archive page), H23 rest (no
transport walk of the way out; older server refuses a stream that used it), H25 rest (supplement preview cannot count
the Demand total), D4 rest (multi-repository Demand), S6 W1-W6 (install rules, isolation, timed runs, old revision,
unseen contract).

## 3. Verified sound

- One step per criterion, all criteria, at most 20; supplement criteria keyed by record digest plus item
  (`task-package.ts:397-399`, `tasking/decide.ts:291-339`); limit tied to schemas (H25).
- Test planning admission and retest lineage: one open test generation, lineage must name the pending retest, kind
  written by Wakeflow (`tasking/decide.ts:367-390`, `tasking/service.ts:378-395`); implementation planning closed while
  a test generation exists (`:456-466`).
- Baselines, window and environment derived by Wakeflow, never authored (`tasking/decide.ts:483-506`,
  `demand-post-acceptance-route.ts:278-296`).
- Attempt budget, setup directive and rerun scope bound into each attempt and rechecked against the package
  (`test-execution-attempt.ts:207-262`); re-arm exhaustion resends the same attempt (`delivery/service.ts:606-611`).
- Import: scope, `completed` coverage, `blocked` without `fail`, evidence resolution with digest, supersede once before a
  decision (`test-target-result.ts:58-78`, `result-review/service.ts:409-433,497-600`).
- Rerun scope equals the pending set (W23), environment rerun after resumption (H9), flaky rule, capacity
  (`decide.ts:566-614`).
- Product-defect mapping exact and atomic with the decision (`decide.ts:658-676`, `result-review/service.ts:1987-2030`).
- Way out: nameable set, product-defect first, options fixed and localized, answer only by token, replace closes the
  generation and authorizes one replacement, unnamed steps verbatim by criterion (`decide.ts:635-655,862-908`,
  `demand-aggregate-state-lifecycle.ts:93-140`, `tasking/service.ts:401-426`); text matches
  (`review-and-completion.md:203-222`, `test-execution.md:112-143`).
- Completion counts only accepted current-generation contracts under real-environment; continuation makes earlier test
  targets history (`demand-acceptance-coverage.ts:158-205`, `demand-aggregate-state-model.ts:450-460`).
- Walk 13.338 items 1, 3 and 5 are now in shipped text (blocked/harness-defect for a forbidden install, measured steps
  keep runs and rule, departures listed as risks: `test-execution.md:44-75`, `planning-and-delivery.md:90-108`).

## 4. First three things to look at on a real host

1. **Which outcome a Test window imports** when every step passes but its risks list departures or "would also pass
   before the change". If it picks `needs-review`, confirm `allowedDecisions` is `["escalate"]` (D1) before anyone
   decides.
2. **The way out, end to end, on tmux and on desktop** (H23 rest): plant a step whose expected value contradicts its
   criterion; check Test classes it `harness-defect` with a corrected step first in `recommendedAction`, the option
   `impact` the user sees, the recorded `chosenOption`, `contract-step-changed` on an edited unnamed step, and that the
   replacement generation runs every step.
3. **A rerun under `fresh-per-attempt`** with a stateful step (walk 13.338 item 2): does Test read
   `setup: prepare-fresh-environment` as "apply the testing decision's reset text" (G1)? In the same round, print the
   prompt length of the longest contract Design and the Controller produce for a 10-20 criterion requirement (D2).
