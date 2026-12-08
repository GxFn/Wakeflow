LAND

# E2b second look (after the fix pass; same reviewer as `e2b-review.md`)

Read: `e2b-second-look-brief.md`, `e2b-fix-brief.md`, `e2b-fix-handback.md`, `e2b.patch`. Line numbers below are the lane
tree's. Runs in a fresh scratch copy without `.git`, Node 26.13.1, one focused file at a time, load average 18-24.

## Fixes

None required to land. Four notes for the maintainer (register text and optional wording, no code change needed):

1. Recover does not carry M1. `src/capabilities/requirement/service.ts:970-994`: `recoverPublish` builds no plan; it acts
   on the record and the current board (`withdrawSuperseded` withdraws only a pending or parked target). An apply cut
   after `ensureRecord`, a claim of the target in between, then `recover` (operation id = requirement id) leaves the target
   claimed although the user confirmed "withdraws it". By reading; the recover result shows `superseded.status: "claimed"`.
   The replay path that Design's text names (same `planDigest`) gives `plan-drift` instead, which is right. Carrying the
   disposition into recover would need it in the record (a hard limit). Register line for L05 G1: "recover acts on the
   current board; it does not refuse a disposition change". The handback's L05 G1 line "a board change between preview
   and apply is `plan-drift`" should read "a change in what the apply does to the superseded package ..."; a supplement
   parent's withdrawal is `plan-blocked`, other board changes pass.
2. S6 wording (mine, from the review). `src/capabilities/requirement/decide.ts:487`, `:516`: "no Demand takes this work
   until Design withdraws or republishes it" - after a withdrawal still no Demand takes it, so "until ... withdraws" says
   nothing. Optional: "...if that Demand is cancelled, no Demand takes this work: Design withdraws or republishes it."
   (zh in kind). Not untrue, so not a fix.
3. Design Step 4 clause. `assets/agent-text/skills/wakeflow-design/SKILL.md:110-112`: after "ask again", the honest
   record needs the second yes written into "User confirmation" and a third preview; applying with the second digest
   keeps the first confirmation in the record. If Design does rewrite the section, the second digest gives `plan-drift`
   (documents changed), so the flow corrects itself. Optional: "...ask again and start this step over".
4. The E2a proposal (`e2b-fix-handback.md:294-311`) is 16 lines against the ten asked for; content checked and accurate
   (`requirementWithdrawalCause`, `supplementAttachTarget` returns null for any parent that is not archived,
   `pendingPackageActions` skips a null `attachToDemandId`).

## Per decision

- M1 done as decided: `PublishPlan.supersededDisposition?` (`service.ts:146`), spread only when `supersedes` names a known
  package (`service.ts:639`, `:736-743`), value in `decide.ts:436-443`; test `service.test.ts:849-879` asserts
  `plan-drift` through the public tools. Design clause `wakeflow-design/SKILL.md:110` (note 3).
- M2 done as decided: `publicationLanded` (`service.ts:709-734`) before any blocker; `landed` in `decide.ts:383` and the
  total at `service.ts:576`; tests `service.test.ts:1014` (probes A and C) and `:1109` (supersede twin).
- M3 done: `wakeflow-controller/SKILL.md:205` "does not: read status."; the handback corrects both earlier statements.
- M4 / ruling (a) done as decided: register entry `e2b-fix-handback.md:259-270`, true reason, slot 1.4.14, nothing built.
- M5 done: both headers name level 2 (`tests/entrypoints/wakeflow-maintenance-entrypoints.test.ts:1`, no MCP client -
  correct per the testing standard; `tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts:1`).
  All six changed test files now carry a level header.
- Ruling (b) done as decided: only the sentences (S6); E2a proposal written (note 4).
- S1 done: `requirement-board.ts:112`, used at `demand/decide.ts:134`, `workspace-observation.ts:1105`,
  `requirement-board.ts:139`; reason bytes unchanged.
- S2 done: parked state and rows, `decide.test.ts:591`, `:662`. S3 done: `decide.test.ts:897-902`.
- S4 done: `maintain-workspace.test.ts:212` (non-switch reconfigure on the Codex test host). S5 done: `decide.ts:477`,
  `:506`, case renamed to "withdrawn". S6 done: `decide.ts:487`, `:516` (note 2). S7 done: `decide.ts:474`, `:503`.
- S8 done: `review-and-completion.md:230`, one line changed, none added: 475 lines (490/490 after E1b).
- N2 done (`decide.ts:523`). N3 done ("goes to"/"交给", comment `decide.ts:462-463`). N5 done: case
  `wakeflow-public-mcp-quick-demand.test.ts:135`; no source fix needed - `isMarkdownFenceLine` is the kernel's
  `FENCE_PATTERN` with no indentation limit, and break B5 now fails. N7 done (`requirement-board.ts:122-123`).
  N9 done (`wakeflow-status-result.schema.json:149`, generated contract rebuilt; `schema:check` green).
  N4 register line present (`e2b-fix-handback.md:253`); N8, N10, N1, N6 left as briefed.

## Point 2: M1

- Paths: preview and apply both go through `planPublish` (the kernel re-plans at apply), so both carry the member; the
  landed replay keeps the digest (`decide.ts:441-442`: withdrawn by this very id -> "withdraw"; break M1c fails the twin test).
  Recover builds no plan (note 1). Quick Demand never sets `supersedes`, so it is untouched.
- Byte-identical digest without `supersedes`: structural - `supersededState` is null when the request has no
  `supersedes`, the spread is `{}`, the other four members are untouched; plus the handback's differential run. No cheap
  literal pin holds: the program id, and with it every requirement id and plan digest, comes from the disposable root.
  The absence is acceptable; the summary pin (`service.test.ts:237-240`) still covers record-facing summary bytes.
- Another package's id cannot reach "withdraw" (probe F: Design withdraws P with `superseded-by:<other id>`, apply with the
  first digest -> `plan-drift`). Design writing this package's own id (the N8 collision, left as briefed) does reach it:
  apply lands, P stays withdrawn - which is what the user confirmed. Harmless.
- Compatibility: records, requirement ids and plans without `supersedes` unchanged; no plan digest is stored; the one
  effect is the refused in-flight supersede apply, covered by the general guidance "a stale digest ... means read
  again" (`refusals.md:35`). Acceptable as it stands.

## Point 3: M2 attacks (probe E, after the parent was withdrawn by Design)

- (i) same request, other `confirmedAt` -> blocked `supplements-parent-withdrawn`. (ii) confirmation section edited,
  same `confirmedAt` (stale section digest) -> blocked. (iii) another section edited -> blocked. (iv) other priority ->
  blocked. (v) identical request -> ready, replay `current` (as intended).
- (vi) stored `record.json` hand-altered (title), identical request -> blocked, and the replay apply ->
  `precondition-failed/plan-blocked`: same id with other content does not relax.
- (vii) record present, board state file removed (the state an apply cut after `ensureRecord` leaves), parent withdrawn
  -> replay `current`, board state recreated. Right: a record is written only by an apply that passed the blockers, and
  `recover` would complete it regardless.
- Break M2b (existence alone counts as landed) survives all tests. Harmless: the only producible same-id-other-content
  case (a record written by an older version whose derived fields differ) ends in `ensureRecord`'s `record-conflict`
  either way. No test needed.
- Side remark, outside this batch: the Ledger store loaded the hand-altered `record.json` without complaint (strict
  verify is the place that would see it).

## Point 4: sentences and budgets

- Design Step 4 clause: true (effects come from the board and can change between the two previews). Note 3.
- "does not: read status.": true for all four (complete without digest returns a blocked preview; cancel without digest
  `plan-digest-required`; with old digests `plan-blocked`; continue `demand-root-present`).
- S5, S7, S8, N9 true; S6 true with note 2. Effect texts stay far inside the 12,000-codepoint cap.
- Measured on the implementer's build in the copy: Controller source 13,288/13,312 B, 220/220 lines; Claude rendering
  16,251/16,384 B, 2,430/2,450 words; Codex 14,077 B, 2,148 words; Design source 9,460 B, 165 lines, rendered 9,440 B on
  both hosts; review reference 475 lines (31,167/31,147 B). With N1 (+17 B) the Controller source is 13,305/13,312.

## Point 5: nothing the first round had right is broken

- All six changed test files pass alone; breaks B1, B2, B3, B5 now fail; M1, M1c, M1d, M2 fail as they should (below).

## Point 6: side effects

- A corrupt own record now surfaces at a confirmed preview: acceptable - the same store error the apply raised before,
  only earlier; the parent and superseded records were already loaded at preview. No sentence or test needed.
- The one-time `plan-drift`: acceptable (point 2); the gate log records it, as briefed.

## Point 7: checklist

- RC-01 holds: the plan member is never stored; one schema description changed.
- RC-03 not triggered: no request schema or tool description changed.
- RC-04 holds: a session holding an old supersede digest gets `plan-drift` once and previews again.
- RC-11 holds: no host behaviour stated.
- RC-14 checked: sizes above, all inside their caps, after both merges too.
- RC-16 checked: every new sentence against the code; notes 2 and 3 are wording, not untruths.
- RC-18 not run by me (knip, architecture); the handback's `verify quick --changed` (run-tKOthZ) reports them green.
- RC-27: this look reran the first round's breaks on the changed files and every changed test file.

## What I ran

- `npm run typecheck`: exit 0. `npm run schema:check`: ok, digest `sha256:acde2d52...f5ffc1`. `npm run refusals:check`:
  ok, 211 reasons, 138 lines. Biome lint and format on the 11 fix-pass files: clean.
- Focused, each alone: requirement `decide.test.ts` 15/15 (0.8 s); requirement `service.test.ts` 32/32 (23.9 s);
  `maintain-workspace.test.ts` 9/9 (29.2 s); quick-demand test 1/1 (9.6 s); maintenance entry points 5/5 (10.9 s);
  maintenance transaction test 16/16 (25.6 s). All inside the level-2 budget of 90 s under load.
- Breaks (one replacement each, restored byte for byte and compared):
  - B1 parked kept -> `decide.test.ts` 14/15. B2 effects out of the total -> 14/15. B3 intents on every recover ->
    `maintain-workspace.test.ts` 8/9. B5 escape only at indentation 0-3 -> quick-demand 0/1.
  - M1 member never set -> `service.test.ts` 31/32 (the `plan-drift` test). M1c self-withdrawn kept -> 31/32 (the
    supersede twin). M1d any superseded cause counts -> service 32/32 but `decide.test.ts` 14/15. M2 never landed -> 30/32.
    M2b existence counts -> 32/32 (see point 3).
- Probes E and F appended to the copy's service test, outputs above, then removed (file compared to the lane's).

## What I could not check

- The scenario chain, knip, `check:architecture`, the artifact rebuild and `build:check`, the smoke (the handback reports
  them green; I did not rerun them).
- A real Design session re-asking on changed effects; an in-flight apply across the update; durations at normal load.
- Note 1 by reading only (no run of an apply cut after `ensureRecord` followed by a claim and `recover`).
