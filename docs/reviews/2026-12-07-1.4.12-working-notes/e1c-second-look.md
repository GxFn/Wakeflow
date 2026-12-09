LAND

Second look at 1.4.12 E1c step 3. Tree: new scratch copy, `git archive 95f4f4f5` + `e1c-step3.patch` (`84670313...`), clean; step-1 tree + delta
(`89a18528...`) gives the same bytes. Node 26.13.1. "Ran" = in my copy.

**1. S1 (ran).** Probe on the `pending` route (redo after the quiet time, same window): redo names both steps, the
`needs-review` report records `ts-2` only, Stop, `confirmed`. `ts-1` has `verdict` and `baseline` null; allowed
`["request-another-attempt","escalate"]`; accept refused `verdict` (`verdict:cannot-conclude`, `step-unreported:ts-1`);
a rerun of both is refused `step-scope:ts-2`, of `ts-1` alone commits. Null against undefined
(`src/governance/result/test-step-view.ts:144-148`): with a carried source for `ts-1`, a scope naming it gives
`baseline: null`, a null scope or one of `ts-2` alone the carried source (pure run). Break `? undefined` is caught by
`tests/governance/result/test-step-view.test.ts` (E1b case: the lineage source does not override), so the case is
reachable: a carried step the first attempt records as failed. E1b carry unchanged: `test-step-view` 5/5, `decide`
20/20, `test-step-states-replacement` (chained) 3/3, `-retest`, `-stop`, both contract-replacement files pass.

**2. S3 (ran).** Report 13:01:00, no Stop. At 13:01:10 `pending`, allowed `["escalate"]` as before the batch; accept
and redo refused `target-completion-pending` (the base refused that redo `no-pending-step` + `step-scope`; the brief
asked for this one); a wrong scope adds `step-uncovered`. Boundary: 13:10:59.999 `["escalate"]`, 13:11:00.000 allowed.
A prompt in the landing session at 13:06 moves the start (13:15:59.999 no, 13:16:00 yes). `session-replaced`: allowed
one minute after the report. Clock: inspect and decision each read `readUtcWallClock(context.execution.clock)`; the
decision recomputes at its own instant (digest read after the quiet time, decided 1 s before it: refused; digest read
10 s after the import, decided after the quiet time: committed). The digest never changes (history only, as for
`pending` -> `confirmed`). A replay of the same key, before the quiet time or after a later Stop, is `idempotent`
with the same decision id; the key is resolved before any domain check (`src/governance/demand/demand-append.ts`).
Dependency clean: capabilities may read application, `service.ts` already reads `application/observation`,
`window-judgment.ts` is pure, `check:architecture` passes. Meaning close, not the same: in `stalled` the ten minutes is
one of five conditions and an observed idle screen says the turn is over (`window-judgment.ts:281-290`); here quiet
alone does. It fits because after the import only the callback send and the turn end remain ("Then end your turn ...
do not poll"); but the constant is tentative ("adjust after field measurement") and its comment names only row 8, so
a retune for nudging moves this wait too. The doubt: the observer records no tool events (SessionStart,
UserPromptSubmit, Notification on Claude, Stop, SessionEnd), so a working turn writes nothing - why `stalled` needs
the screen. Working ten minutes past the import takes a departure: a hung send, a long host retry, an agent going on
past the import, or a wait on the user. The last writes a Notification, read here only as activity, so ten minutes
later the redo is admitted while that turn is open. Rare in auto mode; cost as in the first review (a queued second
run, one attempt).

**3. S2 (read).** True for the scope: in the redo state exactly `attemptScope`, others `step-scope`, one left out
`step-uncovered`, confirmed and all passed `no-pending-step`. Silent on the wait: before the quiet time the request is
refused `target-completion-pending` (self-describing), and the result side (`allowedDecisions`, status description,
`:56`) says when. Not a fix; optional "once allowedDecisions holds it" (~30 B of 184 left).

**4. Text (read).** True against the tool: `:56` (wait and read again; the redo "once the unit allows it";
`attemptScope` `null` = every contract step), `:174-176`, `:193-197` ("only its new record counts ... never waived",
true by point 1), the inspection Schema status description. No number in a changed line (`:59`'s "ten minutes" is the
callback's). 488 lines. For the maintainer: nothing wakes the Controller when the quiet passes, and the text does not
say whether to wait in the turn or at the next `next`.

**5. N1 (ran).** Walk of 72 rerun judgments (3 conclusions x 2 sufficiencies x 6 check sets x reasons empty or not):
"no `rerun-*` blocker" equals "the record admits it" in all 72; no request admitted at step 1 is refused at step 3.
The record had refused 20 as `relation` and 36 as `schema` (its Schema has `blockingReasons maxItems 0` here). The
members are required and `textList` drops nothing. Only the refusal's name changes.

**6. Beyond the brief (read).** Nothing that changes behavior. Editorial: `:56` joined onto one line (frees N7's line),
"the unit's `attemptScope`" -> "`attemptScope`", header comments, catalog note and digests, `completionQuiet: false` in
three artifact-test views; the old "idle `pending` admits the redo" assertion became the wait, as asked. Nits, no
fix asked: the constant's comment could name its second reader; a trailing attention-needed Notification could count
as not quiet; no level-2 test reads `session-replaced` before the quiet time (break 3).

**What I ran.** Probes (mine, scratch only): four cases (level 2, public tools, observed hook records, one pure) and the N1 walk
against the compiled step-1 tree. Focused, all pass: point 1's files, `completion-redo` 3/3, `completion-after-replace`,
`test-review-rerun-scope`, `-step-coverage`, `service-test-review`, `agent-text-live-guidance`, `agent-text-honesty`,
catalog 5/5. `schema:check` (`262e99a0`), `refusals:check` (211), `check:architecture`, `tsc -b`: pass. Breaks, each
restored with `cmp`: (1) `? undefined`: `test-step-view` 1 fail; (2) `>` for `>=`: `decide` 1, `completion-redo` 1;
(3) wait also in `session-replaced`: `decide` 2, no level-2 test; (4) service always quiet: `completion-redo` 1. The
tree then equals a fresh base + patch (`diff -r`).

**What I could not check.** No live host: whether a window waiting on a permission prompt in auto mode writes a Notification, how long a turn
really runs after its import, the host queueing the redo prompt (read only). No gate, rebuild, smoke or chain.
