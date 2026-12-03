# L12 - How the workspace reports on itself (status, `next`, verify, inspect_board, /status, /next)

Read-only review of `dev/1.4.11` at HEAD 857a9c9c. Code is cited from the working tree only where `git status` lists
no change; `windows-and-pods.md` and `window-session-facts.ts` are cited at HEAD (`git show HEAD:`). Marks: [R] read,
[I] inferred. "svc" = `src/capabilities/observation/service.ts`, "dec" = `src/capabilities/observation/decide.ts`,
"proj" = `src/kernel/next-projection.ts`, "wo" = `src/application/observation/workspace-observation.ts`,
"WP" = `assets/agent-text/skills/wakeflow-controller/references/windows-and-pods.md` (HEAD), "SK" = Controller
`SKILL.md`, "st"/"nx" = `assets/agent-text/commands/status.md` / `next.md`. This builds on
`studies/s4-next-names-planning.md` (U1-U8) and does not repeat it; U8 (status head ranks window routes) is extended
below by three cases where the head never clears.

## 1. Step table

| # | Actor, tool | Checked / refusals | Writes | `next` afterwards | Text that tells the actor |
|---|---|---|---|---|---|
| 1 | Controller (`/wakeflow:status`, `/wakeflow:next`, every turn) -> `wakeflow_status {detail?, demandId?}` | config authority (detached fallback); with `demandId`: `demands-unavailable`, `demand-unavailable` (+`causeReason`), `demand-unknown` [R svc:1468-1503] | nothing | no `demandId`: head of `nextActions` [R dec:408-419]; with it: the Demand route, its recovery, or archive `demand-continuation` [R svc:1481-1533] | SK:20-21, 146-160; st:17-18; nx:14-19 |
| 2 | status builds `nextActions` | order: artifact unavailable/outdated > maintenance (assets, protocol) > stale windows (+ absent tmux windows) > cleared > checkout-missing > switched > maintenance (pages, residue) > Demand recovery > orphan claim > registration (active pods) > Demand frontiers (primary first) > pending packages > idle [R dec:311-380] | - | owner/tool from `NEXT_FRONTIER_TABLE` except Demand rows [R dec:217-230] | WP:73-90, 197-260 (HEAD) |
| 3 | Controller reports | parked triggers via `inspect_board`, unregistered, `attention`, legacy residue, host assets, held claims, routes | - | - | st:20-40 |
| 4 | Controller follows `next` -> a mutation | tool's own refusals | stream/ledger | `deriveDemandRouteNext` (Demand route only) | nx:21-39; SK:129 |
| 5 | window route -> `wakeflow_register_window_binding` inspect (+ observation) | - | nothing (inspect) | endpoint `next`: `window-registration` for every unregistered window on the host [R endpoint/projection.ts:61-69] | WP:73-109 |
| 6 | Controller -> `wakeflow_verify {demandId?}` | `demands-unavailable` [R svc:2071-2073] | nothing; `repairsApplied:false` | `verifyNext`: artifact > recovery > maintenance-first/stale windows > orphans only > maintenance [R dec:1210-1257] | st:42-45; SK:149-152; WP:337-342 |
| 7 | `next` = `workspace-maintenance` -> `wakeflow_maintain_workspace` reconcile | blockers | plan; no-step plan owner = controller [R maintain-workspace.ts:1443-1458] | reconcile apply: NO_NEXT [R :1461-1466, 588-601] | workspace-maintenance.md:88 |
| 8 | `next` = `demand-recovery` -> that tool `mode: recover` | - | finishes the transaction | Demand route | SK:162-168 |
| 9 | Controller/Design -> `wakeflow_inspect_board` | `package-unknown`, `record-absent` | nothing | claim > attach > itself [R requirement/projection.ts:116-126] | SK:79-82; st:21-23 |
| 10 | nothing anywhere | - | - | `requirement-authoring`, owner user [R dec:365-369] | st:38-40 |

## 2. Findings

### DEFECT

**D1 A hand-edited projection page keeps `workspace-maintenance` at the head of status for good.** [R+I] NEW.
Sequence: the user removes the marker from one `.wakeflow-active` page (judged `unsafe/handwritten`); the Demand
advances; every refresh is zero-write because "any target unsafe -> the whole round writes nothing"
[R src/workspace/active-projection/active-projection.ts:1249]; the three siblings go `stale` (the chain shows exactly
this, `tests/scenarios/wakeflow-scenario-acceptance.chain.ts:5336-5353`). `derivedPagesNeedRepair` counts any
`stale`/`missing` target [R svc:868-874] - its own comment says hand-written pages are the user's choice and must not
count, but the blocked siblings do - so `maintenance` is true [R svc:1417-1421] and `workspace-maintenance` (controller,
`wakeflow_maintain_workspace`) ranks above every Demand frontier [R dec:343]. Reconcile's own projection step is the
fresh one and fails on any unsafe target [R src/workspace/maintenance/wakeflow-static-materialization-step-executor.ts:
311-316]; the post-apply refresh is zero-write again [I]; a no-step plan is the Controller's to apply without asking
(workspace-maintenance.md:88). Status names it again: every `/wakeflow:next` starts with a no-op
reconcile and status `next` never shows the Demand step. Meanwhile verify's `active-projection` gate passes
(`handwritten,blocked:3`, chain.ts:5354-5356) and WP:344-346 says a hand-edited page is "not a failure to repair".
No test asserts `nextActions` in that state. Fix: in `derivedPagesNeedRepair`, return false when any target is
`unsafe/handwritten` (the same rule `projectionGate` uses, dec:1103-1120); add that assertion to the chain step.

**D2 An active Demand that cannot be loaded and has no recovery record gets no action; status falls through to the
idle route.** [R+I] NEW. `nextActionInput` drops Demands whose route is null [R svc:1383-1384]; `demandRecoveries`
asks the unloadable root but returns null when no marker, candidate or evidence transaction is present
[R svc:553-556; src/governance/demand/demand-interruption.ts:868-896]. With nothing pending the actions end at
`requirement-authoring`, owner user [R dec:365-369], and st:38-40 tells the Controller to say "the next step is yours,
in the Design window" - while a Demand root occupies the pod (a claim would be refused `pod-busy`). Only `overall:
degraded` and `demands[].status: unavailable` hint at it; the refusal guidance (refusals.md:124) is reached only with a
`demandId`. The test that builds exactly this state asserts only that no `demand-recovery` is named
(`tests/capabilities/observation/demand-recovery.test.ts:184-198`). The same fall-through happens when the whole
`demands` domain is unreadable [I; svc:1383 reads `value ?? []`]. Fix: an unloadable Demand without recovery yields
one action (frontier e.g. `demand-unavailable`, owner user, no tool, subject the Demand); never emit the idle action
while `demands` or `board` is unavailable.

**D3 verify's `next` sends every other failing gate to maintenance, including gates no reconcile repairs.** [R+I]
NEW. After the artifact, recovery, stale-window and orphan-only cases, `verifyNext` returns `workspace-maintenance`
(controller, tool) for anything [R dec:1247-1256], though its comment says "repairable other gates" (dec:1199).
Not repaired by any reconcile: `evidence-integrity` fail, `demand-root-audit` on a corrupt root without a candidate,
`host-hook-channel:skipped-<n>` from unknown entries (WP:193-194: "can need manual diagnosis"), `board-consistency
skipped:<n>`, `ledger-layout`, `config-authority:changed` (a re-read race). A clean reconcile preview has no step,
so it is the Controller's to apply (maintain-workspace.ts:1443-1458); after it verify returns the same `next`. Text
names none of these gates (grep of `assets/agent-text` for `evidence-integrity`, `demand-root-audit`,
`board-consistency`, `pod-execution-location`, `window-identity`, `active-projection`: no hit), so the Controller has
only that `next`. Fix: give `verifyNext` a set of gates reconcile can repair (`local-layout`, `host-settings-assets`,
`window-runtime-projection` stale/missing, `active-projection` stale/missing, hook stage residue, lifecycle residue);
any other failing gate -> owner user, no tool, blockers naming it; one table in the Controller reference saying which
gate the user must look at.

**D4 Status's window route drops the judgment's `ask-user`.** [R] NEW. `windowRoutesOf` picks the route by
`verdict.condition` only [R svc:1026-1047]: a pod window whose checkout is gone while its branch exists is judged
`ask-user(checkout-branch-exists)` [R src/application/observation/window-judgment.ts:197-203] but routed `window-launch`,
owner controller, tool `wakeflow_register_window_binding` [R dec:264-267]; a cleared window holding work under desktop
sessions is judged `ask-user(cleared-holding-work)` [R window-judgment.ts:219-224] but routed `window-session-cleared`,
owner controller [R dec:270-278]. Fix: when `verdict.action === "ask-user"` emit the route with owner user, tool null
(as `window-session-switched` already is).

**D5 `requirement-claim` is listed when no pod can claim, and in id order, not priority order.** [R+I] NEW, low.
`pendingPackageActions` emits a claim for every pending package whatever the pods hold [R dec:236-246; svc:1447-1455];
with the only pod busy, `wakeflow_create_demand` is refused `pod-busy`
[R src/governance/demand/publication/demand-active-guard.ts:150-171]. A Controller looking in `nextActions` for "something
I own" (nx:28-29) finds it. The actions sort by `requirementId` [R dec:239-240] while `board.pending` sorts by priority
and publish time [R svc:411-416]: with no Demand, status `next` names a random package. Fix: emit claims only while
some open pod has no active Demand (`pods[].activeDemandId`), ordered as `board.pending`.

### DEAD END

**E1 A closed window that is also stale keeps verify failing and status's head on `window-artifact-stale`.** [R+I]
NEW. Under tmux an absent window enters the stale routes with `artifactStale: facts.stale` [R svc:1027-1035], so a
window the user closed after a plugin update emits the summary item [R dec:259-261], ahead of every Demand frontier;
verify counts it in `windows-stale:<n>`, fails `runtime-artifact` [R dec:975, 986] and names `window-artifact-stale`
[R dec:1252-1254]. WP:85-88 says a gone window is brought back only when needed and the user may have closed it on
purpose; nothing else clears the state, so verify cannot reach `ok` and the head never moves. Fix: count an absent
window as `refresh-pending` (information), not `windows-stale`, and give it no summary item; the route stays per
window.

**E2 In a workspace with a second pod, status `next` names the primary pod's Demand to every Controller.** [R+I]
NEW (related H14). Demand actions sort primary first [R dec:351-353]; status knows no caller. nx:14 tells the
Controller to pass a Demand id only "if the user named one", then follow `next` while its owner is the Controller
(nx:28): a worktree pod's Controller advances the primary Demand, and no tool can refuse it (H14). Fix (text, no
code): a Controller in a worktree pod reads `demands[]` for its own `podId` and passes that `demandId`; it acts only on
actions whose subject is its Demand or its pod's windows. LIVE: see 4.

### CONTRADICTION

**C1** st:26 lists "an idle prompt" among the causes of `attention: needed`; the code maps `idle_prompt` to `none`
[R HEAD src/application/observation/window-session-facts.ts:141-157] (I14 fixed in §13.201), as WP:239-242 and the
schema (status-result:991) say. A Controller reports an idle window as waiting for the user. Residue of I14, NEW.
Fix: drop "an idle prompt" from st:26.

**C2** `windowsQuiet` (status-result schema:187) says quiet means "launch parameters not drifted, permission mode not
mismatched"; `windowNeedsHandling` dropped both in 1.4.10 (H17) [R svc:1082-1098]. The description is what the MCP host
shows the Controller. Residue of K5/H17, NEW. Fix: delete the two clauses; `schema:build`.

**C3** Since 1.4.10 an absent tmux window (pane gone, nothing stale) is routed `stale-window-resume` /
`stale-window-relaunch` [R svc:999-1006, 1027-1035]; WP:226-229 defines both as stale-only ("restart it in place",
"a fresh window replaces it"), and WP:85-90 says leave gone windows. A Controller tells the user these windows "need a
restart" (seen: gate-log §13.335 round, "status 标为需要重启"). NEW. Fix: one sentence after WP:229 - the same two
routes name a window whose pane is gone (no `window-artifact-stale` beside it, `runtime` not stale): leave it until it
is needed; or a route of its own (`window-absent`).

**C4** WP:79-81 lists `window-registration` among the routes status names; status emits `pod-window-registration`
[R dec:308], and only for active pods [R dec:302-309, svc:1424-1438]. The register tool's own `next` names
`window-registration` with every unregistered window on the host as blockers, any pod [R endpoint/projection.ts:61-69],
so after registering one window `next` asks for windows status deliberately leaves alone. NEW. Fix: name
`pod-window-registration` in WP:80; scope the endpoint's blocker list as status does.

**C5** SK:152-157: "An `overall` of `maintenance` means `maintenance.protocol` is not `idle`" and lists `unknown`.
Overall is also `maintenance` when the active layout is not current with the protocol idle [R wo:1299-1301], and
`unknown` (protocol unreadable) never yields `overall: maintenance` nor any action [R svc:362-364, 380-385, 1417-1423].
NEW, low. Fix: "...or the active layout is not current: preview reconcile"; drop `unknown` there and say an unreadable
protocol shows as `maintenance.status: unavailable` with no action - report it.

**C6** st:28-29 "any `hostAssets` entry that is not `current`": every status carries the peer host's entry as
`not-applicable` [R wo:969-978; peers fixed at src/entrypoints/claude-code-wakeflow-mcp.ts:15]. NEW, low. Fix: "not
`current` or `not-applicable`".

**C7** `maintenance.residues` description (status-result:573) lists kind `journal`; enum and code know only `intent`
and `unknown` since 1.4 [R src/workspace/maintenance/wakeflow-workspace-core-layout-inspection.ts:56-72]. NEW, low.

**C8** SK:151-152 and WP:341-342: "a completion runs the same gates". Completion runs the Demand gates
[R src/capabilities/demand/lifecycle.ts:496], i.e. verify's `demand.gates`, not the sixteen workspace gates; verify's
`ok` ignores `demand.gates` [R svc:2105-2112], and those include gates that fail normally mid-Demand
(`work-claims-released` while a delivery is out, `requirement-coverage` until every target is accepted)
[R src/governance/demand/demand-verify-gates.ts:155-167, 298-314]. st:44 "report each gate that did not pass" then
reports them as faults. NEW, low. Fix: "a completion runs the Demand's own gates (verify's `demand` section with a
Demand id); those fail until completion is due and are not part of `ok`".

### GAP

**G1 Mutation `next` carries the Demand route only; window conditions reach the Controller only on a status read.**
[R+I] Partly registered (L37 residue 3 for cleared windows). nx:24-26 says read status again only when woken, missing
an identifier or refused; a stale tmux target window (WP:89-90: restart "before a delivery reaches it") or a cleared
one is not refused at prepare [R src/capabilities/delivery/service.ts:976-1001]. Desktop has a per-delivery lookup
(desktop-flow.md:271-276); tmux has none. Stale case NEW. Fix (text): before `wakeflow_prepare_delivery`, look the
window up in the status read for this step, as desktop-flow.md does.

**G2 Status `next` without a Demand id has no `subject`** [R dec:408-419]: a Demand step's `targetTaskId` and
`deliveryId` exist only in `route`, so the woken Controller (nx:24-26) needs a second status read with the id from
`nextActions[].subject`. NEW, low. Fix: when the head action is a Demand frontier, copy that route's subject.

**G3 Tests that build a degraded state never assert `next`:** service.test.ts:1318-1380 (claims, demands unreadable)
checks `domains` only; the chain's handwritten step (chain.ts:5336-5357) checks projection and the gate only;
demand-recovery.test.ts:184-198 only the absence of a recovery. D1 and D2 pass every test today. NEW.

### ASYMMETRY

**A1 Codex ships no commands** (plugins/codex-wakeflow has no `commands/`; Codex `commandSurface` says so,
src/hosts/codex/codex-agent-text-profile.ts:127-129). What only st and nx say - the stop list, "a window route is done
when that window is needed", stop on a refusal whose `details.nextOwner` is not you, `detail: "summary"`, the reporting
list (parked triggers, attention, legacy residue, idle in one sentence) - never reaches a Codex Controller; SK has only
"go on from its next while it names you" (SK:129). NEW. Fix: move the stop list and the window-route rule into SK
"Checking the workspace"; keep st/nx as pointers.

### SIMPLIFY

**S1** `inspect_board` with nothing claimable returns `next.suggestedTool: wakeflow_inspect_board` - itself
[R requirement/projection.ts:125; service.ts:1001-1005]. `NO_NEXT` says the same without the self-loop.

**S2** Status `policy` (eight constants, `WAKEFLOW_OBSERVATION_POLICY`) is sent on every read; no shipped text reads
it (grep `policy` in `assets/agent-text`: only an unrelated refusal reason). Drop it or move it to verify.

**S3** Archived status `next` is `demand-continuation`, owner controller [R svc:1460-1466], although a continuation
needs the user's reason and the preview read to them first (review-and-completion.md:438-440). Owner user would say
what is true.

## 3. Verified sound

- Every frontier kind the Controller route and the post-acceptance route emit is a row of `NEXT_FRONTIER_TABLE`;
  owners and tools are written once (`nextAt`, `tableAction`) [R proj:58-181; dec:217-230].
- Verify: sixteen gates, as the description lists; `ok` needs at least one gate and all passing; `unavailable` is
  counted apart; `repairsApplied` is a schema constant [R dec:1138-1179; verify-result schema:75-77].
- Detached workspace: status `next` `workspace-detached` (owner none), verify one passing gate [R dec:627-648].
- Recovery precedence agrees across the Demand row, status with an id, verify (blockers capped at 64), and verify
  suppresses it while maintenance holds the workspace [R svc:649-668, 1482-1485, 2113-2116; dec:1236-1246].
- Orphan-claim action is narrower than the flag and matches the endpoint's own rule; verify routes to it only when
  orphans are the sole failure, truncated codes included [R wo:1269-1289; dec:1186-1194, 1255].
- `runtime-artifact-outdated` owner from the profile in status and verify (tmux controller, desktop and Codex user),
  as st:11-14 says [R svc:2154-2158].
- Host-asset repair uses the gate's own predicate and ranks before stale windows (Z1) [R dec:1050-1052, 336-339].
- Desktop stale windows: no route, `windows-refresh-pending` on a passing gate, listed in the summary, matching
  desktop-flow.md:267-276 [R svc:2140-2151; dec:976-978].
- Window `attention` code, schema and WP:239-242 agree (C1 is st only).
- Status with an id refuses `demands-unavailable` rather than claiming not-found; domains report unreadable apart from
  empty (tested, service.test.ts:1318-1380).
- Board counts: status and `inspect_board` count the same listing by status [R wo:383-384; requirement/projection.ts:23-27].
- The smoke requires `ok` with zero unavailable on both built artifacts [R tooling/artifacts/smoke-plugin-artifacts.ts:459].
- `hostAssets` description true per transport (status line under tmux only) [R src/hosts/claude-code/claude-code-host.ts:55-61].

## 4. First three things on a real host

1. Hand-edited page (D1): in a tmux test workspace, remove the marker from a Demand's `developer-progress.md`, record
   one evidence, run `/wakeflow:next` twice. Look at `nextActions[0]`, whether the Controller applies a reconcile each
   time, and whether it ever reaches the Demand step.
2. Two pods (E2): create a worktree pod with its own Controller and Demand while the primary Demand waits on a target;
   in the pod Controller run `/wakeflow:next` without naming a Demand. Look at which Demand's tool it calls first.
3. Closed stale window (E1, C3): after a plugin update, close one product pane on purpose, restart the rest, then read
   status and verify over three turns. Look at `next`, `runtime-artifact`, and what the Controller tells the user about
   the closed window.

Counts: DEFECT 5, DEAD END 2, CONTRADICTION 8, GAP 3, ASYMMETRY 1, SIMPLIFY 3, LIVE 3.
