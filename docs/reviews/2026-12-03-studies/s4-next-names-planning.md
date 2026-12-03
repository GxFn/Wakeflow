# S4 - `next` names planning, and other under-projections (1.4.12 design study)

Read-only study on `dev/1.4.11` at 6c2de1ae. Code cited from the working tree (no uncommitted change touches the route,
the projection, coverage, tasking or the adherence tool); agent text cited at HEAD (`git show HEAD:`), because another
agent has uncommitted edits in the references. Marks: [R path:line] read in code or text; [I] inferred. "route.ts" =
`src/governance/controller/demand-controller-route.ts`, "post.ts" = `src/governance/demand/demand-post-acceptance-route.ts`,
"proj.ts" = `src/kernel/next-projection.ts`, "phases.ts" = `src/contracts/vocabulary/wakeflow-target-phases.ts`.

## 1. The route as it is

**Frontiers** (owner and tool from the table proj.ts:58-181; route builder route.ts:484-632):

| Frontier (scope) | Opens | Closes | Owner / tool |
|---|---|---|---|
| `decision-required` (demand) | `awaitingDecision` set; it is the ONLY frontier then [R route.ts:517-537] | decision recorded or cancel | user / `continue_demand` [R proj.ts:136] |
| `implementation-task-planning` (demand) | (a) `continuation.planningRequired` [R route.ts:538-548]; (b) no implementation target, non-research [R route.ts:578-591] | first implementation package planned (`planningRequired:false`) [R demand-aggregate-state-lifecycle.ts:396-430] | controller / `plan_target_task` [R proj.ts:67-70] |
| `research-completion-required` (demand) | research, no targets; `blocked` + `research-evidence-missing` until a `document` evidence [R route.ts:552-576] | completion | controller / `complete_demand`; tool null while blocked [R proj.ts:326-336] |
| per implementation target, from the phase table | `planned`, `rework-requested`, `product-defect-rework-requested` -> delivery planning; `delivery-prepared` -> host-effect execution; `host-effect-accepted/-indeterminate` -> result import; `host-effect-rejected` -> rearm (after 3 rearms -> delivery planning [R route.ts:359-365]); `result-reported`, `escalated` -> review; `review-blocked` -> review-blocked + `external-condition` blocker [R phases.ts:155-201; route.ts:369-379] | `accepted`, `superseded`: no frontier | controller for all, except result import = target [R proj.ts:75-98] |
| one post-acceptance frontier, only when no implementation target is open [R route.ts:594-631] | controller-only: `demand-completion-preflight` [R post.ts:339-347]; real-environment: `test-task-planning` (first or retest) [R post.ts:396-409], then the single open test target's stage [R post.ts:452-536; route.ts:237-297] | completion / next stage | controller, test import = test [R proj.ts:99-135] |

**Order and choice.** Demand-scoped frontiers sort first, then by `targetTaskId`, then kind [R route.ts:466-482]; the order
is in the route digest. `next` = for `awaiting-decision` the first frontier, owner user [R proj.ts:317-325]; for
`blocked` (every frontier carries a blocker, route.ts:616) the first frontier, no tool, owner user when a blocker waits on
the user [R proj.ts:326-337]; for `work-available` the first frontier whose target no blocker names [R proj.ts:285-300,
338-346]. Owner is never consulted when choosing. Status adds its own actions before the Demand frontiers: artifact,
maintenance, stale/cleared/missing/switched windows, recovery, orphan claims, unregistered windows; then one action per
Demand (its `next`); then pending packages [R src/capabilities/observation/decide.ts:311-364]; status `next` = head
action [R decide.ts:408-419]. Every mutation's `next` comes from `deriveDemandRouteNext` [R route.ts:651-662], called by
demand-append, demand context and evidence [R src/application/command/demand-append-tool.ts:152; src/capabilities/demand/context.ts:224;
src/capabilities/evidence/service.ts:602].

**State -> `next`** (one Demand):

| State | `next` today |
|---|---|
| claimed, no target / continued | `implementation-task-planning` |
| T1 planned (any criteria left) | T1 delivery planning |
| T1 at the target window | T1 result import, owner target (Controller stops, next.md:28-30) |
| T1 reported | T1 review |
| T1 `review-blocked`, nothing else open | blocked; owner per `waitingOn` |
| T1 accepted, all targets accepted | controller-only: completion preflight; real-env: test-task-planning |
| T1 open, T2 open | first by `targetTaskId` that no blocker names, whatever its owner |
| escalation waiting | `decision-required`, user, whatever else is open |
| test generation running | the test target's stage; implementation planning refused [R src/capabilities/tasking/decide.ts:456-466] |

## 2. Where `next` under-projects or mis-orders

Adherence rules used [R tooling/metrics/next-adherence.ts:136-146,240-260]: a planning commit advances
`implementation-task-planning` with no target; it is `named` only when that is `next`, `other-frontier` when the route
lists it, else `not-called-for`. Refused calls and reads leave no commit [R next-adherence.ts:98-103], so a `next` that
names a refused act shows up only as the commit that followed.

**U1 Planning gap (K29).** Once one implementation target exists, the route never lists planning again outside a
continuation [R route.ts:550-620]; nothing compares the frozen criteria with the planned packages. The coverage fact
exists only for accepted targets and only at the completion gate [R src/governance/demand/demand-acceptance-coverage.ts:158-205;
src/governance/demand/demand-verify-gates.ts:298-314]. Consequences: (a) controller-only: `next` names completion,
which is refused `verify:requirement-coverage:fail` [R src/capabilities/demand/decide.ts:220-235]; (b) real-environment:
`next` names `test-task-planning`; test planning does not check implementation coverage [R tasking/decide.ts:472-480],
and once a test target exists no implementation package can be planned in that generation [R tasking/decide.ts:456-466;
demand-aggregate-state-lifecycle.ts:396-402], and remediation only repairs existing baselines (review-and-completion.md:194-197 HEAD):
following `next` there can strand a repository with no target until cancel [I]; (c) with T1 parked or at its window,
the possible planning is invisible and a parked-only Demand reads `blocked` [R route.ts:616]. Text contradicts the
route: next.md:35-37 (HEAD) says the decision's `next` names "the next target to plan or deliver"; the reference tells
the Controller to plan a second repository and same-repository continuations on its own (planning-and-delivery.md:67-73,
123-130 HEAD); `thenPlan` plans after an accept whose `next` is completion or test planning (review-and-completion.md:438-444 HEAD).
Data: 12 of 16 `not-called-for` in 54 test archives, 4 of 5 in the real archive [R docs/references/open-items.md:970-974].

**U1b Replacement planning has no frontier.** After an escalation whose answer changes the work, or a rework needing a
different package, the text asks for a replacement package (planning-and-delivery.md:52-57 HEAD); targets in those phases
are replaceable [R demand-aggregate-state-lifecycle.ts:233-240], but the route names review/delivery planning, so the
replay files the replacement as `not-called-for` [I]. This is an alternative way to close that target's frontier, so
it belongs in measurement, not a new frontier.

**U2 Owner-blind choice.** With T1 at its window (import, owner target) and T2 planned (delivery planning, controller),
`next` names T1's import if T1's id sorts first [R route.ts:466-470; proj.ts:338-346]; a literal Controller stops while
work of its own is ready; next.md:28-30 (HEAD) makes it look for "nothing you own is ready" itself.

**U3 Same kind, arbitrary target.** Same-kind frontiers are ordered by durable id, not planning order (the archive page
numbers targets in planning order, review-and-completion.md:357 HEAD); 19 of 41 `other-frontier` commits [R open-items.md:972].

**U4 Dependencies.** A planned target whose `dependsOn` targets are not accepted gets delivery planning, which
`prepare_delivery` refuses `dependency-pending:<id>` [R src/capabilities/delivery/service.ts:856-863; delivery/decide.ts:193-197];
the route never sees `dependsOn` (not in the aggregate, route.ts:363-365 uses the phase only). A superseded dependency
never becomes `accepted`, so that refusal is permanent until the dependent target is replaced [I].

**U5 Escalation hides admitted work.** While a decision waits, the route lists only `decision-required` [R route.ts:517-537],
yet recording an in-flight outcome, importing, and the first review of another target's result are not refused (only
prepare and rearm are [R demand-aggregate-state-delivery.ts:336,475]; resumed decisions wait [R src/capabilities/result-review/decide.ts:350-367]).
The text lists planning, delivery and completion as refused (planning-and-delivery.md:140-141 HEAD); `next` hands the turn
to the user while a review is ready.

**U6 Rearm after a window replacement.** The route names rearm by generation only [R route.ts:359-365]; rearm is
refused `binding-changed` and prepare is admitted when the binding changed [R delivery/decide.ts:184-205]. Text covers
it (refusals.md:102); the 2 `host-effect-rearm -> delivery-planning` pairs are consistent with this [I].

**U7 Completion named with a gate that will fail.** `demand-completion-preflight` is named while the `required-evidence`
gate fails [R demand-verify-gates.ts:261-279]; the act is `record_evidence`. The research case names the frontier with
no tool [R proj.ts:326-336] though the act is the same.

**U8 Status head.** Window routes rank before Demand frontiers [R observation/decide.ts:311-364] and status `next` is
the head [R decide.ts:408-419], while next.md:15-17 (HEAD) says a window route is done "when that window is needed", and
a switched window "does not block the Controller's own work" [R decide.ts:314-316]: `status.next` can name a user-owned
or not-yet-needed route while the Demand's Controller step is ready.

Total beyond the K29 gap: 7 (U2-U8), plus U1b inside planning.

## 3. Options for planning

**(a) Text only.** Add to Step 6 and to next.md: "after each plan and accept, compare the criteria with your packages
and plan the next target before following `next`". No code, no digests. `next` keeps naming refused completion and the
real-environment trap; the replay keeps 12/16 `not-called-for`; the backbone stays incomplete. Not recommended.

**(b) Gap frontier, projected from existing facts.** Exact changes:
1. `src/governance/demand/`: pure `deriveDemandPlanningGap(criteria, livePackages)` = criterion labels (source plus
   attached supplements, `<requirementId>/ac-N` [R coverage.ts:61-81,194-198]) that no anchor of a non-superseded
   implementation package references (accepted historical packages count, like the gate [R coverage.ts:177-182]); and a
   reader that takes the verified requirement texts [R coverage.ts:39-59] and the planned packages from the same audit
   that builds the review snapshot (not `findTargetTaskPlannedEvent` per target, a stream scan [R
   demand-event-sourcing-repository.ts:1136-1147]) [I]. The snapshot and its digest stay as they are.
2. `buildDemandControllerRoute(loaded, snapshot, planning)`, `planning: {uncovered: string[]}` required (no silent
   fallback). Gap frontier `{scope:"demand", kind:"implementation-task-planning", owner:"target-task-planning",
   uncovered}` when: active, no `awaitingDecision`, not already continuation planning, not research, implementation
   planning admitted (no pending retest, no current test target, same condition as tasking/decide.ts:456-466), gap
   non-empty. Controller-only with a gap and no open target: the gap frontier replaces completion preflight (the gate
   would refuse it); real-environment: listed beside `test-task-planning`. Never named by a blocker, so a Demand whose
   open targets are all parked becomes `work-available`.
3. Route order: target frontiers, then the gap frontier, then the post-acceptance frontier. No existing route has a
   demand frontier beside a target frontier, so no existing order changes.
4. `deriveNextProjection`, `work-available`: first movable frontier whose table owner is controller, else first movable,
   else first (fixes U2 too).
5. Schema: optional `uncovered` (labels, capped) on `demandFrontier` in `wakeflow-status-result.schema.json`
   (additionalProperties false today [R schema:1816-1840]); `schema:build`. `next` keeps its shape.
6. Callers: `observeDemand` (has the ledger store [R src/application/observation/workspace-observation.ts:436-452]),
   `deriveDemandRouteNext` gains `ledgerRoot` (all three callers hold it [R demand-append-tool.ts:128; demand/context.ts:56]),
   the metrics runtime passes it [R tooling/metrics/archive-runtime.ts:803-813].
7. Text: next.md becomes true as written; Step 6 gets one sentence on `uncovered`; planning-and-delivery.md after
   line 73: a listed criterion has no package yet - plan it (another repository is another target), give a criterion
   that needs no change its own anchor whose probe shows it holds, and when the work continues a target that is still
   open, wait for its accept (a same-repository package is refused `lineage-replacement-required`).

`next` per state under (b), gap non-empty: T1 planned -> T1 delivery planning; T1 prepared -> record outcome; T1 at
window -> gap planning; T1 reported -> T1 review; T1 parked -> gap planning (`work-available`); all accepted -> gap
planning (controller-only: completion not listed; real-env: test planning listed second, planning the test closes the
gap); escalation waiting -> `decision-required`; test generation running or retest pending -> no gap frontier.
Dependent T2 in another repository: plan early with `dependsOn` or after T1's accept; same repository: the
suggestion while T1 is at its window would be refused, the text says wait; after the accept it is `named`.
Supplements: attached packages' criteria count; a pending one on the board does not (its `supplement-attach` action is
unchanged). Board-parked requirement packages are not in any Demand. Parked results: see T1 parked.
Effects: the post-acceptance route and its digest, persisted in completions and the lifecycle journal, are unchanged
[R src/capabilities/demand/lifecycle.ts:364-370,612-621; src/governance/lifecycle/demand-completion.ts:202-203]; the
Controller route is not persisted [R route.ts:24-30], so no stored preview or plan digest moves. In-flight Demands
with a gap see the new `next` at once; their active page, which renders `next` [R
src/workspace/active-projection/active-projection.ts:622-628], reads stale until the next mutation or a reconcile [R
src/capabilities/observation/service.ts:868-873]. Scenario chain: see 4. Adherence: replaying the old archives with the
new artifact reclassifies at once (pure projection); completion/test-planning -> planning pairs become `named`, planning
while T1 is still planned becomes `other-frontier` [I].

**(c) Explicit "planning complete" fact.** A field on the plan request or a new event; the route keeps planning open
until it is recorded. Needs a new state member or event, schema, a step on every Demand (quick ones included) or a
default, and an old-Demand default (closed). It records intent, not a fact; the coverage gate still decides. It is the
only option that knows "the rest waits for T1's review", but against low ceremony. Not recommended.

**(d) Variants.** (d1) Gap only after every target is accepted: smallest, fixes completion pairs, but not the parked
case (the real archive's blocked review) nor planning while T1 runs. (d2) Gap at the post-acceptance route: would block
real-environment test planning and change the persisted digest. (d3) = (b) plus U3/U4 in a second batch: recommended.

## 4. Recommendation

(b) with the owner-aware choice: `next` names planning whenever a frozen criterion has no live package and planning is
admitted, after the Controller's ready target work and before waiting, completion and test planning. Two batches, one
gate at the end of the stage.

- **Batch P1** (gap, U1 and U2): src about 300 lines (reader 90, route 60, projection 25, callers 40, schema 20), text
  about 10 lines in next.md, SKILL.md step 6, planning-and-delivery.md, tooling 60. Tier 1: `schema:build/check`, artifact
  rebuild, `tests/artifacts`, smoke, owning slice tests, scenario chain.
- **Batch P2** (U4, U3; U5 if ruled): route blocker `dependency-pending` naming the target (proj.ts:285-300 then skips
  it; reader already holds `dependsOn`), targets in planning order (from the same audit); new blocker kind in the
  status schema. About 120 lines plus tests.

Tests: route unit table over every state above (gap, order, disposition, controller-only replacement, research,
terminal, awaiting, test generation, superseded vs accepted anchors, supplement labels); projection tests for the owner
choice; a component test of the reader (drift refusals reuse `$coverage` paths); one public-tool test (plan then accept
in controller-only: `next` = planning with `uncovered`). Scenario rows: the main Demand anchors `ac-1` of two criteria
[R tests/scenarios/wakeflow-scenario-acceptance.chain.ts:1293-1304; tests/governance/ledger/requirement-package.fixture.ts:47-50],
real-environment [R chain.ts:1106]. `card-05/plan-implementation-task` keeps `next` (chain.ts:1348) and adds the
listed gap; `card-06/delivery-chain` keeps `frontiers[0]` (chain.ts:1611,1636,1666); `card-07/escalate-and-resume`
changes `next` to planning (chain.ts:2450); `card-05/test-contract` changes `frontiers[0]` (chain.ts:2613) and then
plans the test as the real-environment no-change path, closing the gap; `card-04/supplement-continuation` and
`card-09/active-projection` to be checked; the review-branch Demand anchors both [R chain.ts:5463]. Count stays 32.
The lab `judgment` archive's pinned adherence counts may move (maintainer-tools.md:702).

Confirmation with `wf metrics next`: in P1, (1) the runtime route gets the planning input; (2) a planning commit with
`lineage.kind: replacement` counts as advancing the replaced target's frontier (U1b); (3) `--since <instant>` on
revision 1 to select archives written after the deployment (archives carry no version, only `archivedAt` [R
tooling/metrics/archive-reading.ts:49]); (4) a property count that must be 0: steps whose `next` was completion or test
planning while the replayed gap was non-empty. Expected on new archives: `not-called-for` with `done = task-planning`
near 0, `named` share up [I]; rerun on the 54 test archives and the real one for the before/after.

## 5. Open points for the owner

1. Where planning ranks: after the Controller's ready target work (recommended; never steals from work in hand, wrong
   only while T1 waits on a same-repository continuation) or first (matches the observed "plan all, then deliver").
2. Real-environment: a criterion with no implementation anchor counts as a gap (recommended; the text already asks for
   one anchor per criterion, planning-and-delivery.md:67-70 HEAD) or controller-only only.
3. Owner-aware choice of `next` in P1 (recommended): it also changes `next` in today's multi-target states.
4. A light "deferred to T1's review" mark on a package (no; revisit if the replay shows refused planning while a
   same-repository target is open).
5. U5: list the admitted target work during an escalation and let `next` name a ready review before the user's turn
   (recommended, P2), or keep the whole-Demand stop.
6. U3 planning order (recommended, P2).

Not doing: no new event family or "planning complete" fact; no new admission rule (test planning stays admitted beside
a gap, completion stays decided by its gates); no change to the post-acceptance route, the snapshot or any persisted
digest; no guess of which repository a criterion belongs to; U6, U7, U8 registered, not changed in 1.4.12 (text covers
U6; U7 and U8 need their own design).
