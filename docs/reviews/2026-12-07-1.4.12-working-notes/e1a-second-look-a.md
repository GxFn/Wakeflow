LAND AFTER 2 FIXES

Second look at E1a, reviewer A. Tree: `33183226` plus `lanes/e1a-step1.patch` in a fresh scratch directory of my own.

## Fixes

1. **`tooling/codegen/refusal-reference.ts:176`** (rendered at
   `assets/agent-text/skills/wakeflow-controller/references/refusals.md:114`): the narrowed `binding-changed` note
   loses the case the old note was written for.
   - Before the fix pass the note said a delivery recorded as rejected before send is prepared again at once. Now
     the only prepare it names comes "once the steps an inspection gave (`release-claim-and-launch`) have run", and
     the ask-the-user sentence covers only a delivery that landed or stayed indeterminate.
   - A rejected-before-send outcome has already released its claim (`release-authorized`), so its window is replaced
     through `launch-and-bind` or a relaunch and no inspection gives `release-claim-and-launch`. The note now names
     no step for exactly the case `tests/capabilities/delivery/service.test.ts:74-125` pins (the 1.3.0 desktop
     deadlock: `failed-before-send`, then `replaceFixtureWindowRoute`, no claim held). A cautious Controller either
     stalls or asks the user when nothing calls for it. The same applies to a window that changed under a prepare
     (`src/capabilities/delivery/service.ts:437-446`, `assertBindingUnchanged`).
   - How I know: the base note and the new one read side by side, and that test's setup. The ruling's wording (fix
     brief, A-S1) has the same gap; the implementer followed it word for word.
   - Smallest change: put the condition on the question, not on the prepare, then `refusals:build`. For example:
     "Unless its result was imported, prepare the target again with a new idempotency key: the replaced window gets a
     new envelope at once, without using up the re-arms, and the new prompt names the current binding. Only when the
     window was replaced other than by the steps an inspection gave (`release-claim-and-launch`) and its delivery
     landed or stayed indeterminate, ask the user first whether the earlier conversation is gone (an archived one can
     be restored), because after the new prepare it can no longer import its result." The question still comes only
     in the ruled case.
2. **`tests/capabilities/result-review/service-import-and-callback.test.ts:421-450` and `:484-544`**: the rule "the
   earlier-session section only for `after-binding-replaced`" is pinned at one negative point only,
   `tests/capabilities/delivery/service.test.ts:120-123` (an implementation re-prepare through
   `after-rearm-exhausted`).
   - How I know: break E1 (section for every admission except `planned`, at `service.ts:1114-1116`) passed
     `prompt.test.ts`, the four relaunch walks and all of `service-import-and-callback.test.ts`, including the rework
     prompt (`prepared`, :428), the rework re-prepare after the re-arms ran out (`reprepared`, :435) and the test
     delivery re-prepared after a rejection before send (:527). Only `service.test.ts:120-123` failed (33 passed,
     1 failed). A narrower break adding only `rework-requested`, remediation or retest would pass every test.
   - Smallest change: assert, for those three prompts, that `permit.prompt` lacks the section title in both languages
     (helper as at `relaunch-holding-delivery.test.ts:68`, or the loop at `service.test.ts:121`). Three lines.

## Per decision

- **S1**: done as decided (`tooling/codegen/refusal-reference.ts:176`), with a regression in the old case (fix 1).
- **S3**: done differently, acceptable (`tests/capabilities/delivery/claim-after-committed-outcome.test.ts:139`;
  point 2). Its comment at :141 rests on a false premise - reword in passing, not a land condition.
- **S4**: done as ruled. Flag derived once at `src/capabilities/delivery/service.ts:1114-1116`, carried in
  `PromptSources` (:715, :772); rendered at `src/capabilities/delivery/prompt.ts:445-449`, :468; text and maximum
  at `src/governance/delivery/delivery-prompt-capacity.ts:41-55, 106-110, 132`. About 42 `src` lines, at the stop
  line.
- **N4**: done - old import refused `delivery-unknown`
  (`tests/capabilities/endpoint/relaunch-holding-delivery.test.ts:263`, :370).
- **N5**: done - the comment at `src/application/observation/window-delivery-facts.ts:74-78` is true.
- **N9**: done - three rows at `tests/application/observation/window-delivery-facts.test.ts:131` and following
  (another window's nudge record not counted; another session's prompt after a release and replace not counted; an
  unreadable entry gives `null`). The record-count half of the completeness check is not exercised, as the handback
  says.

## Point 2: attacking the S3 reachability argument

- The guard is reached only inside one Demand: `deriveClaimBlocker` (`src/capabilities/delivery/decide.ts:257-260`)
  refuses a holder of another Demand before it reads the cover, so a second Demand, a pod's Demand or a continued
  Demand under a new id never reaches `committedReleaseCovers`.
- Within one Demand a live claim of target A cannot meet a prepare of another target on A's window
  (`src/capabilities/tasking/decide.ts`): another implementation target of the same repository - lineage allows one
  open one per repository, and an in-flight one is not replaceable (:174-199); another repository - topology refuses
  the window (:267-281); a test target - test planning needs every implementation target accepted (:360, :460-468),
  implementation planning is refused `test-target-present` while one is present (:444-454), a retest needs the
  earlier test finished; a superseded target - replaceable phases are not in flight, and a superseded state carries
  no `currentDelivery` (`src/governance/demand/model/demand-aggregate-state-model.ts:207-210`).
- So the one producible path under a live claim is the one the test takes. **B5 again** (the cover accepts any
  outcome): caught by the third test, `claim-after-committed-outcome.test.ts:139` (2 passed, 1 failed).
- Its comment at :141 says the window is unique per repository; that is false - a pod may hold several product
  windows per repository (`tasking/decide.ts:262`, `repository-window-ambiguous`). What holds is lineage, topology
  and the test-planning gates.
- Two dead-claim states reach the guard; neither is a takeover. Proposed register notes (E3b or later):
  1. An import cut between its commit and its release leaves A's claim with a `retain` outcome. A's rework prepare,
     or a test target on that window after A is accepted, is refused `window-claimed` with no stated way out (the note
     says "do not release its claim"; the claim is not an orphan). By reading, the way out is the target replaying
     its import (`src/capabilities/result-review/service.ts:1112-1131` releases the fence); not run. Candidate: the
     cover also accepts the fence of a delivery whose result was imported.
  2. A rejected target whose release was cut and which is then superseded: the cover skips superseded entries
     (`service.ts:455`) and that state has no delivery to read, so its replacement is refused `window-claimed:<A>` on
     a live, registered window (release needs expiry and a window not alive). Before E1a every prepare and re-arm was
     refused here - no regression; the cut needs a process exit between the outcome commit and the release.

## Point 3: the prompt section

- Only for `after-binding-replaced`: yes (`service.ts:1114-1116`); its scope is under-pinned (fix 2).
- Derived once: `renderDeliveryPortablePrompt` (`prompt.ts:452`) has one caller (`service.ts:732`) and reads only
  `input.earlierSession`; no phase or admission lookup.
- Nothing stored moves: body and digest are fixed in the envelope at prepare
  (`src/governance/delivery/delivery-envelope.ts:526-527`) and checked on parse (:645-646); replay and re-arm read
  the stored envelope (a re-arm does not re-render, `service-import-and-callback.test.ts:317`); the flag lives only in
  `PromptSources`, no persisted member. The decoded-history and replay tests pass on my tree.
- Both languages say the same, no identifier (`delivery-prompt-capacity.ts:41-55`); inside the capacity measure
  (:106-110, summed at :132) and the independent sum (`tests/governance/delivery/delivery-prompt-capacity.test.ts:34`).
- True in the six phases: "may have received" holds in each, including a `delivery-prepared` whose prompt was never
  sent (indistinguishable from one sent with no outcome recorded). A send refused before sending is recorded as
  `host-effect-rejected` first, which takes `after-rearm-exhausted` and gets no section.
- Other readers: the callback prompt is rendered apart and unchanged (`prompt-desktop-callback.test.ts:83`); the
  desktop helper's message file carries the stored portable prompt; landing through the observer works with the
  section (relaunch walks pass and assert it at :244, :365); the pinned digests pass.

## Point 4: S1's guidance

True against the code: a new envelope at generation 1 (`service.test.ts:117`), the current binding in `hostAction`
(:118), the old conversation's import refused after the new prepare (`relaunch-holding-delivery.test.ts:263`, :370).
In the reference's form (one paragraph, step name in code). It sends the Controller to the user only in the ruled
case (replaced another way, landed or indeterminate). Fix 1 is the one defect. "An archived one can be restored" holds
on desktop (the app's unarchive); for Codex not checked, and the Codex port counts an archived thread as absent
(`src/hosts/codex/codex-window-transport-port.ts:27`) - the words rest on desktop alone (RC-11).

## Point 5: the move to `33183226`

- The five conflicts are resolved as the handback describes. `L07 DE1`, `H36` and the helper `landed` are gone from
  `tests/application/observation/window-judgment-steps.test.ts`; `L03 E3 = L11 D3` is untouched (read in the patch).
- Recounted myself from the compiled fixture with my own size function (no claim 1, unread 12, not landed 10, landed
  2, unregistered or imported 0): cells 354,432, states 742,272. Cells by arithmetic: holdings 12 x (1 + 17) = 216
  to 12 x (1 + 25) = 312; 245,376 / 216 = 1,136; 1,136 x 312 = 354,432. Both tests pass
  (`window-judgment-steps.test.ts:434`, `window-judgment-product.test.ts:204`).
- ADR-0034 says 9 ask reasons (`docs/decisions/0034-local-usage-records.md:144`). Usage width test passes (497 of
  512 is the handback's figure).

## Point 6: corrected statements (handback section 6)

N1, N2, N3, N6 true. N8 true in substance; "the holder's process ended" is looser than `holderGone` (session ended
other than by a clear, on a transport where that means the window is gone, no other session in the process;
`src/capabilities/endpoint/decide.ts:259-268`) - use the code's words in the final handback.

## Checklist

RC-01 not triggered (no schema member; the prompt is a stored string digested by the same function). RC-04: a
Controller holding the old reference prepares at once after a rejection before send - still right. RC-11: point 4.
RC-14 not triggered (no budget or pin changed in part A). RC-16: fix 1. RC-18: nothing moved or renamed in part A.
RC-26: test 3 deletes binding files directly as fault injection for a lost record; the N9 rows write hook records
through `writeObservedHookRecord` and nudge files directly, as the helper does. RC-27: step 2's tier 1 reruns the
whole change set.

## What I ran (pinned Node 26.13.1, my own tree, one run at a time)

Typecheck of tooling and tests: clean. Baseline: 20 focused files, 116 of 116 (delivery service and prompt, prompt
capacity, claim tests, relaunch walks, import and callback, window-judgment steps and product, delivery facts,
decoded histories, usage width). Break B5 (`service.ts:460`, any outcome): caught by the third claim test. Break E1
(`service.ts:1114-1116`): caught only by `service.test.ts:74` (33 passed, 1 failed). Both restored, `cmp` clean. The
recount script of point 5.

## What I could not check

A Codex archived thread being restored; the import-replay way out of dead claim 1; the helper's message file on a real
host; N9's record-count half; the usage width figure. No gate, rebuild, smoke or scenario chain, per the brief.
