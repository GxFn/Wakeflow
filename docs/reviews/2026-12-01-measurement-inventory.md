# Wakeflow measurements: what exists, what was promised, what could be computed

> 附录（英文工作笔记）：[references/backbone-and-measurements.md](../references/backbone-and-measurements.md) 的依据。一次只读调研的原样记录，行号是 `81878b4e` 的，不随代码更新；现行的清单与状态以那份常设文档为准。

Read-only study, 2026-12-01, tree at `81878b4e` on `dev/1.4.10` (batch 2 was committed while the study ran; the tree was clean at the end). Nothing was run except `git`, `grep` and `sed`.
Tags: **[C]** read in code, **[T]** read in text (docs, register, gate-log), **[I]** inferred.
Short names: GL = `docs/progress/consolidation-gate-log.md`; MT = `docs/references/maintainer-tools.md`; OI = `docs/references/open-items.md`; NVP = `docs/reviews/2026-11-30-next-versions-plan.md`; D148 / D1410 = the 1.4.8 and 1.4.10 designs; CS = `docs/reviews/2026-12-01-collaboration-study.md`; RC = `docs/references/retirement-conditions.md`.

## 0. Five facts that shape everything below

1. Only two sources hold numbers about real use. The first is the Demand event stream: an archive keeps it as `<ledger>/archives/<demand>/<rev>/payload/event-sourcing/commits/*.json` [C `tooling/metrics/demand-metrics.ts:101-116`]. The second is the usage records, one line per public call since 1.4.6, at `.wakeflow-local/runtime/hosts/<host>/observations/usage/calls-YYYY-MM.jsonl` [T MT §31]. Hook records are a third source (kept 30 days) that no tool aggregates [T OI B15, K21].
2. The two sources can be joined only by Demand id. Usage lines carry no target, result or stream revision [T MT §31 "读数时注意"; C `usage-metrics.ts:429-462`].
3. Archives are read two ways:
   - Loosely, as JSON: `demand-metrics.ts` in tooling, `demand-archive-measures.ts` and `demand-archive-timeline.ts` in src [C].
   - Through the strict audit, `DemandEventSourcingRepository.auditTargetResultHistoryOfCommits` (`src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts:428`). The judgment, the questions and the archive page use this one [C].

   Tooling cannot import `src/`: `tooling/tsconfig.json` sets rootDir `.` and includes only tooling files [C]. A tooling command that needs runtime functions has to load compiled modules from an artifact copy, the way `tooling/lab/synthetic-host.ts:21` does [C]. The judgment and snapshot modules are in `plugins/*/lib/governance/...` [C].
4. Real-use data on the new line is a single Demand (2026-11-30, formal workspace, desktop) [T NVP §1]. Every other value comes from tmux or desktop live rounds in disposable workspaces, or from the lab.
5. "Publish to archive" on the scoreboard is measured from the Demand stream's first event (`publication.demand-published`, which the claim creates) to the terminal event. It does not start at the board publication [C `demand-metrics.ts:264-288`; I from `demand-aggregate-state-wire.ts:1145`].

## 1. Measurements that exist today

| # | Number or fact → question | Data and function | Last recorded value (where, date) | Limits | Tag |
|---|---|---|---|---|---|
| E1 | Board counts (pending / parked / claimed / withdrawn / archived) → what is on the requirement board | `wakeflow_status` `board.counts` (status result schema) | Live only, no series | Snapshot | C |
| E2 | Workspace verify gates → is the workspace consistent | `src/capabilities/observation/decide.ts` gates: board-consistency :683, demand-root-audit :716, evidence-integrity :718, work-claims :767, host-hook-channel :830, window-runtime-projection :869, pod-execution-location :910, host-settings-assets :1058, active-projection :1081 | "verify 16/16" GL §13.329, §13.331, §13.333 (2026-12-01) | Pass/fail, not quantities. host-hook-channel adds `write-failures-<n>` for information only (OI G8) | C, T |
| E3 | Demand verify gates, including requirement-coverage → may this Demand complete | `src/governance/demand/demand-verify-gates.ts:283`; `readDemandAcceptanceCoverage` | Per call | Coverage counts references by accepted targets, not conclusions (CS §2.3, D148 §1.2) | C, T |
| E4 | Per-criterion conclusion, basis and grounds; 7 "attention" contradiction kinds; `acceptsBeforeJudgmentFacts`; `answersRecorded` → does the record tell the truth about verification | `judgeDemand` (`src/governance/observation/demand-judgment.ts:929`) over `demandJudgmentRecordsOf` (`demand-judgment-records.ts:565`). Feeds the accept return `acceptance`, the completion `attention` (≤24 lines) and archive page v3 | Lab `judgment` scenario checks the text verbatim (MT §5). Live: one tmux Demand with no contradictions (GL §13.329) | Never aggregated across Demands. Pre-1.4.8 accepts print "not recorded" | C, T |
| E5 | Archive page "measures": steps (event commits), result imports, authored bytes total and per target, review-seconds median → ceremony and review cost | `measureDemandArchiveEvents` (`src/governance/demand/demand-archive-measures.ts:146`) | Rendered into every archive page | Read calls leave no commits, so they are invisible here | C |
| E6 | Per-target timeline, plus the last delivery's delivery→result and result→decision seconds | `demandArchiveTimelineOf` (`demand-archive-timeline.ts:235`) | Page only | Only the last delivery gets durations | C |
| E7 | Questions put to the user, their answers and the wait (escalation: exact; park: upper bound); open questions on the progress page | `demandUserQuestionsOf` / `openUserQuestionsOf` (`demand-user-questions.ts:185,204`) | GL §13.329: one park, wait "≤3 min (upper bound)" | Blocked decisions written before 1.4.8 cannot be classified | C, T |
| E8 | Prompts outside the delivery (between landing and import) vs. instructions the target declared → interventions | Result `sessionPrompts` (H13), judgment kind `outside-prompts-undeclared`, page section "interventions" | Per page | Window starts at the current outcome's landing record (OI K14) | C, T |
| E9 | Accepted but unmerged branches | status `unmergedAccepted` | Live | Recognises only branch-head equality or a deleted branch. Merge commits and squashes stay listed (CS §10.1) | T |
| E10 | Thresholds: landing silence, rearm limit, claim generations, rework escalation, hook retention | status `policy` | Constants | Thresholds, not observations | C |
| E11 | Usage line per call: tool, op pairs, ok/status/code/reason, ms, at, role, version, demand; since 1.4.10 batch 2 also the caller's role and pod placement | `src/entrypoints/wakeflow-tool-usage-record.ts:95` (op table), `:213,228-229` (caller) | Write median 0.24 ms (GL §13.321, 2026-11-29) | Best effort; `dropped` is counted per process (OI K22). `usage-metrics.ts` does not read `pod` yet (`:429-462`) | C, T |
| E12 | `wf metrics archive`: events by type, targets, deliveries, decisions by kind, evidence count, Controller-authored bytes, target-work seconds, review seconds | `measureArchivedDemand` (`demand-metrics.ts:208`) | GL §13.271 (2026-11-19, tmux): Controller calls 15→12 on the normal path, 7 for quick; ~5,000 B per target (goal 3,500), quick 2,233 B; review 257 s → 82–176 s. GL §13.285: 22 test archives, 18% of decisions were reworks | Delivery paragraphs and the choice of evidence are not counted (~20%) (MT §28) | C, T |
| E13 | `wf metrics transcript`: tool calls in a host JSONL | `measureSessionTranscript` (`demand-metrics.ts:342`) | GL §13.271. Superseded by usage records; GL §13.322 found the old script double-counted parallel calls | Needs a private host transcript | C, T |
| E14 | `wf metrics usage`: 14 rows (Demands, calls per Demand, sent back, time, waiting/stops/gap kinds, call duration p50/p90/p99, not-ok, after-refusal, recovery, never-called, where calls go, by role, requirement phase, quality), per-Demand table, `--scoreboard`, `--timeline` | `measureUsage` (`tooling/metrics/usage-metrics.ts`); `readArchives` :588, `stopsOf` :787, `qualityOf` :741 | **Real Demand 2026-11-30** (NVP §1, GL §13.324): 59 calls (Controller 53, product 6), 0 refusals, 47.9 s tool time; requirement phase ~20 min with 6 Design calls; stops 2 = 15 min 51 s; first-pass 3/6; review median 5 min 42 s; publish→archive 1 h 29 min; target work median 5 min 03 s, max 22 min; no gap ≥1 h. **Live rounds:** 1.4.6 quick 7 min 44 s, 6 calls (§13.322); 1.4.7 105 calls, 0 refusals (§13.325); 1.4.8 32 calls, quick 9 min 08 s, park→resume 3 min 06 s (§13.329) | No target or result ids. Stops count escalations only. Requirement runs mix when several Design windows work at once. On Codex every role is recorded as Controller. Fact 5 above | C, T |
| E15 | Quality guardrail (row 14): `verified-bug` continuations plus `bug` requirements, over completed Demands in the window → did savings turn into later defects | `qualityOf` (`usage-metrics.ts:741`) | Lab: 0 per experiment (smoke, MT §31). Real use: never read | Counts only defects that come back through Wakeflow | C, T |
| E16 | `wf metrics storage`: file-system calls per tool call | `tooling/metrics/storage-metrics.ts` | §13.277 (2026-11-23): idle status 4,850→1,408; status with a Demand 7,079→2,339; cancel 37,560→11,802. §13.280: 1,434 calls / 741 path checks / 299 ms. Used workspace (B15, §13.284): status 18,360→8,278 calls, 525→259 ms; verify 32,082→13,702 | Server process only; disposable copy; the first call carries startup cost (MT §29) | C, T |
| E17 | Append latency and replay cost (ad hoc profiling, no command) | Session scripts | K19 / §13.318: one append 100–120 ms → 50–60 ms on a 35-commit stream. K20: `record_evidence` replays the stream 6×, 0.6 s of 1.45 s | Only `record_evidence` was profiled end to end | T |
| E18 | Hook-record census: prompts and compactions per session (ad hoc) | Counting script (K21) | 13 test workspaces, 2,082 records, 365 sessions: Controller has 195 of 291 prompts and 3 of 4 compactions | No tool; formal workspace not measured | T |
| E19 | Legacy 0.9.x use (one-off research) | `.build/research` scripts, not committed | Day summary §3.2: 38 Demands, median 6.6 h, 79% in gaps ≥1 h, 99% serial dispatch, 79.5% first pass | Not reproducible from the repo | T |
| E20 | Full-gate receipt: tests, files, duration, input digest | `tooling/verification/verify.ts`, `gate:sandbox` | §13.332: 2,393/2,393, 446 files, 7 min 03 s, Node 26.13.1, 8 workers, on `10cd2a53` | Local; the remote run is separate | T |
| E21 | Test duration table | `timings export/apply` → `tooling/testing/test-durations.json` | measuredAt 2026-12-02 (UTC), 446 files, from `10cd2a53` | Scheduling hints only | C |
| E22 | Test levels and budgets, flaky triage, impact tier | `test-levels.ts`, `flaky.ts`, `impact report` | Run ad hoc; no recorded series | Advice, not a gate | C, T |
| E23 | Handoff checklist (11 items) | `tooling/handoff/handoff.ts` | 11/11 (§13.332, §13.333) | `remote-gate` and `dependency-audit` say "not checked" when unreadable | C, T |
| E24 | Budgets pinned by tests | `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts:176-183`: 108,465 B of 108,544 B (79 B headroom, 1.4.10 b2). `tests/artifacts/agent-text-honesty.test.ts:78,523`: reference ≤450 lines, skill 12.5 KiB, rendered SKILL ≤2,300 words / 15 KiB | In the gate | — | C |
| E25 | Counts that may only go down: host-knowledge inventory, complexity allowlist; module and dependency counts | `tests/tooling/architecture/*`, `check:architecture` (MT §30) | In the gate | — | T |
| E26 | Lab and smoke: 5 experiments; after each, the usage file is readable, nothing dropped, new members read back | `tooling/lab/*`, `workflow-matrix.manual.ts` | 5/5 on both artifacts (§13.331) | Synthetic hooks; native acceptance stays unverified | T |
| E27 | Remote gate (`verify.yml`), `ci export` | gh / `export-ci.ts` | 1.4.8 green on main `96c7b8dd`; 1.4.9 on main `8d2f36f7` was queued, then running, at §13.333 | — | T |
| E28 | `doctor workspace` / `collect`: gate verdicts, window runtime identity gaps, hook channel counts | `tooling/diagnostics` | Nothing recorded in recent sections | Fresh observer process only | T |
| E29 | Fault suites, atlas drift | `fault-suites.ts`, `atlas drift` | Ad hoc | — | T |

## 2. What documents said should be measured or observed, or list as unknown

Status words: **NS** not started; **ME** method exists, never run on real use; **BO** being observed; **OC** observed, conclusion recorded; **DR** dropped.

| # | What, and the decision it informs | Tool | Status | Needs | Source |
|---|---|---|---|---|---|
| P1 | The four numbers per real Demand → is the flow efficient | E14 scoreboard | BO since 2026-11-30; values go to NVP §5 and the gate-log; n = 1 | Real Demands in the formal workspace | NVP §5 [T] |
| P2 | Fifth number: the same class of question asked a second time (goal 0) → do instruction-file precedents work | None. NVP says "count by hand from the decisions"; E7 lists questions per archive | NS: no real Demand since 1.4.8 | A cross-archive reader of E7 plus human classification | NVP §5, OI K24 [T] |
| P3 | Quality guardrail → are savings paid for in later defects | E15 | ME | Real completed Demands on ≥1.4.8, over time | OI K28 [T] |
| P4 | Does the 1.4.7 baseline remove stops; put the up-front baseline round back if stops come from late, unmeasurable baselines | E14 stops plus reading decisions | ME (the real Demand predates 1.4.7) | A real cross-repo Demand | NVP §4 batch 2, OI K23 [T] |
| P5 | Build "check results as evidence" (1.4.11, "decide by the numbers"); review was ≈1/3 of lead time | E14, E12 | BO, n = 1 | Real Demands | NVP §2, §4 [T] |
| P6 | The never-called list decides which tools and operations to delete | E14 row 10 | ME, no value recorded | Weeks of real use | NVP §3.8; MT §31 [T] |
| P7 | 1.4.8: on the next two real Demands, do the closing report and archive page show the four untruths truthfully | E4 + reading | NS | Real Demands | D148 §8 [T] |
| P8 | Merge the escalate and park paths "after two real Demands show they confuse" | E7 + reading | NS | Real Demands | D148 §3, §12.8 [T] |
| P9 | Add a gate if "accepted, not met, no grounds" recurs; make the 1.4.8 members required | E4 per archive; no cross-archive count (candidate e) | ME per archive, never aggregated | Archive aggregator | D148 §10; CS §6.2 [T] |
| P10 | Usage track: first-pass, rework and intervention rates, calls per Demand "after four weeks" | E14 | BO since the 1.4.6 deployment; n = 1 | Time | highlight plan, track D [T] |
| P11 | Real-model evals (~12 Controller tasks ×3: completion, calls, refusals, blind retries, overreach; A/B on refusal text) → retire the text rows of RC | None; `evaluation-cases.md` has 7 cases | NS; deferred until after the all-roles real Demand | New tool, model budget | highlight plan C; RC rows 11–12; CS §10.2 [T] |
| P12 | Does a host-native cross-session message leave a `UserPromptSubmit` record → can the transport layer be replaced | None | NS ("still do it") | A host session | highlight plan, last section [T] |
| P13 | Seeded power-loss model; independent ledger verifier | — | DR (shelved until real need) | — | highlight plan, last section; NVP §7 [T] |
| P14 | Scope and drift signals (out-of-scope paths, patch size, anchors without evidence, out-of-band prompts) | Partly: E4 covers outside prompts, unobserved commits, truncated paths | Partly done; the scope part moved to 1.4.11 "repository state at handoff" | New observation | highlight plan E; CS §5.6 [T] |
| P15 | One real Alembic Demand that uses every role → seams; first real use of the test half and pods | E12, E14 | NS (after 1.4.10) | Owner picks the topic | NVP §7.2 step 3 [T] |
| P16 | Stop line: each fault-table row has a path the Controller walks alone, walked once | Live rounds | BO. 2026-12-01: 16 walked / 6 with a path not walked / 7 with no path / 1 only with authorisation / 7 not counted by nature / 1 needs nothing; desktop 6 rows out of reach; Codex 0 | tmux and desktop rounds, fault injection | CS §7 [T] |
| P17 | 1.4.10 acceptance: 12 rows across tmux and desktop | Live round (batch 6) | NS (batches 1–2 committed) | tmux round; desktop after fast-forward with the owner present; fault injection for the orphan claim | D1410 §7 [T] |
| P18 | 1.4.10 not yet measured: does the one-shot wake-up fire (tmux, desktop); desktop "cleared while holding work" and "server disconnected"; the old session's end reason when `/resume` replaces the bound session | None | NS. Wake-up is "measure first, build only if it works" | Host sessions | D1410 §8, §9.5/9.7 [T] |
| P19 | Build the target-side Stop hook only after the first case of "target ended its turn without importing" | None (candidate f) | Watched, no detector | Hook records plus archives | D1410 §3 [T] |
| P20 | Retirement table, 12 rows, "how to check" at every version close | Manual reading of release notes | BO. First walk §13.331 (host 2.1.239–2.1.334): no condition met; hints on `nudge` (host retries cut replies, 2.1.321/331) and on the stale-window row (runtime tool definitions, 2.1.267/268). The `nudge` row's "3 months without `-nudge-` records" has no tool; text rows wait on P11 | Each version close | RC; GL §13.331 [T] |
| P21 | Evaluation cases | `evaluation-cases.md` | Collection only (7 rows) | P11's tool | [T] |
| P22 | Desktop live round and desktop `/clear` (X37) | — | OC §13.333: desktop id kept, inner session id changes, same host pid | — | GL §13.326–333 [T] |
| P23 | Codex real session, including which Node it runs on (E6) | — | NS; planned before 1.5.0 | A Codex app session | GL §13.326–332; OI E6 [T] |
| P24 | A real-environment test Demand (test steps on a live host) | Lab dual-product only | NS | A real Demand with the Test window | GL §13.329–330 [T] |
| P25 | A long-lived session still holding 1.4.7 tool definitions passes the new members | — | Not observed | Live round across an update | GL §13.327 [T] |
| P26 | Closing report with contradictions read out verbatim | Lab `judgment` | Not walked live | Round with a planted contradiction | GL §13.329 [T] |
| P27 | Orphan-claim route; refusal of a cleared window that shows liveness; refusal past 2 h while the window is alive | Capability tests | Not walked; orphan claim → 1.4.10 acceptance by fault injection | Fault injection | GL §13.331 [T] |
| P28 | H15 in a real session (two targets, one parked) | — | Not walked | A two-target Demand | GL §13.331 [T] |
| P29 | Desktop pod; desktop real-environment test; the Controller restoring an archived session itself | — | Not walked | Desktop round | GL §13.333 [T] |
| P30 | Desktop: sending into an input-box draft; an in-session `/resume` | — | NS. Sending to an archived session was observed refused (§13.333) | Desktop session | CS §9 [T] |
| P31 | tmux: a callback pasted into a busy Controller pane — is landing written at paste or at dequeue | — | NS | tmux round | CS §9 [T] |
| P32 | After an update, does a running session use the old or the new hook observer | — | NS (release notes say nothing, §13.331) | Update across a live session | CS §9; OI B15 [T] |
| P33 | The server process recognises its host process | — | OC D1410 §8: parent pid equals the hook's host pid, tmux and desktop | — | [T] |
| P34 | Model and permission mode survive a resume without parameters | — | OC §13.331, D1410 §8: kept, mid-session changes too; effort is not kept | — | [T] |
| P35 | tmux in-place restart replaces `/mcp` reconnect (R28) | — | OC §13.331: Controller restarted the pane itself; the restarted process runs a server from the plugin dir (checked from outside); connection not provable from inside | — | [T] |
| P36 | Desktop MCP cwd after app takeover (premise of the role gate); auto-load of the workspace instruction file with `--add-dir`; does Codex narrow anything | — | NS | Host sessions | study-roles §8 [T] |
| P37 | R10, R25 age-only release, R32, R33, R34 mid-delivery: inferred from code only | — | NS. R32 → Y26 in 1.4.10; R33 → 1.4.11 | Live or fault runs | study-faults §3 [T] |
| P38 | K18: Controller-authored bytes at or below 3,500 per target | E12 | OC §13.271 / §13.285: not met (~5,000); field reduction designed | — | [T] |
| P39 | K20: replay cost of the other append tools | Ad hoc profiling | NS ("only `record_evidence` measured") | Profiler on a disposable workspace | [T] |
| P40 | K19: append latency on an idle machine, streams over 36 commits | Ad hoc | Not measured | — | [T] |
| P41 | K21: compactions and prompts in the formal workspace | E18 (ad hoc) | NS | Owner's leave to read that workspace's hook records | [T] |
| P42 | K22 ⑥: real call volume | E14 | OC once (2026-11-30) | — | [T] |
| P43 | B15: growth of hook-scan cost; hook write cost against records per day | E16 | OC §13.284; the residual stays open ("when volume grows") | Used workspace | [T] |
| P44 | E6 Codex app on its bundled Node; G8 host shows observer stderr at exit 0; X28 launch model across desktop takeover; X33 cause of a detached HEAD | — | Unverified, all four (X28 not triggered at §13.250; H17 now makes the model a user choice) | Host sessions | OI [T] |
| P45 | Z10: live paths never triggered: Test delivery, target-mode rearm, indeterminate / `landing-silence-exceeded`, cancel, detach | — | Partly. Since walked: `nudge` (returned not-needed, §13.325), park (§13.329), `failed-before-send` on desktop (§13.333) | Live rounds | OI Z10 [T] |

## 3. Candidates computable from data already on disk

All five can run on a copy of a ledger's `archives/` without touching a live workspace. They use read-only functions and change nothing [C for the functions named; I for the assembly].

**(a) Next adherence.** Pieces that exist:
- `DemandEventSourcingRepository.auditTargetResultHistoryOfCommits(commits)` is static and pure (`repository.ts:428`). `applyDemandEventStreamCommit` (`demand-event-stream-commit.ts:323`) folds one commit at a time.
- `buildDemandResultReviewSnapshotFromHistory` (`demand-result-review-snapshot.ts:452`).
- `buildDemandControllerRoute(loaded, snapshot)` (`demand-controller-route.ts:635`) and `deriveNextProjection` (`next-projection.ts:300`) are pure. `NEXT_FRONTIER_TABLE` (`next-projection.ts:58`) maps each frontier to its tool.

Missing:
1. History cut at commit k. The pattern exists: the judgment's `cut` by `streamRevision` (`demand-judgment-records.ts:365-370`).
2. An archive-mode root authority. The route reads `identity.demandType`, `authority.testingDecision`, `admittedAuthority.resolvedAuthority` and `aggregate`. `loadDemandEventSourcingRootAuthority` (`root-authority.ts:466`) needs a live-root inventory and a `LedgerAuthorityStore`. The payload holds `identity.json` and `authority.json` (`demand-event-sourcing-paths.ts:22-23`), and the ledger record sits in the same ledger [I].
3. A map from event type to frontier kind (planned → task-planning, prepared → delivery-planning, outcome → host-effect-execution, result → result-import, decided → result-review/blocked, rearmed → rearm), plus a rule for commits that answer no frontier (evidence, cancel, continue, escalation answer).
4. Comparison against the route's whole frontier set, not only `next` (since H15, `next` skips parked targets).

Cannot see: status-only routes (windows, claims, maintenance), reads, and what the Controller was actually shown. Cost: one audit plus filtering, small for streams of about 35 commits [I from K19/K20].

**(b) Reworks and attempts per target.** The loose events suffice:
- `demandArchiveTimelineOf` already groups each target's rows: result number, decisions, rearms (`demand-archive-timeline.ts:235`).
- `measureArchivedDemand` counts decisions per Demand.
- The usage report gives the sent-back share and first-pass count.

Missing: the per-target distribution (results, reworks, rearms, delivery generations, rework-brake hits) and an aggregate across archives. About 50 lines in `demand-metrics.ts` [I].

**(c) Human wait, and time per phase.** What exists:
- Escalation waits (exact) and park waits (upper bound): `demandUserQuestionsOf`, which needs the strict history.
- Usage `stopsOf`: escalations only, on the record clock.

Missing:
- An aggregate across archives.
- Per-target phase dwell. Timeline rows (`recordedAt` per step) give step-to-step dwell; folding `state.targetTasks[].phase` per commit gives exact phases.
- planned→prepared and prepared→outcome (the Controller's host-effect time) are measured nowhere today.

The requirement confirmation and the plan review are not in the Demand stream; the requirement phase comes from usage row 13 only.

**(d) The same frontier repeating with no new evidence.** Needs (a)'s per-commit route. Then flag a target whose frontier recurs (for example result-review → rework → result-review) with no `evidence.managed-evidence-recorded` in between and the same reported commit ids.
- An event-only approximation works without (a): repeated `blocked` on the same result, rework loops, rearms without a landing.
- Existing pieces: the rework brake (threshold in status `policy`) and the judgment's `earlierCheck`.
- The "Controller polls status without progress" half lives only in usage records (status calls between mutations per Demand). `--timeline` shows it; nothing counts it.

**(e) Accepts that went against the target's own per-anchor status.** `judgeDemand` already returns, per unit:
- the target's own conclusion (`own.conclusion`) next to the combined conclusion;
- `accepted-not-met` (by target, Controller or test step) and `accepted-unchecked` (`not-run` / `no-result`), suppressed when grounds are named;
- `acceptsBeforeJudgmentFacts`.

`readArchivedDemandJudgment` (`archived-demand-observation.ts:128`) runs it read-only on a ledger root. Missing: a command that counts across archives. It has to load the compiled modules from an artifact copy (fact 3). "Own vs. accepted" also works for pre-1.4.8 accepts as long as the report is version 2 (`anchorStatus` is null for report version 1) [C `demand-judgment.ts:56`].

Further candidates:
- **(f)** Target turn ended without an import (the D1410 §3 watch): hook stop records of the bound target after landing vs. import time. Needs the workspace hook directory (30 days), so not archive-only.
- **(g)** Landing quality: share of deliveries whose first outcome was `accepted` rather than `indeterminate` / `rejected-before-send`, rearms per delivery, `result.callback-reissued`. Archive-only; no tool.
- **(h)** Dispatch parallelism (the legacy "99% serial"): overlapping outcome→result intervals across targets. Archive-only. NVP §1's "1 parallel group" was counted by reading.
- **(i)** Compactions and prompts per window (K21) from hook records. Workspace-only.
- **(j)** Pod placement in usage lines: recorded since 1.4.10 b2, no reader.

## 4. Catalog (merges 1–3), ordered by backbone step

Status as in §2, plus **CAND** for a candidate not built, and **LIVE** for a value computed on each read with no series kept.

| Step | Measurement | Question | Data | Method | Status | Last value (where) |
|---|---|---|---|---|---|---|
| requirement | Requirement phase time and preview count | How long from the first Design call to publish | usage (design role) | usage row 13 | BO n = 1 | ~20 min, 6 calls (NVP §1) |
| requirement | Board counts | What is waiting | board | status E1 | LIVE | — |
| requirement | Same question asked twice (5th number) | Do precedents work | archive questions + instruction file | by hand | NS | — |
| claim | Claim→archive ("publish to archive") | Lead time | archive first and terminal events | scoreboard, usage row 4 | BO n = 1 | 1 h 29 min (NVP §5) |
| claim | Demands open / completed / cancelled / quick | Volume | active root, archives, usage | usage row 1 | ME | — |
| plan | Targets and work types per Demand | Size | archive | E12, usage row 1 | BO | 6 targets (NVP §1) |
| plan | Controller-authored bytes | Ceremony | task packages + decisions | E12, E5 | OC | ~5,000 B/target, quick 2,233 B, goal 3,500 (§13.271) |
| plan | Dispatch parallelism | Parallel or serial | archive intervals | candidate h | CAND | 1 group (NVP §1, by reading) |
| deliver | Calls per Demand (Controller vs. windows), read-only share | Friction | usage | row 2 | BO n = 1 | 59 (53 / 6) (NVP §1) |
| deliver | Call duration p50 / p90 / p99 | Tool cost | usage | row 6 | BO | 47.9 s total (NVP §1) |
| deliver | Refusals, success after refusal | Friction | usage | rows 7–8 | BO | 0 (real Demand; §13.325, §13.329) |
| deliver | Controller's host-effect time (prepared→outcome) | Who holds the delivery | archive | candidate c | CAND | — |
| land | Landing disposition, rearms, callback reissues | Did messages land | archive outcome events; usage row 9 | page timeline, candidate g | partly LIVE / CAND | — |
| land | Next adherence | Does the Controller follow the route | archive replay | candidate a | CAND | — |
| result | Target work time | How long targets work | archive outcome→result | E12, E6, usage row 4 | BO n = 1 | median 5 min 03 s, max 22 min |
| result | Undeclared outside prompts | Interventions | `sessionPrompts` | E4, E8 | LIVE per Demand | — |
| result | Turn ended without import | Stalled target | hook + archive | candidate f | CAND | never seen (D1410 §3) |
| review | First-pass accepted targets | Quality of first results | archive first decision | scoreboard | BO n = 1 | 3/6 |
| review | Sent-back share; reworks / attempts per target | Rework | archive decisions | usage row 3; candidate b | BO / CAND | 0 reworks (real); 18% in 22 test archives (§13.285) |
| review | Review time | Review cost | archive result→decision | E12, E5, scoreboard | BO n = 1 | median 5 min 42 s; tmux 82–176 s (§13.271) |
| review | Stops for the user (escalations) | Interruptions | usage | scoreboard | BO n = 1 | 2, 15 min 51 s (§13.324) |
| review | Questions parked for the user; results parked as blocked; wait per question | Interruptions by park | usage + archive | usage row 5, E7, candidate c | ME | one park ≤3 min (§13.329, tmux) |
| review | Per-criterion conclusion, basis, grounds; contradictions | Truth of verification | archive history | E4 | LIVE per Demand; never aggregated | no contradictions (§13.329) |
| review | Accepts against the target's own status | Overrides | archive history | candidate e | CAND | — |
| review | Same frontier, no new evidence | Loops | archive replay; usage polling | candidate d | CAND | — |
| review | Check results as evidence | Does a re-run add anything | — | 1.4.11 | NS | review ≈1/3 of lead (NVP §2) |
| archive | Page measures (steps, imports, bytes, review median) | Ceremony per Demand | archive | E5 | LIVE per page | — |
| archive | Requirement coverage | Every criterion referenced | coverage | E3 | LIVE | counts references, not conclusions |
| archive | Quality guardrail | Defects after acceptance | usage | E15 | ME | lab 0 |
| archive | Unmerged accepted branches | Merged or not | branch heads | E9 | LIVE | — |
| windows | Window runtime facts (stale, cleared, model and permission side by side), verify gates | Is each window on its identity | hook records, bindings | status, E2 | LIVE | verify 16/16 (§13.333) |
| windows | Stop line (fault rows walked) | Can the Controller recover alone | live rounds | CS §7 table | BO | 16 / 6 / 7 / 1 / 7 / 1 (2026-12-01) |
| windows | 1.4.10 acceptance rows; wake-up; desktop cleared-with-work and disconnect | Does the new judgment hold | live rounds, fault injection | D1410 §7–8 | NS | — |
| windows | Compactions and prompts per window | Rotation signal | hook records | E18, candidate i | ad hoc | Controller 195/291 prompts (K21, test workspaces) |
| windows | Caller role and pod in usage | Who called | usage | E11 (no reader) | recorded, unread | — |
| windows | Retirement conditions | Can a patch go | release notes | RC walk | BO | none met (§13.331) |
| storage / recovery | FS calls per tool call | Read and write cost | disposable copy | E16 | OC | idle status 1,408 (§13.277); used workspace 8,278 (§13.284) |
| storage / recovery | Append latency; replay cost | Write path cost | profiling | E17 | OC partly | 50–60 ms (§13.318); 6 replays (K20) |
| storage / recovery | Recover calls, idempotent replays, blocked previews, incidents | How often recovery runs | usage + incidents dir | usage row 9, `sources.incidents` | ME | — |
| storage / recovery | Usage write cost | Overhead of recording | timing | E11 | OC | 0.24 ms median (§13.321) |
| maintainer | Full gate tests and duration | Is the tree green | receipt | E20 | per stage | 2,393/2,393, 7 min 03 s (§13.332) |
| maintainer | Duration table; levels; flaky; impact tier | Scheduling and cleanup | receipts, static facts | E21, E22 | ad hoc | 446 files (2026-12-02) |
| maintainer | Handoff, remote gate | Ready to hand over | git, gh, npm | E23, E27 | per stage | 11/11; 1.4.9 remote pending (§13.333) |
| maintainer | Catalog and text budgets; only-decreasing counts | Growth control | tests | E24, E25 | in gate | 108,465 / 108,544 B |
| maintainer | Lab and smoke experiments | Do the artifacts run end to end (synthetic) | lab | E26 | per stage | 5/5 (§13.331) |
