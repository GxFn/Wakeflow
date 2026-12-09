# E1c design: the completion record that cannot arrive (1.4.12, step 1)

Base `95f4f4f5` (`dev/1.4.12`), read in place. Run: one level-0 probe of today's admission (scratch copy from
`git archive`, Node 26.13.1) and counts over the hook records of disposable test workspaces. No tracked file changed.

## 1. What the completion record is for

- **Origin and timing.** ADR-0009 adjustment one (`docs/decisions/0009-execution-endpoint-and-host-effect-handshake.md:81`):
  Stop or turn-complete proves the target window really completed a turn, so readback rests on the host's word; the same
  paragraph names SessionEnd as the evidence of absence on close (table row `:56`). Gate log §13.87 D2
  (`docs/progress/consolidation-gate-log.md:2696`, ruled `:2703`) reads it at review, not at import, because the target
  imports inside the turn the record ends; accept needs it (`:2687`, `:2689`; card 7 `07-results-and-review.md:150-151`).
- **Readers: only accept.** Blockers at `src/capabilities/result-review/decide.ts:517` (implementation) and `:748` (test).
  The stored relation refuses an accept without it at creation and at every decode
  (`src/governance/review/controller-implementation-review-decision.ts:248-249`, asserted `:382`;
  `controller-test-review-decision.ts:243-244`, `:361`; Schema if/then
  `controller-implementation-review-decision.schema.json:280-282`). The decision stores the confirming record or null
  (`service.ts:2110-2117`, `:2327-2334`); the only other reader is the lab (`tooling/lab/workflow-target.ts:218`).
- **What it proves.** That the session that reported stopped acting after the report, not that the report is final: an
  agent that keeps working after its import still ends with a Stop and is accepted, and an interrupted or failed turn
  writes no Stop at all (`src/entrypoints/wakeflow-hook-observer.ts:73-75`). The shipped sentence says the same
  (`assets/agent-text/skills/wakeflow-controller/references/review-and-completion.md:128-129`).
- **Accepted without it.** *Implementation:* the reporting session may still change the checkout; the accept binds the
  reported commits (ADR-0031 decision 3, `docs/decisions/0031-defense-retention-rule.md:29`) and the test target's
  baselines come from them, so a late change lands under an accepted target with no record of it. *Test:* the session
  may still run steps or change the environment the passes describe, and the last test accept lets the Demand complete.
- **Same reason for both work types** (they differ only in what a late action damages), so the exit must prove the same
  for both: the reporting session stopped, or the window's current session did the work again under its own record.
  For tests the record covers only the last result's session: carried passes rest on a `request-another-attempt`
  result, which needs no completion (`decide.ts:605-628`).

## 2. The state table (today)

Statuses: **P-idle** = `pending` and the read-set session is idle (its turn was cut after the import, with or without a
`/clear` and an adopt). **R-land** = `session-replaced` on the landing branch (the window runs a session off the chain).
**R-fb** = the fallback; *true* when the window really was replaced, *false* when an adopt after `/clear` minted a new
binding (`src/capabilities/endpoint/service.ts:1544`) or the same session was registered again. Escalations: while this
target's is unanswered the allowed set is empty (`service.ts:1494-1496`); another target's waiting escalation removes only
`escalate` (N2, `:1497-1500`); an answer changes the test sets in nothing (`resumed` only makes `environment` failures
rerunnable, `decide.ts:619`). Measured with the real decide functions (probe output below the table).

| # | Work type | Status | Budget | Admitted: no escalation / answered | Where the line ends |
| --- | --- | --- | --- | --- | --- |
| 1 | impl | P-idle | below brake | rework, blocked, escalate / same | a rework works, but the text says wait (`review-and-completion.md:56-57`): **nowhere as guided** |
| 2 | impl | P-idle | at brake | blocked, escalate / rework, blocked, escalate | as 1, after a question: **nowhere as guided** |
| 3 | impl | R-land, R-fb true | below brake | rework, blocked, escalate / same | rework, its own completion, accept: costs one rework |
| 4 | impl | R-land, R-fb true | at brake | blocked, escalate / rework, blocked, escalate | a question, then a rework |
| 5 | impl | R-fb false | either | as 3 or 4 | as 3 or 4; the rework is not needed |
| 6 | test, all passed | P-idle | below or at capacity | escalate / escalate | **nowhere**: cancel only |
| 7 | test, all passed | R-land, R-fb true or false | below or at capacity | escalate / escalate | **nowhere**: cancel only |
| 8 | test, a failed or undecided step | any | - | its routes, as the steps allow | ends: only accept waits for the record |

Probe output. *Test, every step passed* (both statuses, below and at capacity, resumed or not): allowed `["escalate"]`;
a rerun of every step is refused `no-pending-step` plus `step-scope:<id>` per step (plus `attempt-capacity:3` at
capacity); accept refused `target-completion-pending`; blocked refused `blocked-basis`. *Implementation* at the brake,
unanswered: `["blocked","escalate"]`, rework refused `rework-brake:2`; answered: `["rework","blocked","escalate"]`.
`deriveTargetCompletion` given only a later session-end returns `session-replaced`: today it ignores the record.

## 3. What the hosts write when a window goes away

Hook records under `.wakeflow-local/runtime/hosts/<host>/observations/hooks/` (`src/kernel/layout.ts:198`); fields read:
`event`, `endReason`, `startSource`, `hostProcessId`, `promptPermitIds`, `artifactVersion`, `cwd`, `recordedAt`
(`sessionId` for grouping only). Transport labels are from the maintainer's notes. "Executor session" (a heuristic):
received a permit-carrying prompt, `cwd` other than the workspace root.

| | tmux workspace | desktop workspace |
| --- | --- | --- |
| records / sessions / span | 1,444 / 147 / 2026-11-15 to 12-08 | 306 / 27 / 2026-11-16 to 12-07 |
| session-end by `endReason` | other 119, clear 14, prompt_input_exit 11, resume 4, none 138 | other 11, clear 3, none 31 |
| "none" | all from observers 1.3.0-1.4.6; every end from 1.4.7 on has a reason | all from 1.3.0-1.4.3 |
| sessions started without any end record | 43, none with a prompt record | 5, none with a prompt record |
| non-clear end, then the same session started again | other 70 of 119; prompt_input_exit 3 of 11; resume 3 of 4 | other 6 of 11 |
| end followed by a prompt or Stop before a new start | 0 of 286 | 0 of 45 |
| executor sessions / with an end record | 21 / 21 | 7 / 7 |
| last turn has a turn end before that end | 17 | 6 |
| last turn lacks one: reason of the end that follows | other 2, resume 1, clear 1 | clear 1 |
| executor permit turns: turn end / next prompt first / end first | 37 / 10 / 10 (clear 6, other 2, resume 2) | 18 / 2 / 1 (clear) |

**Reading.** The nine other workspaces (ten record directories: six Claude Code, four Codex) have observers up to 1.4.0,
no end reasons and no permit ids. Every observed cut of an executor's last turn was followed by that session's end record (5 of 5: 3 not a
clear, 2 a clear), and no end record was ever followed by further turns before a new start. A non-clear end is often
followed by a restore of the same session (76 of 134 in the tmux workspace), so the record proves the running turn is
over, not that the session is gone for good. Sessions that vanish without an end record exist (43 and 5), none with a
recorded prompt. **The records cannot answer** whether a cut turn had already imported (tool calls are not recorded),
which action produced `other`, or whether a desktop archive writes an end record at all. **A live row must show**: a
target imports, then before its turn ends the window is (a) closed on tmux, (b) closed and (c) archived on desktop,
(d) interrupted and `/clear`ed; the end record, its reason and its time against the import; then (e) a whole-server
kill, where no record is expected; and whether a restored desktop session continues the cut turn by itself.

## 4. Candidates

**A. The session's own end record as a third completion event.** Evidence: the first `session-end` after the report from
a session Wakeflow already reads, the landing session and its clear chain
(`src/application/observation/target-completion-sessions.ts:39-60`); `sessionRecords` (`service.ts:388-409`) already
loads every event since the report. *Include the clear*: it proves the reporting turn is over just as well; the release
gate's distinction (a clear ends the session, not the window) concerns the window, not the turn, and excluding it leaves
lines 1 and 6 after a `/clear` open. *Stored rule*: `targetCompletion.event` gains `session-end` in both decision Schemas
(`controller-implementation-review-decision.schema.json:161`, `controller-test-review-decision.schema.json:167`),
`ControllerReviewTargetCompletionEvent` (`src/governance/review/controller-review-decision-contract.ts:132`) and the
inspection result (`wakeflow-target-result-review-inspection-result.schema.json:2522`, `:2638`). *1.4.11 reader*: fails
Schema validation on such a decision, so that Demand does not load (forward-only); existing records and digests do not
change. *Controller sees*: `confirmed` with event `session-end`, accept allowed; only `:128` needs correcting. *User*:
not asked; the cost is the stored change. *Closes* line 1, line 6 after a clear, and lines 3, 4, 7 when the landing
session wrote an end; *leaves* P-idle without a clear, a vanished session, and R-fb.

**B. The user's answer admits an accept without a completion record.** Evidence: the recorded answer
(`lifecycle.decision-recorded`). Stored rules: the two relations and the Schema if/then above, plus a marker of what was
asked (Wakeflow-fixed options as for `harness-defect`, or a new escalation class), or any answered escalation would lift
the rule. A 1.4.11 reader refuses the decision (`relation`). One question per occurrence, about a session the user may
not have watched, when the host may already hold the record. Closes every line, capacity and brake included, but weakens
the evidence behind accept.

**C. The window's current session does the work again.** Evidence: the new delivery's own landing and completion.
*Implementation*: the rework, which exists. *Test*: `request-another-attempt` with scope exactly the steps the attempt
ran (`attemptScope`, or every step when null), admitted when every step is a valid pass and completion is not
`confirmed`; it replaces `no-pending-step` and `step-scope` in that state only (`decide.ts:612`, `:634-647`), a second
case beside E1b's exact failed-and-undecided rule
(`docs/reviews/2026-12-07-1.4.12-working-notes/e1-step-states-decisions.md:24-35`); the test pinning that rule
(`tests/capabilities/result-review/decide.test.ts:902-927`) stays, a case is added. *Stored rules: none.* The record
relation (`controller-test-review-decision.ts:249-253`) is met honestly with evidence `insufficient` and one
`inconclusive` check naming the missing record; the attempt keeps ordinal at most `maxAttempts`
(`src/governance/testing/test-execution-attempt.ts:214`, `:255`); neither the aggregate
(`demand-aggregate-state-delivery.ts:236-251`) nor the stream audit (`demand-event-sourcing-repository.ts:245-280`)
ties the scope to failures; a 1.4.11 reader reads it (by reading). *Controller sees* `allowedDecisions` and
`attemptScope`, one clause of text for the relation. *User*: asked only at the brake (the existing question). Costs a
rework or a full rerun and uses one up. *Closes* lines 1-7 below capacity; *leaves* the test line at capacity (cancel
only); line 5 still pays.

**D. Wakeflow's own judgment that the session is gone** only looks general. After an import the claim is released at
commit (`service.ts:1235-1236`), so a later replace never passes the release gate; `decideReplace`
(`src/capabilities/endpoint/decide.ts:316-334`) admits on the binding CAS, no claim and the new session's start record,
and states nothing about the old session. The only such judgment, `holderGone` (`:264-266`), is derived from the
holder's non-clear end record, so D is A narrowed (no clear, no `/resume` swap); no work type has less at stake.

**E (found). Push the idle session**: extend the "let it continue" row past the import so the landing or chain session
ends a turn of its own. No stored change; closes P-idle without a redo. But window facts are read per claim and there is
no claim after the import (open-items H40, `docs/references/open-items.md:1222`): a new fact path, a dimension in the
742,272-state enumeration, and a host check first (ADR-0035 §14). Execution group; a candidate after 1.5.0.

**F (found). Repair the fallback's false positive.** The envelope stores only `bindingId` and `bindingDigest`
(`src/governance/delivery/delivery-envelope.ts:509-514`): the delivery's session is not recoverable. Rare; register it.

**One exit for every line is impossible without the user's word**: at the attempt capacity the contract's own budget (a
stored rule set by the user's contract) forbids another run, and when the host wrote no end record no other record
exists. The smallest set is A plus C; it leaves one line ending at cancel, a test passed on its last attempt whose
session vanished without a record, the class of E1b decision 6 (`e1-step-states-decisions.md:42-43`).

## 5. Recommendation: A (clear included) plus C

**The rule.** A target has finished when a session Wakeflow already reads for it (the landing session and its clear
chain) records a turn end or a session end after the report; the first such record is what the accept stores. When none
has come, idle or replaced, the way on is the same for both work types: the window's current session does the work
again (a rework for an implementation target, a rerun of exactly the attempt's steps for an all-passed test result),
each confirmed by its own record. One rule in two halves (what counts, and the single way on), neither per line. No new
event type, hook event, tool, timer or persisted state.

**Stored-contract change (one value).** `targetCompletion.event` in both decision records gains `"session-end"` (the
Schema lines above, the contract type at `:132`), widened in place as 1.4.8 added `waitingOn` and `delegatedItems`
without an event version (`controller-implementation-review-decision.schema.json:7`); old digests do not move. Such a
history cannot be opened by 1.4.11, as with E1a's in-flight prepares (`consolidation-gate-log.md:8326`). If ADR-0030's
versioning is preferred: new decision documents, `review.target-result-decided` v2 with an identity upcast, one more
change to the compatibility digest.

**Sizes (estimates).** Hand-written src about 40 lines in 3 files (`decide.ts` about 8 for the completion filter and
type and about 25 for the rerun branch and an `attemptStepIds` member; `service.ts` about 4; the contract type 1).
Schemas: 3 files, about 6 lines, plus regenerated contracts. Text: `review-and-completion.md`, 2 lines rewritten, count
stays 489 of 490 - `:57` (for `pending` with an idle window, or `session-replaced`: rework; or, for an all-passed test
result, `request-another-attempt` naming every step of `attemptScope`, evidence `insufficient`, an `inconclusive` check
naming the missing record) and `:128` ("whose session was never seen to stop after reporting"); the inspection Schema
description (`:2621`). Tests about 300 lines in 5 files.

**Tests that would pin it.** Level 0 `decide.test.ts`: a later end confirms with event `session-end`, a clear end
confirms, an end before the report does not, the earlier of a Stop and an end wins (breaks if the filter is dropped or
earlier records count); all passed and not confirmed admits exactly the work set, a subset is refused
`step-uncovered:<id>`, an extra step `step-scope:<id>`, at capacity `attempt-capacity`, once confirmed `no-pending-step`
as today, failed results unchanged (breaks if passed steps are admitted after a confirmation or a partial scope is).
Level 0, both governance decision tests: an accept carrying `session-end` parses and round-trips its digest; an unknown
value is still a `schema` refusal. Level 2 `completion-after-replace.test.ts` (records via `writeObservedHookRecord`):
(a) imported, no Stop, an end `other`, window replaced: `confirmed`, the accept stores the end record; (b) cut,
`/clear`, adopt: `confirmed`; (c) no end record: `session-replaced` and a rework. Level 2, a new file: all passed, no
end record: rerun, prepare, "run only" naming the work set, reimport, Stop, accept; at capacity `["escalate"]`.

**Stays registered.** The test line at capacity with no end record (cancel; build B only if it ever occurs, ADR-0031
decision 1); R-fb false costs a redo (F); a host-caused rework counts toward the brake; P-idle without a clear costs a
redo (E, after 1.5.0); two processes on one session id would expose a Stop equally, never observed (0 of 331 ends).
**The live round must show** section 3's rows (a) to (e), the inspection showing `confirmed` with `session-end` and the
accept on (a) to (d), and one test rerun after a replace with no end record.

**Strongest objection.** "A session end is a cut, not a finish; the record exists so that work whose turn never finished
is not accepted." The Stop never proved the report was final; it proves the reporting session stopped acting, and an end
record proves that more strongly: the process is gone. On both transports a restored session does not resume a cut turn
by itself (ADR-0035 §16, `docs/decisions/0035-layers-and-responsibilities.md:85`, `:88`; the desktop half is owed in the
live row). Whether the report is complete is judged from the report, the checks and the evidence, as today; a cut before
the work was done shows there as `needs-review`, `blocked` or a failed check. If the user declines the stored change, C
alone stands and every case A would have confirmed costs a redo.

## 6. The question for the user

"Sometimes a product or Test window reports its result, and then its conversation ends before Wakeflow sees it finish
its turn: the window is closed, cleared, or switched to another conversation. The host still writes a record that the
conversation ended. What should count as finished?

- **(a)** That record counts as finished; the result can be accepted as it is. A Demand with such an accept can no longer
  be opened by version 1.4.11 or earlier.
- **(b)** It never counts: the window's current conversation does the work again (rework, or the test run again).
- **(c)** You are asked each time whether to accept the result as it is. Same 1.4.11 limit as (a).

**Recommended: (a)**, with (b) as the way on when the host wrote no such record. Under (a) and (b) alike, one case can
only be cancelled: a test that passed on its last allowed attempt and whose conversation disappeared without any record.
It has not happened yet and stays registered."

## Not checked

No live session: host data from test workspaces only, transport per workspace from the maintainer's notes, executor
sessions by heuristic, and whether any cut turn held an import is unknown. What desktop archive, a tmux pane kill and a
server kill each write (`other` not decomposed); whether a restored desktop session continues a cut turn. What 1.4.11
makes of either history: by reading, not run. Nothing of the design was built (the probe ran today's decide functions
only); sizes are estimates; the versioned alternative was not sized.
