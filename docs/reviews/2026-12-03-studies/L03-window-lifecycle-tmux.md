# L03 - The life of a window on the tmux transport

Reviewed: committed `HEAD` (857a9c9c, `dev/1.4.11`). Files modified in the working tree were read with `git show HEAD:`;
`tmux.mjs`, `shared/*.mjs`, `cleared-session-link.ts`, `window-session-facts.ts`, `windows-and-pods.md` line numbers are
HEAD's. "Profile" = `src/hosts/claude-code/claude-code-agent-text-profile.ts` (WINDOW_LAUNCH 81-183, WINDOW_RESUME
199-257, WINDOW_BOOTSTRAP 276-342, README tmux block 522-527). "W&P" = `.../wakeflow-controller/references/windows-and-pods.md`.

## Step table

| # | Actor and call | Checked / refusals | Written | `next` afterwards | Text that tells it |
| --- | --- | --- | --- | --- | --- |
| 1 | Controller: `inspect` (no binding) | `window-unknown` | nothing | `window-registration` (Controller) | W&P 25-31 |
| 2 | Controller: helper `launch --window X` (stdin = inspect) | `locator-live`, `launch-exited`, adoption refusals (`adopt-unproven`, `window-ambiguous`, `window-present-not-claude`, `adopt-session-cleared`), worktree prepare refusals, `worktree-cwd-mismatch` | tmux window + 3 marks (program/host/window), observation file | - | Profile 81-93, 114-116, 144-151; W&P 31 |
| 3 | Controller: `register` with `observationFile` | `launch-intent-drift`, `tmux-coordinates-required`, `locator-kind-mismatch`, `worktree-receipt-required`, `hook-evidence-missing`, `handle-conflict` (also under lock), `binding-changed`, worktree admission reasons | binding (+ launch facts), locator, worktree receipt, projection | other unregistered pod windows, else none | W&P 33-41 |
| 4 | Controller: `mark --window X` | `locator-missing`, `pane-missing`, `pane-occupied` | 5 marks, status format, retitle | - | Profile 116-117 |
| 4b | Controller's own window: `preflight` -> `self` -> `register` -> `mark --all` | `not-in-tmux`, `socket-mismatch`, `hook-evidence-missing` (bootstrap session) | as 3-4 | as 3 | Profile 279-297 |
| 5 | Controller: `panes --window X` -> `inspect` with `liveness` | port: not tmux-panes / no locator / other generation / other socket / other window -> `unobservable`; missing or dead -> `absent(if-conversed)`; live -> `present(pid, screen)`; else `unknown` | observation file | judgment `{condition, action, steps}` + endpoint `next` | W&P 73-109; Profile 118-123 |
| 6 | absent-resumable: `resume` -> `relocate` -> `mark` (+ `nudge` with claim) | `binding-missing`, `locator-live`, `resume-exited`, `session-cleared` (`--force` only); relocate: `binding-drift`, `handle-changed`, `worktree-receipt-required` | new pane, locator generation | as 3 | W&P 115; Profile 125-127, 226-228 |
| 7 | absent-not-resumable / checkout-missing / stale never conversed: [`release-claim`, `record_delivery_outcome`] `close` -> `launch --wait 60` -> `replace` -> `mark` [-> `prepare_delivery`] | `claim-held`, `handle-unchanged`, `binding-drift`, `registered-at-not-monotonic`, `checkout-branch-exists` (ask) | new binding with carried `sessionPermissionMode`/`sessionEffort`, locator, receipt | as 3 | W&P 116, 161-181; Profile 229-237 |
| 8 | stale, conversed, idle: `resume --in-place` | `resume-never-conversed`, `window-busy`, `session-cleared`, `pane-missing`/`pane-dead`/`panes-unavailable` (hint), `metadata-mismatch` | nothing (hook writes a new start) | - | W&P 119; Profile 211-228 |
| 9 | Controller restarts itself: own inspect -> `resume --in-place` | `self-mismatch`, `restart-schedule-failed` | detached `sh` respawns the pane after 2 s with the self-restart prompt | - | Profile 199-210 |
| 10 | cleared, no claim: `rebind` -> `replace` -> `mark` | `session-not-cleared`, `clear-process-mismatch`, `binding-missing`, not-running hint | binding renewed (process keeps its old parameters) | as 3 | W&P 117, 161-164; Profile 127-132 |
| 11 | cleared, claim held: `resume --in-place --undo-clear` | same as 8 minus the clear guard | nudge record (`continued: true`) | - | W&P 117, 157-161; Profile 135-140 |
| 12 | switched: `ask-user(session-switched)`; prepare/rearm refuse `window-session-switched` | records-only rule `switchedByRecords` | nothing | status `window-session-switched` (user) | W&P 124-155 |
| 13 | stalled: `nudge --window X` | screen must be idle -> else `busy`; `pane-missing` | continue phrase + nudge record | - | W&P 120; Profile 140-143 |
| 14 | forced release: `release-claim` with liveness | `claim-absent`, `claim-drift`, `claim-active` (details) | receipt, then claim deleted | NO_CLAIM -> registration blockers or none | W&P 60-71 |
| 15 | decommission: `close` -> `decommission` with `closureFile` | `binding-drift`, `claim-held`, `closure-blocked`; verification machine vs manual | binding retired, locator retired, projection | as 3 | W&P 53-59, 307-311 |

Status routes for this line: `window-registration`/`pod-window-registration`, `stale-window-resume`/`-relaunch` (stale
and records-absent windows), `window-session-cleared`, `window-launch` (checkout missing), `window-session-switched`
(user), `work-claim-recovery` (releasable orphans only).

## Findings

### DEFECT

**D1 - The stale row swallows "stalled" and "awaiting-user" for a window that holds work (READ; NEW).**
`src/application/observation/window-judgment.ts:206-213, 226-228, 290-296`: row 7 precedes rows 8-9 and, with a claim,
`restartByHelper` returns `wait-for-turn` before it consults the screen, the records or the delivery. Sequence: plugin
update while a target holds a claim -> target lands, works, stops idle at its prompt -> the Controller's wake-up inspect
-> `stale/wait-for-turn`, never `stalled/continue`; a permission dialog there is never `ask-user` either. Its turn has
already ended, so nothing changes until the user steps in or the claim passes two hours. Desktop is worse: `staleAction`
returns `none` for every stale window (`restartInPlace: host-next-message`), with or without a claim, and stale lasts
hours there (X39) - see A1. No test combines stale with a claim and a stalled delivery or a dialog
(`tests/application/observation/window-judgment.test.ts:171-175, 212-229`). Smallest correction: the stale row holds only
when it has an action of its own (helper transport and no claim); otherwise fall through so rows 8-10 decide.

**D2 - A pane opened by `resume` or a relaunching `launch` is invisible until relocate/replace and `mark`; a re-inspect
in between judges the window absent and its steps open a second pane on the same session (READ + INFER; NEW).**
`claude-code-tmux-pane-classification.ts:92-98` relates a pane to the locator only by locator id, binding id or
coordinates; `openTmuxWindow` sets only program/host/window marks (`tmux.mjs:939-943`); `assertLocatorNotLive` looks only
at the locator's old coordinates (`tmux.mjs:819-839`). Sequence: `resume` prints `hook.sessionStart: pending` ->
`relocate` refused (E1) or skipped -> "do the steps, then inspect again" (W&P 98) with a fresh `panes --window` (the new
pane is listed first, unrelated) -> `missing` -> `absent-resumable` -> `resume` -> a second `claude --resume <same id>`.
The helper's own test shows two consecutive `resume` calls each opening a pane
(`tests/hosts/claude-code/claude-code-tmux-asset.test.ts:2436-2447`). Same blind spot lets `release-claim` on an expired
claim read such a window `absent` and release it while it works. Smallest correction: `resume` and `launch` refuse (like
adoption's `window-ambiguous`) when a live pane carries this window's `@wakeflow_window_id` without this locator, and the
classifier maps such a pane to `unknown`, not `missing`.

### DEAD END

**E1 - A worktree pod product window resumed with a pending SessionStart cannot be relocated (READ; NEW).**
`tmux.mjs:1231-1236, 1261` prints the observation without `worktree`; `decide.ts:188-190` refuses `relocate`
`worktree-receipt-required`. No helper re-observes a resumed pane: `launch` adopts only without a locator
(`tmux.mjs:1374`), `rebind` only a clear, `self` only the caller's pane. Profile 149-151 says "register or relocate with
it once the record exists" - impossible here; running `resume` again is D2. `tmuxRecover` passes no `--wait` (default
20 s) while `tmuxLaunch` passes 60 (`claude-code-window-steps.ts:91-105`). Correction: pass `--wait 60` in `tmuxRecover`
and let `resume` re-observe (adopt) a live pane that carries this window's id and runs the bound session.

**E2 - After the tmux server is gone, a fresh observation makes the judgment `unobservable/ask-user` (READ; LIVE; NEW).**
`listPanes` treats every `list-panes` failure, "no server running" included, as unavailable -> `{kind:"unobserved"}`
(`tmux.mjs:552-557, 697-700`); the port maps it to unobservable (`claude-code-window-transport-ports.ts:244`); the
observed presence outranks records that would say absent (`window-facts.ts:249-251`). The README promises that
`/wakeflow:init` brings the windows back (Profile 522-527); the user cannot answer "observation-unavailable". §13.338
reports `absent-resumable` there without saying whether a liveness was passed. Correction: when tmux reports no server on
the configured socket, emit an empty `tmux-panes` listing for that window (missing -> absent).

**E3 - checkout-missing with the window still running and holding a claim (INFER; NEW, rare).** `relaunch`
(`window-judgment.ts:197-203`) gives `release-claim-and-launch`; `release-claim` on the inspect liveness is `claim-active`
(`decide.ts:285-299`: not orphan, alive, holder not ended), then `replace` refuses `claim-held`. No `ask-user`.
Correction: when presence is `present` and a claim is held, ask the user (or wait) instead.

### CONTRADICTION

**C1 - One inspect result says both "resume and continue" and "release the claim" (READ; NEW).**
For a closed pane holding a claim, `judgment` is `absent-resumable/recover-session-and-continue` while `next` is
`work-claim-recovery` (`service.ts:1288-1293` -> `projection.ts:63-65`, `claimHolderEnded` from `decide.ts:256-266`);
`tests/capabilities/endpoint/inspect-judgment.test.ts:283-305` pins the pair as "consistent". The same `next` appears for
an expired claim whose target is alive and working. Status names `work-claim-recovery` only for releasable orphans, so
status, inspect `next` and judgment give three answers; W&P 67-68 ("a window that still runs keeps it until ... the window
does") supports releasing, W&P 115 resuming. Releasing does not break the import (the fence is the envelope's) but drops
the window's exclusivity while the resumed target works. Correction: build the claim part of the inspect `next` from the
judgment (`work-claim-recovery` only for orphans or when the action is `release-claim-and-launch`).

**C2 - "Keep the other conversation" omits `mark` (READ; NEW).** W&P 142-144: "`self` ... prints its observation and
`replace` registers it". `replace` mints a new binding id and the locator id is derived from it
(`wakeflow-window-locator-store.ts:119-125`); `self` sets only three marks (`tmux.mjs:1519-1524`). Afterwards every
callback `deliver` to the Controller and its self-restart fail `metadata-mismatch` (`tmux.mjs:1864-1865`). Correction:
"... then `mark --window <id>`" (as the adopt steps already do).

**C3 - The stale row of the W&P table (119) omits `ask-user` (low).** `window-judgment.ts:210-211` returns `ask-user`
for a stale window showing a dialog, menu or typed input; "wait-for-turn while it ... holds work" also covers an idle,
stalled window (D1).

### GAP

**G1 - The continue phrase is sent without knowing the delivery landed in the bound session (INFER; NEW, partly L37 ③).**
`recover-session-and-continue` (`window-judgment.ts:270-273`) and `return-to-session` (`219-224`, helper
`tmux.mjs:1147-1149`) ignore `delivery.landing`, which the facts carry. A window closed before the paste was submitted
gets "continue" with no task; a delivery pasted into a cleared, unadopted window (prepare does not refuse it, L37 ③) lives
in the successor, and `--undo-clear` later kills that successor once idle and tells the bound session to continue
nothing. Correction: use the continue variants only when `delivery.landing !== null`.

**G2 - Inspect's claim has no `deliveryId` (READ; NEW, same class as Z15).** `claimSummary` (`service.ts:1084-1097`;
result schema 336-347) omits `holder.deliveryId`/`targetTaskId`, yet `release-claim-and-launch` runs
`wakeflow_record_delivery_outcome` "for the delivery this window's claim names" (W&P 107) after the release has removed the
claim from status's claim list (the only place that shows the id). Correction: add the holder ids to the inspect claim.

**G3 - Relaunching a live never-conversed stale window skips the idle check (READ; NEW, low; next to L36).**
`window-judgment.ts:207-208` returns `launch-and-bind` before the screen check `restart-in-place` gets; Profile 229-237
says "not probed". `close` then kills a typed draft or an open dialog. Correction: consult `awaitingUserReason` first when
the window is present.

**G4 - A crash between the binding write and the locator refresh has no written way out (INFER; NEW, low).**
`service.ts:1677-1688`: binding, receipt, locator, projection in sequence. After a crash, a new binding with the old
locator generation (or none) is `binding-mismatch` / no locator -> `unobservable/ask-user`. Replaying `replace` is refused
`binding-drift` (and then `handle-unchanged`); only `relocate` with the kept observation heals it. W&P 40-41 promises
idempotent replay for `register` only. Correction: one sentence in W&P, or let a same-handle `replace` replay refresh the
locator as `register` does.

**G5 - Records the real observer never writes (known; being fixed).** HEAD's observer writes only `session-start` for an
unbound session (`src/entrypoints/wakeflow-hook-observer.ts:502-514`); the tests write ends for unbound sessions by hand
(`tests/capabilities/observation/window-judgment-workspace.fixture.ts` via `writeJudgmentRecord`), so `movedOnIn`'s
"that session ended" (`window-session-facts.ts:231-232`) and the switched-then-cleared chain walk
(`window-facts.ts:196-216`) are dead on a real host. The uncommitted B6 batch addresses exactly this (L37 addendum).

### ASYMMETRY

**A1 - Desktop: a stale window is a sink (part of D1, NEW).** `staleAction` returns `none`, masking `stalled` and
`awaiting-user` (hostAwaitingUser is the desktop's only "waiting for you" signal) for as long as the old process lives.
Registered asymmetries, not repeated: no way back to a cleared conversation while holding work (X38), effort not carried
(X40), no in-place restart (by design, X39 for timing).

### SIMPLIFY

**S1 - `relocate`'s hook-evidence check proves nothing (READ).** `decide.ts:191` is satisfied by the session's original
start record, so it never speaks about the new pane. Drop it for relocate, or require a session-start newer than the
binding (which would also make E1's pending case explicit).

**S2 - Absent windows ride the stale routes and the stale text sends them to `--in-place` first (READ; Y18).**
`observation/service.ts:1027-1035` routes records-absent windows as `stale-window-resume`; Profile 211-216 says restart
in place, which is refused `pane-missing` and the hint (`tmux.mjs:1068-1080`) redirects. Saying "inspect it and do its
steps" for both stale routes removes the refusal round trip.

### LIVE

- **L1** After `tmux kill-server` and after a machine restart: does each claude write SessionEnd; what does
  `panes --window` print; what does inspect say with and without liveness (E2)?
- **L2** `CLAUDE_CODE_SESSION_ID` in a Bash call after `/clear` and after an in-session `/resume`
  (`docs/reviews/2026-12-01-1.4.10-touchpoints.md:418` lists it unmeasured): `self` (keep-the-other-conversation) and the
  self-restart after an adoption (`tmux.mjs:1104-1108, 1484-1494`) both depend on it; the rebind test assumes it follows.
- **L3** In-session `/resume`: does the host end the bound session, with what reason? If `other`, `release-claim`
  passes and inspect `next` says `work-claim-recovery` on a live switched window (`decide.ts:256-266`) while W&P 128-132
  leaves that window to the user.
- **L4** Resume of a large session: does a host dialog delay SessionStart past `--wait 20` (E1, D2)?

## Verified sound

- One successor rule on both sides: `cleared-session-link.ts:207-224` and `shared/cleared-session.mjs:80-114` (latest
  record a clear end with a pid, latest start in that pid later, successor cleared there, unbound); shared vectors.
- Under-lock re-reads: binding digest, claim digest (replace/decommission), cross-window handle uniqueness
  (`service.ts:1612-1650`); `registered-at-not-monotonic` on replace.
- `release-claim` formula equals the text's four cases and the Y25 ruling; receipt before deletion, idempotent receipt
  (`service.ts:1707-1764`); clear ends do not count as holder ended.
- Decommission: machine verification only with a locator transport, `closed`, post-close absent and the bound session
  ended; `claim-held` and `closure-blocked` refuse (`decide.ts:221-249`).
- Pane listing: per-window listing puts the window's pane first and names the window; truncated lists only prove
  presence; other-window or other-generation lists are unobservable (`tmux.mjs:604-650`, ports 148-261).
- `locateDeliveryPane` requires one related pane, alive, five marks, exact coordinates, claude; tmux id reuse guarded in
  `assertLocatorNotLive` and `mark` (`pane-occupied`).
- In-place restart: never-conversed refused before touching the pane, idle-only, clear guard, not-running refusals carry
  the hint (Y18); self-restart via detached `sh` with stripped environment, socket-checked `runsInPane`.
- Resume drops `--model`/`--permission-mode` and keeps the resolved effort; `--undo-clear`'s phrase is recorded as a nudge
  (`observation-files.mjs:123-135`) so it is not an outside prompt.
- Launch values: tighter-of permission mode, effort only when changed inside a process segment, carried names written
  only for `source: session`, excluded from the execution digest and from status's drift comparison.
- Adoption of an unregistered running window: guarded against ambiguity, non-claude panes, unproven and moved-on sessions.
- Worktree checkout cwd verified against the prepared checkout after launch (`tmux.mjs:397-412`).

## Three things to look at first on a real host

1. Kill the tmux server (then, separately, restart the machine) and run `/wakeflow:init`: capture `panes --window` and
   inspect's verdict with and without `liveness`, and whether SessionEnd records exist (E2, L1).
2. Resume a worktree pod product window whose SessionStart arrives after 20 s, then inspect again: watch for
   `worktree-receipt-required` and a second `claude --resume` pane (E1, D2).
3. With a claim held, update the plugin and let the target stall: does the wake-up inspect ever give `continue` or
   `ask-user`; on tmux also check `CLAUDE_CODE_SESSION_ID` after `/clear` and in-session `/resume` (D1, L2).
