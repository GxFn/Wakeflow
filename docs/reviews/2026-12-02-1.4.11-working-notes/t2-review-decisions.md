# Batch T2: the maintainer's decisions on the independent review (2026-12-05)

The review is `t2-review.md` in this directory (2 MUST-FIX, 10 SHOULD-FIX, 11 NIT). Every item is decided here.
One principle runs through M1, S1, S2, S3 and S9 and is stated once:

> **A verdict may rest only on what was read.** When the source a row reads is known to be incomplete (hook records
> past the reader's cap or unreadable, usage lines dropped or unreadable, a segment without both ends, a window whose
> sessions cannot be attributed), a verdict that an unread record could change is `not observed`, with the reason.
> Verdicts that no unread record can change stay: `atLeast n` already satisfied is passed; `exact n` / `atMost n`
> already exceeded is failed; `untouched` with a touch found is failed; an order violation between two records both
> present is failed. Everything else is not observed. Implement it once (one function that takes the count found, the
> comparison and the completeness of the source) and use it at every comparison, not as a guard in three callers.

## MUST-FIX
- **M1 accepted**, in the form of the principle above (not the reviewer's blanket form: a single garbled record must
  not turn a satisfied `atLeast` into not observed). Covers `recordsOf`, `startOf`, `windowFact`, `sessionValue`
  (a value "after the last start" or "last before X" is changeable by an unread record: not observed). Also look at
  whether the kernel reader accepts a bound the checker can pass so that the round's own (newest) records are the
  ones read; if it does, pass it; if it does not, do NOT change `src/` in this batch: say in section 36 that a
  workspace past the cap gives not observed and register it (new register id, section D) for 1.4.12.
  Tests: one failing-then-not-observed case per predicate family (absence, exact, order, value), each with a garbled
  record written into the segment through the file system (this is the one place a hand-made record is the point).
- **M2 accepted.** `untouched` also requires no push for the slot's window in the segment, read from the helper's
  nudge records with the same filter `nudges` uses. Read the helper source before choosing what counts: a record
  that says the helper pushed, or told the Controller it may push (desktop `ready`), is a touch; a record that says
  the helper declined is evidence of no touch and must not count. `window.switched-then-cleared-not-adopted` uses
  `untouched` (or adds `nudges P2 0`). Section 36 says in one sentence that a prompt into an unbound conversation
  is never recorded by the observer, so `prompts` cannot see it and `untouched` reads the helper's records for it.
  Test: the sequence of the review (bound A, switched to B, cleared to C, a nudge record for the window, no prompt
  record) must give FAILED for `untouched`; the hook records go through the real observer.

## SHOULD-FIX
- **S1 accepted.** The typed anchor is searched only in the C slot's sessions and only in
  `[marker, min(marker + 120 s, next marker))`; `from >= until` is not observed ("empty segment").
- **S2 accepted.** A row whose segment has no closing marker is not observed ("no end marker"); `check` does not
  silently use now.
- **S3 accepted**, by the principle (usage completeness feeds the same function).
- **S4 accepted.** Add `sessionStarts {D, T, P1, P2} currentArtifact >= 1` to the update row, after checking the row's
  setup says every window is brought to the new build (a window holding work is restarted in place under batch B7a,
  which is still a start under the current artifact). If the setup does not say it, make the setup say it.
- **S5 accepted as a retitle** ("... carried into the relaunch binding"), with a pointer to row 2 for the mode.
  Scope `replace >= 2` to P1's window if `calls` can be scoped; if it cannot (usage carries no window), say so in the
  row's note rather than add a predicate.
- **S6 accepted.** The setup says to mark the row after W1 is registered.
- **S7 accepted, as a rule rather than a list.** (a) The forced-release receipt goes through the tool in process.
  (b) Every `demand` measure a committed row uses has a test with one passing and one failing case; a measure no
  committed row uses is removed (decision 2 of the first set: nothing is built ahead of a row that needs it).
- **S8 accepted.** Add the resource edge now (the file that holds the edges is `tooling/testing/impacted-tests.ts`;
  it is itself a full-gate trigger, and the stage gate is still ahead). In register entry D18 remove only the
  paragraph about the missing edge and the clause of its schedule that defers the edge; D18's subject (the
  `saved` predicate) stays as it is.
- **S9 accepted.** Without a snapshot, a pod window's sessions are not attributed: not observed.
- **S10 accepted, measure preferred.** Add the measure that ties the escalation to the deliberately wrong step
  (the failed step's recorded classification) if the archive carries it for that step; only if it does not, say in
  the title that the tie is not checked.

## NIT
- Accepted: `after-last-start` restricted to the last start's session; remove `windowFact "ended"` and `calls role`
  (unused); section 36 corrections (retention judged against the newest record or say why now; the `absent` binding
  state; the row count and where the four extra rows come from; the dropped "no refusals" row and why); `minutes`
  really holds minutes or is renamed; `plural` works or goes; one copy of `realpathOrSelf`, `recordAt` and window
  placement shared with the census; the chain walk uncapped with a visited set, as the runtime does since B6;
  failure text names `--candidate` as the round's artifact and labels a driver's "no" as "FAILED (driver)"; the
  way-out row cites what exists.
- **Kept:** `transport "desktop"`. The desktop round of this same version is its consumer; its round file is written
  when that round is prepared.
- **No new row** for "a loosened configuration keeps the older tighter mode" and for the plan's restart sentence:
  the same code path as rows 1-2 with other inputs, covered by unit tests. Section 36 lists both under "not driven
  in the round, covered by tests" so nobody reads the round as covering them. The tmux-restart row may assert the
  other product windows if that costs one line each.

## Rows to add
A separate note (`t2-live-rows.md`, being compiled) lists rows from the whole-branch review's live list and the
line reviews' LIVE items. Add those marked "add" in it, with the existing predicates; a row that cannot be expressed
with them is an attested row, never a new predicate, unless the note says otherwise.

## Checks after the fixes (every one, in this order; all on the Node in `.nvmrc`)
`npm run --silent wf -- verify quick --changed`, the live tests by file, `npm run smoke:artifacts` (the tooling does
not reach the artifacts, but the first round ran it and the rule is to rerun every first-round check),
`npm run --silent wf -- handoff`, `git diff --check`. Run the checker once more for real, read-only, on the tmux test
workspace against the walk of 2026-12-02 and report the rows and that the tree listing is unchanged. No commit.
