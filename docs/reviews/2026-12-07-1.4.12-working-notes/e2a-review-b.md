MUST-FIX 0 / SHOULD-FIX 6 / NIT 7

# Review of 1.4.12 batch E2a, part B (items 7 to 10, readers of `next`, contracts)

Tree: `b1f11e33` + `lanes/e2a-step1.patch` (sha256 `e6825161...`, checked), own scratch copy, Node 26.13.1; Opus,
xhigh, no sub-agents. Line numbers are base + patch; probes A-E are throwaway level-2 tests of mine.

## Findings

**S1 (should-fix).** `src/capabilities/demand/archive.ts:525-543` (`archiveManifestIssue`): an earlier manifest that
does not parse still refuses the closing. Only `archive-manifest-schema`/`-digest` and a missing file become an issue;
`readArchiveManifest` (:290) maps a parse failure to `io-failure/archive-manifest`, which is rethrown. Run (probe B):
truncating the earlier manifest of a continued Demand to `{"kind":` made the cancel preview refuse
`io-failure/archive-manifest` at `$archive` (cause `final-newline`), while the `earlierArchive` Schema description says
"missing, invalid or does not match its digest ... closing goes on". The same read runs in the result builder after the
commit (`src/capabilities/demand/lifecycle.ts:1680-1689`, apply, recover, found-sealed): a throw there fails the result
of a sealed archive (not run). Smallest change: report a parse failure as `archive-manifest-schema` (no enum change),
keep real I/O failures refusing, add that damage to the loop of `closing-after-continuation.test.ts` test 2.

**S2 (should-fix).** `tests/capabilities/demand/closing-after-continuation.test.ts:193-259` pins only that the answer
shown at the first closing is not counted again (0). Nothing pins that an answer recorded after the continuation is
counted. Break: count 0 whenever an earlier closing exists (`src/governance/observation/demand-judgment.ts:963`) - both
closing tests and every other test I ran still pass. Probe A (escalate and answer after the continue, then cancel)
gives 1: the code is right, no test holds it. Smallest change: in test 1, after the continue, escalate (second event
tag) and answer once more, expect `answersRecorded` 1 on the cancel. The parked-result half of `answersThrough`
(`src/governance/observation/demand-judgment-records.ts`, condition-cleared review decisions) has no case at all.

**S3 (should-fix).** `src/governance/demand/demand-operation-authority-context.ts:256-262`: the root-present early return
(an active, continued Demand whose root cannot be opened is not "archived") has no test. Break: dropping the
`inspectResourceOrNull` check - closing-after-continuation 2/2 and interrupted-signpost 10/10 still pass. Probe E
(complete, continue, root set to 0755, implementation decision): `root-invalid/demand-root` with the check, and
`demand-archived` with outcome `completed` without it, for a Demand that is active. Smallest change: that probe as a
third case (mode restored in `finally`).

**S4 (should-fix, RC-16).** `assets/agent-text/skills/wakeflow-controller/references/review-and-completion.md:386-388`
says "one question, once per Demand: the page lists what the user answered in this Demand". The count is now per
closing (completion Schema: "counted since its last closing for a continued Demand") while the page lists every answer.
At a second closing the Controller asks about all answers again (what K24 prevents) or skips as already asked. The
rule moved under the text. Smallest change: "once per closing, about the answers since the last closing" (whether the
page needs a marker for those: not checked).

**S5 (should-fix).** `tests/capabilities/requirement/service.test.ts:1103-1116` can still fail by chance. The low id is
random (fresh programId) and fixed for the run; 32 candidates all sort below it with probability q^32 for its quantile
q, about 1/33 (3 %) per run over a uniform q - derived, not observed. The test is still about the board's order (it
then asserts priority order against id order). Smallest change: pick the low title by preview too, requiring an id below
`requirement_8`; each loop then fails with at most 2^-32.

**S6 (should-fix).** `src/kernel/next-projection.ts:137` and `tooling/metrics/next-adherence.ts:163,186`: the ruling's
own condition is unmet: no producer since item 7 and nothing says so; the metrics comment still names it a live step.
One comment at each: "no producer since 1.4.12; kept so that older usage lines still read as a Demand's next".

**N1.** `src/capabilities/demand/lifecycle.ts:561` `archiveConflict`: forced `false`, interrupted-signpost,
terminal-archive-reuse-order, lifecycle-journal-replay and terminal-root-removal-order pass. Broader than before (every
revision) and right by reading; nothing holds it. One test with a directory at the planned ref, expect `archive-conflict`.
**N2 (RC-02).** `src/capabilities/demand/archive.ts:504-506` now maps every ten-digit name through `demandArchiveRef`,
which throws `invalid-request` below revision 2: a stray `0000000000`/`0000000001` makes the list, and with it status,
complete and cancel for that Demand, fail (before, only the latest name was mapped). Only a hand edit makes one; filter
`Number(name) >= 2`.
**N3.** `tooling/codegen/refusal-reference.ts:191` (`demand-archived`): "a `completed` Demand can be continued" is false
for research (`src/capabilities/demand/decide.ts:365`); and with the root gone and a recovery pending, the guard (root
absent plus latest archive) answers `demand-archived` "do not retry" where `wakeflow_status` names `demand-recovery`.
Add "not research" and "a recovery `wakeflow_status` names comes first".
**N4.** `src/capabilities/demand/lifecycle.ts:1618` parses the revision with `Number(earlier.split("/").at(-1))`; the
inverse of `demandArchiveRef` belongs beside it in `src/kernel/layout.ts:128`, so the name format is written once.
**N5.** Limits of the ref-name carrier, worth one sentence in the comment at `lifecycle.ts:1600-1604`: an earlier archive
removed by hand makes its answers count again (probe C: 1 again); answers before an earlier closing that showed no
count (`unavailable`, or a completion before 1.4.8) are never counted. Nothing persisted is still the right trade.
**N6.** `tests/capabilities/observation/decide.test.ts:259` (not in the patch) feeds `demand-continuation`; use null.
**N7.** `src/capabilities/evidence/service.ts:486` (`withDemandContext`, :223): evidence recover still answers
`root-invalid/demand-root` on an archived Demand; only planning (:381) got the guard. Off the main flow. Also,
`review-and-completion.md:360` "an archived Demand can be reopened" is loose for a cancelled one (predates the patch).

## Facts: a completion after a continuation

Through the public tools (`createAcceptedDemandCompletionWorkspaceFixture`, complete, continue; the supplement has two
acceptance items, controller-only, as in `service.test.ts`). Readings right after the continue apply, before any plan:

| Reading | `optimization` continuation | `requirement-supplement` with 2 new items |
|---|---|---|
| continue apply `next` | `implementation-task-planning`, controller, `wakeflow_plan_target_task` | same |
| status with `demandId`: route | `work-available`, one frontier `{demand, implementation-task-planning, target-task-planning}`, no blockers | same |
| status with `demandId`: `next` | `implementation-task-planning`, controller, `wakeflow_plan_target_task` | same |
| complete preview | **`ready`**, no blockers, all gates pass, `planDigest` present, `next` = `demand-complete-apply` | `blocked`, `verify:requirement-coverage:fail` (`uncovered:2:<supplement>/ac-1,<supplement>/ac-2`), no `planDigest`, `next` frontier null, owner controller |
| complete apply with that `planDigest` | **refused `precondition-failed/decision-rejected` at `$demandRoot`** (not retryable) | - (no digest) |
| complete apply in one call | **refused, the same `decision-rejected`** | returns the blocked preview |
| cancel preview | `ready` | `ready` |

- The route and `next` already name planning: `routeBasis` (`src/governance/controller/demand-controller-route.ts:753`)
  reads `continuation.planningRequired` and returns the single `implementation-planning-required` frontier. The first
  half of the maintainer's step is already true at this base.
- Only the completion preview disagrees, and only while the acceptance coverage still holds after the continue
  (`optimization`, `verified-bug`; a supplement with new items is already blocked by `requirement-coverage`). Its
  readiness comes from `buildDemandPostAcceptanceRoute` (`postAcceptanceStage`, `src/capabilities/demand/lifecycle.ts:380`),
  which does not read `planningRequired`; the aggregate's guard (`completeDemandAggregateState`,
  `src/governance/demand/model/demand-aggregate-state-lifecycle.ts:493`) then rejects, surfacing as `decision-rejected`.
- Smallest place: `lifecycleBlockers` (`src/capabilities/demand/decide.ts:194`, `action === "complete"`) with one more
  `TerminalBlockerInput` member fed by `planTerminal` (`lifecycle.ts:544`) from `state.continuation?.planningRequired`:
  it mirrors the aggregate guard, moves no route digest, schema or persisted fact. `buildDemandPostAcceptanceRoute` would
  also move the stage real-environment test planning reads. Test: complete, continue, preview expects the blocker.

## Per item

**7.** Once the root is gone, `nextAfterMutation` (`src/capabilities/demand/context.ts`) gives `NO_NEXT`; status with
`demandId` uses `archivedNext` (`src/capabilities/observation/service.ts:1542`): none, or the recovery row
(`recoveryNext`, :676: `demand-recovery`, the recover tool, the reason as blocker). Pending recovery still wins in the
states "root renamed and retired, journal present" and "... journal removed"; ignoring the recovery fails those two
`demand-recovery.test.ts` cases. Readers of `demand-continuation` as a signal: none left in `assets/agent-text/`;
`commands/next.md:29` stops when nothing the Controller owns is ready, so owner `none` stops it; no lab experiment
names it; `wf metrics next` keeps it for old lines; `wf live check` compares strings and `noNext` means "no next field",
so `nextOwner=none` lines match an assertion `none`. Nothing shipped is now untrue. A continuation stays findable:
`SKILL.md:140` and `review-and-completion.md:428` (completed only), the `demand-archived` note, and status for an
archived Demand (`archive.outcome`).

**8.** (a) The cancel `attention` comes from the shared result builder (apply, recover, found-sealed apply all read the
sealed archive); results are recomputed, never stored; a stale 1.4.11 session runs its own server and Schema. Dropping
it fails both closing tests at `output-boundary: result-schema`, so the boundary enforces "required". (b) The ref name
is the terminal event's revision (`expectedStreamRevision + 1`, `lifecycle.ts:535`, ten digits); two closings cannot
share one (revisions increase, and the conflict check now covers every name). `answersThrough` counts the records
`answersRecordedOf` counts, at or before that revision, so "after R" is exactly what the earlier closing did not count
- when it counted. Counted twice: probe C; never: N5; after a continuation: counted (probe A, untested - S2). (c) See
the rulings.

**9.** `openDemandToolAuthority` (`src/governance/demand/demand-append.ts:121`) is the open path of plan, prepare,
record outcome, re-arm, import, inspect and both decisions, so all of them answer `demand-archived` - more than the
brief asked; evidence planning too. Still `root-invalid`: evidence recover (N7). Continue is the admitted path;
complete and cancel answer through the lifecycle (not re-run here). Nothing is admitted: the guard throws or returns and
`failDemandOperationContext` always follows; the context never opens, so no aggregate command runs. A swallowed read
error leaves the old refusal; only its cause is lost (a damaged latest archive reads as "root invalid") - acceptable.
Root-present return right (probe E) but untested (S3); the note is true and says what remains, overbroad (N3).

**10.** The earlier full read (`findLatestDemandArchive` in `planTerminal`) protected only a name conflict - against the
latest archive only - and that the latest manifest parsed. No manifest refers to an earlier revision (nothing in
`archive.ts` names one), so there is no chain, and status, continuation and the judgment read the latest. Probe D: a
cancel over a digest-damaged earlier archive succeeds and reports `earlierArchive {.../0000000008,
archive-manifest-digest}`; status with `demandId` reads the new archive (outcome cancelled, next none); verify has no
archive gate (its failing gates come from the fixture's local layout and pod location); the new page exists and
`history.md` lists it. The new test covers both damages at both previews and the cancel apply. Not shown as a result:
a completion apply over a damaged earlier archive, its page and `wf metrics` on it (blocked by the finding above).
`sealedArchiveOfPlan` (`lifecycle.ts:1096`) reads the planned ref only: the four interrupted-apply tests in N1 pass.

## Readers of `next` and contracts

Usage line: the writer copies the pair only for a table key, and a null frontier as `nextOwner` alone
(`src/entrypoints/wakeflow-tool-usage-record.ts:415-421`); every producer goes through `nextAt` on a `WakeflowFrontier`,
so nothing produced is dropped. The four new keys are at most 22 characters, the longest is still
`implementation-host-effect-execution` (36), `none` is shorter than `controller`: 497 holds (tool-usage-record 16/16).
"Shown differs": the correct stop after a completion used to count as a difference; none is now not compared, and an
unasked continue was invisible before as well - no real difference hidden. Schemas: result schemas only; new members
optional except cancel `attention` (above); `next.frontier` is a free string (max 128), no enum reads the table;
`schema:check` matches. No event, persisted fact, state member, stored digest, snapshot or event version moves: in
`src/governance/` the guard, its call and an optional judgment input; in `src/kernel/` four table keys. Scenario chain: three expectations moved from `demand-continuation` to null (frontier
only, owner not pinned), the projection scenario gained whole-action-list assertions; nothing weakened. Layers:
`check:architecture` ok; the guard sits beside `locateLatestDemandArchive` (`src/governance/demand/`), the shown-through
count beside the judgment, the kernel holds table data only.

## Rulings

- **`demand-continuation` keeps its key**: agree, with S6. Readers: the usage writer (only for what the current code
  produces), `wf metrics next` (`DEMAND_NEXT_FRONTIERS`, string-typed), and the subset test
  `tests/tooling/metrics/archive-metrics.test.ts:189`; no Schema enum, no producer-per-key test, `wf live check` compares
  strings. Removing the key (run): only that subset test fails, typecheck passes. Removing it from the metrics list
  too would make old lines after a completion count as not showing a Demand next, changing historical adherence.
- **8 (c) left open**: agree. A count exists in the apply (the pre-terminal aggregate) but not in recover or the
  found-sealed apply, and the code's contract is that the three answer alike.
- **Complete after a continuation**: agree, corrected by the facts - the route already names planning; only the
  preview needs the aggregate's blocker, at `lifecycleBlockers`.

## Checklist (base copy)

- RC-01 no (only result schemas grew). RC-02 yes: N2. RC-03 no (no request Schema or description; catalog 5/5). RC-04,
  RC-05 no. RC-06 yes (status order, mostly part A): part B adds nothing on disk; no old-version workspace walked.
  RC-07 no new entry; probe D: page and history refreshed after a cancel. RC-08 to RC-15 no (no host asset, rename,
  tool count, host claim, window report, user choice, budget; `refusals.md` host-neutral). RC-16 yes: S4, N3;
  `earlierArchive` guidance sits in the Schema (ruling 5 holds). RC-17 no (fixture-made manifests). RC-18 yes:
  `archivedNext`, `completionAttention` removed or renamed - no registry names them, knip passes. RC-19 not checked (no
  compiled JS here). RC-20 no (no copy, no open handle; Node 24 leg not run). RC-21 yes for the landing: no `plugins/`
  change in the step - a `build:` commit must follow. RC-22 none seen. RC-26 yes: the counted decision record goes
  through `wakeflow_continue_demand`; the escalation through the aggregate's command handler with a synthetic source, as
  `service.test.ts` does. RC-27 no (first review). RC-23 to RC-25 no.

## What I ran (scratch copy, one at a time)

`schema:check` (sha256:820b8f44...), `refusals:check` (212 reasons), `check:architecture`, knip default and production,
`wf test levels` (the new file: level 2, header, untimed), typecheck. Tests: closing-after-continuation 2/2,
demand/service 11/11, demand-recovery 12/12, decide 9/9, interrupted-signpost 10/10, the three other interrupted-apply
files, public-mcp-lifecycle 1/1, public-mcp-catalog 5/5, kernel/next-projection 8/8, tool-usage-record 16/16,
tool-usage-inventory 9/9, archive-metrics 5/5, refusal-reference 6/6. Breaks (all restored, patch reverse-applies):
recovery ignored (caught), count forced 0 after an earlier closing (not caught), cancel attention dropped (caught),
root guard dropped (not caught), `archiveConflict` false (not caught), `<=` in `earlierArchiveIssueOf` (caught), key
removed from the table (caught by the subset test only). Probes A-E and the facts table.

## Not checked

`tests/capabilities/observation/service.test.ts`, the scenario chain, the gate, the artifact rebuild and smoke (brief);
`wf metrics` on a real root; a live round; a completion apply over a damaged earlier archive; evidence recover on an
archived Demand; whether a throw in the result builder after the commit leaves a lifecycle journal pending (S1).
Landing on the dev head: E1a's hunks in `demand-judgment.ts` (around 312, 670-690) and this batch's (159, 963) are
disjoint; both batches add notes to `REASON_NOTES` (different keys), so `refusals:build` must run after the rebase; E1a
touches none of `tests/codegen`, `tests/capabilities/demand`, the chain, `src/kernel` or the cancel/completion schemas.
