# B4 independent review (uncommitted tree on `dev/1.4.11`, HEAD 56085d22)

I did not write this batch. I read the whole diff, both new test files and the authority files. I ran the listed checks and four
throwaway scripts under `scratchpad/v1411/b4-review-scratch/`. I changed no repository file: `git status --short` is identical
at start and end (145 lines).
Counts: **0 MUST-FIX, 2 SHOULD-FIX, 6 NIT.**

## MUST-FIX
None. I found no sequence that the reducer or the audit gets wrong, no rule that can be bypassed, and no reader that fails
outside the one Demand.

## SHOULD-FIX
1. **No artifact pin guards the 13 new lines** (`assets/agent-text/skills/wakeflow-controller/references/review-and-completion.md:204-215`).
   The design note §3.8 item 5 asked for one ("新句子的诚实钉子"), and maintainer decision 9 adopts the note's list. Today no
   test ties the two tokens, `harness-defect` with `stepIds`, or "leave options out" to the code (RC-14). Smallest fix: one
   case in `tests/artifacts/agent-text-live-guidance.test.ts`, following the pattern of the check-steps pin at `:1433-1458`.
   It asserts the rendered review reference names `TEST_CONTRACT_REPLACEMENT_OPTION`, `TEST_CONTRACT_KEEP_OPTION`,
   `` `harness-defect` `` and `` `stepIds` ``, and that `deriveTestDecisionBlockers` given options returns `escalation-options-fixed`.
2. **Three S8 cases that decision 9 requires have no test: (f), (h)-page and (i).** My checks found the behavior sound (below).
   Smallest fixes:
   (h) At the end of the first test in `tests/capabilities/result-review/service-test-contract-replacement.test.ts`, render
   `renderDemandArchivePage` over `demandArchivePageHistoryOf(await history(fixture))`. Assert `test · test-contract-replaced`
   and `chosen: replace-test-contract`. `b4-review-scratch/archive-page.mjs` already does this against `.build`.
   (i) Replay the escalation with the same key after switching `presentation.language`. If the fixture cannot reconfigure
   mid-Demand, state in H24 that replay never reaches `decide` (`src/governance/demand/demand-append.ts:313-322`).
   (f) One level-0 case in `tests/governance/result/test-step-view.test.ts`. T1 passes ts-1. T2 retests T1 and carries ts-1 as
   a baseline without running it. T3 retests T2 and finds no baseline for ts-1. This pins H24 ④.

## NIT
1. `src/governance/demand/model/demand-aggregate-state-wire.ts:995-1008`: the first `if` in `isRetestSource` repeats what the
   `closedPhase` equality below it already checks. Drop it.
2. `tests/governance/demand/test-contract-replacement.test.ts:25-31` declares level 1 but uses no file system ("没有文件系统").
   It calls `useDisposableDurability()` with no root to open. It takes 3.6 s, which is over level 0's 1 s budget. Say why it is
   level 1 in the header, or drop the call.
3. The archive page lists the replaced generation under "What remains" as "Not accepted when archived (test-contract-replaced)",
   and nothing on the page links T3 to the T2 it replaced. This matches today's `test-product-defect` and design §3.5 accepted
   it. Worth one register line.
4. E7 (`docs/references/open-items.md:525-527`) overstates the Codex risk. Confirmation is guarded by the missing `planDigest`
   (`src/capabilities/requirement/service.ts:515-516`), not by the session seeing the blocker. It also omits a size fact: by
   ruling S7 the total cap never shortens anything, so a blocked preview can reach 24 × 12,000 = 288,000 code points (today
   96,000). That is above the documented 50,000-character save-to-file line. Add one sentence.
5. The audit does not check a harness-defect decision's `stepIds` against the reviewed result. For product-defect
   authorizations it does check (`src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts:829-870`, `authorizedStepIds`).
   For harness-defect only the service enforces it (`src/capabilities/result-review/decide.ts:635-660`). This is a gap in
   defence in depth for forged streams only.
6. The impact text is stored in the language of the moment (`decide.ts:827-849`). An archive page rendered after a language
   switch therefore mixes languages. Design §5 accepted this; add half a line to H24.

## What I verified and found sound (half A)
- **States**: escalate → `test-harness-defect` with an open wait (`demand-aggregate-state-review.ts:63-101`, `wire.ts:290-302`).
  The answer (`demand-aggregate-state-lifecycle.ts:93-140`) accepts only the two tokens; null and free text fail `transition`,
  and the preview applies the same predicate (`capabilities/demand/lifecycle.ts:1868-1870`, `demand/decide.ts:389-395`).
  Replace writes the pending retest and closes T1; keep only ends the wait. Planning (`lifecycle.ts:310-356`) requires the
  lineage kind to match the pending kind. Completion excludes closed generations. Cancel keeps the pending retest (`:453-463`).
- **Audit runs with compiled code** (`chains.mjs`), each through the full audit: the way out, then completion, then a
  continuation (28 commits, 3 historical test targets); cancel after replace, before planning (24 commits); the implementer's
  two mixed chains. All accepted. The audit and the reducer agree on which answer authorizes (`repository.ts:226-259` vs
  `lifecycle.ts:65-80`). The three negative cases (consumed twice, wrong kind, pending with no answer) never reach the audit's
  own checks, because the replay reducer refuses them first: pending is gone after the first plan (`lifecycle.ts:350-356`), the
  kind must match (`:310-327`), and pending is written only by the replace answer (`:118-140`) or the product-defect
  authorization (`review.ts:248-265`).
- **Rules**: a step can be named only if it failed in this result (verdict not pass) and Test classed it harness-defect or
  needs-decision; a product defect in the same result gives `harness-product-defect`. In the replacement contract, unnamed
  steps are matched by record digest plus item (`tasking/decide.ts:401-432`): reordering and renumbering pass, a whitespace
  change is refused (exact compare, no normalization, `task-package.ts:264-267`), and a second `ac-1` stays separate. Baselines
  also match on digest plus item (`test-step-view.ts:52-58,113-121`). Only the service enforces the verbatim rule, as with coverage.
- **1.4.10 server** (artifact from `git archive 5f3e3481`, `old-reader.mjs`): the 10-commit prefix is accepted; the whole stream
  (`stream` at `$commits/10`), the decision event (`codec` at `$data/decision`) and the state after replace (`schema` at
  `$/targetTasks/1/phase`) are refused. All are classified ModuleErrors, so only that Demand is affected: status and verify
  mark it unavailable (`observeDemand`, `workspace-observation.ts:436-470` at 5f3e3481), the archive scan counts it unreadable
  (`archived-demand-observation.ts:172-197`), its page still renders without history (`ledger-reading-pages.ts:330-345`),
  maintenance counts it as active (no change while it is active), and metrics lists it unreadable (`archive-metrics.ts:701-714`).
  The compatibility digest is unchanged, so no snapshot is invalidated.
- **Route and `next`**: escalate → `decision-required` (user); replace → `test-task-planning` (Controller,
  `wakeflow_plan_target_task`); plan → `test-delivery-planning` (Controller, `wakeflow_prepare_delivery`); keep →
  `test-result-review` (Controller). After keep at capacity only escalate remains, and the keep text says so. No state has
  nothing open.
- **Catalogue**: 108,923 B measured against 108,664 B for 1.4.10: +259 B (request 114, description 145). The budget is
  109,568 B, so headroom is 645 B; the pinned digest matches for both hosts. `tools/list` has no `outputSchema`, so result-schema
  changes (half B, status, inspection) move no bytes. The description clause is true. A session holding the 1.4.10 definition
  does not validate results; at worst it records a free-text answer and gets the recoverable `decision-option-unknown`.
- **Unverified items, checked here**: archive page rendered with `archive-page.mjs`: T2 shows as `test · test-contract-replaced`,
  the question lists both options with their impact and `chosen: replace-test-contract`, criteria come from T3, the judgment
  flags nothing, and T1 is not counted. Replay after a language switch is resolved by key and digest before `decide`, so the
  stored options come back. The metrics count is tested on a synthetic walk only; not run against a real archive.
- **13 lines**: every sentence holds against the code. The budget step 450 → 470 is stated at the constant
  (`agent-text-honesty.test.ts:78-80`, plan line 121); the reference is 462 lines in both artifacts.

## Half B
`boundSummarySections` runs before the assessment (`requirement/service.ts:549-567`). The per-section cap is the only thing that
truncates; an exceeded total gives one blocker and changes no section; either blocker means `blocked` and `planDigest` null, with
or without a confirmation time. Tests cover 12,000/12,001 and 24,000/24,001 with every section under its cap; the testing
decision is the cut section; the header summary and the "not listed" line count toward the total. On a privacy hit the summary
is null and the blockers carry only `path#anchor`. A quick Demand goes through the same bound (its sections are short). Ajv
counts code points by default, so 12,000 emoji pass `maxLength: 12000`. `schema:check` is green; the catalogue is unaffected.

## Checklist (committed `docs/standards/review-checklist.md`)
- **Yes**: RC-01 (per Demand, shown with the 1.4.10 artifact above). RC-03 (bytes measured, digest updated, 645 B headroom).
  RC-04 (nothing removed; `options` went from required to optional; old sessions still succeed). RC-07 (no new apply or recover
  path; the phase change rides the existing record-decision apply). RC-15 (both artifacts carry the paragraph).
- **Yes**: RC-16 (no text states the old rule; the tool description, request `$comment`, vocabulary comments and design `:94`
  are updated; Test-side text is B5, H23). RC-17 (`requirement/service.test.ts` reads the schema by path and the
  `src/contracts/schemas/` edge selects it). RC-18 (tier 0 green with architecture, knip, lint). RC-19 and RC-22 (handoff
  whitespace clean, no import reordered). RC-25 (no personal content).
- **Partly**: RC-14 (budget step stated; no pin added, SHOULD-FIX 1). **Not triggered**: RC-02, RC-06.

## S8 coverage
- Tested: (a) named needs-decision step, level 0 (`result-review/decide.test.ts`); (b) mixed chains in both orders through the
  audit; (c) needs-decision answered with the replace token writes no retest (service test 3); (d) keep at capacity;
  (e) reorder and two `ac-1`, level 0; (g) byte pins for the three new shapes (fourth journey); (h) judgment; (j) cancel while
  waiting and after replace (the second also through the audit, by me); (k) testing decision cut, header summary counts.
- Not tested: (f) three-generation baselines; (h) archive page (rendered by me); (i) replay after a language switch (proved by
  code path).

## Checks
- `wf verify quick --changed` (Node 26.13.1, receipt `run-WoUO7L`, inputs unchanged): **passed**, 1,192/1,192 tests in 227 files,
  including the scenario chain at 32/32. Durations: chain 172 s; service test 50 s (level 2 budget 90 s); governance test 3.6 s;
  byte pins 11.7 s.
- `schema:check` **passed**; `refusals:check` **passed** (209 reasons); `smoke:artifacts` **passed** (both artifacts, 21 tools,
  verify ok; lab 5/5).
- `wf handoff` **passed** on every item (remote gate green at a3f73faa, no advisories); `git diff --check` clean.
- `CLAUDE.md` and `AGENTS.md` are untouched, so CLAUDE.md still says 31 scenarios, as decision 11 says.
- Not run: the full gate; live rounds on either transport.
