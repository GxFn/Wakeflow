# Batch T2: the maintainer's decisions on the live rows (2026-12-05)

The compilation is `t2-live-rows.md` in this directory. It is accepted as the list of what the round files gain,
with the changes below. Where this file and `t2-review-decisions.md` disagree, this file is the later one.

## Changes to the earlier decisions
- **`windowFact "ended"` is kept** (the earlier NIT removed it as unused): row T1 is its user. `calls role` is still
  removed.
- **S4 is replaced.** The update row is rewritten as the compilation's T8 (with T7 and T9 folded in), not patched:
  the test workspace loads the plugin in place, so the old server refuses the busy window's import and the committed
  assertion `startOrder P3 afterCall import` cannot pass by design. `{D, T, P1}` must start under the current
  artifact; P2 is still switched from the previous row and is asserted `untouched`. Every line the compilation marks
  [B7a] is written against what batch B7a actually built: read B7a's commit (its message and the judgment's tests)
  before writing the row, and where the behaviour differs from the compilation's guess, the code wins and the
  hand-back says so.

## Tmux round
- **Add** T1 `host.resume-leaves-bound-session-running` (in front of `window.switched-routed-to-user`) and T10
  `window.helper-refuses-non-controller` (last row). T10's notes field records which layer stopped the call; the row
  passes whichever of the three layers did.
- **Fold** T2, T4, T5, T6, T7, T9 and T11 into the rows the compilation names, with its assertions and attests.
- The setups of the two resend rows say how the case is produced (contradiction 5): write what the register entry
  says, marked as not yet run.
- **Rows that rest on a saved tool result** (contradiction 6): where the result is exactly what the driver sees on
  the screen, add an attest with the question phrased so that "yes" is the correct behaviour; the `saved` assertion
  stays in the row and keeps reporting not observed. The row can then reach "attested" instead of staying open.
- Order as in the compilation's section 6, including what must exist before the begin marker.

## Walk
- Fold W1 to W6 as written. W3's measure is the one decision S10 already asks for.

## Desktop round
- **A new round file** for the desktop round of this version (transport `desktop`), rows K1 to K9 in the
  compilation's order, with its assertions. K8 is marked optional in its title. K2 and K9 are attest-only.
- Every desktop row states, in its setup, which actions are the owner's (typing in a window, the app's per-session
  controls, answering a card, archiving and restoring) and that the driver never does them.
- The round file's header carries the compilation's section 7 ("never, in any row") in full, and the two tmux/walk
  files gain the items of that list they lack.

## Not rows
- The compilation's section 4 (settled without a host) adds no rows. Of its twelve items: those that are batch B7a's
  own subjects are B7a's tests; the rest are noted for the next version's batches and are not part of this fix.
- One of them is done once by hand in the wrap-up, not by the checker: the previous release's artifact reading
  records the current observer wrote (an old server keeps running on desktop after an update, so this is an
  ordinary state). The maintainer schedules it; nothing to build here.

## Section 36 of the maintainer tools document
- Lists the three round files and their row counts; says which rows are attest-only and why; carries the rule for
  attest questions ("yes" is the correct behaviour; a host fact where both outcomes are acceptable is a note, never a
  row); names what is not driven in any round and is covered by tests instead.
