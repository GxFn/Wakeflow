LAND AFTER 2 FIXES

# Second look, 1.4.12 batch E2a part B (step 3)

Tree: `95f4f4f5` + `lanes/e2a-step3.patch` (sha256 `9b0aa894...`, checked; delta `cd594ef3...` read), own new scratch
copy, Node 26.13.1, Opus xhigh, no sub-agents. Probes T1-T7 are a throwaway level-2 file of mine; breaks were made in the
compiled JS and restored byte-identical (`cmp`).

**Fix 1 (S2, parked half).** The handback says the parked half cannot be reached because the fixture starts accepted.
It can: after the continuation, closing test 2's own `planDeliverAccept` sequence with the accept split into `blocked`
(`waitingOn` user) then `accept` with `resumption {condition-cleared, userAnswer}` (T4). Result: first completion 0,
second completion 1, cancel after the next continuation 0. Removing the parks term of `answersThrough`
(`src/governance/observation/demand-judgment-records.ts:363-370`): all three closing tests pass, T4 gives 1 for 0.
Smallest change: do the park and resume inside test 2's `planDeliverAccept` and assert `answersRecorded` 1 on `second`
and 0 on the final cancel (two extra tool calls, no new fixture).

**Fix 2 (N7, my own finding mis-aimed).** My first review said evidence recover answers `root-invalid` through
`withDemandContext`; wrong path. T5: `wakeflow_record_evidence` `mode: recover` on an archived Demand answers
`precondition-failed/demand-authority` (cause `demand`, ENOENT) from `recoverEvidence` (`src/capabilities/evidence/
service.ts:587`), which never calls `withDemandContext`. The new guard (:236-243) covers planning's capacity read,
the replay of a recorded evidence and `nextAfterMutation`, each reached on an archived Demand only by a race, and its
comment ("in recover too") is false. Smallest change: the same call in `recoverEvidence`'s catch before
`mapApplicationError` (the service wraps the context error as its cause, `mapContextError` in
`managed-evidence-publication-application-service.ts:217` - not run), pinned by T5's one call; or drop the 7 lines and
register. A nit: fix without a second look.

## Points

1. **S1.** Preview: a truncated manifest is `archive-manifest-schema` (closing test 2's loop, all three damages);
   only content-format causes are taken (`StrictTextFileError` reasons utf8/bom/line-endings/final-newline/empty/
   unicode-normalization, `DeterministicJsonDocumentError`). A real I/O error still refuses (T1: manifest mode 000,
   both previews `io-failure/archive-manifest` at `$archive`, cause EACCES). After the commit (T2, closing test 3's
   seam): first apply `cancelled` with `earlierArchive {.../0000000008, archive-manifest-unreadable}`; the same digest
   again and another digest are refused `precondition-failed/plan-blocked` (the re-run preview reads
   `already-archived:cancelled`, so a repeat never reaches the builder; identical after restoring the mode); a new
   preview is `blocked` `already-archived:cancelled`; recover gives `recovered` with the same `unreadable` issue;
   status reads `cancelled`, next none. The listing that still throws (T3: archives directory made unreadable right
   after the journal unlink): yes, the apply is refused `io-failure/archive-list` while the cancel is sealed and root
   and journal are gone; once readable, status says `cancelled` and recover `recovered`. It needs interference in
   that window, and while it lasts every archive reader fails the same way - registering it (as the handback
   proposes) is enough.
2. **S2.** Closing test 1 counts the answer after the continuation (1); my first-review break (count 0 after an
   earlier closing) is caught there per the handback. Parked half: fix 1.
3. **S3.** Dropping the root-present check in `failIfDemandArchived`: closing test 3 fails with `demand-archived` for
   `root-invalid/demand-root` - probe E is pinned.
4. **S5.** The low title is now chosen by preview with an id below `requirement_8` (first hex digit uniform, 1/2 per
   try), the high one above it (at least 1/2 per try): each loop fails with at most 2^-32. Still a board-order test.
5. **`previewNextOf`** (`src/kernel/publication-transaction.ts:217-224`). Producers of `route:` blockers: only
   `lifecycleBlockers` in `src/capabilities/demand/decide.ts` - `:206` (planning required) and `:208`
   (`route:<postAcceptanceStage>`), both complete-only; cancel and every other preview produce none, so no other
   preview's `next` changes. Among completion previews it changes only when the single blocker's suffix is a table
   key: `implementation-task-planning`, `test-task-planning`, `test-delivery-planning`, `test-host-effect-execution`,
   `test-review-blocked`; `not-ready`, `unavailable` and the other test stages fall back to null/controller as before.
   `route:` plus a second blocker (T6, supplement continuation: `route:implementation-task-planning` and
   `verify:requirement-coverage:fail`): frontier null, owner controller, both blockers - the old form. The named
   frontier has no `subject` (the preview carries `demandId` at its top level).
6. **Nits with behaviour.** N2: removing the `>= 2` filter makes `0000000000`/`0000000001` strays refuse continue and
   the cancel preview `invalid-request/archive-stream-revision` (T7); with it all three pass. Status survived both ways
   (its listing is `src/governance/demand/demand-archive-locator.ts`). No suite test holds the filter - fine for a
   nit. N7: fix 2. N4: `demandArchiveStreamRevision` (`src/kernel/layout.ts:142`) is the old expression; one caller
   (`lifecycle.ts:1644`). N5: comment only.
7. **S4 text.** `review-and-completion.md:385-387` is true: it promises no marker and says the page lists every answer
   (489 of 490 lines). It does not say how to tell the new ones; the page gives each answer's time
   (`demand-archive-page.ts:1325`) but its timeline has no row for the earlier closing or the continuation
   (`demand-archive-timeline.ts:15-33`), so only the count and the earlier page's date tell them apart - the
   registered page mark covers it.
8. **Unasked in my part:** nothing; every hunk in my part maps to a step 3 brief item (the cause-3 hunk is part A's).

**Time.** The closing file alone: 36.9 s at load about 9 (tests 12.5, 16.6, 7.2 s), twice the handback's 18.8 s, so
66-116 s under load is expected. Moving test 3 out (7 s) will not bring a loaded run under 90 s; test 2 in a file of
its own would. **Ran:** `tsc -b tooling tests` clean; closing file 3/3; T1-T7 7/7; breaks: root-present check (caught
by closing test 3), parks term (caught only by T4), `>= 2` filter (caught only by T7).

## Not checked

The full gate, the scenario chain, artifacts and smoke (brief); the repeated apply and the archive-list case on the
base (pre-existing or not); fix 2's guard inside `recoverEvidence` (not built); the rest of the delta (part A).
