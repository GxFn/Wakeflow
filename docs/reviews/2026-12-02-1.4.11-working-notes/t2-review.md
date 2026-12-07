# Independent review of 1.4.11 batch T2, commit c4b226f5 (`wf live mark` / `wf live check`)

Reviewer did not write the batch. Read: whole diff, t2-maintainer-decisions, t2-design-note, plan §6/§11/§12, b2-maintainer-decisions,
the committed review checklist, and the runtime the checker leans on (hook observer, cleared-session links, session facts,
hook reader, endpoint receipts, helper nudge writer). Counts: 2 MUST-FIX, 10 SHOULD-FIX, 11 NIT.

## MUST-FIX
**M1 Absence assertions pass when the hook records were not read completely.** `round-facts.ts:184-201` computes
`recordsComplete` (reader past its 16,384 cap, or `unreadable > 0`). It reaches only the receipt header (`round-check.ts:238-242`,
`round-report-text.ts:51`). `recordsOf` (`round-predicates.ts:105-107`), `startOf` (:354) and `windowFact` never look at it. The kernel
says absence is not evidence when `complete` is false. It also keeps the *earliest* `limit` records by file name, and file names start
with the instant (`hook-observations.ts:675-677`, `:1331-1371`), so the newest records, which are the round's, are the ones dropped.
Sequence: a garbled prompt record in P2's segment, or more than 16,384 records in retention → `untouched P2`, `prompts … count 0`,
`sessionStarts W1 count 0` and `startOrder before` all report passed. Header says "incomplete", rows say PASSED.
Fix: in `recordsOf`, `startOf` and `windowFact`, return not observed ("hook records not read completely") when `!facts.recordsComplete`.
**M2 `untouched` and `prompts` cannot see anything pushed into a switched window, so a switched row can pass wrongly (RC-26 shape).**
The observer writes prompts only for bound sessions (`wakeflow-hook-observer.ts:504-525`). The slot's sessions are the bound
session's clear chain (`round-facts.ts:327-349`), which never contains the conversation the user `/resume`d into the pane. The
helper does record a push for the window (`observation-files.mjs:122-134`), but `untouched` (`round-predicates.ts:310-331`) does not
read nudge records. Sequence for `window.switched-then-cleared-not-adopted` (`tmux-1.4.11.ts:239-249`, class 1, no attest): P2 bound
to A; user `/resume`s B, then `/clear` → C. A regression nudges P2 and the phrase lands in unbound C: no prompt record, a nudge record
for P2's window. The `switched` fact is true, the binding is unchanged, `prompts any` counts 0, so the row is **PASSED**. The same blind
spot gives a wrong "untouched: passed" in `window.switched-routed-to-user` and `window.switched-prepare-refused`. The second of these
then reaches ATTESTED, which counts toward status `passed`. Fix: `untouched` also requires 0 nudge records for the slot's window in the
segment (same filter as `nudges`, :346-351). In the then-cleared row, replace `prompts any 0` with `untouched` or add `nudges P2 0`.
Say in §36 that prompts into an unbound conversation are never recorded.

## SHOULD-FIX
- **S1 A typed anchor can leave a segment empty or put it in the wrong window.** `typedAnchor` (`round-facts.ts:277-289`) searches 120 s
  after the marker in *every* session, not only the Controller's, and does not stop at the next marker. If `from` ends up past
  `until` (`:309-316`), every count-0 or untouched assertion passes on an empty set. Fix: search only `[at, min(at+120 s, next marker))`
  in the C slot's sessions, and return not observed when `from >= until`.
- **S2 The last row's segment runs until now when there is no end marker** (`round-facts.ts:312`, `:443`). `atLeast` counts,
  `segment: 1` Demands and the end bindings then come from activity after the round, so a row can pass on later events. Fix: report
  that row as not observed ("no end marker"), or require `--end` before `check`.
- **S3 Usage completeness is ignored** (`round-facts.ts:204`): `dropped`, `unreadableLines` and `fullMonthFiles` from `readUsageFiles`
  are discarded. `register … count: 1` (exact; `tmux-1.4.11.ts:327-334`) can pass with a lost second line. Fix: return not observed
  for exact and `atMost` counts when any of the three is non-zero.
- **S4 The update row is weaker than its setup.** `startOrder before` does not count a slot with no start under the artifact as
  earlier (`round-predicates.ts:381-387`). The row (`tmux-1.4.11.ts:267-290`) therefore passes if the Controller restarts only
  itself and P3. "Until every window runs the new build" is never asserted. Fix: add `sessionStarts {D,T,P1,P2} currentArtifact ≥1`.
- **S5 Row 1's title claims more than its assertions check** (`tmux-1.4.11.ts:29-59`). No record shows the first relaunched
  session's mode: "send nothing" leaves only the binding's carried name. `replace ≥2` counts any window's calls, so the adoption
  is not scoped to P1. Fix: retitle ("…carried into the relaunch binding"), or say in the row that row 2 checks the mode.
- **S6 `window.checkout-missing` fails if the driver follows its setup** (`:308-319`). The setup creates the pod inside the row, so W1
  has a session start in the segment, and its binding is null at the row's start (`created`). Fix: the setup says to mark the row after
  W1 is registered.
- **S7 Fixtures (RC-26) and coverage of measures.** The forced-release receipt is hand-written (`round-check.test.ts:503-510`). The real
  writer can run in process: `register_window_binding operation=release-claim`, as `tests/capabilities/endpoint/service.test.ts:645,712`
  already does. The hand format matches the writer (`service.ts:1713-1727`); go through the tool anyway. Eight `demand` measures have
  no test: steps-citing-returned/other (the evidence-pair construction), test-escalations, replacement-accepted, criteria-without-check,
  test-attempts, test-step-verdicts, nudge/outside-prompts-at-import. My WS9 run gave plausible 6/0 for the evidence pairs.
- **S8 D18: add the edge now rather than registering it.** The tests read the committed artifact, so one entry in `RESOURCE_EDGES`
  (`impacted-tests.ts:67`) is enough: pattern `^plugins/claude-code-wakeflow/lib/`, owners `tooling/live/round-runtime.ts` and
  `tooling/metrics/archive-runtime.ts`. It costs no extra gate, because 1.4.11's stage gate is still ahead.
- **S9 The no-snapshot fallback attributes a pod window to the primary checkout.** `placementOf` (`round-mark.ts:268-281`) returns
  the repository's primary path for a pod window, so `sessionsByRoot` (`round-facts.ts:352-383`) counts the primary product window's
  sessions as W1's. The committed rows mask this today (their binding assertions are not observed without snapshots). Fix: not observed
  for non-primary pods.
- **S10 The way-out row (`walk-1.4.11.ts:56-74`) does not tie the outcome to the deliberately wrong step.** It counts any escalation
  and any contract replacement. Fix: add a measure "failed step classified step-wrong or needs-decision" (archive step records carry
  `failure.classification`), or say in the title that this is not checked.

## NIT
- `sessionValue after-last-start` can take a value from another session in the slot (`round-predicates.ts:191-195`): restrict it to
  `lastStart.sessionId`. Unused options: `windowFact "ended"`, `calls role`, `transport "desktop"` (decision 2).
- §36: `nudges` judges retention against now (`:341`), not the newest hook record; the `absent` binding state is missing; "plan §6,
  19 rows" although four rows come from the s1 review and B6. `round-report-text.ts:61-66`: `minutes` holds seconds; `plural` is a no-op.
- `realpathOrSelf`, `recordAt` and window placement duplicate census helpers; the chain walk is capped at 64 (`round-facts.ts:52`)
  while B6 made the runtime's uncapped. Desktop writes a nudge record on `ready` (not sent, `observation-files.mjs:125`).
- Failure text should say: `--candidate` must be the round's artifact (`startOrder`/`currentArtifact`); "FAILED (driver)" for a "no".
- B2's "a configuration looser than the session's mode (told)" is covered only statically (rows 1–2), not the owner-accepted
  "loosened configuration keeps the older tighter mode". Plan §6's restart sentence has no row. The tmux-restart row asserts only P1.
- The way-out row cites an unwritten "update to decision 3". The dropped "no refusals" row is not noted in §36 or the register.

## The departures
- `startOrder`: accepted. It has a row and a failing test (decision 2), but see S4 for the vacuous `before`.
- `elapsed`, `sharesWith` and prompt-source classes not built: correct under decision 2, since no committed row needs them. §36 names
  the 1.4.10 rows left unexpressed.
- "No refusals" row dropped: acceptable. The round provokes refusals on purpose and `calls` has no any-tool form. Record it (NIT).
- Hand-changed effort row dropped: correct. The second set of B2 decisions removes that stand-in explicitly.
- A driver's "no" fails the row: accepted. It is conservative and never yields a pass, but label it (NIT). The design note had kept
  attestations out of the verdict.
- Nudge and receipt files written by hand: nudge accepted (the helper needs tmux; the format is pinned by the published-helper tests and
  matches `observation-files.mjs:62-75,122-134`). Receipt not accepted, see S7.
- D18 registered, not fixed: should be fixed now, see S8.

## Checklist (committed copy)
- RC-05 yes. `kept` requires value ≠ end configuration and has a failing case (test lines 690-698). `carried` asserts names the server
  writes only when they differ from the configuration (B2). `configured`/`configuredAfterChange` are deliberate echoes.
- RC-10 (in spirit) yes: 11 more artifact modules are loaded by file name after the whole-artifact manifest check
  (`round-runtime.ts:93-124`). Renames surface only at the full gate (S8).
- RC-12 not triggered: no agent text. Analogue checked: judgments are per windowId (bindings, nudges, claims, receipts), except
  `calls` (usage has no window) and the typed anchor (S1).
- RC-17 no: the tests read `plugins/claude-code-wakeflow` by path and no edge selects them (S8). The round definitions are imported, not read.
- RC-18 not triggered (no `src/` change). Tier 0 (knip, architecture) is green.
- RC-22 yes, clean: the metrics files only gained `export`, and cli.ts imports are inserted in order.
- RC-25 yes: §36 and D18/G19 use placeholders and contain no personal content. The handoff private-content item passed. D18 and G19 are new ids.
- RC-26 partly. Hook records go through `runWakeflowHookObserver` (the unbound prompt is asserted not written), bindings through the
  tool, claims through the governance writers, usage through `renderToolUsageLine` with the real month-file name. Two exceptions:
  the receipt is hand-written (S7), and rules read prompts the observer never writes in the switched state (M2).
- RC-02 yes: the receipts directory read skips unknown and bad entries; markers are strict (they are the driver's own file).

## Checks run (Node 26.13.1)
- `wf verify quick --files tests/tooling/live/*.test.ts`: passed, 12/12, inputsUnchanged (`.build/verification/run-eoUBLk`).
  `archive-metrics.load.test.ts` (loadSensitive) was not run locally; the remote gate is green at c4b226f5.
- `wf handoff`: passed on all 11 items (the remote gate is green for dev/1.4.11).
- Checker run read-only on the tmux test workspace with hand markers for one row (`walk.step-evidence-cites-returned-pairs`, 10:36–11:10).
  The run root was in scratch (`node .build/tooling/cli.js` with cwd outside the repo), so nothing was written in the repo or the
  workspace. Result: PASSED, 6 steps citing returned pairs, 0 other; status incomplete (4 rows unmarked); exit 2. A sorted listing of
  path, size and mtime for 6,999 entries was identical before and after. The text and JSON receipts contain no window_, demand_ or
  claim_ id, no UUID and no local path.

## Verified sound
- No MCP tool call; every root opened `durability:"none"`; zero-write runtime readers; `mark`/`check` tree-checked in the test and on
  WS9 (limit: test 1's `judge()`, which covers the landing and windowFact paths, is not tree-compared). The runtime is loaded from the
  artifact after `verifyArtifactAgainstManifest`, Claude Code only. No second parser: the receipt reader matches the writer.
- `relocate` keeps the bindingId (`service.ts:1602-1605`); `criteria - keyedChecks` is exact. Verdicts, exit codes and comparison
  work as documented. Eight §36 claims checked against code; none false.
