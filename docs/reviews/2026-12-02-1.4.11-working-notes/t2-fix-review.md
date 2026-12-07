# Independent review of the T2 fix round (uncommitted tree on dev/1.4.11, 2026-12-06)

The reviewer wrote none of it. I read the brief, t2-review, both decision files, t2-live-rows, the hand-back, b7a-review "Only a real host"
and F12, the whole diff, the two new files and the producers the rows rely on (tmux/desktop helpers, observation-files.mjs, hook observer,
window steps and judgment, work claims, import, census). Counts: **5 MUST-FIX, 4 SHOULD-FIX, 3 NIT.**

## MUST-FIX
- **MF1 `landing` decides on hook records it could not read.** `round-predicates.ts:795` checks only `hooks.complete`/`promptComplete`.
  It ignores `hooks.unreadable`/`promptUnreadable` (`workspace-census.ts:256-266`), then judges with `verdictOnRead({holds}, true)` (:819).
  `serverLanding` maps every read error to `"cannot-read"` (`workspace-census.ts:449-450`), and :815 compares that with `server:"landed"`,
  so the verdict is FAILED because of a read it could not do. Counter-example: the post-prepare prompt record is garbled while the
  pre-prepare one is kept. Then `delivery.l32-already-landed-before-prepare` (`server:not-landed`, `helper landed / server not-landed`)
  can PASS. Fix: not observed when `hooks.unreadable + hooks.promptUnreadable > 0` or `server === "cannot-read"`. Add one garbled-prompt
  case to the M1 test. §36's "两者有一个超过上限即未观察" then also names unreadable files.
- **MF2 Unreadable Demands vanish, so `run:n`/`segment:n` can pick another Demand.** `readDemandViews` (`round-facts.ts:258-281`)
  drops `read.unreadable` (filled at `workspace-census.ts:218-224,247-249`). Its start time is unknown, so the n-th readable Demand is
  measured as if it were the row's. The comment at `round-predicates.ts:753` ("unreadable ones were returned above") is false. Fix: return
  `{notObserved: "N Demand(s) could not be read"}` from `readDemandViews` when `read.unreadable.length > 0`. Add the fifth source to §36.
- **MF3 `window.helper-refuses-non-controller` passes when the guard is broken.** The setup (`tmux-1.4.11.ts:554`) has P3 run `resume
  --in-place` for D; `commandResume` first reads the inspect result from stdin (`tmux.mjs:1244`), which P3's session lacks, so with all
  three layers regressed the helper still refuses and D stays untouched. Fix: probe with `nudge --window <D>` (no stdin,
  `tmux.mjs:2249-2296`; on success its nudge record fails `untouched D`). The attest `attempted` (:560) fails the row when the session
  declines to call, an acceptable outcome: tell the driver to answer "unseen" then.
- **MF4 `desktop.user-choices-on-relaunch` can never pass.** The setup (`desktop-1.4.11.ts:124`) has no turn in the new session after the
  relaunch. `after-last-start` needs a later record of that session (`round-predicates.ts:251-261`), and effort is recorded only on
  `stop` (`wakeflow-hook-observer.ts:407`). The desktop first turn runs in the unbound `--bg` session, so nothing is written. Both
  `after-last-start` lines (:139-145, :153-159) stay not observed. Fix: add "then one small delivery to PA, before the owner sets auto
  back". Also check that `before-last-start` cannot read the same launch's `--bg` start or end (two starts per desktop launch).
- **MF5 `desktop.quick-demand` fails if the driver follows the next row.** K7 marks only after the *second* quick Demand's delivery has
  landed (:198), and the order is K6 → K7 (:13). That second `quick_demand mode=apply` falls inside K6's segment, while K6 asserts exactly
  1 (:180). Fix: `count: { atLeast: 1 }`.

## SHOULD-FIX
- **SF1 `startOrder` fails on an incomplete source.** `round-predicates.ts:497-500` returns failed before `verdictOnRead`. It compares
  *first* starts, so an unread earlier start of the slot itself reverses the order. Example: C's first start under the artifact is
  garbled, C compacts later (a new start), D starts in between → FAILED. Fix: `verdictOnRead({holds:false}, incomplete===null)` there,
  and the "两条都读到的记录次序反了" wording in §36 and `round-vocabulary.ts:16`. (`untouched`'s direct failed at :422 is equivalent.)
- **SF2 `untouched` cannot see a delivery pasted into the switched conversation.** `deliver` leaves only an outcome file with no window,
  kept for a day (`observation-files.mjs:11,86-110`), and the prompt lands in an unbound session. Rows 9 and 11 still pass if one prepare
  is refused and a retry is accepted and pasted. Fix: add `{kind:"calls", tool:"prepare_delivery", ok:true, count:0}` to
  `tmux-1.4.11.ts:252-261` and :293-303, and one sentence to §36's `untouched` row.
- **SF3 (question 2) The S8 edge is wider than the dependency.** The owners (`impacted-tests.ts:118`) propagate through `tooling/cli.ts`,
  so it selects **21** test files (computed with `testSourcesDependingOn`), among them `lab.test.ts` (30 s) and `verify.test.ts`.
  Only five load the committed artifact: round-check, round-demand.load, archive-metrics.load, workspace-census, usage-metrics. Fix:
  `owners: []`, `mention: 'process.cwd(), "plugins/claude-code-wakeflow")'`, and update `impacted-tests.test.ts:289-336`. The two load
  tests (23 s and 39 s here) are inherent.
- **SF4 (question 1) Zero-only measures can pass falsely.** No cheap fixture reaches an *archived* replacement.
  `service-test-contract-replacement.test.ts` stops at `demand-completion-preflight` (no archive, and these measures read archives).
  Scenario `card-07/test-contract-replacement` archives one, but mid-chain in the gate's heaviest file. The walk row asserts all three
  `atLeast 1`, so an over-counting projection passes, and the judgment archive (no test target) cannot see it. Five measures are
  zero-only, not three: also `steps-citing-other-evidence` and `nudge-prompts-at-import`. Fix, at no cost: add the three at `count: 0`
  on the dual-product archive (`round-demand.load.test.ts:88-96`; it has a test target and an accepted attempt).

## NIT
- With K3 conditional (`desktop-1.4.11.ts:74`) and K8 optional, the desktop round's status is at best `incomplete`; say so in §36.
- D18: the edge paragraph was replaced by a dated note, not removed as decided (harmless).
- §36 "每一处比较都经它" and the hand-back's "verdictOnRead at every comparison" overstate (MF1, MF2, SF1).

## First-round items
M1 **not closed** (MF1, MF2; SF1). M2 closed for nudge and undo-clear records; SF2 is the remaining blind spot. S1, S2, S3, S5, S6, S9 and
S10 closed. S4 closed as replaced (the update row matches B7a: return-to-session is `resume --in-place --undo-clear`, which writes the
nudge; import releases the claim, `result-review/service.ts:1054`). S7 closed in letter: (a) the release goes through the tool;
(b) see SF4. S8 closed but too wide (SF3). All NITs closed. `windowFact ended` is kept and used by T1. Twelve host items and F12 are
placed as the hand-back says; I checked the table in §36 against the rows. The never list matches t2-live-rows §7 in all three files.

## Checklist (committed copy)
- RC-02 yes: a non-receipt file makes releases incomplete (`round-facts.ts:141-169`), nudge count filters names; no read fails.
- RC-05 yes: `kept` requires value ≠ configured (`round-predicates.ts:214-218`); rows 18 and K5 state the effort precondition.
- RC-10 not triggered (no `src/` move); the kernel honours `since` (`hook-observations.ts:1304-1306`). RC-22 no stray reordering.
- RC-17 yes, with SF3: the new load test reads the artifact by path and the edge selects it.
- RC-25 yes: grep finds no paths, ids, workspace names or personal content (fixture UUIDs only); handoff private-content passed.
- RC-26 yes: observer, binding tool (release), `takeWorkClaim`, `renderToolUsageLine`, decision tool write the records; hand-written only
  the nudge record (accepted earlier) and the garbled one (M1's exception). New load test: level 4, `loadSensitive`, `.load` suffix.

## Checks (Node 26.13.1, each alone)
- `verify quick --changed` passed 152/152 (`run-UF4n8B`, inputsUnchanged; impact recommends a full gate: test-runner). `verify quick
  --files` (live, metrics, impacted-tests) passed 73/73, 0 skipped (`run-8k2T7A`). `check:architecture` ok (1221 modules). `build:check`
  ok. `smoke:artifacts` exit 0, both verify ok, lab 5/5. `wf handoff` passed 11 items; test-durations lists `round-demand.load.test.ts`
  (and round-check, round-definitions) as unmeasured (review only); remote gate green at c4b226f5. `git diff --check` clean.
  Not run, as briefed: `npm test`, `gate:sandbox`, the real workspace run.
