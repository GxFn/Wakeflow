LAND AFTER 1 FIXES

Second look at 1.4.12 batch N2: the addendum (reviewed for the first time) and the fix pass with rule d's other half.
`lanes/n2.patch` against `f345afa0` (42 files), also applied to the dev head `33183226`. Line numbers are the lane's
unless marked "dev". I did not write this batch. I read the handbacks as claims and checked them against the code.

## Fix

**F1 A target whose escalation was answered cannot be re-decided while another target's escalation waits, but its
inspection offers `accept`, `rework` and `blocked`. The text gives the wrong reason. Rule d says this work goes on.**
- Where: `src/governance/demand/model/demand-aggregate-state-review.ts:44-45` refuses every `decision-recorded`
  resumption while any escalation waits (`current.awaitingDecision !== undefined`), not only the source of the waiting
  escalation. The capability checks the answer per escalation event (`src/capabilities/result-review/service.ts:1201-1205`).
- How I know: a reviewer probe on a lane copy, through the tools. T1 escalated and answered, then T2 escalated.
  - T1's inspection: `allowedDecisions [accept, rework, blocked]`, `resumptionBasis.answered: true`.
  - T1 `accept` with that resumption: refused `decision-rejected`.
  - The route is `[decision-required]` without T1. `next` never names the refused call, but the inspection offers it.
- Reach: after T1's answer, `next` names the review planned first. If T2 was planned first and gets escalated, T1
  waits for T2's answer although it neither touches T2 nor depends on it (ruling 3 d,
  `docs/reviews/2026-12-05-roadmap-after-1.4.11.md:384-386`). The fix brief lists only "the escalated target's own
  re-decision" as waiting. The handback widened it as N7.
- Text: `assets/agent-text/skills/wakeflow-controller/references/planning-and-delivery.md:177-179` gives
  `awaiting-decision` for re-deciding "a target whose last decision was an escalation". For an answered one the reason
  is `decision-rejected`. The handback's phase-table row `escalated (T1, or answered earlier)` says the same.
- Smallest change (rule d):
  1. Key the guard on the source: `current.awaitingDecision?.source.targetTaskId === target.targetTaskId`. This only
     widens admission, and no stored history holds such a decision, so replay is unchanged.
  2. Drop `target.phase !== "escalated"` at `src/governance/controller/demand-controller-route.ts:452`; identity stays.
  3. In the pin (`demand-controller-route-awaiting-phases.test.ts:25,45`), set `escalated: true` and drop its exception.
  4. Change the text to "re-deciding the escalated target".
  5. Add one level-2 row shaped like the probe.
- Alternative, if the owner wants the wait: `allowedDecisionsFor` already gets `escalationWaiting`, so it offers
  nothing for an escalated unit while another escalation waits, and the text names `decision-rejected`. Either way,
  the inspection and the aggregate must agree.

## Nits (not blocking)
- N-a: M1's pin covers the predicate but not its argument. Break 3 passes another id at
  `demand-controller-route.ts:727`, and all 35 tests stay green. Only a legacy `rework-brake` source is affected. No
  current code writes one (`tests/capabilities/result-review/rework-brake.test.ts`), but the schema admits it
  (`demand-escalated-event-data-v1.schema.json:101`). For such a source, `next` would name a prepare that is refused by
  identity.
- N-b: for that legacy source, "its own deliveries are refused by its phase" (`planning-and-delivery.md:175-176`) is
  untrue: they are refused by identity.
- N-c: a plan that depends on T1 only through another target is admitted at planning (`tasking/decide.ts:465-466`). It
  is harmless, because its prepare waits on `dependency-pending`.

## 1. Per decision of the fix brief
- Item 1, done:
  - Guards gone: aggregate `demand-aggregate-state-delivery.ts:336-347` and `:473-480`; previews
    `delivery/decide.ts:184-206` and `:229`.
  - Departure (done differently, holds): identity checks at aggregate `:354-355`, at preview `decide.ts:206` (fed by
    `delivery/service.ts:872`), and in the listing (`demand-controller-route.ts:446-454`).
  - Replay: point 2. Still waits: done, plus F1.
  - Exclusions proved first: `demand-controller-route-escalation.test.ts:110`.
  - Route: `:446`, with `openTargetWork` at `:650`. Phase walk: one false row (F1).
  - Tests: level 2 is 299 lines; `wakeflow-public-mcp-route-escalation.test.ts` is 117.
  - Texts: 7 lines to 7. Usage tool: `tooling/metrics/usage-metrics.ts:711` and `:836` (dev `:750` and `:875`).
- M1: done differently (an exclusion predicate), pinned at level 0. Breaks 1 and 2 are caught; break 3 is not (N-a).
- S1 done (`result-review/service.ts:1358`, call `:1581`). S2 done (`observation/decide.ts:325-350`). S3 done
  (`commands/next.md:37-39`, 43 to 44 lines of 45; review reference still 490). S4 is item 1. S5 done.
- N1 done (`demand-controller-route-unreadable-facts.test.ts:266-308`). N2 done (status schema `:2114`, by `:2091`).
  N3 and N4 not done, as allowed. N5 done (`demand-controller-route-dependency-order.test.ts:177`). N6 done
  (`maintainer-tools.md:638`, dev `:648`). N7 done differently, with the wrong reason (F1).

## 2. The addendum
- Admission only: `deriveEscalationPlanningBlockers` (`src/capabilities/tasking/decide.ts:456-468`) is called only in
  `buildImplementationPackage` (`tasking/service.ts:281-286`), before anything is written.
- Replay never reaches it. Replay runs through `demand-event-stream-commit.ts:350`, then `applyTargetTaskPlanned`
  (`demand-event-sourcing-decider.ts:850-854`), then `planTargetTaskInDemandAggregateState`; the archive audit takes
  the same path (`demand-event-sourcing-repository.ts:573`). The patch touches none of these, so stored histories
  replay unchanged.
- Scope: a `replacement` of the escalated id or a `dependsOn` naming it, and nothing else. A plan in T1's repository
  must replace T1, so it is refused too. For a test-target source the function returns `[]`, and
  `test-target-present` refuses instead.
- The gap is listed last. The kernel's awaiting rule picks target frontiers only, so `next` never names it
  (`tests/kernel/next-projection.test.ts`). An ordinary plan is admitted anyway.

## 3. Rule d's other half
- Sources: `escalateDemandAggregateState` (`demand-aggregate-state-lifecycle.ts:41-60`) is the only writer, and every
  source names a target, so no escalation is without a source.
- An implementation `escalate` stops exactly its own line, apart from F1:
  - T1: prepare, rearm, outcome and import are refused by phase; its re-decision gets `awaiting-decision`
    (`result-review/decide.ts:373`);
  - its dependents: `dependency-pending`, transitively too;
  - plans that replace or depend on it;
  - test planning, completion and a second escalation.
- A test `escalate`: its source is the only open test target, so nothing else is open. A legacy `rework-brake` source
  is covered by identity (N-a, N-b).
- No admitted call for T1 or its dependents should wait. For other targets, F1 is the only refused call that should go on.
- The identity check:
  - after the answer, it clears and the phase rules take over;
  - for a target answered earlier, it holds for prepare; its re-decision fails on the aggregate's own guard (F1);
  - for test targets, it never matters (prepare is `no` in their escalated phases).
- No `next` loop:
  - while the Demand waits, the decision stays `frontiers[0]` (asserted in the level-2 walk) and is the status's
    second action, and `next.md:37-39` hands the question over at once;
  - each Controller step moves a phase forward;
  - with only window imports or blocked targets left, `next` is the decision.

## 4. M1's pin (each break restored, checked with `cmp`)
- Break 1, exclude `planned`, `rework-requested` and `host-effect-rejected`: 4 of 20 tests fail (pin,
  route-escalation, MCP route-escalation, escalation-planning).
- Break 2, exclude `host-effect-indeterminate` and `review-blocked`: the pin fails.
- Break 3, `"no-such-target"` at `demand-controller-route.ts:727`: 35 of 35 tests in 9 files stay green (N-a).

## 5. S1 and S2
- S1: no decision moved from admitted to refused. `escalate` was already refused while waiting
  (`demand-aggregate-state-lifecycle.ts:46-51`), and admission does not read the list.
- S2: `nextActions` (`maxItems` 64) has no uniqueness per subject. `nextFromActions` (`observation/decide.ts:435`)
  takes the first; the active page reads the observed Demand; the agent text reads actions by kind and subject; no
  maintainer tool reads them. R's usage line copies only `result.next.frontier/owner` (`wakeflow-tool-usage-record.ts:400-425`).

## 6. Texts
True on both hosts except F1's reason and N-b; inside budgets (400; 490 of 490; 44 of 45); ruling 5 holds (which
work waits is policy no result carries). No other shipped sentence or tool description says an escalation stops
deliveries. Dev tool-document lines 553 and 648 are true.

## 7. Usage tool
Right. Test planning (`tasking/decide.ts:479`) and completion (`src/capabilities/demand/decide.ts:198`) are the only
calls still refused Demand-wide. The plan's `taskPackage.workType` is recorded (`wakeflow-tool-usage-record.ts:154`).

## 8. T0c's test
`tests/application/observation/window-judgment-steps.test.ts:271-276` passes neither `awaitingDecision` nor
`escalated` (omitted means false). It models states without an escalation, so the admission is the same before and
after. Green on the merged copy.

## 9. Checklist
- RC-01: no persisted shape changed. A 1.4.11 reader cannot replay a prepare made during an escalation: forward-only,
  not run.
- RC-02, RC-03, RC-11 not triggered. RC-04 holds. RC-16 holds except F1. RC-18 holds (no registry names the moved
  functions). RC-27: the post-fix receipts cover the first round's checks; their digest is not recomputed.

## 10. The patch on the dev head
- `patch -p1` on a fresh copy of `33183226`: no reject and no fuzz.
- Offsets in `maintainer-tools.md` (+9, +1), `result-review/service.ts` (+35), `next-adherence.ts` (+100, a comment
  only), and `usage-metrics.ts` (+39) with its test (+2).
- For a human eye: R's additions beside `allowedDecisionsFor`, and tool-document line 553. Both read correctly.
  Section 33's "(another target)" sentence is corrected (dev `:648`).
- Merged copy:
  - the 20 batch and T0c files pass 124 of 124 (33 s);
  - `typecheck`, `schema:check`, `refusals:check` (211) and `check:architecture` pass;
  - Biome `lint` and `format` are clean on the 37 patched files.

## 11. E1a beside N2 (reading and a dry run)
- The `lanes/e1a.patch` dry run on the lane copy rejects three hunks:
  - the import hunks of `delivery/service.ts` and `demand-aggregate-state-delivery.ts`, caused by T0c's import;
  - hunk 2 of `window-judgment-product.test.ts`.
- `delivery/decide.ts` hunks 1-3 apply with fuzz 1: their context carries N2's removed `awaitingDecision` input.
- The edits meet in three places:
  - E1a's `assertImplementationDeliveryAdmitted` sits beside N2's source guard (`:332-355`);
  - `bindingReplaced` sits beside `escalated`;
  - both patches edit `delivery/decide.test.ts` and `demand-aggregate-state.test.ts`.
- Neither rule changes the other's meaning:
  - E1a's `after-binding-replaced` admission covers only `delivery-prepared`, `host-effect-accepted` and
    `host-effect-indeterminate`. The escalation's source is never in those phases, so it is out of reach;
  - other targets' re-prepares during an escalation are admitted, which is rule d;
  - the pin's phase set is unchanged.

## What I ran
Pinned Node 26.13.1, fresh scratch copies: `<scratch>/n2sl-lane` (lane without `.git`, equal under `diff -rq` to
`git archive f345afa0` plus the patch), `<scratch>/n2sl-dev` (dev head plus the patch), `<scratch>/n2sl-explore`.
Runs: probe P1, breaks 1-3, point 10's run and checks, the E1a dry run.

## What I could not check
The full gate and the scenario chain; the artifact rebuild, `build:check`, the smoke, the lab matrix and knip; a live
session; a 1.4.11 replay; the receipts' digests; the review unit's digest by run (read only).
