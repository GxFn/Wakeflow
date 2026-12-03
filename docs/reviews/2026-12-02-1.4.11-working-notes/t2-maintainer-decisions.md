# T2: the maintainer's decisions on the design note (2026-12-03)

These amend `t2-design-note.md`. Where they differ from the note, these win.

1. **Build phase 1 only** (assertions over records, the driver's attestations, markers, comparison of two
   receipts). The `saved` predicate over tool results the driver stores is NOT built in 1.4.11; a row that needs
   it reports "not observed: needs a saved tool result, not supported in this version" for that assertion and
   still judges its record part. Register `saved` for 1.4.12.
2. **Scope the predicates by the rounds that will actually be run.** Implement the predicates the 1.4.11 tmux
   round and the real-environment walk need (the note's appendix round file and its walk rows). A predicate used
   only by rows of past rounds (1.4.10) is left out, and the note's table says which rows that leaves
   unexpressed. Do not build a predicate without a row in the committed round file that uses it and a test
   that shows it failing.
3. **The round file for the 1.4.11 tmux round is part of the batch**, written from the plan's section 6 as it now
   stands (the rows for session values follow `b2-maintainer-decisions.md`: the second relaunch with no turn
   between; a configuration looser than the session's mode; `plan` not kept; a window nobody changed following
   two effort configuration changes), plus the walk rows. The row for the way out of a wrong test step is added
   by the batch that builds the way out, not here.
4. **Markers are written outside the workspace**, as the note says, and their format is fixed in this batch even
   if anything else is cut.
5. **Assertions are about what happened, never about what a session said.** A row whose pass depends on a
   sentence stays "attested by the driver" and is never counted as passed. An assertion that a user's choice was
   kept must also assert that the value differs from the configured one.
6. **No MCP tool is called by the checker** (not even status or verify), and a test proves the workspace tree is
   unchanged by `mark` and `check`.
7. Register for 1.4.12, as findings of this note: the judgment an inspect returned (condition and action) and the
   window it was about are recorded nowhere, and neither is the `next` a tool result showed — so "did the
   Controller act as the judgment said" cannot be answered from records.
