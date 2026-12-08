LAND AFTER 3 FIXES

Second look, reviewer B. Tree: base `33183226` + `lanes/e1a-step1.patch` in a fresh scratch copy of my own (not
`lanes/e1a.patch`, not the implementer's worktree); every break restored, scratch `src/` and `tests/` diffed clean.

## Fixes (most severe first)

1. **A test target has no way out of `session-replaced`, yet the text and the Schema say "rework".**
   - Where: `review-and-completion.md:57`, `...review-inspection-result.schema.json:2621`,
     `src/capabilities/result-review/decide.ts:605-628, 738-760, 781-795`.
   - Test decisions have no `rework`. For a result whose steps all passed: `accept` is refused
     `target-completion-pending`, `request-another-attempt` `no-pending-step`, `blocked` `blocked-basis`. Only
     `escalate` is left, and after the answer (`resumed: true`) still only `escalate`: only a cancel moves the Demand.
   - How I know: a scratch level-0 probe through `deriveTestAllowedDecisions` (fresh `["escalate"]`, answered
     `["escalate"]`, rerun blockers `["no-pending-step"]`). A passing test is the common outcome. On the fallback the
     dead end is new (before E1a the replacement's Stop confirmed); on the landing branch it said `pending` for ever.
   - Smallest change (needs a ruling): (a) admit `request-another-attempt` for a `session-replaced` result, scoped
     to this attempt's work set and inside capacity (lift `no-pending-step` and widen `step-scope` in that state
     only), which matches the ruling's "the same task goes to the window's current session"; or (b) make the text and
     the Schema say what a test target has left, and register the dead end.
2. **A clear chain longer than 8 reads as `off-chain`, so as `session-replaced`.**
   - `src/application/observation/cleared-session-chain-read.ts:40-44` uses the capped walk
     (`window-session-choices.ts:48-61`): with the landing session 9+ clears back, the successor's Stop is not read.
     This contradicts the link module's "continuation walks have no step cap, only a visited set"
     (`cleared-session-link.ts:24-27`; `clearChainReaches` `:219`) and the ruling's "unknown is not replaced".
   - How I know: a scratch level-1 probe through `writeObservedHookRecord`, one process: 8 clears gave `chain`
     (9 sessions), 9 and 10 gave `off-chain`. Rare and accept-safe (it costs a rework), but wrong.
   - Smallest change: walk `predecessorOf` with a visited set and no cap, as `clearChainReaches` does, or answer
     `unknown` when the cap is hit with a further predecessor. Add one level-1 case with 9 clears.
3. **Three service rules for the completion status are pinned by no test** (`service.ts:1033-1054`). The level-1
   test pins the chain read (break `sessions: [to]` failed it), not the service's use of the answer.
   - Left green: (i) a `chain` answer reads only the landing session (`completion-after-replace` +
     `service-implementation-review-and-inspection` 12/12); (ii) `unknown` treated as replaced (12/12); (iii) an
     unbound window on the fallback treated as replaced (the same two + `service-import-and-callback`, 21/21).
   - (ii) and (iii) are the ruling's "unknown is not replaced"; (i) is the Claude `/clear` path S1 was about.
   - Smallest change: one pure function beside `readClearedChainBack`, pinned by a level-0 table. In: landing
     session or none, window binding or none, delivery binding id, chain answer. Out: sessions to read, replaced or
     not. Or one level-2 Claude-host case each for the chain and for `unknown`.

## Per decision

- S1: done as decided at module level (`tests/application/observation/cleared-session-chain-read.test.ts:32-82`,
  `src/application/observation/cleared-session-chain-read.ts:22-45`, producibility rows `:239-244, 279-286`); the
  service branch is still unreached (fix 3).
- S2 with S3: done as decided (`service.ts:1021-1055`, `decide.ts:267-294`, Schema `:2621-2622`, text `:57`, tests
  `completion-after-replace.test.ts:63, 82, 160` = cases c, a, b); gaps are fixes 1 and 2.
- S4: done as decided (`tests/governance/delivery/delivery-prompt-capacity.test.ts:22-141`; the earlier-session term
  is in the measure at `src/governance/delivery/delivery-prompt-capacity.ts:106-132`).
- N1: done (`record-refusals.test.ts:177-185`). N2: done (`wakeflow-hook-observer.test.ts:417-445`; point 5).
  N5: done (`service.ts:1057-1062`).
- N3: done and true (`demand-archive-page.ts:71-77`, `maintainer-tools.md:616`); 2026-11-17 confirmed by history
  (`recordReportedCommitEvidence` first appears in `77161ba9`).
- N4: done (`wakeflow-hook-observer.ts:267-276`, count outside the `try`; `[null, prompt.length, [permitId]]` at
  `...observer-prompt-facts.test.ts:86-87`).

## Point 2: the third status

- **Holds only when it should:** yes on both branches as built, except for the cap (fix 2). Landing branch: replaced
  only when the chain read is complete and the landing session is off it. Fallback: replaced only when a current
  binding has another id; an unbound window stays `pending`.
- **Says replaced while the record can still arrive:** (a) 9+ clears (fix 2). (b) Fallback only: `adopt-session`
  after a `/clear` mints a new binding id (`endpoint/service.ts:1544`); the successor's Stop is written once bound
  and the landing branch would count it, the fallback reads nothing. (c) Fallback only: the same session
  re-registered after a lost binding record. (b) and (c) follow the ruled binding-id rule, are accept-safe, cost a
  rework, and need a register note.
- **Rebound to the landing session:** the landing branch corrects itself; the fallback is case (c). **Host process
  changed:** harmless (`predecessorIn` keys on the successor's latest clear start, `cleared-session-link.ts:257-266`).
- **Record written late:** never written: the observer writes a Stop only for a bound session
  (`wakeflow-hook-observer.ts:528-529`). "Can never arrive" rests on Wakeflow's own gate, not an RC-11 host claim.
- **`pending` for ever:** (1) the landing turn is interrupted after the import (no Stop), then `/clear`, then adopt:
  chain [S, L] with S idle stays `pending` until S runs a turn, while the text says wait. Same as before E1a; needs a
  live-round row. (2) A persistent unreadable entry in the record directory makes the chain read `unknown`.
- **No other session confirms:** breaks 1-4 again, plus two of my own. 1: the chain read returns only `[to]`, failed
  the chain-read test. 2: the service ignores the chain, not caught. 3: the fallback ignores the binding id, failed
  case (b) with `confirmed`. 4: the landing branch also reads the bound session, failed case (a) with `confirmed`.
  5: `unknown` treated as replaced, not caught. 6: unbound window treated as replaced, not caught. Breaks 2, 5 and 6
  are fix 3.
- **Derived, never stored:** `src/governance/review/*` is untouched by the patch; the decision stores
  confirmed-or-null (`service.ts:2087-2093, 2303-2309`), so its shape and digest are unchanged. The inspection Schema
  gains one value; the generated contract matches (`schema:check` passed). Readers: both blockers test
  `!== "confirmed"` (`decide.ts:517, 748`); the archive judgment and active page read stored decisions only;
  `tooling/lab/workflow-target.ts:218` tests `=== "confirmed"`; nothing else reads it. NIT: the decision receipt shows
  `targetCompletion: "pending"` for a rework recorded in the new state (`service.ts:2004`).
- **Way out:** walked in case (a) (`completion-after-replace.test.ts:82-157`): rework, prepare, landing on the
  replaced route, reimport, the new session's Stop, `confirmed`, accept. In the code the new landing names the
  current session, so only that session is read (`service.ts:1040-1054`).
- **Is `rework` always allowed?** Implementation below the brake: yes (`decide.ts:517-530`); NIT: independent checks
  that all passed are refused `rework-checks:no-failed` (`:520-525`) and the text does not say to leave them out. At
  the brake: refused `rework-brake:n`; escalate, answer, one rework (register note: a host-caused rework uses one of
  the target's reworks). Escalation waiting (pre-N2 tree): the rework records, the prepare is refused Demand-wide
  (`capabilities/delivery/decide.ts:173-174`) until the answer; on the N2 head only the escalated line stops. Test
  target: no (fix 1).
- **`review-and-completion.md:57`:** inside the budget (488 of 490 in `assets/`) and repeats nothing the agent sees:
  the result carries only the token, and result Schemas are not in `tools/list`. True for implementation; untrue
  for tests (fix 1); "now runs another session" can be false on the fallback (case c). NIT: `:62-64` ("has not
  arrived yet") still reads as wait for the new state.

## Point 3: item 5 against batch R

All eight places are as built: the type comment (`service.ts:415-427`), the settle doc and shape `{aggregate,
outcome}` (`:967-984`), one `evidence-publication` lock per record with no `break` (`:934-956`), `failed` counting
every failure and `skipped` only past the cap of 8 (`:862, 953-959`), the Schema description
(`...import-result.schema.json:41`), the generated contract (same text), ADR-0034 `:146` and `:150`, and the usage
writer (not in the patch). Pinned: `reported-commit-evidence.test.ts:394-395` gives `recorded=2,failed=1` (a long
path makes the manifest throw); `:364-365` gives `recorded=8,skipped=2`; the width test is unchanged and green.

## Point 4: S1 and S4 tests

- S1: `check:architecture` `ok` (1,258 modules, 40 levelled slices). The module imports contracts, foundation,
  kernel and two modules of its own slice. The test reaches the read (break 1) but not the service's use (fix 3).
- S4, my own sum. Authored 4,097 + 2,054 + 2,051 = 8,202 (Schema maxima 2,048 / 2×512 / 1,024, two units per code
  point; checked against `section()` and the prefixes). Frame 8,192. Earlier session 179 (English title and line,
  plus 4). Package lines at padding 0: 36,484. Total 53,057, so padding 12,480 reaches 65,537. The blocker carries the
  measured figure (`delivery-prompt-capacity:65537:65536`), so equality pins every term. The package lines are
  hand-written, independent of `testContractPromptLines`; `AUTHORED` restates the formula.

## Point 5: B-N2's oddity

There is no second path guard. With the enclosure re-check removed, the workspace matches and the observer writes a
second prompt with the same session, event and fixed instant (`wakeflow-hook-observer.test.ts:194`). The record id
comes from host, event, session, instant and turn, not content (`src/kernel/hook-observations.ts:542-557`). Same file
name, different document: the kernel refuses `observation-conflict` (`:982-985`) and the observer reports
`write-failed` (one debug run printed `observation-conflict precondition-failed`). Nothing for real code: real hooks
carry distinct instants. The test still fails on removal (`code === null`), but through the collision. NIT: give the
second prompt another instant.

## Point 6 and the checklist

N3's comment and the tool document's clause are true (above). RC-01: no persisted shape changes. RC-04: a Controller
holding the old reference meets `session-replaced` with only the old "wait" paragraph (update procedure not
checked). RC-11: fine. RC-14: 488/490, no pinned sentence on this rule. RC-16: fix 1. RC-18: the new module is in the
producibility table; architecture and complexity-allowlist pass. RC-26: records go through `writeObservedHookRecord`
(fixture `:255-274`); the successor's Stop needs it bound, true as the chain starts there. RC-27: see Ran.

## Ran

Scratch copy, Node 26.13.1, one file set at a time. Baselines, all green: `completion-after-replace` 3/3;
`cleared-session-chain-read` 1/1; both prompt-capacity tests 2/2; `reported-commit-evidence` 4/4; `record-refusals`
+ `wakeflow-tool-usage-record` 20/20; observer + prompt-facts + producibility 31/31; `decide` +
`complexity-allowlist` 17/17; `check:architecture`, `schema:check` and `refusals:check` (211 reasons) ok. Then breaks
1-6, the two probes (test decisions, chain cap) and one debug run for point 5.

## Not checked

The full gate, `tests/artifacts` and the smoke (no rebuild allowed); the rendered plugin copy of the reference; a live
round with a replaced window; a 1.4.11 reader on these histories; whether the hosts write the landing session's
session-end when a window closes between the import and the turn's end (ruled not built; the live-round row is still
owed).
