LAND AFTER 1 FIX: F1, pin the supersede rule for a `needs-review` superseding report (break N survives).

# 1.4.12 batch E1b - second look
I read the fix brief, the fix handback (as claims) and the overwritten patch (32 files). Checks ran in a fresh scratch copy of
the lane tree without `.git`: its `src`, `tests` and `assets` are identical to the lane. Node 26.13.1, focused runs, one at a time.

## F1, the one fix
- The rule is at `src/governance/result/test-target-result.ts:94`. Break N (my own): put `report.outcome === "completed" &&`
  in front of it. All 6 tests in the replacement, result and step-coverage files still pass. The reason: the refusal test's
  partial import (`tests/capabilities/result-review/test-step-states-replacement.test.ts:207-219`) is `completed` by default.
- Probe under break N: review steps 1-3, then `import_target_result` `needs-review` [ts-2 pass] with `supersedes` is
  committed. Inspect shows ts-1 with verdict null and the gen-1 result as baseline, allowed [accept, escalate]. Accept gives
  `test-accepted`, so M1 is open again. On the real tree the same probe is refused (`invalid-request`, `report` at
  `$request/report/content/steps`).
- Fix: in that test, add the same partial import with `outcome: "needs-review"` and a new key, expected refused `relation`
  like the `completed` one. It is a test-only change: no artifact bytes; tier 0 and `wf handoff`.

## Points
1. M1 is closed in code on every route I tried. The needs-review variant has no test (F1).
   - The original sequence is refused (test :207-219).
   - Wrong result: `supersede-result-mismatch`. Second supersede: `supersede-exhausted`. Both come from
     `deriveSupersedeBlockers` (`src/capabilities/result-review/service.ts:423-436`), at `:1023`, before the lookup at `:1045`.
   - Step re-recorded `blocked`, or with another classification: admitted, but the step stays failed and accept stays refused.
     A `pass` with evidence is admitted by ruling (test 3, `:249-277`).
   - Implementation reports: untouched. `testResultSources` returns empty for a non-test package (`service.ts:467-468`), and the
     chain's R5 rows pass.
   - Replay: the idempotency key resolves before `decide` (`src/governance/demand/demand-append.ts:310-322`), and
     `replayImport` returns the stored event (`service.ts:996-1010`). The reducer checks only phase and identity
     (`demand-aggregate-state-result.ts:52-63`). `createTestTargetResult` has one caller (`service.ts:687`), and archive
     reading never composes a result. So a stored import is never re-checked: the rule applies at import only.
   - No other way for the record to vanish. The superseding result keeps the step's record, so a later rerun must name it
     (`step-uncovered`). A later attempt that leaves it out falls back to the earlier failure (pinned).
2. `record` (`service.ts:449`) cannot be reached.
   - `deriveSupersedeBlockers` already proved the id is this test target's current result, the audited history holds every
     recorded result, and a test target's results are test results.
   - The reason already exists for result-review (`refusals.md:49`). It runs only with `supersedes`, after every earlier check,
     where the first round already read history. No earlier refusal changes reason or order.
3. The handback is right.
   - Every `supersedes` in tests is one of: step coverage (corrects both steps), import-and-callback and chain R5
     (implementation), target-result and judgment-records (hand-built). There is none under `tooling/`, so no lab experiment.
   - The Test sentence (`wakeflow-test/SKILL.md:144-148`) names the cause. A refused import commits nothing (the result is still
     ordinal 1), so importing again with the step leads out. The error looks the same as the `completed` coverage refusal
     (`report` at the steps); the sentence covers both.
4. Both breaks fail now.
   - K fails 2 tests: capability test 2 and the S1 pure case. C fails 1: the S2 pure case.
   - Both pure cases are as specified (`tests/governance/result/test-step-view.test.ts:164-174`,
     `tests/governance/demand/demand-test-step-views.test.ts:164-192`).
5. The S3 sentence is exact, and the cut lost nothing.
   - The classification enum is product-defect, needs-decision, harness-defect. The schema allows `stepIds` (minItems 1) on
     all three, and `escalateBlockers` (`decide.ts:684-700`) adds the blocker for both kinds that are not harness-defect.
   - The cut clause is still said by the three-states paragraph (`review-and-completion.md:189-203`) and the replace
     option's impact, and the Controller does nothing with it. 490 lines, cap 490.
6. N2 (`SKILL.md:140-142`), N3 (`test-execution.md:88-90`) and N4 are done as decided. The fold lost nothing:
   - `attemptScope` and the judgment are asserted in the chained case (`:140`, `:168-177`);
   - allowed [accept, escalate] is in test 3 (`:262`);
   - the single-generation carry is in the scenario row.
7. The order does not matter to the rule: it runs at import and reads no session record.
   - It matters for test 3's accept. Completion is the first Stop at or after the current result's `reportedAt`
     (`decide.ts:276-293`), so the 14:06 Stop is needed after the 14:05 supersede.
   - Test 2's refusals hold either way (first blocker `verdict:fail`). Both orders happen in real use, so the tests are true.
8. My break N is F1. It is a plausible merge of the two coverage checks, and it silently reopens M1.

Merge note: the fix pass adds one hook-record call, `landFixtureTargetCompletion` at
`test-step-states-replacement.test.ts:107`. That helper is already converted on dev with the same name, so nothing changes.
I found no reason against the M1 placement: the rule is checked only when a result is composed, which is at import.

## What I ran (scratch copy, Node 26.13.1)
- Focused, 8 files (replacement, step view, step views, test result, target result, step coverage, import-and-callback,
  decide): 46/46, 78.9 s.
- Break K: 6 pass, 2 fail. Break C: 4 pass, 1 fail. Break N: 6/6 pass (it survives). Each break was restored and checked
  with `diff -q`.
- Probe on the real tree: refused. Probe under break N: committed, then `test-accepted`. The probe was deleted afterwards.
- Biome lint and format: 36 files clean. `refusals:check` ok (209 reasons, 126 lines). `check:architecture` ok (1,221 modules).
- `tests/scenarios` plus the two agent-text artifact tests: 81/81, scenario summary pass=32, 382 s under load from other agents.
- The skill sizes in the lane's own build match the handback: Test SKILL is 174 lines (12,512 B Claude Code, 11,086 B Codex),
  and the review reference is 490 lines on both hosts.

## What I could not check
- No live round, so I cannot say whether a Test window follows the supersede clause at default effort.
- I did not run the artifact rebuild, the smoke, the full `tests/artifacts`, the golden replay or `verify quick --changed`;
  for those I rely on the handback's receipts. No remote gate.
