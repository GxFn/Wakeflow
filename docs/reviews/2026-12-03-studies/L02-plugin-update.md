# L02 - The plugin is updated under a workspace in use

Reviewed on the committed state of `dev/1.4.11` (HEAD 857a9c9c). `windows-and-pods.md`, `tmux.mjs`,
`window-session-facts.ts` and the hook observer were read with `git show HEAD:`; line numbers below are those of
HEAD. "w&p" = `assets/agent-text/skills/wakeflow-controller/references/windows-and-pods.md`; "profile" =
`src/hosts/claude-code/claude-code-agent-text-profile.ts`; "judgment" = `src/application/observation/window-judgment.ts`.

## Step table

| # | Actor | Tool / command | Checked; refusals | Written | `next` afterwards | Shipped sentence |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | user / maintainer | `/plugin` Update now, `claude plugin update`; Codex: marketplace `add` + app restart; checkout rebuild (= deployment) | host only | new version directory, or bytes in place | - | profile:577-594 (README), codex profile:160-170 |
| 2 | hook, every session | observer runs from disk | - | `session-start` with `artifactVersion` + observer digest; only process starts count, `clear`/`compact` inherit (window-session-facts.ts:28-30,106) | - | none (hook) |
| 3 | Controller | `wakeflow_status` | read; `runtime.artifactOnDisk` same / changed / superseded / unknown (decide.ts:61-80) | nothing | `runtime-artifact-outdated` (tmux: controller; desktop, Codex: user; service.ts:2154) or `runtime-artifact-unavailable` (always user, next-projection.ts:165) | status.md:9-15,32; SKILL.md:170-175 |
| 4 | any window | any mutation | guard after admission, before root open: `precondition-failed` `runtime-artifact-outdated` / `-unavailable`, digest at its own path only (command-shell.ts:184-185, wakeflow-artifact-identity.ts:76-83); previews are `read` (publication-transaction.ts:314); maintenance preview blocked `runtime-artifact-outdated:<v>` when any session-start is newer (maintain-workspace.ts:708-721) | nothing | - | w&p:209-210; desktop-flow.md:250-251 |
| 5a | Controller, tmux | inspect self -> published (previous) helper `resume --window <self> --in-place` | `self-mismatch`, `argument-unknown` (helper older than in-place restart), `restart-schedule-failed` | respawn after 2 s with the outdated server's intent; fixed restart prompt (claude-code-tmux-asset.ts:121) | after restart: verify | profile:200-210 |
| 5b | Controller -> user, desktop | one sentence; status next turn; user archives, restores, messages | - | new process, new session-start | verify, reconcile | desktop-flow.md:250-265 |
| 5c | user, Codex | restart app, resume chat | - | - | - | codex profile:113-120 |
| 6 | Controller | verify `host-settings-assets` fail -> reconcile preview/apply | asset-only plan owner controller (Z2) | helper / status-line bytes | maintenance ranked before stale windows (decide.ts:334-338, 1244-1249) | w&p:257 |
| 7 | Controller, tmux | status `window-artifact-stale` + `stale-window-resume`/`-relaunch` per window; inspect with liveness -> `restart-in-place` / `wait-for-turn` / `launch-and-bind` (judgment:206-213) -> helper `resume --in-place` or close/launch/replace/mark | `window-busy`, `resume-never-conversed`, `panes-unavailable`/`pane-missing`/`pane-dead` (with hint), `session-cleared` | respawn in same pane, binding unchanged; relaunch: `replace` | verify passes once none stale | w&p:89,119,219-231; profile:210-237 |
| 7d | Controller, desktop | nothing; before a delivery: delivery's `windowId` in this status's `stale`? -> `sessions` -> archive/unarchive with authorization | - | - | `windows-refresh-pending:<n>`, gate passes | desktop-flow.md:267-278 |
| 8 | product / Test / Design | next prompt; delivery prompt names the skill; Design gets nothing | old tool definitions kept (Y19) | - | - | target SKILL.md:78-82; test SKILL.md:65 |

## Findings

### DEAD END

**D1. A window that holds work when the plugin is updated in place can never import, and nothing restarts it**
(NEW; READ code, INFER host keeping the old server - consistent with gate-log 13.288 and X39).
Sequence (tmux): a delivery lands in product window P -> plugin rebuilt / updated in place -> P finishes and calls
`wakeflow_import_target_result` -> refused `runtime-artifact-outdated` (its server's manifest changed,
wakeflow-artifact-identity.ts:81-82). target SKILL.md:129-130 tells it "A refusal means the report is not yet
importable - fix what it named and import again"; it cannot. The Controller restarts itself, reconciles; status
routes `stale-window-resume` for P, but inspect returns `stale / wait-for-turn` because
`if (facts.claimHeld) return plain("wait-for-turn")` (judgment:207) is checked before the screen, and the `stale`
row (judgment:290) precedes `stalled -> continue` (291) and `awaiting-user` (293), so a stopped P is never
continued and a dialog in P is never asked about. `release-claim` refuses `claim-active` (window alive). The claim
is released only by an import that the claim's own window cannot make. Desktop: `staleAction` returns `none`
off-helper (judgment:226-228), the text says "Restart none of them and send none a message"
(desktop-flow.md:271), and the stale check runs only "Before a delivery" (272) - same deadlock for hours.
Untested: window-judgment.test.ts:171-182 pins stale+claim -> `wait-for-turn`; no stale+stalled or stale+dialog row.
The 1.4.10 design row 7 says "wait until this turn ends", not "until the claim is released".
Correction: in `restartByHelper`, a held claim on an idle screen gives the `return-to-session` steps
(`resume --in-place --undo-clear`, which restarts with the continue phrase); keep `wait-for-turn` only while it
works. Off-helper, let `stalled` / `awaiting-user` apply before `none`, and extend the desktop rule to a stale window
holding work (archive/unarchive with authorization, then `continue`). One line in the target and test skills: this
refusal means this window's server predates the installed plugin; report it and stop retrying.

**D2. After a rollback (or with two installs at different versions) every older server reads `superseded` for up to
30 days** (NEW; READ). `newestSessionStartVersion` takes the latest process-start record of every session in
retention, bound or not, alive or ended (service.ts:770-776); the maintenance guard does the same over raw records
(workspace-observation.ts:724-756). Sequence: update to 1.4.11, any session starts (the bootstrap session, a
window) -> roll back to 1.4.10 -> each 1.4.10 server: status `runtime-artifact-outdated` with subject 1.4.11, verify
`runtime-artifact` fail, maintenance preview blocked `runtime-artifact-outdated:1.4.11`. On tmux the owner is the
Controller, which restarts itself into the same 1.4.10 and loops, which SKILL.md:174 forbids. Ended or unbound
sessions never write a 1.4.10 record, so only the 30-day retention clears it; deleting records is forbidden. The
same holds for a Codex install left one version behind: "restart the Codex app" never helps. Only "a later record
of the same session clears it" is tested (gate-log 13.215). The register already treats rollback as a path (H20
items 7-10). Correction: count only the runtime of currently bound sessions, or records newer than this process's
start, in both `readRuntime` and `deriveRuntimeArtifactBlockers`.

**D3. A desktop Design window whose process keeps the old server cannot publish, and no text says so** (NEW; READ
text, INFER host). After an in-place update the user goes on talking to Design. Its process stays alive (it is in
use, X39), so `wakeflow_publish_requirement` apply, activate and withdraw are refused `runtime-artifact-outdated`.
The Design skill has no line for this refusal. The Controller is told to restart no peer (desktop-flow.md:271), and
status names no action. The exit, archive and restore of that session, is written only for the Controller's own
session and for a delivery target. Correction: Design (and target/test) skill: name the refusal, tell the user to
archive and restore this session on desktop or ask the Controller on tmux, then stop.

### CONTRADICTION

**C1. "An outdated server refuses writes" is not true for a `superseded` server, and the README promises detection
the code does not give** (registered in part: C6; READ). desktop-flow.md:250-251 and profile:237-238 say an
outdated server refuses writes. The README (profile:582-586) says "Claude Code replaces the installed copy...
so the Controller's `wakeflow_status` then reports `runtime-artifact-outdated`". The guard compares only the
manifest digest at the process's own path (wakeflow-artifact-identity.ts:76-83). With version directories side by
side, a server that status calls `server-outdated:<v>` passes the guard and keeps appending to Demands.
`artifact-older-than-stream` notices only afterwards, in verify. With the old directory left in place and no new
session started, nothing is reported at all. w&p:207 admits this ("These checks do not identify the host-selected
sibling installation"). Every observed update so far loaded the checkout in place (gate-log F-L1-10). Correction:
refuse mutations when `superseded` too (after the D2 fix), and qualify the README sentence until C6's live check.

**C2. The tmux restart procedure and the judgment disagree about an idle stale window that holds work** (NEW; READ).
profile:211-214 says: "take the `stale-window-resume` ones one at a time, each only while it sits idle at an empty
prompt, and pipe each one's inspect result into `resume --window <windowId> --in-place`". That is no check of claims
and no use of `judgment.steps`. In the same reference, w&p:75 says "Inspect judges it", w&p:119 says "`wait-for-turn`
while it works or holds work", and w&p:228 says "that window's inspect gives the steps". Status routes such a window
as `stale-window-resume` (service.ts:1049-1051). Which text the model follows decides between D1's deadlock and a
restart with no continue phrase. Correction: see S1.

**C3. The README update order and the verify expectation are wrong for the transports** (NEW; READ). profile:586-588
says "Under the tmux transport the Controller first reconciles... and then refreshes them". The Controller must
first restart itself, because an outdated server's apply is refused. Z1 records the README order as "this process
-> host assets -> peers". profile:592-593 says "Expect `wakeflow_verify` to pass `runtime-artifact` again once no
window is stale". Under desktop the gate passes while windows are stale (`windows-refresh-pending`). Correction: two
clauses, in en and zh.

### GAP

**G1. `runtime-artifact-unavailable` has no owner but the user and no procedure on any host** (NEW; READ code, INFER
host GC). next-projection.ts:165 and decide.ts:325-327, 1223-1224 give owner user on every host. w&p:202 says
"Inspect the installation and reload this server", with no actor. windowResume covers only "outdated". A versioned
install whose old directory the host deletes makes every old server read a null manifest and refuse all writes. On
tmux the self-restart would fix it. Correction: use `runtimeRefresh` for this owner too, and say "outdated or
unavailable" in windowResume.

**G2. Peers restarted in place get no prompt to reload their skill** (NEW for peers; I9, Y19, X31 related). Only the
self-restart carries a prompt (claude-code-tmux-asset.ts:121); a peer `resume --in-place` passes a phrase only with
`--undo-clear` (tmux.mjs:1146-1160). A resumed conversation keeps the old skill body and tool definitions (Y19). I9
was closed on "restarting re-loads the skill" (open-items.md:806), which Y19 later contradicted. The Design window
then serves the user from the old Design skill, and no command reloads it. Related on desktop: the restart message
the Controller asks for (desktop-flow.md:256-258) is "a message", not a command, so the status/next reload rule
(status.md:9-10) does not fire. Correction: a fixed one-line "plugin updated - load your skill again" phrase on peer
in-place restarts; ask for `/wakeflow:next` as the desktop restart message; correct I9's closing note.

**G3. The Controller's own window keeps the previous launch parameters** (NEW, low; INFER). The self-restart runs the
previous artifact's helper with the outdated server's intent (tmux.mjs:1102-1113: role rules come from the old
helper, arguments from the old `execution`). w&p:257 says "restart such a window once more after the reconcile" but
does not say this includes your own window. Launch-intent drift is deliberately not acted on. A tool or deny rule
that the new version adds at launch stays missing on the Controller until its next restart. Correction: one clause,
or a second automatic self-restart after an asset reconcile.

**G4. Stale routes are workspace-wide** (NEW, low; INFER). Status judges every topology window with `self: false`
(service.ts:957-975), with no pod filter. With a worktree pod open, each pod's Controller is told to restart the
other pod's windows, including the other Controller as a plain peer (no reload prompt). Correction: when the caller
is known, scope the routes to its pod, or say "your pod's windows" in the text.

### ASYMMETRY

**A1. Codex text refreshes `stale` peers that Codex never reports** (NEW, low; READ). codex profile:115-118: "A peer
window that verify reports as `stale`... is refreshed the same way - the user restarts the app". Codex windows are
always `unverified` (codex resource profile:25; window-runtime.ts:57). Only a Claude-bound window in a mixed
workspace can read stale from a Codex server, through the cross-host version axis, and restarting Codex does not
refresh it. Correction: drop the sentence, or point a Claude window to that host's procedure.

### SIMPLIFY

**S1. The tmux peer half of `windowResume` (profile:210-237, about 27 lines) restates the judgment's steps**
(claude-code-window-steps.ts:99-127: `resume --in-place`; close -> launch --wait 60 -> replace -> mark; recover in a
new pane -> relocate -> mark). Inspect already returns them as `judgment.steps`, and w&p:228 says so. Replacing them
with "for each stale route, inspect with liveness and do its steps; refusals as in the helper table" removes C2 and
one place to keep in step. The self-restart paragraph and the `argument-unknown` fallback stay.

### LIVE

- **L1** Update in the middle of a delivery (D1), on tmux and desktop: run a product window holding a claim through
  an in-place rebuild. Look at the import refusal in that window, the inspect `judgment` with liveness, the status
  routes, and whether the Controller restarts it (and with which text).
- **L2** A real marketplace update into a versioned cache, with no new session started (C6, C1, G1). What does the
  old Controller's status show (`same` / `unknown`)? How long does the old directory survive? Does `/reload-plugins`
  (README, profile:584; never run, gate-log 4679) restart the Wakeflow server and write a session-start? If it does,
  it is a lighter path than archive/restore on desktop and than the in-place restart.
- **L3** X39 on desktop, still pending: the Controller's one-sentence wait, then archive / restore / message; check
  whether the skill is reloaded after it (G2), and a Design window's publish after the update (D3).

## Verified sound

- Guard placement: after admission, before the root opens, mutations only. Previews and inspect are reads. Composite
  calls re-run it per inner mutation (X2) (command-shell.ts:184-185; publication-transaction.ts:314).
- Refresh owner by profile: tmux controller, desktop and Codex user (service.ts:2154-2158; profiles :46, :76, codex :27);
  the text matches (w&p:203-206, status.md:11-14).
- Order: asset repair and a pending protocol rank before stale windows in both status and verify (decide.ts:334-338,
  1244-1249) - Z1 holds in code.
- A cleared or compacted session inherits the runtime of its process start, in status and inspect alike
  (window-session-facts.ts:28-30, 106; workspace-observation.ts:661-667), so "after an adoption ... still reads
  `stale`" (w&p:163) is true.
- Peer-host digests are never compared (window-runtime.ts:70-76; `installedByHost` only for the serving host).
- Desktop stale windows are `windows-refresh-pending`: the gate passes and no route is emitted (service.ts:2141-2150;
  decide.ts:966-986), as desktop-flow.md:267-272 says.
- No host timing is stated as fact in agent text any more (X39 text change; grep for "few turns", "half an hour", "1800": none).
- Self-restart checks that the pane runs the bound session (tmux.mjs:1104-1109). In-place refusals on a gone pane
  carry the hint (Y18).
- After the reconcile, `prepare_delivery` refuses a drifted helper (`host-asset-<status>`, delivery/service.ts:966),
  so no delivery goes through the previous helper.
- Writer stamps and `artifact-older-than-stream` report an older writer after a newer one (decide.ts:996-1022);
  B4's new phases make an older server refuse only that Demand.

## Three things to look at first on a real host

1. L1: a claim-holding product window across an in-place rebuild (tmux, then desktop). Watch the import refusal,
   the `stale` judgment and whether anything ever continues it.
2. L2: a marketplace update into a versioned cache. Watch what the still-running Controller reports, how long the
   old directory lives, and what `/reload-plugins` does to the MCP server and to the session-start records.
3. A rollback on a disposable workspace (D2): after one 1.4.11 session, reinstall 1.4.10. Read status, verify and a
   reconcile preview, then restart the Controller once to confirm the loop.
