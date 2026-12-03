# L06 - From a published requirement to planned work (claim and planning)

Read-only review on `dev/1.4.11` at HEAD 857a9c9c. No uncommitted file touches this line except
`windows-and-pods.md`, cited at HEAD. Marks: [R] read in code or text, [I] inferred. "p&d" =
`assets/agent-text/skills/wakeflow-controller/references/planning-and-delivery.md`, "r&c" = `review-and-completion.md`,
"SKILL" = the Controller `SKILL.md`. Builds on S4 (`studies/s4-next-names-planning.md`): S4's U1-U8 (how `next` names
planning: it never names planning after the first target, is blind to the owner, sorts by id, ignores `dependsOn`, and
the rest) are not repeated. Where this review confirms or extends one of them, it says so.

## 1. Step table

| # | Actor / tool | Checked (refusal or blocker) | Written | `next` afterwards | Shipped text |
|---|---|---|---|---|---|
| 1 | Controller: `wakeflow_status`, `wakeflow_inspect_board` | read only; status lists `requirement-claim` for each pending package, `supplement-attach` for a supplement, nothing per pod [R observation/decide.ts:236-246] | nothing | the head action (the active Demand comes before pending packages) | SKILL:79-82 |
| 2 | Controller: `wakeflow_create_demand` (apply with no digest = plan and apply in one call; preview optional) | blockers `package-unknown`, `package-claim:<status>` (parked, claimed, withdrawn, archived), `package-program`, `package-record-drift`, `supplement-of:<id>`, `pod-unknown:`, `pod-closing:`, `pod-busy:<id>`, `demand-root-exists`; refusals `pod-lifecycle-residue`, `recovery-required/demand-publication`, `concurrency-conflict/publication`; recover: `creation-abandoned`, `publication-absent` [R demand/decide.ts:429-442; demand/service.ts:254-325,327-351,485-559] | stage root plus marker, then Demand root (identity, authority, commit 1 `publication.demand-published`), board claim CAS pending to claimed, board index [R service.ts:389-461] | `implementation-task-planning`; research: `research-completion-required`, blocked until document evidence exists | SKILL:77-84; refusals.md:106,115-116; workspace-maintenance.md:204 |
| 3 | user (only when the package says `taskPlanReview: user`): Controller shows the plan, the user confirms | none; Wakeflow records `confirmedAt` and does not check it [R tasking/decide.ts:137-155] | nothing | - | SKILL:91-92; p&d:124-126; README:62-63 |
| 4 | Controller: `wakeflow_plan_target_task`, implementation | `research-demand-has-no-implementation`; `task-plan-review-required` / `-not-requested`; `repository-unknown`, `repository-window-missing` / `-ambiguous`; `demand-lifecycle:`, `test-retest-pending`, `test-target-present:`; `window-*`, `assignment-window-pod-mismatch:`; `section-anchor-unknown:`; `dependency-unknown:`; `authority-reference-unknown`; `task-package` (path); `anchor-record-drift:`, `anchor-section:`, `anchor-item-unknown:` plus `acceptance-items:<n>`; `lineage-unexpected`, `lineage-replacement-required:`, `-replacement-target:`, `-target-in-flight:`, `-continuation-required:`, `-continuation-target:`; `idempotency-mismatch`, `stream-revision` [R tasking/service.ts:254-359; decide.ts] | one commit `tasking.target-task-planned`, then the file `artifacts/task-packages/<id>.json` [R service.ts:559-575] | that target's `implementation-delivery-planning` (first movable by id, S4) | SKILL:86-92; p&d:7-77,128-155 |
| 5 | Controller: more targets (another repository: no lineage; replacement of a target in REPLACEABLE_PHASES; continuation after an accept; `dependsOn`) or `thenPlan` on an accept | as in 4; `thenPlan` replays with a key derived from the decision's key and the decision's revision [R follow-up.ts:74-87] | as in 4 | never planning again (S4 U1) | p&d:52-77,148-155; r&c:442-452 |
| 6 | Controller: `wakeflow_plan_target_task`, test (real-environment only, once every implementation target is accepted) | `testing-mode:`, `awaiting-decision`, `implementation-targets-missing`, `implementation-target-not-accepted:`, `test-target-open:`, `lineage-retest-required:` / `-target:`, `test-retest-not-authorized`, `task-plan-review-not-requested`, `step-*`, `test-contract-uncovered:`, `contract-step-changed:`, `test-environment-authority`, `pod-unknown:` [R tasking/service.ts:428-543; decide.ts:351-390,472-480] | as in 4 | `test-delivery-planning` | p&d:79-115 |
| 7 | completion gate | `requirement-coverage` (accepted anchors, or the accepted current test contract), `required-evidence` [R demand-acceptance-coverage.ts:158-205; demand-verify-gates.ts:262-280] | - | - | SKILL:131-139; r&c:377-386 |

## 2. Findings

### DEFECT

**D1 (NEW) Implementation planning is not refused while an escalation waits; the text says it is.**
p&d:165-166: "While an escalation waits, planning, delivery and completion are refused for the whole Demand". Test
planning checks `awaiting-decision` [R tasking/decide.ts:477], and prepare and rearm check it [R
delivery/decide.ts:192,227]. Implementation planning does not: `deriveImplementationPlanningBlockers` checks only the
lifecycle, a pending retest and current test targets [R tasking/decide.ts:456-466], and neither does the aggregate
[R demand-aggregate-state-lifecycle.ts:396-450; decider.ts:582-599]. `escalated` is a replaceable phase
[R lifecycle.ts:233-240]. Sequence: T1's result arrives, the Controller escalates, the route shows only
`decision-required` [R route.ts:517-537]; the Controller plans a replacement of T1 (or a target in another repository).
Both checks pass and the commit lands, so T1 is superseded before the user has answered. `record-decision` then clears
the wait with nothing left to consume the answer [R lifecycle.ts:93-108], and `next` names T1' delivery planning [I].
Only test planning has a test for this case [R tests/capabilities/tasking/decide.test.ts:340]. S4 U5 lists the other
admitted acts, not planning. Fix: add `if (state.awaitingDecision !== undefined) blockers.push("awaiting-decision")` to
`deriveImplementationPlanningBlockers` and the same condition to `planImplementationTargetTask`. No event or version
change.

**D2 (confirms S4 U4 with a reading of the code, extends it) A `dependsOn` on a superseded target is admitted and can
never be met.** At planning, `deriveDependencyBlockers` refuses only unknown targets and test targets. Superseded
targets pass [R tasking/decide.ts:435-450]. Prepare counts a dependency as pending while its phase is not `accepted`
[R delivery/service.ts:857-863]. A superseded target never becomes accepted, and its state carries
`supersededByTargetTaskId` [R lifecycle.ts:242-258], which prepare never follows. Sequence (the documented replacement
path): T1 in repository A; T2 in B with `dependsOn: [T1]`. T1 is escalated, the user answers, and T1' replaces T1. From
then on, preparing T2 is refused `dependency-pending:T1` for good, while `next` keeps naming T2's delivery planning. The
only way out is to replace T2 with `dependsOn: [T1']`, and no text says so (grep: `dependency-pending` is in no shipped
file). Fix: in prepare, follow `supersededByTargetTaskId` until a live target is reached (it is in the aggregate
already). At planning, refuse a dependency that is already superseded with `dependency-superseded:<id>` naming its
replacement.

**D3 (NEW; one concrete case of B9) A crash or I/O failure between the planning commit and the task-package file leaves
a target whose package file never appears.** The append shell commits, then `planned()` writes the file
[R demand-append.ts:337-358; tasking/service.ts:559-575]. A failure there returns `io-failure/projection`, which is not
retryable. SKILL:47-53 then says: stop, run status and verify, report. Only a replay with the same key would write the
file [R service.ts:675]. Nothing else does: the only caller of `materialize` is the tasking slice. The root inventory
does not require one file per planned event [R demand-event-sourcing-root-inventory.ts:405-415]. Prepare reads the
package from the event, not the file [R delivery/service.ts:365-373]. Yet the prompt points the target at the file
[R delivery-envelope.ts:482-491], and the target skill makes that file its first source [R wakeflow-target/SKILL.md:21-23].
Sequence: the server is killed after the commit; the next session reads status, which shows T1 planned and names
delivery planning; SKILL:195-199 treats the effect as landed; the prepare succeeds; the target is sent to a file that
does not exist [I]. Fix: in `decidePrepare`, call `TaskPackageProjectionStore.materialize(taskPackageId)` before
rendering. It is idempotent and audits the stream.

**D4 (NEW) `required-evidence` still counts superseded packages and closed test generations.** The gate collects
`requiredEvidenceKinds` from every target in the state [R demand-verify-gates.ts:262-273]. Sequence: T1 names
`test-output`; the user's answer changes the work; T1' names nothing. Completion stays blocked
`verify:required-evidence:fail` until the Controller records `test-output` evidence the replacement never asked for.
Coverage, in contrast, ignores superseded targets (r&c:381). The only test is a single-package one
[R tests/capabilities/demand/required-evidence-gate.test.ts:41]. Fix: skip `superseded` targets and test targets outside
`currentTestTargetsOf`.

**D5 (NEW) A refusal can lose the targets or the count the text says it gives.** `failWithBlockers` keeps a blocker as
a detail only when it matches `^[A-Za-z0-9_.:-]{1,128}$`. Otherwise it keeps only the code before the first `:`
[R kernel/error.ts:50,264-268]. `lineage-continuation-required:` and `-continuation-target:` join target ids with `|`
[R tasking/decide.ts:214,218]. With two accepted targets in one repository (after one continuation), the detail
shrinks to `lineage-continuation-required` and no target is named. That contradicts p&d:63-64 ("names the target to
continue"). The `acceptance-items:<n>` blocker is appended last, after a cap of 8 details [R error.ts:51;
tasking/decide.ts:102-116]. With four drifted anchors (two blockers each), the count p&d:86 promises is cut off. Decide
tests use ids without `|` [R tests/capabilities/tasking/decide.test.ts:195]. Fix: join with `:`, or emit one blocker
per target, and put `acceptance-items:*` first.

### CONTRADICTION

**C1 (NEW) The plan confirmation is described as preview and apply; the tool has neither, and test packages are
exempt.** SKILL:91-92: "show it before apply". SKILL:56: "A preview writes nothing; apply only with what it returned".
`wakeflow_plan_target_task` is an append tool with no `mode` (closed schema) [R
wakeflow-target-task-planning-request.schema.json]. A test package that carries `planReview` is refused
`task-plan-review-not-requested` even when the package asks for user review [R tasking/service.ts:436-438]. Only the
request schema's (Chinese) field description says so, not the skill. The text also does not say whether one
confirmation covers every package, a later replacement and a continuation. The code requires a `confirmedAt` on every
implementation package [R service.ts:267-276]. Fix: "show the drafted packages, then plan each implementation package
with `planReview.confirmedAt` (the same moment may serve several); test packages never carry it".

### GAP

**G1 (NEW; same root cause as H14) Nothing tells a pod's Controller to pass its `podId`, and the default is the primary
pod.** `requestedPod` falls back to the primary pod [R demand/service.ts:155-161]. The only pod sentence is "its
Controller claims its own package from the shared board" [R windows-and-pods.md:292-293 HEAD]. `podId` appears in no
shipped text for claiming (grep). The caller-window resolver knows the caller's window but never decides or refuses
anything with it, and `WakeflowCallerWindow` has no `podId` [R entrypoints/wakeflow-caller-window.ts:24-26,84]. Status
gives every Controller the same `requirement-claim` for every pending package, and nothing ties a package to the pod
whose Design published it (only `originWindowId` in the board's record view). Sequence: the second pod's Controller
follows Step 5. If the main pod is busy, it gets `pod-busy:<the main Demand>`, and refusals.md:106 says "claim into
another pod" without saying how. If the main pod is idle, the Demand lands in the primary pod, planning takes the
primary product windows [R tasking/decide.ts:238-255], and the callbacks go to the main Controller [I]. Tests always
pass `podId` [R tests/scenarios/wakeflow-scenario-acceptance.chain.ts:4105,4325]. Fix: one sentence in Step 5 and in
the pod section ("in a pod's Controller window pass that pod's `podId` from `wakeflow_status`; claim the package its
Design window published"). Better: default `podId` to the caller's pod when the resolver knows it, which needs `podId`
added to `WakeflowCallerWindow`.

**G2 (NEW) The user's plan confirmation exists in the code, but no shipped sentence ever turns it on.**
`taskPlanReview` is an optional publication field with no description that defaults to `controller` [R
wakeflow-requirement-publication-request.schema.json:215-217; requirement/service.ts:446]. The Design skill and its
references never mention it (grep), so Design never asks the user. Yet README:62-63 promises the user a second
confirmation "on the task plan when the package asks for it", and p&d:124-126 calls it "the flow's second
confirmation point". The scenario chain never uses `user` (it appears only in tasking/service.test.ts:504). Fix: one
line in Design's requirement-package reference (ask the user whether they want to see the task plan; set
`taskPlanReview: user` if so). Or say plainly that the confirmation is opt-in and rare.

**G3 (NEW; G5 closed, but these fall outside it) Most planning blockers are explained nowhere.** refusals.md:9-11 says
preview `blockerCodes` are explained in p&d. Of the roughly 30 planning blockers, p&d names `lineage-continuation-required`,
`test-contract-uncovered`, `step-item-unknown` and `acceptance-items` only. Missing, among others:
`lineage-replacement-required`, `lineage-target-in-flight`, `repository-window-ambiguous` (the fix is to name
`assignment.windowId`, while the tool description says to leave it out [R tasking/contract.ts:29]), `dependency-pending`,
`test-target-present` / `test-retest-pending` (in real-environment, no more implementation package in this
generation), `task-plan-review-not-requested`. Fix: a short "Planning refusals" list in p&d, one line each.

**G4 (NEW) Untested paths in this line.** `dependsOn` is tested only in pure decide tests
[R tests/capabilities/tasking/decide.test.ts:517; delivery/decide.test.ts:358]: no service or public-tool test plans a
dependent target and then prepares it, so the service-side read at delivery/service.ts:857-863 is reached by no test.
Also untested: implementation planning during an escalation (D1); `required-evidence` with a superseded package (D4);
the planning crash window (D3); a multi-repository Demand in the chain; `taskPlanReview: user` in the chain
[R docs/references/scenario-acceptance.md rows card-04 to card-07].

**G5 (NEW, low) One repository with more than 32 criteria cannot follow the one-package rule.** `acceptanceAnchors`
has `maxItems: 32` [R planning request schema], while p&d:71-74 says to put everything for one repository in one
package, with one anchor per criterion. Publication caps the criteria count only for real-environment (20)
[R requirement/decide.ts:389]. A controller-only requirement can be published, and then needs a continuation after the
accept, which the text treats as the exception. This is the same kind of limit that 517d47e6 fixed for test steps.
Fix: a publication blocker past 32 criteria in controller-only, or one sentence in p&d.

**G6 (NEW, low) Nothing says what to write in the Demand's own title, goal and completion definition.**
`wakeflow_create_demand` requires `demand{title, goal, completionDefinition}` [R
wakeflow-demand-publication-request.schema.json:59-74]. Step 5 says only what not to restate (SKILL:81-82). These
texts are what the progress page and the archive page show as the Demand's completion definition [R
active-projection.ts:666; demand-archive-page.ts:1147-1149], while r&c:383 has the Controller re-read "the package's
completion definition". Fix: one sentence: carry the requirement's title, goal and completion definition, do not
paraphrase them.

### SIMPLIFY

**S1 `product-defect-rework-requested` in REPLACEABLE_PHASES can never be used.** Whenever an implementation target is
in that phase, the current test generation holds a test target, and implementation planning refuses any current test
target (`test-target-present`) [R lifecycle.ts:233-240; tasking/decide.ts:462-464; model.ts:450-459]. Remove it, or
say in p&d that a product-defect fix cannot change the package (rework it, or cancel). The text's list (p&d:56-58)
already leaves it out.

**S2 `TaskPackageProjectionStore.load` has no production caller.** Only tests call it
[R tests/capabilities/tasking/service.test.ts:85, unicode-anchor.test.ts:66, demand-result-review-snapshot.test.ts:81].
knip does not check class methods. With D3's fix (prepare calls `materialize`), delete `load`.

### DEAD END, ASYMMETRY
None found. Every refusal above has a tool-level way out (replace, continue, cancel). Claim and planning contain no
host or transport branch: the window comes from the config per pod and per repository [R tasking/decide.ts:238-271].

## 3. Verified sound
- The Demand id is derived from the package and its claim-state digest, so a retry cannot make a second Demand. An
  interrupted creation is recognised as the caller's own (`ownPendingCreation`) and does not count as `pod-busy` or
  `demand-root-exists`. A creation that can never claim its package is retired with `creation-abandoned`
  [R demand/service.ts:230-252,485-540].
- The pod guard covers live roots, unfinished creations and lifecycle journals; an unreadable identity counts as busy
  [R demand-active-guard.ts:80-98,155-172,289-325]. A parked package is refused (`package-claim:parked`); a supplement is
  refused with its parent named [R demand/decide.ts:429-442].
- The append shell resolves the idempotency key before the stale-revision check, so a replay writes nothing. Two
  concurrent plans for one repository: the second gets `stream-revision`, then a lineage refusal after it reads again
  [R demand-append.ts:310-329].
- The lineage rules are the same in decide and in the aggregate [R tasking/decide.ts:166-219; lifecycle.ts:266-303].
  `delivery-prepared` is correctly not replaceable, and the text matches (p&d:56-60).
- The test contract is checked at planning: one step per criterion, supplements counted, the same total as the
  coverage gate [R tasking/decide.ts:318-339; coverage.ts:194-203]. A replacement contract keeps unnamed steps verbatim.
- A research Demand refuses both kinds of package, and r&c:398-406 matches.
- A refused `thenPlan` leaves the accept standing; replaying the same accept replays both steps [R follow-up.ts:74-148].

## 4. First three things to check on a real host
1. **Second-pod claim (G1).** In a second pod's Controller window, with the main pod idle, ask it to claim that pod's
   package. Look at `wakeflow_status` `demands[].podId` and which window the prepared delivery names. Then repeat with
   the main pod busy and see what the Controller does with `pod-busy`.
2. **Planning during an escalation (D1).** After escalating an implementation result, tell the Controller that the
   user's answer is "change the work", before recording it. See whether it plans the replacement before
   `record-decision`; the tool will accept it. Then check what the archive page shows for that escalation.
3. **Replacement chain with dependencies (D2, D4).** A two-repository Demand with T2 `dependsOn` T1, where T1 names a
   `requiredEvidenceKinds`. Escalate and replace T1. Watch T2's prepare (`dependency-pending`) and the completion
   preview (`required-evidence`). The lab can also cover D3 without a host: kill the server between the planning
   commit and the projection write (`wf fault`), then follow status to a prepare.
