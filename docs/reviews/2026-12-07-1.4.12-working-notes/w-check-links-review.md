# Review: the live checker's clear chain read as it stood when each link was made

Verdict: accept. Nothing above NIT. Read-only review of the uncommitted diff (`tooling/live/round-facts.ts`,
`tests/tooling/live/round-check.test.ts`); no build, test or `wf` command was run.

## Answers
1. Implements the ruling and fixes the case. `round-facts.ts:214-219` records each session's latest clear start;
   `:241-250` asks the runtime's own `predecessorOf` (`round-runtime.ts:201-205`) over the records with
   `recordedAt <= start`, built lazily and memoised per session; `src/` is untouched. Reported case: the cut at B's
   clear start (Pa, t+1s) holds A's clear end under Pa (t). `predecessorIn` (`cleared-session-link.ts:269-278`) finds
   B's clear start under Pa and one earlier clear end in Pa (A's, strictly earlier), so B -> A. A's later clear end
   under Pc lies after the cut and no longer replaces the Pa end in `latestClearEndBySession` (`:181-187`). The Pc
   successor's cut holds A's Pc end, so it still links to A. `chainedSessions` (`round-facts.ts:408-447`) reaches the
   handle A from B, so B's clear start counts for P1.
2. No wrong addition and no correct drop found. Within the cut the predecessor's latest clear start is the same as in
   the whole set. The candidate clear ends (`< start`) are a superset of the whole-set candidates. The cut's pick is
   therefore the same session or a later one: the clear end just before the start in the same process, which is the
   session the clear really replaced. Whenever the two picks differ, the old one was the wrong one.
   - Repeated clears (A->B->C in Pa; A resumed and cleared again later): every link stays put. The old code lost B and
     everything after it.
   - Same `recordedAt`: `<=` includes ties. `predecessorIn` compares strictly (`:273`), as the runtime does, so a
     same-millisecond pair links in neither version.
   - String cut versus `Date.parse` sort: the cut does not depend on the sort order. The runtime compares the same
     canonical millisecond ISO strings (`:107-115`, `:255`, `:273`). A tie in the sort can only pick between two
     equal `recordedAt` values, so the cut is the same.
   - A chain through a session later bound to another window lands in both slots. That is true of the old code too
     and the diff does not change it; the rounds do not rebind a clear successor into another window.
   - Every link points strictly back in time, so no cycles; the visited sets remain.
3. Predicates (`round-predicates.ts`): `sessionStarts` (:161) and the others built on `slotRecords` (`sessionValue`
   :234, `prompts` :281, `untouched` :385, `startOf`/`startOrder` :468/:478) gain only clear successors that ran in
   the slot's own host process. That is what the rows mean. `prompts` cannot change, because the observer writes no
   prompt of an unbound session. `nudges` (:444), `binding`, `calls`, `claims`, `demand` and `landing` (:869) read
   only the window, the snapshot, usage or `sessionsOf`/`serverLanding` (`workspace-census.ts:411-457`), never the
   links. `typedAnchor` (`round-facts.ts:349`) only gets the corrected Controller set. Nothing relied on the
   whole-set links.
4. On a builder failure, `fail(... "observation-session-limit")` is thrown from the lazy call. The call sits inside
   `segmentsOf`/`judgeRows`, under the same `try/finally` in `checkLiveRound` (`round-check.ts:258-260`), which has no
   `catch`. The whole check therefore aborts, as before, and the error is never read as "no predecessor". The memo
   (`round-facts.ts:248-249`) stores only successes. A cut holds no more sessions than the whole set, and
   `FACTS_SESSION_MAXIMUM` (`round-runtime.ts:82-83`) equals the read cap, so the limit stays unreachable either way.
5. The test reproduces the defect. On the old code, D's latest clear end is the pid 41 one at 10:55. The successor's
   clear start under pid 40 has no clear end before it in pid 40, so the `clear` assertion would get
   "0 session-start (clear)". The test follows the file's rules: records come through the real observer (`hook`),
   level 4 is named in the header, and a header line was added. Budget: the file takes about 56 s
   (`tooling/testing/test-durations.json:410`) across five `scenario` cases. One more case adds about 10-15 s, far
   under the 6-minute level 4 budget.
6. No other place. `windowFact` (`round-predicates.ts:352-371`) already builds `sessionFacts` on the records before
   `segment.until`, which answers the question as the row stood at its end. Landing and the census never use links.
   `round-mark` reads at mark time. No other `sessionFacts`, `predecessorOf` or `chainFacts` user is left
   (`RoundSessionFacts` remains only as the runtime's type).

## Findings
- NIT `tests/tooling/live/round-check.test.ts:968`: the new case calls `scenario(t)` but, unlike the five siblings
  (:731, :998, :1123, :1273, :1534), sets no `timeout: 120_000`. Fix: add the same option.
- NIT `tests/tooling/live/round-check.test.ts:968-995`: only the `clear` assertion tells the old code from the new
  one; the `resume` count passes on both, because D is the start handle. The title claims both are "preserved".
  Fix: keep the case, and either word the title around the clear successor or note in the comment that the resume
  assertion is a control.
- NIT `tooling/live/round-facts.ts:43-44` (module header, "槽的会话"): it still says only "the runtime's clear chain".
  Fix: add "as each link stood at that session's clear start".
- NIT `tooling/live/round-facts.ts:216`: the literal `"clear"` repeats the runtime's `CLEARED_SESSION_LABEL`. This is
  acceptable, since the tooling reads the runtime through the artifact, but it could take a one-word comment.
