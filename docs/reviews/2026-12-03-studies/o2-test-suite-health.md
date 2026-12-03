# O2 — The test suite as a system (committed state `857a9c9c`, `dev/1.4.11`)

Read-only, nothing run. Timings: committed `tooling/testing/test-durations.json` (461 files, 8 workers, `eb6a2e4e`, §13.336); levels
by re-implementing `tooling/testing/test-levels.ts:106-124`. READ = seen in the file; INFERRED = simulated, counted or reasoned.
Uncommitted working-tree changes (cleared/switched-window rule, new `tests/support/claude-hook-observer.ts`) not reviewed.
**Read:** whole: `tooling/testing/{run-typescript-tests,impacted-tests,test-levels,fault-suites}.ts`, `tests/support/{prepared-workspace,
load-sensitive}.ts`, `tests/kernel/hook-observations.fixture.ts`, the testing standard; partly: `change-impact.ts`, ~300 of the chain's
7,600 lines, headers of ~45 test files, bodies of ~20 (endpoint/delivery services, review and delivery fixtures, cleared-session
fixture, capture, requirement-board, schema-id-patterns); regex scans over all 608 committed files in `tests/`; gate-log §13.293,
.295, .313, .315, .320, .330, .336 plus keyword scans; register D5, D9, D13, B9, J5.

## 1. Where the time goes

**By level** (INFERRED by the `test-levels` rules; 473 files, 2,431 `test(` calls, 12 files untimed, 2,764 s summed CPU):

| Level | Files | Tests | CPU s | Share | Note |
|---|---|---|---|---|---|
| 0 pure | 116 | 579 | 7 | 0.2% | |
| 1 component | 126 | 702 | 309 | 11% | `demand-controller-route.test.ts` 41 s, over its 20 s budget |
| 2 capability | 149 | 728 | 1,864 | 67% | ~6-7 s per test case |
| 3 public tool | 23 | 128 | 254 | 9% | chain 153 s + entrypoints 101 s |
| 4 tooling | 46 | 191 | 295 | 11% | maintainer tools, development-only |
| 5 artifact | 13 | 103 | 36 | 1% | |

**By directory** (summed): capabilities 1,649 s (demand 617, result-review 297, workspace 246, observation 214, evidence 92, endpoint
87) · tooling 295 (capture 93, metrics 46, diagnostics 36, live 32, lab 30) · governance 231 · scenarios 153 · hosts 140 · entrypoints
101 · workspace 72 · kernel 38 · application 24 · foundation 22 · others 64. **The 15 demand lifecycle crash/journal/order files take
495 s for 44 tests (18% of all CPU).**

**The 30 slowest** (s CPU, tests; reason READ from header/body unless marked):

| s | t | File (under `tests/`) | What makes it slow |
|---|---|---|---|
| 153 | 32 sc | scenarios/…-claude-code-desktop | 32 scenarios in order on one workspace, all via MCP, hooks via the real observer (chain.ts:815-841) |
| 86 | 13 | tooling/capture/capture | each test makes a git repo and runs real Node children; one spawns 2 CLIs (148-160) |
| 86 | 3 | capabilities/demand/lifecycle-crash-recovery.load | real MCP SIGKILLed at 32 persistence points (gate-log 7307), copy + recover + verify each |
| 78 | 29 | capabilities/observation/service | 108 tool runs, 30 verify calls |
| 77 | 12 | capabilities/observation/demand-recovery | each builds an accepted Demand through services, then interrupts it |
| 66 | 11 | capabilities/demand/service | 41 tool runs, 12 fixture builds |
| 63 | 9 | result-review/service-implementation-review-and-inspection | plan → deliver → import per test |
| 62 | 10 | demand/interrupted-signpost | interrupted state per test, then the heal |
| 60 | 9 | result-review/service-import-and-callback | 12 fixture builds |
| 58/50/46 | 2/1/1 | demand/lifecycle-journal-damage-{continue,cancel,complete} | 6 stop points × (unreadable, deleted) + full damage list, snapshot restores |
| 54 | 6 | demand/lifecycle-journal-replay | real interrupted states × journal variants |
| 54 | 35 | hosts/claude-code/claude-code-tmux-asset | real helper script vs fake tmux/claude/git/ps; waits 100/500 ms (2978, 3308); 2 tagged tests pull all 35 into the 2-worker lane |
| 53 | 1 | capabilities/evidence/evidence-crash-recovery.load | 14 kill points (gate-log 6966-6979) |
| 45 | 7 | workspace/maintain-workspace-reconcile-repair | 34 tool runs, git |
| 43 | 1 | tooling/metrics/archive-metrics.load | lab experiment on the committed artifact |
| 43 | 4 | result-review/service-test-review | implementation accept + test plan + test delivery per test (10.7 s/test) |
| 41 | 10 | governance/controller/demand-controller-route | 11 service-built workspaces (level 2 work filed as level 1) |
| 38 | 13 | capabilities/evidence/service | git, 14 fixture builds |
| 36 | 4 | demand/lifecycle-apply-under-lock | two applies raced via a `link` interception |
| 36 | 15 | workspace/maintenance/wakeflow-maintenance-execution-transaction | git, step-by-step transaction |
| 32 | 3 | tooling/live/live | real subprocesses |
| 30 | 3 | kernel/hook-observations.load | 16,385-entry scan, 8,000-record prune (79, 128) |
| 30 | 8 | tooling/lab/lab | real MCP stdio children; tagged via `workflow-matrix.fixture.ts` |
| 27 | 4 | endpoint/inspect-judgment | worktree pod with real git |
| 27 | 4 | demand/terminal-root-removal-order | recorded rename/unlink/sync order over full applies |
| 27 | 13 | endpoint/service | 65 tool runs; tagged test = two fresh initializations |
| 26 | 5 | workspace/reconfigure-add-repository | real git, verify |
| 26 | 4 | observation/status-window-judgment | worktree pod fixture |

Common cause of the capability rows (INFERRED from fixtures): baselines are cached only up to "target planned"
(`tests/governance/delivery/delivery-workspace.fixture.ts:317-324`). A delivered, reported or accepted target is rebuilt per test
through the services: `createAcceptedDemandCompletionWorkspaceFixture` 17 calls, the review-decision fixture 25, `deliverFixtureTarget` 20.

**What bounds the wall** (READ `run-typescript-tests.ts:302-344`; INFERRED by LPT simulation, 519 s vs 9:13 measured): the isolated
lane runs first (18 files, 398 s CPU, 2 workers ≈ **203 s**). The normal lane waits for it (`after: "isolated"`; 442 files, 2,213 s,
7 workers ≈ **316 s**). The chain (153 s, 1 worker) runs beside the isolated lane and is **not** on the critical path. For ~200 s only 3
of 8 workers are busy; the lifecycle sweep (86), tmux-asset (54), evidence sweep (53) and archive-metrics (43) set that phase.

**Cut or move without losing a check** (INFERRED, simulated wall from 519 s): the three SIGKILL sweeps to a `wf fault crash` suite
(tier 0 still selects them by import) give −160 s CPU, wall 438 s. Maintainer-tool tests (capture, contracts, live, lab, diagnostics
×2, archive-metrics.load) to a `tooling` suite give −234 s, wall 456 s. **Both: 376 s (−28%).** Split mixed files per standard §3:
tmux-asset 2/35 tagged, desktop-asset 4/21, endpoint/service 1/13, delivery/service 1/11, kernel-file-lock 3/10 (READ); that moves
~60 s CPU off the 2-worker lane. Cache reported/accepted baselines with `createPreparedWorkspaceStore` (`materializeInto` layers):
~−150 s CPU, still real writers.

## 2. What the tests actually prove

| `src/` | Through real writers/readers | Hand-built inputs |
|---|---|---|
| foundation (75 files, 22 s) | real fs on disposable roots; crash semantics with real fsync and child processes (`tests/support/sync-crash-process.ts`) | — |
| contracts, configuration | schema shapes read from `src/contracts/schemas`; config parse | configs written by hand (legitimate: users write them) |
| kernel (38 s) | hook writer/reader, layout, locks | the writer accepts `turn-complete` (`src/kernel/hook-observations.ts:106`), which the only producer never emits (`src/entrypoints/wakeflow-hook-observer.ts:149-155`) |
| governance (231 s) | stores and services; events through the real repository; golden replay is real history of old writers | route matrix is pure over phase tables (fine) |
| workspace (72 s) | maintenance transactions, binding store, managed-text digests | — |
| application (24 s) | — | cleared/switched-window facts from in-memory vectors (F2) |
| capabilities (1,649 s) | all 21 tools via `X_TOOL.run` (88 files, 797 calls) on prepared workspaces | host-side inputs: hook records (F1), helper observation files (F3), `{}` residues (F4) |
| hosts (140 s) | helper scripts run for real against fake CLIs | locator/binding/hook JSON written by hand (register D5); helper output reaches a tool only via schema validation (`claude-code-tmux-asset.test.ts:545-549, 1741-1747`) |
| entrypoints (101 s) | in-memory MCP; observer driven with host-shaped stdin (`wakeflow-hook-observer.test.ts`) | — |
| scenarios (153 s) | everything public; real observer; real git worktrees | Claude desktop only |

**Hand-built fixture families that write persisted records directly** (READ unless marked):
- **F1 Hook records via the kernel writer** `writeHostHookObservation`, skipping the observer's event map, payload parsing, prompt
  unwrap and field degradation: **26 files, 121 call sites**, against 2 files / 5 sites that use `runWakeflowHookObserver` (chain and
  observer test). Builders: `governance/delivery/delivery-workspace.fixture.ts:171,240,434`;
  `governance/review/controller-implementation-review-decision-service.fixture.ts:247-260`;
  `capabilities/observation/window-judgment-workspace.fixture.ts:158`; inline in `status-cleared-window.test.ts:130-198`,
  `status-switched-window.test.ts:75-190`, `delivery/switched-window-other-paths.test.ts:53-70`, `delivery/host-assets.test.ts`,
  `endpoint/desktop-liveness.test.ts`. Rules resting on them: delivery landing (prompt digest and permit ids), accept's completion
  evidence (`src/capabilities/result-review/decide.ts:265-286`), callback landing, registration precondition, the cleared-session link
  (`src/application/observation/cleared-session-link.ts`), `window-session-switched` refusal and route, desktop decommission
  verification, status window judgment. The Codex-hosted builders match the observer only because Codex's `unwrapPrompt` is the
  identity (`src/hosts/codex/codex-hook-observation.ts:10`) and Codex windows start at the project root (INFERRED).
- **F2 In-memory record vectors**: `tests/application/observation/cleared-session.fixture.ts` (`CLEARED_SESSION_CASES`) feeds both the
  status rule and the helper fragment (`tests/hosts/claude-code/claude-code-cleared-session-rule.test.ts`). The vectors are invented;
  none is a recorded host sequence.
- **F3 Helper observation files**: `capabilities/endpoint/service.test.ts:1080-1094` (`observationFile`, "same shape as the
  helper's write") and inline `tmux-panes`/`desktop-sessions` observations (`endpoint/decide.test.ts`, `desktop-liveness.test.ts`).
  Rules: by-reference admission, machine-verified decommission, desktop liveness.
- **F4 Residues no writer produces**: `{}` written to `transactions/publication.json` and `managed-evidence-publication.json`
  (`demand/interrupted-signpost.test.ts:244-288`, `observation/demand-recovery.test.ts:202-255`). Rules: status/verify signposts
  and the `recovery-required` routing.
- Lower risk: F5 claim states via the store writer, bypassing publication (`governance/ledger/requirement-board.test.ts`, 33 sites);
  F6 old-format journals by design (`capabilities/demand/lifecycle-journal.fixture.ts`); F7 hand-written archives in
  `tooling/metrics/usage-metrics.test.ts` (its header says so, and real archives are read in `archive-metrics.load`).

**The three riskiest (next-dead-rule candidates).** (1) F1 with Claude-only fields: `startSource`/`endReason`/`hostProcessId`
pairings in the status-cleared/switched tests. This is where the brief's dead rule sits, and the working tree is changing it now.
(2) `delivery/switched-window-other-paths.test.ts:53-70` writes **Codex** session starts with `startSource: "resume"` and one shared
`hostProcessId`, Claude semantics on a Codex record. Whether Codex ever sends that is LIVE. (3) F3: helper and tool are joined only by
schema, never by running one into the other. Already dead and pinned: `result-review/service-implementation-review-and-inspection.test.ts:871`
accepts on a hand-written `turn-complete` record. That vocabulary was kept on purpose (gate-log line 2908, register J5); the branch and
the test can go at the next event-schema version.

**Reached by no test** (INFERRED by scripted token search; a test asserting only the `code` would not show):
- Tools: none. All 21 are reached; `wakeflow_quick_demand` only via MCP (`entrypoints/wakeflow-public-mcp-quick-demand.test.ts`, chain:6822).
- Refusal reasons: **74 of 253** (code, slice, reason) entries in `refusals.md` appear in no test file. User-path ones: endpoint
  `not-found/binding-absent` (`endpoint/service.ts:1514,1563,1604`); delivery `callback-phase` (1940), `outcome-missing` (2041),
  `rework-phase` (504) with `rerun-phase`/`remediation-phase`, `target-work-type` (597), `task-package-missing` (371);
  `capacity-exceeded/prompt-capacity` (`delivery/prompt.ts:528`, `result-review/prompt.ts:192`); result-review
  `controller-authority` (1647), `work-type`, `delivery-host`, `outcome-missing` (610); requirement `design-surface-root`,
  `record-conflict`, `not-found/package-document`; workspace `recovery-required/terminal-closure` (`maintain-workspace.ts:554`);
  demand `concurrency-conflict/archive-raced` (`archive.ts:466`). The rest are drift, vanished-file or schema defensives.
- Routes (`NEXT_FRONTIER_TABLE`, `src/kernel/next-projection.ts:59-178`, 49 keys): **named by no test**: `demand-creation-apply`,
  `demand-complete-apply`, `demand-cancel-apply`, `demand-continuation-apply`, the preview `next` of four lifecycle tools
  (`demand/service.ts:593`, `lifecycle.ts:1624,2254`). Only pure tests name `test-host-effect-execution`, `test-host-effect-rearm`,
  `test-target-result-import`, `workspace-maintenance-blocked` and `requirement-authoring`. Phase `test-host-effect-indeterminate`
  (`delivery/service.ts:1629`, `result-review/service.ts:413`) appears in no test; the implementation twin is covered in 4 files
  plus the chain.

## 3. Redundancy

- **R1 One interrupted state, four checks** (READ headers): `observation/demand-recovery` (77 s), `demand/interrupted-signpost`
  (62 s), `lifecycle-journal-damage-*` (154 s) and `lifecycle-crash-recovery.load` (86 s) each build "terminal event committed,
  journal gone", "root retired" and "continuation appended", then assert status names the recover, one recover reaches the terminal
  state, and verify passes. The sweep is the only one of the four that uses real writers: it kills the process at every persistence
  point and deletes the journal. Total 378 s.
- **R2 Drift checks run twice in every gate**: `tests/codegen/schema-types.test.ts:157` = `schema:check`; `helper-assets.test.ts:38` =
  `helpers:check`; `refusal-reference.test.ts:34` = `refusals:check` (standard §1 lists the steps too). Costs ~8 s; keep the test
  copies, because only they are visible at tier 0.
- **R3 Maintenance recovery at three levels**: reconcile-repair 45 s, maintenance-crash-recovery 21 s, execution-transaction 36 s,
  gate-residue 12 s, demand-runtime-recovery 17 s. **R4 Two >16k-entry trees**: `kernel/hook-observations.load.test.ts:79` and
  `capabilities/delivery/service.test.ts:963-975`. (Not redundant: `entrypoints/wakeflow-public-mcp-lifecycle.test.ts`, the only Codex E2E.)
- **Pins and what they caught** (gate-log lines): `tools/list` exact digest and the per-host role lists served as invariance proof
  through −22k lines of refactor (7211, 7265, 7372, 7391); the 106 KiB catalog budget fired at tier 0 once (7593). Byte pins and golden
  replay held unchanged across the canonicalize upgrade, which was their purpose (7392). Managed-text digests guard the upgrade
  lock-out (4597). Agent-text phrase pins fire on intended rewrites and get edited (6006, 6466, 7538); I found no record of one
  catching a wrong sentence. Registries that restate code (legacy error families, host-knowledge counts, open-object count in
  generated types, the hook inventory shape, the downgrade registry, the complexity allowlist) caused most first-gate reds (5521, 5923,
  6343, 7017). Genuine regressions the full gate caught: 7295 (B21 changed a public recover answer), 3076 (a `schemaVersion` literal
  in two light readers), 2317 (a cross-domain fixture consumer).

## 4. Selection at tier 0

The `mention` edges in `tooling/testing/impacted-tests.ts:67-114` are substring matches.

| Test reading the repo by path | Reads | Selected on change? |
|---|---|---|
| `tests/contracts/wakeflow-request-schema-id-patterns.test.ts:29` | every schema, via `"src/contracts/schemas"` | **no**: the mention needs a trailing `/` (NEW, same class as §13.330) |
| `tests/codegen/refusal-reference.test.ts:35` | scans all of `src/` | **no**: no edge, and `change-impact.ts:163-181` never recommends `refusals:check`; nor does `wf handoff` (NEW) |
| `tests/entrypoints/wakeflow-public-tool-descriptions.test.ts:351-352` | root `README.md`, `README.zh-CN.md` | **no**. A post-gate docs edit gets tier 0 only (CLAUDE.md), so this pin goes unchecked (NEW) |
| `tooling/metrics/archive-metrics.load`, `tooling/lab/lab`, `tooling/diagnostics/*`, `tooling/mcp/call` | built `plugins/` runtime | **no**: `plugins/` paths are not seeds, and the tier-1 smoke covers lab but not metrics or diagnostics (class of §13.313) (NEW) |
| golden-replay readers (4 files under `governance/`) | `.commit` corpus | no (not `.ts`/`.json`); corpus is append-only, low risk |
| `codegen/schema-types.test.ts:14` | schemas, generated | no; `schema:check` at tier 1 duplicates it |
| 11 `src/` inventories, `biome.json` allowlist, agent-text, assets, schema member lists | — | yes (edges added after §13.295, §13.330) |

**Reds that green tier 0s missed.** §13.295 (gate-log 7015-7019): two path-read inventories not selected, 2,007/2,009.
§13.330 (7509-7511): a schema member list read by path, 2,375/2,376. §13.320 (7379-7382): remote red on another Node minor (`fs.cp`
directory modes in a fixture), green locally. §13.313 (7277-7280): a break only the rebuild + smoke saw (lab read artifact files by
name). Each fix added one edge or rule; the substring mechanism leaves the four NEW holes above.

## 5. Flakiness and determinism (READ unless marked)

- No network ports anywhere (`createServer` is the MCP factory). Git is isolated per child (`run-typescript-tests.ts:414-425`).
- Real-process timing outside the isolated lane: `tooling/capture/capture.test.ts:226` gives a Node child 1,000 ms to exit with code 7;
  under load a slow start turns it into a timeout (exit 2 ≠ 1) and the budget case loses `capture-output-budget` (INFERRED, NEW);
  `capture.test.ts:148-160` races two CLI processes; `tooling/build-lock.test.ts:81-104` and `tooling/verification/verify.test.ts:387-397`
  sleep 100-300 ms. None is tagged.
- Vacuous under load: `governance/ledger/requirement-board.test.ts:173` waits 80 ms, then asserts nothing happened (INFERRED).
- Sweeps are robust (kills placed by counting parent-directory syncs, fingerprint before and after). Temp roots: 152 untagged test
  files call `mkdtempSync(os.tmpdir())` directly; only 46 use `disposableRoot`, which standard §4 requires. Order: the chain by design;
  `cleared-session.fixture.ts` numbers record ids with a module counter. Node: local gates only on 26.13.1; the 24.22.3 floor runs only
  remotely (`verify.yml:46`), and §13.320 shows such splits happen.
- Growth ceiling: the runner refuses more than 512 test files (`run-typescript-tests.ts:36`). HEAD has 473 (383 at 1.4.4, 461 at 1.4.10).

## 6. Proposal

**Delete** (INFERRED savings):
1. `wf capture` tests: 863 lines (capture.test 287, fixture 440, contracts 136), 93 s CPU. The tool shows no use in the gate-log after
   §13.161 apart from a schema follow-up (6302). Delete the tool with its tests, or ask the owner.
2. R1 duplicates where the sweep covers the row: the per-step "journal deleted" loop in `lifecycle-journal-damage-*` (keep the full
   damage list at one point), and the hand-written-`{}` rows of `observation/demand-recovery.test.ts` (keep maintenance-busy,
   foreign-journal and stale-page rows). About −100 s CPU and ~300 lines.
3. The `turn-complete` test case (`service-implementation-review-and-inspection.test.ts:871-877`, `decide.test.ts:144-160`), with
   the branch at the next event-schema version.
4. Move live, diagnostics, lab and archive-metrics.load (1,515 lines, 140 s) to a `wf fault tooling` suite, and optionally the three
   sweeps to `wf fault crash`. Wall −63 s and −81 s; both together 519 → 376 s simulated.

**Rewrite through real writers first:** (1) route all F1 writes through `runWakeflowHookObserver` with host-shaped payloads,
injected clock and ppid (pattern: the chain's `observeHostHook`, chain.ts:815-841). Start with status-cleared/switched-window,
switched-window-other-paths, host-assets and desktop-liveness, then the review and delivery fixtures. (2) Replace the F2 vectors with
host payload sequences recorded in a live round and played through the observer, as golden replay did for events. (3) Make F3 files
by running the helper against the fake CLI inside the tool test. (4) Take F4 states from the injected-failure seam or the sweep
barrier, never `{}`. (5) Cache delivered/reported/accepted baselines (speed, same writers).

**Add (the five most valuable):**
1. *Hook producibility contract*, per host: drive the observer with every host event shape, collect the (event, field) combinations
   it emits, and assert every combination the consumer rules read is in that set. It fails today on `turn-complete` and flags Codex
   `resume`.
2. *Selection completeness*: every test that reads a repository path at run time is covered by a resource edge. Today it would fail on
   the four holes in §4; it would have prevented §13.295 and §13.330. Better still, read through a `tests/support` helper whose literal
   argument the selector parses.
3. *Helper → tool join*, tmux and desktop: the published helper (fake CLI) writes register/decommission observations, which go
   unchanged into `wakeflow_register_window_binding` and come out machine-verified (closes the D5 residue).
4. *Test-delivery indeterminate path* at capability level: `test-host-effect-indeterminate` → `next` = `test-target-result-import`
   → import accepted. Assert the preview `next` of create/complete/cancel/continue in the same batch.
5. *User-path refusal table* at the public-tool level: code + reason + `next` for `binding-absent`, `callback-phase`,
   `outcome-missing`, the three `*-phase` reasons, `target-work-type`, `prompt-capacity` and `controller-authority`.

**Measure every tier-2 gate (one gate-log line from the receipt):** wall and per-lane wall (isolated / normal / chain); CPU per
level; files and tests against the 512 cap; files over budget and mixed load-sensitive files (`test-levels.ts:200-219` already
computes both, but nothing reads them). Add "only decreases" inventories in the style of `host-knowledge-inventory`: kernel-writer
hook writes in tests (121), hand-written residues, refusal reasons with no test (74), frontiers with no capability/public test (9).
Classify each red gate as selection miss, restated pin, or genuine regression. Register D13 deleted the crash-sweep category in 1.4.2;
two members came back within two versions (§13.293, §13.315), and both found real dead ends on first run. Make such re-entries a
counted decision, not drift.

**Doc drift:** `docs/standards/testing-standard.md:15-24` shows 317 files / 1,527 tests; `chain.ts:113` says 26 scenarios (catalog: 32).
