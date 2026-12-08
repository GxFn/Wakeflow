LAND AFTER 3 FIXES

# 1.4.12 batch T0c: second look after the fix pass

Line numbers refer to the lane tree (base `ea0a1b75` plus the overwritten patch). Every run was made in a scratch copy of the lane
tree without `.git`, on Node 26.13.1, focused and one at a time. Every break was restored, and the eight files I touched compare
equal to the lane.

## Fixes, most severe first

**F1. The record step takes its disposition from the holding, not from whether this is the first record.**
`tests/application/observation/window-judgment-steps.test.ts:252-256`.
- What is wrong: a `sent` holding always records `indeterminate`, also on a reevaluation (`run.phase` already
  `*host-effect-indeterminate`). The service does something else there:
  - with a resolution, it records `rejected-before-send` (`src/capabilities/delivery/decide.ts:102-121`);
  - without one, it refuses `landing-evidence-missing` (`:154-157`);
  - the aggregate refuses a second indeterminate (`demand-aggregate-state-delivery.ts:431`).
- No list renders two records today, so the tally is unaffected. But H36's way out is exactly that second record (E1a's brief
  says so), and the model cannot see it.
- How I know (run): with `RECORD_OUTCOME` rendered twice in `releasingClaim`, the patch's model keeps all 6,720 H36 states refused
  at prepare (`target-phase:*host-effect-indeterminate`). With the change below, all 6,720 pass. With the change and the
  shipped steps, the tally is identical to the handback's.
- Smallest change, one condition: `: holding.attempt === "sent" && wakeflowOutcomeRecording(run.phase) === "first"`. Say it in the
  comment at :238-243.

**F2. The notes for E1a (handback §5) mislead in two places.**
E1a is in flight, and its brief tells it to read these notes when they exist.
- (a) The test models only record and prepare; any other tool is refused `no admission modelled for it` (:261).
  - E1a's item 2 offers a rearm onto the replaced binding, or a plan replacement; neither is modelled.
  - Run: rendering `wakeflow_rearm_delivery` in place of the prepare fails with that message, not with "narrow or delete".
  - Add: the call E1a renders needs its admission in `toolStep`, read from the real code. For a rearm that is
    `wakeflowRearmablePhase` plus the rearm route's `binding-changed` check (`src/capabilities/delivery/service.ts:2048-2049`).
- (b) "The way out is a second record … No step renders it" invites a second `RECORD_OUTCOME` step. Step lists depend only on the
  action, so that step would run for every claim holding of the row.
  - Run, with F1: H36 passes, but 13,440 failed-before-send and resolved-indeterminate states then refuse the second record with
    `target-phase:*host-effect-rejected`.
  - Add: the second record must be one call made only after an indeterminate result, or the exit lies in an admission. F1 is
    needed before the model can show either.
- The rest of §5 holds against the code:
  - the step lists (tmux: close, launch, replace, mark; desktop: launch, replace, permission mode, title);
  - 6,720 + 13,440 = L07 DE1;
  - "at least 13,440 invisible to the judgment";
  - an indeterminate record after the release is admitted (claim handling `retain` touches no claim, `service.ts:1785-1787`);
  - the M1 constraint and the deletion messages.

**F3. The notes for E3b (handback §6) carry first-round counts.** Re-simulated on the final tree:
- Decision 5 (landed: ask; otherwise record, then the row's steps without a claim), presence present: 80,640
  `replace: claim-held`, which is 13,440 × 6 holdings including the new `sent` ones (was 53,760). The record refusals
  `target-phase:*host-effect-accepted` stay at 5,376.
- The same with presence unknown: 5,760 (was 3,840) and 384.
- A live window allowed to release: 80,640 L07-shaped refusals plus 26,880 H36-shaped ones
  (`prepare: target-phase:*host-effect-indeterminate`), and 53,760 pass. The note names only the L07 shape.
- Whether it matters for E3b's decision: no. Only failed-before-send holdings, and indeterminate ones with no record, can go
  "record, then on without a claim". But the table should carry these numbers so E3b's runs match it.
- The rest of §6 is true: only `present` and `unknown` reach `checkout-missing` (`window-judgment.ts:287-312`); `landingOf` is at
  `window-delivery-facts.ts:47`; the `resolution-phase` sentence holds.

## Nits (cheap, optional)

- **Holdings are not frozen,** although the memo comment (:401-404) and handback §1.7 call them fixed or frozen. `readonly` guards
  them at compile time only.
  - Run: a holding mutated through a cast after its first H36 use gives H36 480 with the memo and 2 without it.
  - Fix: `Object.freeze` in `holdingsIn` (:90-98).
- **RC-22: an unrelated import move.** `tests/governance/demand/demand-aggregate-state.test.ts` moves the
  `createTargetDeliveryReworkContext` import (patch hunks at base 4-7 and 24-26). The repository runs only `biome lint` and
  `biome format`, which do not move imports, so the move is unrelated to the S1 case. Revert it; that also removes merge noise.
- **Time cut.** The per-state checks are functions of the memoized value alone. Run them once per distinct projection (keep the
  first facts for the message) and add the per-state count to the tally. Measured at load 3-5: 153-163 ms against 241-244 ms,
  with the same tally, about 20 lines.

## Answers

1. Per decision:
   - (1) M1: done as decided (:250-251). The break fails. Handback §3 is correct: I recounted 679,296 states, of which
     16,800 + 1,680 + 1,680 are refused.
   - (2) M2: done (attempt :85, :101-107; H36 entry :360-372, citing H36 and E1a; 6,720 states), with defect F1.
   - (3) S1: done (`demand-aggregate-state.test.ts:197-202`). With the clause off it fails "Missing expected exception", 1 of 6
     tests.
   - (4) S2: done, with conditions named, but the counts are stale (F3). The batch label is E3b (:376).
   - (5) S3: done (:119-128): the race, what it leaves, the dead end, B29. No entry.
   - (6) N1 (`wakeflow-target-phases.ts:9-10`), N2 (:37-39), N3 (§6) and N4 (:441-470): done. All four messages were produced
     (point 5).
   - (7) Memo: done (:385-415, about 25 lines). The tally is identical with it on and off (my run). "Frozen" is untrue (nit).
   - (8) Size: 476 lines, accepted. (9) Level tool: untouched. (10) `phaseForDisposition`: not exported, named with its copies
     (`OUTCOME_PHASE_SUFFIX`, `toolStep`).
2. M1: the check is the service's, in the service's order: phase, then the route's binding (`binding-missing` when there is
   none, `binding-changed` when it differs from the envelope's), as in `assertOutcomeRecordable`, `loadRoute` and
   `service.ts:1736-1741`. The fence is not modelled. My break (record after launch) fails with
   `wakeflow_record_delivery_outcome: binding-changed` on a failed-before-send holding in `absent-not-resumable`.
3. M2 and the entries:
   - The record follows `deriveDeliveryDisposition` for every holding and attempt on a first record, and for one reevaluation.
     It does not for a second record in the same list (F1).
   - H36's `when` admits exactly the 6,720 `sent` holdings of `absent-not-resumable` with `release-claim-and-launch`, each refused
     at prepare with the two pinned strings. It is disjoint from L07, since `sent` implies no arrived record.
   - L03 E3 = L11 D3 is 12 holding kinds × 13,440 = 161,280 states, all refused `release-claim: claim-active`. That refusal
     comes only from the first step, and any other refusal inside the entry throws. Ignoring the holding is right.
4. Memo:
   - The outer key is `Object.values` of the seven other members in a fixed order. No value contains `|`, and `reason` is never
     `""`, so keys cannot collide.
   - Every function after `judgeWindow` takes only the `Projection` (enforced by TypeScript), and I found no read outside it.
   - Rebuilt holdings give the same tally, only slower (710 ms). A wrong hit needs a mutated holding (nit).
   - On and off: 656,256 states (pass 137,610, asks 315,378, observe-first 15,108, L07 20,160, H36 6,720, L03 161,280);
     287 outer keys and 2,103 projections.
5. S1, N1-N4: as decided. Each message, produced by a run:
   - "H36 has a state that now passes: narrow or delete it (batch E1a)" (a partial H36 fix);
   - "L07 DE1 meets a refusal it does not pin, release-claim: claim-active" (release ignores absence);
   - "L03 E3 = L11 D3 is reached by no state: no longer needed, delete it (batch E3b)" (a judgment fix);
   - "L07 DE1 no longer meets every refusal it pins: narrow it (batch E1a)" (record admitted on accepted).
6. Notes: see F2 and F3.
7. Time:
   - Level 0 is right: the file imports only `node:assert`, `node:test`, `src/` and a pure fixture.
   - Quiet: test 229-251 ms, file 0.38-0.41 s. Generation takes 45 ms, judgment +25, the outer key +45, the per-state loop about
     110.
   - The cut is in the nits. Otherwise the file goes to the over-budget list if the gate puts it there.
8. Checklist, only what the fix pass can change:
   - RC-16, RC-17, RC-18, RC-19 and RC-26 hold.
   - RC-22: nit.
   - RC-27 holds. `run-srkXgC` is `failed` only because of two cancelled `.load` tests, which were rerun alone and passed
     (`run-yEFMvM`, `run-9TO2a9`). Cite all three.
9. Landing watch:
   - The patch applies to dev head `441e9cf4` with only a +15 offset on the second `service.ts` hunk. E1b's hunks (base 42, 59,
     639, 662, 1093) do not meet it.
   - On that head plus the patch, the window, phase, aggregate and delivery tests pass 34/34, and the steps tally is
     unchanged: N1, E1b and E2b leave the judgment, step lists, both `decide.ts` and the phase table alone.
   - Places that need a human eye:
     - (1) `assertOutcomeRecordable` and (2) `demand-aggregate-state-delivery.ts:424-436`: E1a (base without T0c) works on the
       record, prepare and rearm path there.
     - (3) The new table at the end of `wakeflow-target-phases.ts`, beside `wakeflowRearmablePhase`.
     - (4) Any lane changing the judgment, step lists, decisions or phase table moves 656,256 or the tally: rerun the test
       after each merge.
     - (5) The aggregate test's import block.
     - (6) T0a's generator now lives only in the fixture.
   - E1a can empty L07 DE1 and H36 only once F1 and F2(a) are in.

## What I ran

- The baseline (8/8) and the tally with the memo on and off.
- My six first-round breaks (resumable relaunch, cleared tmux adopts, release ignores absence, prepare ignores the replaced
  binding, desktop always registers, record after launch): all fail, each naming the state and the step.
- The four N4 messages; the double-record simulation under both models; a rendered rearm step; the rule-removal recount;
  decision 5 and the live-window release on the final tree; rebuilt and mutated holdings; the timing split and the cut;
  the aggregate clause off.
- A `patch -p1` trial apply onto the dev head, with 6 focused files: 34/34. Biome lint and format on the 7 files: clean.

## What I could not check

- The full gate, the remote gate, the rebuild and the smoke (not allowed); the fix pass's receipts beyond their status fields.
- A live Controller (whether it declares `sent`, how it resolves); how E1a's eventual exit meets the model (F2).
