CONFIRMED 14 / NARROWER 16 / REFUTED 1 / HOST 0 - MUST-FIX 1 / SHOULD-FIX 7 / NIT 23

# Verification of text-audit-a (Controller SKILL, planning-and-delivery, review-and-completion, evidence)

Verifier: Opus, effort high. Tree: `dev/1.4.12` at `39578c7f`, clean. Paths are repository-relative.

Budgets the fix pass must respect (read from `tests/artifacts/agent-text-honesty.test.ts:73-100,547`):
- `SKILL.md` is at 220 of 220 lines and 13,328 of 13,568 source bytes; the rendered Claude Code SKILL is
  16,291 of 16,384 bytes (93 to spare). SKILL fixes must add no line (lengthen existing lines, as lines 70, 78
  and 84 already do) and stay near byte-neutral. The SKILL wordings below net about +10 bytes.
- `review-and-completion.md` is at 488 of 490 lines: extend existing lines; do not add more than two.
- `planning-and-delivery.md` (407) and `evidence.md` (153) have room.

---

## S1 - NARROWER - NIT
`SKILL.md:10-11` "You are the only role that moves workspace state." Design publishes (`wakeflow_publish_requirement`),
product and Test windows import (`src/contracts/vocabulary/wakeflow-role-tool-access.ts:21-32`), and the import moves
the target to `result-reported` (`src/governance/demand/model/demand-aggregate-state-result.ts:235`). But the next
sentence of the same paragraph gives steps 2-4 to Design and step 9 to the target and test windows, and the
Controller starts every turn at `wakeflow_status` (`SKILL.md:20-21`), so it never assumes its last write is current.
Nobody goes wrong; the sentence only overstates.
Replacement: "You are the role that advances the main flow." (5 bytes shorter; same line).
Tests quoting it: none.

## S2 - NARROWER - NIT
`SKILL.md:42-43` "Neither Wakeflow nor you edits a product repository". Maintenance writes a managed block into an opted-in
repository's instruction file (`src/workspace/managed-integration/wakeflow-external-instruction-body-authority.ts:110-121`,
`src/workspace/maintenance/wakeflow-static-materialization-step-executor.ts:615-660`). That write is the user's
opt-in at step 0 (`SKILL.md:67-68`, "owner-managed unless they opt in") and is described in
`references/workspace-maintenance.md:13-16` and `first-run.md:43`; the sentence's subject is product work ("that work
reaches a target window only through a delivery"). No agent refuses or misreports maintenance because of it.
Replacement: "Neither Wakeflow nor you edits product code; that work ..." (8 bytes shorter).
Tests quoting it: none.

## S3 - NARROWER - NIT
`SKILL.md:107-109` "accepted needs the target session's `user-prompt-submit` record matching the permit's prompt".
`src/capabilities/delivery/decide.ts:127-138` also accepts a record carrying the permit id with a different digest
(`hook-record-identity`). The Controller does not judge landing itself: it records the outcome and Wakeflow returns
the disposition, so it cannot "treat an accepted landing as missing". `planning-and-delivery.md:292-294` states the
identity case in full.
Replacement: "record matching the permit's prompt or carrying its id (on Codex, ...)" (+20 bytes).
Tests quoting it: none.

## S4 - CONFIRMED - NIT
`SKILL.md:119` "`detail: "summary"` keeps only the package's anchors when you wrote it." The summary keeps
`taskPackageId`, `workType`, `objective`, anchors (id, claim) and `testStepIds` (`src/capabilities/result-review/service.ts:1733-1748`).
Stale but harmless: `review-and-completion.md:12-15` (read at step 10) is exact.
Replacement: "`detail: "summary"` cuts a package you wrote to its ids, objective and anchors." (+9 bytes).
Tests quoting it: none.

## S5 - NARROWER - NIT (no change recommended)
`SKILL.md:59` "A preview writes nothing". Every public call, reads included, appends one local usage line after
dispatch (`src/entrypoints/wakeflow-public-mcp-tool.ts:306-313`, `src/entrypoints/wakeflow-tool-usage-record.ts:28-38`);
nothing reads it back as state (same file, header). The sentence is about workflow state and is true there; no
Controller tells a user "zero disk writes". The other cited sentences (`planning-and-delivery.md:252`, `evidence.md:71,74`,
`SKILL.md:138`, `review-and-completion.md:350`) are the same case.
Replacement: none (if one is wanted: "A preview changes no state").
Tests quoting it: none in `tests/artifacts`; "preview writes nothing" appears only as assertion messages in
capability tests (e.g. `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts:90`).

## P1 - NARROWER - NIT
`planning-and-delivery.md:281-283` "Replaying the same preparation key returns the first permit and the same fence."
`replayPermit` (`src/capabilities/delivery/service.ts:803-830`) refuses the replay with `binding-changed`, a
`host-asset-<status>` or `window-session-switched` when the window was replaced, the helper drifted or the window runs
another conversation since. The ordinary use ("did my last call go through" right after a cut turn) holds; the
exceptions are each documented in `references/refusals.md:114-115` with the next step (prepare again with a new key).
Replacement: "Replaying the same preparation key returns the first permit and the same fence while the window keeps
that binding and conversation (otherwise the refusal says what to do)."
Tests quoting it: none.

## P2 - CONFIRMED - NIT
`planning-and-delivery.md:323-326` "your own `send_message` call: ... your report of the send (`host-send-return`)".
`host-send-return` is produced only where `landingEvidence` is `send-return` (`src/capabilities/delivery/decide.ts:147-153`,
`service.ts:1700`); both Claude Code transports are `session-hook` (`src/hosts/claude-code/claude-code-host.ts:66-70`,
`tests/capabilities/delivery/decide.test.ts:101-125`). A desktop send without a hook record is `indeterminate` /
`agent-declaration`. The Controller still records the right thing and Wakeflow returns the right disposition; only
the label is wrong.
Replacement: "... `attempt.sendReturn` with `status: "sent"`, your report of the send (it never accepts on its own),
and the desktop helper's `landing` ..."
Tests quoting it: none.

## P3 - NARROWER - SHOULD-FIX
`planning-and-delivery.md:333-335` "When the landing evidence arrives later, call `wakeflow_record_delivery_outcome`
again ...; it will accept then." The target may import from `host-effect-indeterminate`
(`demand-aggregate-state-result.ts:205-207`, `tests/capabilities/result-review/completion-after-replace.test.ts:200-221`),
after which the phase is `result-reported` and a second outcome is refused `target-phase:result-reported`
(`src/capabilities/delivery/service.ts:1677-1686`, `src/contracts/vocabulary/wakeflow-target-phases.ts:313-327`).
The path happens (a session holding the prompt behind a permission dialog, line 330); the Controller woken by the
callback makes one refused call, then follows status to review.
Replacement: "An indeterminate delivery is not a dead end. When the landing evidence arrives before the target has
imported, call `wakeflow_record_delivery_outcome` again with a new idempotency key and the same delivery; it will
accept then. Once the target has imported, review its result: the outcome needs no second record."
Tests quoting it: none.

## P4 - CONFIRMED - NIT
`planning-and-delivery.md:354` "the new prompt names the current binding and Controller". The prompt's identity
block names Demand, pod, window, repository, binding and workspace root, no Controller (`src/capabilities/delivery/prompt.ts:385-396`);
the same paragraph says the callback destination is taken at import.
Replacement: "the new prompt names the current binding." (matches `tooling/codegen/refusal-reference.ts:177`).
Tests quoting it: none.

## P5 - CONFIRMED - SHOULD-FIX
`planning-and-delivery.md:387-388` "`wait-for-turn` or `none` means it is still working or not yet quiet long enough".
`stalled` needs `outsidePromptsSinceLanding === 0` (`src/application/observation/window-judgment.ts:313-321,326-336`);
a landed, idle, unimported delivery whose session took another prompt falls to `nominal` / `none` (`:388-393`) for
good. The window inspection does not expose the outside prompt, so the Controller cannot see why; following the
sentence it tells the user the window is "still working" and re-arms its wake-up indefinitely. The path happens
(the text itself expects users to speak in target windows, `review-and-completion.md:41-48`).
Replacement: "`wait-for-turn` or `none` means there is nothing to push - still working, not yet quiet long enough, or
someone else prompted that session since: leave it, and when it stays quiet without a result, ask the user whether
they spoke in that window."
Tests quoting it: none.

## P6 - NARROWER - NIT
`planning-and-delivery.md:389-390` "a dialog, a menu, typed input, a permission or a login (status shows its
`attention` as `needed`)". Status `attention` is `needed` only for a non-idle hook notification
(`src/application/observation/window-session-facts.ts:150-165`); dialogs, menus and drafts come from the screen
(`window-judgment.ts:193-212`). The action the sentence prescribes ("tell them which window and what it asks for")
rests on the inspection's `ask-user`, so nobody goes wrong; the parenthetical reads as covering all five.
Replacement: "... typed input, or a permission or login prompt (that last kind also shows in status as `attention`
`needed`) - so tell them ..."
Tests quoting it: none (`agent-text-live-guidance.test.ts:1144` quotes an `attention: needed` sentence of another file).

## P7 - CONFIRMED - NIT
`planning-and-delivery.md:96` "`step-item-unknown` names the real count as `acceptance-items:<n>`". With supplements
each package adds `acceptance-items:<requirementId>:<n>` (`src/capabilities/tasking/decide.ts:107-124`,
`tests/capabilities/tasking/decide.test.ts:320-323`); the extra entries are self-explaining.
Replacement: "... as `acceptance-items:<n>` (a supplement's as `acceptance-items:<requirementId>:<n>`)".
Tests quoting it: none.

## P8 - CONFIRMED - SHOULD-FIX
`planning-and-delivery.md:95-96` "a criterion without a step as `test-contract-uncovered:<item>`". A supplement's
criterion is labelled `<requirementId>/ac-N` (`src/governance/ledger/requirement-acceptance.ts:76-82`,
`src/capabilities/tasking/decide.ts:330-347`); `failWithBlockers` keeps a blocker in `details` only when it matches
`[A-Za-z0-9_.:-]` (`src/kernel/error.ts:50,262-270`), so the `/` reduces it to the bare `test-contract-uncovered`.
On a test contract for a supplemented real-environment Demand the Controller gets no item to copy and must compare
the steps with every package itself (recovers).
Replacement: "... a criterion without a step as `test-contract-uncovered:<item>` (a supplement's criterion shows
only `test-contract-uncovered`: compare the steps with its package's list) ...". A code fix (admit `/` in detail
values, or emit the supplement label with `:`) may be the better repair; that is the fix pass's call.
Tests quoting it: none.

## R1 - CONFIRMED - SHOULD-FIX
`review-and-completion.md:57` "the decision is the stop." Contradicts `SKILL.md:132` ("A recorded decision is a step
boundary, not a stop: go on from its `next` while it names you"), which 1.2.1 introduced after this sentence was
written (`git log -S`). After a rework or a non-final accept, `next` names the Controller's own
`wakeflow_prepare_delivery` or `wakeflow_plan_target_task` (`src/kernel/next-projection.ts:58-110`); a Controller
obeying the reference ends the turn with the correction undelivered until the user writes again. Ordinary path; no
refusal, the user's next message recovers it.
Replacement (same line): "The turn in which the callback landed may run from the inspection to the decision in one
go, and on from the decision's `next` while it names you."
Tests quoting it: none for this sentence; `agent-text-live-guidance.test.ts:481,488` pin the SKILL sentence it
contradicts (keep that one).

## R2 - CONFIRMED - SHOULD-FIX
`review-and-completion.md:59` "send the returned permit to your own window through the helper so the landing is on
record". The desktop helper has no send command (`src/hosts/claude-code/assets/desktop.mjs:1145-1168`: preflight,
launch, trust, sessions, rebind, nudge, landing) and Codex has no helper (`src/hosts/codex/codex-host.ts:16-24`,
`assets: null`); only tmux has `deliver`. Nothing waits on callback landing: allowed decisions and the completion
gates never read it (`src/capabilities/result-review/service.ts:1496-1518`; no callback term in
`src/governance/demand/demand-verify-gates.ts`). Desktop and Codex Controllers look for a step that does not exist,
then review anyway.
Replacement (same line): "... Once it is `silent`, review as usual - no decision waits on the callback; to put its
landing on record, call `wakeflow_rearm_delivery` with that `callbackId` as `deliveryId` (refused `callback-pending`
or `callback-landed` otherwise) and send the returned permit to your own window as its `hostAction` names." Whether
a desktop session or Codex thread can send to itself is host behaviour not checked here; if the fix pass cannot
establish it, drop the second half for those hosts.
Tests quoting it: none.

## R3 - CONFIRMED - SHOULD-FIX
`review-and-completion.md:61-64` gives two causes for a missing allowed decision. `allowedDecisionsFor`
(`src/capabilities/result-review/service.ts:1496-1518`) also drops accept for a non-`completed`/`needs-review`
outcome or no managed evidence (`decide.ts:481-527`), rework at the brake (`decide.ts:559-561`), and
`request-another-attempt` at the attempt capacity, on a non-rerunnable classification or a repeated flaky step
(`decide.ts:710-728`). After two reworks the Controller finds neither stated cause; the brake paragraph (line 245)
and `rework-brake` in refusals get it to escalate after a refused rework.
Replacement (extend lines 62-63, at most one new line): "... the reason is in the unit: the target's completion
evidence is still `pending` or is `session-replaced` (above), the result's outcome, the rework brake or the attempt
budget, a step's classification (step 11), or the Demand waiting on a decision. Act on that cause; ..."
Tests quoting it: none.

## R4 - NARROWER - NIT (no change recommended)
`review-and-completion.md:71` "a passing step cannot be sent back". The redo of an all-pass attempt for a missing
completion record names passing steps (`src/capabilities/result-review/decide.ts:651-664`). But the table row is
about disagreeing with Test's verdicts, and the redo is spelled out at line 56 and line 193 ("Only redoing the
attempt (above) names it again"). Nobody goes wrong.
Replacement: none.
Tests quoting it: `tests/artifacts/agent-text-claims-and-choices.test.ts:88`.

## R5 - REFUTED - NIT (no change)
`review-and-completion.md:149-150` "record the decision without it and say in its text what the member held". A
current server never refuses `userAnswer` as `invalid-request`: it is in the request schema, and the requirement
(`resumption-user-answer-missing`, `decide.ts:414-419`) arrived in the same commit as the member and `waitingOn`
(`35b1a170`). The only server that refuses `userAnswer` at that member is one older than 1.4.8, which also never
requires it. So the fallback cannot lead to `resumption-user-answer-missing`; the finding's path needs a refusal
that does not occur. (A host that validates against a stale cached schema would fail before Wakeflow, with no
Wakeflow `invalid-request`; the sentence does not apply to that.)
Replacement: none.
Tests quoting it: `tests/artifacts/agent-text-live-guidance.test.ts:2039`.

## R6 - NARROWER - NIT
`review-and-completion.md:154` "the broken rule in `causeReason`". True for the decision-record rules
(`failDecision`, `src/capabilities/result-review/service.ts:281-290`); a schema refusal puts it in `details.schema`
(`src/kernel/tool-registry.ts:91-96`). `references/refusals.md:6-8` says both, and the snapshotDigest example the
finding cites is spelled out at lines 144-145 of the same reference.
Replacement (same line): "... and the broken rule in `causeReason` (a schema rule in `details.schema`): fix that
field, do not guess."
Tests quoting it: none.

## R7 - CONFIRMED - NIT
`review-and-completion.md:245-246` "every decision result carries `reworkCount`". Implementation results carry
`target.reworkCount` (`service.ts:2162-2168`); test results carry `target.attemptCount` (`:2379-2385`). The paragraph
is about implementation reworks; nobody looks for it on a test decision to any effect.
Replacement: "The rules brake that loop regardless: an implementation decision's result carries `reworkCount`, and
..." (rewrap within the existing lines).
Tests quoting it: none.

## R8 - CONFIRMED - SHOULD-FIX
`review-and-completion.md:333-334` "returns the Demand to `implementation-delivery-planning`: plan the repair target
from there." The authorization puts each affected implementation target into `product-defect-rework-requested` on
its existing package (`src/governance/demand/model/demand-aggregate-state-review.ts:270-289`); the frontier's tool is
`wakeflow_prepare_delivery` (`src/kernel/next-projection.ts:75-78`; `tests/scenarios/wakeflow-scenario-acceptance.chain.ts:6015-6030`,
"same TaskPackage"). "Plan" sends the Controller to `wakeflow_plan_target_task`, refused as a second unfinished
target in the repository; it recovers from status. Happens on every product-defect escalation.
Replacement (same lines): "... returns the Demand to `implementation-delivery-planning`: prepare the repair delivery
on each affected target; its task package stands."
Tests quoting it: none.

## R9 - NARROWER - NIT
`review-and-completion.md:357-358` "an archived, completed Demand that is not research can be continued". Continue
also needs the archived pod to exist, be open and be free (`src/capabilities/demand/decide.ts:374-378`). In the
primary pod (never closed) the sentence holds; after a worktree pod is closed the preview shows `pod-unknown:<pod>`
and `references/refusals.md:119` gives Design's way out. The preview, not an apply, reports it.
Replacement (same line): "... can be continued with `wakeflow_continue_demand` while its pod is open."
Tests quoting it: none.

## R10 - NARROWER - NIT
`review-and-completion.md:436` "status lists it as `supplement-attach`". True for the ordinary supplement; a
supplement whose parent was withdrawn is `supplement-stranded` (Design's way out in `board.pending[].parentWithdrawal.wayOut`,
`src/capabilities/observation/service.ts:495-537`), and one whose Demand's pod is gone is `pod-unknown`
(`src/capabilities/observation/decide.ts:288-297`, refusals line 119). Both are owned by the user/Design and named
in status, so the Controller does not wait on them; neither is mentioned in the Controller text.
Replacement (same line): "status lists it as `supplement-attach` (`supplement-stranded` or `pod-unknown` when it can
never attach: status gives Design's way out), and ..."
Tests quoting it: none.

## R11 - CONFIRMED - MUST-FIX
`review-and-completion.md:462` "An accept can carry the step that follows it" and line 477 "Use it when this accept
is the last thing the Demand needs". Only `wakeflow_record_implementation_review_decision` is wrapped with the
follow-ups (`src/entrypoints/wakeflow-public-mcp-catalog.ts:54-60`); the test decision request has
`additionalProperties: false` and no `thenPlan`/`thenComplete`
(`src/contracts/schemas/entrypoints/wakeflow-test-review-decision-request.schema.json:9`). In every real-environment
Demand the last accept is a test accept; following the section, the Controller adds `thenComplete` and the whole
decision is refused at schema admission. Ordinary path, refused call. (Line 145-146's "when your definition has no
... `thenComplete`" would save an agent that checks its schema, which is why this is only just MUST-FIX.)
Replacement: line 462 "An implementation accept can carry the step that follows it, so it does not cost another
turn:"; line 487 "Both need `decision: "accept"` on `wakeflow_record_implementation_review_decision` - after a test
accept call `wakeflow_complete_demand` yourself; they do not combine, and neither changes what" (no new line).
Tests quoting it: none.

## R12 - NARROWER - NIT
`review-and-completion.md:138-140` "`review-unit-stale` means the unit itself changed (a newer or superseding
result, or a decision already recorded on it)". A decision on a superseded or replaced result's id is refused
`result-unknown` (`src/capabilities/result-review/service.ts:1790-1795`); on a unit already accepted or reworked,
`target-phase:<phase>` (`:1797-1798`); `review-unit-stale` (`:1802-1804`) comes when a blocked or escalate decision
was recorded on the same result (`:1306-1316`). The instruction "inspect again" is right for all three, and
`result-unknown` sends the Controller to status and then the unit. The same examples are in
`tooling/codegen/refusal-reference.ts:169-170` (rendered into `references/refusals.md`).
Replacement: "`review-unit-stale` means the unit itself changed (a parked or escalated decision recorded on it); a
corrected result refuses the old id as `result-unknown`, a decided unit as `target-phase`: then inspect again." Fix the
generator note to match and run `refusals:build`.
Tests quoting it: none in tests; the generator note at `tooling/codegen/refusal-reference.ts:170`.

## R13 - CONFIRMED - NIT
`review-and-completion.md:56` "naming every step of `attemptScope` (`null`: every contract step)". For a test unit
`attemptScope` is `{ ordinal, stepIds }` and only `stepIds` is null (`src/capabilities/result-review/service.ts:1436-1438`).
An agent maps it at once; a wrong scope is refused `step-uncovered:<id>` naming the steps.
Replacement: "naming every step of `attemptScope.stepIds` (`null`: every contract step)" (as proposed).
Tests quoting it: none.

## R14 - NARROWER - NIT
`review-and-completion.md:373-374` "already name the target and the criterion". Commit and outside-prompt lines name
the target or result only (`src/governance/observation/demand-attention-text.ts:220-240`). The instruction is to
repeat the lines word for word, which the agent does either way.
Replacement: "already name the target and, where there is one, the criterion" (as proposed, same line).
Tests quoting it: none.

## E1 - NARROWER - NIT
`evidence.md:41-43` "A commit record is not a pointer you vouch for. Wakeflow reads the commit ...". When Git itself
fails (unavailable, timeout, not a repository) the observation is null and the record holds the reference alone
(`src/governance/evidence/managed-evidence-commit-observation.ts:27-43`,
`src/governance/evidence-publication/managed-evidence-capture-planning-service.ts:589-591`); a misplaced checkout is
refused `source-root` instead. Rare, and `evidence.md:52-55` already tells the Controller to check such a commit
itself before recording.
Replacement: append "When Git cannot answer, the record holds the reference alone." after the first paragraph's
second sentence.
Tests quoting it: none.

## E2 - NARROWER - NIT
`planning-and-delivery.md:37-38` "the import records each reported commit with its changed paths" (and the repeats
cited). The import records at most eight (`src/capabilities/result-review/service.ts:862-867,939`) and only what Git
observes; the rest show `verified: false`, null `evidenceId`, empty paths (`:1576-1590`). `evidence.md:49-55` states
this exactly, including "more than eight commits", and the unit shows `verified` per commit, so an agent sees the
gap before citing. Repeats at `review-and-completion.md:164`, `evidence.md:121,144` say "already recorded" in passing
and need no change.
Replacement: `planning-and-delivery.md:37`: "the import records each reported commit it can observe (up to eight)
with its changed paths"; `review-and-completion.md:24` (same line): "Reported commits are already recorded: the
unit's `reportedCommits` gives each verified one's `evidenceId` and changed paths (`references/evidence.md`)."
`planning-and-delivery.md:232` may stay.
Tests quoting it: none.

## E3 - CONFIRMED - NIT
`evidence.md:65-66` "A record cites that path, so a file moved later is a file Wakeflow can no longer re-read." The
apply copies the file into the record's payload (`src/governance/evidence-publication/managed-evidence-publication-payload-materializer.ts:202-222`)
and the evidence gate re-hashes that copy (`src/governance/demand/demand-verify-gates.ts:203-219`). The advice (keep
your own outputs under `controller-checks/<demandId>/`) is still right; only the reason is wrong.
Replacement: "The record copies the file at apply and is re-read from that copy; keep the source in place until
then, and where you can find it again."
Tests quoting it: none.

## E4 - NARROWER - NIT
`evidence.md:82-84` "recording the same content twice is not a duplicate: the second call ... returns the same
record." The id derives from Demand, source key (root, type, path; commit oid; record id; URL) and payload digest
(`src/governance/evidence-publication/managed-evidence-capture-planning-service.ts:713-725`,
`src/governance/evidence/managed-evidence-source-selection.ts:425-438`); identical bytes under two paths are two
records. The use the paragraph recommends (re-recording the same file to confirm it is unchanged) is right.
Replacement: "Because identity derives from the source and its content, recording the same source unchanged twice
is not a duplicate: ..."
Tests quoting it: none.

---

## What I ran and what I only read

Ran: `git status`, `git log -S` on the R1 sentence and on `userAnswer`/`resumption-user-answer-missing`, `grep`
over `src/`, `assets/agent-text/`, `tests/` and `tooling/codegen/` for each finding's fragments and tokens, `wc` on
the four sources and the two rendered SKILLs, and the budget constants in `tests/artifacts/agent-text-honesty.test.ts`.

Read only: every cited source location above and the four text files in full. No test was run: each verdict
settles on the code path read end to end, and the machine is busy; in particular P8's truncation follows from the
detail pattern at `src/kernel/error.ts:50` and was not executed. Nothing in the development tree was changed; no
host binary, session or tmux server was started.
