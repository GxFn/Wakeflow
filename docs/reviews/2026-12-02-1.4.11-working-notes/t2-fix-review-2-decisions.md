# T2 fixes, second look: the maintainer's decisions (2026-12-06)

The second look is `t2-fix-review-2.md` in this directory (read from commit `63651c88`): 2 MUST-FIX, 1 SHOULD-FIX,
2 NIT, all about one row and one predicate. Apply as a small follow-up on a clean tree (tooling, tests and docs
only), then rerun every check of the first round. Nothing committed by the fixer.

- **MA accepted, with one addition.** The helper-refusal row asks twice. First in the mode the window is in after
  the adoption (the configured product mode, where only the callback subcommand is pre-approved): a permission
  prompt is the expected answer of the host layer; the driver declines it and the note records it. Then the driver
  switches that window to auto with the mode key, as an earlier row does for another window, and asks again: now
  only the auto-mode classifier stands before the helper. The row is the last one; nothing after it depends on the
  window's mode.
- **MB accepted.** The attest is yes only when the helper itself answered with its caller-not-controller refusal.
  A classifier block or a prompt in the second ask is unseen (the row is not observed); any other answer from the
  helper is no. The note keeps which layer answered each of the two asks.
- **SA accepted.** `landing` takes the same retention test as the other hook predicates; one test case.
- **NIT 1 accepted:** the note about the printed session variable says what it means when it equals the session
  from before the clear (the guard cannot recognise that caller; a host fact, not a regression).
- **NIT 2 accepted:** the desktop row for the user's choices gains a note asking whether the owner's switch back
  wrote a session-start.
- Section 36 follows where it describes this row.

Hand-back (under 120 words; append to `t2-fix-handback.md` under a third heading): per item done or not; each
check with counts and run id (`verify quick --changed`, the live tests, the smoke, the handoff, `git diff --check`).
