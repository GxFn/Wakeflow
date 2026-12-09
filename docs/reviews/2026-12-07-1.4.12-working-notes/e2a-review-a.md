MUST-FIX 0 / SHOULD-FIX 7 / NIT 8

# Review of 1.4.12 batch E2a, part A (status, `next`, verify: items 1-6 and 13)

Tree reviewed: `b1f11e33` plus `lanes/e2a-step1.patch` (sha256 `e6825161…`, 35 files, applied cleanly) in a scratch copy of my own. Every probe below ran there on Node 26.13.1; "by reading" marks what I did not run.

## Findings (most severe first)

**S1 (should-fix). A maintenance-protocol conflict is counted as something reconcile repairs; status heads with the same blocked maintenance.** `src/capabilities/observation/decide.ts:1288` (regex includes `maintenance-protocol-`), `src/capabilities/observation/service.ts:1458` (status half, older than this batch).
What: a stray file in `.wakeflow-local/runtime/maintenance/` gives local-layout `local:blocked,maintenance-protocol-conflict`. The table answers `repair {workspace-maintenance, controller}`, verify `next` is workspace-maintenance, and status's head is workspace-maintenance. The reconcile preview is `blocked` by `maintenance-protocol-conflict`. An unsafe mode on the protocol root (0777 on `.wakeflow-local/runtime`) also sets the protocol to `conflict`. Status's head is then workspace-maintenance while verify's `next` is owner `user`: the two heads disagree, and status's head changes nothing. The handback says "status lists nothing for them", which is false for this half of item 2.
How: probe 9; probes 5 and 7 (preview `blocked`, blocker `private-mode-unsafe:.wakeflow-local/runtime`).
Smallest change: in `localLayoutRepair`, only `maintenance-protocol-recovery-required` counts toward reconcile (maintenance's recover). `-conflict` goes to the user with a way out, and `-busy` to the controller with step null (read again). In status, set `maintenanceProtocolPending` only for `recovery-required`. The verify table is this batch's code; if the status half is not fixed here, register it.

**S2 (should-fix). verifyNext names maintenance although a user-owned local-layout code blocks the plan.** `src/capabilities/observation/decide.ts:1452-1458`.
What: a hand-edited managed block plus any stale derived page. local-layout says user (with a way out) and active-projection says reconcile. verifyNext's "any other reconcile" branch returns workspace-maintenance, and the preview is `blocked` by `program-instruction-unknown-managed-body`. Status's head is the same blocked maintenance (`derivedPagesNeedRepair`, older than this batch). The planning fixture shows the same with `gitignore-git-repository`.
How: probe 10; the identity probe (preview blocked `["gitignore-git-repository"]`, verify `next` workspace-maintenance).
Smallest change: before the maintenance branches, return `blockedNext(blockers, "user")` when the local-layout repair's owner is `user`. local-layout's other codes are the static preview's blockers, so no reconcile can run. Status does not read the preview: register its half.

**S3 (should-fix). Window runtime projections, one unsafe plus one missing or stale: both heads name a blocked reconcile.** `src/capabilities/observation/decide.ts:1314` (`blocked` is checked for active-projection only), `src/capabilities/observation/service.ts:924` (`projectionsNeedRepair` ignores an unsafe sibling).
What: item 2's "unreadable projection". Status's head is workspace-maintenance, and verify gives `repair` reconcile with `next` maintenance. The preview is `blocked` by `host:codex:codex-maintenance:window-runtime-projection-unsafe`: one blocker blocks the whole plan (`wakeflow-window-runtime-projection-maintenance.ts:198-216`, `wakeflow-maintenance-execution-plan.ts:191-198`). This is the L12 D1/D3 no-op loop.
How: probe 6.
Smallest change: drop `entry.name === "active-projection" &&` from `blocked`, and make `projectionsNeedRepair` false while any window projection is unsafe, as `derivedPagesNeedRepair` now does. The text `references/windows-and-pods.md:368-371` ("reconcile rebuilds it; only an unreadable one stays reported") is then true; today it is not when both kinds are present.

**S4 (should-fix). A derived page at mode 0644 hides the reconcile that repairs it (regression).** `src/capabilities/observation/service.ts:915`, `src/capabilities/observation/decide.ts:1314`.
What: 0644 (the mode an editor's save-by-rename leaves) is `unsafe`/`mode` in the projection inspection, but the census calls it `private-mode-drift`. With a stale sibling page:
- status drops maintenance and lists only the user reminder, whose way out says move or delete the page;
- verify's active-projection `repair` says the same (`unsafe-mode,stale` goes to the user), while local-layout says reconcile and verify `next` is maintenance, which is right;
- the reconcile (`WakeflowPrivateModeConvergencePlan`) completes and all four pages read current.
Before the batch status listed maintenance in this state. At 0666 (probe 8) the two tools agree: both name the user and the preview is blocked.
How: probe 3, plus the read after the reconcile.
Smallest change: when a target is unsafe only for `mode` and the census reports drift for it, it does not block. Exclude such targets in `projectionPagesUnsafe` / `derivedPagesNeedRepair`, and let `projectionRepair` yield to local-layout when local-layout lists the page under `private-mode-drift`.

**S5 (should-fix). `demand-unavailable` sends the Controller to a verify that ends with no owner and says less than status.** `src/kernel/next-projection.ts:184`, `src/capabilities/observation/decide.ts:1352,1382`.
What: an active root that fails to load (a stray file in the root, or a corrupted `identity.json`). Status lists `demand-unavailable` (controller, `wakeflow_verify`). Verify reports demand-root-audit and evidence-integrity `unavailable`, with code = the Demand id only and no `repair`. With nothing else failing, verify's `next` is frontier null, owner `none`. Status's own `demands[].issue` (`identity`) and the `demand-unavailable` refusal's `causeReason` already say more. It is not a loop, but the step adds nothing and leaves no owner, while the shipped refusal text says "tell the user".
How: probe 1 and the identity probe.
Smallest change: give an `unavailable` demand-root-audit whose code is an active Demand id (not a domain code) the repair `{null, user}`, so verify's `next` names the user. Alternatively, make the frontier owner `user`, tool null, and point at `demands[].issue`.

**S6 (should-fix). Status and verify name different first steps for a window the judgment hands to the user.** `src/capabilities/observation/service.ts:2231` (`liveRestartWindows`), `src/capabilities/observation/decide.ts:1357`.
What: a stale worktree product window whose checkout was deleted while the branch is kept. Status's `next` is window-launch (user, no tool) and there is no summary. Verify still counts `windows-stale:1`, and its `next` is window-artifact-stale (controller): `liveRestartWindows` drops only absent windows, whereas status's summary also drops ask-user routes. By reading, pod-execution-location `:checkout-missing` gives window-launch to the controller, which splits the same way when the window is not stale. Status is right: the launch would be refused while the branch exists.
How: a verify call added to the (b) test of `status-window-judgment.test.ts` in scratch.
Smallest change: build the restart set from the routes status computes, keeping only windows whose route is a Controller restart (the summary's condition).

**S7 (should-fix). Seven `GATE_REPAIRS` entries and one verifyNext rank have no test.**
What: break round 4 set all of the following to wrong values at once, and `decide.test`, `observation/service.test` and `demand-recovery.test` still passed 73/73. By grep, the chain reads no `repair`.
- board-consistency `index-stale`
- ledger-layout `incomplete`
- host-hook-channel `:mode` / `:stage-residue-`
- pod-execution-location `:checkout-missing`
- append-candidates recovery against reconcile
- `recoveryOrUser`
- the active-projection `unsafe` block

Swapping verifyNext's cases 5 and 6 (`decide.ts:1457-1458`) passes the decide files and status-window-judgment.
Smallest change: one level-0 table test, with one failing code per entry (S1, S3 and S6 included), plus one verifyNext assertion with a stale window and a stale page.

**N1 (nit).** `decide.ts:285`: on a stale window, `wait-for-turn` routes to `stale-window-resume`. In status this happens only for a never-conversed window that holds a claim. The shipped text then has the Controller try `resume --in-place`, which refuses `resume-never-conversed`, while the inspection says wait. This is better than the base, which named relaunch. Change: no route for `wait-for-turn`, or keep it out of the resume text's set.

**N2 (nit).** `decide.ts:439`: `projection-page-unsafe` never heads the list. When nothing else is listed, `requirement-authoring` is pushed first, and the cap of 64 cuts the reminder before anything else. The handback's usage-line claim ("heads the list ... when nothing else is listed") is false. Change: correct the claim, or test the reminder before the idle fallback.

**N3 (nit).** `decide.ts:1361`: board-consistency `claimed-without-root:<id>` for a Demand under recovery gets `repair` user, although the recovery repairs it. verifyNext still picks the recovery first.

**N4 (nit).** `decide.ts:1277`: `PRIVATE_MODE_WAY_OUT` names symlinks, another owner, and group or other write. The census also flags special bits, missing owner bits and other node kinds.

**N5 (nit).** `service.ts:1518`: status hides a claim that the tool admits on a worktree pod still `creating` (windows unregistered). `claimablePodIdsOf` requires `ready`; `deriveCreationBlockers` (`capabilities/demand/decide.ts:433-446`) does not. Harmless, because pod window registration comes first and the claim appears once the pod is ready. Align the comment or the tool.

**N6 (nit).** `tests/capabilities/requirement/service.test.ts:1251`: cause 3 (the parent's Demand cancelled) asserts the row but not that it goes after Design withdraws the package.

**N7 (nit).** `references/workspace-maintenance.md:94-97`: "fix or remove the unsafe node". Removing a 0777 `.wakeflow-local/runtime` throws away maintenance protocol state, so say "fix". On ruling 5: verify's `repair.wayOut` and status's `projection.wayOut` already carry these ways out. Only the maintenance preview's blocker codes lack one, so one sentence pointing at verify's `repair` would do.

**N8 (nit, by reading).** When a closed tmux window holds no claim it is now listed after the Demand frontiers. If that window is the target of the Demand's next delivery, the head is `prepare_delivery`, which does not refuse a target gone by records (`capabilities/delivery/service.ts:997-1025` refuses only `window-session-switched`). The text (`windows-and-pods.md:88-91`, "brought back when ... a delivery" has to reach it) covers this, but a prepare taken first gives the window a claim and turns its route into recover-session-and-continue. Change: prepare refuses a target gone by records with the window's route, as for a switched session.

## Per item

**1 (L12 D2).** An unloadable active Demand gets `demand-unavailable` (controller, `wakeflow_verify`, subject the Demand), placed after the Demand frontiers. An unobserved domain gets `domain-unavailable` (subject `demands` or `board`). With a stray file in the root and with a corrupted `identity.json`, `requirement-authoring` was not listed; it is pushed only when the list is empty (`decide.ts:433-435`). With a recovery record, the recovery row comes first. A dead writer's append candidate gave `demand-recovery` in both status and verify: no circle. The verify half is S5. I did not try a pod root.

**2 (L12 D1, L01 F9).**
- Hand-edited page: status shows `unsafe`/`handwritten`, no maintenance, the reminder last, and `projection.wayOut`. Verify's active-projection passes. Deleting the page leads to maintenance (missing), then the reconcile, then all pages current, so the way out ends the state (probe 2).
- Page that is not a private plain file: at 0666 both tools name the user; at 0644, S4.
- Managed block: status lists nothing. Verify gives local-layout user plus a way out, and `next` user. Deleting the block and its marker lines leads to `step:recompose-program-instruction`, then a completed apply, then pass (probe 4). With a stale page as well, S2.
- Unsafe private modes: verify gives user plus a way out. Status heads with a blocked maintenance when the node is on the protocol root (S1). Restoring the mode ends it (probe 5).

`derivedPagesNeedRepair` being false can hide a reconcile repair (S4), and the reminder never heads (N2).

**3 (L12 D3).** Table below. Both orders run refresh, then assets/layout maintenance, then window restarts, then other maintenance, with one exception: verifyNext puts a Demand recovery ahead of maintenance and windows, while status lists it after them. That exception is older than the batch; I did not run a state that has both. Beyond it, the first steps differ in S1 (protocol plus unsafe mode), S6 (window judged ask-user) and for `demand-unavailable` (status: controller via verify; verify: owner none); status is right in S1 and S6. `computeGatesDigest` (`service.ts:2247`) hashes name, status and code only, so `repair` leaves the digest unchanged. `repair` is an optional result member: it is never persisted, the usage line copies only `next`, and no 1.4.11 server reads a 1.4.12 verify result, so no 1.4.11 reader is affected.

Unreadable `work-claims`: no maintenance or recovery step reads the claims directory. Only `governance/delivery/work-claims.ts` writes it and `application/observation/workspace-observation.ts` reads it, so `user` is the only owner who can act. Caveat: the observer counts every file that fails the claim-name pattern as unreadable (`workspace-observation.ts:516-518`). That would include a dead writer's atomic stage, which is the RC-02 shape; I did not check whether a later claim write recovers it.

**4 (G20).** All 11 actions checked against `windows-and-pods.md:112-126` and the judgment:
- `ask-user`: its own frontier, owner user, no tool. No status member carries the reason; only the inspection's `judgment.reason` does, and the text has the Controller relay it.
- `release-claim-and-launch`: `work-claim-recovery`, the same as the inspection. For a live window with a fresh claim and a deleted checkout, the release is refused `claim-active` (`capabilities/endpoint/decide.ts:259-290`). That is the judgment's row, a crossover to E3b, not this batch.
- `recover-session*` and `restart-in-place`: resume. `launch-and-bind`: launch or relaunch. `adopt-session`: cleared. `return-to-session`: its own frontier, no tool. `continue` and `none`: no route. All right.
- `wait-for-turn`: N1.

S6 is a state where status and verify differ, not status and the builder. The departure holds: the fallback (`service.ts:1071-1076`) catches only windows in the restart set (`controller-in-place`, tmux) judged `none` or `continue`. A current-host stale tmux window always reaches the `stale` row, whose `restartByHelper` never gives either action, so only peer-host windows (`NO_WINDOW_TRANSPORT_FACTS`) fall back. With facts, such a window could be `ask-user` (a dialog shown by records) or `wait-for-turn` (never conversed, holding a claim). The fallback names a resume or relaunch and ignores `claimHeld`, as it did before the batch.

**5 (L12 E1).** "Absent" rests only on records (`application/observation/window-facts.ts:169-194`):
- `sessionEndMeansGone` is true only for tmux; desktop and Codex windows are never absent;
- the bound session's last end was not by clear;
- no later unbound, unended session ran in the same process.

A live pane can read as absent after a `/resume` into a session bound to another window, because bound sessions are excluded from `movedOnFrom`. That is rare, and its restart is then lost from verify. The window comes back on a later session-start of the bound session or on a binding change. Departure: the closed window keeps a claim and stays early. Never conversed, it gets `work-claim-recovery`, which is admitted because release-claim reads the same `holderGone`. Conversed, it gets `stale-window-resume` (recover and continue). Holds. The moved group's head is N8.

**6 (L12 D5).** Packages are listed in board order, and `board.pending` shares that order. A hidden admitted claim: a worktree pod still `creating` (N5, harmless). A listed claim that the preview refuses: a lifecycle journal or a pending creation stage reserves the pod (`demand-active-guard.ts:270-325`) while `claimablePodIds` sees it free. That claim sits after the recovery row. When `claimablePodIds` is null (unknown), claims are listed as before (`?? 1`, `decide.ts:240`). The claim row names no pod, so with only a worktree pod free the default create on the primary pod is refused `pod-busy` (E3).

**13 (H37).** Each of the three causes gives `supplement-stranded` (user, `wakeflow_publish_requirement`) and `parentWithdrawal {kind, successorId | demandId, wayOut}`. The superseded way out names the successor. A stranded package is never offered a claim or an attach (it takes precedence at `decide.ts:242`, caught by break B3). The row goes after the way out for causes 1 and 2 (tested); cause 3 is untested (N6). A supplement of a supplement: only the direct parent is read (`service.ts:425-433`). While the middle package is pending, the child shows `attachTo: null` and has no row. Once the middle one is withdrawn or superseded, the child gets its own row, so the chain unwinds one level per way out.

**All items.** No new event, persisted fact, state member or tool. Only result schemas changed (status, verify; completion and cancellation are part B's). No stored digest moves. The two `tmux` words in core files are comments carried over from the base. The four new keys agree with the rows built (`tableAction` without overrides; owners and tools seen in the probes and tests).

## The 16 gates

| Gate | Failing code | Step | Owner | Right? |
|---|---|---|---|---|
| config-authority | `changed` (only code) | null (read again) | controller | right; tested |
| local-layout | `step:*`, `private-mode-drift-*`, `active:*`, `legacy-residue:*` | workspace-maintenance | controller | right (probes 3, 4) |
| local-layout | `maintenance-protocol-conflict` / `-busy` | workspace-maintenance | controller | wrong (S1); busy means wait |
| local-layout | `maintenance-protocol-recovery-required` | workspace-maintenance | controller | right (maintenance recover) |
| local-layout | `unknown-managed-body` | null + way out | user | right; way out ends it |
| local-layout | `private-mode-unsafe` | null + way out | user | right; way out incomplete (N4) |
| local-layout | other preview blockers | null | user | right, but S2 |
| ledger-layout | `incomplete` / other | maintenance / null | controller / user | right by reading; untested |
| board-consistency | `index-stale` / root codes | maintenance / null | controller / user | right; N3; untested |
| demand-root-audit | `<demandId>` | recovery if recovering, else null | controller / user | right; unavailable: S5 |
| append-candidates-clear | owned journal / unowned, foreign, residue | recovery / maintenance | controller | right (probe, B21 test); untested per gate |
| evidence-integrity | `<demandId>` | recovery if recovering, else null | controller / user | right |
| work-claims | `orphan:*` / `unreadable:N` | work-claim-recovery / null | controller / user | right; stage caveat |
| host-hook-channel | `:mode`, `:stage-residue-*` / `skipped-N` | maintenance / null | controller / user | right by reading; skipped tested |
| window-identity | never fails | none | none | no entry needed |
| window-runtime-projection | stale, missing / unsafe | maintenance / null + way out | controller / user | wrong when mixed (S3) |
| pod-execution-location | `:checkout-missing` / `main-checkout`, `checkout-unknown` | window-launch / null | controller / user | wrong when the branch is kept (S6) |
| host-settings-assets | any | maintenance | controller | right; tested |
| active-projection | stale, missing / `unsafe-*` | maintenance / null + way out | controller / user | wrong at 0644 (S4) |
| runtime-artifact | `server-outdated` / `windows-stale:N` | refresh / window-artifact-stale | refresh owner / controller | right; S6 |
| artifact-older-than-stream | `stream-newer:<v>` | runtime-artifact-outdated | refresh owner | right |

## The tentative rulings

- **Item 3 at its size**: agree with the shape. A per-gate `repair` lets verify alone say who acts, and the size follows from the item. But "only if the table is right" is not met yet: three entries are wrong (S1, S3, the pod and window half of S6), verifyNext misses S2, and seven entries are untested (S7). Each fix is under about 10 lines plus one level-0 test.
- **Item 4 departure**: holds (peer-host windows only), with the older caveat above. Accept, and register the caveat.
- **Item 5 departure**: holds, because `work-claim-recovery` is admitted for an absent window. Accept.

## Review checklist (`docs/standards/review-checklist.md`)

- **RC-01**: not triggered. The new members are result-only (verify `repair`, status `projection.wayOut`, board `parentWithdrawal`). No persisted schema changed; the usage record keeps only known `next` keys.
- **RC-02**: not triggered by the batch. The claims stage caveat is older.
- **RC-03**: not triggered (no request schema or tool description changed).
- **RC-04**: triggered lightly. The reference only gains lines; no request member was removed.
- **RC-05**: not triggered.
- **RC-06**: triggered (status order). Maintenance still precedes every new group, but S4 stops an editor-saved page from being routed to reconcile.
- **RC-07** to **RC-10**: not triggered.
- **RC-11**: not triggered (the new lines describe Wakeflow, not a host).
- **RC-12** and **RC-13**: not triggered.
- **RC-14**: not triggered (no budget or pin changed).
- **RC-15**: not triggered (host-neutral text).
- **RC-16**: triggered. `windows-and-pods.md:368-371` is false in S3's state, and nothing else states the old verify `next` rule.
- **RC-17**: not triggered.
- **RC-18**: checked. `onlyOrphanClaimsFail` was removed and nothing in `src`, `tests`, `tooling` or `biome.json` names it. The complexity allowlist test passes.
- **RC-19**: checked on the tsc output. The compiled `decide.js`, `service.js` and `next-projection.js` have no trailing whitespace; no artifact was built.
- **RC-20** to **RC-22**: not triggered.
- **RC-26**: triggered. The judgment tests write hook records through the fixture's observer helpers; I made no new reading of records.
- **RC-27**, **RC-23**, **RC-24**, **RC-25**: not triggered (first review; no gate, version or personal content).

## What I ran

- Baseline on the scratch tree: 117/117 across seven files (`decide`, `decide-window-routes`, `decide-cleared-window`, `observation/service`, `status-window-judgment`, `demand-recovery`, `requirement/service`).
- Probes 0-10, the identity probe and the candidate probe: scratch-only tests appended to `observation/service.test.ts` and one file of my own, removed afterwards, each followed by a reconcile preview or apply.
- Break rounds, which tests noticed:
  - Round 1: the unsafe early return removed (only the chain, by reading); `claimable ?? 0` (four decide tests); stranded precedence removed (the H37 test); the absent filter in `liveRestartWindows` removed (status-window-judgment (c)); orphan sent to the user (the verifyNext test).
  - Round 2: ask-user given to the controller (three tests); unloadable Demands dropped (demand-recovery); priority order reversed (board-order test); cause 3 dropped (the H37 test); config-authority sent to the user (summarizeGates).
  - Round 3: summary owner ignored (the routes test); verifyNext cases 5 and 6 swapped (nothing).
  - Round 4: seven table entries (nothing).
- Last state: every source and test file restored from backup. On the restored tree, `tsc -b tests/tsconfig.json` is clean, and Biome lint and format pass on the eight touched observation, kernel and requirement files.

## What I could not check

- Not run: the scenario chain (it asserts the handwritten page row), the full gate, `wf verify quick`, `wf test levels`, a live round, any real tmux or desktop window, and a pod root for item 1.
- By reading only: N5, N8, the host-hook-channel mode repair, the ledger step, and 1.4.11 readers.
- Over-budget files: the batch adds under 4 s to `observation/service.test.ts` (100.7 s before the batch, level 2 budget 90 s) and to `demand-recovery.test.ts` (97.9 s). The additions use those files' shared fixtures and subjects and belong there; the split is owed by the timings table, not by this batch. `demand/service.test.ts` (93.9 s) is part B's.
