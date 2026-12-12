CONFIRMED 23 / NARROWER 11 / REFUTED 1 / HOST 0 - MUST-FIX 2 / SHOULD-FIX 4 / NIT 28

# Verification of text-audit-b (Controller references: windows and pods, desktop flow, desktop transport, workspace maintenance, first run)

The report has 35 rows (W1-W11, D1-D8, T1-T3, M1-M8, F1-F5), not 36; every row is verified below. Grades count the
34 findings that are not refuted. "Tests" lists the tests that quote the old sentence or a fragment of it; "none"
means a search of `tests/` and `tooling/` for distinctive fragments found nothing.

## W1 - CONFIRMED - MUST-FIX
The Claude fill of `{{windowLaunch}}` (src/hosts/claude-code/claude-code-agent-text-profile.ts:82-83) offers "the maintenance result's entry for that window" as an alternative input to `launch`. That entry is the plain compiled intent (src/capabilities/workspace/maintain-workspace.ts:1585 `launchIntentSet?.intents`, built at src/workspace/window-runtime/wakeflow-window-launch-intent.ts:186-221 with no `execution`); only inspect adds `execution` (src/capabilities/endpoint/service.ts:1319). Both helpers refuse its absence: `intent-invalid` with `field: execution` (src/hosts/claude-code/assets/desktop.mjs:289-298, 756-757; src/hosts/claude-code/assets/tmux.mjs:970-980). After a fresh initialize the agent has those entries in hand, so this is an ordinary path and the call is refused (the refusal table then sends it back to inspect).
Replacement (profile line 82-83): "pipe that window's `wakeflow_register_window_binding` inspect result (or its `launchIntent`) into the published helper's `launch`, ..." - the helper's `unwrapIntent` accepts both (desktop.mjs:265-271).
Tests: none.

## W2 - CONFIRMED - NIT
A same-handle replay keeps the binding and returns it with `disposition: "replayed"` (src/capabilities/endpoint/service.ts:1541-1547, 1849), not the first result. An agent that lost the first reply still ends up bound; nobody goes wrong.
Replacement: "Replaying the same registration is idempotent: it keeps the binding and returns it with `disposition: replayed` - the safe response to an ambiguous launch."
Tests: none.

## W3 - CONFIRMED - NIT
Status names unregistered windows `pod-window-registration` (src/capabilities/observation/decide.ts:471-478); `window-registration` appears only in the registration tool's own `next` (src/capabilities/endpoint/projection.ts:71, 77). The status action carries the tool `wakeflow_register_window_binding` and the window as `subject` (src/kernel/next-projection.ts:144), so an agent acting on it does the right thing; the report's "misses the remaining windows" is not on the path.
Replacement: "(`pod-window-registration`, `window-launch`, ..." as proposed.
Tests: none.

## W4 - CONFIRMED - MUST-FIX
`release-claim-and-launch` renders `registration("release-claim", "inspect-liveness")` first (src/hosts/claude-code/claude-code-window-steps.ts:83-89, used by both transports). The release request requires `expectedClaimDigest` and `evidence.liveness` and is `additionalProperties: false` (src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json, `$defs/releaseClaimRequest`); inspect returns `claim.claimDigest` and `binding.bindingId` / `binding.bindingDigest` (src/capabilities/endpoint/service.ts:1115-1135). Following windows-and-pods.md:108-111 the agent sends binding expectations and no claim digest: the call is refused on the absent-holding-work path, which happens whenever a window with a claim is gone for good.
Replacement (same four lines): "- `registration`: call this tool's `operation` with the helper's printed observation (`helper-output`) or the liveness you gave this inspect (`inspect-liveness`, as `evidence.liveness`); `replace` and `relocate` take this inspect's `binding.bindingId` / `binding.bindingDigest` as `expectedBindingId` / `expectedBindingDigest`, `release-claim` its `claim.claimDigest` as `expectedClaimDigest`, `register` neither."
Tests: none.

## W5 - CONFIRMED - NIT
`deriveWindowRuntime` gives a bound window only `stale` or `unverified`; `unregistered` is for unbound windows (src/application/observation/window-runtime.ts:46-78). The paragraph goes on to describe exactly those two, so nobody goes wrong.
Replacement: "Each bound window's `runtime` is therefore `stale` or `unverified`."
Tests: none.

## W6 - CONFIRMED - NIT
`deliveryStalled` requires zero outside prompts since landing and ten quiet minutes since the latest record (src/application/observation/window-judgment.ts:311-320; src/application/observation/window-delivery-facts.ts:85-118). "Nobody else has prompted it for ten minutes" reads as a window on the prompts. The judgment computes this, the table only explains it, so the agent's action is unaffected.
Replacement (matches the tested wording in planning-and-delivery): "its delivery landed, no result came back, nobody else has prompted it since, and it has sat idle for ten minutes"
Tests: none quote this row; tests/artifacts/agent-text-live-guidance.test.ts:1248 quotes the matching sentence in planning-and-delivery.md (unchanged).

## W7 - NARROWER - NIT
The runtime start ignores `clear` and `compact` starts (src/application/observation/window-session-facts.ts:103-114, 181-195; src/application/observation/workspace-observation.ts:671-678) and compares the version first (window-runtime.ts:62-69). The sentence is wrong only after a `/clear` or compaction following the update. The same paragraph tells the agent to follow status `nextActions` and not to probe stale windows, so it does not discount the route.
Replacement: "`stale` means the latest start of its session that loaded the runtime (a `/clear` or a compaction does not) came from an older artifact: that session started under the previous plugin and has not restarted since."
Tests: none.

## W8 - NARROWER - NIT
Close is blocked only by an active Demand (src/capabilities/pod/decide.ts:135-140; src/capabilities/pod/service.ts:267-277). The sentence is wrong only for a pod that never had a Demand; an agent there finds nothing to archive and goes on.
Replacement: "1. No Demand may be active on the pod: archive its Demand first, if it has one."
Tests: none.

## W9 - CONFIRMED - SHOULD-FIX
The text is shared. Codex creates the branch under the suggested name itself, `wakeflow-<pod>` (src/hosts/codex/codex-window-launch-instructions.ts:46; src/capabilities/pod/decide.ts:17, 100), and has no `worktree-branch-exists` refusal; only the Claude helpers prefix `worktree-` and refuse a leftover branch (src/hosts/claude-code/assets/shared/worktree.mjs:113-130). On Codex, now in use, the agent suggests `git branch -d` for a branch that does not exist and names a refusal that never comes; git's own error recovers it. Both hosts put the real branch in the inspect result as `execution.worktree.hostBranch` (claude-code-window-launch-instructions.ts:117; codex-window-launch-instructions.ts:46).
Replacement: "... the pod branch (`execution.worktree.hostBranch` in that window's inspect result), on Claude Code a `.claude/worktrees/` line ... and, on Claude Code, say that the same pod name is refused (`worktree-branch-exists`) while that branch still exists."
Tests: none quote the sentence (`worktree-branch-exists` appears only as a helper result in tests/hosts/claude-code/claude-code-desktop-asset.test.ts:1851 and tests/hosts/claude-code/claude-code-tmux-asset.test.ts:3031).

## W10 - CONFIRMED - SHOULD-FIX
Status reports one entry per host, `{ hostId, status, settings, companion }` (src/capabilities/observation/service.ts:2024-2029); `companion` names a file only when that file is not current (src/application/observation/workspace-observation.ts:975-1011). No file list exists, so healthy status cannot show `desktop.mjs`. The agent is told to find the transport there (desktop-transport.md:5, :220) and to see `desktop.mjs` listed (:238; profile :88). It finds nothing and falls back to the config.
Replacements: windows-and-pods.md:378 "`hostAssets` reports, per host, whether the files Wakeflow published (on Claude Code the window helper of the workspace's transport and, under tmux, the status line) still have the artifact's bytes: `status`, `settings`, and in `companion` the helper that does not." desktop-transport.md:5 drop "`wakeflow_status` then lists `desktop.mjs` under `hostAssets` and"; :220 "... a tmux intent here means the workspace's transport is not `desktop` - read `hosts.claude-code.windowTransport` before going on."; :238 "`hostAssets` checks only `desktop.mjs`"; profile :88 "`wakeflow_status` reports its state under `hostAssets`".
Tests: none.

## W11 - NARROWER - NIT
With `managed-block`, maintenance writes a block into the repository's instruction file (src/workspace/managed-integration/wakeflow-external-instruction-body-authority.ts:110-121; tests/capabilities/workspace/maintain-workspace-external-instruction.test.ts:124-129). That setting is opt-in: first-run.md:42-45 offers it only on request. The sentence sits in a residue paragraph whose instruction (let the user delete it) is right.
Replacement: "... and let the user delete them; Wakeflow never removes them."
Tests: none.

## D1 - NARROWER - NIT
The resolver keeps a tighter session mode and substitutes `auto` only when the resolved mode is `bypassPermissions` (src/hosts/claude-code/claude-code-window-launch-instructions.ts:169-189). desktop-flow.md:49-54 tells the agent to "set it as it stands" because "the value already carries that", and desktop-transport.md:84-87 lists the tighter session mode before the bypass case. Both lead to the right call. Only workspace-maintenance.md:140 "a new window starts at the value" is wrong, and only under desktop sessions with `bypassPermissions` configured.
Replacement (workspace-maintenance.md:140 only): "a new window starts at the value (under desktop sessions `auto` in place of `bypassPermissions`)". desktop-flow.md and desktop-transport.md as they are.
Tests: tests/artifacts/agent-text-live-guidance.test.ts:1105 (desktop-flow sentence, unchanged), :1106 (desktop-transport, unchanged).

## D2 - CONFIRMED - NIT
Landing also accepts a record that carries the permit id in altered text (`hook-record-identity`, src/capabilities/delivery/decide.ts:126-139). desktop-flow.md:107 in the same list already explains `match: "identity"`, and the agent never checks digests itself (the helper's `landing` does). Nobody goes wrong.
Replacements: desktop-flow.md:86 "... when it issued the permit, and landing is matched on that `promptDigest` (on the permit id only where the host altered the text)."; desktop-transport.md:54 "... whose prompt digest equals the permit's, or whose text still carries the permit id where the host altered it."
Tests: none.

## D3 - CONFIRMED - NIT
On Claude Code `landingEvidence` is `session-hook` (src/hosts/claude-code/claude-code-host.ts:66-70), so `host-send-return` never applies (src/capabilities/delivery/service.ts:1700; decide.ts:147-152). A sent attempt without landing is `indeterminate` / `agent-declaration`. Only the label is wrong.
Replacement: "Your send return is your own report, never host evidence: without a landing record the outcome stays indeterminate (`agent-declaration`)."
Tests: none.

## D4 - REFUTED - (no grade)
Step 2 of the same list (desktop-flow.md:97-99) already sends a send the app refused to `status: "failed-before-send"` and a re-arm. Step 3's `landed: false` concerns a sent attempt. The disposition is derived from the recorded attempt, not from the helper's output (decide.ts:140-145). An agent following the list records `failed-before-send`, gets `rejected-before-send` and re-arms.
Replacement: none needed. Optional tightening: "With a sent attempt, `landed: false` means indeterminate, ...".
Tests: none.

## D5 - CONFIRMED - NIT
Design has no import and no callback (src/contracts/vocabulary/wakeflow-role-tool-access.ts:22-26); callbacks come only from a result import (src/capabilities/result-review/service.ts:1196). The Controller acts on status (`requirement-claim`) after a publish, not on a callback, so nothing is held up.
Replacement: "A product or Test window returns its wake-controller callback ..." as proposed.
Tests: none.

## D6 - CONFIRMED - NIT
No call takes a callback's send return. Callback landing is read from the Controller session's records (src/capabilities/result-review/service.ts:1345-1380), and product and Test windows cannot call `wakeflow_record_delivery_outcome` (wakeflow-role-tool-access.ts:27-32). In this Controller reference the sentence only describes a peer, so the Controller is not misled; downgraded from MUST-FIX.
Note for the fix pass: the same wording is in the shared Claude `{{deliveryAction}}` fill (claude-code-agent-text-profile.ts:407-414: "keep the tool's return unchanged as `attempt.sendReturn` ... before recording the outcome"), which renders into wakeflow-target SKILL.md:158-163 and wakeflow-test SKILL.md:152 for the callback. There a peer window may reach for an outcome call that its role gate refuses. Not verified against a live round; worth reading together with this row.
Replacement: "... with the `SendMessage` tool, once, and records no outcome for it: the Controller session's hook record decides landing."
Tests: tests/artifacts/agent-text-live-guidance.test.ts:917 quotes the `deliveryAction` fragment (only if that fill changes); none for desktop-flow.md:192.

## D7 - NARROWER - NIT
An archived row counts as `archived` whatever the listing's target (src/hosts/claude-code/claude-code-desktop-session-classification.ts:84-92), so an untargeted list that carries the archived row proves absence. Only a list without the row stays `not-listed`. The reference tells the agent to take a targeted `get_session` observation anyway (desktop-flow.md:137-155), and a default `list_sessions` omits archived rows, so the narrower case is not an ordinary one.
Replacement: "A list not taken for the window proves the close only through the window's archived row; without that row the close stays at the manual host gate."
Tests: none.

## D8 - CONFIRMED - NIT
The desktop title strips the pod prefix for a worktree pod (src/hosts/claude-code/claude-code-window-launch-instructions.ts:84-95, 336-338), and the helper returns that title as `window.name` (desktop.mjs:760, 823). An agent following :256 may rename sessions to the prefixed name. Titles are decoration (desktop-flow.md:60-61), so no state goes wrong.
Replacement: "The pod's sessions are titled without the pod prefix (`window.name` in the launch result); the sidebar group carries the pod name."
Tests: none.

## T1 - CONFIRMED - SHOULD-FIX
The `preflight` subcommand always returns `ok: true` with `desktop.appRunning` (desktop.mjs:720-745). Only `launch` refuses `desktop-unavailable`: in its own pre-check, which is labelled `stage: "preflight"` (desktop.mjs:484-499), or at the reopen step (desktop.mjs:707-713). Neither looks at sign-in before the reopen. An agent that waits for a refusal at `preflight` sees success, proceeds, and is refused at `launch`; the table then recovers it.
Replacement: "`preflight` shows whether the app runs (`desktop.appRunning`); `launch` refuses `desktop-unavailable` when it does not, or at the reopen step when it is not signed in."
Tests: none (tests/artifacts/agent-text-live-guidance.test.ts:1206 checks only that the code is present).

## T2 - NARROWER - NIT
The sentence holds for refusals while the helper waits for the first turn (desktop.mjs:620-668). Refusals after the helper's stop - `desktop-resume-refused`, `desktop-session-start-missing`, `worktree-cwd-mismatch` (desktop.mjs:700-717, 794-801, 354-358) - carry no `background`. By then the stop has run, so the "may still be running" warning does not apply. An agent that sees no `stopped: false` acts as the table says.
Replacement: "A refusal while the helper waits for the first turn carries `background` with whether it stopped that session; one after that stop (`desktop-resume-refused`, `desktop-session-start-missing`) carries the `handle` instead."
Tests: tests/artifacts/agent-text-live-guidance.test.ts:1127 quotes the sentence and moves with it.

## T3 - CONFIRMED - NIT
`recover-session-and-continue` also renders `nudge` (src/hosts/claude-code/claude-code-window-steps.ts:171, 194). The rule "only as a step the judgment returned" is right; only the parenthetical example is incomplete, and an agent runs the steps it is given.
Replacement: "(`continue`, `recover-session-and-continue`)" as proposed.
Tests: none.

## M1 - CONFIRMED - NIT
A selection the compiler refuses carries `details.selection` and `details.at`, not `details.schema` (src/capabilities/workspace/maintain-workspace.ts:465-474; tests/capabilities/workspace/maintain-workspace-selection-detail.test.ts:62-84). The refusal is in front of the agent either way.
Replacement: "A refusal names the failing path and rule - `details.schema` for the request's shape (`required:storage`, `additional:foo`, `type:string`, `enum`), `details.at` and `details.selection` when the selection does not hold together (`reference`): fix that field and preview again."
Tests: none.

## M2 - CONFIRMED - NIT
Apply ownership is derived per plan (src/capabilities/workspace/maintain-workspace.ts:1433-1458). The paragraph's next sentence already says empty and asset-only reconcile plans are the Controller's. At worst the agent asks the user once more.
Replacement: "... apply it without asking, then preview again and follow that plan's `next.owner`."
Tests: none.

## M3 - NARROWER - NIT
At most 512 pages are rendered per maintenance (src/application/observation/active-projection-refresh.ts:150-161; src/governance/observation/ledger-reading-pages.ts:108). The sentence is wrong only for a ledger with more than 512 pages to render, which is not an ordinary case.
Replacement: "... plus the page of every archived Demand that has none or an outdated one, up to 512 per apply - so a reconcile after an update or a language change brings them up to date, a very large ledger over several."
Tests: none.

## M4 - NARROWER - NIT
For a repository detach only Demands with a target in that repository count (src/capabilities/workspace/maintain-workspace.ts:1160-1185). The pod clause effectively holds, because every worktree pod carries a checkout of every repository (windows-and-pods.md:298-299; maintain-workspace.ts:1114-1121). The procedure has the agent preview first (workspace-maintenance.md:148), and the preview shows no blocker, so it proceeds.
Replacement: "A workspace detach blocks while any worktree pod is open (`detach-pod-open:<podId>`) or any Demand is active (`detach-demand-active:<demandId>`), a repository detach only for a pod with a checkout of it or a Demand with a target in it: close or finish those first."
Tests: none.

## M5 - CONFIRMED - NIT
`leftBehind` lists only Wakeflow-managed surfaces (src/capabilities/workspace/maintain-workspace.ts:1212-1225). An external surface is the user's own anyway.
Replacement: "... the ledger, the Wakeflow-managed support surfaces, worktree checkouts, ..."
Tests: none.

## M6 - NARROWER - NIT
Launch intents are returned only for a ready fresh initialize or a transport switch (src/capabilities/workspace/maintain-workspace.ts:587-601). When a repository is added the agent wrote the new window's id itself (workspace-maintenance.md:60-62) and inspects it by id (windows-and-pods.md:27-28), so it is not stuck.
Replacement: "Preview. It writes nothing and returns the plan, its blockers and, for a fresh initialize or a transport switch, the launch intents it would produce."
Tests: none.

## M7 - NARROWER - NIT
Only `append-candidates-pending` carries `details.tool` without an id (src/capabilities/demand/lifecycle.ts:442-447). The refusals reference the agent reads for `recovery-required` spells that case out (tooling/codegen/refusal-reference.ts:152), and status names the tool.
Replacement: "(`details.operationId`; `details.demandId` for `wakeflow_record_evidence`; none for `wakeflow_maintain_workspace`, which means preview and apply reconcile)"
Tests: none.

## M8 - CONFIRMED - NIT
`detach-repository-last` exists (src/configuration/wakeflow-config-detach.ts:71) and is not mentioned. It comes back as a preview blocker the agent quotes to the user (workspace-maintenance.md:150-151), which is enough to recover.
Replacement (one line added after "is this intent"): "The last repository cannot be detached (`detach-repository-last`); stopping altogether is the workspace detach."
Tests: none.

## F1 - CONFIRMED - NIT
Window titles are each window's own display name (wakeflow-window-launch-intent.ts:194); delivery prompts do not carry the program. The program name and description appear in the instruction block (src/workspace/managed-integration/wakeflow-program-instruction-body-authority.ts:87-104), the support memory and status. Nothing follows from the wrong claim.
Replacement: "They appear in the workspace's instruction block and in status; each window has its own title."
Tests: none.

## F2 - NARROWER - NIT
`external-owned` surfaces exist (src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json:337-370). The sentence is wrong only when the user wants to keep an existing directory, an option the first run does not offer by default.
Replacement: "Surfaces: Design and Test are directories Wakeflow owns, inside the workspace by default, which needs no reason; a directory the user already keeps can be `external-owned`."
Tests: none.

## F3 - CONFIRMED - SHOULD-FIX
On Claude Code the workspace root Wakeflow writes pre-approves the MCP server rule and the helper rule, and the managed surfaces pre-approve their role's tools (src/hosts/claude-code/claude-code-portable-settings-transition.ts:96-102). That contradicts windows-and-pods.md:20 and the Claude `{{windowLaunch}}` fill. The agent tells the user what a trust dialog approves, on the first run, an ordinary path. The user's decision (trust) probably does not change, so SHOULD-FIX, not MUST-FIX.
Replacement (true for both hosts): "... lists only what that root's own settings pre-approve - at most Wakeflow's own tools and helper, when Wakeflow wrote the root; ..."
Tests: none.

## F4 - CONFIRMED - NIT
Design publishes, product and Test import, and Test records evidence (wakeflow-role-tool-access.ts:22-32). The Claude card itself does not say "only window" (claude-code-agent-text-profile.ts:357-380), so the claim reaches the user only if the agent adds it.
Replacement: "- Controller: coordinates the work - claims packages, delivers, reviews results and completes Demands. The user gives instructions here and asks what is next."
Tests: none.

## F5 - CONFIRMED - NIT
Status also names claims, maintenance, window and pod steps (src/capabilities/observation/decide.ts:557-590). The preceding sentence already says "acts on the step `status` names", so the agent follows owner and tool either way.
Replacement: "Everything else is a step `status` names with its owner and tool - a package to claim, a window, a pod or a Demand."
Tests: none.

## What I ran and what I only read

All verdicts are by reading: the five references, the Claude and Codex agent-text profiles, the cited `src/` paths and the
cited tests. I ran only read-only shell searches (`grep`, `sed`) and one Python reading of the registration request schema's
`$defs`. I compiled nothing and ran no test, because every finding was settled at the code that decides it. The
development tree is unchanged apart from this result file.
