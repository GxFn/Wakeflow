LAND AFTER 2 FIXES: F1 (an unreadable-facts `next` names `wakeflow_verify` and stays in `nextActions`), F2 (the "plan them" clause)

# 1.4.12 batch N1 - second look at the fix pass (Opus). Lines are the lane's, as patched (base 861919b6).

## 1. Decisions of the fix brief
- M1.1 done: the gap is appended after the target frontiers in every admitted state (`demand-controller-route.ts:732-733`, :748-754).
- M1.2 done: one rule, one comment, code reads like it (`src/kernel/next-projection.ts:280-308`); the reviewer's two edits are its core.
- M1.3 done: disposition over target frontiers only, empty set not "all blocked" (`demand-controller-route.ts:575-588`, used :736).
- M1.4 done, truthful in the K29 note; the code comment over-generalises one clause (nit A).
- M1.5 done: 8 states in `tests/capabilities/observation/status-planning-gap.test.ts` through the tools' `.run` and status;
  kernel table `tests/kernel/next-projection.test.ts:231-324`; route-planning :206, :255 and card-06 turned.
- M2 done: both tests' bodies are absent from the patch (byte-identical to base), only file headers changed; departure 8 corrected.
- M3 done for mutations, status with `demandId` and the page (`demand-controller-route.ts:801-825`); PARTLY for status
  without `demandId`: the Demand row is there, but the workspace-level `nextActions` drops it (F1). The missing-package
  test is at helper level, not through a mutation - reasoned (the stream audit fails first, G17) and acceptable.
- M4 done (`tests/entrypoints/wakeflow-public-mcp-planning-gap.test.ts:246`, MCP, schema admission). S1 done (:138).
- S2 done: sentence removed; no restoration (9 bytes over budget), measured 13,310 / 13,312 bytes, 220 lines.
- Nit N1 done (`docs/references/maintainer-tools.md:701-702`). Nit N2 done (rows in the handback, file out of the patch).

## 2. The rule, once
`next` for a Demand is computed in exactly one place: `routeAndNextOf` -> `deriveNextProjection` -> `movableFrontier`.
Consumers read it: mutations via `deriveDemandRouteNext` (append tool :152, evidence :602, demand context :224), status
`demandView` (`src/capabilities/observation/service.ts:649`), `nextActionInput` (:1392), `activeRouteSection` (:1477),
the page (`src/application/observation/active-projection-facts.ts:205`). The outcome tool only appends a blocker
(`landing-evidence-missing`), it does not choose. The metrics tool calls the artifact's `deriveNextProjection` (same rule,
not the helper: open point 5). No other chooser found (grep of `deriveNextProjection` / `movableFrontier` in src, tooling).

| State (ac-2 unanchored unless said) | Route | Disposition | `next` | Controller on `next` alone |
| --- | --- | --- | --- | --- |
| 1 after the plan | [delivery planning, P] | work-available | prepare, Controller | moves |
| 2 at window, accepted outcome | [import, P] | work-available | import, target | waits for the window (as base) |
| 3 indeterminate outcome | [import, P] | work-available | import, target, +landing blocker in result | as base |
| 4 after import | [review, P] | work-available | review, Controller | moves |
| 5 parked, waiting on user | [review-blocked, P] | blocked | review-blocked, user, no tool | stops for the user (as base) |
| 6 parked, no `waitingOn` | [review-blocked, P] | blocked | review-blocked, Controller, no tool | re-decides on clearance (as base) |
| 7 after accept | [P] | work-available | plan, Controller | plans continuation (N1's gain) |
| 8 two repos, first at window | [import, P] | work-available | import, target | waits; may plan B by text (given up) |
| + rework in progress (probe) | [delivery planning (rework-requested), P] | work-available | prepare, Controller | moves |
| + escalation open (probe) | [decision-required] (no gap) | awaiting-decision | decision, user, continue_demand | stops (as base) |
| + test target open | test frontier, no gap (planning not admitted) | as base | test step | moves; real-env gate counts tested items: not stuck |
| + superseded, replacement unplanned | cannot exist: supersession is the replacement's own plan transition | - | - | - |
| + research Demand | no gap (research) | as base | research completion | as base |
| + continuation (planning required) | [P] only, no `uncovered` | work-available | plan | moves; after it the gap lists supplement items |
| + facts unreadable | route of before N1 | as before N1 | null, Controller, no tool, `planning-facts-unreadable:<r>` | nothing to call (F1) |
| + lone `dependency-superseded` | [delivery planning] | blocked | delivery planning, Controller, no tool | blocker + reference name it (point 7) |
No state found where `next` names a refused step. Two where it names no tool while something can be done (last two rows).

## 3. M3's helper (`demand-controller-route.ts:801-825`)
- Caught: any error with a string `reason` (member/reference drift, missing package, I/O; a reasoned invariant failure
  too - acceptable, the reason is shown and the call has committed). Rethrown: no reason (TypeError etc.) and
  `OperationAbortedError` (it carries `reason: "aborted"`, so that clause is load-bearing; B2 shows the test catches it).
- No pre-commit refusal can pass: the only callers are post-commit (`deriveDemandRouteNext`) and `observeDemand`; plan and
  complete keep their own gates (grep of every caller).
- Route without facts = before N1: empty `uncovered` -> no gap; empty `dependsOn` -> no dependency blocker; post-acceptance
  list falls back to the single frontier; disposition rule equals the old one when no gap exists.
- Status with `demandId`: returns route and that `next` (tested). Page: refreshed with the blocker (tested).
- Status without `demandId` (probe, see 6): the row is `observed`, `disposition: work-available`, `blockerCount: 0`,
  frontier/tool null; `nextActions` loses the Demand (`src/capabilities/observation/decide.ts:369` skips `frontier === null`).
  Readable: `nextActions` had `wakeflow_plan_target_task` for it; damaged: nothing. In an otherwise idle workspace the
  only action becomes `requirement-authoring` (`decide.ts:379-381`): the user is told to write a new requirement.
- At default effort, `next.md` says keep going while the owner is the Controller; a `next` with no frontier and no tool
  gives it nothing to call, and no stop clause fires (owner unchanged, nothing refused): a status loop is likely.
- `wakeflow_verify` is expressible today: frontier null + a tool is the existing `suggestNext` shape and both result
  schemas admit it; verify's `requirement-coverage` gate reads the same coverage packages and reports
  `unavailable: member` through `guarded` (`src/governance/demand/demand-verify-gates.ts:110-121, 305-316`).

## 4. `routeSection` / `activeRouteSection` and `ObservedDemand.next`
- The split moves the active branch verbatim; the only addition is `active.next === null` beside `active.route === null`,
  and both are null together (`workspace-observation.ts:458` sets them in one call). Behaviour-preserving.
- `ObservedDemand.next` is in-memory only; nothing new is persisted or digested. The route is not persisted; its digest
  covers the new members only when present; the post-acceptance digests are pinned (`demand-controller-route-planning.test.ts:72,75`).
- Schema: `uncovered` is optional on `demandFrontier` (not in `required`, `minItems: 1`, never emitted empty) and the
  `dependency-superseded` blocker is a new `oneOf` arm: every older result still validates; no strict reader exists.

## 5. Tests of the fix pass
- My three breaks (each restored, `diff -q` clean):
  B1 the catch returns the normal projection of the route without facts (sends on to completion): unreadable-facts 2 of 2 fail.
  B2 drop `|| error instanceof OperationAbortedError` (kept compilable): unreadable-facts :249 fails, :139 passes.
  B3 `observeDemand` re-projects the route instead of taking the helper's `next`: unreadable-facts :139 fails, status-planning-gap 4/4 pass
  (the "rule once" regression is caught only by the damaged-ledger test - enough, since that is the only divergence).
- Turned-back tests: bodies byte-identical (absent from the patch hunks); headers only.
- The status test goes through the registered tools' `.run` (level 2), M4/S1 through MCP (level 3). No skip, todo, only, retry.
- Budgets: in a 7-file parallel run the slowest tests were 18.5 s (unreadable :139, level 2 file, 90 s budget) and
  11.7 s (MCP file total ~17 s, 30 s budget); not measured alone.
- Gap: no test asserts the workspace-level `nextActions` in the unreadable state (that is how F1 went unseen).

## 6. Findings
F1 (M3, status without `demandId`) `decide.ts:369` with `demand-controller-route.ts:820`. Counter-example: the reviewer's
  damaged supplement member; `wakeflow_status` without `demandId` lists no action for the Demand (probe output in 8).
  Smallest fix: the unreadable form becomes `{frontier: null, owner: controller, suggestedTool: wakeflow_verify,
  blockers: [planning-facts-unreadable:<r>]}`; `decide.ts:369` skips only when frontier AND tool are null, with the
  first blocker (or a fixed code) as `reason` (the reason pattern forbids `_`, so not the tool name). About 10 lines,
  no schema change; update `UNREADABLE_MEMBER_NEXT` and assert the `nextActions` entry in
  `tests/governance/controller/demand-controller-route-unreadable-facts.test.ts:139`. Also settles open point 2.
F2 (S2 follow-up) `assets/agent-text/skills/wakeflow-controller/references/planning-and-delivery.md:80-82`: "plan them"
  has no condition while `next` stays on the open target. In state 5 the only admitted plan is a replacement of the
  parked target, which drops the user's question (the M2 harm, now via text). Smallest true wording: "...anchors them
  yet: plan them when `next` names this step (no target open) - a criterion in another repository is another target,
  ...". Reference only, no skill budget touched; artifact rebuild and `tests/artifacts`.
Nit A `src/kernel/next-projection.ts:284-285` and `status-planning-gap.test.ts:32-33`: "那时规划会被拒" holds for the same
  repository only; in a second repository planning is admitted - the reason it is not chosen is the unknown repository.
  Add "同一仓库里" (or reorder the clause). Not blocking.
Nit B the damaged row shows `blockerCount: 0`, `work-available` (`service.ts:660-664`); with F1 its tool says enough.

## 7. The ten open points
1 fix (F2). 2 fix with F1 (`wakeflow_verify` as the tool; no text needed). 3 nothing (defensive path, G17 unchanged).
4 nothing (in-memory view, checked). 5 register (metrics replay shows `route unavailable`, not the blocked `next`; tooling only).
6 nothing now; a later cleanup may drop `coverAllCriteria` where the gap no longer changes `next`.
7 register: not a dead end - the blocker kind names the step, the reference says "replace that package", and replacing
  a planned target is admitted; but `next` carries no tool. Candidate: in the blocked branch, a lone
  `dependency-superseded` names `wakeflow_plan_target_task` (kernel rule change, next version).
8 truthful (K29 note and handback); see 9 below for "stuck". 9 nothing (one gate per stage, batch W).
10 register with the live round (real Controller session, real-ledger `--since` replay).

## 8. What is given up (item 7)
The K29 note states it correctly and scopes the refusal to one repository. Waiting is not newly stuck: a window that
never returns leaves `next` on the import owned by the target, exactly as before N1, and the window routes in
`nextActions` (stale, cleared, checkout missing) are the recourse; planning the second repository stays admitted and the
reference text allows it. A one-repository target in flight with a dead window cannot be replaced
(`lineage-target-in-flight`) - pre-existing, not N1's.

## 9. What I ran (Node 26.13.1, one scratch copy of the lane tree without `.git`, focused runs, one at a time)
- Unchanged copy: kernel projection, route, route-planning, unreadable-facts, status-planning-gap, MCP planning-gap, review
  service file: 41 of 41, exit 0. Breaks B1-B3 as in 5.
- Probe (deleted afterwards): rework and escalation (rows above); damaged member, status without `demandId`: readable
  `nextActions` = maintenance, 2 window registrations, plan for the Demand; damaged = the same without the Demand.

## 10. Not checked
Tier 1 steps on my side (artifact build, `tests/artifacts`, smoke, scenario chain, Biome, knip, architecture), the metrics
lab replay, the scenario rows' wording, a real Controller session, and per-file timings alone.
