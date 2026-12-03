# Documentation system audit (committed state, `dev/1.4.11` at `857a9c9c`, 2026-12-03)
Method: read-only, committed bytes only (the register and the 1.4.11 plan read through `git show HEAD:`). The register
(1,446 lines, 610 KB) was read in full in six parts; the references, ADRs and instruction files each once; every verdict
checked against the code it names. I re-checked four claims myself (Y27, G3, the scenario verify numbers, L11): all held.
[I] marks an inference. `oi:N` is a line of the committed `docs/references/open-items.md`.

## 0. Summary
- Register: 383 problem entries plus 16 rulings (Q1-Q16, all ruled). 243 closed, 124 open or partial, 16 host constraints.
  Of the 124 open: 75 hold as written or in their remainder, 25 describe the code wrongly, 24 are closed in fact (about
  10 more in part), 9 duplicate or sit inside another entry, 27 point at a slot that is gone (groups overlap). 12 closed
  entries carry a closing note the code contradicts; 35 entries and 2 section headers have conflicting status markers.
- The open list at the top (`oi:9-71`) says "本节随每一批更新" but stops at 1.4.5: it names 7 closed entries as open and
  leaves out about 45 open ones.
- False statements: 34 in the references (maintainer-tools 13, scenario-acceptance 9, catalogue 10, data map 2, plus 4
  stale data-map rows); 3 in the instruction files (one tool contradicts the gate rule, one command list and one CI
  description incomplete), which agree with each other wherever the handoff test compares them; `docs/README.md` has 17
  stale status rows and 3 structural errors; ADRs: 23 departures without an addendum, 7 index problems.
- About 34,000 lines can move to `docs/archive/` now without losing anything current (§6).

## 1. The register
### 1.1 Counts by part
| Sections | Entries | Closed | Open | Host | Closed in fact | Stale | Dup/subset | Slot gone | Note false | Marker conflict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A-B | 37 | 20 | 17 | 0 | 2 | 3 | 0 | 2 | 4 | 4 (+2 headers) |
| C-F | 53 | 34 | 19 | 0 | 6 | 5 | 3 | 9 | 3 | 4 |
| G-J | 72 | 51 | 18 | 3 | 2 | 4 | 1 | 4 | 2 | 4 |
| K, M-V | 58 | 29 | 29 | 0 | 6 whole, 7 part | 6 | 3 | 5 | 1 | 10 |
| L | 39 | 20 | 19 | 0 | 5 | 6 | 0 | 3 | 0 | 6 |
| W-Z | 124 | 89 | 22 | 13 | 3 | 1 | 2 | 4 | 2 | 7 |
### 1.2 The head of the register
- Open list (`oi:9-71`): last entries are 1.4.5 (`oi:61-67`), nothing for 1.4.6-1.4.11. Still names closed entries as open:
  L3 ("L3 重开", `oi:61`), L4, L6 (`oi:22,24`), C7 (`oi:17`), F1 (`oi:15`), G3 (`oi:18`), X6/X30/Z16 (`oi:21,25`; desktop
  walked in §13.258); `oi:69` "只差终验：C6、D1、V6、X13" points at a final round that ran in 2026-11. Missing open entries:
  B16, B22-B27, H14, H16, H17, H19, H20, H22, H24, H25, I23, K16, K17, K20-K22, K27, K29, M6, L28-L39, X37-X40, Y22-Y27;
  `oi:71` (host constraints) misses X32, Y19, Y20, Z8, Z9, Z14. So M1 (`oi:1195`, closed as "本表") is false: entries drop
  out of the summary, which is the very problem M1 describes.
- "待裁决（需要用户决定）" (`oi:73-90`): all 16 ruled. "路线图" (`oi:92-109`): every stage done or handed to gone 1.3.0
  batches. Both are history.
- Headers: A (`oi:114`) "A5、A6、A7、A8 开放" while each entry says "已修（§13.167）"; B (`oi:159`) says the
  `append-candidates-clear` gate "因此恒过", but that Demand gate was deleted in 1.4 stage 5 (`src/governance/demand/demand-verify-gates.ts:292-293`).
### 1.3 Closed in fact but not marked (24)
- B17, B18: one quiet refresh (`src/governance/ledger/requirement-board.ts:820-829`, swallows only `board-index-contended`);
  `src/application/command/publication-tool.ts:73-80` wraps every apply (§13.312).
- C6, D1, D4 ("只差终验"): §13.247 walked the upgrade with strict verify `windows-stale`, a two-repository Demand, a
  worktree pod and a silent-callback rearm; `commitExpectation: commit` in §13.271. V6 ("升级方向等现场"): §13.249/§13.250
  desktop upgrade, §13.271 four updates.
- C7: remainder declined by the ADR-0018 addendum of 2026-11-13 (`0018:26`). F1: write-guard hook shipped
  (`src/entrypoints/wakeflow-hook-write-guard.ts`, §13.251), live check §13.247, residue accepted (ADR-0020 `:47`).
- D13: executed in 1.4.2 (§13.276/279/280); its "链脚本里那两个组合的分支还在" vs `tests/scenarios/wakeflow-scenario-acceptance.chain.ts:357` (deleted).
- G3 ("规则没有静态检查守住"): `tests/tooling/architecture/cause-chain-guard.test.ts:7-10` names "open-items G3 的余项"
  (§13.309). G13: all three sub-items done (`src/capabilities/result-review/service.ts:272`), never marked "关闭".
- K23 (§13.324 batch 2), K24 (§13.327-329), K26 (`.../wakeflow-controller/references/review-and-completion.md:373-375`),
  K28 (`tooling/metrics/usage-metrics.ts:233-250`): done, still slotted 1.4.7-1.4.9. M5 ("修不修等用户"): ruled 2026-11-27,
  `docs/standards/resource-handling-standard.md:105` already rewritten (§13.304).
- L9: port dropped (`docs/reviews/2026-11-27-1.4.5-storage-plan.md:66` "没有建端口"). L11 ("打开配置快照与账本根的代码有七份"):
  one opener `src/configuration/wakeflow-workspace-authority.ts:114` (§13.312). L12 ("JSON 解析四次、请求 Schema 跑两次"):
  `src/entrypoints/wakeflow-public-mcp-tool.ts:219-231` admits once (§13.305). L13 ("147 处 isProxy"): five left
  (§13.304-305). L21 ("比 v1.2.1 多约 1.2 万行"): hand-written `src/` back to about 134k lines (§13.312: -23,779). [I on method]
- X25: delivery-direction residue solved by identity landing (`src/hosts/claude-code/assets/shared/hook-records.mjs:103-128`).
  Y26 (status "未开始"): `src/application/observation/window-judgment.ts:279-283` handles `checkout-missing` (`5c1acfab`).
  Z1: applies only to windows a pre-1.3.0 helper started and nothing restarted since; every update restarts them. [I]
- In part: K10 ⑦, K11 ④, K12 ②③⑤, K13 ⑤⑩, K14 ⑪, K18 ④, K22 ⑥, I23 ①⑤ (`6332ba30`), L10 (a)-(d), C12 (`npm audit` is
  handoff item 11; the release job ran on v1.3.0 and v1.3.1), E4 (`wakeflow-hook-observer.ts:260` uses `profile.unwrapPrompt`,
  no host branch left), E6 (range part, §13.324), B3 (soak half, dropped by the 1.3.0 plan), H17 (a) and (c).
### 1.4 Duplicates and subsets (9)
C6 = V6; D12 ⊂ H7 (pod redesign); D1 remainder ⊂ E1; G11 at `oi:838` = P6 ("看板索引的测试模式与 parked 触发列（G11）");
K4 = K11 ⑥ (role-filtered catalogue, `src/entrypoints/wakeflow-public-mcp-server.ts:88`); M7 open half ⊂ M4 (stale atlas);
X28 = X40 (`--model` after takeover); X33 (2) = K10 (2); K13 ① = X34. Also mergeable: B24 + B25; X24, X32, Z16 (one host
property); Y1-Y10 are pointer copies of W3, W41, W38, W39, D5, A3, F1, I9, D11, K2.
### 1.5 Slots that no longer exist (27)
- "终验" (the 1.3.0 final round): C6, D1, D4, V6, X13, X28, H2. 1.3.0 batches or old stages: B3, C2, E1, E3 ("不进 1.3.0"),
  L1, L5 ("余项进 1.3.1"). "1.4 第 N 段": K10, K11, K12, X34. 1.4.2, 1.4.3, "1.3.2": L9, L10, X33.
- "单独成一版" with no version after the 1.4.4 deferral ("A 和 B 先延后", `oi:58`): H7, D12, K18. 1.4.7/1.4.9: D15 ("1.4.7
  第 1 批去掉 24", while `package.json` keeps `>=24.22.3 <25 || >=26.13.1 <27`), E6, K23.
- Still "1.4.11", but the plan moves them to 1.4.12 (plan §1, lines 26-41): B22 (only the reproduction stays, not done),
  H16, K29, L32 (`oi:1157`), L34 (`oi:1164`); H17 (b) belongs to 1.5.0. Y27 ("随下一次本来就重建助手的批次改"): B3 rebuilt
  the helper and committed `tmux.mjs` still says "会话最后一次的强度要到 1.4.11 才记" though B2 records effort.
- H19, H22, X38, X40 say 1.4.12, but the plan's 1.4.12 column does not list them.
### 1.6 Entries that describe the code wrongly (selection of 25)
- B7: lock owners, reader leases, `kill(pid,0)` (all deleted by ADR-0033); its true residue is the stage owner
  (`durable-atomic-file-stage-address.ts:208-209`). B9 "创建、完成与归档…还没有同样的逐点矩阵" vs
  `tests/capabilities/demand/lifecycle-crash-recovery.load.test.ts:45-74` and the evidence kill test (missing: creation,
  planning, binding); K16 `oi:931` repeats the old claim.
- G9: its sweep test was deleted by `49bd40e5` (§13.279); D13 records it, G9 does not. K2: silent truncation of the 16-row
  list, but `tmux.mjs:116,647` reports `truncated` and `claude-code-tmux-pane-classification.ts:113-117` handles it.
- L2 "复杂度允许清单现在是 66 个文件…上限也是 66" vs `tests/tooling/architecture/complexity-allowlist.test.ts:14`
  `ALLOWLIST_CEILING = 58`; its "25" suppressions count generated copies. L10 rests on the seven deleted
  `storage-snapshot-sweep-*.load.test.ts` (`7330886f`); L16 cites a gone `recoverPublicationStages`; L5 gives 2,789 / 2,567
  lines (now 2,123 / 2,188).
- J4 "没有'Wakeflow 曾写过的退役规则'清单" vs `src/hosts/claude-code/claude-code-portable-settings-transition.ts:104-119`.
  K21 ④ "Controller 换自己…没有写下来的步骤" vs the tmux in-place restart in `windows-and-pods.md`. H17 (c)
  "launchIntent: drifted 仍在状态汇报里点名" vs `src/capabilities/observation/service.ts:1090-1097` (removed in 1.4.10).
  M3 treats the overview as an unchanged draft, but it never mentions quick Demand. Z10 is a 1.3.0 snapshot, mostly walked since.
### 1.7 Closed entries whose closing note the code contradicts (12)
A6 cites range `>=24.19.0 <25` and Q11 as open (`src/contracts/vocabulary/wakeflow-runtime-engines.ts:15`). B2, B5, B10
describe pre-ADR-0033 locks (`lock-release` occurs nowhere in `src/` or `tests/`). D2 "Codex 与 Claude Code 各跑 23 个场景"
and D8 "两个宿主组合" vs the single `tests/scenarios/wakeflow-scenario-acceptance-claude-code-desktop.test.ts`. C13 ("九个
占位符" fixed): `README.zh-CN.md:167` says nine again; the code has twelve. J2: §13.244 never reviewed the managed block,
which still renders the program id (`wakeflow-external-instruction-body-authority.ts:210-213`). J5: `turn-complete` stays in
`src/kernel/hook-observations.ts:106`. M1: see 1.2. X8 ("sessionTitle 为可选键") vs the observer, which no longer reads it
(L35). X17 ("`list_sessions` 用覆盖全部会话的 `limit`") vs `desktop-flow.md:132-139` ("never take the whole listing").
### 1.8 Marker conflicts and numbering
- Inside one entry: B15 (open list says done, `oi:253` "开放，没有改代码"); G1; G11 `oi:637`, whose close note cites the
  fix of `oi:838`; L2 ("本项关闭" above notes that keep it open); L9 ("1.4.2" and "不进 1.4"); X37 (old "未开始" lines);
  Y26; K10-K17 (no status marker at all).
- G11 is defined twice (`oi:637` tooling, `oi:838` board columns) for two problems. No gaps. Out of order: H14 → H17 → H16
  → H15 … H25 → H22; K21 after K28; X3 after X8; Y23 after Y24. K8's body sits under K9's header (`oi:916-919`).
- Ids that collide with register ids: live rounds L1-L23 (the open list's "G8（L21 的成因）" means a round), probes E4-E9,
  desktop batches K1/K2, review ids M2/M4/M8 (`oi:755`, L39), catalogue ids in D16/D17, plan ids D1-D7 in D9, and
  collaboration-study rows R10-R33, which the plan cites as if they were register ids ("R33"). Dangling: X34 "Y 节同批".
  Y21 and Y23-Y26 apply to both transports but sit in Y.

## 2. Living references against the code
### `local-data-map.md` (mostly sound; 2 false statements, 4 stale rows)
- False: §2 gives the archive's third reader as "维护者工具（自己的解析）", §5 says "每个工具自己解析". Since T1, `wf metrics
  demands`, usage and the census read through the compiled runtime (`tooling/metrics/archive-runtime.ts`, whose header
  cites this row); only `metrics archive --dir` parses on its own (`tooling/metrics/demand-metrics.ts:105-118`).
- Stale: §6 row 4 "先定 a 与 b 的做法再建工具" (built on the runtime reader, `be308230`, `00d1b9c7`); §6 row 2 "c … 1.4.11"
  (1.4.12, plan line 32); §5 ④ and §6 row 5 "d 进 1.4.10 第 5 批" (done, `desktop-flow.md:70-71`).
- Matches: hook retention 30 d (`src/kernel/hook-observations.ts:299`), helper files 24 h / nudges 30 d
  (`assets/shared/observation-files.mjs:11,16`), 50 incidents (`src/kernel/incident.ts:86`), usage path
  (`src/entrypoints/wakeflow-tool-usage-record.ts:330`), claim-release receipts (`src/capabilities/endpoint/service.ts:1726`),
  13 locks, the helpers' own config readers (`assets/shared/workspace.mjs:127`, `assets/statusline.mjs:102`), locator
  delete at retirement (L31).
### `maintainer-tools.md` (13 false statements; all 17 commands and every flag are documented)
- `:388` says temp-directory path prefixes fail the private-content check; `tooling/handoff/handoff.ts:151,162-163` only
  lists them for review. `:465` vs `:28` and `:365`: `impact report` recommends `npm run locked -- npm test` for tier 2
  (`tooling/impact/change-impact.ts:174`), the command this document forbids in the development tree; fix the tool to
  name `gate:sandbox`.
- `:379` names one declared resource edge (`tooling/testing/impacted-tests.ts:67-114` has five); `:28` lists part of the
  tier-2 triggers (`change-impact.ts:59-92`); `:174` puts `persistModelCounterexample` in `model-options.ts` (it is in
  `tests/support/model-counterexample.ts:9`); `:158` a locks case "许可释放异常" that ADR-0033 removed.
- `:217` omits the `v*` release job and the handoff job's 30-minute limit (`.github/workflows/verify.yml:87,108`); `:232`
  "尚不提供…impact" (`tooling/cli.ts:867`); `:234-244`, `:346` are batch history; `:428` four `.load.test.ts` (six); `:556`
  "五份测试" (six, plus `single-import-path-guard.test.ts`); `:456` an open decision parked since §13.163, not in the
  register; `:32`, `:45` gate timings for two chain files (one is left; the gate takes about 7 minutes).
- Code side: HELP says `metrics demands` computes "B1-B5, C1-C5" (`tooling/cli.ts:140`); `tooling/metrics/archive-metrics.ts:141-152`
  has no B4 and also computes C6.
### `scenario-acceptance.md` (count 32 and combination right; 9 false statements)
- `:33-34` status-and-verify and active-projection: "`ok` 为 true、`summary{16,0,0}`" vs the chain's
  `equal(clean.ok, false)` and `{ pass: 15, fail: 0, unavailable: 1 }` (`chain.ts:5133-5134`); two Demand gates fail
  (`work-claims-released`, `requirement-coverage`), not one; `claude-code:skipped-1`, not `codex:`.
- Rows 18-21 out of order against `SCENARIO_CATALOG` (`tests/scenarios/wakeflow-scenario-acceptance.fixture.ts:55-73`).
  `:11` ("两组各 26 个…tmux 坐标…Codex 链"), `:17` (`hosts.codex`, `AGENTS.md`), `:20` (Codex `create_thread`) describe
  deleted combinations (the chain keeps a stale string "hosts.codex model preference applied", `chain.ts:766`).
- `:46` `remove-statusline-entry` (absent on desktop); `:56` "D4 仍开放的分支…bug 与 research" (done in 1.3.0 batch 4);
  `:52` codes stop at `-remote` (the test also asserts `-remote-gate`, `-untracked`, `-marketplace-catalog`).
### `backbone-and-measurements.md` (10 false statements)
- Said to lack a tool but computed by `wf metrics`: A6 ("报告还不读"; `tooling/metrics/catalogue-table.ts:142-155`), C4, C5,
  D2 ("缺跨归档的计数"; `archive-metrics.ts:148-150`). Said measured or "现算" but `catalogue-table.ts:274,324` says
  `no tool`: D8, C8, A2's half (the number of `status` calls).
- §7 "还没有方法的测量" lists five batches all built; its batch-1 coverage misses B3, C1, C3, C6, D4; no row uses "候选".
  G4 "108,465 / 108,544 B" vs the 107 KiB budget (`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts:199`); G7
  "446 个文件" (473). The doc's §5 and `catalogue-table.ts:107-423` hold the same 58 ids in two copies, untied.
- `evaluation-cases.md` and `retirement-conditions.md`: sound (7 cases, 12 rows, every link resolves).

## 3. `CLAUDE.md` and `AGENTS.md`
- Parity: identical except the title and the Host Boundary section; handoff `instructions-parity` enforces it
  (`tooling/handoff/handoff.ts:459-489`). AGENTS.md's "for Codex by the thread send's own successful return" holds
  (`host-send-return`, `src/capabilities/delivery/decide.ts`); CLAUDE.md's "Claude Code's session/tmux transport" forgets
  desktop (wording).
- Verified: nine layers (`tooling/architecture/layer-map.cjs`); twelve placeholders; every named path (host values,
  transport port, build-values, refusal reference, managed-text history and its test) and every `npm run` script exist;
  the Node range is identical in all three places; `.nvmrc` 26.13.1; `packageManager` npm@11.20.0; CI runs on main,
  `dev/**` and `v*` with a 24.22.3 leg (`verify.yml:46`); `npm test` matches the `check:typescript` script item for item;
  11 handoff items in the stated order (`handoff.ts:44-55`); 32 scenarios; five lab experiments in the smoke.
- Wrong or incomplete (3): (1) "`npm run wf -- impact report` names the tier … and the commands to run": for tier 2 it
  names `npm run locked -- npm test` (`change-impact.ts:174`), while the files say "The full gate runs … `npm run
  gate:sandbox`". (2) "`tooling/cli.ts` is the maintainer CLI (`npm run wf -- verify|doctor|lab|fault|live|capture|ci|timings`)"
  lists 8 of 17 commands (`tooling/cli.ts:860-878`). (3) The CI paragraph omits the `handoff` job (`verify.yml:87`).
- Gap: the release section demands "the matching tag at HEAD" and never says that transitional versions get no tag
  (ADR-0021 addendum 2026-11-30), so it describes no path for 1.4.7-1.4.11.
- Outside `docs/`, the user READMEs: `README.md:46,235` "Twenty MCP tools" (21), `:281` "the 26 end-to-end scenarios",
  `:287` "(both hosts)"; `README.zh-CN.md:35,129` "二十个", `:167` "九个占位符", `:170,176` "二十六个".

## 4. `docs/README.md`
- Index complete for `reviews/`, `references/`, `plan/`, `requirements/`, `standards/`, `progress/`; archive count (16) right.
- 17 stale status rows:
  - 1.4.11 plan "实现暂停，等使用者重新开始" (T1 and B1-B5 are committed; the committed plan's line 3 "实现没有开始" too);
    1.4 development plan "active，1.4 的现行计划"; 1.4.5 storage plan "批 1 在做" (five done); 1.4.6 plan "第 1 至 4 批已做"
    (shipped, v1.4.6); 1.4.1 replan "第 1 段的代码未提交".
  - Dual-transport plan and desktop design "T1、K2 待做" / "K2 待做" (this README's own gate-log row reports both done,
    §13.225); codex-review "剩 W3…W36–W41" (only W36); test-gate "proposed" (executed §13.206-217); legacy-gap "待裁决
    R1–R9" (ruled the same day, P7); tech-debt "I4…未提交" (committed, §13.178); tooling plan "impact和远端CI保留后续范围"
    (both exist); window-rotation "草案" (Y22 and the cleared-window reconnect shipped in 1.4.7).
  - `references/live-test-plan-2026-10` "等…执行" (executed §13.181-189); `capability-map` "放弃 4" (M6: 20 tools,
    `wakeflow_deliver` "放弃"); `review-checklist` "25 项" (26; RC-26 sits out of order at line 133); plan row "Windows 及发布
    仍待验证或完成" (macOS only per ADR-0021; tags up to v1.4.6).
- Structural: (1) §1 ranks `references/` 8th as "旧系统审计、外部对照", but it holds the register, data map, catalogue and
  maintainer tools; rank 3 `plan/` "同一时期只有一份现行计划" holds only the finished 2026-09 plan, while the current plan
  sits in `reviews/` (rank 7, "未经确认不具权威"). (2) §2 gives `standards/` as "资源处理、文档编写" (testing and the review
  checklist missing). (3) §6 "每个正式版本号在打 tag 前刷新一次" (atlas) vs the 2026-11-14 ruling and the atlas banner
  "截至 1.3.0 未刷新" (M4).
- The gate-log row (`docs/README.md:54`) is about 38,000 characters duplicating section summaries; handoff reads only
  "最新节点 §13.338" from it. `progress/file-review-ledger.md` (19,052 lines) is "active", but its entries stop in 2026-09
  (one note 2026-11-27). Gap: no gate-log section for the six 1.4.11 commits that claim tier-1 receipts (T1, B1-B5, `517d47e6`).

## 5. ADRs (all 34 `accepted`; 23 departures without an addendum)
- ADR-0032 decisions 2, 3, 6, 7, "一个存储端口（1.4.2）…foundation 之外不得引用节点快照": never built (storage plan `:66`);
  `file-node-snapshot.ts` is imported from `configuration/` and `workspace/`; the index row still says "只经一个存储端口".
- ADR-0026 D4/D5 (a tag per stage, live rounds tied to tags) vs the ADR-0021 no-tag addendum of 2026-11-30; D3 (Schema →
  minor version) vs Schema members shipped in 1.4.8 batch 1 and 1.4.11 B4 without a bump; the addendum's
  "通过后打 tag，删除工作树与分支" vs one reused worktree and 13 kept `dev/*` branches.
- ADR-0025 D8: chain on both transports (desktop only since 1.4.2). ADR-0004 "105 KiB 没有放宽" (now `107 * 1024`).
  ADR-0012 "`escalate{product-defect | needs-decision}`" (`harness-defect` and the replaced contract since B4);
  `returnPolicy`/`per-target` and the `concise` shape were never built.
- ADR-0003/0007 "不重建执行型宿主 CLI" vs the Agent-run `tmux.mjs`/`desktop.mjs` (ruled only in §13.117); ADR-0003
  "foundation 不增加进程端口" vs three read-only spawners in foundation [I on what "port" means]. ADR-0033 notes 3-4
  ("只活一个版本") vs `src/workspace/maintenance/wakeflow-file-lock-residue.ts` and the `.registration.lock` skip, still present.
- Pre-ADR-0033 locks with no pointer: ADR-0014 D2, 0016, 0017, 0018 D4. Smaller: 0034 "'不记'清单剩 11 个" (14); 0010
  TODO board vs the requirement board; 0006 rows superseded by 0009/0010/0012; 0008 `config:v1` vs `v2`; 0009 "宿主未验证"
  (Claude Code verified since §13.119); 0023 projector moved to `src/hosts/claude-code/claude-code-hook-observation.ts`;
  0013 addendum two "尚未改" (done); 0025 D4 helper list lacks `trust`, `rebind`, `nudge`.
- Index: row 0013 "20 个公共工具" (21); 0026 per-stage tags; 0032 "两条补记" (three) and the port; 0033 "十二个" locks
  (13); 0020 date meaning differs; nothing marked superseded though 0006 mostly is.
- Sound: 0001, 0002, 0005, 0011, 0015, 0019, 0020, 0021, 0024, 0027, 0028, 0030, 0031.

## 6. Proposal: keep it true with less text
### 6.1 Archive now (moved unchanged into `docs/archive/` and registered in its index)
| What | Lines |
| --- | --- |
| `progress/file-review-ledger.md` (2026-08/09 file-review mode) | 19,052 |
| Gate-log §1-§13.259 (up to 1.3.1, lines 1-6208); keep §13.260 onward, about 1,500 lines | 6,208 |
| 30 executed reviews: 2026-09-03 to 2026-11-09 (17 files), the 1.4 plan, stage-5 lists, the five 1.4.1 documents, the two 1.4.5 plans, the 1.4.6 plan, the 11-29 day summary, the 1.4.8 design, the three 1.4.10 documents | ~6,370 |
| `references/legacy-alignment-ledger.md`, `legacy-js-scenario-closure-audit.md`, `capability-map.md`, `live-test-plan-2026-10.md` | 1,194 |
| `plan/typescript-reimplementation-plan.md` (E0-E4 complete) | 380 |
| Register: bodies of the 243 closed entries, "待裁决" and "路线图" (`oi:73-109`) | ~650-800 |
| `docs/README.md:54` gate-log row → one line naming the latest § | ~38k chars |
- Keep current: the dual-transport plan (cited by CLAUDE.md), the 1.4 direction, the 11-25 design conclusions and the
  1.4.4 plan (they hold the deferred pod and field designs), the highlight, window-rotation and next-versions plans, the
  two 12-01 appendices behind the living references, the Design/Test pair, the 1.4.11 plan and its study. About 34,000
  lines leave the live tree; the register goes from 1,446 lines to about 550.
### 6.2 Merge or rewrite
- Close the 24 (1.3) with one dated line each; fold the 9 duplicates (1.4); give every orphaned slot one of "1.4.12",
  "Codex round before 1.5.0" (E1, E2, E3, E6, E7 all wait on one real Codex session), "1.5.0" or "none (parked)".
- Renumber `oi:838` (G11 → P6 or a new I id); prefix borrowed ids ("现场 L21", "清单 E5", "研究 R33").
- Put the current version's plan in `plan/` so rank 3 is true and `reviews/` keeps studies and designs; rewrite §1
  rank 8 and §2 for the living references; replace `oi:9-109` with a generated table (6.3, item 1).
### 6.3 Facts a test or generator should own (beyond the refusal reference and the handoff pointer and parity checks)
1. **Register consistency** (a tooling test or handoff item). One status line per entry in a fixed vocabulary (open /
   partial / closed / host) with a slot. Each id defined once and in order; a closed entry cites §13.N or a commit; a slot
   names the current version, a later one or "none"; the open list equals the entries not closed, or is generated from
   them. This class produced M1, the 35 marker conflicts and the 27 dead slots.
2. **Counts written in prose held to the code**: public tools (21, `src/contracts/vocabulary/`), placeholders (12, the
   profile key table), scenarios (32, `SCENARIO_CATALOG`), handoff items (the `HandoffCheck["name"]` union), and the
   ratchet figures (allowlist 58, index signatures 22, host knowledge 30, catalogue 107 KiB, skill 15.5 KiB), checked in
   `README.md`, `README.zh-CN.md`, `CLAUDE.md`, `AGENTS.md` and the register, or replaced by the name of the test
   constant. Both root READMEs are wrong today on three of these.
3. **The two tables that copy code lists**: `scenario-acceptance.md` ids and order = `SCENARIO_CATALOG` (its comment
   already claims "一一对应"), verify summaries quoted from the chain's asserts or dropped; catalogue §5 ids and order =
   `CATALOGUE_GROUPS` (`tooling/metrics/catalogue-table.ts:411-423`), the doc's status word mapped to the code's class
   (`wf metrics table` prints it already, so the column could be generated).
- Next candidates: the `docs/README.md` status column read from each document's own status header (17 stale rows today);
  ADR index rows from ADR headers; HELP usage lines vs the code blocks in `maintainer-tools.md`; `impact report`'s tier-2
  command = `gate:sandbox`; a gate-log section for every committed batch whose message claims a tier receipt.
