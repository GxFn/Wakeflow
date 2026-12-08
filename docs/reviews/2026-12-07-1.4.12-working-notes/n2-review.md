MUST-FIX 1 / SHOULD-FIX 5 / NIT 7

# Review of 1.4.12 batch N2 (dependency-pending, planning order, target work during an escalation)
Subject: the lane's patch as first published (20 files, `plugins/` left out, base `aeaa314e`, sha256 `b63cf35d…`), read and run in a
copy of the snapshot. Lines are the snapshot's. I did not write this batch. The addendum (`n2-addendum-*`) is not reviewed here.
## MUST-FIX
**M1 The escalation listing's exclusions are unpinned: dropping them makes `next` name a refused prepare, and no test fails.**
- `src/governance/controller/demand-controller-route.ts:442-449` (the admitted set), `:670-700` (the awaiting branch).
- Break: add `planned`, `rework-requested` and `host-effect-rejected` to the set. All 51 tests of the 12 route, kernel, MCP and
  status files still pass. Walk W7 under that break (T1 escalated, T2 planned in repository B): the route is
  `[decision-required, implementation-delivery-planning:T2]` and `next` is `wakeflow_prepare_delivery` for T2, owned by the Controller.
  That call is refused `awaiting-decision` (`src/governance/demand/model/demand-aggregate-state-delivery.ts:336`; rearm `:475`).
- Why no test sees it: the level-2 test's title claims refused calls are not listed
  (`tests/governance/controller/demand-controller-route-escalation.test.ts:108`). But its one refused prepare (`:152-159`) is for T2
  while T2 is `delivery-prepared`, where the listed step is the outcome. No test puts a planned, reworked or rejected sibling beside a
  waiting escalation. During an escalation the scenario chain checks only `frontiers[0]` and the disposition (read, not run).
- Dropping `host-effect-indeterminate` and `review-blocked` from the set also keeps 51 of 51 green (listing only, no refused call).
- Smallest fix (either one pins both directions): a level-0 test that the set equals the phases of
  `WAKEFLOW_IMPLEMENTATION_TARGET_PHASE_RULES` (`src/contracts/vocabulary/wakeflow-target-phases.ts:155`) with `prepare: "no"`,
  `rearm: false` and a non-null frontier, minus `escalated` (by my reading of the table, exactly today's five phases); or a planned
  sibling in a third repository in the level-2 test, asserting it is not listed and `next` stays on the decision.
## SHOULD-FIX
**S1 While another target's escalation waits, the inspection offers `escalate`, and N2's `next` now leads there.**
- `src/capabilities/result-review/service.ts:1302-1317`: `allowedDecisionsFor` ignores `awaitingDecision`. The second escalate is
  refused by `src/governance/demand/model/demand-aggregate-state-lifecycle.ts:46-51` (`decision-rejected`).
- W6 (T1 escalated, T2's result reported): `next` is T2's review (Controller); the inspection offers
  `accept, rework, blocked, escalate`; the level-2 test itself shows escalate refused there (`:207-210`).
- Before N2, `next` stayed on the decision, so a Controller reached this only by its own choice. Now it is the ordinary path.
- Smallest fix: drop `escalate` from `allowedDecisions` while `awaitingDecision` is set; or one sentence in the parked-results
  paragraph: a second question during an escalation is parked `blocked` with `waitingOn`.
**S2 While Controller work is listed, status's next actions leave out the user's decision.**
- `src/capabilities/observation/decide.ts:364-372` builds one action per Demand, from that Demand's `next`.
- W6 with T2's outcome pending: the only action is `wakeflow_record_delivery_outcome`, owned by the Controller. The question is not
  lost: the summary keeps `awaiting-decision`, the route lists `decision-required` first, and the active page's waiting section
  shows the issue (`src/workspace/active-projection/active-projection.ts:439-483`). But `assets/agent-text/commands/status.md:30`
  asks for the actions "with who owns each one", so a report can leave out that the user owes an answer.
- Smallest fix: when the disposition is `awaiting-decision` and `next` is not `decision-required`, also push the decision action
  (owner user, `wakeflow_continue_demand`).
**S3 The texts still say an escalation stops the work (RC-16), and the batch leaves them unchanged.**
- Stop: `assets/agent-text/skills/wakeflow-controller/references/review-and-completion.md:313-315` ("before resuming work");
  `references/planning-and-delivery.md:180-181` (the question that stops everything); `assets/agent-text/commands/next.md:31` (stop
  when the skill asks for the user's decision). Go on: SKILL step 11 (`SKILL.md:129-132`, go on from `next` while it names you).
- After an escalate, the result's `next` names T2's outcome (Controller) while SKILL says hand the user the issue; a Controller can
  follow either. Handback uncertainty 2 says the same and changes no text.
- Smallest fix (fits the addendum): one sentence in each place. Hand the user the question at once, then go on with what `next`
  names while it names you; take the answer at the next step boundary.
**S4 Rule d is only half delivered, and the proposed K29 note registers only the other half.**
- Roadmap ruling 3 d (`docs/reviews/2026-12-05-roadmap-after-1.4.11.md:384-386`): work that neither touches nor depends on the
  escalated target goes on; an escalation stops only its own line.
- As built, prepare and rearm stay refused Demand-wide (`demand-aggregate-state-delivery.ts:336`, `:475`), so a planned or reworked
  target in another repository waits for the answer. The K29 note (handback §10) names only the missing replace/depend refusal and
  says N1 and N2 deliver both halves of K29.
- Smallest fix: add to the note that prepare and rearm on other lines stay refused Demand-wide (the listing follows today's
  admission), with the batch that changes it; or get a ruling that the Demand-wide refusal stays.
**S5 The MCP escalation test is over the level-3 budget under load.**
- `tests/entrypoints/wakeflow-public-mcp-route-escalation.test.ts`: 17.5 s alone (load 25); 55.7 s in my pristine 12-file run (load
  28-32); 41.4 s and 35.6 s in break runs; 33.8 s in the handback. Budget: 30 s per file under gate lanes (testing standard §2).
- Its setup repeats the level-2 escalation test, and its record-outcome tail is already covered at level 2.
- Smallest fix: end it after the escalate result and one status read, or put it on the D9 list now, as the standard says.
## NIT
- **N1 Departure 4 unpinned:** the unreadable-facts route falling back to id order (break 7, `demand-controller-route.ts:878-883`)
  keeps 51 of 51. Fix: one frontier-order assertion in `demand-controller-route-unreadable-facts.test.ts`.
- **N2 `owner` means two things:** `dependency-pending` (`:216-225`, `:429`) names the blocked step (`target-delivery-preparation`);
  N1's `dependency-superseded` names who clears it (`target-task-planning`). The comment says so; the status report reads one field.
- **N3 Fixture duplicates:** `tests/governance/delivery/second-repository.fixture.ts` repeats inline code in
  `tests/capabilities/observation/status-planning-gap.test.ts:284-296` and `tests/entrypoints/wakeflow-public-mcp-planning-gap.test.ts:171-180`.
- **N4 Active page order:** targets stay in id order (`src/application/observation/active-projection-facts.ts:224-235`), unlike the route.
- **N5 Blocker order:** blockers come in id order (W1: `T3→T2` before `T2→T1`), backwards against the frontiers; digest-stable.
- **N6 Docs wording:** `docs/references/maintainer-tools.md:638` says "same kind", but the order spans kinds (route `:575-593`), and it
  leaves out N1's Controller-first rule, which decides `next`. `:544` (pre-existing, flagged) still says planning is refused.
- **N7 Departure 8 calls `planning-and-delivery.md:174-180` correct; it is slightly over-broad:** while a second escalation waits,
  another target's re-decision after its own answered escalation is refused (`demand-aggregate-state-review.ts:44-45`).
## Item 1: dependency-pending and planning order
Key: dp delivery planning, imp result import, rev result review, hx host-effect execution, rb review blocked; pend
`dependency-pending`, sup `dependency-superseded`; c Controller, t target window. W1: T1 in A; T2 in B, dep T1; T3 in C, dep T2.

| State | Frontiers (as listed) | Blockers | `next` | What the tool answers |
| --- | --- | --- | --- | --- |
| W1 all planned | dp T1, dp T2, dp T3 | pend T3→T2, T2→T1 | dp T1, c, prepare | prepare T2, T3: refused pend (T1, T2) |
| W1 T1 at its window | imp T1, dp T2, dp T3 | same | imp T1, t, import | - |
| W1 T1 reported | rev T1, dp T2, dp T3 | same | rev T1, c, review | - |
| W1 T1 accepted | dp T2, dp T3 | pend T3→T2 | dp T2, c, prepare | T2 admitted (then hx T2, c); T3 refused pend T2 |
| W1 T2 prepared | hx T2, dp T3 | pend T3→T2 | hx T2, c, record outcome | - |
| W2 T1 at window, T3 dep [T1, T2] | imp T1, dp T2, dp T3 | pend T3→T1, T3→T2 | dp T2, c (Controller first) | - |
| W2 T1 accepted | dp T2, dp T3 | pend T3→T2 | dp T2, c, prepare | T2 admitted; T3 refused pend T2 |
| W3 T1 review-blocked | rb T1, dp T2 | pend T2→T1, external-condition T1 | rb T1, c, no tool (`blocked`) | prepare T2 refused pend T1 |
| W4 T1 rework-requested | dp T1, dp T2 | pend T2→T1 | dp T1, c, prepare | T1 admitted; T2 refused pend T1 |
| W5 T2→T4 (dep T1), then T1→T3 | dp T4, dp T3 | sup T4→T1 (by T3) | dp T3, c, prepare | T3 admitted; T4 refused pend T1 |
| W5 plus T5 dep [T1, T3] | dp T4, dp T3, dp T5 | sup T5→T1, pend T5→T3, sup T4→T1 | dp T3, c, prepare | T5 refused naming T1 and T3 |

As built, no walked state has a `next` that is refused or has the wrong owner. Planning order is the stream order of planned events:
a replacement takes its own place, not its predecessor's (W5: T4 before T3), as the archive ordinals do.
## Item 2: the escalation listing against the reducer (T1 escalated; T2 in B and T3 in C prepared before it)
| State | Frontiers | Blockers | `next` | What the tool answers |
| --- | --- | --- | --- | --- |
| escalate result | - | - | hx T2, c | - |
| W6 after escalate | decision, hx T2, hx T3 | awaiting | hx T2, c, record outcome | outcome T3 (attempt unknown) admitted: indeterminate |
| T3 indeterminate | decision, hx T2, imp T3 | awaiting | hx T2, c | - |
| T2 at its window | decision, imp T2, imp T3 | awaiting | decision, user, continue | import T2 admitted (then rev T2, c) |
| T2 reported | decision, rev T2, imp T3 | awaiting | rev T2, c, review | offers escalate (S1); `blocked` admitted (then decision) |
| T2 review-blocked | decision, rb T2, imp T3 | awaiting, external-condition T2 | decision, user | accept with `condition-cleared` admitted |
| T2 accepted | decision, imp T3 | awaiting | decision, user | import T3 (indeterminate) admitted (then rev T3, c) |
| W7 T2 planned | decision | awaiting | decision, user | prepare T2 refused `awaiting-decision`; not listed |
| W7 under break 1 | decision, dp T2 | awaiting | dp T2, c, prepare | refused `awaiting-decision` (M1) |

- Admitted, with no awaiting guard: outcome, import, a first review's accept/rework/blocked, and the `condition-cleared` re-decision
  (`review.ts:44-45` refuses only the `decision-recorded` basis). Excluded and refused: planned and both rework phases (prepare,
  `delivery.ts:336`), rejected (rearm `:475`, or prepare after exhaustion), `escalated` (`review.ts:45`); accepted and superseded
  have no frontier.
- Test targets cannot be open beside a waiting escalation (uncertainty 1 holds by reading): test planning needs every implementation
  target accepted and no escalation, and a test escalation's remediation closes its generation in the same transition.
- Item 3: the decision stays first in every state; the question stays in route, summary and active page; status drops it (S2).
## Item 9
- **(a)** In command admission, not the transition. The reducer runs on every replay
  (`src/governance/demand/event-sourcing/demand-event-stream-commit.ts:350` → `demand-event-sourcing-decider.ts:850` →
  `demand-aggregate-state-lifecycle.ts:432`; archives via `demand-event-sourcing-repository.ts:573`), so a transition guard would make
  existing histories with a replacement planned during an escalation unreadable. Put it in `decidePlanTargetTask`
  (`demand-event-sourcing-decider.ts:582-598`) or beside test planning's guard in `src/capabilities/tasking/decide.ts:454-480` (the
  awaiting line is :477 here, :460 on the dev head), keyed on `awaitingDecision` naming the replaced or depended-on target.
  After the answer, `escalated` is replaceable (`lifecycle.ts:235-242`), so no exit becomes cancellation-only. While the wait lasts,
  nothing can be planned in the escalated repository (lineage plus rule d); acceptable.
- **(b)** Harmless for `next`: `awaitingDecisionNext` (`src/kernel/next-projection.ts:283-344`) never picks a Demand frontier other
  than the decision. A gap label may belong to the escalated repository, where planning is refused (N1's reference paragraph covers
  that). I would leave it out until rule d's refusal lands.
- **(c)** Departure 4: acceptable (the order does not read the acceptance set; that route's `next` is the fixed verify step), but
  pin it (N1). Departure 5: a local set is fine only with M1's test tying it to the phase table; today an unsafe edit is unguarded.
## Items 4 to 11, briefly
- 4: planned order covers test packages and replacements; equal-rank ties use the old key. Breaks 3 to 6 are each caught.
- 6: nothing persisted moves: only the post-acceptance route and digest are stored, and N1's pin passed in my runs; archive ordinals
  are equal by construction; the active page fingerprint changes after deploy, as with N1.
- 7: the only strict reader of blocker kinds is the status result's Ajv schema; the schema and generated contract carry the variant.
- 8: weights fine apart from S5. The two changed expectations (`wakeflow-public-mcp-planning-gap.test.ts:197`,
  `demand-research-completion.test.ts:427`) are the batch's own effect.
- 10: no host or transport name in a changed core file; the kernel keeps the selection, the route keeps the admission knowledge.
- 11: `wf metrics` replays through the artifact's own reader and builder, with order from the stream, so old archives read the same;
  the reworded line holds apart from N6. Read only.
- Landing watch (dev head `f345afa0`): of N2's paths only the status result schema (description at :146, merges cleanly) and its
  generated contract changed; the generated one-line JSON conflicts, so regenerate with `schema:build`. `tasking/decide.ts` and the
  phase table (T0c's outcome table) moved under the addendum; the awaiting guards are unchanged, one line lower.
## Checklist
- RC-01 not triggered: the only schema changed is the status result, an output; no persisted schema, event or record changed.
- RC-02 not triggered: no new listing or file kind.
- RC-03 not triggered: no request schema or tool description changed; output schemas are not in `tools/list` (catalog test :229).
- RC-04 yes: request shapes are unchanged, and an old session reads the new `next` with the same tool names.
- RC-05 not triggered.
- RC-06 triggered (`next` order): no layout changed; an in-flight Demand's page changes at its next refresh, as with N1. Not walked.
- RC-07 not triggered: no new apply or recover path.
- RC-08 not triggered.
- RC-09 not triggered.
- RC-10 not triggered: no module moved or renamed; `tooling/metrics/next-adherence.ts` changed only a comment.
- RC-11 not triggered: no agent text changed.
- RC-12 not triggered.
- RC-13 not triggered.
- RC-14 not triggered: no budget constant or pinned sentence changed.
- RC-15 not triggered: no agent text or profile value changed.
- RC-16 triggered: `next` now continues during an escalation, but the texts still say stop (S3); also `maintainer-tools.md:544` (N6).
- RC-17 not triggered: the new tests import their subjects; the fixture reads and writes only the disposable workspace's config.
- RC-18 triggered (renamed helper, new `plannedTargetOrder`, new fixture): knip passed per the handback (`run-vkX0jK`); not rerun.
- RC-19 checked, holds: the added `src/` comments sit before statements or in a type literal (script over the patch).
- RC-20 not triggered: no `fs.cp`, no copied permission bits, no open handles.
- RC-21 does not apply: nothing is committed; the lane's rebuild is outside the patch.
- RC-22 checked, holds: no import-only reorder (patch read file by file).
- RC-26 checked, holds: states come from the tools' `.run`, the registration tool, the observed-hook fixture and MCP (grep).
- RC-27 not triggered: this is the first review round.
- RC-23 not triggered: no gate receipt is cited for these bytes.
- RC-24 not triggered: no version change.
- RC-25 checked, holds: the reworded docs and tooling lines use product terms only.
## What I ran (Node 26.13.1; `<scratch>/n2-review-copy` is the snapshot, `<scratch>/n2-explore` a `cp -c -R` of it)
- Walk probe `tests/governance/controller/zz-review-walk.test.ts` (n2-explore only; fixtures' `.run`, the route reader): pristine
  6 of 6 (`walk-pristine.log`, rows `walk-output.jsonl`); under break 1 `walk-output-break1.jsonl` (W1-W6 identical, W7 as in M1).
- The 12 files (kernel next-projection, six route files, three MCP route/gap files, status-planning-gap, judgment records): pristine
  51 of 51 (`pristine-12.log`, 165 s); breaks 1-7 via `break.sh` (`break-<name>.log`): add three phases 51/51, drop two 51/51,
  kernel first-movable 3 fail, accepted still blocks 1 fail, equal kinds reversed 2 fail, decision last 2 fail, unreadable id
  order 51/51. Each source restored; `diff -rq` against the snapshot is clean.
- The MCP escalation test alone: 17.5 s. Read-only `git diff aeaa314e..HEAD` on the dev tree for the landing watch. First step was
  copying the patch to `<scratch>/n2-review/n2.patch` (sha256 `b63cf35d…`); the lane's file was overwritten later.
## Not checked
- The scenario chain (read only); knip, Biome, architecture (handback receipts only); artifact build, smoke, gate, remote gate;
  `wf metrics` on a real archive.
- A real Controller session (does it record the outcome or stop during an escalation, S3); Codex or desktop specifics; the addendum.
