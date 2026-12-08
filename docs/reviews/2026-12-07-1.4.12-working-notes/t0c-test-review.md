MUST-FIX 2 / SHOULD-FIX 3 / NIT 4

# 1.4.12 batch T0c: independent review
Line numbers are in the lane tree (base `ea0a1b75` plus the patch). In `src/capabilities/delivery/service.ts` the base line is
lane - 1 before line 1630 and lane + 6 after line 1639. Counts are states of the steps test; present and unknown are presence kinds.

## MUST-FIX
**M1. The record step leaves out the route's binding precondition.**
`tests/application/observation/window-judgment-steps.test.ts:225-231` against `src/capabilities/delivery/service.ts:1736-1741`.
In the service, `loadRoute` refuses `binding-missing`, and an envelope binding other than the current one is `binding-changed`.
- Surviving break: in `src/hosts/claude-code/claude-code-window-steps.ts:81-84`, move `RECORD_OUTCOME` after `...launch(input)`.
  The test stays green with the same tally. The service refuses that record with `binding-changed`, because the launch's
  `register` or `replace` installed a new binding first. E1a and E3b both rework these step lists.
- The same gap makes handback §6(d) wrong about the service. With the rule removed, the record on an unregistered window is
  refused first: 16,800 of the 19,200 added states fail (13,440 `binding-missing`, 3,360 `target-phase:*host-effect-accepted`;
  2,400 end as observe-first), not 10,080 "with the same refusals".
- Fix: two lines after the phase check, in the same order as the service:
```ts
    if (run.binding?.bindingId !== INSPECTED.bindingId)
      return refused(`${tool}: ${run.binding === null ? "binding-missing" : "binding-changed"}`);
```
  Run in the scratch copy: the tally is unchanged (548,736 states; pass 116,910, asks 264,078, observe-first 13,188, both entries
  the same). The break then fails with `wakeflow_record_delivery_outcome: binding-changed: {"facts":…}`. Correct §6(d).

**M2. "Sent but never landed" is modelled as failed-before-send.**
`tests/application/observation/window-judgment-steps.test.ts:95-99` (`NOT_LANDED`) and `:228-231`: a `delivery-prepared` holding
with no arrived record always records `host-effect-rejected` and drops the claim.
- In the service, a first record of a `sent` or `unknown` attempt with no landing is `indeterminate` and keeps the claim
  (`src/capabilities/delivery/decide.ts:128-160`; Claude Code's `landingEvidence` is `session-hook`). A `resolution` on a first
  record is refused `resolution-phase` (`:106-108`). The Controller declares `failed-before-send` only for a delivery never sent
  (`assets/agent-text/skills/wakeflow-controller/references/planning-and-delivery.md:59-60`).
- Reachable: the prompt is sent, then the window dies before its UserPromptSubmit hook. The judgment says `absent-not-resumable`
  and renders `releasingClaim`: release (admitted), record (indeterminate), launch (admitted), then
  `wakeflow_prepare_delivery: target-phase:host-effect-indeterminate` (`prepare: "no"`, `wakeflow-target-phases.ts:166-170`).
- Simulated with attempt `sent` on those holdings: 6,720 states refused, 3,360 per work type (the `test-` variant alike). Pass
  falls from 116,910 to 110,190. The way out, a second record with resolution `rejected-before-send`, is rendered by no step.
- Fix: add an attempt dimension (`failed-before-send` | `sent`) to prepared holdings with no record; `sent` records
  `*host-effect-indeterminate` and keeps the claim. Then either add a third entry pinning the two refusals, with a register line
  and an owning batch (nearest: E1a, the same row as L07 DE1), or record the maintainer's ruling in the test comment and §5.

## SHOULD-FIX
**S1. "A reevaluation may not record indeterminate again" has no test.**
`src/governance/demand/model/demand-aggregate-state-delivery.ts:431`. With the clause disabled, 53 of 53 tests still pass:
aggregate, route matrix, archive timeline, outcome race, target result, delivery service and decide. The service refuses first
(`landing-evidence-missing`), so only the aggregate guards a hand-built or replayed event. Fix: one case in
`tests/governance/demand/demand-aggregate-state.test.ts`: `indeterminate` on `host-effect-indeterminate` fails `transition`.

**S2. The notes for E3 (handback §10) miss what decision 5 will meet.**
Decision 5 (`docs/reviews/2026-12-07-1.4.12-working-notes/e3-decisions.md:36-42`) keys "landed" on `facts.delivery.landing`.
That value is null for a prepared or indeterminate delivery whose record has arrived, and for unreadable facts
(`src/application/observation/window-delivery-facts.ts:47`).
- Simulated (landed: ask; otherwise record, then the row's steps without a claim), presence present: 53,760 refused
  `replace: claim-held` (the record makes the delivery accepted and keeps the claim), 5,376 refused
  `wakeflow_record_delivery_outcome: target-phase:*host-effect-accepted` (null facts). Presence unknown: 3,840 and 384.
- "Record `rejected-before-send`" is admitted only as the first record of a `failed-before-send` attempt, or as the resolution
  of an indeterminate one (`decide.ts:102-108`, `:141-146`). A sent attempt goes indeterminate first (M2).
- If E3 instead lets a live window release, 80,640 states take the L07 DE1 refusals under `checkout-missing`, outside L07's
  `when`. The test fails, which is right, but the note should say so. Fix: add these three points to the notes for E3b.

**S3. The race is understated in the comment and the register candidate.**
`tests/application/observation/window-judgment-steps.test.ts:113-116`; handback §1 ("outside the rule") and §9.
- Partners: decommission and replace both check the claim under the binding-store lock (`src/capabilities/endpoint/decide.ts:239`,
  `:327`; `src/capabilities/endpoint/service.ts:1628-1647`). Prepare writes the claim and re-reads the binding outside that lock
  (`src/capabilities/delivery/service.ts:435-438`).
- Second site: `settleClaim` (`:468-477`) releases a deferred orphan, then takes the new claim after the append without
  re-reading the binding. A decommission between those two writes sees no claim.
- Consequence: decommission leaves an unregistered window holding a prepared delivery's claim; replace leaves a registered window
  whose claim names the old binding. No landing can follow: the observer writes `user-prompt-submit` only for bound sessions
  (`src/entrypoints/wakeflow-hook-observer.ts:505-521`). Every delivery tool refuses: record (`binding-missing` or `-changed`),
  prepare (`target-phase:delivery-prepared`) and rearm (`binding-changed`). No step list passes.
- Fix: keep the rule, explain this in the comment, and register the race with this consequence instead of "a claim may remain".

## NIT
- N1 `src/contracts/vocabulary/wakeflow-target-phases.ts:9-10`: "聚合的转移守卫仍独立编码" (the aggregate guard is coded
  separately) is half stale. Its outcome-phase part now reads `wakeflowOutcomeRecording`.
- N2 `tests/application/observation/window-judgment-steps.test.ts:40-41` and handback §5: "every Codex state passes"
  contradicts the owner rule at :37-38. Codex presence is always unknown, so such a state would end as observe-first.
- N3 Handback §10, "row 4 / row 2": absent goes to `absent-resumable` or `absent-not-resumable` (`window-judgment.ts:299`,
  `:304`), and the code's table counts from 0. Name the conditions instead.
- N4 `tests/application/observation/window-judgment-steps.test.ts:383-387`, `:409-410`: a partial fix is reported wrongly, as
  "no longer needed (batch X deletes it)" at the first state that passes although others still fail, or, when one refusal goes
  (simulated: record admitted on accepted), as a `deepEqual` diff with no entry name. Fix: "narrow or delete", and a message.

## Per point
1. Unreachable: the listed paths hold (only `takeClaim` and `settleClaim` write claims; every retirement is gated). The race is
   reachable (S3). Another host's claim, or an interrupted release, still blocks decommission (`decide.ts:239`). Rule: agreed.
2. Exclusions hold: imported deliveries (the L07 DE2 class), expiry, holder-gone (tmux `live` needs claude; desktop never sets it),
   unbound flags, `launchValues`. The measurement matches in kind, not count (unbound flags vary, no record-arrived dimension; M1).
3. Effects: release, endpoint and prepare read the same inputs. A record after a release is admitted, as modelled
   (`service.ts:1807`). Wrong: M1, M2. Export `phaseForDisposition` later (second copy: `OUTCOME_PHASE_SUFFIX`).
4. Entries are exact: `when` plus `refused` (:393-397). 116,910 + 264,078 + 13,188 + 20,160 + 134,400 = 548,736. The simulated
   fixes fail as they should. A partial fix gets the wrong message (N4).
5. Breaks: five of mine fail, each naming the state and the step (two in the judgment, one each in a port, the endpoint and
   delivery). One port reorder survives (M1).
6. Table move: the same decision, reasons and paths for all four phases and every disposition (:431 kept). Replays pass, so no
   stored event flips. Gap: S1.
7. Generator: identical. All 245,376 elements equal the old generator, in order. T0a's assertions are unchanged.
8. Size, time and level: see below.
9. Notes: E1a's hold (13,440 of 20,160 states are invisible to the judgment). E3's are incomplete (S2, N3).
10. Level 0 is named and true, and the fixture is pure. No skip, todo, only or retry, and no hook record. Placement mirrors `src/`.
11. `service.ts`: two hunks, the import (base 5-10) and `assertOutcomeRecordable` (base 1629-1645). No overlap with e1b (42,
    59, 639, 662, 1093) or r (185, 207). The dev tree's staged changes leave the file alone.

## The handback's four questions
- **Size:** acceptable. Only the render memo could go (about 8 lines, 20-30 ms). M1 and M2 add 10-15 lines.
- **Time:**
  - Alone: 278 ms of test, 471 ms of file. At load about 13: 547-871 ms of test, 0.84-1.19 s of file. Generation and judgment
    are 193-376 ms of it.
  - The proposed cache, keyed on a hand-kept list of facts, is unsafe: a later-read fact missing from the key hides a failure.
  - Safe: `runSteps` and `when` take only a projection type (transport, condition, action, reason, bound, presence kind,
    checkout, holding), memoized on it; it saves at most half. Do it only if the gate shows more than 1 s; otherwise list in D9.
- **Race:** register it with its real consequence (S3) and keep the rule. An entry would pin a service defect in a steps test.
- **Level tool:** confirmed (`tooling/testing/test-levels.ts:76-77`), and it predates this batch. Eight other pure tests that import
  pure fixtures are misclassed too: cleared-session-link, window-session-facts, prompt, demand-event-sourcing-event,
  cleared-session-rule and its property test, window-launch-instructions, workspace-host-resource-profile. Fix: one hop into
  the fixture's own text, with a tooling test (D9). No rename (`docs/standards/testing-standard.md:48`).

## Checklist
- RC-01 not triggered: no schema, record or persisted shape changed.
- RC-02 not triggered: no inventory or strict reader changed.
- RC-03 not triggered: no tool description changed.
- RC-04 not triggered: no request member or reference text changed.
- RC-05 not triggered: nothing new read back from records or bindings.
- RC-06 not triggered: no layout, reconcile plan or `status` order changed.
- RC-07 not triggered: no apply or recover path.
- RC-08 not triggered: window steps and launch values untouched (my break was restored).
- RC-09 not triggered: helpers untouched.
- RC-10 not triggered: no artifact module renamed; the tool count is unchanged.
- RC-11 not triggered: no agent text.
- RC-12 not triggered: no agent text.
- RC-13 not triggered: no model, effort, mode or title handling.
- RC-14 not triggered: no budget or pinned sentence.
- RC-15 not triggered: no host value table changed.
- RC-16 holds: refactor only (`refusals:check` gives 209 reasons, unchanged). One stale code comment (N1), none in agent text.
- RC-17 holds: both tests reach `src/` by import only.
- RC-18 holds as far as I read: one new export with two production readers, nothing moved. Knip and allowlist not rerun by me.
- RC-19 holds: the new `src/` comments stand before statements.
- RC-20 not triggered: no `fs.cp` and no open handles.
- RC-21 open at integration: `plugins/` is outside the patch, so a `build:` commit must follow the source commit.
- RC-22 holds: the import edits belong to the batch. Biome lint and format are clean on all six files.
- RC-23 not triggered: no gate receipt is cited.
- RC-24 not triggered: version unchanged.
- RC-25 holds: no personal content, local path or identifier in the patch (scanned).
- RC-26 holds: the tests write and read no records. The producibility contract passes 5/5 alongside them.
- RC-27 not triggered: first review, no fix round.

## What I ran
In one scratch copy of the lane tree without `.git`, on Node 26.13.1, focused, one at a time:
- Both window tests: 2/2 (473 / 964 ms). The instrumented tally matches §3 and the pins.
- Breaks: resumable window relaunched, `wakeflow_record_delivery_outcome: target-phase:host-effect-accepted`; cleared tmux window
  adopts its successor, `replace: claim-held`; desktop registers instead of replacing, `register: handle-conflict`; release
  ignores absence, `release-claim: claim-active`; prepare ignores a replaced binding, `wakeflow_prepare_delivery: rearm-available:1`.
- The M1 fix: the tally is unchanged and the break fails. Simulations: M2, the two S2 shapes, a partial fix, and an unreadable
  landing (634,752 states, nothing new).
- Aggregate clause off: 53/53 pass. Aggregate, replays, byte pins, phases and delivery: 50/50.
- Generator identity: equal. Producibility plus window tests: 5/5. `refusals:check`: 209/126. Biome, per file: clean.

## What I could not check
- Not allowed here: the full gate, the remote gate, the rebuild, the smoke and `--changed`. I did not rerun knip or
  `check:architecture`.
- These need a live host: whether a real Controller declares `sent` in M2, the race under real concurrency, and a helper or the
  observer acting inside it.
- Two-host workspaces, the file time at gate load, and the counts of the measurement's own product.
