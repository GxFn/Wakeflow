# L13 - The Codex host, end to end

Reviewed: committed state of `dev/1.4.11` (HEAD `857a9c9c`); the 14 files `git status` lists were read with
`git show HEAD:` where they mattered (hook observer, window-session-facts). Rendered text read from
`plugins/codex-wakeflow/`. Web sources (Codex docs, read 2026-12-03): hooks page, plugins/build page, skills page;
tool-output limit only from a Codex GitHub issue (unverified). Last live Codex round: gate-log §13.158 (2026-10-04,
1.1.0-rc.5). Since then every Codex fact below is code, tests or docs, not observation.

## Step table (Codex workspace)

| # | Actor | Tool / host step | Checks, refusals | Writes | `next` after | Shipped sentence |
|---|---|---|---|---|---|---|
| 1 | user | install (marketplace add), app restart | engines `>=24.22.3 <25 \|\| >=26.13.1 <27` in both launchers (`mcp/server.mjs`, `hooks/observe.mjs`); MCP via `/bin/sh -c exec "${CODEX_MCP_NODE_PATH:-node}" ./mcp/server.mjs`, `cwd: "."` | plugin cache `$MARKETPLACE/wakeflow/$VERSION/` (Codex docs) | - | README.md:81-96 (no Codex command; repo README.md:108 has it) |
| 2 | user | trust 4 hooks | untrusted = all skipped | - | - | README.md:131-136 (`hostTrustSteps`) |
| 3 | setup chat | `wakeflow_maintain_workspace` fresh-initialize preview/apply | `gitignore-git-repository`, `fresh-legacy-residue-*`, `filesystem-unsupported:*` | config, `.wakeflow-local/runtime/hosts/codex/`, AGENTS.md block | window-registration / controller | first-run.md:20-67 |
| 4 | setup chat | `register_window_binding inspect` -> launch instructions | - | - | - | codex-window-launch-instructions.ts:33-81 |
| 5 | setup chat | `list_projects` -> `create_thread`(project, local) -> `set_thread_title` | blocker if project missing | host thread | - | windows-and-pods.md:18 (`windowBootstrap`), :31 (`windowLaunch`) |
| 6 | hook | SessionStart (sync 5 s) | observer: workspace by cwd topology; `--host codex` | session-start record in every matching workspace | - | codex-hook-fragment.ts:79-86 |
| 7 | setup chat | `register_window_binding register` `{codex-thread: threadId}` | session-start with cwd == workspace root (endpoint/service.ts:469-471); `hook-evidence-missing`; pod product: observed `executionRoot` + porcelain + common dir (:1397), `worktree-outside-workspace`, `worktree-occupied` | binding, runtime projection, launch values (G14) | window-registration for the rest | windows-and-pods.md:33-41, :274 (`worktreeLaunch`) |
| 8 | setup chat | handover card | - | - | requirement-authoring / user | first-run.md:103 (`firstRunHandover`) |
| 9 | Design | publish preview -> apply | size totals (E7) | requirement record | claim / controller | requirement-package.md |
| 10 | Controller | create_demand, plan, `prepare_delivery` | host assets skipped (`assets: null`, delivery/service.ts:956-957); switched check skipped (:986) | claim, envelope, permit file | host send / controller | SKILL.md:94-98 |
| 11 | Controller | Codex thread tool: send `permit.prompt` | target thread id is not in the permit (hostAction = windowId, displayTitle, bindingId, handleDigest, transport) | host turn | - | SKILL.md:102 (`deliveryAction`) |
| 12 | Controller | `record_delivery_outcome` `{status: sent, sendReturn}` | `send-return-too-large` (16 KiB), `-invalid`, `-digest-mismatch` (delivery/service.ts:1353-1378) | outcome, `evidenceKind: host-send-return` (decide.ts:148-152) | target import / product | planning-and-delivery.md:274-277 |
| 13 | product | read package, work, `import_target_result` | `sessionPrompts` always `unobserved: landing-record-absent` (result-review/service.ts:893-896) | result, callback permit | review / controller | target SKILL.md:105-152 |
| 14 | product | Codex thread tool: callback to Controller | no outcome to record; landing never observed in live rounds (§13.138, §13.139, §13.158) | host turn | - | target SKILL.md:153-159; test SKILL.md:139-142 |
| 15 | hook | Stop (sync 5 s) in product thread | target completion = first Stop after `reportedAt` (result-review/decide.ts:268-288) | stop record | - | - |
| 16 | Controller | inspect review, record evidence, decide | accept needs completion (`target-completion-pending`, decide.ts:484, :714) | decision | next target / test / complete | review-and-completion.md |
| 17 | Controller | `complete_demand` apply | gates | archive | idle | SKILL.md:131-139 |
| 18 | Controller | pod create/close; decommission | no locator -> `manual-host-gate` (endpoint/decide.ts:236-241) | pod config, receipts | - | windows-and-pods.md:269-319 |
| 19 | user | plugin update + app restart | old server keeps its own version dir; outdated only via `supersededBy` or missing manifest | new SessionStart(resume) records; SessionEnd on app quit | runtime-artifact-outdated / user (C17) | README.md:149-159; windows-and-pods.md:199-206, :258 |
| 20 | Controller | inspect a window in trouble; release-claim | judgment presence always `unknown` (port :51); release-claim reads `codex-thread` liveness | claim release receipt | - | windows-and-pods.md:60-122 |

## Findings

### DEFECT

**D1 (NEW, INFER; LIVE to confirm) - A Codex app restart makes every claim-holding thread "ended", against the
host's own fact.** Codex writes SessionEnd "when Codex closes normally, or after 30 minutes idle with no connected
client" and the end reason is always `other` (Codex hooks docs). The Codex host value says exactly that this is not a
gone window: `sessionEndMeansGone: false` (src/hosts/codex/codex-host.ts:29-31), and window facts honour it
(src/application/observation/window-facts.ts:163-174). But `holderEndedOtherThanClear`
(src/capabilities/endpoint/decide.ts:257-266) and the release rule (:285-289), and the endpoint `next`
(src/capabilities/endpoint/projection.ts:62-64), do not read it. Sequence: delivery to a product thread -> the user
restarts the app, as the update text tells them (README.md:154-155) -> SessionEnd for that thread, no SessionStart
until it is reopened -> Controller inspects it: judgment `nominal / none`, but `next` = `work-claim-recovery` ->
release-claim is accepted -> the Controller re-prepares and sends a second delivery while the original thread can be
resumed with its half-done work. Status itself routes only orphans (workspace-observation.ts:1269-1288), and
`tests/capabilities/observation/status-codex-unchanged.test.ts` pins only status, so no test sees this. Pre-dates
1.4.10 (W4 rule). Smallest fix: `claimHolderEnded` and the release term require `transport.sessionEndMeansGone`;
Codex keeps the orphan and the `expired && !alive(liveness)` paths.

**D2 (refines E7, INFER) - Host truncation keeps the plan digest.** E7 says a truncated preview cannot be applied
because it has no `planDigest`. That holds for server-side limits only. Results are RFC 8785 canonical JSON
(src/foundation/data/canonical-json.ts:91; src/entrypoints/wakeflow-public-mcp-tool.ts:203-216), so keys are sorted:
`previewResult` = action, blockers, kind, mode, next, **planDigest**, requirementId, schemaVersion, status,
**summary**, tool (src/contracts/schemas/entrypoints/wakeflow-requirement-publication-result.schema.json). If Codex
drops the tail (a Codex issue reports a 10k-token default `tool_output_token_limit`, tail dropped without marker), the
Design window holds a valid `planDigest` and a cut summary, shows the cut page, and apply succeeds. A zh-Hans preview
at the 24,000-code-point total is roughly 24k tokens. Fix: correct E7's sentence; Design text compares
`summary.sections` count and the last section's title against the page it shows before applying; measure in the round.

### DEAD END

**DE1 (registered: E4 remainder "no Codex value for cut-turn recovery"; 1.4.10 design §3 "Codex 版只维护") - On
Codex every troubled window is judged `nominal / none`.** `observePresence` always returns `unknown`
(src/hosts/codex/codex-window-transport-port.ts:51); no Notification hook; staleness `unverified`. A cut turn, an
archived thread or an app-restart interruption therefore reads `none`, and the shared text says "`wait-for-turn` or
`none` means it is still working or not yet quiet long enough: leave it" (planning-and-delivery.md:367) and "inspect
it with an observation and do its `judgment.steps`" (SKILL.md:200-201): the Controller waits for a callback that
never comes. New fact for E4: Codex now has an `Interrupt` hook (turn interrupted on the main thread, `turn_id`) and a
`codex-thread` liveness the port already classifies (:18-31) but only release-claim uses. Smallest text fix: one
Codex value stating that inspect cannot see a Codex thread and naming the one manual check (read the thread; ask the
user).

### CONTRADICTION

**C1 (NEW, READ) - The callback step tells product and Test threads to record an outcome they cannot record.** The
`deliveryAction` value is the Controller's text, reused for the callback (assets/agent-text/skills/wakeflow-target/
SKILL.md:156, wakeflow-test/SKILL.md:142). Rendered for Codex: "When you record the outcome, pass that return value
unchanged as `attempt.sendReturn`" (target SKILL.md:156, test SKILL.md:142), but the product role has only
`wakeflow_import_target_result` and `wakeflow_status` (src/contracts/vocabulary/wakeflow-role-tool-access.ts) and a
callback permit has `fence: null` and no outcome. Target SKILL.md:158 then says "landing is proven by the hook record
of a prompt submitted in that window" - on Codex no such record appeared for any tool-sent callback in three live
rounds (§13.138, §13.139, §13.158: callbackLanding unlanded). On Codex the role gate never narrows (MCP `cwd` is the
plugin root), so a product thread that tries `wakeflow_record_delivery_outcome` is not stopped by the gate. Related
to X29 (closed), not the same. Fix: a separate `callbackAction` placeholder (Codex: send once, keep nothing, end the
turn; landing on Codex is not observed).

**C2 (NEW, READ) - README and manifest promise hook-proven landing; Codex accepts the agent's own report.**
"What Wakeflow will not do: Report a send as delivered without the observation record that proves it landed"
(plugins/codex-wakeflow/README.md:248-249) and "Wakeflow will correctly refuse to call it accepted" (:143-147);
manifest `longDescription` "delivery envelopes with hook-observed landing evidence" (tooling/artifacts/
plugin-metadata.ts:208). Code: `landingEvidence: "send-return"` (codex-host.ts:26) accepts on `sendReturn`
(src/capabilities/delivery/decide.ts:148-152); ADR-0020 point 5 calls it self-report. I19 fixed only the skills. Fix:
qualify both README sentences (both languages) and the Codex longDescription.

**C3 (NEW, READ) - First run on Codex.** first-run.md:22-27: "Run the host preflight the windows reference names" -
the Codex values name no preflight; and "`claude` unavailable" is listed, unqualified, as a missing tool to report
before anything else. A Codex setup session may stop on a missing `claude`. Also :13-18 "It never becomes the
Controller window" vs the Codex bootstrap "reuse the current chat as Controller only when ..." (windows-and-pods.md:18).
Fix: move the preflight list into a placeholder (Codex: `node` range and the workspace project's existence).

**C4 (NEW, READ) - "Wakeflow pre-approves only its own tools, per role, and its helper - at the roots it writes
and on every window it launches"** (windows-and-pods.md:20-23, no host qualifier). On Codex nothing is pre-approved
(`settingsIntegration: null`, `helperAsset: null`, src/hosts/codex/wakeflow-workspace-host-resource-profile.ts:21-23);
MCP tool approval is the user's Codex setting (`plugins.<plugin>.mcp_servers.<server>`, Codex plugin docs). Fix:
"On Claude Code ..." prefix; LIVE row 3 decides whether Codex needs its own sentence.

**C5 (NEW, INFER) - The update check the README names cannot fail on Codex.** README.md:156-159 / pluginUpdateSteps:
"`wakeflow_status` from the resumed Controller chat must no longer report `runtime-artifact-outdated`". Codex
installs per version directory; the old server reads its own unchanged manifest
(src/entrypoints/wakeflow-artifact-identity.ts:74-84), so `server-outdated` arises only from `supersededBy` (a newer
observer's session-start, src/capabilities/observation/service.ts:772-790) or `manifest-unavailable` if Codex deletes
the old directory. With hooks awaiting re-review after the update (G3), no newer session-start is written and the old
server serves silently: the README check passes vacuously. Fix: the check is `runtime.artifactVersion` equal to the
installed version.

### GAP

**G1 (NEW, READ) - Nothing tells a Codex window which thread to send to.** `hostAction` carries `windowId`,
`displayTitle`, `bindingId`, `handleDigest` (sha256 of the thread id, src/workspace/host/wakeflow-window-route.ts:169)
and `transport`, never the thread id (src/capabilities/delivery/service.ts:1262-1271, :1294-1303); on Claude desktop
the permit carries `desktopSessionId`, so a precedent exists. The text says the display name "never says which window
something belongs to" (windows-and-pods.md:13-15) and recommends a fresh Controller session per Demand
(SKILL.md:177-179), which has no thread ids in memory; every product thread must find the Controller thread for its
callback. Fix: Codex `deliveryAction` says how (list the project's threads, match `displayTitle`, confirm
sha256(threadId) == `handleDigest`), or Codex permits carry the thread id as desktop permits do.

**G2 (NEW, READ) - `codex-thread` liveness is never explained.** release-claim and decommission evidence take
`{kind: "codex-thread", status: active|archived|unknown}`; the schema branch has no description
(wakeflow-window-host-binding-registration-request.schema.json `$defs.livenessObservation`) and no Codex text says
which host tool reads a thread's status. windows-and-pods.md:92-93 says "the launch step says how to take one" - the
Codex launch step does not.

**G3 (partly NEW; E1 history) - Hook trust after an update.** Codex docs now: "If a plugin update changes a bundled
script, Codex requires a new review even if the hook definition stays the same"; the desktop app reviews hooks under
"Review hooks" / Settings > Hooks, not `/hooks`. Our premise (codex-hook-fragment.ts:19-23: stable definition bytes
keep trust) and the text (README.md:134, :156 "an update that changed the hook definition bytes") cover only half.
Consequence: until re-trusted no Stop record is written, and every accept stops at `target-completion-pending`
(result-review/decide.ts:484, :714). The instruction "after an update, open `/hooks` once" survives; name the desktop
entry and drop "definition bytes".

**G4 (E2 registered for the shape; guidance NEW) - `send-return-too-large` (16 KiB,
src/capabilities/delivery/service.ts:1325, :1371-1372) has no guidance** in refusals.md or the Codex text. If the
current Codex send tool returns the turn's content, every Codex outcome is refused and the only way out (an
`evidenceDigest` without `sendReturn`, :1355-1360) is never described.

**G5 (NEW, READ) - The Codex plugin README has no install command** (README.md:81-83 "Install the plugin for your
agent host"), while its update steps say "run the same `add` command you installed with" (:153-154). The repository
README has it (README.md:108).

**G6 (registered: §13.276/§13.279 for the chain) - Codex end to end exists only as the lab matrix on constructed
session ids** (tests/tooling/lab/workflow-matrix.manual.ts:15). No test pins the endpoint `next` or release-claim on a
Codex workspace (D1); `CODEX_TEST_HOST_RUNTIME` strips `renderLaunchValues` (tests/support/host-runtimes.ts:22-33), so
the per-field G14 path is covered once (tests/capabilities/observation/service.test.ts:169).

### ASYMMETRY

**A1 (NEW, READ) - H13 outside-prompt counting does not exist on Codex.** Landing is a send return, so there is no
`hookRecordId` and `sessionPrompts` is always `unobserved: landing-record-absent`
(src/capabilities/result-review/service.ts:893-896). review-and-completion.md:41-48 explains `unobserved` generally;
a Codex Controller is not told it will never see a count.

**A2 (NEW, READ) - Callback status on Codex drifts to `silent`, and the way out names the helper.** No landing record
-> `pending`, then `silent` after ten minutes (src/governance/result/target-result-callback.ts:277-281) for every
callback, received or not. review-and-completion.md:62: "send the returned permit to your own window through the
helper so the landing is on record" - no helper, and a self-send leaves no record either.

**A3 (registered) - Write guard is Claude-only** (ADR-0020 addendum: "Codex 的片段不接这个事件"); tool-usage
records attribute every Codex call to the Controller (K22, remainder ③); K4 (all 20 tools, about 107 KiB of
schema, in every Codex thread); E3 (`reasoningEffort` enum `max` passed raw to `create_thread`).

### SIMPLIFY

None found that the Codex line makes unnecessary.

## Verified sound

- Every 1.4.10/1.4.11 window behaviour is switched off by transport values, not host names
  (codex-host.ts:27-33): cleared/switched checks return early (delivery/service.ts:986, window-facts.ts:227,
  window-switched-records.ts:43), checkout-missing needs `windowLaunch: helper` (window-judgment.ts:281), stale needs
  `restartInPlace: helper`; status bytes pinned (status-codex-unchanged.test.ts).
- Session values: no `resolveLaunchValues` on Codex -> `launchValues: null`; the text's null branch applies
  (windows-and-pods.md:177-178); endpoint test asserts it (tests/capabilities/endpoint/service.test.ts:238).
- Registration: program-root session-start (endpoint/service.ts:469-471); pod product execution root from the
  observation; handle profile with reserved values (codex-window-host-identity-profile.ts).
- Send return: canonical-JSON sha256, mismatch refused, digest only stored (delivery/service.ts:1353-1378).
- Hook fragment: deterministic bytes with build-time digest; quoted Node word and script path; 4 events, SessionEnd
  3 s = Codex maximum; UserPromptSubmit async is a documented Codex key; stdin limit 4 MiB covers Codex Stop's
  `last_assistant_message`.
- Hook observer is host-neutral; Codex profile is identity unwrap, no window-state projection; `model` recorded on
  session-start, `effort` absent on Codex degrades to null.
- Role gate never narrows on Codex (MCP `cwd` plugin root, `executionPlacement` "."): no false `tool-not-for-role`.
- Artifact: no Claude execution modules in the Codex closure; desktop references excluded by host marker; the
  artifact test connects through the real `/bin/sh` configuration on an empty PATH (tests/artifacts/
  plugin-artifacts.test.ts:690-702); engines identical in launchers and package.json.
- Host assets `null` skips the asset gate; decommission without a locator is `manual-host-gate` by design; detach has
  no Codex host step (codex-maintenance-capability.ts:51-59).
- Placeholders: all 12 have Codex values; no empty render; no `/wakeflow:` in Codex text (agent-text-honesty test).

## Rows a live Codex round must walk (most likely failures first)

1. MCP starts in today's Codex desktop app: Wakeflow tools appear in a new project thread; record the app name
   (docs now say "ChatGPT desktop app"), `CODEX_MCP_NODE_PATH` and its Node version (E6: must be 24.22.3+ <25 or
   26.13.1+ <27); whether `cwd: "."` and the manifest's `mcpServers` field are still honoured.
2. Hooks: where the desktop app reviews them; after trust, SessionStart/UserPromptSubmit/Stop/SessionEnd records with
   `session_id == threadId`; the hook env sees `CODEX_MCP_NODE_PATH` (else PATH Node, possibly out of range -> silent).
3. Approval prompts: does each Wakeflow tool call in a product/Test thread wait for the user (C4)?
4. Host tools available to an agent: `list_projects`, `create_thread`, `set_thread_title`, send-to-thread, thread
   list/status, archive - names and argument shapes (`thinking` vs effort; E3 with an explicit effort).
5. First run end to end from a setup chat: preflight wording (C3), Controller created and registered, card shown.
6. Delivery: how the Controller resolves the target thread from `hostAction` in a fresh session (G1); send-return
   shape and size under 16 KiB (G4, E2); outcome `accepted / host-send-return`.
7. Callback: how the product thread finds the Controller thread (G1); whether it tries to record an outcome (C1);
   whether a UserPromptSubmit record now appears for tool-sent prompts (callbackLanding, A2).
8. Stop record in the product thread after import; accept not blocked by `target-completion-pending`.
9. E7: a preview at the 24,000-code-point total (and one in zh-Hans): whole, truncated, or doubled
   (content + structuredContent); does Design still apply (D2)?
10. Update 1.4.10 -> 1.4.11: hooks waiting for re-review (G3)? old server reports outdated or nothing (C5)? app
    restart: SessionEnd for bound threads, `next: work-claim-recovery` on a claim-holding thread (D1), SessionStart
    (resume) with the same id once reopened.
11. Pod: git worktree inside/beside the workspace, registration with `executionRoot`, close with manual-host-gate.
12. Skill discovery: the four skills listed (name, description, path) and loaded from the current version directory
    when older version directories coexist; context cost of the 20-tool catalogue (K4).

## Three things to look at first on a real host

1. Does the MCP server start and do the four hooks write records with `session_id` equal to the thread id, on the Node
   the app supplies today (rows 1-2)? Everything else depends on it.
2. The delivery and callback round trip: which tool sends into another thread, how each side finds the other thread
   without a thread id in the permit, and what the send returns (rows 6-8).
3. The update path: hook re-review, what tells the old server it is old, and what the app restart's SessionEnd does to
   a held claim (row 10).
