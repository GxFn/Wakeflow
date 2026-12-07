# Batch B7a: the maintainer's decisions on the second review (2026-12-05)

The second review is b7a-review-2.md in this directory (1 MUST-FIX, 5 NIT). Apply all of it in one pass, then rerun
EVERY check of the first round again, not only the ones the fix seems to touch.

- R1 accepted. The Controller skill's sentence becomes: when verify's local-layout gate names a step, preview
  reconcile and apply it as its next says - the user confirms a plan that holds any step outside the maintenance
  reference's short list - then call again. Keep it inside the 2,350-word budget. The pin follows. J6's N7 note
  says the same as its item 2 (the user confirms, then the retirement is applied). The detach-repository test
  asserts that the reconcile preview's next owner is the user for a plan holding retire-stray-window-bindings.
- N-a accepted. Revert every hunk that only re-orders imports: the whole of shared/host-process.mjs, and the
  import-only re-orderings in the two static-materialization files, tmux.mjs and the live-guidance test. Where an
  import was added or removed, keep the order the formatter requires and nothing more. Then helpers:build.
- N-b: the maintainer names the budget step in the gate-log. Nothing for the implementer.
- N-c accepted. One more clear through the real observer in each helper's guard test: a product window cleared
  twice is still refused.
- N-d accepted as it is (no change).
- N-e: the maintainer adds the file at commit. Nothing for the implementer.

Hand-back (under 150 words; append it to b7a-fix-handback.md under a heading for the second round): per item done
or not, each check with its counts, the new Claude Code manifest digest (first 12 hex). Do not commit.
