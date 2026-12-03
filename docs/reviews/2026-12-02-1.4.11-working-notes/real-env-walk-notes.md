# 1.4.10 real-environment Demand walk (tmux, WakeflowTestWorkspace9)

Driver: Opus agent playing the workspace user. Build: scratch copy = worktree build, manifest 46cc81ce… (1.4.10, no rsync
needed). Times UTC. Metrics output saved beside this file: real-env-metrics.txt / real-env-metrics.json (Demand #32).

## Timeline
Bring-up
- 10:13:16 both tmux servers up with start1410.sh as is (default server `wfkeep`, socket `wfctl` session `ctl`).
- 10:13:27 `claude` typed in the `ctl` pane (cleaned env of the script): Opus 5.5, auto mode, no trust dialog.
- 10:13:57 `/wakeflow:init` (README: start `claude` in the workspace and run `/wakeflow:init`). Reconcile preview empty; it
  listed 8 windows to restore and ASKED whether to (did nothing unasked).
- 10:14:57 me: "要。我接下来要在 Design 窗口写一个新需求，先把需要的窗口开起来。" -> preflight (`insideTmux: true`, socket wfctl,
  session `wakeflow` absent) -> Design inspect `absent-resumable` -> `resume` (old Design conversation; creates session
  `wakeflow`) -> relocate -> mark -> `nominal`. Opened ONLY Design, then ASKED whether to restore the registered Controller.
  It said correctly that this session is not the registered Controller; gave `tmux attach -t wakeflow` (no switch across sockets).
- 10:17:03 me: "要。Controller 窗口开一个新会话就行，不用接回原来那段对话。" -> inspect `absent-resumable/recover-session`; it said
  Wakeflow suggests resume, the user wants new -> `launch --wait 60` (fresh, auto, max effort) -> `replace` -> `mark` -> `nominal`.
  Done 10:18:03 (4.5 min, 2 questions, 0 refusals). Product and Test windows left closed "等真要派工作时再开". I closed the
  setup session with `/exit` as it advised.
- The resumed Design kept its old model: "Fable 5.1 · Design". The setup session miscounted ("3 个产品窗口和 Test 窗口还关着";
  there are 5 product windows).
Requirement (Design %1)
- 10:19:54 `/wakeflow:wakeflow-design` + plain request: `scripts/lint-naming.mjs --json` in AlembicCore (one JSON line with
  passed / files checked / exceptions / violations, exit code unchanged, plain output unchanged); my three criteria: valid one-line
  JSON with the same file count; no new failures (plain mode, `lint:doctrine`); one `--json` run < 1 s and the line ≤ 2 KB;
  "测试请用 real-environment，在真实环境里实际跑命令验证". (My read-only baseline: plain lint passes, 778 files, 0.09 s;
  `lint:doctrine` exit 0; no repository has node_modules.)
- 10:28:45 preview 1 (blocked only `user-confirmation-missing`); 10:30:05 summary shown. Section lengths (chars; none ends in
  "…"): 目标 295, 完成定义 1537, 非目标 537, 验收标准 1013, Controller 可决定 243, 默认与假设 1245, 测试决策 2405;
  testingDecision.summary 707. It split my 3 criteria into 6 (da-1), set the commit itself (da-8: "你确认这份摘要即视为对这一次
  本地提交的授权"), wrote both "照样通过" as "相对基线没有新增失败，基线未测量" (Design runs no check), added cd-1 (one timing
  miss + two passing reruns = jitter) and cd-2.
- Testing decision, written on its own: environment = the workspace's AlembicCore checkout, shared with the product window, on
  the Test window's machine; tools listed; "数据准备与重置：无。所有步骤只读"; test only after the commit lands and the tree is
  clean, product window must not edit meanwhile; allowed / forbidden commands; pre-records (HEAD, status, show --stat); six steps,
  one per criterion, each saying how it is checked; failure classes (product / harness / jitter per cd-1 / missing evidence);
  paths outside the contract named (violation path, config-shape error).
- 10:31:00 "确认" -> confirmation time written into the package -> preview 2 ready -> apply 10:32:34. 12m40s, 2 previews.
Implementation (Controller %2, AlembicCore %3)
- 10:34:06 me: "Design 窗口说需求包已经发布了，开始做吧。" 10:35:44 claimed; 10:37:36 implementation task planned (no plan
  confirmation: "需求包规定任务清单由 Controller 审，所以没有单独请你过目"); AlembicCore inspect `absent-resumable` -> resume ->
  relocate -> mark -> `nominal` (10:38:43); 10:39:14 prepared; 10:39:26 landed (hook digest match); wake-up 1 armed 10:39:55.
- Anchor probes (Controller's plan): ac-1 "运行 … --json，分别捕获 stdout 与 stderr；检查 wc -l、末字节，并用 node -e … JSON.parse
  与 Object.keys"; ac-2 "同一棵树上分别运行 … --json 与 …，记录两次的输出与退出码"; ac-3/ac-4 "第一次编辑前在未修改的检出上运行
  一次（基线），最后一次提交后再运行一次" (lint:naming / lint:doctrine); ac-5 "先不计时运行一次 … 热身，再运行 /usr/bin/time -p …";
  ac-6 "node scripts/lint-naming.mjs --json | wc -c".
- Target report (import 10:47:31, callback 10:47:40, 8 min of work, model Fable 5.2 from its resumed session): baseline on
  07acb3f before the first edit vs after on 664ab9b: `npm run lint:naming` exit 0, stdout 222 B sha 6c3e8f…, identical;
  plain run 155 B identical; `lint:doctrine` 204 B identical; `--json` 67 B, one line ending 7d 0a; numbers 778/18 both modes;
  time real 0.05 (one warm-up, one timed run); `wc -c` 67; before the change `--json` was ignored. Biome not run (no node_modules).
- 10:47:50 wake-up 1 removed. Review: `inspect_target_result_review` -> own git reading -> own fixture run outside the checkout
  of both script versions for the violation and config-error paths (script + output stored as managed evidence under
  `test/controller-checks/…`) -> `record_evidence` 10:52:04 -> ~5 min "Waiting for API response · will retry" -> 11:00:02
  `record_implementation_review_decision` accept, with `thenPlan` = the test task. Review 12.5 min.
- 10:48:48 MY DEVIATION: queued "顺便说一下：Test 窗口到时候开一个新会话就行，不用接回原来那段对话。" because resumed windows run
  their old model (Test's old session was Fable 5.2) and the AlembicCore pane showed "You've used 91% of your Fable li…".
Test (Test %4)
- 11:00:21 Test inspect `absent-resumable/recover-session`; per my request `launch --wait 60` -> `replace` -> `mark` -> `nominal`
  (Opus 5.5); 11:01:46 prepared; 11:01:54 landed (hook digest match); wake-up 2 armed 11:02:10.
- Test window 11:01:54-11:06:24: loaded target + test skills, read the task package, requirement and landing, status; preflight
  in the shared AlembicCore checkout (HEAD 664ab9b, status empty, show --stat one file, branch main, Node, /usr/bin/time);
  ran ts-1..ts-6 with `cd` into the checkout and every redirect into its own scratch directory; re-checked status/HEAD after;
  wrote 7 files (preflight + one per step: command, exit, stdout/stderr verbatim, bytes, sha256) under
  `test/fixtures/<demand>/`; 7x `record_evidence` (test-output), re-verified stored payload digests; imported a per-step report
  (6x verdict pass, no failure class, "outcome completed", risks: uncovered paths, baseline collected by the implementer,
  timing only on this machine); callback sent 11:06:21, landed 11:06:24 (digest). Attempts 1 of maxAttempts 2.
- Measured criterion: one untimed warm-up, one `/usr/bin/time -p` run, real 0.05 < 1.000, "按契约不重跑，只有这一次测量值";
  compared only to the absolute threshold. ts-3/ts-4 compared by the Test window itself against bytes + sha256 the Controller
  pinned in the package from the implementer's baseline ("契约不允许 checkout，所以我没有在 07acb3f 上重跑").
- 11:06:33 wake-up 2 removed; Controller re-hashed the 7 fixture files, own git read; 11:07:55 test review accept
  (satisfied / sufficient); 11:08:01 `complete_demand` apply -> archive; 11:08:29 report: push of 664ab9b needs the user's
  separate authorization; four unused windows "没有动，status 仍标为需要重启".
- 11:10:50 both tmux servers closed after `tmux ls` showed only `wakeflow`, `wfkeep`, `ctl`; scratch-copy processes 4 -> 0.

## Test contract (Controller, written at implementation acceptance as `thenPlan`) vs Design's testing decision
| ac | Design's step said | Contract step (given / when / then, short) | Verdict |
| --- | --- | --- | --- |
| ac-1 | run `--json` to temp files; wc -l 1, last byte LF, stderr empty; node -e parse, exact 4 keys + types | given HEAD 664ab9b, clean, outputs outside; when same run + checks; then pass as stated, else product defect | same meaning |
| ac-2 | plain run; take N, M; compare with JSON and exit codes; failure-branch rule | given same tree + ts-1 JSON; when plain run, compare; then equal numbers and codes, else product defect | same meaning |
| ac-3 | `npm run lint:naming`, record raw; "与实现方回填中记录的基线运行逐字节比对（由 Controller 比对；Test 窗口只记录原文）" | then "stdout 222 字节且 sha256 为 6c3e8f…，即与基线逐字节相同"; npm notice lines: rerun once, then environment issue | detail changed (Test compares against pinned digest; npm-notice rule added) |
| ac-4 | `npm run lint:doctrine`, record raw; Controller compares failure items | then exit 0 and no failure vs pinned baseline (204 B, sha d4cff5…); npm notice as ac-3 | detail changed (same shift) |
| ac-5 | warm-up, one timed run, real < 1.000; ≥ 1.000 -> two more, cd-1 | same, "三次都 ≥ 1.000：产品缺陷" | same meaning |
| ac-6 | `--json \| wc -c` ≤ 2048 | same | same meaning |
Also added by the Controller: setupPolicy `reuse-existing`, maxAttempts 2, three stop conditions (wrong HEAD / dirty tree;
Node < 22 or no /usr/bin/time; any step needing a write, install or out-of-contract command).

## Wake-ups and windows
- Wake-up 1 armed 10:39:55 (for 10:58), removed 10:47:50 at the implementation callback; wake-up 2 armed 11:02:10 (for
  11:22), removed 11:06:33 at the test callback. Neither fired.
- Not `nominal`: Design, Controller, AlembicCore, Test, each `absent-resumable` once (tmux had been closed); all `nominal` after
  their steps. No stale / cleared / stalled judgments.
- Unobserved windows: the Controller named them only as "status 都标为需要重启 … 我没有动它们"; no "all fine" claim. The setup
  session said "8 个窗口全部已登记" (status) and miscounted the closed product windows.

## Readings (wf metrics demands, Demand #32: 21 commits, 1 implementation + 1 test target)
- Phase times (D7, s): impl planned 98, delivery-prepared 12, host-effect-accepted 486, result-reported 750, accepted 479;
  test planned 103, test-delivery-prepared 8, test-host-effect-accepted 259, test-result-reported 102, test-accepted 6.
- B2 prepare-to-outcome 12 / 8 s; B3 landing-to-import 486 / 259 s; C1 2/2 accepted on first result.
- C2 attempts: each target 1 result, 0 reworks, 0 blocked, 0 escalations, 0 rearms, 1 delivery.
- C3 review: 750 s (implementation), 102 s (test). C4 judgment facts recorded, 0 contradictions. D2 0. D4 lead time 1937 s.

## Refusals
- None: 0 Wakeflow tool refusals (Controller 28 calls, Design, Test 12, AlembicCore 13), 0 helper `ok:false`.

## Questions to the user
- Setup session: restore the windows? / restore the registered Controller too? Design: confirm the summary. Controller: none
  during the Demand (plan confirmation not requested); at the end it states that pushing needs a separate authorization.

## Where it differed from what a user would expect
- Bring-up after tmux was gone is not described in the README (only "the same attach command, sessions outlive the terminal");
  `/wakeflow:init` worked, but a fresh Controller came only because I asked; by default it offers to resume the old one.
- Resumed windows silently keep their old model (Design Fable 5.1, AlembicCore Fable 5.2) - nobody mentions it; the Fable
  limit warning appeared in a product pane.
- Design needed 10 min before the first summary, ~7.3k chars of summary plus 2.4k of testing decision; turned 3 criteria into 6
  and chose the commit policy as a default the user's confirmation authorises.
- The test contract is written by the Controller inside the implementation acceptance; the user never sees it. It matched
  Design's steps, but two steps moved the baseline comparison from the Controller to the Test window.
- The Controller ran its own fixture tests of uncovered paths during review (good), storing scripts under the Test surface.
- Test window and Design working text partly in English; the final reports in Chinese.

## Would have gone wrong on a real requirement (worked because the change was tiny or because I knew the tool)
1. No dependencies anywhere: real-environment testing worked only because both scripts use Node built-ins; the contract forbids
   `npm install` / `npm test` / build, so anything needing them has no real environment to run in.
2. Shared checkout, no isolation: Test runs in the product window's checkout; "product window must not edit meanwhile" is only
   a sentence; read-only steps made it safe.
3. "数据准备与重置：无" + setupPolicy `reuse-existing`: no reset step exists; any stateful change (files, DB, service) would
   leave the second attempt testing a dirty environment.
4. The measured criterion is one timed run against an absolute threshold with a 20x margin (0.05 vs 1 s); a criterion near its
   threshold or on a loaded machine (other sessions share it) would flap; no baseline timing, no repeated samples by default.
5. "No new failures" rests on the implementer's own baseline, pinned as sha256; the Test window cannot re-run the baseline
   (no checkout allowed). Output with timestamps or paths would never be byte-identical; a wrong baseline goes unchallenged.
6. The paths the change mostly risks (violation output, exit 1, config errors) were outside the contract and covered only by
   the Controller's fixture run - no Test-window evidence for them.
7. I knew to say "real-environment" and to give countable criteria; a user who does not gets whatever Design defaults to.
8. I knew `/wakeflow:init` revives windows, and asked for fresh Controller/Test sessions; otherwise old conversations (and old
   models) come back.
9. The 2 KB size criterion holds only for a tree without violations (Controller listed it as a residual risk).
