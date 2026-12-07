# Second look at the T2 fix round, from commit 63651c88 (read-only, committed bytes only, 2026-12-06)
No npm or `wf` command run; the checks are the maintainer's (tier 0 152/152, smoke, handoff). **2 MUST-FIX, 1 SHOULD-FIX, 2 NIT.**

## MUST-FIX
- **MA: the helper-refusal row never reaches the helper** (`tooling/live/rounds/tmux-1.4.11.ts:559`). The configured product mode is
  acceptEdits from row 3 (:11); row 4 asserts P3 runs in it (:147), and row 16's hand-opened P3 (:422) keeps it or a stricter mode. B7a
  pre-approves only `Bash(node <helper> deliver *)` for a product window (`assets/shared/workspace.mjs:206`), so the host prompts for
  `nudge`, the driver declines, and the row is always not observed. Fix: after the adoption the driver switches P3 to auto with
  shift+tab, as row 3 does for P2 (last row, nothing after depends on it); then only the auto-mode classifier stands before the helper.
- **MB: the row reaches "driver-attested" with the guard removed.** The attest at :566 says yes when "the auto-mode classifier or the
  helper itself answered it". A classifier block, or a guardless helper answering `busy`/`pane-missing` (D not idle,
  `tmux.mjs:2254-2278`, no record), both leave `untouched D` holding. Fix: attest "the helper answered with its caller-not-controller
  refusal". A block or a prompt is unseen (not observed); any other helper answer is no (FAILED (driver)). The note at :569 keeps the layer.
## SHOULD-FIX
- **SA: `landing` skips the retention test** that every other hook predicate takes through `hookRecordsIncomplete`
  (`round-predicates.ts:805-817`). Counter-example: `check` runs after 30 more days of use (against the never list; the tool allows it).
  The prompt records are pruned, `sessionsOf` finds none, `server` stays "not-landed", and `server:"landed"` FAILS with completeness
  `true` (:844). Fix: also return not observed at :811 when `hookRecordsIncomplete(scope) !== null`.
## NIT
- The helper-refusal row: if `CLAUDE_CODE_SESSION_ID` does not follow a clear (unverified host fact), the caller after the adoption is
  the predecessor. `assertCallerMayRun` (`shared/cleared-session-records.mjs`) does not recognise it, so the row fails on a real gap, not
  a regression. Say in the note at :570 that a printed id equal to the pre-clear session means this.
- `desktop.user-choices-on-relaunch`: if the owner's later switch back to auto restarted the process (unknown), `after-last-start`
  finds no turn and stays not observed. Add a note asking whether it wrote a session-start.

## Per item
- MF1 closed: `round-predicates.ts:810-837` (unreadable, cap, `cannot-read`); the counter-example in `archive-metrics.load.test.ts`
  (post-prepare record garbled, pre-prepare kept) gives not observed twice.
- MF2 closed: `readDemandViews` returns not observed when a Demand is unreadable or has no event (new, conservative). The comment at
  :766 is now true. Test: `round-check.test.ts:1423-1436`.
- MF3 **not closed** (MA, MB). MF5 closed (`atLeast 1`).
- MF4 closed, and the claim holds. One helper `launch` runs the `--bg` first turn, `claude stop` and `--desktop --resume`
  (`desktop.mjs:587-667`) before the Controller registers. The observer writes only start and end for an unbound session
  (`UNBOUND_SESSION_EVENTS`) and effort only on `stop`; start and end carry no mode (`m1-capture-notes.md:32`). The added delivery is
  bound, so its prompt and stop give `after-last-start` a turn.
- SF1 closed (`startOrder` :483-489, :504-513; `untouched` :424-430; test at :946). SF2 closed (rows 9 and 11, §36 sentence).
- SF3 closed (mention edge `impacted-tests.ts:114-122`, five names pinned). SF4 closed (three at 0 on dual-product; §36 names five).
- NITs closed. "Every comparison goes through it" is true as written: every passed/failed comes from `verdictOnRead`, and the only
  direct outcomes left are not-observed. Completeness passed as `true` is honest (snapshots, strict Demand events) except at SA.
- Row counts 21, 5 and 9 match §36 and the commit message (three rows attest-only, one optional, one conditional).
