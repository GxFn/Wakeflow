LAND AFTER 2 FIXES

E3a second look, Opus xhigh. My review tree plus `lanes/e3a-v2-delta.patch` (`308a8480...`, applied clean) is
byte-identical to `4d82e737` + `lanes/e3a-v2.patch` (`49eff9d7...`). Node 26.13.1, one runner at a time.

**Required fixes**
1. `assets/agent-text/skills/wakeflow-controller/SKILL.md:84` says "its preview names the pod". That is false for the
   primary pod, the common case, and on Codex without `podId`: there the preview has no `pod`. The other half is only in
   `references/windows-and-pods.md:313-316` and the Schema. Fix: "its preview names a non-primary pod" (+10 B). The
   skill is at 13,312/13,312 B, so the maintainer chooses a budget step or 10 B saved elsewhere.
2. The S1 glue is untested. With `src/capabilities/observation/service.ts:1586-1593` disabled (break W1: no supplement
   gets its pod), the seven E3a files and `tests/capabilities/observation/service.test.ts` still pass 57/57. Fix: one
   status-level assertion, either an archived Demand with a pending supplement, or an exported `pendingPackagesOf`.

**1 M1 - fixed.** I reran X2 with a real close request through `wakeflow_pod`. The pod Controller's quick preview is
`blocked` with `pod-closing:<feature-x>` and `planDigest` null. An apply with the pre-close digest is refused with
`precondition-failed`/`pod-closing`. The board counts did not change.

**2 S5.** `callerControllerPodId` (`src/configuration/wakeflow-config-authority-snapshot.ts:88`) is now the only place;
the other role checks in `src` are unrelated or pre-existing. I injected five callers: a Controller whose pod is not in
the config, the `feature-x` Design, product and test windows, and the main Design window. For each, create preview,
quick preview and status (`next`/`nextActions`) were byte-identical to the unrecognised caller's, both with all pods
idle and with main busy. With `canClaim` derived, the level-0 heads match the earlier ones: a claim when the pod is
listed or the list is null, `NO_NEXT` when the list is empty. The edges test's closing-pod heads pass. Quick without the
explicit claim `podId` holds: my X6 rerun ends `prepared` in `feature-x`, with the permit going to its product window.

**3 S1.** Level-0 rerun (main busy at planning, a supplement pending for an archived main-pod Demand): the unrecognised
caller and the main Controller head to planning. `feature-x` now gets `NO_NEXT` (before: `supplement-attach`). With an
unknown pod, everyone still gets `supplement-attach`, as ruled. No new read is added: `locateLatestDemandArchive`
already ran for every candidate before the worktree filter, and the delta records `podId` ahead of that filter
(`archived-demand-observation.ts:190`). With no worktree pod there is no scan and the pod is unknown. In my one-pod base
comparison (idle and busy), every caller gets the base's `next` and `nextActions`, and level 0 gives `supplement-attach`
for all.

**4 S2.** In the base comparison, every caller except the pod Controller is byte-identical to the base for create, quick
and status. The one exception is the intended main-Controller head while `feature-x` is busy. An explicit `podId: main`
from three callers is identical to the base. An explicit `feature-x` adds only `pod`. That departure is right: the
member describes the plan, not the caller. X7 rerun: the recognised preview names `feature-x`. After the reconnect, the
old digest gets `plan-drift` and the re-preview has no `pod` key. That tells the Controller what happened only if it
knows that "no pod" means primary, hence fix 1. Residual: a one-call apply with no preview never shows the pod.

**5 S4.** Re-anchored, every break now fails a test. B1 (recovery `podId` null) fails the interruptions recovery test.
B2 (status) and B3 (quick), each ignoring role and snapshot, fail `wakeflow-caller-pod.test.ts`. B4 (`checkout` out of
the digest) and B5 (receipt blocker removed) fail the interruptions receipt test. The B1 test still checks the rule I
meant. A readable Demand's row already keeps another pod's recovery from heading, so the recovery's own `podId` decides
only the listing order, and that order is what fails. `reconcile` only clears the derived-page maintenance that would
otherwise head; both recoveries survive it.

**6 Outside these.**
- Pass: `decide-caller-pod` (6), `wakeflow-caller-window` (5), `wakeflow-config-authority-snapshot` (7), `decide` (31),
  `active-projection-facts` (4), `workspace-observation` (6), observation `service` (30), the four level-3 files,
  catalog, tool descriptions, producibility, complexity and both agent-text tests.
- `schema:check`, `refusals:check` (212, unchanged) and `check:architecture` are green. Biome shows only the three
  pre-existing diagnostics.
- Run alone at load 2.7: `caller-pod` 9.3 s, `-edges` 11.6 s, `-one-pod` 4.0 s, `-interruptions` 8.3 s, all within 30 s.
- After the breaks, `src` was byte-equal to a backup.

**Could not check:** live desktop and tmux; the artifact rebuild, smoke, gate and scenario chain (not allowed); rendered
skill sizes; Node 24.
