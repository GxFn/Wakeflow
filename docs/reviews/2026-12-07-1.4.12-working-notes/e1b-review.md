MUST-FIX 1 / SHOULD-FIX 3 / NIT 4

# 1.4.12 batch E1b - independent review
I read the lane patch (33 files) against the 20 decisions, the note and the critique; I did not write the batch. Runs and breaks
were in a scratch copy of the lane tree, without `.git`, on Node 26.13.1, focused runs only.

## MUST-FIX
**M1 A superseding report erases a carried step's recorded failure (false acceptance).**
Code: `standingResults` and prior attempts `ordinal <` (`src/governance/demand/demand-test-step-views.ts:31`, `:176`); coverage is
the work set (`src/governance/result/test-target-result.ts:81`); supersede check `src/capabilities/result-review/service.ts:423-436`.
Run as a probe test in the copy, then deleted (two steps, maxAttempts 2):
1. gen 1: import `needs-review` [ts-1 pass, ts-2 fail harness-defect]; escalate{harness-defect, [ts-2]}; answer `replace-test-contract`.
2. Plan the replacement (ts-2 `then` reworded; environment and setup unchanged); prepare. The prompt says "run only: ts-2".
3. Import `needs-review` [ts-1 fail flaky, ts-2 pass]: committed (scope null, so a record of carried ts-1 is admitted).
4. Import `completed` [ts-2 pass] with `supersedes` = that result: committed (work set [ts-2]).
5. Inspect: ts-1 verdict null, baseline = the gen-1 result; ts-2 pass; allowed [accept, escalate]. accept: `test-accepted`.
ts-1's latest evidence is a fail on the same implementation, environment, setup and step words; it is accepted as a pass.
The path is new: on the base a superseding report had to cover the whole contract, and accept named every omitted step.
It follows the note's rule (2.1: a superseded result is no source), so it is a design gap, not an implementation slip.
It is realistic: `wakeflow-test/SKILL.md:145-147` has Test replace "a wrong record" by superseding, and `test-execution.md:62`
says "do not run them again", so a Test that did run a carried step has a reason to drop it.
Smallest fix (needs a ruling; decision 1 adds no refusal): a report with `supersedes` must record every step the superseded one
recorded, else `relation` at `$/steps` (an existing reason), beside `deriveSupersedeBlockers` or in `assertReportMatchesContract`;
one clause at `SKILL.md:145-147`; a capability test of the sequence. The alternative, counting a superseded result's non-pass
records in the earlier-record lookup, changes "standing".

## SHOULD-FIX
**S1 Nothing pins that a carried step's own record wins (break K survives).** `src/governance/result/test-step-view.ts:128`
With `&& !(carried.has(id) && recorded.verdict !== "pass")` the carry overrides the new attempt's fail; the six files I ran still
pass 46/46, and by reading no test builds a carried step with a record in scope. The brief names this case: the record must win
in inspection, judgment and archive page, which all read `deriveStepViews`. The code is right today. Fix: a pure case in
`tests/governance/result/test-step-view.test.ts` (ts-1 carried; current {[ts-1 fail flaky, ts-2 pass], null}: ts-1 fail,
baseline null, union `fail`), and inspect after step 3 of M1 in its capability test (accept refused `verdict:fail`).
**S2 Nothing pins that R′ is the latest standing result (break C survives).** `src/governance/demand/demand-test-step-views.ts:119`
With `>` turned into `<` the 9 files pass; by reading, the scenario row gives the same output (ordinal 1 either way). Today the
error only reruns more steps; on a legacy null-scope rerun (pass in attempt 1, fail in attempt 2) it would carry the old pass.
Fix: a pure case. gen 1 attempt 1 [ts-1 fail flaky, ts-2 fail harness-defect], attempt 2 scope [ts-1, ts-2] [ts-1 pass,
ts-2 fail]: gen 2 carries ts-1 with attemptOrdinal 2.
**S3 Decision 12 is not built (departure 1).** Take option (a); see "Departures".

## NIT
- N1 `src/contracts/schemas/entrypoints/wakeflow-test-review-decision-request.schema.json:77`: `stepIds` still says "left
  unobserved without an approved baseline". True in effect (undecided = no record, no baseline); would not mislead, since
  `step-uncovered:<id>` names the step. A description-only edit is the maintainer's choice.
- N2 `wakeflow-test/SKILL.md:141-143` "a step that passed in an earlier run is not named for another attempt - so report every
  step": the reason no longer leads to the conclusion. Cut the clause.
- N3 `test-execution.md:88` "Never report a step you did not run" sits above decision 8's not-started `blocked` record. It holds
  with `:89`; "Never infer a step's result" avoids the clash.
- N4 Tests +1,272 against 320-400. Fold the first case of `test-step-states-replacement.test.ts` (it repeats the scenario row
  and the chained case's start; move its judgment assert into the chained case). The retest test's repair setup could come
  from the fixture. Keep B1, case 3, the chained carry, the link and empty-work-set pure cases, and the `step-unreported` pin.

## Per decision
1. Built: `test-step-view.ts:112-155`, `demand-test-step-views.ts:104-147`, `:164-191`; no new field, event, schema or refusal.
2. Built: `demand-test-step-views.ts:77-95` (baselines, environment, setupPolicy); per step `test-step-view.ts:72-84`; guard `tasking/decide.ts:412`.
3. Built: `test-step-view.ts:173-185`; readers `delivery/service.ts:672`, `test-target-result.ts:81`, `service.ts:1251`, texts.
4. Built: `decide.ts:843` (en) and `:851` (zh); the impact text stays inside 2,048 characters (decide.test).
5. Built: comment at `test-step-view.ts:166-172`; a pure case per route ("工作集在今天的两条路上都不为空").
6. Built: `review-and-completion.md:198-200` "the user's only act is to cancel".
7. Built: the comments are rewritten; none cites a wrong place.
8. Built: `test-execution.md:181-191`, `wakeflow-test/SKILL.md:172-173`; the old `:88-90` and `:249-257` are kept.
9. Built: `wakeflow-test/SKILL.md:164-171` (any verdict, same classification and obstruction, product-defect excluded).
10. Built: `test-execution.md:190-191`.
11. Built: no runtime change for H30; the contract gains no stop field.
12. Not built (departure 1): no note for `escalation-steps-unexpected`. See S3.
13. Built: `review-and-completion.md:331-333`.
14. Built: `review-and-completion.md:331-332`.
15. Built: `demand-archive-page.ts:76` = 4, pinned in `demand-archive-page.test.ts`. The gate-log line is owed.
16. Built in the comment `demand-archive-page.ts:70-75`; `accepted-unchecked` is an attention line. Gate-log lines owed.
17. Gate log only; owed.
18. Built: B1, case 3, chained carry, link conditions. S1 and S2 name the two missing pins.
19. Runtime net +141 (in range); tests over, as the handback says; cap 490 with reason at `agent-text-honesty.test.ts:90-93`.
20. No schema in the patch, so no `schema:build`; `refusals:build` moot while decision 12 is unbuilt; `refusals:check` ok.

## Critique cases and breaks
- B1 and S1: the stop test "B1：合同的设置写错了…" (one harness-defect escalation names all three; then no "run only").
- S2: text, decision 8; N2 and N3 remain. S3: text `SKILL.md:164-171`, live round only.
- S4: decide.test "重跑记下的范围就是下一次尝试的工作集", the pure work-set case and both replacement cases.
- M1: comment and line; M2: version 4; M3: gate log; M4: the pure case; M5: decision 6; M6: stop test "环境挡住接连两步",
  chained carry; M7: decision 7.
My breaks (beyond the handback's four), each restored and checked with `diff -q`:
- A, setupPolicy compare removed (`demand-test-step-views.ts:93`): caught by the pure test "链接变了什么都不沿用".
- B, `earlierAttemptSource` skips a non-pass record: caught by the pure test "同目标更早的尝试以最近一份记录为准" only.
- C, R′ = earliest standing result: SURVIVES (S2).
- F, the carry beats a newer same-target record: caught by the same pure test only.
- G, the import computes no carry (`service.ts:992-996`): caught by both replacement cases (`relation at $/steps`).
- H, prepare computes no carry (`delivery/service.ts:1110`): caught by both replacement cases (the "run only" assertion).
- I, `attemptScope` taken from the recorded `stepIds`: caught by the replacement case and `test-review-rerun-scope`.
- J, the carry ignores the step's words: caught by the pure test "链接变了…" (the step-text case).
- K, a carried step's own non-pass record is ignored: SURVIVES (S1).

## False acceptance (point 2)
- Blocked or partial R′: not-started steps are recorded `blocked`, so failed, not carried; omitted ones go through R′'s view.
- Superseded result: M1. Carried step's own record: right in code, unpinned (S1).
- Remediation always changes a baseline (the repair result's identity); one of several implementation targets changed: the
  whole set is compared, nothing carries. Environment and setup are required members. Reorder or rename: matched by
  criterion key and words, not id. Repeated criterion keys: refused at parse (`task-package.ts:397-399`).

## Dead ends (point 3), checked against `src/capabilities/result-review/decide.ts`
| State of the step / report | Admitted call |
| --- | --- |
| every step a valid pass, any label | accept `:716-723` (B7b: the label is not read) |
| failed harness / first flaky / missing-evidence, budget left | rerun naming failed + undecided `:578-620` |
| the same, budget spent | escalate needs-decision `:684-700`, then cancel (D4 class, decision 6) |
| harness-defect text / needs-decision / out-of-scope / second flaky | escalate harness-defect naming them `:636-661`, then replace or keep |
| `fail` product-defect | escalate product-defect with remediation `:664-682` |
| environment, or a `blocked` report | blocked `:726`, then condition-cleared, then a rerun inside the budget |
| undecided beside failed | the failed steps' way; a rerun names both (`step-uncovered`) |
| undecided only | rerun with budget (no classification blocker); without budget, needs-decision then cancel |
| not started, `blocked` with the cause | the way of its cause's class; one harness-defect escalation names all |
| all `blocked` product-defect, no `fail` | pre-existing: product-defect-missing; blocked or needs-decision, then cancel |
needs-decision has no step condition, so every state has an admitted call. The work set is never empty: a replacement names a step
that failed in R′ (the escalated result), and a remediation changes a baseline.

## Readers (point 4)
Prepare (`delivery/service.ts:1110`), import (`service.ts:992-996`) and inspection (`service.ts:1428`) all read
`context.events.history()`. The carry depends only on earlier generations, frozen once the replacement exists (supersede and
import are refused outside the reported phases). No other reader derives a scope from `testExecution.stepIds` alone: judgment,
archive page and metrics go through `demandTestStepViews`. Holds. Visible: `attemptScope` is null when a rerun names every step.

## Update moment (point 5)
- L09 C1 target: `complete_demand` still archives; `accepted-unchecked` is a line in `completionAttention`, not a blocker.
- Case 5.3.2 is cancel-only by decision 17 (test workspace); the rebuild needs no active Demand in the formal workspace (CLAUDE.md).
- Archive pages are rewritten at most 8 per completion and 512 on maintenance (`ledger-reading-pages.ts:106-108`).
- Replay recomputes no coverage; an old prompt without "run only" is still admitted and its records win.

## Stored bytes (point 6)
Review unit digest and snapshot (test target): golden replay `2026-09-25-implementation-and-test`, commit 23. Result bytes:
byte-pins fixture `testResult` (unchanged), `resultDigest` equality in `test-target-result.test.ts`. Snapshot imports no views.

## Text (point 7)
Every changed sentence holds against the code; the work-set definition is the same in both skills (departure 3 agreed). The
stop rule is decidable ("when in doubt, it is not the same cause"); the `blocked` record and the label rule match import. Budget:
cut the added clause at `review-and-completion.md:232-234`, which repeats `:191-193` and the impact line.

## Departures (point 8)
- 1: confirmed; `refusal-reference.ts` scans only `fail`, `reject` and tuples, and the reference lists no blocker reason. Take
  (a): the S3 sentence beside the harness-defect rule, where `step-scope`, `harness-step` and `step-unreported` are already
  explained, paid for by the cut above (which also frees the other batch's line). (b) is a tooling batch for the register;
  (c) hides a specific rule in general guidance. Today `step-unreported`, `step-uncovered`, `step-scope` and `harness-step`
  are explained in the shipped reference; `escalation-steps-unexpected` is in no shipped text, only in a schema `$comment`.
- 2-5: agreed (net runtime in range; three-step fixture; the definition once per skill; "its observation").

## Tests and hook records (point 9)
Levels true (0 pure, 2 capability); placement mirrors `src/`; disposable roots; no skip, todo, only or retry; file times at normal
load 28 s, 23.6 s and 22.6 s against 90 s. No new or changed test file writes a hook record directly. Caused records:
- `test-step-states.fixture.ts:73` (`deliverAt`): `landFixturePrompt`, user-prompt-submit.
- `test-step-states.fixture.ts:103` (`attemptRound`): `landFixtureTargetCompletion`, stop.
- `test-step-states.fixture.ts:271` (`createThreeStepTestFixture`): `registerFixtureWindowRoute`, session-start.
- `test-step-states-retest.test.ts:89` and `test-step-states-stop.test.ts:205`: `landFixtureTargetCompletion`.
- The replacement test only through the fixture; pure tests and the changed decide, result, prompt, archive-page,
  reading-pages and byte-pins tests cause none.
Merge: dev's T0b made these three helpers `writeObservedHookRecord` versions with the same names and signatures;
`landFixturePrompt` returns `ObservedHookRecord`, held unused in `deliverAt`'s `landed`. No edit; the 18-write count is untouched.
Also: dev holds uncommitted changes to `docs/references/scenario-acceptance.md`, which this patch also edits.

## Scenario row, layers (points 10, 11)
The row proves the carry through MCP ("run only: ts-2", `completed` import of ts-2 admitted, ts-1 baseline gen 1, accept); no
other row's expectation changed (one function and one type); 32/32. No host, transport or pane name, and no host-id branch, in
the added `src` lines; the new functions are in governance; `check:architecture` ok.

## Checklist
- RC-01: not triggered (no schema, record or key change).
- RC-02: not triggered.
- RC-03: not triggered (no tool description changed).
- RC-04: holds; no request member removed, and an old Test that runs every step is admitted with its records winning.
- RC-05: not triggered.
- RC-06: not triggered.
- RC-07: not triggered (no new mutation path; page marker 4).
- RC-08: not triggered.
- RC-09: not triggered.
- RC-10: not triggered (no module moved into `lib`, tool count the same).
- RC-11: not triggered.
- RC-12: not triggered.
- RC-13: not triggered.
- RC-14: holds; cap 480 to 490 in one step with its reason; no pinned sentence dropped; gate-log line owed.
- RC-15: holds; the work-set text has no host placeholder; both artifacts render it (the handback's rebuild).
- RC-16: N1, N2, N3; no other stale sentence found.
- RC-17: not triggered (no new read by path).
- RC-18: holds (`ComparableContractStep` moved, `rerunStepIds` renamed; no registry names them).
- RC-19: holds (no comment between call arguments).
- RC-20: not triggered.
- RC-21: triggered; the patch excludes `plugins/`, so a rebuild is owed at the merge (end of stage).
- RC-22: holds; no import-only reordering (`delivery/service.ts:60-61` are untouched base lines).
- RC-23: not triggered.
- RC-24: not triggered.
- RC-25: holds; the one docs line is product text.
- RC-26: holds; the tests rely on the observer path once merged on dev (point 9).
- RC-27: not triggered (first review).

## What I ran (scratch copy, Node 26.13.1, one command at a time)
- 9 E1b files (step views, decide, result, the 3 capability files, rerun scope, prompt): 39/39, 28.8 s. `tests/scenarios`: 32/32.
- Probe (M1): 1/1; views [[ts-1, null, gen-1 target], [ts-2, pass]], allowed [accept, escalate], accept `test-accepted`.
- Breaks A to K as listed; `src` identical to the lane after each one.
- `refusals:check` ok (209 reasons, 126 lines); `check:architecture` ok (1,221 modules); Biome lint and format: 52 files clean.

## What I could not check
- No live round: whether a Test window at default effort follows "run only", the stop rule and the not-started records.
- No full gate, artifact rebuild, smoke, `tests/artifacts` or golden replay run by me; I rely on the handback's receipts.
- How often a Test supersedes in practice: M1's realism rests on the text, not on observation.
