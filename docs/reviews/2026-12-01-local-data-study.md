# Wakeflow local data map (read-only study, 2026-12-01)

> 附录（英文工作笔记）：[references/local-data-map.md](../references/local-data-map.md) 的依据。一次只读调研的原样记录，行号是 `81878b4e` 的，不随代码更新；现行的地图与待办以那份常设文档为准。

Basis: worktree `dev/1.4.10`. Batch 2 was committed while I was reading (`c9cb851b`, artifacts `81878b4e`), so
line numbers are from the committed `HEAD = 81878b4e` (read with `git show HEAD:`) unless a file is unchanged on
disk. The working tree also has uncommitted edits to `src/kernel/hook-observations.ts`, `tmux.mjs` and the
registration Schema (probably the next batch). I did not study them. Nothing was built, run or changed.

Tags: **[c]** read in code · **[t]** read in shipped text or docs · **[i]** inferred.
Processes: **MCP** server · **OBS** hook observer · **GRD** write guard (same script, PreToolUse) · **HLP-T/-D**
tmux/desktop helper · **SL** status-line script · **AGT(role)** the agent, told to by text · **HOST** Claude
Code/Codex itself · **MNT** maintainer tooling (`tooling/`).
Write discipline: **TX** transaction with journal and recover · **AR** atomic replace · **CO** atomic create-only ·
**TREE** directory-tree publication · **AP** append · **PW** plain write (no stage, no fsync) · **DEL** exact unlink.
Paths are named by layout constants. `<host-rt>` = `hostRuntimeRootRef(host)` = `.wakeflow-local/runtime/hosts/<host>`.

## 1. Inventory

### 1a. Kinds: where they live, class, Schema, retention

| # | Kind and path | Class | Schema / version | Retention · tracked? |
|---|---|---|---|---|
| 1 | Config `WAKEFLOW_CONFIG_FILE_REF` `wakeflow.config.json` (retired as `wakeflow.detached.json`) `configuration/wakeflow-config-authority-snapshot.ts:47,53` [c] | authority [c] | closed `configuration/wakeflow-config.schema.json` [c] | permanent; tracked, shareable (`wakeflow-config-resource-catalog.ts:30-32`) [c] |
| 2 | Managed block in the root `CLAUDE.md`/`AGENTS.md` [c] | published asset | exact body + render history (`wakeflow-managed-text-history.ts`) [c] | user's file [i] |
| 3 | Managed `.gitignore` blocks: root `WAKEFLOW_GITIGNORE_REF` and `<support>/.gitignore` (`wakeflow-managed-integration-resource-catalog.ts:16`) [c] | published asset | exact body [c] | user's file |
| 4 | Managed blocks in product repos' instruction files (step `recompose-external-instruction`, `wakeflow-static-materialization-preview-contract.ts:73`) [c] | published asset | exact body [c] | product repo |
| 5 | Support memories `<support>/<instructionFileName>` (step `publish-support-memory`) [c] | published asset | exact body [c] | support surface |
| 6 | `.claude/settings.json` (`CLAUDE_CODE_PORTABLE_SETTINGS_REF`, `claude-code-portable-settings-publication.ts:49`); `statusLine` key in `.claude/settings.local.json` at root, Design and Test (`claude-code-statusline-settings-operation.ts:64`) [c] | published asset inside a user file | Wakeflow keys by exact value [c] | permanent |
| 7 | Scripts `CLAUDE_CODE_ASSETS_DIRECTORY_REF` = `<host-rt>/operations/assets/{tmux,desktop,statusline}.mjs` (`claude-code-helper-asset-template.ts:30`) [c] | published asset | exact bytes + digest [c] | until reconcile; private |
| 8 | Demand authority `demandFinalRootRef` = `.wakeflow-active/current/<demandId>/{identity.json, authority.json, event-sourcing/commits/<seq16>.json}` (`layout.ts:104`; `demand-event-sourcing-paths.ts:21-28`) [c] | authority | closed commit Schema v1 + event data `-vN` Schemas [c] | until the terminal event, then into #31; ignored, runtime-private (`wakeflow-active-static-resource-catalog.ts:59`) [c] |
| 9 | Event-store read aids `event-sourcing/{index,snapshots}/` (`demand-event-sourcing-paths.ts:29-36`) [c] | derived | snapshot Schema closed; index `schemaVersion` [c] | rebuilt by the store [t] |
| 10 | Publication coordination: `append-candidates/`, `transactions/publication.json`, `current/demand-publication/stages/<id>` (`demand-publication-paths.ts:13-48`) [c] | coordination | publication-transaction Schema [c] | removed on settle |
| 11 | Task package projection `TASK_PACKAGE_PROJECTIONS_ROOT_REF` `…/artifacts/task-packages/<id>.json` (`task-package-projection-paths.ts:21,46`) [c] | derived ("disposable read model", `task-package-projection-store.ts` header) [c] | task-package Schema [c] | with the root, archived |
| 12 | Permit prompts `…/artifacts/permits/{delivery,callback}/<permitId>.txt` (`demand-event-sourcing-paths.ts:204-223`) [c] | derived ("not a second authority", `delivery-permit-prompt-file.ts:1-12`) [c] | text + `promptDigest` [c] | with the root, archived |
| 13 | Evidence `MANAGED_EVIDENCE_ROOT_REF` `…/artifacts/managed-evidence/<id>/{manifest.json,payload/**}`, stage `.<id>.wakeflow-stage`, journal `transactions/managed-evidence-publication.json` (`managed-evidence-resource-paths.ts:25,67,110`) [c] | evidence (+ journal) | manifest closed v1, embedded in event data [c] | with the root, archived |
| 14 | Lifecycle journal `demandLifecycleJournalRef` `current/lifecycle/<id>.json` (`layout.ts:115`) [c] | coordination | lifecycle-journal Schema [c] | deleted at settle |
| 15 | Board claim state `requirementClaimStateRef` `current/board/<reqId>.json` (`layout.ts:158`) [c] | authority (claim revision chain) | requirement-claim-state Schema [c] | private, lives with the workspace |
| 16 | Board page `REQUIREMENT_BOARD_INDEX_REF` `current/board/index.md` (`layout.ts:95`) [c] | derived page | none | rewritten |
| 17 | Active pages `WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF` `index.md`, `…_STATUS_REF` `current/workspace-current-status.md`, `demandProjectionIndexRef`/`…ProgressRef` `projections/<id>/{index,developer-progress}.md` (`layout.ts:44-86`) [c] | derived page | none | rewritten after each mutation |
| 18 | Hook records `hostHookObservationsRootRef` `<host-rt>/observations/hooks/<YYYYMMDD>/<ts>-<event>-<uuid>.json` (`layout.ts:198`; `hook-observation-directory.ts:15-31`) [c] | observation | TS contract `WakeflowHostHookObservation` v1, no JSON Schema; optional fields added in v1 (`hook-observations.ts:107-182`) [c] | 30 d, pruned by the writer; query cap 16384 (`:281-288`) [c] |
| 19 | Helper observations `hostHelperObservationsRootRef` `<host-rt>/observations/helper/<stamp>-<kind>-<uuid>.json`: panes, sessions, close, launch/resume/rebind, `outcome`, `nudge` (`layout.ts:206`; `observation-files.mjs:62-134`) [c] | observation | none on disk; content re-admitted by the consuming request Schema; nudge checked structurally (`helper-observation-file.ts:58-66`) [c] | 24 h, nudge 30 d, pruned only on the next helper write (`observation-files.mjs:10-16`) [c] |
| 20 | Usage `hostUsageRecordsRootRef` `<host-rt>/observations/usage/calls-YYYY-MM.jsonl` (`layout.ts:224`) [c] | observation | no Schema; line `v:1` (`wakeflow-tool-usage-record.ts:313`) [c] | 6 month files, 8 MiB cap [c] |
| 21 | Incidents `WAKEFLOW_INCIDENTS_ROOT_REF` `runtime/incidents/<ts>-<id>.json` (`layout.ts:27`) [c] | observation (diagnostic) | TS `WakeflowIncident` v1 (`incident.ts:54-56`) [c] | newest 50 (`incident.ts:86`) [c] |
| 22 | Window bindings `wakeflowWindowHostBindingRef` `<host-rt>/identity/window-bindings/<windowId>.json` (`wakeflow-window-runtime-paths.ts:23-30`) [c] | authority (window, session handle, launch values) | closed `workspace/window-host-binding.schema.json` [c] | until replace/decommission; the old one is not kept [c] |
| 23 | Window locators `hostWindowLocatorsRootRef` `<host-rt>/identity/window-locators/<windowId>.json` (`layout.ts:190`) [c] | authority (host coordinates: pane, desktop session id) | TS `WakeflowWindowLocator` v1 (`wakeflow-window-locator-store.ts:70`) [c] | until relocate/retire |
| 24 | Window runtime projections `<host-rt>/projections/window-runtime/<windowId>.json` (`wakeflow-window-runtime-paths.ts:36`) [c] | derived | registered/unregistered projection Schemas [c] | rewritten |
| 25 | Pod receipts `podWorktreeReceiptRef` `<host-rt>/pods/<podId>/worktrees/<repoId>.json` (`layout.ts:242`) [c] | authority-like; re-observable from git [i] | TS `WakeflowPodWorktreeReceipt` v1 (`pod-worktree-receipts.ts:122`) [c] | removed at pod close |
| 26 | Work claims `workClaimRef` `runtime/shared/coordination/window-work-claims/<windowId>.json` (`layout.ts:254-262`) [c] | coordination (delivery fence) | TS `WorkClaim` + `claimDigest` (`work-claims.ts:103`) [c] | until release |
| 27 | Forced-release receipts `<host-rt>/observations/claim-releases/<claimId>.json`, path built inline (`endpoint/service.ts:1577`), not in `layout.ts` [c] | evidence | TS `WakeflowWorkClaimForcedRelease` v1 (`:1565`) [c] | never pruned [i] |
| 28 | Maintenance intents `WORKSPACE_MAINTENANCE_TRANSACTIONS_REF/<opId>.intent.json` (`layout.ts:23`; `wakeflow-maintenance-operation-id.ts:73`) [c] | coordination | closed intent Schema [c] | deleted at settle |
| 29 | Locks `WORKSPACE_LOCKS_ROOT_REF/<name>.lock`, 13 names (`workspace-locks.ts:32-55`) [c] | coordination | none (resident files, advisory locks) [c] | permanent |
| 30 | Requirement records `ledgerAuthorityRecordRef` `<ledger>/requirements/<reqId>/record.json` + documents; stage in `<ledger>/transactions/` (`ledger-authority-paths.ts:15-39`) [c] | authority | closed requirement-record Schema [c] | permanent; tracked (`ledger-resource-catalog.ts:78-80`) [c] |
| 31 | Archives `demandArchiveRef` `<ledger>/archives/<id>/<rev10>/{manifest.json, verify-report.json, payload/**}` (`layout.ts:128-139`; `archive.ts:75-76`) [c] | authority for finished Demands (sealed copy of #8, #11-13) | manifest closed + digest check (`archive.ts:242-249`); report none [c] | permanent; tracked |
| 32 | Ledger pages `demandArchivePageRef` `<rev10>.md`, `LEDGER_HISTORY_INDEX_REF` `history.md` (`layout.ts:145-150`) [c] | derived page | none | rewritten; tracked |
| 33 | Design drafts `<design>/drafts/{requirement,landing}.md` (scaffold `wakeflow-managed-support-resource-catalog.ts:60`) [c] | scratch, tool input | section contract in text [t] | never cleaned up [i] |
| 34 | Test `harnesses/`, `fixtures/` (`:61`) [c]; `controller-checks/<demandId>/` made by the agent (`evidence.md:63`) [t] | scratch, evidence source | none | never cleaned up [i] |
| 35 | Product repos: a `.claude/worktrees/` line in `.git/info/exclude`; `<repo>/.claude/worktrees/<name>` checkouts (`worktree.mjs:49,132`) [c] | host artifact | none | permanent [i] |

### 1b. Writers, readers, and the parties that use each kind

| # | Writers (process, discipline) | Readers (process; one parser or several) | Party ← path |
|---|---|---|---|
| 1 | MCP maintenance `publish-config`/`retire-config` and MCP `wakeflow_pod` (`pod/service.ts:431` → `wakeflow-config-authority-replacement.ts`); lock `config-authority`; AR within the maintenance TX [c] | **5 readers**: MCP validator (`readWakeflowConfigAuthoritySnapshot`; role gate `wakeflow-caller-role-gate.ts:66`); OBS/GRD and the MCP caller resolver use the structural `readWakeflowConfigRecord`/`readWorkspaceDeclaration` (`wakeflow-hook-workspaces.ts:332,354`; `wakeflow-caller-window.ts:120`); HLP `readConfig`, `configuredLedgerRoot` (`shared/workspace.mjs:97-113,172-178`); SL `readConfig` (`statusline.mjs:102`); MNT diagnostics/live/capture (copy or digest) [c] | Controller ← tool results; no agent opens it [c] |
| 2-5 | MCP maintenance recompose/publish steps; locks `program-instruction`, `gitignore`; AR [c] | HOST loads them into sessions; git; MCP inspection by exact body [c] | every window ← host context; the delivery prompt lists both instruction files (`delivery/prompt.ts:369-374`) [c] |
| 6 | MCP host-capability ops (`claude-code-maintenance-capability.ts:223,298`); the user [c] | HOST; MCP status asset check [c] | user, HOST |
| 7 | MCP maintenance asset ops (`claude-code-host-asset-operation.ts:193`); asset-only reconcile applied by the Controller (`claude-code-host.ts:131-136`) [c] | AGT(Controller) runs helpers by path; HOST runs SL; MCP status compares digests [c] | Controller ← host text; user ← status line |
| 8 | MCP only: append (`demand-file-event-store.ts` via `demand-append-tool.ts:133`, `publication-tool.ts:74`); root create (publication storage); retire/restore (`archive.ts:621,872`); lock `demand-publication` [c] | MCP event store, one closed parser with a digest chain [c] | Controller ← `wakeflow_status{demandId}`, mutation `next`, review tool; product/test ← `wakeflow_status`; the prompt also lists the root directory itself (`prompt.ts:375`) [c] |
| 9 | event store, PW [t: record-kind table §0] | event store only [c] | – |
| 10 | publication storage, TX with recover [c] | same modules [c] | Controller ← `recover` refusals |
| 11 | MCP `wakeflow_plan_target_task` → `TaskPackageProjectionStore.materialize` (`tasking/service.ts:515`), CO [c] | AGT(product/test) open it as reading item 1 (`prompt.ts:368`; `wakeflow-target/SKILL.md:21-23`); `TaskPackageProjectionStore.load` is called **only by tests** [c] | product/test ← file; Controller ← review tool, which reads events (`SKILL.md:113-115`) [t] |
| 12 | MCP prepare/rearm (`delivery/service.ts:192,200`), import (`result-review/service.ts:858`) via `materializeDeliveryPermitPrompt` (`delivery-permit-prompt-file.ts:71`); AR [c] | HLP-T `readPermitPrompt` (`tmux.mjs:2035`), HLP-D (`desktop.mjs:138`), both check the digest; AGT(Controller, desktop) reads it and sends it (`desktop-flow.md:64`; `claude-code-agent-text-profile.ts:375-377`) [c][t] | Controller ← the same text inline as `permit.prompt` **and** as file `promptRef` (prepare result `$defs/permit`, both required) [c] |
| 13 | MCP `wakeflow_record_evidence` (`managed-evidence-publication-record-publisher.ts:275`), TX, lock `evidence-publication` [c] | MCP verify gates (`demand-verify-gates.ts:181`), review unit, archive; AGT(product/test) cite `payload/content` with a SHA-256 they compute themselves (`wakeflow-target/SKILL.md:81-86`; `wakeflow-test/SKILL.md:93-103`) [c][t] | product/test ← file + own hash; the result gives only `manifestDigest`/`payloadArtifactDigest` (record-evidence result Schema) [c] |
| 14 | MCP `lifecycle-journal.ts:64-124` (capabilities) [c] | `demand-lifecycle-journal-reading.ts:138` (governance) + presence listings (`observation/service.ts:466`, `demand-active-guard.ts:307`) [c] | Controller ← `recover`, status |
| 15 | MCP `requirement-board.ts:271-375` (publish, activate, withdraw, claim, archive, reclaim); lock `requirement-board`; AR [c] | same module (`:428,470`) ← status, `wakeflow_inspect_board`, quick Demand [c] | Design ← `wakeflow_inspect_board`; Controller ← status |
| 16 | MCP board render, maintenance `initialize-requirement-board` and the after-maintenance refresh [c] | user; MCP status re-renders it and compares digests (`workspace-observation.ts:389-405`) [c] | user ← file (`workspace-maintenance.md:96`) [t] |
| 17 | MCP `publishActiveProjection` (`active-projection.ts:1258`) after every mutation (`afterMutationRefresh`, `active-projection-refresh.ts:129`, silent on classified failure) and in maintenance (`static-materialization-step-executor.ts:311`); lock `active-projection`; observation scope `projection` with `hosts: []` (`active-projection-refresh.ts:52-57`) [c] | user; MNT lab (`lab/workflow-judgment.ts:167`); MCP status/verify check freshness by bytes (`observation/service.ts:864-892`) [c] | user ← `README.md:67-72`; Controller told `index.md` "is the same route `wakeflow_status` gives you" (`review-and-completion.md:334-336`) [t] |
| 18 | OBS only, `writeHostHookObservation` (`wakeflow-hook-observer.ts:415` → `hook-observations.ts:934`), CO; MCP maintenance retires stage residue (`maintain-workspace.ts:829,1633`) [c] | **MCP kernel parser**: status scan (`workspace-observation.ts:628,737`), endpoint query (`endpoint/service.ts:486`), delivery (`delivery/service.ts:1449,1496`), review (`result-review/service.ts:360,895,905`), evidence capture (`managed-evidence-capture-planning-service.ts:614`), caller resolver (`wakeflow-caller-window.ts:108`). **HLP's own parser** `hook-records.mjs:63` (landing, session start, conversed, cleared) [c] | Controller ← status/inspect facts and helper refusals; nobody opens the files [c] |
| 19 | HLP only (`observation-files.mjs:62-75`), PW `wx` [c] | MCP by reference and digest (`helper-observation-file.ts:71` ← `endpoint/service.ts:1703`, `delivery/service.ts:1412`); nudge directory scan (`helper-observation-file.ts:174` ← `result-review/service.ts:919`, `window-delivery-facts.ts`) [c] | Controller passes the `observationFile`/`closureFile`/`outcomeFile` references along (`claude-code-agent-text-profile.ts:90-92,374`) [t] |
| 20 | MCP entrypoint only (`createToolUsageRecorder`), AP, best effort [c] | MNT `wf metrics usage` only (`tooling/metrics/usage-metrics.ts:90`, its own path literal and parser) [c] | maintainer ← report |
| 21 | MCP tool shell (`wakeflow-public-mcp-tool.ts:129`), OBS (`wakeflow-hook-observer.ts:532`), both through `recordIncident` (`incident.ts:313`); PW [c] | MCP status `summarizeIncidents` for source `hook-observer` only (`workspace-observation.ts:676`); MNT counts them by file name (`usage-metrics.ts:92,109`) [c] | Controller ← `write-failures-<n>` + "the incident files … name the failing check" (`workspace-maintenance.md:182`) [t] |
| 22 | **3 code sites**, one lock `window-binding`: create in the store (`binding-store.ts:325` ← `endpoint/service.ts:1333`); replace AR (`endpoint/service.ts:1382`) and decommission DEL (`:1419`) inline in the capability; maintenance transport retirement DEL (`claude-code-window-transport-retirement.ts:363`) [c] | **5 readers, 4 rules**: MCP store inventory, closed Schema (`binding-store.ts:250` ← status `:546`, delivery, review, route); OBS/GRD/MCP caller resolver `sessionBoundWindowIds`, matches `handle.value` only (`wakeflow-hook-workspaces.ts:420-439`); SL checks kind, v1, programId, hostId, handle kind and value (`statusline.mjs:143-151`); HLP-T `boundSessionIds` checks handle kind only (`tmux.mjs:1564`) plus reads by window; HLP-D reads by window (`desktop.mjs:903`) [c] | Controller ← register/inspect/status; user ← status line label |
| 23 | MCP locator store (`wakeflow-window-locator-store.ts:271,314` ← `endpoint/service.ts:1172-1181`); maintenance retirement DEL (`…-retirement.ts:364`) [c] | MCP store (route → `hostAction.desktopSessionId`, `wakeflow-window-route.ts:180-197`); HLP-T by window + directory scan for `locator-live` (`tmux.mjs:830`); HLP-D (`desktop.mjs:428`) [c] | Controller ← permit `hostAction` [c]; `desktop-flow.md:67-69` says inspect never shows the id, find it with `list_sessions` [t] |
| 24 | MCP `publishWakeflowWindowRuntimeProjectionDocument` ← endpoint (`endpoint/projection.ts:34`), maintenance, retirement; fresh publication separately [c] | **freshness by bytes only** (`…-projection-inspection.ts:152` ← `workspace-observation.ts:1019`) → gate `window-runtime-projection` (`observation/decide.ts:869`) [c] | Controller ← gate + reconcile; nothing reads the content |
| 25 | MCP `writePodWorktreeReceipt` (`pod-worktree-receipts.ts:548` ← `endpoint/service.ts:1293`); retire (`:766-817` ← `pod/service.ts:584,637,652`) [c] | same module (`:616-736`) ← status `:783`, delivery `:331`, lifecycle `:702`, pod `:231`, route `:207` [c] | Controller ← tool results |
| 26 | MCP `work-claims.ts` take/release (`:372-452`) ← delivery, endpoint release-claim, lifecycle, review [c] | `inspectWorkClaim` (`:325`) ← status `:513`, verify, endpoint, lifecycle [c] | Controller ← status, inspect |
| 27 | MCP endpoint release-claim, CO before the claim is deleted (`endpoint/service.ts:1577-1590`) [c] | **none** [c] | – |
| 28 | MCP maintenance intent store, TX [c] | same store, gate residue [c] | Controller ← `maintenance-recovery-required` |
| 29 | kernel `materializeWorkspaceLocksRoot` (`workspace-locks.ts:83`) [c] | lock holders; residue scan of the pre-ADR-0033 files (`wakeflow-file-lock-residue.ts:37-53`) [c] | – |
| 30 | MCP `publishLedgerAuthorityRecord` (`ledger-record-publisher.ts:275`), TREE, lock `ledger-record` [c] | MCP `loadLedgerAuthorityRecord` (`ledger-authority-reader.ts:147`); AGT(product/test) open the documents from the reading list (`prompt.ts:350-361`) [c] | Design ← preview, `wakeflow_inspect_board`; product/test ← files |
| 31 | MCP `sealDemandArchive` (`archive.ts:389`), TREE [c] | **3 readers**: MCP `archive.ts`, strict (`findLatestDemandArchive:484`, `parseArchiveManifest:242`) for complete and continue; MCP `demand-archive-locator.ts`, structural (`summarize:110`, `locateLatestDemandArchive:523`, lenient `readDemandArchiveEvents:351`) for status, pages, interruption; MNT `demand-metrics.ts:102`, its own parser. `verify-report.json` has **no reader** [c] | Controller ← continue, status; user ← pages |
| 32 | MCP `refreshLedgerReadingPages` (`ledger-reading-pages.ts:518`) ← lifecycle (`lifecycle.ts:963`), maintenance (`maintain-workspace.ts:1618`) [c] | user; Controller names the page (`review-and-completion.md:326-333`) [t] | user ← README |
| 33 | AGT(Design) (`wakeflow-design/SKILL.md:73`) [t] | MCP `wakeflow_publish_requirement` reads the drafts, or inline documents for a quick Demand (`requirement/service.ts:347`) [c] | Design ← preview summary |
| 34 | AGT(Test), AGT(Controller) [t] | MCP `wakeflow_record_evidence` copies them into #13 [c] | – |
| 35 | HLP-T (`worktree.mjs:49,132`); Codex agent told to run `git worktree add` (`codex-agent-text-profile.ts:99`) [c] | git; pod receipts record the checkout [c] | – |

### 1c. Where the older inventories no longer match

| Source | What has drifted |
|---|---|
| `docs/reviews/2026-11-19-1.4.1-record-kind-table.md` | §2 lists locks L1-L12 (`operation-admission/`, `projector.lock`, `.registration.lock`, `maintenance.lock`, root `.wakeflow-*.lock`). ADR-0033 replaced them with 13 names under `runtime/locks/` (`workspace-locks.ts:32-55`); the old files are only residue now (`wakeflow-file-lock-residue.ts:37-53`) [c]. The hook path `<YYYYMMDD>/<2hex>/…` is now one day directory, since 1.4.3 (`hook-observation-directory.ts:15-18`) [c]. Its "档" column is a durability tier, not a data role: it puts pages, task packages, permit files and window projections under "authority", but their own modules call them derived [c]. It does not list the locks directory or the agent-written support files (#33-34). |
| `docs/reviews/2026-12-01-1.4.10-touchpoints.md` | §2.3/§3.4: "inspect takes no observation" and usage `role` null for the Controller. Batch 2 (`c9cb851b`) makes inspect accept a liveness observation and adds role + `pod` from the caller resolver (`wakeflow-tool-usage-record.ts:228-229`) [c]. §4 "claim-release: no reader" still holds [c]. |
| ADR-0034 | Row `role`: "the Controller and unrecognised processes do not carry it", and no `pod` member. Both are stale after batch 2. The only reader, `usage-metrics.ts`, does not read `pod` [c]. |
| ADR-0033 | Matches the code [c]. |
| `wakeflow-architecture-atlas/maps/` | Last commit 2026-10-06. `02-file-review-index.md:542,556` still names `operation-admission` and `maintenance.lock`. It has no helper observations, usage, incidents or locks directory [c]. |
| `2026-11-27-1.4.5-storage-plan.md` | Counts storage boilerplate in the code; it is not an inventory, so there is nothing to correct. |

## 2. Analyses

### A. More than one writer

| Kind | Writers | One function? |
|---|---|---|
| #22 bindings | store create · endpoint replace and decommission, written inline · claude-code retirement unlink | **No**: 3 sites in 3 modules (workspace, capabilities, hosts) under one lock [c] |
| #23 locators | locator store · claude-code retirement unlink | **No**: 2 sites [c] |
| #1 config | maintenance publish/retire · `wakeflow_pod` replace | one configuration module family (publication, replacement, retirement) under one lock [c] |
| #35 `.git/info/exclude` and worktrees | tmux helper code · Codex agent following text | **No**: code on one host, agent text on the other [c][i] |
| #6 settings files | maintenance · the user | mixed ownership by design [c] |
| #8 Demand root | append · publication · lifecycle retire/restore | one function per operation [c] |
| #21 incidents | MCP and OBS processes | one kernel function [c] |
| #19 helper files | two helpers | one shared fragment [c] |
| #12, #16, #17, #24, #25, #32 | 2-4 callers each | one publisher function or module each [c] |

### B. More than one reader with its own rules

| Data | Readers | Rule written twice or more | What keeps the copies in step |
|---|---|---|---|
| Hook records: what a record is | kernel full contract (`hook-observations.ts`) vs helper "JSON with a string `sessionId`" (`hook-records.mjs:63`) | admission | nothing [c] |
| Hook records: unreadable record | status counts it in `skipped` and goes on; endpoint and route fail with `observation-query-unavailable` (`endpoint/service.ts:493`, `wakeflow-window-route.ts:242`); helper refuses with `hook-observations-unavailable` | one bad file has three outcomes | nothing [c] |
| Landing (ADR-0027) | `findPromptLanding` (`prompt-digest.ts:92`): first match in the caller's order, one permit id, records the caller filtered by issue time · helper `landingRecord` (`hook-records.mjs:111`): latest by file name, any of several ids, whole retention | which record proves landing | a comment saying the server judges by the same rule; separate tests on each side, no shared vectors [c] |
| "Conversed" (W41) | `window-session-facts.ts:158` vs `tmux.mjs:2131` `sessionConversed` | any `user-prompt-submit` record within retention | nothing; `window-judgment.ts:34` relies on the helper's refusal [c] |
| Cleared successor (Y22) | `cleared-session-link.ts` vs `shared/cleared-session.mjs` | successor rule | shared vectors, `claude-code-cleared-session-rule.test.ts` [c] |
| Bindings: which window holds a session | store (closed Schema) · hook-workspaces (`handle.value`) · SL (6 checks) · HLP-T (handle kind) · HLP-D (by window id) | admission and match | SL path literal pinned (`claude-code-statusline-asset.test.ts:426`); the rule is not pinned [c] |
| Config essentials | validator · hook-workspaces · HLP · SL | windows, pods, ledger root | nothing. The write guard ignores a ledger root inside the workspace (`wakeflow-hook-write-guard.ts:198-204`); the helper accepts any ledger root (`workspace.mjs:172-178`) [c] |
| Managed write paths | write-guard table vs `CLAUDE_CODE_MANAGED_WRITE_DENY` | deny list | parity test (`wakeflow-hook-write-guard.ts:52-54`) [c] |
| Helper path literals | `shared/workspace.mjs:22-27` (hooks, bindings, locators, helper files) | layout | only `LOCATORS` is pinned to `layout.ts` (`claude-code-tmux-asset.test.ts:478-482`); the others are pinned to literals in tests [c] |
| Archive manifest and enumeration | `archive.ts:242` strict vs `demand-archive-locator.ts:110` structural; both enumerate with `^[0-9]{10}$` (`archive.ts:78`, `…-locator.ts:82`) | validity, listing | nothing [c] |
| Archived events | event store vs `readDemandArchiveEvents` (lenient) vs `demand-metrics.ts` | event shape | nothing [c] |
| Usage lines | writer vs `usage-metrics.ts` | line shape | inventory tests (`usage-metrics.ts:18`) [c] |
| Incident files | kernel vs `usage-metrics.ts` name pattern and literal | name, path | nothing [i] |
| Helper file names | helper writes `<stamp>-<kind>-<uuid>`; kernel accepts any `[0-9A-Za-z._-]` name by reference but a strict pattern for nudges (`helper-observation-file.ts:39,112`) | names | nothing [c] |
| Session prompts | `classifyTargetSessionPrompts`, shared by the review unit and `window-delivery-facts.ts` | – | one function [c] |

### C. Agents reading or writing files directly

| Party | File | What the text says | Does a tool give the same? |
|---|---|---|---|
| Product/Test | #11 task package JSON | reading item 1, the contract (`prompt.ts:368`; Target `SKILL.md:21-23`) [c][t] | **No** for these roles (product: import + status only, `wakeflow-role-tool-access.ts:27`). The Controller gets it from the review tool |
| Product/Test | #30 requirement documents in the ledger | reading items 2..n (`prompt.ts:350-361`) [c] | No |
| Product/Test | #8 Demand root directory | the last reading item (`prompt.ts:375`); no skill says what to read there [c][t] | status gives only the route. Probably there so evidence ids can be found [i] |
| Product/Test | #13 `payload/content` | hash the file to cite it (`wakeflow-target/SKILL.md:81-86`) [t] | **No**: the result lacks a per-file `{ref,digest}` |
| Test, Controller | #34 fixtures, harnesses, controller-checks | write, then record as evidence [t] | `wakeflow_record_evidence` copies them |
| Design | #33 drafts | write; preview reads them [t] | inline documents exist only for a quick Demand [c] |
| Controller (desktop) | #12 `promptRef` | "Read the prompt from the permit's `promptRef` file" (`desktop-flow.md:64`) [t] | **Yes**: `permit.prompt` inline [c] |
| Controller | #21 incident files | they name the failing check (`workspace-maintenance.md:182`) [t] | No: status gives only the count and time |
| Controller | product `REVIEW.md` | read it if present (`review-and-completion.md:25`) [t] | repo-owned |
| Controller | #19 helper files | pass the reference, never the content [t] | good pattern: content re-admitted by Schema |
| User | #16, #17, #32 pages | `README.md:67-72` [t] | `wakeflow_status`, through the Controller |
| Target | plugin files | "Do not read plugin files" (`wakeflow-target/SKILL.md:80`) [t] | – |

Data a party can get only from a file: the task package and requirement documents (product/test), the evidence
citation digest (product/test), incident detail (Controller), and the desktop session id once the permit is gone
from context (Controller; the text sends it to `list_sessions`).

### D. Kinds with no reader, or a test-only reader

| Kind | Finding |
|---|---|
| #27 forced-release receipts | written CO, never read [c] |
| #31 `verify-report.json` | written into every archive; its digest is in the manifest, and nothing reads or compares either [c] |
| #24 window runtime projection content | read only to compare bytes for freshness; the gate it feeds needs reconcile work [c] |
| MCP-tool incidents (#21) | no code reads their content; status reads only `hook-observer` ones [c] |
| #11 `TaskPackageProjectionStore.load` | called only by tests; the production reader is the agent [c] |
| #20 `pod` member | written since batch 2; its only reader ignores it [c] |
| #18 field `sessionTitle` | written, no reader in `src` [c] |
| #19 `resume`/`self` creation files | no consumer found [i] |

### E. The core

Authority, from which everything else could be rebuilt:

| Kind | One write path? | One read path? |
|---|---|---|
| #1 config | near: one module family, two capabilities, one lock | **no**: 5 readers, 4 rule sets |
| #8 Demand stream (active) | yes, one function per operation | yes: the event store |
| #31 archives (finished Demands) | yes | **no**: strict, structural and tooling readers, and two enumerations |
| #30 requirement records | yes | yes in code; agents read the member documents by design |
| #15 board claims | yes | yes |
| #22 bindings | **no** (3 sites) | **no** (5 readers) |
| #23 locators | **no** (2 sites) | **no** (3 readers) |
| #25 pod receipts | yes | yes (re-observable from git) [i] |

Next ring: cannot be rebuilt but is not authority. Evidence payloads #13 (bytes referenced by digest from events),
hook records #18, nudge records #19 (they flow into event data v2 `sessionPrompts` at import), forced-release
receipts #27, and the lossy-by-design incidents #21 and usage #20.
Rebuildable from the core plus the artifact: #2-7, #9, #11, #12, #16, #17, #24, #32.
Transient coordination: #10, #14, #26, #28, #29.

### F. Path consistency per party

| Party | Demand | Window | Workspace | Where two paths can disagree |
|---|---|---|---|---|
| Controller | `wakeflow_status{demandId}`, mutation `next`, review tool, `.wakeflow-active/index.md`, archive `attention` + page | status summary, inspect (`wakeflow_register_window_binding`), helper output and refusals, desktop `list_sessions`, permit `hostAction` | status, verify, maintain preview, incident files | ① `index.md` vs status: the page uses the same `deriveNextProjection` but observes with `hosts: []` and is refreshed silently, so it never shows window blockers and can be stale; status reports staleness only as a freshness gate [c][i]. ② inspect vs status: same judgment, but only inspect takes a liveness observation and delivery facts (`window-delivery-facts.ts` header: status does not read them) [c]. ③ status/inspect vs helper refusals: different hook parsers and landing/conversed copies (B) [c]. ④ desktop session id: permit `hostAction.desktopSessionId` (host text) vs "inspect never shows it, use `list_sessions`" (`desktop-flow.md:67-69`) [t]. ⑤ prompt inline vs `promptRef` [c] |
| Design | `wakeflow_inspect_board`, publish preview, status | – | status | board page #16 vs `inspect_board`: page rewritten by render, checked by status digest [c] |
| Product / Test | delivery prompt, task package file, ledger documents, Demand root directory, `wakeflow_status`, import result (callback permit) | write-guard denials | – | task package file (projection) vs the stream: CO from the event and never re-read in production, so a hand-edited file goes unnoticed until verify inventories the root [i] |
| User | `index.md`, `workspace-current-status.md`, `projections/<id>/*`, board `index.md`, `history.md`, archive pages, Controller's words | status line (model + window label from config + bindings) | – | pages vs status (as ①); review unit vs archive page: both use `demand-result-review-snapshot`, but the page's events come through the lenient archive reader [c][i] |
| Maintainer | usage JSONL, incident names, archive commits, config copy, `index.md` (lab) | – | – | each tool parses on its own (B) [c] |

## 3. Five places where "one writer, one reader, one path" is clearly not true

1. **Window bindings (#22).** 3 write sites; 5 readers with 4 admission rules; the caller resolver runs in the MCP
   process but uses the structural hook reader instead of the store.
   Options: (a) move replace and decommission into the binding-store module, and have the retirement call it;
   (b) write one predicate, "binding names this session", as a shared asset fragment used by both helpers and the
   status line, with a TS twin and shared vectors (the cleared-session precedent); (c) have the binding writer
   also write a small derived `sessionId → windowId` index that OBS, GRD, SL and the helpers read.
2. **Hook records read by two interpreters (#18).** Kernel plus `window-session-facts`/`findPromptLanding`
   vs `hook-records.mjs`: different admission, three policies for an unreadable file, landing picks first vs
   latest, "conversed" written twice.
   Options: (a) shared-vector tests for landing and conversed, as for Y22; (b) move both rules into a shared
   fragment with a TS twin; (c) let the helper take the server's verdict as an argument (from status or inspect
   output) instead of re-deriving it.
3. **Config read five ways (#1).** Validator, hook-workspaces, helper, status line, plus the caller resolver on
   the structural reader; the ledger-root rule differs.
   Options: (a) one dependency-free "config essentials" fragment for the helpers and the status line, with
   vectors against the validator; (b) have maintenance publish a minimal derived runtime summary (windows → role,
   label, pod; ledger root; repositories) for out-of-process readers; (c) at least route the in-process caller
   resolver through the validator.
4. **Archived Demands (#31).** Strict `archive.ts` vs structural `demand-archive-locator.ts` (two manifest
   parsers, two enumerations), a lenient event reader, a tooling parser, and an unread `verify-report.json`.
   Options: (a) one archive reader module (enumerate + schema-checked manifest) used by both; (b) read archived
   commits through the event store's commit parser; (c) drop `verify-report.json`, or read and compare it in
   verify.
5. **What product and test windows read (#11, #13, #8 in the prompt).** The contract is available only as a file
   whose TS reader is test-only. The evidence citation needs a hash the agent computes itself. The reading list
   ends with the raw Demand authority directory. The Controller gets the same prompt both inline and as a file,
   and two texts disagree on where the desktop session id comes from.
   Options: (a) have `wakeflow_record_evidence` return the exact `{ref, digest}` pair to cite; (b) drop the
   Demand root from the reading list, or name what to read there; (c) keep one prompt path (inline or file) and
   align `desktop-flow.md` with `hostAction.desktopSessionId`; (d) give product/test a read-only task-package
   view through `wakeflow_status`, or keep the file and stop calling the TS reader a store.

Runners-up: window-runtime projections exist only to be checked (#24); forced-release receipts and MCP-tool
incidents have no reader; locators are written in two places (#23).

## 4. What I could not determine without running anything

- Whether the helper and status/inspect ever disagree in practice on landing, conversed or ended. That needs real
  hook corpora, including malformed or older-version records.
- How often the silent page refresh fails and leaves `index.md` stale on a used workspace, and how long it stays
  stale.
- How large `observations/helper/` grows when no helper writes for a long time (pruning happens only on a helper
  write; Codex has no helper at all).
- Whether the lenient archive reader accepts or drops any event the event store would treat differently. Real
  archives need to be read with both.
- Whether Codex agents add the `.claude/worktrees/` exclude line at all, and whether Design drafts and Test
  fixtures pile up in used workspaces.
- Whether the observer's `handle.value`-only match ever routes a record to a workspace through a binding of
  another program or host. This needs bindings from several workspaces under one tree.
- Whether batch 2's inspect output now shows the desktop session id, which would make the `desktop-flow.md`
  sentence stale rather than conflicting. I did not render an inspect result.
- The uncommitted working-tree edits (`hook-observations.ts`, `tmux.mjs`, registration Schema, the new
  `tests/kernel/hook-observations-forward.test.ts`) may change rows #18-#19. I did not read them.
