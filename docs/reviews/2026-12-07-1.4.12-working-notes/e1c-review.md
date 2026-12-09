MUST-FIX 0 / SHOULD-FIX 3 / NIT 9

# Review: 1.4.12 batch E1c (layers C and A), independent reviewer

Tree: `git archive 95f4f4f5` + `e1c-c-step1.patch` (sha256 `4940d8c8...`) + `e1c-a-step1.patch` (`d44cd2ab...`),
both applied clean; a second tree with layer C alone; a third with the base alone for before/after runs. Node 26.13.1.
"Ran" = I ran it in my scratch copy; "read" = by reading only. Line numbers are in the tree with both layers.

## Findings

**S1 (should-fix; Q11, RC-16) - a redo whose report leaves out a named step is accepted on the unconfirmed pass.**
`src/governance/result/test-step-view.ts:151`. Ran: all passed, no turn end, window replaced; redo naming both steps
(admitted, `session-replaced`); the redo's `needs-review` report records only `ts-2`; the redo session's Stop. The unit
shows `ts-1` with `verdict: null` and `baseline.attemptOrdinal: 1` (the attempt whose completion never came),
`allowedDecisions: ["accept","escalate"]`, and the accept commits (`test-accepted`). The stored decision cites only the
redo's result and the redo session's Stop; where `ts-1`'s pass came from is re-derived at read and recorded nowhere.
This defeats the redo for that step and contradicts `review-and-completion.md:195-196` ("an omitted step is never
waived"). Why it is new: under E1b the work set is the steps that were not a valid pass when the attempt started, so a
named step left out never had an earlier pass to carry; the redo is the first work set that holds valid passes (the
batch rewrote the `testAttemptWorkSet` comment, `:166-170`, to say so). Smallest change, without reopening the carry
rule: in `deriveStepViews`, a step named by the attempt's decision scope (`current.stepIds !== null && inScope`) with no
record in this attempt takes no earlier source. On E1b paths those steps were failed or undecided when the scope was
decided, so nothing changes there; the omitted step becomes undecided and accept is refused. Tried in my copy: the Q11
probe's accept is then refused (`verdict`, allowed `["request-another-attempt","escalate"]`), and `test-step-view`,
`decide`, `completion-redo`, the three `test-step-states-*`, `test-review-rerun-scope`, `-step-coverage`,
`service-test-review`, both contract-replacement files and `mixed-failure-remediation` pass. The wider form
(`inScope` alone) breaks E1b's carry (`decide.test.ts:1241` and the chained-replacement case), because
`current.stepIds` is null on non-rerun attempts whose carried steps are not run. Add one capability case of the probe.
The earlier pass is not "as final as a pass can be" here: the redo was chosen because nothing shows that session
stopped, and a redo that skips the step proves nothing new about it.

**S2 (should-fix; Q6, RC-16) - the third stale statement: the public request Schema still states the old rerun rule.**
`src/contracts/schemas/entrypoints/wakeflow-test-review-decision-request.schema.json:77` (read; the patch does not touch
it): `stepIds` is "exactly the pending steps ... A passed or baselined step is refused (step-scope) ... no pending step
at all is refused (no-pending-step)". In the redo state every named step is a passed or baselined step and is admitted.
This is the tool definition a Controller reads before the reference. Change: one clause ("when every step is a valid
pass and targetCompletion is not confirmed: exactly the attempt's steps, attemptScope"), `schema:build`, and the catalog
budget (RC-03, `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts`). Lesser places in N7.

**S3 (should-fix; Q2) - the redo is admitted while the window is still in its turn, and only the text separates it.**
Ran (`pending`, 10 s after the import, no Stop yet): `allowedDecisions` is `["request-another-attempt","escalate"]`
(before E1c `["escalate"]`); the redo commits; the prepare 10 s later is admitted (new delivery, `attempt: 2 of 3`, no
claim left - the import released it); a second prepare is refused `target-phase`; then the old turn's Stop, the redo
prompt's landing in the same session, its import, Stop, `confirmed`, accept. Read: the tmux helper sends into a working
pane on purpose (`src/hosts/claude-code/assets/tmux.mjs:2049-2055`, "queuing is normal"), and the desktop reference
says a message to a busy session is queued behind its turn (`desktop-flow.md:196-197`, said of the Controller), so
there are no two concurrent runs - the cost is a whole second run
of the attempt's steps and one attempt of the budget, where waiting a minute would have given the old Stop. That moment
is the most common one: the reference itself says a unit read right after the callback shows `pending`. The review
unit carries nothing that tells "in its turn" from "idle", and `:57` does not say how to tell (the only observable is
the window inspect with a fresh liveness: `wait-for-turn` or `busy`). Smallest tool-side change: in `pending` (not
`session-replaced`) refuse the redo with the existing `target-completion-pending` until the read sessions have had no
record for ten minutes after the report - derived at read from the clock, as the callback's `silent` and the window's
`stalled` are (no timer, nothing stored); the walk's idle check then reads after that quiet time. Minimum if text only:
`:57` names how to tell idle (that inspect).

## Nits

- N1 (Q12) `rerun-checks` names the checks half only; the assessment half (and non-empty `blockingReasons`) still get the bare `invalid-request: review-decision at $request/decision` (ran both).
- N2 (Q12) `rerun-checks` appears nowhere in shipped text; like every decide blocker it is not scanned into `refusals.md` (pre-existing); the detail is self-describing - acceptable.
- N3 (Q7) A second process on the reporting session's id (`claude --resume <id>` / `-c` in the repo) that only opens and exits writes a `session-end` with no turn; a Stop needs a turn. Correct the design's "exposes a Stop equally" when registering.
- N4 (Q8) "Cannot be opened by 1.4.11" holds for `audit`/`auditTargetResultHistory` (review, verify); 1.4.11's `load` through a snapshot written after the accept does not decode it (read). Say so in the gate log.
- N5 (Q9) The handback says removing the producibility row cannot fail; it does (ran: "`controller-review-decision-contract.ts` names session-end") - correct the handback/gate log.
- N6 (Q5) `:57` "naming every step of the attempt (`attemptScope`)" does not say that `stepIds: null` means every contract step.
- N7 (Q6) `review-and-completion.md:175-177` "another attempt only for harness defects, flakiness or missing evidence" omits the redo; `decide.ts:616-618` and `wakeflow-test/references/test-execution.md:56` likewise (the latter registered by the implementer).
- N8 No artifact test pins the new waiting paragraph (nor E1a's); a later edit can drop the redo clause silently.
- N9 The Claude case in `completion-after-replace.test.ts` records evidence through the Codex-runtime helper (handback says so); harmless.

## The questions

**1. Admission (ran).** Walk of 183,960 admission views x 7.9 M requests (1-3 steps, seven step kinds, three completion
states, below/at capacity, scope null or strict subset, resumed, flaky history; base vs both layers): `allowedDecisions`
differs only for "every step a valid pass, not confirmed, below capacity" (`["escalate"]` -> plus the rerun), 1,680
views. Blockers differ only there (exact work set admitted; subset `step-uncovered`; extra `step-scope`; at capacity
`attempt-capacity` alone instead of `no-pending-step`+...; confirmed unchanged `no-pending-step`) and by
`rerun-checks` on all-passed checks in every rerun (79,560 combinations decide admitted before and the relation then
refused). No state with a failed or undecided step changes otherwise; E1b's test (`decide.test.ts:904`) stands.

**2. In its turn (ran).** See S3.

**3. Nothing stored (read; ran the record).** Layer C touches the inspection result Schema's description (an output, not
a stored record) and its generated contract, `decide.ts`, one line of `service.ts`, a comment in `test-step-view.ts`,
the reference: no stored Schema, relation, event or digest. The redo record (conclusion `inconclusive`, evidence
`insufficient`, one `inconclusive` check naming the missing record) commits and is honest. All-passed checks get
`precondition-failed: rerun-checks` with `details.blocker` `rerun-checks:no-failed-or-inconclusive` (ran);
`refusals:check` passes unchanged at 211 reasons (ran) - see N1, N2.

**4. The walk (ran `completion-redo.test.ts`, read its steps).** Decision, prepare (`- attempt: 3 of 3`, `- run only:
ts-2 (`), landing in the replacement session, reimport, its Stop, `confirmed`, accept. No delivery file changed. The
loop is bounded by the contract's `maxAttempts` (at most 10): each redo uses an attempt, then only `escalate`. A
host-caused redo spends the attempt budget the user later meets as `attempt-capacity` (and a host-caused rework the
brake); nothing asks the user before that.

**5. What the Controller reads (ran).** `reviewUnit.allowedDecisions` holds `request-another-attempt`, and
`reviewUnit.attemptScope.stepIds` (null = every `testSteps[].stepId`) the steps; both present in `pending` and in
`session-replaced` (Q2 and Q11 probes, the walk). See N6.

**6. Text (read).** `:57` is right and within budget (488 of 490; `agent-text-honesty.test.ts` passes); "has no
decision yet that goes on" is gone; `:128-129` (A) and `:193-201` (C) read correctly. Third stale statement: S2; more in
N7. Source comments in `src/governance` saying "只跑失败子集" were already loose before E1c.

**7. Does a session end promise what a turn end does (read; the pure rule ran in the batch's tests).** What an accept
relies on: the reporting session stopped acting after the report, so no later import or change from it. Clear end: the
turn must be over before `/clear`; the next chain session is a new conversation - same as a Stop (after which the user
can also type). Ended then resumed: a restored session does not continue the cut turn by itself (ADR-0035 §16; desktop
owed to the live row) - same as a Stop. End before the import's own records: `reportedAt` is taken before the commit
(`service.ts` import path), so an end between them confirms a result whose import tail (claim release, commit evidence)
may be cut; that surfaces as H42 or `commits-unobserved`, and a Stop has it too on an MCP crash. Two sessions read: each
end is that session's own; an earlier chain session's end precedes the report and is filtered. The one weaker case
found is N3; a lagged Codex session end (observer note, `wakeflow-hook-observer.ts:73-75`) is not verified.

**8. The stored value (read; break ran).** `session-end` is in both decision Schemas, the contract type, the inspection
result (two enums) and, through `$ref`, the decided-event data contract; nothing else widened (`turn-complete` grep).
Tests that hold old bytes: both governance decision tests (`PRE_1_4_8` digests), the golden replay, the byte pins. Break
(mine): `stop` dropped from the test-decision enum, `schema:build`: golden replay fails `stream at $commits/22`, byte
pins 4, the test-decision test 5; restored, regenerated contracts byte-identical, `schema:check` digest `6f80d01d`.
1.4.11 (`git show f0061f52`): enum `["stop","turn-complete"]`, the event codec refuses, replay stops with
`stream at $commits/<n>` - the failure my break produced; see N4. An unknown value stays `schema` (governance tests).

**9. The hook record (read; ran the table).** Row `wakeflow-hook-record-producibility.test.ts:290`, bound and unbound.
The observer writes session ends for every matching workspace, bound or not (`wakeflow-hook-observer.ts:511-537`), so
the read sessions (landing session, bound then or unbound after a replace; chain sessions before the adopt) are
covered; the tests write through `writeObservedHookRecord` and the real observer. Unreachable where no end is written: a
host or server kill (SIGKILL, tmux kill-server, crash), a hook killed by the host's time budget (Claude 1.5 s, Codex
3 s), a cwd outside every declared workspace at exit, and wherever the host does not fire SessionEnd (desktop archive
unknown) - those fall to layer C.

**10. Layering (ran).** Layer C alone: `decide`, `completion-redo`, `completion-after-replace`, `test-review-rerun-scope`,
`agent-text-live-guidance`, `agent-text-honesty` pass; `schema:check` `6a66e63a`, `refusals:check` pass; no session end
anywhere in its text, Schema or tests. Layer A touches C's lines only in the Schema status description ("or session
end", as its brief allows) and the `decide.test.ts` header comment.

## Checklist (`docs/standards/review-checklist.md`, base copy)

RC-01 yes: enum value in stored decision Schemas; a 1.4.11 reader fails the whole Demand read, accepted by the ruling
(Q8, N4). RC-02 no. RC-03 no (request Schemas and tool texts unchanged; S2's fix triggers it). RC-04 yes: old reference
says escalate - still admitted, harmless. RC-05 yes: `session-end` is the host's record; Wakeflow's own restarts run
only on idle windows. RC-06-RC-10 no. RC-11 no (no host claim added to shipped text). RC-12/13 no. RC-14 no (only
fixture shape in `agent-text-live-guidance`). RC-15 no (host-neutral text). RC-16 yes: S2, N7. RC-17 no. RC-18 yes:
complexity allowlist, catalog and tool-description tests pass (ran). RC-19 no comments between arguments. RC-20 no.
RC-21 yes at landing: `plugins/` is outside both patches - a `build:` commit must follow. RC-22 no. RC-26 yes: new read
of `session-end`; (a) checked as in Q9; (b)-(e) not triggered. RC-27 yes: I reran the focused set myself on the final
bytes, not the smoke. RC-23/24 no. RC-25: no personal content in the patches' comments or text.

## Where it meets batch E2a

`review-and-completion.md` (E1c hunks at 57, 128-129, 193-201; 488 lines - E2a may add at most two before the 490 test
fails), the inspection-result Schema and its generated contract (E1c changes descriptions and two enums: `schema:build`
after combining if E2a edits it), the refusal reference (E1c does not change it). E2a's step patches on disk touch none
of E1c's files.

## What I ran

Probes (my own, scratch only): Q2 and Q11 (level 2, public tools, observed hook records), Q12 assessment half, the
admission walk (base vs both layers). Focused tests, both layers: `decide`, `completion-redo`,
`completion-after-replace`, both governance decision tests, `wakeflow-hook-record-producibility`,
`agent-text-live-guidance`, golden replay, byte pins, the other 19 `tests/capabilities/result-review` files,
`target-completion-sessions`, `agent-text-claims-and-choices`, `agent-text-honesty`, complexity allowlist, catalog and
tool descriptions - all pass. `schema:check`, `refusals:check`, `check:architecture`, `helpers:check`, Biome lint and
format on the changed files, `tsc -b` - pass. Breaks (mine, each restored and `cmp`-checked): redo ignores the attempt's
scope (decide 1 fail, walk fails `step-uncovered`); redo also after `confirmed` (decide 5 fail; the walks pass); only
`failed` checks count (decide 1, walk, `test-review-rerun-scope` fail); completion records unsorted (decide 2 fail,
level 2 none); confirmed event always `stop` (decide 1, `completion-after-replace` 2 fail); `stop` out of the stored
enum (Q8); the producibility row removed (fails). No rule I broke went unnoticed. Finally the S1 trial (both forms),
then every file restored: the tree equals a fresh `git archive` + both patches (`diff -r`, outside `.build`).

## What I could not check

No live host: whether `--resume`/`-c` reuse the session id and write a session end without a turn (N3), Codex's lagged
session end, what a desktop archive writes, whether a desktop restore continues a cut turn, and how the host queues a
redo prompt behind a running turn (read only). No 1.4.11 run on such a history (read only). No full gate, artifact
rebuild, smoke or scenario chain; the artifact tests read the base's `plugins/`.
