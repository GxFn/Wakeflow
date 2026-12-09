LAND AFTER 2 FIXES

Second look at E2a part A (status, `next`, verify). Tree: `95f4f4f5` plus `lanes/e2a-step3.patch` (sha256 `9b0aa894...`) in a new scratch directory; delta read from `lanes/e2a-step3-delta.patch` (`cd594ef3...`). Node 26.13.1. Line numbers are that tree's; `decide.ts` and `service.ts` are under `src/capabilities/observation/`.

## Fixes asked
1. **A Demand that is unloadable only because of a mode drift is handed to the user (worse than step 2).** If an active Demand root is at 0750, or its `identity.json` at 0640 (for example after `chmod -R go+rX`, the case the census was built for), status marks the Demand `unavailable` (issue `root`). verify then gives `demand-root-audit` and `evidence-integrity` the way out "no Wakeflow step repairs that", and `next` is `[null, user]`. Status drops `workspace-maintenance`. Yet the reconcile preview is `ready`, and one apply makes the Demand load again (probe F0 -> F1, F2 -> F3).
   - The reason: `planMaintenance` runs the private-mode convergence before the recovery inventory (`src/capabilities/workspace/maintain-workspace.ts:1372`), while `maintenancePlanBlocked` (`decide.ts:1527`) blocks on the unloadable root anyway.
   - In step 2 verify named maintenance here: the unavailable gates had no repair, and the drift row of local-layout was reconcile's at the first place.
   - Fix: a `private-mode-drift` code in local-layout means the plan is not blocked. While any drift exists, verify's local-layout lists only census codes (`service.ts:1880`), so no user code can sit beside it. I tried the one line `if (local.some((code) => code.startsWith("private-mode-drift"))) return null;` after `decide.ts:1526`: F0 and F2 then give `workspace-maintenance`, and both new test files still pass. I then restored the line.
   - Add one level-2 case: a Demand root at 0750 gives verify maintenance, one reconcile runs, and the Demand loads. Drop the "no Wakeflow step repairs that" clause, or keep it only for the case without a drift.
   - Status half: either ask the census when a Demand is unavailable, as `conflictConverges` does, or register it. Status already sends the Controller to verify (`demand-unavailable`), so after the verify fix the chain reaches the reconcile.
2. **Status's busy line (`service.ts:423`) is held by no test.** I deleted it (my deliberate failure). Both new files and `maintenance-busy-residue.test.ts` still passed. With the line gone, status names `workspace-maintenance` while maintenance is busy, and the preview refuses that (`maintenance-protocol-busy`, probe D0). Add a busy case to `verify-blocked-plan.test.ts`: hold `maintenance-gate` with `withWorkspaceLock` as `maintenance-busy-residue.test.ts` does, plus a stale page. Status must not name maintenance, and verify must give `[null, controller]`.

## Points
1. **S1, protocol states.** I ran each state as a probe.
   - Busy (D0): the gate repair is `[null, controller]`, and `next` is `[null, controller]` even with an orphan claim, a stale window or an assets failure added.
   - Conflict from a stray entry (A1, and test :239): verify gives the user with the protocol way out. The preview is blocked.
   - Recovery-required with a hand-edited block (G0): both tools name maintenance, and the extras do not change that. The reconcile preview itself is blocked by both codes, so the step named is maintenance's recover, which takes no preview. I did not check it with a real intent.
   - Conflict with both a stray entry and 0750 (A0, the case the handback had not built): verify's local-layout shows only `private-mode-drift`, status converges, both name maintenance, and the preview is ready. After the apply (A1) verify gives the user. Status names nothing and shows overall `maintenance` (registered).
   - Markers: the census covers only `.wakeflow-local` and `.wakeflow-active`, so every split-off area starts with `.wakeflow-`. Static-preview blockers carry area prefixes (`program-instruction-`, `maintenance-protocol-`...) and never start with `local:`, `legacy-residue:` or `.wakeflow-`. No user code is swallowed as a marker.
2. **S2 and S7, the ranks.** The table in the handback matches `verifyNext` (`decide.ts:1555-1612`). Your probes, using the real code `local:blocked,program-instruction-unknown-managed-body` (E0):
   - plus an orphan claim: `work-claim-recovery`;
   - plus a stale window whose route is a Controller restart: `window-artifact-stale`;
   - plus a host-asset failure: `[null, user]`.
   That is the ruled shape: the first place gives the blocker, the second place is skipped. Neither step goes through the operation scope's reservation. A stray-entry conflict does not refuse the scope either, so those steps are admitted.
   - **Ruled-order caveat (one line, as asked):** when the `maintenance-gate` lock is a symlink (census `private-mode-unsafe` on `.wakeflow-local/runtime/locks`, protocol `conflict`), the order goes past the skipped second place to `work-claim-recovery` or `window-artifact-stale`. Their operation scope refuses (`io-failure`, reason `maintenance-gate`; probe C0). Status's head `pod-window-registration` is refused the same way. This is rare; register it.
3. **S3.** Test :219 passes: with one unreadable and one missing projection, the preview is blocked, status does not name maintenance, and verify gives `[null, user]` with a way out. A projection at 0644 is not `unsafe`. It is census drift: verify says maintenance and one reconcile cleans it (B0 -> B1). `windows-and-pods.md:371` is true for an unreadable projection.
4. **S4.** Test :199 passes: a 0644 page plus a stale sibling makes status name maintenance with no reminder, and the reconcile repairs both. A hard-linked page goes to the user (:316). `nodePolicyViolation` (`src/workspace/active-projection/active-projection.ts:862`) asks `classifyPrivateNode`, the census's own function in `foundation/filesystem`. There is no second mode rule. Its owner check repeats the one inside `classifyPrivateNode` and is harmless.
5. **S5.** For an empty Demand directory (test :171), verify gives `{null, user, wayOut}` on both gates and status gives `demand-unavailable` (controller, `wakeflow_verify`). The preview is blocked (`demand-recovery-not-initialized`), so blocking the plan holds there. It does not hold when the root is unloadable only by mode: fix 1.
6. **S6.** Test :358 passes: verify no longer counts the window and agrees with status.
   - A stale window that is cleared or switched is in no count: acceptable as built and registered. Its route is an adopt (Controller) or the user. After that it becomes a restart route and is counted.
   - A worktree pod whose checkout is gone, with verify clean while status routes `window-launch`: acceptable as built and registered. The gate's `pending-registration` pass predates E2a. Note that the `launches` branch of `pod-execution-location` is held only at level 0; I found no level-2 state that reaches it.
7. **"Conservative".** One state that step 2 handled correctly is worse: fix 1. The other conservative cases (drift ahead of an unreadable projection, a hook-stage or journal residue ahead of a user code) need the user anyway. There the only cost is one admitted partial reconcile being deferred, and no claim made is false.
8. **N1.** `wait-for-turn` returns null (`decide.ts:287`), and `decide-window-routes.test.ts` holds it. **N3.** `boardRepair` (`decide.ts:1386`): recovery only when every `claimed-without-root` id is recovering. `index-stale` wins first, and a recovery outranks it in `next` anyway. Fine.
9. **Deliberate failure.** The status busy line, deleted: not noticed (fix 2). It was restored byte-identical, checked with `cmp`, and `tsc` is clean.
10. **Not asked by the brief, in my part:** `conflictConverges`, a census read per status taken only on a conflict (needed, and A0 confirms it), and the area-marker change (needed). Also the `verifyNext` tail now reads `owner controller && step null`, which the skip requires, and the `READ_AGAIN` and `controllerRestartWindows` refactors (same behaviour). Nothing else.

## Ran
- `decide-gate-repairs.test.ts` 2/2 and `verify-blocked-plan.test.ts` 8/8 on the patched tree, each alone.
- A scratch probe file (`zz-second-look-probe.test.ts`, never copied out) with states A-G: conflict with stray entry plus 0750; projection at 0644; symlinked gate lock with a direct operation-scope entry; busy, holding the gate in-process; hand-edited block; Demand root 0750 and `identity.json` 0640 on the planning fixture; recovery-required plus hand-edited block. Each prints status, verify gates and `next`, the reconcile preview, and `verifyNext` with an added orphan, stale-window or assets gate.
- Two scratch edits, each restored with `cmp`: the busy-line deletion (run against the two new files and `maintenance-busy-residue.test.ts`), and the proposed fix-1 line (against the two new files and the F probe).

## Not checked
- The maintenance recover in G0 with a real intent.
- A real orphan claim or stale window at level 2. Those were added as gates at level 0, on top of real gates.
- Whether status's `demand.status === "unavailable"` covers causes the reconcile does not block on (registered by the handback as a mixed `fail`).
- No full gate, artifact rebuild, smoke or scenario chain, per the rules. `wakeflow-request-schema-id-patterns.test.ts` was not run (known).
