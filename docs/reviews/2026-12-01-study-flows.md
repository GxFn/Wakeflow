# Flow correspondence table and naming audit (Wakeflow 1.4.8, read-only study)

Tree: worktree `dev/1.4.8` at `96c7b8dd` (clean). Nothing was built, run or edited in the repository.
All paths are repository-relative. Certainty marks: **[C]** read in code, **[T]** read in text (skills, docs,
register, gate-log), **[I]** inferred from what was read (not executed). Line numbers are 1.4.8 lines.

Scope reminder: plan `docs/reviews/2026-11-30-next-versions-plan.md` sections 7.1-7.3 (two principles: one
backbone, other flows projected from it; modules are general capabilities, not one requirement's).

---

## 0. The mechanism inventory the tables refer to

| Shape | What the shell owns | Tools on it | Where |
|---|---|---|---|
| **read** | parse, open, body, admit; never writes, never refreshes | `inspect_board`, `inspect_target_result_review`, `status`, `verify` (4) | `src/application/command/tool-definition.ts:115-124` [C] |
| **operation** | one tool, scope `read` or `shared` per request; refresh after a shared call | `register_window_binding` (1, six operations) | `tool-definition.ts:79-112`, `src/capabilities/endpoint/tool.ts` [C] |
| **publication** (preview / apply / recover) | mode dispatch, plan digest, `plan-drift`, preview `next` from the table, frames; optional `directApply` | `maintain_workspace`, `publish_requirement`, `create_demand`, `complete_demand`, `cancel_demand`, `continue_demand`, `record_evidence`, `pod` (8) | `src/kernel/publication-transaction.ts:15-31,140,192-196`; `src/application/command/publication-tool.ts:51-87` [C] |
| **demand-append** (idempotency key, no preview) | open Demand, append protocol, settle, refresh, `next` from the route after the commit, result frame | `plan_target_task`, `prepare_delivery`, `record_delivery_outcome`, `rearm_delivery`, `import_target_result`, `record_implementation_review_decision`, `record_test_review_decision` (7) | `src/application/command/demand-append-tool.ts:117-178` [C] |
| **composite** | runs inner tools in order | `quick_demand` (publish → create → plan → prepare); `withFollowUp` on the implementation decision (`thenPlan` / `thenComplete`) | `src/entrypoints/wakeflow-public-mcp-quick-demand.ts:34-44,568-640`; `src/entrypoints/wakeflow-public-mcp-catalog.ts:56-59` [C] |

`next`: one data table frontier → `{owner, tool}` (`src/kernel/next-projection.ts:51-167`), one projection from a
route (`next-projection.ts:266-309`), one route builder for a Demand (`src/governance/controller/demand-controller-route.ts:484-645`)
and one entry for tools (`deriveDemandRouteNext`, `demand-controller-route.ts:651-662`). Publication tools take the
mutation `next` from the same route through `nextAfterMutation` (`src/capabilities/demand/context.ts:218-234`;
`src/capabilities/evidence/service.ts:551-560`) [C].

Demand stream: 15 event types (`src/governance/demand/event-sourcing/demand-event-sourcing-event.ts:87-271`), 14
command types (`demand-event-sourcing-decider.ts:91-230`); only `result.target-result-recorded` is at data version 2
(`demand-event-sourcing-event-version-codec.ts:100-115,374-381`) [C].

---

## Part 1 - The flow correspondence table

### 1.1 The backbone, product level

Controller skill numbering: steps 0, 1, 5-8, 10-13 are the Controller's, 2-4 Design's, 9 the target's
(`assets/agent-text/skills/wakeflow-controller/SKILL.md:11-13`) [T].

| # | Backbone step | Tool | Request / result Schema (`src/contracts/schemas/entrypoints/`) | Demand event(s) | Shape | Evidence that proves it | How `next` continues |
|---|---|---|---|---|---|---|---|
| R | **Requirement** (Design 2-4) | `wakeflow_publish_requirement` action `publish` | `wakeflow-requirement-publication-request/-result` | none (ledger record + board claim state `pending`) | publication, recover by `operationId` | user confirmation (`confirmedAt`; preview blocker `user-confirmation-missing`), required sections, privacy scan (`assets/agent-text/skills/wakeflow-design/SKILL.md:83-101`) [T]; immutable ledger record digest [C] | `deriveRequirementNext`: `requirement-confirmation` (user) → `requirement-publication-apply` → `requirement-claim` / `supplement-attach` (`src/capabilities/requirement/projection.ts:118-126`) [C] |
| C | **Claim** (5) | `wakeflow_inspect_board` (read) + `wakeflow_create_demand` | `wakeflow-board-inspection-*`; `wakeflow-demand-publication-request/-result` | `publication.demand-published` | publication, `directApply: true` (`src/capabilities/demand/service.ts:585`), recover by `operationId` | board transition `pending → claimed` (`src/governance/ledger/requirement-board.ts:353`), identity/authority digests, publication marker, `pod-busy` guard [C] | preview `demand-creation-apply` (`service.ts:593`); mutation from route → `implementation-task-planning` (`demand-controller-route.ts:578-591`) [C] |
| P | **Plan a target** (6) | `wakeflow_plan_target_task` | `wakeflow-target-task-planning-request/-result` | `tasking.target-task-planned` | append | anchors must resolve to `ac-N` of the ledger record (`authority-reference-unknown`, `requirement-member-*`), lineage rules, optional plan review (`planReview.confirmedAt`) (`references/planning-and-delivery.md:7-102`) [T][C] | route from phase table: `planned → implementation-delivery-planning` (`src/contracts/vocabulary/wakeflow-target-phases.ts:122`) [C] |
| D | **Deliver** (7) | `wakeflow_prepare_delivery` | `wakeflow-prepare-delivery-request/-result` | `delivery.delivery-prepared` (envelope: fence, prompt, digest, optional `rework` / `productDefectRemediation` / `attempt`) | append; settle writes the permit prompt file | work claim taken (claim store, `src/governance/delivery/work-claims.ts`), binding unchanged, published helper digest (`host-asset-<status>`) (`src/capabilities/delivery/service.ts:391-480,955-981`) [C] | `delivery-prepared → implementation-host-effect-execution` (owner controller, tool `record_delivery_outcome`) (`wakeflow-target-phases.ts:123-130`; `next-projection.ts:72-75`) [C] |
| L | **Land** (8) | host effect by the Controller, then `wakeflow_record_delivery_outcome`; `wakeflow_rearm_delivery` on a provable pre-send failure | `wakeflow-record-delivery-outcome-*`; `wakeflow-rearm-delivery-*` | `delivery.delivery-outcome-recorded`; `delivery.delivery-rearmed` | append | target session's `user-prompt-submit` hook record matching the prompt digest or permit id (`findPromptLanding`, `src/capabilities/delivery/decide.ts:129-160`); Codex: host send return; `controller-resolution` for an indeterminate one (`planning-and-delivery.md:245-302`) [C][T] | `host-effect-accepted / -indeterminate → implementation-target-result-import` (owner **target**); `host-effect-rejected → …-rearm`, after 3 re-arms back to planning (`wakeflow-target-phases.ts:131-145`; `demand-controller-route.ts:359-365`) [C] |
| Res | **Result** (9, target) | `wakeflow_import_target_result` (product or test role) | `wakeflow-target-result-import-request/-result` (report `oneOf` implementation / test) | `result.target-result-recorded` (v2: result, callback record, evidence resolution, optional `sessionPrompts`) + one `evidence.managed-evidence-recorded` per reported commit | append; settle records commit evidence | fence/claim digest, evidence locators resolved by digest, commit observed in the repository, credential scan, prompts between landing and import counted (`src/capabilities/result-review/service.ts:817-937,953-1076`) [C] | `result-reported → implementation-result-review` (owner controller); the callback permit is the host effect that wakes the Controller (`target/SKILL.md:151-157`) [C][T] |
| Rev | **Review** (10-11) | `wakeflow_inspect_target_result_review` (read) + `wakeflow_record_implementation_review_decision` **or** `wakeflow_record_test_review_decision` | `wakeflow-target-result-review-inspection-*`; `wakeflow-implementation-review-decision-*`; `wakeflow-test-review-decision-*` | `review.target-result-decided` (decision union by `kind`) + `lifecycle.demand-escalated` on escalate + `review.product-defect-remediation-authorized` on a test product-defect | append | `reviewUnitDigest` (`service.ts:1590`), target completion = first `stop`/`turn-complete` after `reportedAt` (`src/capabilities/result-review/decide.ts:263-283`), callback landing (`decide.ts:289-304`), anchors bound to managed evidence (`decide.ts:429-451`) [C] | route: accepted → next target or post-acceptance stage; `rework-requested → delivery planning`; `review-blocked` blocker; escalate → `awaiting-decision` (owner user) (`demand-controller-route.ts:517-537,594-631`) [C] |
| A | **Archive** (12) | `wakeflow_complete_demand` | `wakeflow-demand-completion-request/-result` | `lifecycle.demand-completed` (completion carries `postAcceptanceRouteDigest`, `reviewSnapshotDigest`) | publication, `directApply` for complete only (`src/capabilities/demand/lifecycle.ts:1605`), recover by `operationId` (lifecycle journal) | gates incl. `requirement-coverage`, sealed archive with verify report, board `claimed → archived`, active root deleted (`references/review-and-completion.md:305-362`) [T][C] | terminal: `next` none (`demand-controller-route.ts:502-515`); archive page re-rendered [C] |

### 1.2 The backbone, mechanism level (intent → effect → observation → decision → next)

| Step | Intent (what should be) | Effect, by the agent on the host | Observation | Recorded decision | `next` |
|---|---|---|---|---|---|
| R | drafts in the Design surface | none (Design writes drafts; Wakeflow writes the record) | preview summary read by the user | ledger record + board state | requirement projection |
| C | the package | none | board state digest | `publication.demand-published` | route |
| P | task package (goal, boundary, anchors) | none | ledger anchors | `target-task-planned` | route |
| D | envelope + permit | none yet | claim + binding + helper digest | `delivery-prepared` + claim file | route → host effect |
| L | the permit's prompt | **send** (helper `deliver` / desktop `send_message` / Codex send) | hook `user-prompt-submit` | `delivery-outcome-recorded` | route |
| Res | the package, executed | **work + callback send** by the target | evidence, commits, prompt counts | `target-result-recorded` (+ commit evidence) | route |
| Rev | anchors / contract | none (Controller reads, may run checks) | unit, completion record, callback landing | `target-result-decided` | route |
| A | completion definition | none | gates | `demand-completed` + archive | terminal |

All eight steps have all five parts, and every `next` after a mutation comes from the same route [C].

### 1.3 The other flows, step by step against the backbone

Legend for the "relation" column: **P** = projection (same tool and same record), **S** = sibling (parallel tool or
record of the same shape; what is duplicated is named), **N** = no counterpart in the backbone.

#### F1 Quick Demand (`wakeflow_quick_demand`) - **projection**

| Backbone | Quick Demand | Rel. | Notes |
|---|---|---|---|
| R | `PUBLISH_REQUIREMENT_TOOL.run` with documents generated from one sentence | P | generator text table en/zh in the entrypoint (`wakeflow-public-mcp-quick-demand.ts:52-127`): a second requirement-document writer beside Design's skill (~75 lines) [C] |
| C | `CREATE_DEMAND_TOOL.run` | P | `quick-demand.ts:531-566` [C] |
| P | `PLAN_TARGET_TASK_TOOL.run` (one implementation target, controller-only) | P | `quick-demand.ts:600-618` [C] |
| D | `PREPARE_DELIVERY_TOOL.run` | P | `quick-demand.ts:620-640` [C] |
| L-A | the ordinary steps; accept with `thenComplete` | P | `planning-and-delivery.md:207-217` [T] |
| own | idle check, step keys from the plan digest, `stoppedAt` | N | `quick-demand.ts:336-357,442-445,642-690` [C] |

#### F2 Rework and redelivery generations - **projection of D-L-Res-Rev, with a sibling basis**

| Backbone | Rework | Rel. | Notes |
|---|---|---|---|
| Rev | implementation decision `rework` (failed checks = corrections) | P | `references/review-and-completion.md:148-167` [T] |
| D | `prepare_delivery` on `rework-requested`, envelope `rework {decision, previousResult, rationaleSummary, requiredCorrections}` | P tool / **S basis** | basis is one of three parallel variants (see F4, F5): `delivery-envelope.schema.json $defs.rework`; loaders `delivery/service.ts:502-541`; aggregate guard `demand-aggregate-state-delivery.ts:241-265`; prompt `delivery/prompt.ts:420-430`; refusals `rework-phase/-history/-decision` (`references/refusals.md:39`) [C] |
| L, Res, Rev | same tools, next generation | P | `reworkCount` on results; 3rd rework refused `rework-brake` (`result-review/decide.ts:487-489`, `decider.ts:762-781`) [C] |

#### F3 Rearm of a delivery - **projection**

| Backbone | Rearm | Rel. | Notes |
|---|---|---|---|
| L | `record_delivery_outcome` `rejected-before-send` (or a `resolution`) | P | `planning-and-delivery.md:289-302` [T] |
| L' | `wakeflow_rearm_delivery` → `delivery.delivery-rearmed` (new claim and fence, same prompt) | P | ≤3 per envelope (`DELIVERY_REARM_LIMIT = MAXIMUM_WORK_CLAIM_GENERATION - 1`, `governance/delivery/delivery-rearm.ts:28`, `work-claims.ts:88`); window replaced since → prepare again (Z13 fix, `demand-aggregate-state-delivery.ts:88-99`) [C] |
| own | the same tool also reissues the **callback** (F12) | overload | `eventTypes: ["delivery.delivery-rearmed", "result.callback-reissued"]` (`delivery/service.ts:2100`) [C] |

#### F4 Test target - **sibling of the implementation line at every step after P**

| Backbone | Test target | Rel. | What is duplicated (rough size) |
|---|---|---|---|
| P | same tool; task package with `testContract` (frozen steps, `maxAttempts`, stop conditions) and `testLineage` | P tool / S record branch | one Schema with two assignment/lineage branches (`task-package.schema.json`); aggregate `planTestTargetTask` 66 lines vs `planImplementationTargetTask` 36 (`demand-aggregate-state-lifecycle.ts:243-344`) [C] |
| D | same tool; envelope `attempt` = test execution attempt (`rerunSource`) | P tool / S basis | `test-execution-attempt.schema.json` 287 lines + `governance/testing/test-execution-attempt.ts` 281; aggregate `prepareTestDelivery` 86 lines (`demand-aggregate-state-delivery.ts:155-240`) [C] |
| L | same tool, same evidence | P | phases `test-host-effect-*` mirror (`wakeflow-target-phases.ts:29-41`) [C] |
| Res | same tool; report `testReport` (steps with verdict + failure classification) | P tool / S record | report Schemas v1/v2 250/276 vs 220/272; record modules `test-target-result(-report).ts` 142+342 vs 161+392; aggregate `recordTestTargetResult` 60 vs 71 lines (`demand-aggregate-state-result.ts:122-252`) [C] |
| Rev | **separate tool** `wakeflow_record_test_review_decision` | **S** | request 476 vs 400 lines; result 355 vs 421; record Schema 706 vs 678; record module 438 vs 469; slice decide ~220 vs ~110 lines (`result-review/decide.ts:403-733`); service `decideTest` + remediation ~165 vs ~115 (`result-review/service.ts:1852-2134`); aggregate 44 vs 47 lines (`demand-aggregate-state-review.ts:62-152`); two contracts, two specs, two tool entries; two allowed-decision derivations [C] |
| route | frontier from the post-acceptance route, not the phase table | **S** | implementation frontier = phase table (`demand-controller-route.ts:352-391`); test frontier = `demand-post-acceptance-route.ts` (590 lines) stage → descriptor switch (`demand-controller-route.ts:237-297,416-464`); status Schema enumerates the two frontier sets separately (`wakeflow-status-result.schema.json:1846-1900`) [C] |
| "another attempt" | `request-another-attempt` → `test-another-attempt-requested` → prepare with `rerunSource` | S of rework | stop line is `maxAttempts` + `flaky-repeat` (`decide.ts:571,580-582`) instead of the rework brake [C] |
| A | completion needs the current test contract to cover every `ac-N` | P | `review-and-completion.md:350-355` [T] |

#### F5 Product-defect remediation and retest - **sibling chain**

| Backbone | Remediation | Rel. | Notes |
|---|---|---|---|
| Rev (test) | `escalate {classification: product-defect, remediation}` | S | does **not** ask the user: no `lifecycle.demand-escalated` is emitted for it (`decider.ts:784-793`) but `review.product-defect-remediation-authorized` is (`result-review/service.ts:1982-2025`) [C] |
| D (impl) | implementation targets → `product-defect-rework-requested`; prepare with `productDefectRemediation` basis | S of F2 | `delivery-envelope $defs.productDefectRemediation`; loaders `delivery/service.ts:543-577`; guard `demand-aggregate-state-delivery.ts:266-304`; prompt `prompt.ts:431-445`; refusals `remediation-phase/-history`; governance context 86 lines (`governance/review/target-delivery-product-defect-remediation-context.ts`) vs rework 88 (`target-delivery-rework-context.ts`) [C] |
| L-Rev (impl) | ordinary | P | |
| P (retest) | test package with `testLineage {kind: retest, productDefectRemediationId, authorizationDigest}` | P tool | `review-and-completion.md:186-194` [T] |

#### F6 Escalation and record-decision - **sibling of F7 (two shapes of "ask the user")**

| Backbone | Escalation | Rel. | Notes |
|---|---|---|---|
| Rev | decision `escalate {issue, requirementRefs, evidence, options, recommendation}` | P tool | same commit appends `lifecycle.demand-escalated {source: review-decision}` (`decider.ts:796-815`) [C] |
| route | whole Demand `awaiting-decision`, frontier `decision-required` owner user, tool `continue_demand` | N | planning, delivery and completion refused for the whole Demand (`demand-controller-route.ts:517-537`; `planning-and-delivery.md:140-141`) [C][T] |
| answer | `wakeflow_continue_demand` action `record-decision` (preview/apply) → `lifecycle.decision-recorded {escalationEventId, text ≤8192, chosenOption}` | **S** | lives inside the "continue" tool (`lifecycle.ts:1850-1891,2041-2075`); "open with the user's words" is a text convention (`review-and-completion.md:284-290`) [C][T] |
| Rev' | next decision with `resumption.basis {kind: decision-recorded, escalationEventId}` | P | `decide.ts:353-361` [C] |
| legacy | `source: rework-brake` branch and `lifecycle.escalate-demand` command: no producer in `src/` today, kept for replay | N | `decider.ts:118-127,756-761`; `git grep` finds no issuer outside the decider [C][I] |

#### F7 Parking with `waitingOn` and resumption - **sibling of F6**

| Backbone | Parking | Rel. | Notes |
|---|---|---|---|
| Rev | decision `blocked` + `waitingOn {party: user, question} | {party: condition}` | P tool | only `blocked` may carry it (`controller-implementation-review-decision.ts:257`, `controller-test-review-decision.ts:268`) [C] |
| route | per-target blocker `external-condition` (+`waitingOn`), Demand stays `work-available` while another target can move; owner becomes user only when all are blocked and one waits on the user | N | `demand-controller-route.ts:154-168,336-350,369-379,450-464`; `next-projection.ts:290-300` [C] |
| answer | none as its own record: the answer travels in the next decision's `resumption.basis.userAnswer` (≤1,024 chars), required when `waitingOn.party = user` | **S** | `decide.ts:325-370`; `planning-and-delivery.md:162-174` [C][T] |
| consumer | both paths merged only on read | fold on read | `src/governance/observation/demand-user-questions.ts:1-212` (escalation vs park, different fields) [C] |

#### F8 Continuation of a completed Demand - **projection**

| Backbone | Continuation | Rel. | Notes |
|---|---|---|---|
| C | `wakeflow_continue_demand` action `continue`, kind `optimization` / `verified-bug` / `requirement-supplement` (publication, recover) → `lifecycle.demand-continued` (+ board `reclaim`, supplement claim) | P shape (publication) / own event | restores the active root from the archive (`lifecycle.ts:1705-1790,1936-2040`); `historicalTestTargetIds` member for replay (`demand-event-sourcing-event.ts:150-154`) [C] |
| P | route `continuation.planningRequired` → `implementation-task-planning`; package lineage `continuation` | P | `demand-controller-route.ts:538-548` [C] |
| R (supplement) | `publish_requirement` with `supplements`; status `supplement-attach` | P | `references/review-and-completion.md:387-403` [T] |
| D-A | ordinary; completion writes a new archive revision | P | |

#### F9 Research Demand - **projection with steps P-Rev collapsed**

| Backbone | Research | Rel. | Notes |
|---|---|---|---|
| C | `create_demand` | P | |
| P-Rev | none: plan/prepare refused `research-demand-has-no-implementation`; route `research-completion-required`, blocker `research-evidence-missing` | N (collapsed) | `demand-controller-route.ts:551-577`; `refusals.md:50` [C][T] |
| evidence | Controller writes one document, `record_evidence` kind `document` | P (F11) | `review-and-completion.md:371-379` [T] |
| A | `complete_demand` | P | not continuable (`demand-type:research`) [T] |

#### F10 Cancellation - **projection of A**

| Backbone | Cancel | Rel. | Notes |
|---|---|---|---|
| A | `wakeflow_cancel_demand` (publication, preview/apply/recover, no `directApply`) → `lifecycle.demand-cancelled {reason}`; archive outcome `cancelled`; package withdrawn; claims released | P (shared `terminalSpec`) | `lifecycle.ts:1590-1665` [C]; refused while a review result is pending (`review-and-completion.md:364-366`) [T] |

#### F11 Evidence recording - **projection**

| Producer | How | Rel. | Notes |
|---|---|---|---|
| Controller | `wakeflow_record_evidence` (publication, `directApply`, recover by **`demandId`**) → `evidence.managed-evidence-recorded` | backbone side step | `evidence/service.ts:565-600` [C] |
| Test window | same tool (role table allows it), kind `test-output` | P | `src/contracts/vocabulary/wakeflow-role-tool-access.ts:27-31`; `test/SKILL.md:90-103` [C][T] |
| Import (commits) | `recordManagedCommitEvidence`: same capture planning, same transaction, same identity derivation | P | `governance/evidence-publication/managed-evidence-commit-recording.ts:13-81`; called at `result-review/service.ts:817-866` [C] |

#### F12 Callback from target to Controller and its landing - **sibling of D-L**

| Backbone (delivery) | Callback | Rel. | Duplicated / missing |
|---|---|---|---|
| D: prepare, claim, fence, envelope event | issued inside the import (`callback` member of `result.target-result-recorded`), no claim, no fence | S (partial) | record module 287 lines (`governance/result/target-result-callback.ts`); prompt renderer `renderWakeControllerPrompt` with its own `section()` (`result-review/prompt.ts:116,157`) vs `delivery/prompt.ts:303,472` [C] |
| L: send + outcome event | send by the target; **no outcome record**; landing derived on read and frozen into the decision as `callbackLanding` | S, missing step | `deriveTargetResultCallbackStatus` (`target-result-callback.ts:259-286`), `deriveCallbackLanding` (`result-review/decide.ts:289-304`); both share `findPromptLanding` with delivery (good) [C] |
| L': rearm | `wakeflow_rearm_delivery` with `callbackId` → `result.callback-reissued` | S (shared tool) | silence `10 * 60 * 1000` written twice (`governance/delivery/delivery-outcome.ts:29` vs `target-result-callback.ts:30`); generation limit literal `4` (`target-result-callback.ts:27`, comment says "reuse the rearm limit") vs `MAXIMUM_WORK_CLAIM_GENERATION = 4` (`work-claims.ts:88`) [C] |
| "turn cut" | `nudge` (tmux only) | N | see F14 / Part 2 |

#### F13 Pod creation and close - **follows the skeleton, outside the Demand stream**

| Skeleton part | Create | Close |
|---|---|---|
| Intent | config transaction: pod, window set, one worktree intent per repository (`wakeflow_pod` create, publication, recover by **`podId`**) | `close-request` records branch dispositions `merged`/`abandoned`; `close-complete` removes the pod |
| Agent effect | create worktrees, launch windows | retire windows, `git worktree remove` (Wakeflow never removes a checkout) |
| Observation | worktree receipts written by product registrations; `worktree-occupied` | receipts `checkout-missing`, closure evidence via decommission |
| Recorded decision | config (`pod-state`, receipts) | config |
| `next` | `pod-window-registration` | `pod-window-decommission` → `pod-worktree-disposal` → `pod-close-apply` |
| Refs | `src/capabilities/pod/decide.ts:186-239`; `references/windows-and-pods.md:170-222` [C][T] | same |

#### F14 Window flows - **one tool, per-case procedures; skeleton broken at "recorded decision" in several**

Every row uses `wakeflow_register_window_binding` (operation shape, no preview/apply, CAS on
`expectedBindingId`/`expectedBindingDigest`, `src/capabilities/endpoint/decide.ts:177-190`) unless noted. The binding
is a **current-state file**, not a history: `replace` overwrites it and `decommission` unlinks it without a receipt
(`src/capabilities/endpoint/service.ts:1153-1172,1246-1300`); only `release-claim` writes a receipt
(`service.ts:1301-1345`) [C].

| Flow | Intent | Agent effect (helper) | Observation | Recorded decision | `next` | Skeleton |
|---|---|---|---|---|---|---|
| Launch + register | `inspect` → `launchIntent` | tmux/desktop `launch` (tmux may `adopt` a running one) | creation observation + `session-start` hook (`hook-evidence-missing`) (`decide.ts:148-175`) | binding file (register) | `deriveEndpointNext`: `window-registration` / `work-claim-recovery` (`endpoint/projection.ts:55-62`) | full |
| Relocate (pane gone, session lives) | same binding | tmux `resume` (no flag) in a new pane | creation observation, same handle | locator generation | endpoint next | full; tmux only (`relocation: not-applicable` on desktop, `decide.ts:303-308`) |
| Replace (session gone) | `launchIntent` | `launch` again (desktop) / `close`+`launch` (tmux `stale-window-relaunch`) | creation observation | new binding (overwrite) | endpoint next | full; history lost |
| Rebind after `/clear` | binding names the old session | **none** (the user cleared); tmux `rebind` only reads hook records | successor session via `cleared-session-link` rule | `replace` | status route `window-session-cleared` disappears | effect step done by the user; tmux only (desktop gap X37, `docs/references/open-items.md:1260`) |
| Undo a clear while a claim is held | binding (unchanged) | tmux `resume --in-place --undo-clear` (+continue phrase) | none registered (helper prints `continued: true`) | **none** ("nothing to register", `src/hosts/claude-code/claude-code-agent-text-profile.ts:135-140`); a nudge record for prompt counting (`assets/shared/observation-files.mjs:113-137`) | none; route clears when the claim finishes | leaves the skeleton at decision |
| In-place resume after an update | binding (unchanged), artifact current | tmux `resume --in-place` (self: scheduled restart) | new `session-start` with current observer digest | **none** (the hook record is the only trace) | status re-derives `stale` from the observer digest | leaves at decision; desktop has no in-place restart (`desktop-transport.md:193-204`) |
| Nudge a stopped window | (none) | tmux `nudge` only when the last line is `API Error` (`assets/tmux.mjs:2267-2362`) | screen capture digest | **none** in Wakeflow; nudge record (30 days) used only for `sessionPrompts` | none | leaves at intent and decision; no desktop counterpart (`planning-and-delivery.md:329-343`) |
| Decommission | (pod close or user) | tmux `close` / desktop `archive_session` | closure evidence pre/close/post (`decide.ts:201-229`) | binding unlinked, verification only in the result | endpoint next / pod next | decision not persisted [C][I] |
| Release-claim | (none) | none | liveness observation or expiry or holder `session-end` (`decide.ts:231-248`) | claim released + receipt | endpoint next | full; Y25: a `/clear` end counts as "holder ended" (`open-items.md:1300-1303`) |
| Stale after an update (route) | current artifact | per window: `stale-window-resume` or `stale-window-relaunch` | session-start observer digest, `conversed` | none / replace | status `nextActions` (`src/capabilities/observation/decide.ts:276-304`) | intent is implicit |

Two derivations of a window's `next`: the endpoint tool knows registration and expired claims only
(`endpoint/projection.ts:55-62`); status knows stale, cleared, permission mode, unregistered pod windows
(`observation/decide.ts:340-424`). Status reasons are typed `string` (`observation/decide.ts:30-35`); four of them are
not in `NEXT_FRONTIER_TABLE` (`stale-window-relaunch`, `stale-window-resume`, `permission-mode-mismatch`,
`requirement-authoring`) while `window-session-cleared` is (`next-projection.ts:162`) [C].

#### F15 Workspace maintenance - **follows the skeleton except "agent effect"**

| Action | Intent | Effect | Observation | Recorded decision | `next` |
|---|---|---|---|---|---|
| fresh-initialize / reconcile / reconfigure / detach (`wakeflow_maintain_workspace`, publication, recover by `operationId`) | selection + desired config; plan digest | **Wakeflow itself** writes files (not an agent host effect); the agent's part is the user's or Controller's confirmation (`applyOwnerOf`, `src/capabilities/workspace/maintain-workspace.ts:1443-1460,1718-1721`) | filesystem probe inside the plan digest (any new incident file → `plan-drift`, Y23 `open-items.md:1297-1299`) | private execution intent with `completedSteps` (`src/contracts/schemas/workspace/maintenance-execution-intent.schema.json`), config, `wakeflow.detached.json` | `window-launch` after launch intents, `workspace-maintenance`, none on recover (`maintain-workspace.ts:1424-1470`) |

#### F16 Requirement publication, activation, withdrawal - **projection of R, board-side records**

| Action | Rel. | Notes |
|---|---|---|
| publish (incl. `supersedes`, `supplements`, `parked.trigger`) | R itself | ledger record + board state (`pending` or `parked`) |
| activate | P (same tool, publication) | `parked → pending` (`requirement-board.ts:329`) |
| withdraw | P | `pending/parked/claimed → withdrawn` (`requirement-board.ts:339`); a claimed package only by cancelling its Demand (`design/SKILL.md:126-131`) [T] |
| note | naming | "parked" here (board trigger) and "parked" in F7 (result `blocked`) are different things with one word (`design/SKILL.md:121-125` vs `planning-and-delivery.md:132-174`) [T] |

#### F17 Status and verify - **read projections over every flow**

`wakeflow_status` composes every Demand route plus maintenance, windows, pods and the board into `nextActions`
(ordering rule `observation/decide.ts:334-339`); `wakeflow_verify` is gates only. Both read; neither records [C].

### 1.4 End of part 1 - summary

**True projections** (same tool, same record): quick Demand (F1); rework generations and rearm on the delivery tools
(F2, F3); cancellation and completion share `terminalSpec` (F10); continuation and supplement (F8); research Demand
(F9, collapsed); evidence recording by all three producers (F11); requirement activate/withdraw (F16); the result
import for both work types (one tool, report `oneOf`); retest planning (F5, P step) [C].

**Sibling pairs, what each duplicates, and drift already present**

| # | Pair | Duplicated | Drift (both sides cited) |
|---|---|---|---|
| S1 | implementation vs test **review decision** | 2 request + 2 result + 2 record Schemas (~3,040 Schema lines), 2 record modules (907 lines), 2 slice rule sets, 2 service paths, 2 aggregate branches, 2 tool entries, 2 skill paragraphs (`review-and-completion.md:119-167` vs `169-194`) | (a) `delegatedItems` on implementation only (`wakeflow-implementation-review-decision-request` has it, test request lacks it) - declared intentional (`docs/decisions/0011-requirement-package-as-single-handoff.md:102`; `open-items.md:910`) [T]. (b) `thenPlan` / `thenComplete` only on the implementation tool (`wakeflow-public-mcp-catalog.ts:56-61`); a real-environment Demand ends on a test accept and needs a second call; not stated as intentional in `review-and-completion.md:413-441` [C][I]. (c) accept with a non-passed check: refused for test in the record (`controller-test-review-decision.ts:240-247`), admitted for implementation (record `controller-implementation-review-decision.ts:248-253`, slice `result-review/decide.ts:472-479` check none) [C]. (d) "at least one failing check" rule sits in the slice for rework (`decide.ts:480-486`, `rework-checks:no-failed`) but in the record for another attempt (`controller-test-review-decision.ts:248-252`) [C]. (e) `blocked` admission: test needs an environment failure or a blocked outcome (`decide.ts:656-660`) and a non-satisfied assessment (record `:264-266`); implementation needs only `blockingReasons` (record `:253`) [C]. (f) stop lines differ in shape: rework brake at 3 (`decider.ts:258,762-781`) vs `maxAttempts` + `flaky-repeat` (`decide.ts:571,580-582`) [C]. (g) the 1.4.8 members had to be added twice and a pinned member list followed only one of them until the gate caught it (`docs/progress/consolidation-gate-log.md:7509-7511`) [T]. |
| S2 | implementation phase table vs test **post-acceptance stage** for routing | two phase lists and rule tables (`wakeflow-target-phases.ts:13-42,121-210`), two frontier descriptor sets (`demand-controller-route.ts:67-128`), status Schema enumerates both (`wakeflow-status-result.schema.json:1846-1900`), 590-line post-acceptance module | none found beyond the asymmetry that test frontiers are reachable only once every implementation target is accepted (`demand-controller-route.ts:594-631`) [C] |
| S3 | **escalation** vs **parking** (ask the user) | two question shapes, two answer places (`decision-recorded` event vs `userAnswer` in the next decision), two route effects, one read-side merge (`demand-user-questions.ts`) | answer size 8,192 vs 1,024; escalation carries options/recommendation/evidence, park carries only the question; "user's own words" is a field for parking but a text convention for record-decision (`review-and-completion.md:287-290`); a test `escalate{product-defect}` asks nobody (`decider.ts:784-793`) [C][T]. 1.4.8 design §3 deferred the merge (`docs/reviews/2026-11-30-1.4.8-design.md:45`) [T] |
| S4 | **redelivery basis** triple: rework / product-defect remediation / test rerun | three envelope or attempt members, three loaders, three guards, three prompt sections, three refusal families (`refusals.md:39`), two governance contexts (88 + 86 lines) | correction rows differ: rework `{checkId, methodSummary, observationSummary, outcome}`, remediation `{stepId, observedSummary}`, rerun `stepIds` only (`delivery-envelope.schema.json $defs`, `test-execution-attempt.schema.json`); rework corrections do not carry the 1.4.8 `anchorIds` (`open-items.md:910`) [C][T] |
| S5 | **delivery** vs **callback** | permit + prompt renderer + generation + silence; landing function shared | duplicated literals (silence, limit) cited in F12; callback has no outcome record [C] |
| S6 | target skill vs test skill, import and callback steps | ~35 vs ~17 lines on the same tool and the same callback send | `target-phase:delivery-prepared` wait advice only in the target skill (`wakeflow-target/SKILL.md:131-133`; absent from `wakeflow-test/SKILL.md:112-122`) [T] |
| S7 | endpoint `next` vs status window routes | two derivations of a window's next step | can disagree after a `replace` on a stale window (endpoint: none; status: stale route returns, `windows-and-pods.md:88-89`) [C][T][I] |
| S8 | `cleared-session-link.ts` (TS) vs `assets/shared/cleared-session.mjs` (helper) | one rule written twice, pinned by a shared test (`cleared-session-link.ts:18-19`) | none known (a test holds them) [C] |

**No counterpart at all in the backbone**: window flows other than launch/register (relocate, rebind, in-place
resume, undo-clear, nudge, decommission) and release-claim (F14); pod lifecycle (F13, follows the skeleton but in
config); workspace maintenance (F15, no agent effect); the quick Demand's own idle check; the legacy
`rework-brake` escalation command (F6). The window and maintenance flows do not write to any append-only history.

---

## Part 2 - Naming audit (principle 2)

Two tests per item: **T1** could a second, different requirement use it unchanged; **T2** is the name what it does
(D) or what happened once (H).

### 2.1 Incident- or case-named items

| Name (place) | Made for (source) | General capability behind it | Same capability as | T1 | T2 |
|---|---|---|---|---|---|
| `cleared-session-link.ts` (`src/application/observation/cleared-session-link.ts:1-253`) | `/clear` in a bound window, Y22, 1.4.7 batch 4 (`f7822137`; `open-items.md:1290-1294`) | succession of sessions inside one host process | `cleared-session.mjs`; already also serves runtime identity (`predecessorOf`, `runtimeSessionOf`, `:44-54`) | partly: keyed on the label `"clear"` only (`:39`), so a `/resume` switch or another restart cause is not linked [C] | H |
| `assets/shared/cleared-session.mjs` | same | same | twin of the above | no (helper-only copy) | H |
| `clearedSessionRebind` transport fact (`src/workspace/host/wakeflow-host.ts:66`; `src/hosts/claude-code/claude-code-host.ts:72-78`; `src/hosts/codex/codex-host.ts:27`) | Y22 | "transport can observe the window's current session" | `relocation` field of the transport port | yes as a flag; name H | H |
| status route `window-session-cleared` (`next-projection.ts:162`; `observation/decide.ts:243-247,307-318`) | Y22 | "window's session is not the bound one" → bring back to binding | `stale-window-resume/-relaunch`, `window-artifact-stale`, `permission-mode-mismatch` (all "window not at its intent") | no | H |
| helper `rebind` (`assets/tmux.mjs:1658-1727,2445`) | Y22 | print a creation observation of the session now running in the window's pane | `launch` adopt (`:1325-1350`), `self` (`:1480`), `resume` - six producers of the same observation | yes in shape (same output as launch) | H |
| flag `--undo-clear` (`tmux.mjs:273`; `assets/helper-types.d.ts:95-96`) | 1.4.7 tmux live round, claim held while cleared (`7d1f378c`, `efcbc737`; `open-items.md:1294`) | restore the pane to its bound session (and set the work going again) | `resume --in-place` (artifact refresh), `nudge` (continue phrase) | yes (it is "restart bound session in place with a first prompt") | H |
| helper refusals `session-cleared`, `session-not-cleared`, `clear-process-mismatch` (`tmux.mjs:1645,1693,1698`) | Y22 | "pane runs a different session than the binding" | `self-mismatch` (`:1110`) | - | H |
| helper refusal `adopt-session-cleared` (`tmux.mjs:1335-1341`) | Y22 | "process moved on to another session" - it also covers `/resume` (its own hint says so) | same as above | - | H (narrower than what it checks) |
| helper `nudge` (`tmux.mjs:2267-2362`; `planning-and-delivery.md:329-343`) | host-cut turn "API Error … Connection lost" (§13.130, `01ecfcde`) | let a stopped window continue its turn | `--undo-clear`'s continue phrase; both write one `WakeflowWindowNudge` record (`observation-files.mjs:113-137`) | no: acts only when the last line is `API Error`; answered `not-needed` twice in the 1.4.7 round (`open-items.md:1294`) | H-ish (verb is general, behaviour is one case) |
| persisted member `nudgePrompts` (`target-result-recorded-event-data-v2.schema.json:95,129`; `governance/result/target-session-prompts.ts:42`) | H13 | prompts the Controller pushed to continue a window | also counts undo-clear phrases | yes | H (name of one producer) |
| Controller skill "the nudge rule" (`wakeflow-controller/SKILL.md:198-199`) | same | "a turn cut by the host" | - | - | H |
| status routes `stale-window-relaunch` / `stale-window-resume` (`observation/decide.ts:237-242,276-304`) | W41, §13.218 L13, fixed §13.225 (`04fff7b8`; `open-items.md:1218`) | bring a window onto the current artifact | `window-session-cleared` | yes for any "restart needed" | D-ish (state + action), case-specific |
| `IN_PLACE_NOT_RUNNING`, `REBIND_NOT_RUNNING` hint lists (`tmux.mjs:1072-1086,1650-1656`) | Y18 (§13.256-257) | "window not running" → resume in a new pane | each other | - | H |
| `resume` subcommand with modes `--in-place`, `--in-place --undo-clear`, plain (`tmux.mjs:1099-1240`) | §13.133-134 (`90154ea1`), Y22 | one verb, three procedures (refresh, undo clear, relocate) | - | yes | D but overloaded |
| `self` subcommand (`tmux.mjs:1480`) | Controller registering its own tmux window (§13.188) | observe this pane's session | `rebind`, adopt | yes | H (case = "own window") |
| `adopted: true` / launch adoption (`tmux.mjs:1386`) | §13.134 I6, Z5 | observe an already running window | `self`, `rebind` | yes | D |
| `wakeflow_continue_demand` action `record-decision` (`lifecycle.ts:1669-1689,1850-1891`) | ADR-0012 D5 escalation | record the user's answer | `userAnswer` on resumption (F7) | yes | H (the tool name says "continue") |
| test `escalate {classification: product-defect}` (`decider.ts:784-793`; `controller-test-review-decision.schema.json $defs.testEscalation`) | §13.87 D5 | authorize remediation (no question to anyone) | rework | - | H (escalate asks nobody) |
| `rearm_delivery` used for callback reissue (`delivery/service.ts:1964-2017,2100`) | §13.87 D1 (`b899182e`) | reissue a permit for a new binding generation | target rearm | yes | D for both, but one name for two events |
| `release-claim` (`endpoint/decide.ts:231-248`) and frontier `work-claim-recovery` (`next-projection.ts:151`) | original endpoint design (`d7a2b130`) | release a claim whose holder is gone | - | yes (expired or orphaned) | D |
| `*-recovery`: `demand-recovery` + `DEMAND_RECOVERY_TOOLS` (`next-projection.ts:175-188`) | 1.4.1 segment 1b | finish an interrupted write | one table, six record kinds, three readers | yes | D (positive) |
| recover identifier: `operationId` vs `podId` vs `demandId` (request Schemas; `refusals.md:86,112`) | per tool | the operation to finish | - | - | inconsistent naming, special-cased in text |
| `rework-*`, `rerun-*`, `remediation-*` refusal families (`delivery/service.ts:506-620`) | three redelivery kinds | "redelivery basis not admissible" | each other | no | D, triplicated |
| `historicalTestTargetIds` (`demand-event-sourcing-event.ts:150-154`) | §13.131 (`0ef5defa`) | targets frozen at continuation | - | - | H |
| `source: rework-brake` escalation + `lifecycle.escalate-demand` (`decider.ts:118-127,756-761`) | W21 option B (old automatic brake) | - | escalation `source: review-decision` | replay-only | H |
| `TARGET_RESULT_CALLBACK_SILENCE_MILLISECONDS`, `…_GENERATION_LIMIT` (`target-result-callback.ts:27-30`) | §13.87 D1 | silence window / generation limit | `DELIVERY_LANDING_SILENCE_MILLISECONDS`, `MAXIMUM_WORK_CLAIM_GENERATION` | yes | D, duplicated |
| `rejectedEnvelopeReplaceable` (`demand-aggregate-state-delivery.ts:88-99`) | Z13 desktop deadlock (`4b1a691f`) | prepare again when the window changed | - | yes | D |
| `legacyResidue` / `wakeflow-legacy-residue-scan.ts` | 0.9.x leftovers (F4) | scan roots for foreign permission and marker entries | - | yes | H (named by origin) |
| skill heading "After a plugin update" (`windows-and-pods.md:107`) and the window-cleared paragraph (`:67-91`) | update and `/clear` incidents | bring windows back to their intent | each other | - | H |
| skill word "parked" in Design (`design/SKILL.md:121-125`) vs Controller (`planning-and-delivery.md:132`) | two features | wait for a condition | each other | - | collision |

### 2.2 Positive examples (general shape, several cases share it)

| Capability | Where | Shared by |
|---|---|---|
| window transport port | `src/workspace/host-runtime/wakeflow-window-transport-port.ts:80-106`; endpoint decide reads only port values (`endpoint/decide.ts:8-15`) | tmux, desktop, Codex project chat |
| preview / apply / recover shell | `kernel/publication-transaction.ts` | 8 tools |
| demand-append shell | `application/command/demand-append-tool.ts` | 7 tools |
| `next` table + projection + route | `kernel/next-projection.ts:51-309`; `demand-controller-route.ts:651-662` | every mutation result and status |
| judgment function | `judgeDemand` (`governance/observation/demand-judgment.ts:929`) | decision result (`result-review/service.ts:1713`), archive observation (`archived-demand-observation.ts:133`), archive page (`demand-archive-page.ts:529`) |
| prompt landing | `findPromptLanding` (`kernel/prompt-digest.ts`) | delivery outcome (`delivery/decide.ts:131`), callback status (`target-result-callback.ts:263`), callback landing (`result-review/decide.ts:300`) |
| target phase table | `contracts/vocabulary/wakeflow-target-phases.ts` | delivery decide, route, aggregate guards (L1 closed, `open-items.md:924`) |
| commit evidence through the evidence path | `managed-evidence-commit-recording.ts` | import and `record_evidence` |
| recovery table | `DEMAND_RECOVERY_TOOLS` | demand refusals, status, verify |
| host agent-text profile | 12 placeholders per host (`src/hosts/<host>/<host>-agent-text-profile.ts`) | four skills, two hosts |
| user questions on read | `demand-user-questions.ts` | archive page, progress index (a read-side fold of S3) |

---

## Part 3 - What folding would touch (facts only)

Constraints common to all: the golden corpora (5 directories, 70 commit files, `tests/governance/demand/event-sourcing/golden-replay/`)
replay from commit 1 and pin a `snapshotDigest` per corpus (`demand-event-sourcing-golden-replay.test.ts:85-125`);
"never edit an existing directory or its expected values" (`golden-replay/README.md`). They contain 6 implementation
decisions (accept ×4, rework, escalate), 1 test accept, 1 escalation + decision-recorded, 1 callback reissue; no
rearm, no remediation, no continuation, no `blocked`/`waitingOn` [C]. The event codec has a versioned registry with
upcasting (`demand-event-sourcing-event-version-codec.ts:100-115,374-381`), so old bytes stay and a new data
version can be added [C]. Decision digests exclude absent optional members, so old digests stay when members are
only added (`controller-implementation-review-decision.ts:258-295`) [C]. The completion event stores
`postAcceptanceRouteDigest` and `reviewSnapshotDigest` (`demand-completion.schema.json:18-19`); no replay-time
recomputation of them was found [C][I]. The public catalog is pinned by canonical digest and a 106 KiB budget
with 344 B headroom after 1.4.8 batch 1 (`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts:168-184`); rule
Y19: no removal of request members and no optional → required within a minor version, old sessions keep old tool
definitions (`open-items.md:1287`) [T]. Controller `SKILL.md` is 12,269 of 12,288 bytes; reference files may have
450 lines, `review-and-completion.md` has 441 (`tests/artifacts/agent-text-honesty.test.ts:68-75,407,417,515-516`) [C].

| Family | Schemas | Append-only history and replay | Public tools | Skill text | Rough size |
|---|---|---|---|---|---|
| **S1+S2 implementation/test review line** | 2 decision request + 2 result (entrypoints, 1,652 lines); 2 record Schemas (1,384); status frontier enums (`wakeflow-status-result.schema.json:1846-1900`); inspection result (2,870, both unit kinds) | `review.target-result-decided` already one event type with a `kind` union; 7 decisions in the corpora; pinned snapshot digests mean any change to how old decisions enter the review snapshot must keep them byte-identical; route digests are persisted in completion | `wakeflow_record_implementation_review_decision` + `wakeflow_record_test_review_decision`; `NEXT_FRONTIER_TABLE` names each per frontier (`next-projection.ts:84-119`); role table; catalog digest + budget; Y19 | `review-and-completion.md:119-301`; `SKILL.md:120-129`; generated `refusals.md` | slice ~1,000 lines (`result-review/decide.ts` 403-733, `service.ts` 1852-2134), records 907 + 401 shared, aggregate ~400 lines across four files, route 590 + ~100 |
| **S3 ask the user** | `demand-escalated-event-data-v1` (140), `decision-recorded-event-data-v1` (42), `waitingOn` and `resumption.basis` in 4 decision Schemas, continuation request `decisionRequest` | `lifecycle.demand-escalated` + `lifecycle.decision-recorded` in one corpus (`2026-09-24-escalated-cancelled`); `waitingOn`/`userAnswer` records exist only since 1.4.8 and in no corpus; legacy `rework-brake` source must still replay | `wakeflow_continue_demand` (action `record-decision`) and both decision tools | `planning-and-delivery.md:132-174`; `review-and-completion.md:284-301`; `SKILL.md:126-128` | `lifecycle.ts` ~75 lines, route ~60, `decide.ts:325-370`, `demand-user-questions.ts` 212; 1.4.8 design §3 notes that merging changes aggregate and history semantics |
| **F14 window return to intent** (cleared, stale, relocate, undo-clear, nudge, self/adopt) | `window-host-binding.schema.json`, registration request/result (630/556); hook record fields `endReason`, `hostProcessId` | none in the Demand stream; bindings are current-state files; hook records and nudge records are 30-day observations; no golden corpus involved | `wakeflow_register_window_binding` (six operations) - status reasons are free codes (`wakeflow-status-result.schema.json`, `nextActions.reason` → `code`) | `windows-and-pods.md:67-168`; `claude-code-agent-text-profile.ts` `WINDOW_LAUNCH` `:81-172`, `WINDOW_RESUME` `:187-235`; `desktop-flow.md:137-172`; `desktop-transport.md:193-204`; `planning-and-delivery.md:329-343` | tmux helper ~600 lines across resume/rebind/self/adopt/nudge (`tmux.mjs` 2,491 total), `cleared-session-link.ts` 253 + twin 135, status window routes ~150; CLAUDE.md transport parity rule applies (both transports in the same batch or a register entry) |
| **S4+S5 redelivery basis and callback** | `delivery-envelope.schema.json` (`rework`, `productDefectRemediation`, `attempt`), `test-execution-attempt.schema.json`, `controller-product-defect-remediation-authorization.schema.json`, callback members of `target-result-recorded-event-data-v2`, `callback-reissued-event-data-v1` | rework envelope in `2026-09-24-rework-accepted`, test attempt in `2026-09-25-implementation-and-test`, callback reissue in `2026-10-19-callback-reissued`; envelopes store their rendered prompt and its digest (landing proof), so old prompts need no re-render | `wakeflow_prepare_delivery`, `wakeflow_rearm_delivery` (two events); no tool would need to be added or removed for a basis fold [I] | `planning-and-delivery.md:229-238,304-312`; `review-and-completion.md:63`; target/test skill callback steps | delivery service ~250 lines of loaders and guards, aggregate ~150, prompt ~60, two governance contexts 174, callback module 287 |

---

## What I could not determine without running code

- Whether any test or fixture still issues `lifecycle.escalate-demand` (only `src/` was searched) [I].
- Whether completion audit ever recomputes the stored `postAcceptanceRouteDigest` (grep found none) [I].
- The exact current `tools/list` byte count after 1.4.8 batch 4 (the comment's 344 B headroom is from batch 1).
- Whether the endpoint `next` and status `nextActions` disagree in practice after a stale-window `replace` (read from code and text, not observed).
- Desktop behaviour after `/clear` (register X37 says it has not been observed).
