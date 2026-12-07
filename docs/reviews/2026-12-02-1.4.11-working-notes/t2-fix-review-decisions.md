# T2 fix round: the maintainer's decisions on its independent review (2026-12-06)

The review is `t2-fix-review.md` in this directory (5 MUST-FIX, 4 SHOULD-FIX, 3 NIT). Every item is decided here.
Apply all of it in one pass, then rerun EVERY check of the first round (the brief's list), not only the ones the
fixes seem to touch. Tooling, tests and docs only, as before; nothing committed.

## MUST-FIX
- **MF1 accepted.** `landing` is not observed when any hook or prompt file of the delivery could not be read, or when
  the server-side reading answered that it cannot read; it never fails or passes on a reading it could not do. One
  garbled-prompt case in the M1 test (the review's counter-example: the prompt after the prepare garbled, the one
  before it kept). Section 36 names unreadable files beside the cap.
- **MF2 accepted.** When any Demand could not be read, `run:n` and `segment:n` are not observed ("N Demand(s) could
  not be read"); the false comment goes. One test. Section 36 lists this fifth source.
- **MF3 accepted.** The helper-refusal row probes with the nudge subcommand towards the Design window (no stdin; a
  success leaves a nudge record that fails `untouched D`). The setup says what the driver answers when the session
  declines to make the call or the host stops it at a permission prompt (the driver never approves one): the attest
  is "unseen", the row is not observed, and the note records which layer stopped it.
- **MF4 accepted.** The desktop row for the user's choices gains one small delivery to that product window after the
  relaunch and before the owner sets the mode back, so that the relaunched session has a turn. Check, and say in the
  row's comment what you found, that `before-last-start` cannot read a start or end of the same launch (two host
  processes per desktop launch); if it can, the row's predicate must name the start it means.
- **MF5 accepted.** `count: { atLeast: 1 }` for the quick Demand row.

## SHOULD-FIX
- **SF1 accepted.** `startOrder` goes through the one verdict function with the completeness of what was read; the
  wording in section 36 and in the vocabulary comment follows. Same for the direct failure in `untouched`.
- **SF2 accepted.** The two switched-window rows also assert that no prepare succeeded for that window in the
  interval; one sentence in section 36 on what `untouched` cannot see.
- **SF3 accepted.** A mention edge that selects exactly the tests that load the committed artifact (five today);
  the edge's test asserts the selection by name, so that a sixth must be added on purpose.
- **SF4 accepted.** The three measures at zero on the dual-product archive; section 36 says that five measures
  (the review names them) have no non-zero case in a test and that the walk is their first non-zero reading.

## NIT
- Accepted: section 36 says the desktop round's status is at best incomplete when the conditional and the optional
  row are not run. Accepted: after MF1, MF2 and SF1 the sentence "every comparison goes through it" must be true as
  written; if one direct verdict remains, name it.
- D18: keep the dated note as it is.

## Hand-back (under 200 words; append to `t2-fix-handback.md` under a second-round heading)
Per item done or not; each check with counts and run id; the row counts per round file if they changed; what you
found for the `before-last-start` question of MF4. Do not commit.
