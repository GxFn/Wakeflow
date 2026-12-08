MUST-FIX 3 / SHOULD-FIX 3 / NIT 5

# 1.4.12 batch R - independent review (reviewer did not write the batch; read the patch and the lane files, ran a scratch copy)

## MUST-FIX
MF1 The slot's repository part departs from ruling 4, and the ADR addendum records it as decided on an argument that does not hold.
- `docs/decisions/0034-local-usage-records.md:152`; `src/entrypoints/wakeflow-tool-usage-record.ts:347-360`.
- Ruling 4 (roadmap section 8) admits the slot because the repository key is "a word in the configuration, not an identifier". The line
  carries `repository_<uuid>`. The addendum contrasts the slot with a window id ("the line is the same however often the window
  changed"), but a Wakeflow window id is itself a configuration id that survives every session change
  (`src/configuration/wakeflow-config.ts:146-151`), and in the primary pod `product:<repositoryId>` names exactly one configured window:
  within a workspace it carries what the excluded window id carries. Only worktree-pod windows collapse onto one slot.
- Fix: the owner rules on the repository part (view below). Then reword the paragraph: the repository part is a typed id admitted under
  decision 2's rule (private record, never printed); say that a primary-pod slot names one window; drop the "survives window changes"
  contrast and the heading's "not an identifier". Or write `product` plus the mark.

MF2 Reader b takes `verify`'s workspace-level `next` as the `next` shown for a Demand step: it reports deviations the lines do not show.
- `tooling/metrics/next-adherence.ts:123-136` (selection), `:274-297` (classify), `:403-410` (substitution).
- Counter-example (real recorder lines, probe in the scratch copy): commit k is a prepared delivery; the Controller runs
  `wakeflow_verify {demandId}`, all gates pass, so its line is `demand`=D, `nextOwner`=none, no `next`; the Controller then records the
  delivery outcome, the route's next, as commit k+1. `shownNextBetween` returns null, `differs` is true, classify finds the open route
  frontier: "other-frontier", pair `none -> implementation-host-effect-execution`, `shown.differs` +1. A failing gate shows
  `workspace-maintenance` (probe output) with the same effect. Without `--root` the same step is "named".
- The handback's section 11 item 3 is false on the base and on dev: status with a `demandId` returns only the route, recovery or archive
  `next` (`src/capabilities/observation/service.ts:1481-1541`), never a window step; `verify` is the tool that does (`service.ts:2138-2140`).
- Fix: count a line as shown only from tools whose `next` is the Demand's (the Demand-append tools, the create/quick/continue/complete/
  cancel applies, status with a `demandId`); skip `verify`, and treat a frontier outside the route and recovery kinds as no line.
  Add the verify case to `tests/tooling/metrics/archive-metrics.test.ts`.

MF3 The new entry test fails on dev's hook-record contract (batch T0b).
- `tests/entrypoints/wakeflow-public-mcp-usage.test.ts:347-355`.
- It writes a Codex `session-start` with `startSource: "startup"` through `writeJudgmentRecord`. On the lane base that is a direct kernel
  write; on dev the fixture calls `writeObservedHookRecord`, whose host table has Codex send no `source` on SessionStart
  (`tests/support/observed-hook-record.ts`, `HOST_PAYLOADS`), so it throws "codex does not send source "startup" on SessionStart".
  Read, not run: that fixture does not exist on the base.
- Fix: drop `startSource` (dev's `tests/capabilities/observation/status-codex-unchanged.test.ts` writes Codex starts that way), then run
  the file on the merged tree.

## SHOULD-FIX
SF1 Reader a reads a missing member as a non-match. `tooling/live/round-predicates.ts:550-561`.
- An inspect line written by a 1.4.11 server still running in the update segment, or one whose member the writer dropped, matches no
  `slot`/`judgment`/`next`/`nextOwner` filter: a row expecting one call fails, a `count: 0` row passes. Section 36 of the tools page says
  "数不到"; an absent member is no evidence of a non-match.
- Fix: when such a filter leaves too few calls and the segment holds calls that pass the other filters but lack that member, return
  notObserved and name how many.

SF2 Reader a cannot tell two worktree pods' windows of one repository apart. `tooling/live/round-predicates.ts:532-537`, `:557`.
- Slots `feature-x/R` and `feature-y/R` both become `product:R@worktree`; a row about one counts the other's inspects.
- Fix: return notObserved when another configured window yields the same usage slot.

SF3 Four implementing lines that no test catches (breaks I chose; the handback did not try them).
- B1 `src/capabilities/result-review/service.ts:869` `counts.failed += 1` removed, plus B4 `:874` `skipped` forced to 0: 63 of 63
  result-review tests pass. No slice test throws during recording or reports more than 8 commits; the lab pin `recorded: 8, skipped: 2`
  (`tests/tooling/metrics/archive-metrics.load.test.ts`) runs the built artifact, not the source.
- B2 `tooling/metrics/next-adherence.ts:410` `anyTarget` forced false, plus B3 `tooling/live/round-predicates.ts:534` worktree mark
  dropped: 36 of 36 tooling tests pass (the load test has no differing step; round-check uses primary slots only).
- Fix: a slice test with 10 reported commits (`skipped`=2) and one whose recording throws (`failed`=1, the rest skipped); a classify case
  with a differing shown frontier on another target; a round-check `calls` row on a worktree slot.

## NIT
N1 The writer keeps `nextOwner` when it drops a frontier outside the table (`wakeflow-tool-usage-record.ts:405-410`); reader b then reads
   "shown no frontier". Drop both. Theoretical: route kinds within the table are tested.
N2 `TOOL_USAGE_NEXT_OWNERS` is `readonly string[]` (`:200`), not tied to `NextOwner`; adding an owner to the type fails nothing
   (the schema enums gate it). `satisfies readonly NextOwner[]` plus an exhaustiveness check.
N3 A line over the cap is dropped whole (`:446`): the call itself is lost, not the copied members. A second render without the copied
   members before dropping would keep the per-call count. Real worst case is about 445 B (real version, no `dropped`).
N4 `docs/references/maintainer-tools.md:646` and the handback: without `--root` each Demand's `shown` is `{steps:0,differs:0}`, only
   `aggregate.shown` is null. "A2 仍用重放的前沿" is approximate: a named step's A2 key is the shown frontier.
N5 The new inventory assertions name the set (`condition`) but not what to do (`tests/entrypoints/wakeflow-tool-usage-inventory.test.ts`).

## Per scope item
1 Line against ADR-0034: every new value is a closed or grammar-bounded token; out of vocabulary drops the member (judgment and commits
  whole; next keeps its owner, N1); no session id, window id, path or free text can reach it (slot from the result's role and launch
  intent, repository part parsed as a typed id, liveness present-form only); no `src` reader (layout path and writer only); write after
  the result, inside try, pure reads, cannot refuse, delay or alter; no host or transport check. Holds except the repository part (MF1).
2 Repository part: view below.
3 `settle`: implementers are the import and the two delivery specs (`materializedPermit` returns its permit as is); without `settle`,
  `settled = result`; replay settles as before; an exception in `settle` propagates as before (commit stays, envelope returned, a retry
  replays and settles again); order of effects unchanged. Holds. The ways that leave the contract alone are worse: a mutable holder on
  the frozen outcome, or recording inside `committed`, which runs inside the append and cannot append its own commits.
4 Import member: no import result is stored or revalidated (replay rebuilds from the event and settles again; the scenario chain checks
  fresh results; no golden or snapshot); the six counts match the loop; the exception path is unchanged (stop, reread if any recorded);
  bounds hold (report commits max 64, so the sum is at most 64, skipped at most 56, failed at most 1); `tools/list` is pinned by
  `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts` (canonical digest; definitions carry input schemas only). Holds; SF3.
5 Size: a true upper bound (every member longest at once, failure branch included, register `op` at release-claim plus liveness although
  only inspect carries a slot). Over the cap the whole line drops (N3). The exact pin trips on any longer token; first realistic: an E3
  action or ask reason longer than `recover-session-and-continue` (28) or `observation-unavailable` (23), or a frontier key over 36.
  The 512 cap breaks first on a third op pair of 16 or more bytes on register_window_binding, and only at the theoretical maximum.
6 Inventory: a condition added fails the test ("condition" and the diff); an action or ask reason fails the typecheck first (exhaustive
  tables in `window-judgment.ts`, `claude-code-window-steps.ts`); a frontier key added to the kernel table fails nothing, correctly (the
  writer reads that table; the pin moves only past 36 characters); a route kind added to the status schema alone fails the route-kind
  test (read); an owner only via the schema enums (N2). Meaning kept; messages terse (N5).
7 Reader a: SF1, SF2. Vocabulary drops happen only on malformed results: the sets are the source vocabularies.
8 Reader b: MF2. Two Demands in two pods hold (filter by Demand id; status without one carries no `demand`). Dropped frontier: N1.
  Clock order holds (lines sorted by `at`, same clock as `recordedAt`; a line written after another process's commit can land one
  step late, a race not seen). Without `--root` the text differs by the A1 line only; JSON gains `shown` (N4). Readers c and d:
  nothing half-wired; `commits` is parsed with no reader yet.
9 Tests: levels named and true; budgets met (entry file 3.0 s, the new inspect test 2.2 s); no skip, only, todo or retry; records from
  the real recorder except one deliberately tampered line; the R3 join is pinned at level 2 (`reported-commit-evidence.test.ts`
  renders the real slice result). Breaks: SF3. Hook records: MF3 and the list below.
10 Docs: the addendum is true against the code except the slot paragraph (MF1); "the readers' tests pin it" covers the text report only
  (the JSON report carries no `window` by construction); no personal content, no owner reasons. Tools-page lines true but N4.
11 Overlap, hunks in shared files:
  - `src/capabilities/result-review/service.ts`: import block; `CommitRecording`, `COMMIT_RECORDING_COUNT`, `ImportOutcome`,
    `ImportPending` (about 389-423); `recordReportedCommitEvidence` and `settleImport` (about 840-897); `replayImport` (about 979);
    `importBody` (about 1046); the spec's `committed` (about 1088). Unchanged on dev since the base.
  - `src/capabilities/delivery/service.ts`: `materializedPermit` (185-210). Unchanged on dev since the base.
  - `tooling/metrics/next-adherence.ts`: header, `shown`, `UNSEEN_SHOWN`, `shownNextBetween`, `classify(anyTarget)`, `replayDemand`,
    `aggregateOf`, `measureNextAdherence`: conflicts with N1, already on dev (`--since`, `nextPastGap`, replacement alternatives in
    classify, where `anyTarget` must apply per alternative). `tooling/cli.ts`: usage line and `runArchiveMetrics` (`--root` beside
    `--since`). Tools page section 33 and both `tests/tooling/metrics/archive-metrics*.test.ts` also changed on dev.
  - Reader b assumes: a line with the Demand id shows that Demand's route `next` (false for verify); the replay, run by the candidate
    artifact, chose as the server did then (under an N1 artifact, archives from before N1 count rule changes as `differs`); equal
    frontiers mean equal targets (it uses the replay's subject).

## Views
Point 2 (the owner decides). The id is of the same class as the Demand id: both Wakeflow-minted typed v4 UUIDs, already open to every
agent (tool results, task packages, `wakeflow.config.json`); on the line neither is printed by `wf metrics usage` (text or JSON), `wf live
check` (it prints the round's slot name) or `wf metrics next`. The difference: the Demand id names an activity; the repository id names a
configuration entry and, in the primary pod, one window. `product` with the mark only keeps nothing identifying but defeats reader a in a
five-repository workspace (no inspect row about P1 against P2 can be checked). An ordinal needs a configuration read on the write path or
a new member in the inspect result, and shifts when repositories are added or reordered, so a kept line changes meaning. Recommendation:
keep the id as an explicit amendment of ruling 4, protected by decision 2's rule, with the addendum reworded (MF1).
New compiled module (`lib/contracts/vocabulary/wakeflow-window-judgment.js`): keep it. It is an existing source module compiled because of
a value import, not a source or workspace file. The generated-constants alternative would make the action and reason check tautological.
15 bytes: keep the cap. The worst case has a 32-character version and a 16-digit `dropped`; real lines near 445 B at most; see N3.

## Hook records written or caused by the changed tests
- `tests/entrypoints/wakeflow-public-mcp-usage.test.ts`, new inspect/status/register test: one Codex `session-start` via
  `writeJudgmentRecord` (window-judgment fixture). Base: kernel `writeHostHookObservation`. Dev: `writeObservedHookRecord`, refused (MF3).
  The file imports a converted fixture, so on dev it joins the contract's users; it has no direct kernel write (checked).
- `tests/tooling/live/round-check.test.ts`: the added inspect reads the scenario's existing records and writes none; the file already
  imported the window-judgment fixture on the base.
- `tests/capabilities/result-review/reported-commit-evidence.test.ts`, `service-test-review.test.ts`: no new writes; the existing ones
  go through the delivery and review fixtures (converted on dev).
- `tests/tooling/metrics/archive-metrics.load.test.ts`: lab sessions write through the artifact's hook observer; the patch only reads.
- The other changed tests write or cause none.

## Checklist (entries in the order of `docs/standards/review-checklist.md`)
- RC-01 yes: shared parser takes members by name and ignores the rest, same 512 B cap; the import result is not persisted. Holds.
- RC-02 not triggered.
- RC-03 yes (result schema): request schemas unchanged; `tools/list` digest test unchanged and passed (handback receipt). Holds.
- RC-04 not triggered: no request member changed.
- RC-05 yes: the values are Wakeflow's own results, recorded as what the tool said, never as user or host facts. Holds.
- RC-06 not triggered.
- RC-07 yes (settle contract): `afterMutationRefresh` still wraps append and settle. Holds.
- RC-08 not triggered.
- RC-09 not triggered.
- RC-10 yes: one new compiled module under `plugins/*/lib`; no tool reads it by name; smoke passed per the handback, not rerun.
- RC-11 not triggered (no agent text).
- RC-12 not triggered.
- RC-13 not triggered.
- RC-14 not triggered.
- RC-15 not triggered.
- RC-16 not triggered: no rule changed.
- RC-17 not triggered: no new test reads `src/` by path (the entry test reads its fixture's configuration).
- RC-18 not triggered: no file moved; knip passed in the handback's final receipt (not rerun).
- RC-19 not triggered: the new comment sits between array elements (`wakeflow-tool-usage-record.ts:124`), not call arguments.
- RC-20 not triggered: mkdtemp and rm only.
- RC-21 yes: `src/` changed, `plugins/` left out by design; the maintainer's rebuild is owed.
- RC-22 holds: the import changes belong to the batch.
- RC-26 yes: MF3.
- RC-27 applies to the fixes: after them, rerun the whole tier 1 set the impact report names, not only the touched tests.
- RC-23 not triggered: no gate.
- RC-24 not triggered.
- RC-25 yes (addendum): no personal content, no owner reasons. Holds.

## What I ran (scratch copy of the lane tree without `.git`, Node 26.13.1, focused runs one at a time)
- As handed over, 8 files: 65 of 65. After every experiment was restored, 9 files: 71 of 71.
- `wakeflow-public-mcp-usage.test.ts` alone: 11 of 11, 3.0 s (the new inspect test 2.2 s).
- Inventory probes: condition added, 1 failure ("condition"); action and ask reason added, typecheck errors (exhaustive tables);
  frontier key added (34 characters), inventory and record tests 24 of 24.
- Breaks: B1 with B4, result-review 63 of 63 pass; B2 with B3, tooling metrics and live 36 of 36 pass.
- Reader b probe with real recorder lines: verify with all gates passing gives "shown" null; with a failing gate `workspace-maintenance`.
- Read-only comparisons of dev's files against the lane's for the overlap and the T0b contract.

## Not checked
- The patch on the dev tree (MF3 and the N1 conflicts are from reading); `archive-metrics.load.test.ts` and `smoke:artifacts` not rerun;
  no artifact build, no gate, no remote gate; no real host session.
- Classification under MF2 follows from reading `classify`; the probe shows only the selected line.
