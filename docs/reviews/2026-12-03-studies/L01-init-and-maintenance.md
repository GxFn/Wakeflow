# L01 - Workspace initialization and maintenance (committed state, `dev/1.4.11` HEAD 857a9c9c)

Scope read: `commands/init.md`, controller `SKILL.md` (step 0, checking, interruption), `references/first-run.md`,
`references/workspace-maintenance.md`, `references/windows-and-pods.md` (HEAD), `references/desktop-flow.md`,
`references/desktop-transport.md`, README; `src/capabilities/workspace/*`, `src/kernel/publication-transaction.ts`,
`src/workspace/maintenance/*` (preview, transaction, gate, residue), `src/workspace/managed-integration/*` (history,
program instruction), `src/workspace/wakeflow-legacy-residue-scan.ts`, `src/configuration/*` (fresh selection, detach,
authority), Claude/Codex maintenance capabilities, transport retirement, binding store; observation decide/service for
the maintenance routes; tests under `tests/capabilities/workspace/`, the scenario chain's detach card, register, gate-log.

## Step table

| # | Actor / call | Checked; refusals and blockers | Written | `next` afterwards | Shipped text |
|---|---|---|---|---|---|
| 1 | User asks to initialize | - | - | - | README.md:30-35; init.md:6-14 |
| 2 | Setup session: host preflight "before the first tool call" | helper `preflight` (node range, claude, tmux / desktop app) | - | - | first-run.md:20-29 (see F4) |
| 3 | Setup: conversation -> `selection` (6 parts, unique `selectionKey`s, transport) | - | - | - | first-run.md:31-67; init.md:16-29; workspace-maintenance.md:25-47 |
| 4 | Setup: `wakeflow_maintain_workspace` fresh-initialize preview | request schema `invalid-request/schema` (`details.schema`); compile `invalid-request/selection` (`details.at`, `details.selection`); blockers `detached-file-present`, `*-overlaps-artifact`, `filesystem-unsupported:*`, `runtime-artifact-outdated:*`, `private-mode-*`, `fresh-config-present`, `fresh-active-not-absent`, `fresh-local-not-bootstrap-prefix`, `fresh-legacy-residue[-kind]`, `fresh-*-root-present`, `gitignore-git-repository`, `settings-blocked:*`, `<surface>-<reason>` | nothing | ready: `workspace-maintenance-apply` (user); blocked: `workspace-maintenance-blocked` (user, no tool) | init.md:35-36; workspace-maintenance.md:143-156 |
| 5 | Setup: apply with `planDigest` | re-derive (`plan-blocked`, `plan-drift`), re-derive in gate (`plan-stale`), gate `concurrency-conflict/maintenance-gate` (retryable), `recovery-required` (+`details.operationId`), `maintenance-recovery-artifact-mismatch` | protocol root, shared/active layout, board, unregistered window projections, host capability layout, ledger, surfaces + memories + support `.gitignore`, workspace `.gitignore` and instruction blocks, external blocks, Claude allow rules, helper (+ status line and its entry under tmux), config last; then board index and ledger pages | `window-launch` (controller) + `launchIntents` | workspace-maintenance.md:157-164 |
| 6 | Desktop only: classifier refuses helper; new session in root runs init -> reconcile (no-op) | as row 9 | pages only | zero-step plan: apply owner controller; after apply none | first-run.md:84-91; desktop-flow.md:14-26 |
| 7 | Setup: per window inspect -> helper launch -> `register` (desktop: permission mode, title; tmux: `mark --all`; desktop: group) | `hook-evidence-missing`, `not-trusted` (desktop), adoption refusals (tmux) | bindings, locators, registered projections | status: `pod-window-registration` per unregistered window | windows-and-pods.md:18-41 (HEAD); profile `windowBootstrap` |
| 8 | Setup: status says `requirement-authoring` -> handover card; user closes setup session | - | - | `requirement-authoring` (user) | first-run.md:100-106 |
| 9 | Controller: reconcile preview; one first plan at a time: private-mode convergence -> gate residue -> Demand runtime recovery -> lifecycle-journal residue -> hook-stage residue -> materialization | `maintenance-protocol-*`, `current-config-unavailable`, `private-mode-unsafe:*`, `*-unknown-managed-body`, `window-runtime-projection-*`, `demand-*-busy`, `maintenance-gate-residue` | nothing | convergence, asset/protocol-only and zero-step plans: apply owner controller; all else user | workspace-maintenance.md:76-98, 177-208 |
| 10 | Controller: reconfigure (display, language, `hosts`, add repository, switch transport) | `reconfigure-*` codes, `invalid-request/desired-config` (`details.configReason`), `transport-change-demand-active:*` / `-pod-open:*` / `-demands-unavailable`, `private-mode-drift` | config + new window projection + blocks; switch: retire every binding/locator, swap helper rules | add repository: none (F3); switch: `window-launch` + intents | workspace-maintenance.md:48-75; init.md:23, 29-31 |
| 11 | Controller: detach-repository / detach-workspace | `detach-repository-unknown/-last`, `detach-pod-open:*`, `detach-demand-active:*`, `detach-unknown-managed-body:*`, `detach-settings-unreadable:*`, `workspace-detached` | remove blocks, retire projections, remove Claude rules and status-line entry, publish / rename config | none; status `detached` | workspace-maintenance.md:99-120; README.md:190-226 |
| 12 | Controller: `recover {operationId}` | `intent`, `source-config`, `maintenance-recovery-artifact-mismatch` | finishes the intent | none, no launch intents | workspace-maintenance.md:160-161; SKILL.md:150-158 |
| 13 | status / verify name maintenance | status `overall: maintenance`, `maintenance.residues[].operationId/recoverable`; verify `local-layout`, `host-settings-assets` fail -> `workspace-maintenance` (controller) | nothing | as stated | SKILL.md:150-168; refusals.md (`recovery-required` section) |

## Findings

### DEFECT

**F1 (high) - `detach-repository` leaves the detached window's binding behind, and the next binding read fails for
every window.** READ (each piece), INFER (end-to-end; no test or live round has done it).
Sequence: workspace with repositories A and B, B's product window registered. "Take B out of Wakeflow" -> preview
`detach-repository` is ready (nothing checks registration) -> apply: `retire-window-projections` unlinks only the
projection file (`src/workspace/maintenance/wakeflow-window-runtime-projection-maintenance.ts:451-487`); the host
contribution for detach-repository is empty on both hosts (`src/hosts/claude-code/claude-code-maintenance-capability.ts:197-200`,
`src/hosts/codex/codex-maintenance-capability.ts:27`); config is published without B's window. The binding file
`identity/window-bindings/<windowB>.json` stays. Every later inventory read derives the expected set from the config
(`src/workspace/window-runtime/wakeflow-window-host-binding-resource-catalog.ts:24-33`) and fails on any other member:
`if (!expected.has(entry.resourcePath)) fail("inventory", "$inventory")`
(`src/workspace/window-runtime/wakeflow-window-host-binding-store.ts:205`). Consumers: the register tool for all
windows (the `inventory` reason maps to `io-failure/binding`, `src/capabilities/endpoint/service.ts:337-353`, which
promises nothing a retry can fix), status's binding domain, the delivery route, reconcile's projection planning (blocks `window-runtime-projection-unavailable`, owner
user, no tool) and a later transport switch (`window-transport-retirement-unavailable`). The only way out is deleting
the file by hand, which init.md:31, SKILL.md:168 and README.md:194 forbid. ADR-0024 line 39 meant to "reuse pod
close's projection retirement", but pod close decommissions the windows (bindings) first. Tests never produce the
state: the chain detaches only never-registered repositories added for the purpose
(`tests/scenarios/wakeflow-scenario-acceptance.chain.ts:7497-7499`), `detach-workspace.fixture.ts` registers nothing,
and L14 (gate-log §13.217) went straight on to detach-workspace. NEW (J1/V7 closed without it).
Correction: retire the binding and locator of each detached window in the same transaction, with the binding store's
own retire operation that `window-transport-retirement` already uses (`claude-code-window-transport-retirement.ts`),
or block `detach-window-registered:<windowId>` and route to decommission first. Add a capability test that registers
B's window, detaches B, then registers or inspects A's window and previews reconcile.

**F2 (low) - an apply that meets `recovery-required` at the gate reports its own new operation id.**
`mapGateError` passes the attempt's freshly created `operationId` (`wakeflow-maintenance-execution-transaction.ts:588, 510-511`),
which has no intent; `recover` with it fails `intent`. Busy and gate failures expose `null` (line 506). This happens
only when a residue appears between the plan check and taking the gate (gate.ts:246-251). READ / INFER (race).
Correction: expose `null` there too, so the agent reads `maintenance.residues` in status.

### DEAD END

**F3 (medium) - a fresh-initialize interrupted after its intent was published cannot find its operation id.**
READ. Sequence: the setup session's MCP server dies (session closed, host crash) after the intent was written and
before `publish-config`, which runs last (`wakeflow-static-materialization-preview.ts:1457-1478`). On the next try
there is no config, so status and verify refuse `precondition-failed/config-authority`
(`src/configuration/wakeflow-config-authority-snapshot.ts:121-135`) and `maintenance.residues` cannot be read. The
fresh preview blocks `fresh-local-not-bootstrap-prefix` (and `fresh-active-not-absent` and others), and the reconcile
preview blocks `current-config-unavailable` + `maintenance-protocol-recovery-required`. No public result carries the
id, `recover` needs it, and SKILL.md:152-156 sends the agent to status. The crash matrix covers fresh-initialize only at the two durable
points before the intent (`tests/capabilities/workspace/maintenance-crash-recovery.load.test.ts:335-396`). Related
to B9's leftover cases; NEW. Correction: add each recoverable residue as a blocker in any maintenance preview
(`maintenance-recovery:<operationId>`), or let status answer a maintenance-only view when the config is missing but
`.wakeflow-local` holds an intent. Extend the matrix past the intent for fresh-initialize.

### CONTRADICTION

**F4 (medium) - first-run says to run the helper preflight before the first tool call, but the helper does not exist
yet.** READ. first-run.md:22-27: "Run the host preflight the windows reference names ... do not start the workspace
conversation until the preflight is clean". The windows reference's preflight is `node <.wakeflow-local helper> preflight`
(profile `WINDOW_BOOTSTRAP`, `claude-code-agent-text-profile.ts:277-278`; `CLAUDE_CODE_TMUX_ASSET_REF` is a published asset,
`claude-code-tmux-asset.ts:131-149`), written by the fresh-initialize apply. init.md:16 also says the first tool call
is the maintenance preview. On Codex the shared sentence has nothing to point at (Codex `windowBootstrap` has no
preflight, `codex-agent-text-profile.ts:68-75`). L10 (gate-log §13.188) ran the preflight only on an existing
workspace. NEW. Correction: before apply, check `node --version`, `claude --version`, `tmux -V` or the desktop app by
hand; run the helper's preflight right after apply.

**F5 (low) - "replay with the same plan digest returns the existing record" is false for maintenance.**
SKILL.md:196-199 against `src/capabilities/workspace/contract.ts:6-7, 15` ("not idempotent"): replaying a completed
fresh-initialize apply gives `plan-blocked` (`fresh-config-present`), and a completed reconcile gives `plan-drift`.
Launch intents are not returned again. The "first look: status" line before it limits the damage. READ.
Correction: one clause, "maintenance apply is the exception: read status".

**F6 (low) - where the selection refusal puts its rule.** init.md:23-24 and workspace-maintenance.md:36-37 say
`details.schema` (`required:storage`...). That is true for the request schema (`src/kernel/tool-registry.ts:95`).
Semantic failures (duplicate `selectionKey`, a window root naming an unknown key, config grammar) come back as
`invalid-request/selection` with `details.selection` and `details.at` (`maintain-workspace.ts:469-475`), as the
schema's own description says. In the same vein, workspace-maintenance.md:87-88 says after a convergence apply "the
user confirms that next plan", but the next plan can be one the controller applies itself (line 88). READ. Name both shapes.

### GAP

**F7 (medium) - nobody owns the handover after a transport switch.** The switch retires every binding, including the
Controller that ran it (`claude-code-window-transport-retirement.ts:8-20`). That session stays on the old transport:
a tmux Controller was launched with `--allowedTools` for the tmux helper only, the allow rules swap after it started
(the X18 classifier case), and a tmux session has no desktop session tools. The text only says "relaunch and register
every window with the new transport's helper" (init.md:23; workspace-maintenance.md:56-59). In L22 (gate-log §13.227)
the Controller improvised the handover (the user opens a new session in the app), and the reviewer drove desktop->tmux
himself. NEW (related X18). Correction: one paragraph. After a switch the current session is a setup session, as on a
first run: start or ask for a new session in the root on the new transport, which runs init (reconcile) and launches
the Controller window first.

**F8 (low-medium) - the apply that adds a repository, and every `recover`, return `next: none` and no launch
intents, although a window must be launched.** `expectedLaunchIntents` covers fresh-initialize and transport switches
only (`maintain-workspace.ts:588-602`). `mutationNext` returns `NO_NEXT` for recover (`:1463`), with
`launchIntents: []` (`:1569-1580`), even when it finished a fresh-initialize or a switch. Status does name
`pod-window-registration` (`tests/capabilities/workspace/reconfigure-add-repository.test.ts:206-217`), but init.md:38-40
says "launch each window the result asks for". READ. Correction: compile intents for windows the desired config adds,
and give `window-launch` after a recover whose plan had any.

**F9 (low) - user-owned blockers with no instruction.** `program-instruction-unknown-managed-body` (and the gitignore,
external and support-memory equivalents), `private-mode-unsafe:<area>` and `window-runtime-projection-unavailable` end
at `workspace-maintenance-blocked` (owner user, no tool). The text says only "reported as a blocker and never
overwritten" (workspace-maintenance.md:89-94), and nothing says what the user does (remove the edited block with its
markers so reconcile writes it again; tighten the mode bits). C5 covers render drift, not hand edits. NEW (text).

**F10 (low) - reconfigure needs the current config, and no tool returns it.** workspace-maintenance.md:60 says "Send
the current config with the new repository entry"; :18-19 says "never ... trust a remembered value; read it back
through a tool". Status returns only a summary (`service.ts:1633-1638`). The agent has to read
`wakeflow.config.json` from disk. READ. Correction: say to read the file and send it back unchanged plus the two entries.

### ASYMMETRY

**F11 (low) - what happens to the old transport's sessions is said only on the desktop side.** "Sessions of the old
transport that remain ... are the user's to close or archive; name them" is in desktop-transport.md:16-18, a file "A
workspace on the tmux transport never reads" (:11-12). After a desktop->tmux switch nothing tells the Controller about
the old sidebar sessions. workspace-maintenance.md:56-59 lacks the sentence. READ. Move it to workspace-maintenance.md.

### SIMPLIFY

**F12 (low) - the transport switch is detected twice.** The capability computes it (`transportChanges`,
`maintain-workspace.ts:376-385`); the Claude host re-reads the config inside its contribution to compute it again
(`transportSwitching`, `claude-code-window-transport-retirement.ts:184-204`). Passing `transportSwitch` in the
contribution request removes a second config read and keeps one place that decides. READ.

### LIVE

- **F13** Changing `hosts.claude-code.tmux.sessionName` while windows are registered. The text says it touches no
  window (workspace-maintenance.md:53-56), but the helper's context name comes from the config (`tmux.mjs` HEAD
  :168-172, :760-776) and the locators record the old name. On a real host, check `attach` / `switch`, a launch into a
  pod, and removing the pod session after its last window is retired.
- **F14** The transport switch from a tmux Controller on Claude Code (F7): does the helper call for the new transport
  hit the classifier, and is the old session's `stop` record lost as L22 saw?

## Verified sound

- Preview writes nothing. Apply re-derives the plan and checks the digest (`publication-transaction.ts:294-307`), then
  re-derives again inside the maintenance gate (`wakeflow-maintenance-execution-transaction.ts:560-630`).
- Fresh ids are deterministic and seeded with the workspace root, so preview and apply agree and two workspaces do not
  collide (`wakeflow-fresh-config-selection.ts:298-304`).
- Managed text: five history tables with golden digests (`wakeflow-managed-text-history.ts`, its test). The program
  instruction body does not depend on the transport profile, so a switch cannot trip `unknown-managed-body`.
- Fresh legacy scan covers the workspace root only; another workspace's live `../wakeflow-ledger` is excluded. Status
  scans every root. README's residue list matches the scan's constants.
- Reconcile recovery order (gate residue first, then Demand recovery, journals, hook stages) and the apply-owner rule
  (`applyOwnerOf`) match workspace-maintenance.md:85-88 and :187.
- Detach blocks while pods are open or Demands active (an unreadable Demand counts as active), lists `leftBehind`, and
  status/verify/fresh agree on the detached terminal state (chain card-11, L14).
- Transport switch: blocked by active Demand or open pod; retires bindings and locators and swaps helper rules in one
  transaction; round trip held in L22.
- Reconfigure crash matrix: 18 kill points end in recover or reconcile, config either old or new.
- `maintenance-recovery-artifact-mismatch` carries `writerVersion`. The page refresh is skipped when no active layout
  exists, so retiring residue cannot cause `fresh-active-not-absent`.
- Non-local volumes block preview (`filesystem-unsupported:*`, `ledger-filesystem-unsupported:*`).

## First three things to check on a real host

1. In a disposable workspace, register every window, then `detach-repository` one product repository. Then run
   status, `wakeflow_register_window_binding` inspect on another window, and a reconcile preview. Expected per F1:
   `io-failure/binding` refusals and `window-runtime-projection-unavailable`.
2. Close the setup session (kill its MCP server) a moment into a fresh-initialize apply, start a new session, run
   init, and see whether anything leads to `recover` (F3).
3. Switch tmux->desktop from the tmux Controller, and desktop->tmux from a desktop Controller, following only shipped
   text: who launches the new Controller, does the classifier stop the new helper, what is said about the old
   sessions (F7, F11). On the same empty directory, check how the first-run preflight is meant to run (F4).
