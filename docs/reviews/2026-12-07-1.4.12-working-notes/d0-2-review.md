MUST-FIX 4 / SHOULD-FIX 2 / NIT 9

# D0 part 2 - independent review (reviewer did not write the change)

Read in the lane worktree (files at 37a72ddc + the staged change) and `d0-2.patch`. Line numbers are the lane's, patch applied.
Git commands in the lane were refused by this session's worktree isolation; the diff was read from the patch file, the files
themselves with plain reads. Every changed line of the four reference documents was checked against code or record.

## MUST-FIX

M1 Retirement-table row count newly false - `docs/references/backbone-and-measurements.md:139`
   E6 says "退役条件表（12 行）". This change adds a 13th row to the patch table (`retirement-conditions.md:32`; the
   table now has 13 rows, the "不按补丁处理的" table 3). Fix: drop the count ("退役条件表"), as the table's own rule says
   "不写行数" (`retirement-conditions.md:14`), or write 13.

M2 CI paragraph still false in the rewritten line - `docs/references/maintainer-tools.md:217`
   The line was rewritten to add the `release` job but keeps "workflow 只给 contents: read". The release job also has
   `actions: read` (`.github/workflows/verify.yml:119-121`, it reads the remote gate). Fix: "workflow 只给 contents: read，
   `release` 作业另有 actions: read（读远端门的结果）".

M3 Deleted tool still listed as current - `docs/README.md:110`
   The index row of maintainer-tools lists "live、capture、CI字节核验" among what the page documents. §10 is now a
   deletion stub. Fix: remove "capture、". The implementer's brief forbade `docs/README.md`, and the handback does not
   mention it: the maintainer applies it.

M4 Deleted tool still in the testing standard - `docs/standards/testing-standard.md:38`
   Level 4 covers "capture/live/diagnostics 的真实子进程行为". `tests/tooling/capture/` is gone. Fix: "live/diagnostics".
   This file was outside the implementer's allowed files and the handback does not mention it: the maintainer applies it.

## SHOULD-FIX

S1 Retirement row: delete half is a new decision, and the row does not fit the table's definition - `retirement-conditions.md:32`
   Ruling 7 (`roadmap:341-342`) says "开关进退场清单，真实 Demand 里想要它时再把入口补上". It does not rule a deletion. The
   row adds "按真实用量裁剪时仍没有人要，就删掉开关" as a condition. The handback marks it as its own proposal, but the
   document states it as settled. The table is defined as patches for host or model gaps (`:6`, `docs/README.md:117`),
   and the row's own "补的是什么" cell says "不是宿主的缺口". The rest of the row holds: the entry `derivePlanReview`
   (`src/capabilities/tasking/decide.ts:137-141`), no agent text names `taskPlanReview`, the public schema has it with
   no description (`wakeflow-requirement-publication-request.schema.json:215`), and "最早 1.5.1" (move table one,
   `roadmap:161`). Fix: the owner rules on the delete half before merge, or the half is marked "（待裁决）". Optionally,
   one clause in "怎么用" saying an unreached product switch is also kept here, by ruling 7.

S2 Follow-ups exist only as "possible" in the handback - handback lines 153-156
   These need register entries (part 1 owns the register): renaming `CaptureError`/`requireCapture`/`capture-*` in
   `tooling/verification/record-io.ts`; the atlas maps that still name `tooling/capture/`
   (`maps/02-file-review-index.md`, four files in `maps/17-artifacts-and-contracts/`); the chain's stale summary string
   (`tests/scenarios/wakeflow-scenario-acceptance.chain.ts:766` "hosts.codex model preference applied"). Keeping the
   `capture-*` names now is acceptable: they are printed codes, `tests/tooling/live/receipt.test.ts:39` pins one, and
   both the header (`record-io.ts:15-22`) and the §10 stub say so. They are not misleading enough to fix in this batch.

## NIT

N1 `maintainer-tools.md:414` §23 lists the order but leaves out "check docs/README.md pointers (wf handoff covers it)",
   which the tool emits before handoff when docs or repository files change (`change-impact.ts:183-184`). Not false.
N2 `backbone-and-measurements.md:186` batch 1 "已建，1.4.10" now lists today's coverage. Some rows came in 1.4.11 (C6 row
   `:109` says "（1.4.11）"; C1's definition changed in 1.4.11). Add "（覆盖是今天的，部分 1.4.11 加）".
N3 `local-data-map.md:82` "测量工具（1.4.11 T1）没有再加一个解析". `wf metrics demands` was built in 1.4.10; T1 moved its
   reading onto the artifact's archive module (1.4.11 plan line 108). "1.4.10 建、1.4.11 T1 改为经…读" is more exact.
N4 `backbone-and-measurements.md:164` G1 still reads 7 min 03 s (§13.332). maintainer-tools now cites 11 min 44 s and
   10 min 49 s (§13.353, §13.354). Both are dated, so this is not a contradiction. G4 and G7 were refreshed and G1 was not.
N5 Roadmap: `:48` (1.4.13 "真实 Demand 查出的", moved to 1.5.1 by `:153`) and `:344` ("等真实 Demand 走过、写 1.4.13 的计划时
   再定", replaced by `:165`) have no note. They are not in inventory C.5. The header (`:4-5`) covers them.
N6 Roadmap `:215` "与 D0 同批" against the order note `:228` "层级文档在 D0 之前写成". Both are the addenda's own words.
   The handback flagged it.
N7 `maintainer-tools.md:250` "没有使用方" is stronger than ruling 6 ("调研没有找到它近期被用过的记录"). Suggest
   "没有找到近期的使用".
N8 The proposal says each file gets "the same two hunks". The handback (item 2) says "Three hunks". The proposal is right:
   two hunks, three changes.
N9 `maintainer-tools.md:385` "登记簿里也没有条目" becomes false once part 1 registers `wf claude turn/read`, which the
   handback asks for. Reconcile at merge.

## Checked, holds (every changed line)

- LDM :12 (four places left, ④ aligned: `desktop-flow.md:76-80`). :22 (`wf metrics` reads through `archive-runtime.ts`;
  only `metrics archive --dir` parses, `demand-metrics.ts:16-18`, `cli.ts:117`). :67 (④ struck). :71 (usage records
  and incident names parsed by `usage-metrics.ts`; archives through `archive-outcome.ts`). :79-80 (§4 rows L32-L34 say
  1.4.14, which the merge makes the merged 1.4.14). :82-83.
- MT :28 (tier-2 triggers equal `TIER_TWO_OWNERS`, `TIER_TWO_FILE_PATTERN`, schemas/toolchain/ci categories,
  `fullGateRecommended`: `change-impact.ts:59-100,104-127`). :32 (207,426 ms, sourceCommit 90de134f in
  `test-durations.json`; §13.353 11 min 44 s, §13.354 10 min 49 s). :45. :158 (`fault-suites.ts` locks invariant).
  :174 (`tests/support/model-counterexample.ts:9`). :217 except M2 (handoff 30 min `verify.yml:94`, release 20 min
  `:118`, merge-base and `--require-remote-gate` `:136-140`, tag-only `:24,89,116`). :232, :234-246 labels. :250 except N7
  (`record-io.ts` is imported by `diagnostics/bundle.ts`, `public-summary.ts`, `live/receipt.ts`, `cli.ts:69`; §11 and
  §12 are those tools). :338-341. :327 (six `RESOURCE_EDGES`, descriptions match `impacted-tests.ts`). :336
  (`handoff.ts:146-163`: home fails, the three temp prefixes are review). :376 (seven `.load.test.ts`, named
  correctly). :385. :414 except N1. :505 (six files incl. `single-import-path-guard`, 1.4.5 per its header).
- `cli.ts` HELP "B1-B3, B5, C1-C6, D2, D4, D7 and F10" equals `DemandMeasures` (`archive-metrics.ts:139-155`; C6 via
  `testing`) plus F10. `wf --help` in the lane prints it.
- SA: row order equals `SCENARIO_CATALOG` (32/32, diffed). :7, :11 (`SCENARIO_HOST_DRIVER`, chain:355-398). Reconfigure
  (`launchPreference`, `instructionFile: "CLAUDE.md"`, chain:716-766). Handshake (`assertDesktopLaunchExecution`,
  `claudeArguments`, chain:345-415). Status-and-verify (chain:5124-5190: 15/0/1, `manifest-unavailable,
  window-runtime-unverified:7`, frontier, two Demand gates, `claude-code:skipped-1`, 14/1/1, degraded, 15/0/1).
  Active-projection (chain:5345-5373). Quick-demand `pass`. Detach (chain:7300-7400: `remove-portable-settings-rules`
  in, `remove-statusline-entry` out, user rule/statusLine kept). Release codes (test file has all 12). :56 (register
  D4 remainder, open-items:420).
- BM: 候选 (no row uses it). A2 (`a2` reads `next`; no tool counts `status` calls). A6. C4. C5/D2 (in 1.4.10 batch-1
  coverage). D8 (`catalogue-table.ts:324` no tool). G4 (109,301 / 109,568 B, catalog test B7b note). G7 (477 test
  files = 477 table entries). §7 heading and batch-1 coverage. BM:116 D9 was already right.
- Impact report: tier 2 order is rebuild, verify quick, smoke, docs pointers, handoff, sandbox gate last. This matches
  CLAUDE.md (cheap checks and the reached tests green first; gate on a commit, beside the tree). No other consumer
  reads the old string (`cli.test.ts:74` checks only the rebuild step; the gate log, the study and
  `testing-standard.md:87` mention it as history or as the in-tree command). Test 1 pins the whole list with
  `deepEqual`, test 3 pins the last two, the `.nvmrc` case pins `[handoff, gate]`: a wrong order fails.
- `wf capture` deletion: no import, HELP line, COMMANDS entry, package.json, knip.ts, biome.json, workflow or handoff
  line names it. Durations table has 477 entries and no capture tests. Sizes 1,229 + 863 lines (counted in the patch).
  `TARGET_RESULT_EVIDENCE_REF` un-export is justified (knip). The `record-io.ts` placement is sensible beside
  `verification/files.ts`, which those tools already import. The two import reorders follow from the path change
  (not RC-22).
- READMEs: all four say the same thing. No test pins the old or the new sentence. `planning-and-delivery.md:125-127`
  stays conditionally true. No other shipped text promises two confirmations.
- Roadmap: 17 notes plus 2 rows plus 1 E1 note. Each names an addendum that says it (`:104-108` merge, `:117-161` real
  use with move tables one/two, `:60-100` and `:230-242` 12-06). No ruling text is reworded or re-dated: notes only
  append in brackets, inside ruling 1 too. Read alone, the order is now clear (header `:4-5` plus the table `:124-131`),
  apart from N5.
- Proposal: both diffs apply exactly to the lane's CLAUDE.md/AGENTS.md (dry run on scratch copies). After applying,
  the parity split of `handoff.ts:450-489` gives equal preamble and sections. COMMANDS has 16. The `handoff` job has the
  same `if` as `verify`, the same triggers. Lab (`.build/labs/`), live (`.build/live/`) and doctor
  (`.build/diagnostics/bundles/`) records exist. All three "not proposed" points are real (CLAUDE.md:214; the release
  section's tag rule; Host Boundary "session/tmux").
- Private content: the only path-like added text is the quoted `/private/tmp/claude-` pattern (MT:336). No identifiers,
  no personal details. Files touched are inside the brief's allowed set; `plugins/` is excluded from the patch.

## Audit coverage (o3 §2, the four files)

LDM: §2 archive third reader - corrected. §5 "每个工具自己解析" - corrected. §6 row 4 - corrected. §6 row 2 - corrected.
     §5 ④ - corrected. §6 row 5 - corrected. (C.5 LDM:79 - corrected.)
MT:  :388 temp prefixes - corrected. :465/:28/:365 impact names `locked -- npm test` - corrected (tool, §1, §23).
     :379 resource edges - corrected (now six). :28 tier-2 triggers - corrected. :174 counterexample module - corrected.
     :158 locks - corrected. :217 release job and handoff limit - corrected, but see M2. :232 "impact" - corrected.
     :234-244/:346 batch history - corrected (labelled). :428 `.load` files - corrected (now seven). :556 five tests -
     corrected (six). :456 parked decision - corrected (annotated; register note for part 1). :32/:45 timings -
     corrected. HELP B1-B5/C1-C5 - corrected.
SA:  :33-34 ok/summary/two gates/claude-code - corrected. Rows 18-21 order - corrected. :11 :17 :20 deleted combos -
     corrected. :46 statusline step - corrected. :56 D4 - corrected. :52 codes - corrected. chain.ts:766 string -
     left (test code outside the lane's files; the reason holds; see S2).
BM:  A6, C4, C5, D2 - corrected. D8 - corrected. A2 half - corrected. C8 - left (reason holds: "现算" is the doc's word
     for computed per read, `catalogue-table.ts:275`). §7 heading/five batches - corrected. Batch-1 coverage -
     corrected. "候选" unused - corrected. G4 - corrected. G7 - corrected. 58 ids in two copies - left (suggestion,
     not a false statement; holds). Missed: none. Newly false: M1.

## Checklist (committed `docs/standards/review-checklist.md`; the patch does not touch it)

RC-01 not triggered (no schema or record change). RC-02 not triggered. RC-03 not triggered (no tool description or
request schema change). RC-04 not triggered (no request member removed; the reference text a Controller follows is
unchanged; only READMEs). RC-05 not triggered. RC-06 not triggered. RC-07 not triggered. RC-08 not triggered. RC-09
not triggered. RC-10 not triggered (`tooling/` is not compiled into `plugins/*/lib`; tool count unchanged). RC-11 not
triggered (README sentence states no host behaviour). RC-12 not triggered. RC-13 not triggered. RC-14 not triggered
(no budget or pinned-sentence test touched; grep of `tests/` for old and new wording is empty). RC-15 triggered weakly
(agent-text README changed): no host-specific wording, same sentence in both sources; the rendered plugin copies were
not checked by me (not in the patch). RC-16 triggered (tool and recommendation removed or changed): searched docs,
standards, agent text and instruction files; found M3, M4; CLAUDE.md is handled by the proposal. RC-17 not triggered.
RC-18 not triggered (no `src/` change). RC-19 not triggered. RC-20 not triggered. RC-21 triggered: `assets/agent-text/`
changed without `plugins/`; a rebuild commit is owed (handback: the four plugin READMEs and two manifests), the maintainer
rebuilds. RC-22 checked: only `diagnostics/bundle.ts` and `public-summary.ts` reorder imports, both because the import
path changed. RC-26 not triggered. RC-27 not triggered (first review). RC-23 not triggered (no gate receipt cited).
RC-24 not triggered. RC-25 triggered (new doc sentences): read all added lines; no personal content, paths or
identifiers.

## What I ran (lane worktree, Node 26.13.1)

- `npm run --silent wf -- --help`: no capture lines; the metrics HELP line as above.
- `npm run --silent wf -- impact report`: tier 2 (durations table, selection-too-large, test-schedule); recommended ends
  `npm run wf -- handoff`, then `npm run gate:sandbox (on the committed change set, in the background)`.
- `npm run --silent wf -- verify quick --files tests/tooling/impact/change-impact.test.ts tests/tooling/diagnostics/bundle.test.ts
  tests/tooling/live/receipt.test.ts tests/tooling/cli.test.ts`: passed, 20/20, inputs unchanged, typecheck, lint,
  format and both knip modes green. Receipt (lane-relative): `.build/verification/run-v8UqNL/receipt.json`.
- Counts by script: catalogue vs table order, `.load` files, test files vs duration entries, deleted lines per file,
  table rows; the proposal applied to scratch copies and the parity split recomputed.
- Not checked: the staged index against the patch (git refused in the lane); the rebuilt `plugins/` bytes, the artifact
  tests and the smoke (not rerun; outside the patch); any real host.
