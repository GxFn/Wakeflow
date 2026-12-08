# 1.4.12 batch E3 - design note: windows, pods and the desktop transport (read-only)

Written 2026-12-07 on `dev/1.4.12` at `1dbb633b` by a read-only agent (Opus, effort xhigh). No repository file was changed, nothing was built or run.
Code facts are `file:line` on that commit. The register is being edited in the working tree by the D0 part 3 lane, so register entries are cited by
id, not by line.

Host sources read on 2026-12-07 (generic queries only): the Claude Code CLI changelog (code.claude.com/docs/en/changelog, entries 2.1.334-2.1.339);
the desktop page (code.claude.com/docs/en/desktop, archiving section); the desktop app's session-tool descriptions as offered to tools in this
environment (`get_session`, `set_session_effort`, `set_session_permission_mode`, `archive_session`; read, never called). Session behaviour otherwise
comes from gate log §13.351, §13.354, §13.355 and the register's dated lines.

**Counts.** 21 rows: 12 open, 8 narrower, 0 closed, 1 undetermined (L11 G6: a test gap that reading cannot settle). Register: H14, H31, H21 with X41's
structural half, the X32 sentence, X40's remainder and J6's remainder are open. X37 is closed (only its pointer to L04 G1 matters here); X38 is closed
as a host constraint (no E3 work; the app has no way back, §13.354); Y26 is closed in code (5c1acfab), never walked live; H27 is shelved by D0 (no E3
work).

Step counts (ADR-0035 items 16-17; today tmux open+register 3, bound 4; desktop 4) are given per row where they move.

## 1. Rows

**L02 G1 - open.** Stuck: when the manifest vanishes under a running server, status and verify name `runtime-artifact-unavailable` with owner `user`,
no tool, and a sentence that names no actor, so nobody restarts it.
- Today: `src/capabilities/observation/decide.ts:338-340` takes the table owner (`src/kernel/next-projection.ts:165`) while
  `runtime-artifact-outdated` right below takes `artifactServerRefreshOwner` (:341-346); verify the same (:1236-1237 vs :1247);
  `windows-and-pods.md:222` "Inspect the installation and reload this server".
- Fix: core (observation slice): pass the refresh owner for the unavailable code in both places (~3 lines). The owner sentence at
  `windows-and-pods.md:223-227` then covers both codes; no new text. Test: one status case per Claude transport profile (owner `controller` on tmux,
  `user` on desktop); no records, the manifest is removed on disk and read through `src/entrypoints/wakeflow-artifact-identity.ts:76-83`.
- Parity: by construction (owner from the host profile). Carrier: tool result. Reach is rare: fourth on the cut list.

**L03 D2 - open.** Stuck: inspecting a tmux window between `resume` and `relocate`+`mark` finds the new pane unrelated, judges `absent-resumable`
again, and a second `resume` starts a second `claude --resume` on the same session (the absent reading can also admit an early `release-claim`).
- Today: `src/hosts/claude-code/assets/tmux.mjs:1257-1262` guards only the locator's old coordinates (`assertLocatorNotLive`, :833-853); the opened
  pane carries program/host/window marks only; the server relates a pane by locator id, binding id or coordinates
  (`src/hosts/claude-code/claude-code-tmux-pane-classification.ts:92-98`).
- Fix: host session layer (tmux helper): before opening, a non-in-place `resume` looks for a live pane with this window's three marks and no
  binding/locator mark whose claude argv names the bound session (the filter of `adoptionCandidate`, `tmux.mjs:1341-1395`, plus that session-id
  match); if found it prints that pane's creation observation with `adopted: true` and starts nothing (~15 lines, `helpers:build`). No server change.
- Parity: tmux only - desktop recovery is `unarchive_session` on the same id (`claude-code-window-steps.ts:170`); Wakeflow starts no process there.
  Test: `tests/hosts/claude-code/claude-code-tmux-asset.test.ts`, resume twice before relocate: one pane, second result adopted; session-start records
  from the real hook observer (observed fixture). Carrier: tool result.

**L03 E1 - open.** Stuck: a worktree pod window whose resumed SessionStart comes after 20 s prints `worktreeObservation: "pending"`; `relocate`
refuses `worktree-receipt-required`; `launch` adopts only without a locator; the way out is in a helper comment only; retrying `resume` is D2.
- Today: `claude-code-window-steps.ts:91-96` (no `--wait`, default 20) vs :99-105 (`--wait 60`); `tmux.mjs:1264-1266,1307`;
  `src/capabilities/endpoint/decide.ts:196-198`; adoption only when `readLocator` is null (`tmux.mjs:1419`).
- Fix: host session layer: `tmuxRecover` passes `--wait 60` (1 line); with the D2 change, the same `resume` run again once the session is up prints
  the complete observation, and the pending result says so in its `hint` (1 line) - the pattern `windows-and-pods.md:309` already describes for
  `launch`. Test: pending, then rerun prints `worktree`.
- Parity: tmux only - desktop has no resume or relocate (`desktop-flow.md:207-209`). Carrier: tool result (`hint`).

**L03 E3 - open; L11 D3 - narrower (same fix).** Stuck: a live window that holds a claim and whose pod checkout was removed is judged
`checkout-missing` -> `release-claim-and-launch`, whose first step is refused `claim-active`; the way out (close first, or cancel) is written nowhere.
Narrower (L11 D3): when the branch is still there - the common case after `git worktree remove` - the judgment already asks
(`checkout-branch-exists`).
- Today: `src/application/observation/window-judgment.ts:308-311` -> `relaunch` :205-210 -> steps `claude-code-window-steps.ts:78-86`; refusal
  `src/capabilities/endpoint/decide.ts:269-299`; guidance "Otherwise wait for the result" in `refusals.md`.
- Fix: core (window judgment): in `relaunch`, a present window holding a claim -> `ask-user` with a new reason `checkout-missing-holding-work` (ruling
  R5; ~4 lines, one enum value in `src/contracts/vocabulary/wakeflow-window-judgment.ts`, `schema:build`, one line beside the other ask reasons).
  Steps: tmux 7 -> 0, desktop 7 -> 0 (`releasingClaim` with a bound launch).
- Parity: one table for both Claude transports (the row holds where `windowLaunch` is `helper`, `src/hosts/claude-code/claude-code-host.ts:99,107`).
  Test: judgment table case plus one public-tool inspect with records from the observer fixture. Carrier: the ask reason in the tool result; the line
  says what the user decides.

**L03 C1 - narrower.** Stuck: inspect's `next` says `work-claim-recovery` whenever the claim is orphaned, expired or its holder ended, whatever the
judgment says; on a live window with an expired claim it names a release that `release-claim` refuses (or that a Controller performs too early).
- Today: the holder-ended half is now transport-aware (`windowGoneByRecords`, `src/capabilities/endpoint/service.ts:798-805`); the expired half
  remains: `src/capabilities/endpoint/projection.ts:66-68`, facts at `service.ts:1026-1034`.
  `tests/capabilities/endpoint/inspect-judgment.test.ts:315` pins the contradiction.
- Fix: core (endpoint slice): `deriveEndpointNext` names `work-claim-recovery` only for a claim `release-claim` would admit - the predicate of
  `decideReleaseClaim` (status already narrows to releasable orphans, `src/capabilities/observation/service.ts:1451-1455`) (~6 lines). Both
  transports. Test: invert the pin. Carrier: tool result.

**L03 G1 - narrower; with H31 - open.** Stuck: a window that is absent but restorable, holding a claim, gets `recover-session-and-continue` whatever
the landing; the claim exists from prepare on, so the continue phrase can restart the conversation's previous (done or cancelled) task - seen live
(H31, §13.351 row 4).
- Today: since B7a the stale path is gated by `deliveredWorkInFlight` (`window-judgment.ts:213-220,226-234`); open: the `absent-resumable` row
  `:298-302`, and the cleared path on tmux `:240-245` (`return-to-session` always carries the phrase: `tmux.mjs:1194-1196`).
- Fix: core (window judgment): `absent-resumable` with a claim -> `recover-session-and-continue` only when `deliveredWorkInFlight`, else
  `recover-session`; the prepared delivery is then sent as usual (~4 lines). Steps: tmux 4 -> 3, desktop 3 -> 1 when not landed. The cleared half
  needs `--undo-clear` without the phrase (a helper flag) for a clear between prepare and landing: register it rather than add a flag (R11).
- Parity: one table; the nudge disappears from both renderings. Test: judgment cases and one public-tool inspect (absent window, prepared not landed:
  no nudge step); records from the observer fixture. Carrier: tool result.

**L04 A1 - narrower.** Stuck: a desktop row carries only `busy`/`idle`; a running session waiting on a permission card is `present-busy` -> screen
`working`, which discounts the hook's "awaiting user" record, so a waiting window is judged nominal. Narrower: an idle row keeps the record counting.
- Today: `window-judgment.ts:194-196`; `src/hosts/claude-code/claude-code-window-transport-ports.ts:268-286`;
  `src/hosts/claude-code/claude-code-desktop-session-classification.ts:40-49`; `desktop-transport.md:34`.
- Host first: `get_session` reports `state`, the sidebar mark (`needs_input`, `working`, `idle`, ...), omitted when unknown (tool description). The
  host provides the fact; Wakeflow drops it.
- Fix: host session layer: the row gains an optional `state` copied from `get_session`; `needs_input` classifies as a new status mapped to a present
  presence with a blocking screen (`dialog`) -> `ask-user`/`dialog` (~10 lines; the registration request schema's row,
  `wakeflow-window-host-binding-registration-request.schema.json:286-287`; closure rows are classified, not stored raw, `endpoint/service.ts:899`);
  one clause at `desktop-transport.md:34`.
- Parity: tmux reads the screen and already knows dialogs (`window-judgment.ts:185`). Test: classification component test and one public-tool inspect
  with an attention record from the observer fixture. Carrier: a clause is needed - the Controller builds the row; no tool of Wakeflow reads the app's
  state.

**L04 C1 - open.** Stuck: on desktop a launch for a bound window whose session still exists opens a second session with the same title; `replace`
unbinds the old one, which stays in the sidebar unmanaged.
- Today: the judgment reaches a launch on a present desktop window only through `checkout-missing` (`window-judgment.ts:308-311`; `staleAction` never
  launches on desktop, :250-256); `desktopLaunch` has no archive step (`claude-code-window-steps.ts:156-166`) where tmux renders `close` (:101); the
  helper's guard sees running interactive processes only (`desktop.mjs:467-482`, `listAgents(false)`), while the text says "still in the sidebar"
  (`claude-code-agent-text-profile.ts:160`, `desktop-transport.md:118-119,209`) - false for a session whose process ended after its turn
  (`desktop-transport.md:38-39`).
- Fix: `WakeflowWindowStepInput` (`src/workspace/host-runtime/wakeflow-window-transport-port.ts:137-149`) gains the judgment's `condition` (execution
  group, transport-neutral, ~3 lines); the desktop renderer (host session layer) puts `archive_session` first when `bound` and the condition is not an absent one (~5
  lines). Desktop bound relaunch 4 -> 5. The `locator-live` wording says "while its process runs" (3 text lines); no new helper guard (ADR-0031).
  Ruling R4.
- Parity: tmux already closes first. Test: renderer unit test plus a public-tool inspect on desktop with a present row and a missing checkout.
  Carrier: steps; the user's agreement before archiving stays the existing text (`desktop-flow.md:210`).

**L04 G1 - narrower.** Stuck: "deleted" on desktop rests on the Controller's reading of one `get_session` call; an error or refusal passed as
`sessions: []` classifies `absent` -> relaunch (second session) and an early release.
- Today: `withoutLiveRow`, `claude-code-desktop-session-classification.ts:81-88`; the text covers only "no such session" (`desktop-flow.md:141-142`)
  and forbids whole listings (B5).
- Fix: text, one sentence at `desktop-flow.md:141`: when `get_session` errors or is refused, pass no liveness (never `sessions: []`); without a
  session list the judgment cannot call a desktop session gone (`claude-code-window-transport-ports.ts:293-303`). Ruling 5: the error is in the host
  tool's result, which Wakeflow never sees, so no tool result can carry it. No code guard. Test: a pin in the agent-text tests.

**L04 G4 - open (low).** Stuck: after `claude --bg` started a job, the refusals `agents-unavailable`, `launch-session-unlisted` (row without a session
id) and `agents-json-invalid` leave the background session running.
- Today: `desktop.mjs:594-640` - only the timeout stops it (:624-631); refusals at :600, :609, and in `listAgents` :416, :423.
- Fix: host session layer: `commandLaunch` catches a refusal after `startBackgroundSession` returned an id, stops it best-effort
  (`stopBackgroundSession`) and adds `background: { id, stopped }` to the refusal (~8 lines, `helpers:build`). Test: desktop asset test with a fake
  `claude` that prints invalid agents JSON.
- Parity: no tmux counterpart - a pane the tmux helper opened stays visible in the user's tmux session and is found by its marks
  (`tmux.mjs:1341-1395`). Carrier: refusal. First on the cut list.

**L06 G1 - open.** Stuck: a second pod's Controller follows Step 5 and claims without `podId`, so its Demand opens in the primary pod. Today:
`SKILL.md:84` names no `podId`; `src/capabilities/demand/service.ts:154-161` defaults to the primary pod; the reference sentence exists
(`windows-and-pods.md:313-316`). Fix: section 2.

**L11 D2 - narrower.** Stuck: a pod closed and created again with the same idempotency key gets the same `podId`; the old pod's archives reappear
while their branches exist, and continuing an old Demand into the reborn pod is no longer blocked. Today: `src/capabilities/pod/decide.ts:25-28`,
`pod/service.ts:292-327` (replay only while in config), `src/capabilities/demand/decide.ts:363-364`; no data loss (study's narrowing still holds).
Fix: ruling R9 - one sentence in the pod request schema's `idempotencyKey` description (a new key per creation; core contract text,
`wakeflow-pod-request.schema.json:39`, `schema:build`) or a create blocker when an archive carries that id (~20). Test (blocker only): pod
service test - create, Demand archived, close, create again with the same key. Carrier: contract text (or the blocker in the result).

**L11 E1 - open.** Stuck: a supplement to a completed Demand whose worktree pod was closed is routed `supplement-attach`, and the continuation is
refused `pod-unknown:<podId>`; the way out (Design withdraws it and publishes it standalone) is told nowhere.
- Today: `src/governance/ledger/requirement-board.ts:93-100` ignores the pod; `observation/decide.ts:238-248`; `demand/decide.ts:363-364`;
  `refusals.md` lists `pod-unknown` without guidance.
- Fix: core: the attach action is listed with owner `user` and blocker `pod-unknown` when the parent's archive is not in the archived observation (it
  keeps only archives whose pod is still configured, `src/governance/observation/archived-demand-observation.ts` header) (~10 lines); `pod-unknown`
  guidance in `tooling/codegen/refusal-reference.ts` (~3 lines, `refusals:build`). No transport. Test: public tools only (pod, Demand, archive, close,
  supplement publish, status, continue). Carrier: tool result plus generated guidance.

**L11 A1 - narrower.** Stuck: a desktop relaunch of a bound window has no close step, so the helper refuses `locator-live` first (one wasted step; the
hint and `desktop-transport.md:209` give the way out). Today: `claude-code-window-steps.ts:156-166`, `desktop.mjs:477-481`. Fix: the L04 C1 archive
step; nothing else.

**L11 G1 - open.** Stuck: after a session handover mid pod create or close, status never names the pod's next step; the way out exists only in the pod
tool's own `next`.
- Today: unregistered windows are routed only when `podActive` (primary or active Demand, `observation/service.ts:1443-1445`;
  `observation/decide.ts:315-322`); no action for a `closing` pod; `podMutationNext` (`pod/decide.ts:206-240`) is used only by the pod tool; the codes
  exist (`next-projection.ts:142-146`).
- Fix: core: move `podMutationNext` to `src/governance/pod/pod-state.ts`, count a `creating` pod as active for registration, push its route for every
  `closing` pod (~20 lines); check the status schema's frontier enum carries the pod codes. Routes go to the primary pod's Controller (section 2).
  Test: status component with a creating and a closing pod. Carrier: tool result.

**L11 G2 - narrower.** Stuck: a pod Controller following Step 5 may send work to the primary pod. Narrower than the study ("no shipped sentence
mentions `podId`"): `windows-and-pods.md:313-316` now says it; Step 5 (`SKILL.md:84`) and the contract default (`demand/contract.ts:47`) still do not.
Fix: section 2.

**L11 G6 - undetermined.** The disposal commands status prints (`git -C <path> worktree remove .`; when locked, `unlock .` first:
`src/governance/pod/worktree-disposal.ts:28-35,85-93`) were never executed by a test; whether git removes the worktree it is run inside could not be
settled by reading. Fix: a tooling-level test (~20 lines) that runs the printed strings in a disposable repository, locked and unlocked; if git
refuses, the command takes the main checkout as `-C` (~5 lines, governance, both hosts). Third on the cut list (then W's pod-close row records the
command).

**L11 G7 - open.** Stuck: several pod blocker codes have no guidance, and a crash between the config write and the receipt retirement of a close
leaves a receipt that makes the same checkout `worktree-occupied`; `recover` clears it and nobody is told. Today:
`src/capabilities/pod/service.ts:574-584` (config replaced before receipts retired), `:637-645` (recover retires an unconfigured pod's receipts),
`windows-and-pods.md:296-299`. Fix: guidance for `worktree-occupied` (recover the closed pod first when no open pod holds the checkout) and the other
pod codes in `tooling/codegen/refusal-reference.ts` (3-5 lines, `refusals:build`; after E2b, which edits `pod-busy`). Crash-only. Test: the pod
service test injects the crash after the config write, sees `worktree-occupied`, runs `recover`, then succeeds; receipts come from the pod tool.
Carrier: the generated refusal reference, not the skill.

**L12 E2 - open.** Stuck: with a second pod, status `next` names the primary pod's Demand to every Controller. Today: `observation/decide.ts:362-367`
sorts primary first and `nextFromActions` takes the first (:421-432). Fix: section 2.

**L14 F5 - open.** Stuck: any prompt whose digest matches any nudge record of the window counts as the Controller's nudge, and `nudge --text` writes a
record for any 1-256 characters, so a prompt outside the task package can pass as a nudge. Today: `src/capabilities/result-review/service.ts:921-930`;
`assets/shared/prompt-rules.mjs:37-56`; `--text` also feeds `--undo-clear` (`tmux.mjs:1194-1196`); documented at
`claude-code-agent-text-profile.ts:141` and `desktop-transport.md:186`. Reach needs a Controller or agent outside the text (rule 3; the roadmap kept
it).
- Fix: host session layer: remove `--text` from both helpers (the shared fragment; the legacy "Continue." stays recognised,
  `claude-code-helper-asset-template.ts:76-88`) (~10 lines, `helpers:build`, two text lines removed). R6.
- Parity: one shared fragment. Test: `--text` refused `argument-unknown` on both helpers; a result-review component test where that text counts as
  outside. After E1a (GP3 counts the same nudge records).

### Register entries
- **H14** (open): quick Demand from another pod's Controller runs in the primary pod; its premise "no reliable caller basis" is out of date since
  1.4.10's recognition (`src/entrypoints/wakeflow-public-mcp-server.ts:111-112`). Section 2.
- **H31** (open): the L03 G1 block. **J6** remainder (open, slotted E3 by D0): when the binding inventory fails on entries outside the config, status
  routes maintenance - `observeHostBindings` already catches the failure (`src/application/observation/workspace-observation.ts:556-564`) and
  `inspectStrayWakeflowWindowHostBindingFiles` exists (`src/workspace/maintenance/wakeflow-static-materialization-preview.ts:1582`); feed it into the
  existing `maintenance` input (~10 lines, core; reconcile's preview already names `retire-stray-window-bindings`). Test: status component test, the
  binding written by the public register tool, its window then removed from the config file. R10.
- **H21 / X41** (open): only the inspect result carries `launchValues` (`endpoint/service.ts:1253,1284`); the desktop mode step copies its value from
  it (`claude-code-window-steps.ts:160-164`), so a relaunch that is not a judgment step has none. X41 fix: the desktop helper already reads the piped
  inspect result (`desktop.mjs:705`); its launch result prints `afterTakeover.permissionMode` from it (~5 lines, host session layer) and the reference
  says "the value the helper printed" (1 line); test: desktop asset test with a piped inspect result. H21 fix: R7. tmux has no takeover step, so no
  counterpart.
- **X32** (open, text): in auto mode `archive_session`/`unarchive_session` first return "no verdict, the hook changed the input" and pass when resent
  with the app's annotation (§13.354); one sentence beside `desktop-flow.md:211` separating that case (resend once as the app says) from a refusal (do
  not retry). Tool result cannot carry it (the answer is the app's); test: a text pin.
- **X40** (open): measured (§13.354): the launch `--effort` does not survive the takeover (`stop` records `medium`; `get_session` reports no effort
  for that session). R8. **X38, X37, Y26, H27**: no E3 work (see Counts).

## 2. The caller's pod (L06 G1, L11 G2, L12 E2, H14) as one design

The roadmap row E3 already sets the direction: when the caller is recognised as a pod's Controller, its own pod is the default. What follows is the
smallest form of that and the choices it leaves.

- **Recognition, from existing facts only.** The server already resolves its window: parent pid -> session-start records carrying `hostProcessId` ->
  binding -> config window (`src/entrypoints/wakeflow-caller-window.ts:14-28`, `callerWindowOf` :68-85). That function already reads the window's
  `podId` to find the placement (:81); it returns `{ windowId, role, podPlacement }` (`src/kernel/command-shell.ts:99-103`). Add `podId` to that
  value. No new persisted fact, no new read; usage records keep role and placement only (`src/entrypoints/wakeflow-tool-usage-record.ts:213-229`).
  Claude Code resolves on both transports (`callerResolution: "server-parent-process"`, `claude-code-host.ts:136`); Codex is `none`
  (`codex-host.ts:40`) and keeps today's behaviour (ADR-0035 item 9).
- **Create (claim).** `requestedPod` (`demand/service.ts:154-161`) uses `podId ?? (caller is a Controller ? caller.podId : primary)`; the caller
  reaches the demand slice context like the endpoint's (`endpoint/service.ts:254,386`; `demand/context.ts`) (~8 lines). An explicit `podId` still
  wins. The plan digest already includes the pod (`demand/service.ts:315`), so preview and apply from the same window agree, and an apply from another
  window with a preview's digest is refused as drift. A closing pod gives `pod-closing`, a pod removed while the server cached its caller gives
  `pod-unknown` (`demand/decide.ts:436-439`). Contract text "podId defaults to the primary pod" (`demand/contract.ts:47`) becomes "to the calling
  Controller's pod when the server recognises it, else the primary".
- **Status / next.** The observation slice receives the caller's pod (`NextActionInput`, `observation/decide.ts:83-130`; built at
  `observation/service.ts:1378-1465`). When recognised: Demand frontiers and recoveries are listed for the Demand's own pod's Controller only (R2); a
  pending package is listed only when the caller's pod is free (narrowing E2a's L12 D5 "when no pod can take it"); pod-lifecycle routes (L11 G1) go to
  the primary pod's Controller only; window routes stay as they are (every Controller sees every window; L02 G4 is 1.4.14). `pods[]` still shows each
  pod's `activeDemandId` (`observation/service.ts:1276-1300`), so nothing disappears from the view (~20 lines).
- **Pod tool.** Unchanged: `podId` is explicit and the description already says only the primary pod's Controller calls it
  (`wakeflow-pod-request.schema.json:6`); no refusal is added (ADR-0031).
- **Quick Demand (H14).** `topologyOf` picks the primary pod (`src/entrypoints/wakeflow-public-mcp-quick-demand.ts:219`); the idle check is already
  per pod (:336-347). Recommended (R3): pick the caller's pod when recognised (~6 lines; the header's "primary pod" limit at :41-43 changes with it).
- **Unrecognised caller** (Codex, a server reconnected with `/mcp` after its session started, before the window is bound): exactly today's behaviour -
  primary default, all frontiers primary first; the reference sentence at `windows-and-pods.md:313-316` still covers the pod Controller. Recognition
  prefers "unrecognised" to "wrong" (`wakeflow-caller-window.ts:24`).
- **One-pod workspace:** the caller is the primary Controller or unrecognised; create, status and quick Demand give what they give today.
- **Text.** Step 5 (`SKILL.md:84`) needs no `podId` sentence once the default holds; `windows-and-pods.md:313-316` shrinks to the unrecognised case
  (net about -1 line). The comments at `command-shell.ts:93` and `wakeflow-caller-window.ts:26` ("only for self judgment and usage; not written into
  Demand commits") need amending: the caller is still not written, but it now chooses a value that is (R1).
- **Tests.** Public-tool level, two-pod workspace: session-start records from the real hook observer (observed fixture) with a chosen `hostProcessId`,
  the resolver created with that parent pid (as `tests/entrypoints/wakeflow-caller-window.test.ts` does), then create, status and quick Demand through
  the public tools from the pod Controller, the primary Controller, and an unrecognised caller.

## 3. The desktop rows: host or Wakeflow

- **Host solves or is moving:** none of the rows is solved by the host today. Relevant host facts: `get_session` exposes the sidebar `state` (L04 A1
  can use it); CLI 2.1.337 stopped listing read-only helper processes of the desktop app as sessions in `claude agents` (fewer false rows for the
  helper's process view); 2.1.336 (the register says 2.1.337) makes `/desktop` name "the launch flags that Claude Desktop won't use" without listing
  them (X40); the desktop page says archiving can delete a session's worktree and that in auto mode it may archive without a card.
- **X38:** host constraint, closed (no way back in the app, §13.354); tmux keeps `return-to-session`. No E3 work.
- **Wakeflow's, with the tmux counterpart:** L04 A1 (tmux reads the screen - none needed); L04 C1 and L11 A1 (tmux already closes first - the fix
  brings desktop to the same shape); L04 G1 (tmux presence comes from the pane list, not an agent-built row - none); L04 G4 (tmux leaves a visible
  pane - none); X32 (tmux has no host session tools - none); X41 (tmux carries the mode in launch arguments - none); X40 (tmux carries effort through
  the launch and resume arguments, H18 - parity is the point of the step); H21 (shared endpoint - both by construction).

## 4. Batches and order

| Batch | Rows | Main files | Size (runtime / text / tests) | After |
| --- | --- | --- | --- | --- |
| E3a caller's pod | L06 G1, L11 G2, L12 E2, H14 | `entrypoints/wakeflow-caller-window.ts`, `kernel/command-shell.ts`, `capabilities/demand/{service,context,contract}.ts`, `capabilities/observation/{service,decide}.ts`, quick Demand, `SKILL.md`, `windows-and-pods.md` | ~45 / ~3 / ~250 | N1 (`next-projection.ts`, `demand/context.ts`), E2a (`deriveNextActions`, L12 D5), E2b (quick Demand) |
| E3b judgment and endpoint | H31 + L03 G1, L03 E3 + L11 D3, L03 C1, step-input `condition`, H21 | `application/observation/window-judgment.ts`, judgment vocabulary + schema, `capabilities/endpoint/{projection,service}.ts`, transport port, registration or delivery result schema | ~40 / ~3 / ~200 | E1a (GP3 and DE1 edit the same judgment and steps) |
| E3c helpers and desktop steps | L03 D2, L03 E1, L04 C1 + L11 A1, L04 G1, L04 G4, L04 A1, L14 F5, X41, X32, X40 | `assets/tmux.mjs`, `assets/desktop.mjs`, `assets/shared/prompt-rules.mjs`, `claude-code-window-steps.ts`, desktop classification and presence, agent-text profile, `desktop-flow.md`, `desktop-transport.md` | ~75 (about 50 in helpers) / ~10 / ~250 | E3b (`condition`), E1a (nudge records) |
| E3d pods and status residuals | L11 G1, L11 G7, L11 E1, L11 D2, L11 G6, L02 G1, J6 | `governance/pod/pod-state.ts`, `capabilities/pod/decide.ts`, `capabilities/observation/{service,decide}.ts`, `workspace-observation.ts`, `refusal-reference.ts`, pod request schema | ~50 / ~8 / ~250 | E3a (same observation files), E2b (refusal reference) |

Total about 210 runtime lines against the roadmap's ~300. E3b and E3a can run in parallel worktrees (disjoint files); E3c follows E3b, E3d follows
E3a. Each batch touches both transports where it touches the transport layer (E3c does; E3b changes only shared code), so no parity gap is registered.
E3c runs `helpers:build`; E3b and E3c run `schema:build`; E3d runs `refusals:build`.

**Cut-first order inside E3:** L04 G4; L11 A1 (it costs nothing once L04 C1 lands - cutting it alone saves nothing, so it goes only if L04 C1 goes);
L11 G6 (W's pod-close row then records the printed command); L02 G1. Then, by this note: J6's remainder, L11 D2 (the sentence only), X40's step. Not
to cut: H31, L03 E3, L04 C1, the caller's pod - they misroute work or leave a documented step refused in normal use.

## 5. What must be ruled

- **R1 - the caller chooses a persisted `podId`.** Options: (a) default from the caller (above); (b) no default change - the create preview names the
  pod it will open in and Step 5 says pass `podId`; (c) refuse a worktree Controller's create without `podId`. Cost: (a) ~8 lines plus two comments;
  (b) ~5 lines and text; (c) a new refusal. Recommend (a) - the roadmap row already chose it. Against: the 1.4.10 ruling 6 and the code comments keep
  the caller out of commits until 1.5.0, and a misrecognised caller would silently place a Demand in the wrong pod; the preview's plan shows the pod
  before apply, which (b) relies on alone.
- **R2 - other pods' Demand frontiers for a recognised caller:** drop (recommended) or rank after its own. Against dropping: the primary Controller
  loses the pointer to a stuck worktree Demand; `pods[]` still shows it, but nothing tells anyone to act. Ranking after keeps that, but then N1's
  owner-aware `next` picks another pod's Controller step whenever the caller's own pod has none - L12 E2 again.
- **R3 - quick Demand from a worktree pod's Controller:** run in the caller's pod (recommended, ~6 lines), refuse with a blocker (~5 plus
  `refusals:build`), or leave it (register). Against: the quick path is sold as structurally small (primary pod, header :41-43); a worktree pod adds
  receipt and checkout preconditions the preview does not yet show.
- **R4 - desktop archive before a bound relaunch:** (a) render `archive_session` first (recommended); (b) ask the user whenever a present window has a
  missing checkout (transport-neutral; tmux loses its automatic close and launch); (c) text only. Against (a): archiving needs the user's agreement
  (tool description; `desktop-flow.md:210`), conflicts with "never archive a pod's window while the pod is open" (`desktop-flow.md:213-218`; the case
  only arises in worktree pods, with the checkout already gone, so the rule needs a stated exception), and the app may delete the session's worktree
  and possibly more (desktop page; X33) - not observed for an already missing checkout.
- **R5 - L03 E3's ask reason:** a new enum value (recommended) or reuse `observation-unavailable`/`stale-holding-work` (both false), or close-first
  steps (tmux kills a live window holding work). Against: an enum value, `schema:build` and a guidance line for a rare case.
- **R6 - L14 F5:** remove `--text` (recommended), a server allowlist of continue-phrase digests (a new required host fact, ADR-0035 item 4, ~15
  lines), or register only (rule 3 reach). Against: the reach is a rogue agent, which the 1.4.12 rule says only to register; removing an option a user
  might use for a custom phrase.
- **R7 - H21's carrier:** (i) the register/replace result echoes `launchValues` entries whose source is not `configured` (~15 lines plus schema); (ii)
  the `prepare_delivery` result names the target window's non-configured permission mode (~25 lines plus schema; the delivery slice must read window
  session values); (iii) both. Recommend (ii): both live misses happened at dispatch (§13.351 row 3, §13.354 item 1), not at relaunch. Against:
  larger, a second slice learns session values, and Codex has none (the field stays empty there).
- **R8 - X40's effort step:** add `set_session_effort` with `launchValues.effort.used` after takeover (recommended; desktop launch 4 -> 5, with R4's archive 5 -> 6) or keep the
  text that the app's effort applies. Against: the tool description says the app asks the user for any session it did not start or a higher effort,
  and `get_session` not reporting effort for a helper-launched session suggests the app does not count it as started by the Controller - possibly one
  more card per relaunch (§13.354 saw mode and title merged into one card; whether effort joins it is unmeasured).
- **R9 - L11 D2:** the schema sentence (recommended) or a create blocker (~20). Against the sentence: choosing the pod name as the key is natural, and
  text does not stop it.
- **R10 - J6's remainder:** in (recommended, ~10 lines, register says E3) or out. Against: rare once B7a stopped new strays; the existing workspaces
  that are broken already get the reconcile step when the user runs maintenance.
- **R11 - the cleared half of L03 G1:** register (recommended) or add a helper flag for `--undo-clear` without the phrase. Against registering: a
  clear between prepare and landing would still restart an old task on tmux.
- **L04 A1 mapping:** `needs_input` -> blocking screen (recommended) or count the hook record whenever presence comes from a process view (core
  change). Against: the host field is omitted when unknown, so reliability is unmeasured.

## 6. Not verifiable by reading - rows for the version's live rounds

1. A second pod's Controller is recognised on both transports and its claim, `status` and quick Demand stay in its pod (the roadmap's risk row);
   desktop launches show two host processes per launch - which one is the MCP parent.
2. `get_session` reports `state: needs_input` while a running session waits on a permission card (L04 A1).
3. `archive_session` on a pod window whose checkout is already missing: what happens to the branch and the directory; whether auto mode again needs
   the resend X32 describes (L04 C1, R4).
4. Whether `set_session_effort` and `set_session_permission_mode` show a card for a helper-launched session, and whether an effort call joins the
   mode-and-title card (X40, R8).
5. Which launch flags `/desktop` names as unused by the desktop app (2.1.336), read once in a disposable workspace.
6. Whether the host tolerates two `claude --resume` processes on one session (how bad L03 D2 is), and whether 60 s covers a worktree pod window's
   resume SessionStart (L03 E1).
7. Whether a present desktop session gets a removed pod checkout back on its next turn (the text says only after an archive,
   `desktop-flow.md:213-218`); if it does, R4 (b) becomes a message, not an archive.
8. `claude agents --json` after 2.1.337: no read-only helper rows, and whether `--all` lists an ended interactive session (bears on L04 C1's guard
   wording and L04 G4).
9. L11 G6 is settled by its test, not live; if the test is cut, W's pod-close row records the command and its output.
