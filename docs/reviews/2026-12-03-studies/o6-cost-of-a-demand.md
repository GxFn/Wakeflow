# O6 - What one Demand costs (context, calls, files, time) and where it could cost less

Read-only study of `dev/1.4.11` HEAD `857a9c9c` (committed artifact bytes) plus counts in the test workspaces WS9 (tmux,
1.4.6-1.4.10 records) and WS13 (1.4.9). Labels: **[C]** counted (files, records, bytes, timings I ran), **[S]** read from a
rendered schema or artifact file, **[G]** gate-log or `backbone-and-measurements.md` (section named), **[E]** estimated (method
stated). Tokens [E]: English text 4 B/token, JSON (schemas, results, digests) 3 B/token. Scripts: `studies/o6/`.

## 0. Headline

- A Controller ends a Demand holding **~45k tokens (quick), ~93k (two targets), ~117k (real environment with a test target)**
  on Claude Code with deferred tool loading [E]; Codex adds the whole catalogue (**108,923 B ≈ 36k tokens [S]**) to every window.
- The largest single items: the catalogue when not deferred; `windows-and-pods.md` (47.6 KB, plus 34.8 KB of desktop references
  on desktop) [S]; review inspections (12-25 KB each, 3 in the walk) [E]; the three Controller references read whole (104 KB) [S].
- Calls: a quick Demand needs **6-7 Wakeflow calls**; the test workspaces average **35 calls per Demand** because window
  registration is **49 % of all calls** (191 of 386 in WS9) [C]. Refusals: **0 in 413 recorded calls** [C].
- Hooks: every Claude event of every session with the plugin enabled starts a Node process that loads 64 modules (461 KB) and
  reads the 273 KB artifact manifest before it knows whether the session is Wakeflow's: **78-80 ms vs 37 ms bare Node** [C];
  a bound write adds 76-265 ms depending on the day's record count [G §13.284].
- The 32 min 17 s walk [G §13.338]: Wakeflow tool time was **25.7 s (1.3 %)** [C]; target models 38 %, Controller thinking and
  writing ~36 %, host API retries ~15 %, window ceremony 10 %.

## 1. Context cost per role

**1a. Always present in every window** (Claude Code; Codex differs where noted)

| Item | Bytes | Tokens | Source |
| --- | --- | --- | --- |
| Skill and command descriptions listed by the host (4 skills + 5 commands; Codex 4 skills ~2.3 KB) | 3,048 | ~0.8k | [S] frontmatter |
| MCP server instructions (pinned at <= 1,024 B) | ~600 | ~0.2k | [S] |
| Workspace `CLAUDE.md`/`AGENTS.md` (Design/Test surfaces load theirs plus the root one) | 1,747-2,166 each | ~0.5-1k | [C] WS9/WS13 |
| Tool catalogue: Codex always; Claude only if not deferred | 108,923 | ~36k | [S] |
| Tool catalogue: Claude with ToolSearch deferral (names until loaded) | ~1,500 | ~0.4k | [E] |

Hooks inject nothing (the observer never writes stdout). Deferral is a host setting, not Wakeflow's (this maintenance session
defers the Wakeflow tools; K4 assumes Claude defers); per role window on the user's hosts it is unverified (LIVE: `/context`).

**1b. Skill and references per role** (rendered Claude artifact [S]; Codex in brackets where different)

| Role | Loaded with the skill | Read on demand (when) |
| --- | --- | --- |
| Controller | `SKILL.md` 15,429 [13,370]; command 1.7-3.3 KB (`quick` 1,671, `next` 2,715, `init` 3,264) | `planning-and-delivery` 25,282 [25,071] (steps 6-8, quick); `review-and-completion` 30,812 (steps 10-12); `windows-and-pods` 47,571 [27,965] (windows, pods, update); `evidence` 7,999 (before evidence); `refusals` 19,919 (on refusal); `workspace-maintenance` 17,329; `first-run` 9,017 [7,801]; desktop only: `desktop-flow` 18,311 + `desktop-transport` 16,549 |
| Design | `SKILL.md` 8,706 | `requirement-package.md` 20,680 (before the first section) |
| Product | target `SKILL.md` 13,944 [12,422] | `craft.md` 11,404 (before changing code) |
| Test | target `SKILL.md` 13,944 + test `SKILL.md` 11,228 [9,917] | `test-execution.md` 13,084 |

**1c. Tool schemas** [S, from the compiled catalogue]: `maintain_workspace` 15,058 (4,819 B member descriptions),
`register_window_binding` 11,230, `import_target_result` 9,992, `record_test_review_decision` 9,655, `plan_target_task` 9,209,
`record_implementation_review_decision` 8,965, `record_evidence` 6,384, `publish_requirement` 6,154. Role subsets (F2 role table):
Controller 92.7 KB, Design 9.7, product and Test 17.9. Composition [C]: tool descriptions 13.9 KB, member descriptions 15.1,
`pattern` strings 10.7 (one id pattern 15 times = 1,320 B), `$ref` 12.1, `$schema`/`$id` 2.5. Every result goes out as `content`
text and as `structuredContent` with the same JSON (`wakeflow-public-mcp-tool.ts:205-216`); whether a host shows both: LIVE.

**1d. Typical results and messages** (what the model receives)

| Item | Size | Label |
| --- | --- | --- |
| `status` summary, idle/nominal windows / full with 8 windows | ~3-4 KB / ~9-10 KB | [E] schema shape; K5 measured full 9.1 KB, windows 7.1 KB (2026-10) |
| Review inspection, `detail: summary`: implementation / test | ~10-14 KB / ~20-28 KB | [E] stored result data 8,054 B median, 20,138 max, callback 2,834 [C] |
| `prepare_delivery` / quick apply (permit carries the prompt inline and as a file ref) | ~5-10 KB | [E]; prompt 3,510 median, 8,015 max [C] |
| Callback message landing in the Controller | 2,350 median, 2,729 max | [C] 39 permits |
| Delivery prompt landing in a target window | 3,510 median, 8,015 max | [C] 44 permits |
| Task package read by the target: implementation / test | 5,485 (max 10,205) / 12,734 | [C] |
| Requirement docs the windows read (`requirement.md` + `landing.md`) | 1.6 KB median; 19.8 KB real-env | [C] |
| Publish preview summary: echoes every section's text (<= 12,000 chars x <= 24) | ~package size, 2-20 KB | [S] schema; [E] size |
| Helper output per call (tmux observation JSON) | ~1.8 KB | [C] 118 files, 215 KB |
| Target report the target writes (in its import request) | 6,730 median, 18,814 max | [C] |
| Controller-written bytes per target | ~5,000 (quick 2,233) | [G] D6 |

**1e. Totals at the end of a Demand** (Claude Code tmux, deferred tools; KB / tokens) [E: 1a-1d summed per call sequence of §2]

| Demand | Controller | Design | Product (each) | Test |
| --- | --- | --- | --- | --- |
| Quick, one repository, window running | ~156 KB / ~45k | - | ~67 KB / ~19k | - |
| Two targets with review | ~314 KB / ~93k | ~65 KB / ~18k | ~67 KB / ~19k | - |
| Real environment with a test target | ~389 KB / ~117k | ~109 KB / ~32k | ~93 KB / ~26k | ~144 KB / ~42k |

Deltas: windows reference in a quick Demand +12k; catalogue not deferred: Controller +15-28k, other windows +30-33k; desktop
Controller +9k references plus each prompt re-typed into `send_message` (3.5-8 KB output per delivery); Codex: catalogue in every
window (+36k), Controller text -5k, no helper output. Re-read every model turn: ~15-20 Controller turns (quick) and ~50-60 (walk)
give **~0.5M and ~3-4M cached input tokens** per Demand for the Controller alone [E]. Dominant: catalogue (when loaded) > windows
reference > review inspections (60 KB in the walk) > the two step references (56 KB) > requirement docs in three windows.

## 2. Calls and questions

**2a. Minimum sequence if nothing goes wrong** (R = read-only, W = writes, H = host step outside Wakeflow)

| Demand | Role: calls | Wakeflow calls (R) | H | User asked |
| --- | --- | --- | --- | --- |
| Quick | Controller: status R, quick preview R, ask, quick apply W, deliver H, outcome W, [wake-up arm H], inspect R, (evidence W), accept+`thenComplete` W, [wake-up delete H]. Product: import W, callback H | 6-7 (3) + 1 | 2-4 | 1 |
| Two targets | Design: status, board, preview (x1-2), ask, apply. Controller: status, board package, create, plan x2, prepare x2, outcome x2, inspect x2, evidence x2, accept x2 (last `thenComplete`); per window not running: inspect R, launch H, register W | Design 4-5 (3-4); Controller 17 (5) + 0-6 window; products 1 each | 2-8 | 1-3 (confirm; claim choice; plan review if asked) |
| Real env + test | Controller: status, board, create, plan, prepare, outcome, inspect, evidence, accept+`thenPlan` (writes the test contract), prepare, outcome, inspect, test accept, complete. Test: status, evidence per step, import | Controller 14 (4); Test 7-9; product 1; Design 4-5 | 2-8 | 1 (+ window questions) |

**2b. Real numbers** [C, usage records; no identifiers]

| Source | Calls | Read-only | Refusals | Window registration | `status` |
| --- | --- | --- | --- | --- | --- |
| WS9, 3 days, 11 Demands (10 quick, 1 real-env) | 386 (35 per Demand) | 258 (67 %) | 0 | 191 (132 inspect, 51 relocate, 8 replace) | 68 (59 summary); 31 followed another status with only reads between |
| WS13, 1 day, 1 quick Demand | 27 | 18 | 0 | 3 | 11 |
| The walk (§13.338) | 45: Controller 29 (8 at init), Design 6, product 1, Test 9 | Controller 15 of 29 | 0 | 12 of the Controller's 29 | 4 |
| Formal workspace, first real Demand, 6 targets [G A3] | 59 (Controller 53, product 6) | - | 0 | - | - |

Quick Demands in WS9: 5-7 Demand-tagged calls, preview to archive median ~8 min [C]. One sample: the Demand took 6 calls in
299 s after the Controller had inspected windows one by one (12 inspects, 1 replace, status, verify: 145 s) [C]. The walk asked
the user 3 times [G §13.338]: two at `/wakeflow:init` about restoring windows, one Design confirmation.

## 3. What runs on every prompt and every stop

**3a. Registered hooks** [S `hooks/hooks.json`]: Claude: `SessionStart` (sync, 5 s), `UserPromptSubmit` (async), `PreToolUse`
on `Edit|Write|MultiEdit|NotebookEdit` = write guard (sync), `Notification` (async), `Stop` (sync, 5 s), `SessionEnd` (sync, 3 s).
Codex: `SessionStart`, `UserPromptSubmit` (async), `Stop`, `SessionEnd`; no write guard.

**3b. Work per observer invocation** (read: `wakeflow-hook-observer.ts`, `-hook-workspaces.ts`, `kernel/hook-observation*.ts`):
1. Node start, launcher, import of 64 modules (461 KB JS) plus `p-limit`, `canonicalize` [C closure count].
2. Read `artifact-manifest.json` (273,301 B Claude, 262,000 Codex), SHA-256 and `JSON.parse` - in `main()` before
   `runWakeflowHookObserver`, so also for sessions that belong to no workspace.
3. `realpath(cwd)`; `lstat .git` upwards until found (+ pointer read in a worktree).
4. Discovery: anchor and <= 8 ancestors: `lstat wakeflow.config.json`; every ancestor above the anchor is enumerated and each child
   directory gets an `lstat` of its config (<= 1,024 per directory). From a WS13 product checkout: 6 ancestors, 153 child
   directories, ~160 `lstat`, 6 enumerations; **16 candidate roots** hold a config (sibling test workspaces) [C].
5. Per candidate: `realpath`, bounded config read (open, fstat, read, lstat, close), `JSON.parse`, `realpath` of every declared
   repository and surface until one matches (all of them for a non-match).
6. Matching workspace: enumerate bindings, read every binding (5-8 files, ~5 syscalls each).
7. Not `session-start` and not bound: stop here. Otherwise write: two earlier-layout inspects, one read, directory materialise,
   atomic create with fsync; then prune: "newest other record" reads the hook root and **all of today's directory** (stable read
   = 2 enumerations + 2 `lstat` per entry), the prune visit reads both again. Path-level calls per write: 345 at 0 records
   today, 1,239 at 150, 6,339 at 1,000 [G §13.284].
8. tmux transport, bound session: `spawnSync tmux set-option` (one child process).
The write guard does 1, 3-6 and a second config read per matched workspace; no manifest.

**3c. Measured** [C, this machine, Node 24.22.3, median of 15, unbound random session, so nothing written]: bare `node -e ""`
37 ms; observer 78-80 ms (one series 108 ms inside the folder with 16 candidate roots); write guard 71-74 ms; status line
37 ms. A bound write adds 76-110 ms (0-150 records today) and 265 ms at 1,000 [G]: a bound `Stop` is ~150-200 ms of synchronous
wait at every turn end [E]. Per Demand 23-30 records are written (walk 30, WS9 quick 23, WS13 25) [C], plus one write-guard
run per edit in every window, plus every event of unrelated sessions on the machine.

**3d. Directories** [C]

| | WS9 | WS13 |
| --- | --- | --- |
| Hook records (30-day retention) | 1,056 files, 1.03 MB, 420 dirs (13 days + pre-1.4.3 shards) | 250 files, 244 KB, 176 dirs |
| Busiest day / sessions that day | 189 records / 34 | 46 / 6 |
| Records of one event type across retention | session-start 287, user-prompt-submit 213 | - |
| Helper observations (24 h; nudge 30 d) | 118 files, 215 KB | 5 files, 1.8 KB |
| Usage records | 2 files, 64 KB, 386 rows | 1 file, 4.3 KB |
| Bindings / locators / board states | 8 / 8 / 33 | 5 / 5 / 8 |
| Archives | 33, 3.6 MB; stream 9 commits / 53 KB median, 28 / 178 KB max | 6, 575 KB |
| Published helper parsed per helper call | `tmux.mjs` 150,049 B | `desktop.mjs` 82,760 B |

Largest directory a hook scans: today's hook directory (189 entries: 4 enumerations, ~760 `lstat` per write) and, in discovery,
the home directory (77 child directories). Growth: windows -> bindings read per event (linear, small); records today -> write
cost (~4 `lstat` per record of the day); neighbouring workspaces -> one config parse each; days of history -> nothing on the
write path, but the helpers read every record of the event they look for across all days (`shared/hook-records.mjs`
`hookNames`), and `waitForNewSessionStart` repeats that every 500 ms during `launch --wait 60`: ~287 record reads per poll in
WS9 [C+read]. Status line per refresh: config + every binding until a match; equal to bare Node today [C].

## 4. What status costs on a used workspace

| Scan (`observeWorkspace`) | Bound | WS9 | At 10x history [E] |
| --- | --- | --- | --- |
| Config snapshot (schema validation, placement `realpath`s) | fixed | - | same |
| Board: every requirement claim state + index digest | none (all-time requirements) | 33 files | 330 files |
| Active Demands: replay each active stream | Demand length | 0-1 x 9-28 commits | same |
| Claims, bindings, window projections | windows | 8 | same |
| **Hook records: every record in retention** (`scanHostHookObservations(root, host, {})`), session cap 16,384 then refuse | 30 days | 1,056 | ~10,500 |
| Host assets: hash `tmux.mjs`/`desktop.mjs`, status line, settings | fixed | 150 KB hashed | same |
| Repositories: HEAD, branches, worktrees per repository | branches | 5 repositories | same |
| Archives (only with worktree pods): <= 1,024 manifests, <= 64 snapshots | capped | not scanned | capped |
| Legacy residue: workspace, repository and surface roots | top level | 8 roots | same |

Measured [C]: `status` median 586 ms, max 1.8 s in WS9 (68 calls); 243 ms in WS13 (250 records, 2 repositories); `verify` 868
ms; `register_window_binding` 606 ms (its inspect also streams every record, `endpoint/service.ts:527`). §13.284 [G]: 540
records -> 8,278 fs calls, 259 ms (idle 1,408): ~12.7 calls, ~0.35 ms per record. At 10x records: **~130k fs calls, ~4 s per
status, ~8 s per verify, ~4 s per window inspect** [E, linear]. Registered B15 (ruling 2026-11-25: no per-session summary yet).

## 5. Wall time of the walk (WS9, 2026-12-02; offsets from the first call of the init) [C usage records]

| Phase | Time | Calls (tool ms) | Where it went |
| --- | --- | --- | --- |
| Init and windows | 0-222 s, then 162 s to Design | 8 (11.5 s) | maintain preview, status, 6 registrations; two user questions; Design launch |
| Design | 384-1103 s (719 s) | board, status, 2 previews, apply | 490 s reading and drafting ~20 KB to a **blocked** first preview; 188 s more to a ready summary (~11 min in); user confirms in 41 s |
| Claim and plan | 1224-1406 s (182 s) | status, board, create, plan | 70 s reading the package; 112 s writing the task package (model output) |
| Product window up, deliver | 1406-1522 s (116 s) | 3 registrations, prepare, outcome | helper launch/resume waits and registrations; send 19 s |
| Product works | 1522-2002 s (480 s) | import | target model, baseline runs |
| Review | 2002-2752 s (750 s) | inspect, evidence, accept+`thenPlan` | wake 27 s; Controller's own fixture runs 244 s; test contract written in the accept; ~5 min host API retries [G] |
| Test window up, deliver | 2752-2871 s (119 s) | 3 registrations, prepare, outcome | new session for Test, replace |
| Test works | 2871-3123 s (252 s) | status, 7 evidence (38 s), import | per-step evidence one call each |
| Test review, complete | 3123-3231 s (108 s) | 2 inspects, decision, complete | |

Claim to archive 1,937 s: target models 732 s (38 %); Controller thinking/writing ~700 s (36 %); host retries ~300 s (15 %);
window ceremony ~200 s (10 %); sends 35 s. Wakeflow's own tool time 25.7 s (Controller 15.0, Test 8.9, product 1.8) [C].
Waits that are Wakeflow's design: preview+apply for the package (one blocked preview cost 188 s), one user round trip (41 s),
the Controller's mandatory re-inspection before deciding (2 inspects for the test result), evidence one call per item.

## 6. The ten largest savings

Each: change; what it saves; risk; register. Builds on `s5-agent-text-pruning.md` (its in-file cuts and 4.1 are not repeated).

1. **Window sweeps become one read.** Status already builds each window's facts; let `status` (summary) carry the judgment and
   steps for each window it routes, inspect with an observation only the window the next step acts on, and align `SKILL.md`
   "start every turn here" with `next.md` (status only when woken, without an identifier, or refused). Saves 5-12 calls and
   model turns per Demand (WS9: 49 % of calls; walk: 12 of 29), 1-3 min, ~0.3-0.9M cached input tokens [E]. Risk: status grows
   ~0.5 KB per routed window; the 1.4.10 rule "judge with a fresh observation" stays for the window acted on. NEW (K21-adjacent).
2. **Catalogue per role and on a diet.** (a) Published input schemas without id/instant `pattern`s (10.7 KB, server still
   validates), `$schema`/`$id` (2.5 KB) and most member descriptions (15.1 KB): ~-25 KB = ~-8k tokens per window-turn wherever
   the catalogue is loaded. (b) Claude launches deny tools outside the F2 role table: -91 to -99 KB per non-Controller window when
   not deferred. Risk: malformed ids -> refusals (0 of 413 today); digest pin and `$id` test change; (b) needs a host check that
   a deny rule hides a tool (LIVE); Codex has no per-window channel. K3/K4.
3. **Windows reference only when needed.** s5 4.1 (split by transport) plus a reading-order rule: read it only when a judgment
   is not `nominal`, a pod opens or closes, or the plugin was updated. Saves 12k (tmux) / 21k (desktop) tokens per Demand with
   healthy windows [E]. Risk: as s5 4.1; a Controller that skips it when a window is in trouble. s5, NEW rule.
4. **Review inspection without repeats.** `ifUnitDigest` returns `unchanged` (~0.3 KB); the callback carries identifiers and
   `next`, not objective and reported summary (the unit has them). Saves 12-25 KB per repeated inspect, ~1.8 KB per callback; the
   walk ~30 KB = ~10k tokens [E]. Risk: none for decisions (`review-unit-stale` guards them). K5 remainder, NEW.
5. **References split by Demand shape.** Quick and implementation-only Demands read `planning-and-delivery` and
   `review-and-completion` whole (56 KB). Move test-contract writing, parking, escalation, continuation, cancellation,
   supplements and completion internals to one `tests-and-exceptions.md`. Saves ~25 KB = ~6k tokens per quick Demand [E]. Risk:
   a rule in the wrong file; honesty pins move. NEW.
6. **One prompt path, shorter prompts.** `permit.prompt` is inline in prepare/quick results although the tmux helper reads the
   file by ref; on desktop the Controller re-types it into `send_message`. Omit it where a ref path exists, and move identity and
   reading-order boilerplate into the skill/task package (target ~1 KB). Saves 3.5-8 KB of Controller input (tmux) or output
   (desktop, also 20-60 s of generation) per delivery and 2.5-7 KB in each target window [E]. Risk: landing is matched on the
   prompt text (shorter is safer); Codex needs inline. Data map §6 item 5c, K6.
7. **Evidence in one call.** `record_evidence` takes one selection; Test made 7 calls in 38 s, the walk 9 [C], each replaying
   the stream 6 times (open-items line 940). `selections[]` (<= 8) under one plan digest saves 6-8 calls/turns per test target,
   ~0.25-0.3M cached tokens and ~1 min [E]. Risk: one transaction for all items; privacy scan per file. NEW.
8. **Hook facts by closed day.** A rebuildable per-day digest (same facts builder, checked against the day directory's
   identity) lets `status` and window inspect read today raw and 29 small digests. Saves ~75 % of status fs calls now and ~95 %
   at 10x (586 ms -> ~150 ms; 4 s -> ~0.3 s) [E]. Risk: a cache that can go stale; reopens the 2026-11-25 ruling. B15.
9. **Cheap hooks.** Manifest read only after a workspace matched; non-`session-start` events resolved from a session ->
   workspace index written at binding (data map §6 item 1c), discovery as fallback; probe and prune by names only, prune once a
   day; helpers skip hook files older than the permit or launch by file-name timestamp. Saves ~40 ms per event in every Claude
   session with the plugin enabled (78 -> ~40 ms) [E], keeps a bound write near 50 ms at any volume (now 110-265 ms) [E from G],
   helper polls ~287 -> ~10 reads. Risk: stale index on replace/retire (fall back on miss); the newest-record clamp. B15, NEW.
10. **Blocked previews without the package echo.** A preview returns every section's text (<= 12,000 chars x <= 24) even when
    blocked; return blockers and missing sections only until it is ready. Saves one package per blocked preview (real-env
    ~20 KB = ~5k tokens) [E] and makes an early cheap check possible during Design's 8 minutes of drafting. Risk: Design fixes
    wording without the rendered view (it has its drafts). NEW.

Not measured (LIVE): `/context` per window on both hosts (deferral, real result sizes, `structuredContent` shown twice?); host
usage per Demand (cached input, output) to replace the [E] multipliers; status and hook timings on the formal workspace.
