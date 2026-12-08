MUST-FIX 4 / SHOULD-FIX 2 / NIT 2

# 1.4.12 batch N1 - independent review (Opus, xhigh). Lines are the lane's (base 861919b6). `$S` = my scratch root (end).

## Findings

### M1 Refused `next`: rule c names planning that the tools refuse, and the advance loop has no stop for it (items 1, 8)
- `src/kernel/next-projection.ts:298-303` takes the first movable Controller-owned frontier; the gap is Controller-owned and never named
  by a blocker; `src/governance/controller/demand-controller-route.ts:715-719` appends it after the targets and counts it in `disposition`.
- Sequence (real tools, one product repository, ac-1/ac-2, T1 anchors ac-1; walk below). T1's outcome is accepted. That result's `next`,
  and every status read until the import, give `implementation-task-planning`/controller/`wakeflow_plan_target_task`. Planning ac-2 is
  refused for every lineage: none and continuation give `lineage-replacement-required`; a replacement gives `lineage-target-in-flight`
  (`src/capabilities/tasking/decide.ts:166-189`). The indeterminate outcome behaves the same. Base names the import (owner target) in both.
- Text: `commands/next.md:35-37` makes a recorded outcome "a step boundary, not a stop" and sends the Controller on to "the next target to
  plan". The refusal is `precondition-failed` without `details.nextOwner` (`src/kernel/error.ts:257-277`), so no stop of `next.md:28-34`
  fires; `next.md:25-26` sends it back to status, which names the same call. Only `references/planning-and-delivery.md:84-85` says wait,
  and leaving the loop on that sentence goes against the command's own rule.
- How often: once per target whose package leaves a criterion unanchored, from its outcome until the import lands (on every status read
  in between), and again when its review is parked (M2). Two ordinary cases leave a criterion unanchored: the sanctioned one-repository
  split (`planning-and-delivery.md:76-78`: a continuation after the accept), and the miss N1 exists to catch. With two repositories,
  `next` is right only when the criterion belongs to the free repository (row 7). The route cannot tell which.
- False claim, handback 12.4 ("`next.md` ... already matches"): the owner never changes, so that stop never holds. Its lab replay
  (section 9) shows the pattern: the import and the park happened while `next` named planning.
- Smallest fix, from route facts only, tried in scratch:
  (1) `next-projection.ts:298-302`: prefer a Controller-owned frontier among the movable target frontiers only
  (`frontier.target !== undefined`). The gap, which belongs to the whole Demand, then wins only when no target frontier can move.
  (2) `demand-controller-route.ts:719`: compute `everyFrontierBlocked(frontiers, blockers)` over the target frontiers alone, so a Demand
  whose only target is parked stays `blocked`.
  Result: rows 3, 3b, 5 and 7 give base's `next`. Row 6 keeps N1's gain (planning after the accept, not completion), and status still
  lists the gap with `uncovered`. 23 of 26 tests pass; the 3 that fail pin the refused `next` (route-planning 2 and 3, kernel owner-aware).
  Lost: `next` naming planning in a second repository while the first works. Keeping that needs one more fact: whether the pod has a
  product repository with no open implementation target. Planning already reads the pod scope from config
  (`src/capabilities/tasking/service.ts:450`); choose the gap only then.
  Tests to add, each with an unanchored criterion: at the window, indeterminate, and parked waiting on the user.

### M2 Fixture change hides the 1.4.8 stop: a review parked waiting on the user now sends the Controller to plan (items 5, 10)
- The 1.4.8 test `tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts:274-276` (asserts owner user at
  :320) and `tests/governance/controller/demand-controller-route.test.ts:410-413` (asserts `blocked`, owner user) now anchor every criterion.
- With the default package (ac-2 unanchored), the same decision gives `implementation-task-planning`/controller, `[external-condition]`,
  route `work-available` (row 5); base gives owner user and `blocked`. The only admitted plan replaces the parked target. That drops the
  parked review and the user's question from the route, and lists ac-1 as uncovered again.
- `tests/governance/controller/demand-controller-route-planning.test.ts:247-273` only parks without `waitingOn`. So the handback's
  departure 8 ("the gap's own behaviour in those states is asserted in the new route-planning file") is false for a waiting-on-user park.
- Fix: M1 (2) restores it. Keep one test with ac-2 unanchored that asserts owner user and `blocked`.

### M3 A call fails after its effect landed: post-commit `next` and status now read the ledger's requirement texts (item 2)
- `demand-controller-route.ts:768-787` reads `readDemandPlanningFacts` (supplement members and packages):
  - after every commit, via `deriveDemandRouteNext` (`src/application/command/demand-append-tool.ts:152`,
    `src/capabilities/evidence/service.ts:602`, `src/capabilities/demand/context.ts:224`);
  - in `observeDemand` (`src/application/observation/workspace-observation.ts:456`).
- Counter-example (scratch probe, base against N1): an accepted Demand gets a supplement via continue_demand, then that supplement's
  requirement member is overwritten in the ledger (supplements are not verified again when the Demand opens).
  - N1: the `record_evidence` apply fails `precondition-failed/member $record/documents`, yet the evidence landed (entries 1 -> 2). The
    retry fails the same. `wakeflow_status` with the demandId errors `demand-unavailable` (causeReason `member`).
  - Base: both calls return the evidence, and status returns the route.
- Changed results in that state:
  - these fail after their commit: prepare_delivery, record_delivery_outcome, rearm_delivery, import_target_result, both review decisions,
    record_evidence, continue_demand;
  - wakeflow_status shows the Demand `unavailable` and errors with its demandId; the page refresh fails too.
  - Unchanged: plan_target_task refuses before its commit; complete and cancel build no route once terminal.
  - A live target's missing package does the same (`src/governance/demand/demand-planning-facts.ts:45`).
- Before N1 only the snapshot read could fail after a commit (G17). The trigger needs a damaged ledger; roadmap §3 admits it because the
  fix is small (about 8 lines): in `deriveDemandRouteNext`, catch a reasoned facts-read error and return `blockedNext([reason])`, so the
  commit is reported. In `observeDemand`, do the same or keep `unavailable` (the refusal reference sends that to `wakeflow_verify`).

### M4 The cap of 20 labels: no test would notice it removed (items 3, 6)
- `demand-controller-route.ts:205,556` cut the list to 20; `wakeflow-status-result.schema.json:1842` admits at most 20. Break B1 (cap 21)
  survives (route-planning, planning-facts and MCP files, 10 of 10). Removing the slice passes the tests too; in use, every status result
  for such a Demand would then fail `output-boundary/result-schema` (`src/kernel/tool-registry.ts:101`).
- Fix: one case with 21 unanchored criteria; assert the first 20 labels in set order, and that status admits the result. With 21 a
  Controller sees ac-1..ac-20 and no count; the 21st appears once those are planned (handback 12.3).

### S1 `supersededByTargetTaskId` is never checked against a different target (item 3)
- `demand-controller-route.ts:400`. Both tests use one repository where T2 replaces T1 and depends on it, so the value is the blocked
  target (`demand-controller-route-planning.test.ts:376`, `wakeflow-public-mcp-planning-gap.test.ts:160`). Break B9 (value set to
  `target.targetTaskId`) survives, 10 of 10. Fix: T2 in a second repository depends on T1, T3 replaces T1; assert T3.

### S2 Ruling 5: waiting for the accept belongs in the tool result, not the text (item 8)
- `references/planning-and-delivery.md:84-85` exists because `next` names the refused call (M1); a route that does not name it carries
  this. Remove it with M1's fix. The paragraph's other two points are new procedure for a new output and pass ruling 5.

### N1 `nextPastGap` is zero by construction (item 7)
- `tooling/metrics/next-adherence.ts:428-436`: with the facts, a non-empty admitted gap means the gap frontier exists and precedes
  completion and test planning, so `next` is never one of those; without the facts it is null. It guards against a later reordering only
  and cannot show the state before N1 (that needs the old `next` alongside the new facts). Say so in maintainer-tools section 33.

### N2 The patch does not apply on the dev head (merge note)
- `git apply --check` on `dev/1.4.12` (1dbb633b) fails at `docs/references/scenario-acceptance.md:21` (D0 part 2 rewrote those rows);
  every other file applies (checked with that file excluded). Redo its three rows by hand at merge.

## Items checked
- 1 and 2: M1 with M2; M3.
- 3: B1 and B9 survive (M4, S1). B6 (admission predicate dropped) is caught by route-planning 5. B8 (owner preference over all
  frontiers, not the movable ones) is caught by route-planning 3 and two kernel cases. Not tried by me but asserted: superseded anchors
  not counted (route-planning 1); accepted packages counted and supplement labels kept (planning-facts 2).
- 4, checked, holds: the persisted route comes from `buildDemandPostAcceptanceRoute`, which the patch does not touch. Base and N1 give the
  same digests (controller-only `c0236d97…54dd`, real environment `1b96098d…a487`). `implementationPlanningAdmitted`
  (`demand-aggregate-state-model.ts:467-475`: no pending retest, no current test target) is the transition's two conditions (`…-lifecycle.ts:402`).
- 5: delivery `service.test.ts:370,520`, `host-assets.test.ts:610`, the callback test `:107`, and route tests `:257,278,337,522` were about
  completion, landing, H15 or rearm. They hide nothing beyond M1, which route-planning 2-4 pin as intended. The 1.4.8 test and route
  test `:413` hide M2.
- 6, checked, holds: no reader is strict. `admitResult` checks the result on the producer side; there is no outputSchema. `tooling/`
  (lab, census, metrics), the artifact tests and the smoke do not parse frontier members or blocker kinds (grep). For 21 criteria, see M4.
- 7: the replacement rule is right. Its kinds cover every replaceable phase's frontier (planned and rework -> delivery planning; rejected
  -> rearm; answered escalation -> result review; parked -> review-blocked). A replacement counts as `named` when `next` named the
  replaced target's frontier, which is the tool's own definition. `--since` uses revision 1's `at` (a number, `archive-reading.ts:123`),
  and the command line validates it. Older artifacts, read only: `loadOptional` and `optionalFunction` give null for a missing module or
  export, then the two-argument route. The dev head's artifact has neither member and the old signature; I did not replay it.
- 8: Step 6 keeps its meaning. "Acceptance-criteria items" loses the section name, but the schema fixes `sectionAnchor`. The skill is at
  13,310 of 13,312 bytes, so the next sentence needs a budget step. Ruling 5: S2.
- 9, checked, holds: no changed core file names a host, transport or window fact in code (one kernel comment says "window" for the
  target's owner). The projection already held rules (H15, and 1.4.8 at `next-projection.ts:330-341`); rule c is one more over the
  table's owner column, so it stays a rule in the kernel as before. Moving it is out of N1's scope.
- 10: a pending retest beside a gap needs no test before landing: the route uses the transition's predicate, and dropping that call is
  caught (B6). Must close before landing: the M1, M2 and M4 tests. Status cost: every status now reads each open Demand's requirement
  and supplement texts (4 MiB cap each). Measure it once on a test workspace with several Demands; I did not.

## Walk of item 1
Real tools in `$S/n1` and `$S/base` (the patch reversed). `next` from the call's result and from status; plan = `wakeflow_plan_target_task`
for ac-2 over MCP. Key: P = implementation-task-planning; RR = `lineage-replacement-required`; IF = `lineage-target-in-flight`;
none/cont/repl = lineage none, continuation, replacement of T1.

| Moment | `next` N1 | `next` base | Plan for ac-2 | What the text makes the Controller do |
| --- | --- | --- | --- | --- |
| 1 planned | delivery planning; P listed | same, no P | none/cont RR; repl admitted | prepares T1; the one admitted fix goes unnamed |
| 2 prepared | record outcome | same | none/cont RR; repl IF | records the outcome |
| 3 at window, accepted | P, Controller | import, target | none/cont RR; repl IF | plans, refused, status, same `next`; no stop fires |
| 3b indeterminate | P, [landing-evidence-missing] | import, same blocker | as 3 | as 3; the landing problem leaves `next` |
| 4 imported | review | same | none/cont RR; repl IF | reviews |
| 5 parked, waits on user | P, [external-condition] | review-blocked, user | none/cont RR; repl admitted | plans, not asks; repl drops the question |
| 6 accepted | P | completion preflight | none: continuation required; cont admitted | plans the continuation (N1's gain) |
| 7 two repos, A at window | P | import, target | A: none/cont RR; B: none admitted | right only if ac-2 belongs to B |
| 3, 3b, 5, 7, M1 fix | as base | - | - | stops at the window or for the user; status lists the gap |

## Checklist (committed copy at 861919b6; the patch does not touch it)
- RC-01 not triggered: only the status result schema changed, an output; no persisted schema, event or record changed.
- RC-02 not triggered: nothing new is listed and there is no new file kind; the facts read named ledger members.
- RC-03 not triggered: no request schema or tool description changed.
- RC-04 yes: request shapes are unchanged; an old session reads the new `next` alike (M1 hits it too); `next.md:10-12` reloads on a new version.
- RC-05 not triggered.
- RC-06 triggered (`next` order): no layout changed. The page marker carries `next` (`active-projection-facts.ts:212-218`), so an
  in-flight Demand's page changes at the next mutation or reconcile (roadmap §7). Not walked from 1.4.11: not checked.
- RC-07 triggered (post-commit tail): the refresh still runs first (`demand-append-tool.ts:133-152`), but the tail can now throw: M3.
- RC-08 not triggered.
- RC-09 not triggered.
- RC-10 triggered in spirit: `archive-runtime.ts` loads two more artifact modules by name, optionally (item 7); smoke not rerun by me.
- RC-11 not triggered: the new text claims no host behaviour.
- RC-12 not triggered.
- RC-13 not triggered.
- RC-14 not triggered: no budget constant or pinned sentence changed (SKILL.md is 2 bytes under its budget).
- RC-15 triggered: the new sentences name no host or transport; I did not compare the two rebuilt artifacts (no artifact build allowed).
- RC-16 triggered: no text still states an old rule, but `next.md:35-37` now leads into the refused call (M1).
- RC-17 not triggered: the new tests import their subjects and read no paths.
- RC-18 triggered (a new module and exports): the handback's tier 0 (`run-HPTJXF`) passed knip and the registries; I did not rerun it.
- RC-19 checked, holds: the added src comments sit before statements (script over the patch).
- RC-20 not triggered: no `fs.cp` and no copied permission bits in the new tests.
- RC-21 does not apply: nothing is committed; the lane's own rebuild sits under `plugins/`, and the maintainer rebuilds.
- RC-22 not triggered: no import-only reorder (patch read file by file).
- RC-26 checked, holds: the new tests build states through the tools' `.run` and MCP; no direct event or record writes (grep).
- RC-27 not triggered: this is the first review round.
- RC-23 not triggered: no gate receipt is cited for these bytes.
- RC-24 not triggered: no version change.
- RC-25 checked, holds: the added docs lines use product terms only, with no path or identifier.

## What I ran
Node 26.13.1, in my copies only. `$S` = `<scratch>`. Each run was `npm run --silent test:typescript:focused -- <files>`.
- Copies: `$S/n1` is `cp -c -R` of the lane (its `.git` file removed); `$S/base` is the same with `patch -R -p1 < n1.patch`.
- Walk: probe `tests/review-scratch/n1-walk.test.ts` (fixtures' `.run`, then MCP status and plan calls; the two-repository case edits that
  fixture's config). N1: `$S/review-n1-walk.log`; base: `$S/base-walk.log`; both exit 0.
- M1 fix: the two edits in `$S/n1`, then the walk and the kernel projection, route, route-planning and MCP planning-gap files. 26 tests,
  23 pass, 3 fail as named (`$S/review-n1-fixa.log`). Sources restored; `diff -q` against the lane shows them identical.
- Post-commit and digest probes (`n1-postcommit.test.ts`, `n1-digest.test.ts`) on both trees: `$S/review-n1-postcommit.log` and
  `$S/review-base-postcommit.log`; output as in M3 and item 4.
- Breaks B1, B6, B8 and B9: a one-line edit each in `$S/n1`, run against the route-planning, planning-facts, MCP and kernel files.
  Results as stated; each source restored and checked with `diff -q`. Output read, not kept.
- `git apply --check` of `n1.patch` in the dev worktree: fails at `scenario-acceptance.md:21`; applies with that file excluded.
- Read only: the dev head's committed artifact (no `demand-planning-facts.js`, no `implementationPlanningAdmitted`, two-argument
  `buildDemandControllerRoute`). No artifact build, no gate, no `--changed` run, no live session.
