MUST-FIX 0 / SHOULD-FIX 4 / NIT 9

# Review of 1.4.12 batch E3d (what is left of pods and status)

Reviewer: Opus, effort xhigh; I did not write this batch. Tree: base `38ee0ab0` plus `lanes/e3d-v1.patch`, applied in a scratch copy (sha256
`6c175469…cdad` checked; 33 files, +2,316/-273, nothing under `plugins/`). For extra item (a) the bare base was built in a second scratch copy.

## Findings

**SHOULD-FIX 1 (RC-16): the generated pod-blocker section says a blocked preview's `next` names the step. It does not.**
`tooling/codegen/refusal-reference.ts:888-889` (generated `references/refusals.md:145-146`; the comment at `:251` says the same): "Its `next` already
names the step for `demand-active`, `window-bound` and `worktree-present`".
- The pod spec has no `blocked` rule (`src/capabilities/pod/service.ts:869-872`).
- So a blocked preview takes `blockedNext` (`src/kernel/publication-transaction.ts:225`): frontier and tool are null
  (`src/kernel/next-projection.ts:257-267`), and `plan` is null (`pod/service.ts:749`).

The steps are the close steps in `references/windows-and-pods.md`. Smallest change: "The close steps in `references/windows-and-pods.md` cover `demand-active`, `window-bound` and `worktree-present`; `pod-unknown` is
noted above."

**SHOULD-FIX 2 (RC-16): the `pod-unknown` note says "is no longer configured: it was closed". Two of its four raise sites do not mean that.** The note
is at `tooling/codegen/refusal-reference.ts:185` (`refusals.md:119`).
- `src/capabilities/demand/lifecycle.ts:914` raises it with no `details.podId` when `readDemandLocation` finds neither an active root with an identity
  nor an archive (`src/governance/demand/publication/demand-active-guard.ts:195-211`).
- `src/capabilities/demand/decide.ts:447` blocks `pod-unknown:<requestedPodId>` for any unconfigured requested pod, including a mistyped one.

Both cases send the Controller to report "a change made outside Wakeflow". Smallest change: "…is not in the configuration: it was closed, or never was
one (check the `podId` you sent). Without `details.podId` the Demand's own pod could not be read: read `wakeflow_status` with its `demandId`."

**SHOULD-FIX 3 (Q1): status is silent in one creating state where the pod tool names `pod-window-registration`.** The state: a creating worktree pod,
every window bound, no Demand, and a worktree not ready (receipt missing, from an earlier binding, or checkout absent).
- `src/capabilities/observation/service.ts:1671-1678` takes only unbound windows as registration subjects, so the step is dropped.
- `podNext` (`src/governance/pod/pod-state.ts:121-139`) still returns registration: with `worktree-receipt-missing:<repo>`, or with empty blockers
  when the receipt is stale or its checkout absent (presence check only, which predates the batch).
- No window route covers it: without a receipt the checkout is `unknown`, `checkout-missing` needs a helper launch, and verify passes
  `:pending-registration`.

One way in is `wakeflow_pod` recover on an open pod, which retires receipts whose checkout is absent or whose binding changed. Its result names
registration; the next status names nothing. So "one function, two readers" does not hold in this state. I found this by reading; I did not run it.
Smallest change: when the subjects are empty, use each not-ready worktree's `windowId` (or the podId, as the other steps do), plus one case in
`tests/capabilities/observation/status-pod-lifecycle.test.ts`. Otherwise register it.

**SHOULD-FIX 4 (extra item a; predates the batch, so register it rather than fix it in E3d): a fresh create preview says ready for a creation that
only recover can finish.** Confirmed on the bare base with a probe on the same caller fixture, two pods, and the same failure injected into the last
rename:
- the resent apply answers `plan-drift`;
- a fresh preview from the newly recognised caller returns the staged `demandId` with `blockers: []`;
- applying it gives `precondition-failed/publication`, which has no note in `refusals.md`, so the generic advice ("then preview again") loops;
- with the main pod occupied, the resend gives `plan-blocked`;
- the pod's own Controller also gets a ready preview.

E3d gives the way out. On the base, status listed no recovery and re-offered the cut package's claim. On the tree, status heads with `demand-recovery`
for the pod's Controller and for an unrecognised caller, and lists it for all. How bad: rare (a create cut at its last rename, then a change in recognition), nothing is lost, and status leads out. But the preview states something
false. Smallest change, in a later batch under `src/capabilities/demand/`: when a stage exists for the previewed `demandId`, block with
`demand-publication:<id>` and `next` = `demand-recovery`. `tests/entrypoints/wakeflow-caller-pod-creation-stage.test.ts:129-135` pins the faulty
answer, so that fix flips it.

**NITs**
1. (RC-22) Import blocks were re-sorted beyond the added names, about +140/-135 lines over seven files. Three files import the same as before:
   `observation/decide.ts`, `demand-active-guard.ts`, `archived-demand-observation.ts`. Restore the base order and add names in place; `decide.ts` and
   `service.ts` are where E3c lands.
2. The handback says a creating pod's Controller is never recognised, yet `status-pod-lifecycle.test.ts` recognises one. The behaviour follows the
   ruling (steps are the primary's); fix the sentence in the handback and gate-log.
3. `tests/capabilities/observation/status-codex-unchanged.test.ts:99`: the name still says "byte-identical", but the test now filters registrations
   and compares them as a set. Rename it.
4. `worktree-occupied` note (`refusal-reference.ts:187`): "If no open pod has that id" misses a closing pod that status still lists. Say "Otherwise".
5. A peer-host stale window holding landed work now gets `ask-user`/user; the base gave restart/controller via the restart set. The cause is
   `NO_WINDOW_TRANSPORT_FACTS` plus routing by verdict (`service.ts:1196`, `:1228`). This is conservative, but "the route is the same" in the handback
   holds only on the current host.
6. (Extra item b) `wakeflow_status` with a stage-only `demandId` answers `not-found` ("names nothing here"), while workspace status lists that id as a
   `demand-recovery` subject. Register it in one line. Low impact: the skill's recovery rule calls the tool directly.
7. The pod-busy paragraph of `references/workspace-maintenance.md` ("where that Demand's root is in place") no longer covers stage-only creations,
   which status now names. Incomplete, not false.
8. `tests/capabilities/pod/close-crash-occupied.test.ts` cuts only at the receipt-directory removal. A cut before the projection retirement is not
   covered.
9. The `POD_BLOCKER_NOTES` check accepts an identical literal anywhere in `src/`, so a generic code (`name-taken`) could outlive its raise site. Today
   each noted code occurs once (`worktree-checkout-unknown` twice).

## The eight questions

**Q1 (item 1).** `podNext` now lives in `src/governance/pod/pod-state.ts` and is read by both the pod tool and status (`podLifecycleOf`). For worktree
pods, status lists:
- registration for each unbound window of a creating pod with no Demand;
- decommission for each bound window of a closing pod;
- disposal, unknown-checkout disposal (user) and the second close, with the podId as subject.

These head only for the primary's Controller or an unrecognised caller (`decide.ts:628-637`). The new walk is admitted step by step through ready,
then closing, then removed. Breaks B1 (no `primaryOnly`) and B8 (no lifecycle steps) were caught by it and by older caller-pod tests. The gap is
SHOULD-FIX 3. Verify still gives no `next` for these states, which is unchanged.

**Q2 (item 2).** `podUnknown` means the archive manifest's podId is not configured. The package action `pod-unknown` (user, no tool) heads for every
caller, because `others` skips it. Stranded is checked first; the two are disjoint (withdrawn versus archived parent). Without worktree pods only the
supplements' targets are read, and only their manifests, under the 1,024 cap. The one-pod workspace is unchanged (second test). B4, B7 and B11 were
caught. Heading before a later claim follows E2b's `supplement-stranded` precedent. The wording problem is SHOULD-FIX 2.

**Q3 (item 3).** The batch adds two reason notes and six blocker groups; S1, S2 and N4 concern their text. The generator's literal check does not earn
its place. That check is `TOKEN_LITERAL`, `tokenLiterals`, the literal set and its failure: about 35 tooling lines plus about 20 test lines.
- It works: a bogus note, or renaming `name-mismatch` (`pod/service.ts`) or `branch-disposition-unknown` (`pod/decide.ts`), fails `refusals:check`.
- But it is a weak oracle (N9) and a new gate trip wire. CLAUDE.md's tier-1 rule names `refusals:build` only when a refusal reason changes, and the
  impact report never names it.
- Plain notes would do: keep the six lines as static text (or beside the close steps in `windows-and-pods.md`) and drop the check, with no rule lost.

The crash test (level 2) cuts the close after the pod has left the configuration. Registration is then refused `worktree-occupied` with
`details.podId`; recover retires the receipt; registration is admitted.

**Q4 (items 4, 5).** The sentence is true: close removes the pod from the configuration, so the same key derives the same podId with no replay, and
archives naming it become reachable again. The disposal test (level 1, under 0.4 s per case) runs the printed command through `sh -c` on a disposable
repository: unlocked, locked, and lock released, with a path containing a space and a quote. Both host launches print the same command. It has no
`loadSensitive`, like its precedent `pod-worktree-receipts.test.ts`.

**Q5 (item 6).** Both readers now take the host's refresh owner: status at `decide.ts:520` and verify at `:1714`. The table row
(`next-projection.ts:166`) has no other reader, and `wakeflow-artifact-identity.ts:80` is a refusal. `windows-and-pods.md` ("After a plugin update")
already says the owner comes from the host profile. B5 and B5b were caught, only by `status-artifact-unavailable-owner.test.ts`.

**Q6 (item 7).** `listStagedDemandCreations` reads the stages that have a marker and no `current/` root, skipping unknown names. Each becomes a
`demand-recovery` (create tool, podId from the marker); its package's claim is dropped and its pod counts as occupied. An unreadable stage makes the
list null, and status falls back to the old behaviour. The recover is admitted from any caller. B3, B6 and B9 were caught, each only by the new
level-3 test. Item (a) is SHOULD-FIX 4 and (b) is N6. A live create shows as a recovery while it runs; the `demand-publication` note covers waiting.

**Q7 (item 8).** Status reads delivery facts for a claim window whose checkout is missing or whose runtime is stale, and routes `stale` by verdict:
- desktop: status gives `stale-window-resume`/user, inspect gives `stale`/`ask-user` (`stale-holding-work`), and the desktop-flow sentence matches, so
  (c) is confirmed;
- tmux: unchanged (`return-to-session`, controller).

B2 and B10 were caught, only by the desktop case. Status cannot see a working window, where inspect says to wait for the turn, so status may name the
user step mid-turn; the text keeps "unless it is working". Peer windows are N5.

**Q8.** Nothing new: no event, persisted fact, state member, tool or refusal reason (`refusals:check` counts 212 on base and tree), and no stored
digest, snapshot or event version moves.
- Schema bytes: only the pod request's `idempotencyKey` description, +79 catalog bytes. `reason` and `frontier` in the status result are open tokens,
  so `pod-unknown` needs no Schema value.
- The refusal reference goes from 139 to 153 lines (+14). All are needed except the false intro (S1); `pod-primary` is nearly self-evident.
- Hand-written `src/` is +462/-234, including about 135 lines of import re-sorting (N1) and about 95 moved lines.
- Removable with no rule lost: the re-sorting and the literal check (Q3).
- The tests (1,568 new lines) are proportionate. The long walk in `status-supplement-pod-unknown.test.ts` keeps RC-26 honest.

## Whole batch

- Every new file names its level, has a header, and ran within budget in my runs (longest: about 26 s at level 2, about 20 s at level 3). There is no
  skip, only, todo or retry, and `loadSensitive` is absent as in the precedents.
- Thirteen breaks of my own: B1 to B11 as above, plus the two generator breaks. Each failed at least one test. The files were restored to their
  original sha256 and the build is clean.
- Six rules are caught by a single new test each: B2, B3, B5, B6, B9 and B10.

## Review checklist (base copy, in order)

- Not triggered: RC-01, RC-07 to RC-11, RC-13, RC-20 and RC-27 (a description change only, no new apply/recover path, no host or entry module moved,
  no `fs.cp`). RC-21, RC-23 and RC-24 belong to the landing. RC-19 and RC-25 are clean.
- Triggered and checked:
  - RC-02: the stage listing skips unknown names, and a failure yields null, not a status failure.
  - RC-03: +79 B, with the comment and digest updated. The merged tree is about 109,677 B, over 107 KiB, so it needs the agreed step.
  - RC-04 and RC-05: the change is additive, and the landing read is inspect's delivery-facts reader.
  - RC-06: the order changed but nothing is new on disk. I did not run an upgrade walk.
  - RC-12: the text still says to inspect that one window. RC-14: one pin added, no budget moved.
  - RC-15: `refusals.md` is shared and reads the same on both hosts (not rebuilt). RC-16: S1 and S2. RC-22: N1.
  - RC-17: the generator reads `src/` literals by path with no impact edge (Q3).
  - RC-18: the test imports follow `podMutationNext`'s move and no registry entry is stale (knip not run).
  - RC-26: records come through the tools and the observed-hook fixture (`writeJudgmentRecord` calls `writeObservedHookRecord`).

## What meets the E3c landing

- `decide.ts`: disjoint parts. E3c has the window routes; E3d has `NextActionInput`, `pendingPackageActions`, `podLifecycleActions`,
  `deriveNextActions`, `callerNextFromActions` and `verifyNext`. The only collision is N1's import block.
- `service.ts`, three sure conflicts:
  - the import block (E3c adds `targetAwaitingNewEnvelope`);
  - the `statusDeliveryOf` call in `windowJudgmentsOf` (E3d adds `stale`, E3c adds `earlierBindingDelivery` beside it);
  - `windowRoutesOf` (E3c's `routedConditionOf` must keep E3d's `stale` row).
- On the merged tree, rerun E3d's status tests (E3c's judgment rows can move the inspect pins in `status-stale-delivery-route.test.ts`). Recompute
  the catalog digest and bytes (the budget step), the `desktop-flow.md` budget, the shared pin test and `refusals.md` (153 lines).

## What I ran (Node 26.13.1, scratch copies only)

- Typecheck, `schema:check`, `refusals:check` and `check:architecture`: all exit 0. The 16 new or changed test files in a focused run: 70/70.
- `wf test levels`, the base probe for (a) (deleted afterwards), and the 13 breaks, one runner at a time.
- `wf verify quick` refused the copy (`tooling-input-or-execution-unavailable`), so I used `tsc -b` and the focused runner instead.

## What I could not check

The brief excludes the gate, the artifact rebuild, the smoke, the scenario chain, knip, Biome, `wf impact report` and a live host. I did not run
an upgrade walk (RC-06), SHOULD-FIX 3's state, or a merged tree with E3c.
