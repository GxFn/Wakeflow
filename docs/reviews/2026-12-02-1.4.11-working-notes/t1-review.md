# Review of batch T1 (measurement tooling), uncommitted tree on dev/1.4.11

Reviewer: independent agent, read-only. Scope: the 15 modified and 9 untracked files in `git status --short`.
Counts: MUST-FIX 2, SHOULD-FIX 3, NIT 8.

## MUST-FIX

M1. The scoreboard says something false when the strict reader refuses an archive.
`tooling/metrics/usage-report-text.ts:524-527`: a Demand that is not open and has no readable archive prints `n/a: the Ledger holds no archive of this Demand`, and the quality line says `0 completed Demands`. That is also what happens when the archive exists but the strict read refused it.
- The test pins the false text: `tests/tooling/metrics/usage-metrics.test.ts:1629-1635` (2 completed archives: `(unknown)`, "holds no archive", "0 completed Demands").
- The full report tells the truth (`Archives not read strictly: 2`); `--scoreboard` output leaves that line out.
- New in this batch (the old loose reader read these archives). No real archive has been refused so far (WTW13: 6 of 6 read).
Fix: pass `archivesUnreadable`/`ledgerProblem` to `renderUsageScoreboard`; when either is set, `missing` becomes `n/a: N archives not read strictly (wf metrics demands names the reasons)`. Update the pinned lines.

M2. F7 records "helper cannot-read" for files the helper never reads.
`tooling/metrics/workspace-census.ts:264` reads the hook inventory with no event filter, and lines 466-477 mark the helper verdict `cannot-read` for every delivery whenever `unreadable > 0`. The text (`census-report-text.ts:48-52`) says "the helper refuses every lookup".
- The helper's landing lookup lists and reads only names containing `-user-prompt-submit-` (`hook-records.mjs:39,86-87,117-118`).
- So one garbled `stop` or `session-start` file turns every agreeing delivery into a "helper cannot-read / server landed" disagreement, and the helper would not have refused.
- The doc's upper-bound caveat (`maintainer-tools.md:715`) covers only files the server cannot read but the helper can, not this case.
Fix: take the refusal count from `runtime.readHookRecords(root, hostId, "user-prompt-submit").unreadable`; the kernel's name prefilter drops other events before reading (`hook-observations.ts:973-984`). Keep the unfiltered read for E5. Add a load-test vector: a garbled `stop` file gives 0 disagreements.

## SHOULD-FIX

S1. Attack point (a): no test ties the copied helper rule to the real helper.
`workspace-census.ts:342-357` (`helperLanding`) matches the helper's `landingRecord` by logic today: latest by maximum basename (server order is `localeCompare` on the same lowercase names, so both orders agree), digest first, then permit id, no time bound.
- Its only test is its own vectors (`workspace-census.test.ts:66-77`).
- The published helper's answers are already pinned by `tests/hosts/claude-code/claude-code-landing-conversed-rule.test.ts:313-381` (`LANDING_CASES`, run against the helper's bytes), but the census copy never runs over them. A helper change plus updated vectors there leaves the third copy wrong and green.
- Tier 0 does not select `workspace-census.test.ts` on a fragment change: the edge in `tooling/testing/impacted-tests.ts:81-91` selects by the string `hosts/claude-code/assets/`.
Fix: in that host test's loop, read the session's `user-prompt-submit` records and assert `helperLanding(records, digest, extractPromptPermitIds(PROMPT))` points at the label in `entry.helper`. That test is already selected when the fragment changes.
(b) is sound: the server side is the artifact's own `readWakeflowSessionRecords` and `findPromptLanding` (`archive-runtime.ts:669-682`); only the one-line `event === "user-prompt-submit"` filter is copied (`delivery/service.ts:1607`).

S2. Two census paths never run with data.
- B4's positive branch (`workspace-census.ts:432-449`): no fixture has a `stop` between landing and import, and every measured B4 value is 0, including the catalogue's "44 deliveries, 0".
- Open-Demand reading (`workspace-census.ts:170-192`, active root, `private` policy): neither the lab nor the disposable fixture has an open Demand. A workspace in use will.
Fix: in a lab copy, write a `stop` record between landing and import (`writeRecordLike` with `event: "stop"`) and expect `endedTurnBeforeImport` 1; give one fixture an open Demand.

S3. F7 is computed from a truncated inventory without saying so.
Above 16,384 records `readHostHookObservations` keeps the oldest and drops the newest (`hook-observations.ts:1301-1318`), so the helper copy misses the latest prompts and reports false disagreements. The header warns; F7 does not.
Fix: when `!complete`, mark the helper verdict `cannot-read`, or refuse F7 with a reason.

## NIT
- N1 `tooling/cli.ts:668-671`: the old JSDoc of `runUsageMetrics` now sits above `archiveArtifact` (two blocks in a row).
- N2 `docs/references/open-items.md:488` says the old number is printed "只在用量报告第 3 行的第二行"; `wf metrics demands` C1 and `wf metrics table` C1 print it too. Write "用量报告里只在…".
- N3 `maintainer-tools.md:744` says "loads the artifact four times": it is twice without `--root`, three times when the ledger has no `archives/`.
- N4 `maintainer-tools.md:641` says "C3、C4 各多一行", but C3 gets two lines. `archive-report-text.ts:241` defines the Test half as lines starting with `test targets`, but three C2 Test-half lines start otherwise.
- N5 Copied constants with no pin: `SCAFFOLD_DIRECTORIES` (`workspace-census.ts:46`, from `wakeflow-managed-support-resource-catalog.ts:59`); `COMMITS_RECORDED_AT_IMPORT` (`archive-design-test.ts:34`, from `result-review/service.ts:756` and `demand-judgment.ts:316`).
- N6 `archive-design-test.ts:236`: `readCriteria` is outside the try, so a throw drops the whole archive instead of setting `unreadable`. Line 429 counts "mode null" as not readable even when the authority read fine but has no `testingDecision`.
- N7 `catalogue-table.ts:363` prints "deliveries compared", but `compared` counts delivery×session pairs (`workspace-census.ts:479`).
- N8 Duplicates: `directoryNames`, `recordAt`, `listAt` vs `usage-metrics.ts`; `last()` could be `findLast`. The `workspace-census.test.ts` header claims table wiring, but only argument refusal is tested there.

## Verified and sound
- D17 (d):
  - One walk (`archive-walk.ts`) serves demands, usage and table; the terminal is the manifest's terminal revision.
  - I recomputed by hand every number `archive-outcome.test.ts` pins (3600/900 s; first pass 1 of 2; first-decision accept 0; B3 [120,420,420]; C3 [60,300,60,60]) and the moved usage pins (2 of 3).
  - Shapes tried: continued twice gives the last completion; cancelled after a completion is outcome cancelled, lead time to the cancel, left out of row 4 (completed only); zero targets gives 0 of 0, no NaN.
  - Continuation plans new target ids (`demand-aggregate-state-lifecycle.ts:94`), so first pass is not inflated.
  - On WTW13, usage rows 3/4 equal demands C1/D4 (6 of 7, 6 of 7; median 4 min 16 s).
- Test half (e):
  - Verdicts and classifications come from the artifact's `TEST_STEP_VERDICTS` / `TEST_FAILURE_CLASSIFICATIONS` and match the report schema enums.
  - A rerun after a rerunnable failure is counted (2 attempts, 1 rerun; flaky takes the same path as harness-defect).
  - The remediation authorization rides on a `review.target-result-decided` commit, so test decisions are seen.
  - A controller-only Demand gets its mode and criteria and is left out of the test table.
  - A second `ac-1` in a supplement is never read (source package only, documented).
- Read-only (c):
  - Every open goes through `runtime.openRoot`, which is `RootedDirectory.open(..., {durability: "none"})`. No lock; the readers used do not write.
  - The test compares names and mtimes before and after. On WTW13 the full tree (1,007 entries: names, mtimes, sizes) was identical before and after census, demands, next, usage, the scoreboard and the table.
  - No identifier or path in any text or JSON output (regex scan: 0 hits).
- Table (f): 58 rows, A1–G7, each exactly once, matching the catalogue's section 5. Every `computed` cell is built from a source report; F8 and the other uncomputed rows carry their status.
- Docs (g):
  - At least 3 claims checked in each of §31, §32, §34 and §35; all hold except N2, N3, N4 and the M2 caveat.
  - WTW13's share of the new catalogue values matches my run: F9 5 files / 1,831 B; F11 drafts 10, fixtures 2, harnesses empty; B4 8 of 44; C4 2 items of 1 commit, 0 observed. The other workspace (WTW9) was not read.
  - No path, identifier or personal detail.
- Tests (h): levels named in every header (0, 0, 4, 4, 4). Durations: level-0 files about 0.18 s; census test 6.2 s; load test 42 s at level 4, tagged `loadSensitive`. No skip, only or retry. Disposable roots.
- Growth (i): knip passes in both modes; lint and architecture are green.

## Checklist (committed draft)
- RC-02 triggered (new listings of the active root, host dirs, file walks): yes. Unknown names are filtered by pattern, symlinks are not followed, an unreadable Demand is listed with its reason. Checked by code and the unreadable-input tests; no stray entry planted.
- RC-05 triggered (hook records read as landing facts): no echo problem. E5 counts every prompt, Wakeflow's deliveries and callbacks included, and claims nothing about who sent them.
- RC-10: not triggered (no rename). The batch adds ten by-path module loads in `archive-runtime.ts`; a later src rename shows up only in the gate's load test or smoke.
- RC-17 triggered (tests load `plugins/claude-code-wakeflow` by path): same pattern as 1.4.10; the fragment-change selection gap is in S1.
- RC-20 triggered (`cpSync` of the lab and ledger): yes. The archived node policy has no mode requirement (`demand-file-event-store-reader.ts:60-89`). Both files ran on Node 24.22.3: 6/6 passed (run-wRyVwA).
- RC-22: no unrelated import reordering (the `next-adherence.ts` import change belongs to `readArchiveAuthority`). RC-25: no personal content, paths or identifiers in new doc text.
- RC-01, 03, 04, 06-09, 11-16, 18, 19, 21, 23, 24: not triggered (no src, schema, agent-text, plugins or commit in the batch).

## Checks run
- `npm run --silent wf -- verify quick --changed` on Node 26.13.1: passed, 17 files, 92/92 tests, `inputsUnchanged` true (`.build/verification/run-TjJkUv/receipt.json`). `verify quick --files` (load + census tests) on Node 24.22.3: 6/6.
- On WTW13: census, demands, next, usage, scoreboard and table in text mode, plus census, demands and table in `--json`. All exited 0; tree unchanged; no identifier or path in the output.
- `git diff --check`: clean. Untracked files: no trailing whitespace. `git status --short` at the end equals the start (24 entries).
