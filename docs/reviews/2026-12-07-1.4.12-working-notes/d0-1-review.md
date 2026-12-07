MUST-FIX 7 / SHOULD-FIX 15 / NIT 14

# 1.4.12 D0 part 1 - independent review (register made true)

Lane tree at 37a72ddc, register as staged. roadmap = docs/reviews/2026-12-05-roadmap-after-1.4.11.md; GL = gate log.

## MUST-FIX

1. F14 - a first-clause defect parked as 搁置. The landing half needs no out-of-bounds agent. Sequence:
   (1) the ledger is a sibling directory (`wakeflow-config.schema.json:85`); (2) every Claude Code window, root included,
   gets it as `--add-dir` (`src/hosts/claude-code/claude-code-window-launch-instructions.ts:43`), so a Bash `cd` there
   persists; (3) the delivery prompt's reading order points into the ledger (`src/capabilities/delivery/prompt.ts:356-366`);
   (4) the hook `cwd` follows `cd` - observed live, not only inferred (Z9; GL §13.97 D2 at GL:2907);
   (5) `workspaceMatches` knows root, surfaces and repositories, not the ledger (`src/entrypoints/wakeflow-hook-workspaces.ts:380-392`);
   (6) no `user-prompt-submit`/`stop` record is written, so landing cannot be proven and an explicit accept fails
   `resolution-evidence-missing` (`src/capabilities/delivery/decide.ts:110-112`): the claim is held, the delivery
   stays indeterminate until the agent happens to leave - an exit nobody is told about. Roadmap rule roadmap:208-211
   puts that in 1.4.12; roadmap:276-277 ("needs an out-of-bounds agent") is true only of the write-guard half.
   Should say: split - landing half 〔开放｜1.4.12 E1｜层外〕 (verify step 4 on the round first), guard half stays 搁置;
   fix "不是根的窗口都拿到它" to "每个 Claude Code 窗口". This is the parked error that matters most.
2. K4 - an open ask folded into a closed entry. K11 point ⑥ only states Codex windows are never narrowed; K4's ask was
   the Codex catalogue (`src/entrypoints/wakeflow-public-mcp-server.ts:96-97`: Codex always gets the full catalogue).
   Should say: 〔宿主约束〕 citing K4's own 2026-10-22 note (no per-window channel on Codex), or 〔开放｜等真实发生｜…〕
   "when Codex offers per-project MCP enabling". Not 并入 K11.
3. L5 - closed while its named remainder is open. §13.312 (GL:7244ff) does not contain "plan section 2"; that rule
   (docs/reviews/2026-11-27-1.4.5-layering-plan.md:56) covers file length only. The remainder L5 names - the event
   registry in contracts (ADR-0013 B, docs/decisions/0013-…:17) - does not exist (`src/contracts/vocabulary/` has none).
   Should say: 〔部分｜搁置｜核心〕 with the registry as remainder, or cite a ruling that retires ADR-0013 B's table.
4. D22 - new entry false in its direction. The kernel reader already takes `since` (`src/kernel/hook-observations.ts:245,
   1017,1304`) and `wf live check` passes it (`tooling/live/round-facts.ts:210-214`). What is left: the two landing
   rules read with no bound (`tooling/metrics/workspace-census.ts:291-292`, used by `tooling/live/round-predicates.ts:805-816`).
   Should say: direction "pass `since` to the landing readers"; layer `—` (tooling only); cross-link B3.
5. K23 - slot contradicts the 2026-12-07 ruling. Its structural half (checks run by the helper, recorded as evidence)
   is "检查结果成为观察到的证据", which move table 1 puts at "1.5.1 起再排" (roadmap:160). Should say 〔部分｜1.5.1｜核心〕.
6. K18 - slot contradicts the same ruling. The dated line rests on "1.5.0 按使用砍"; move table 1 moved cuts by usage
   records to 1.5.1 (roadmap:156). Should say 1.5.1 (or name what in 1.5.0 would do it - nothing written does).
7. Tool - a check claimed and not made: "slot outside the list". `SLOT` accepts `X.Y.Z 之后` for any version and
   `slotRank` matches by prefix, so `1.4.12 之后`, `1.4.13 之后`, `1.4.12 ZZ9`, `搁置 随便` all pass (scratch runs below).
   Should: allow `之后` only on `1.5.0`, and check the 1.4.12 batch word against the roadmap list (D0 T0a T0b N1 N2 R
   T0c E1 E2 E3 W K30); the four unruled words (T, 文字, 工具, 窗口) then fail until ruled - which is the point.

## SHOULD-FIX

- V6 and C6: the sibling-version-directory direction was never walked live. §13.250 shows `artifactOnDisk: same`
  (GL:6042), §13.271 runs ②-④ are same-version rebuilds; only `tests/capabilities/observation/decide.test.ts:2049`
  covers `superseded`. Cite §13.288 (GL:6875, the one live outdated server); mark V6 〔部分｜1.5.0｜…〕 "walk one
  marketplace version upgrade before the outward release" (installs from the checkout load in place, ADR-0026).
- L9: basis ADR-0032 is wrong - docs/decisions/0032-…:58 still lists the storage port as decision 6. Cite §13.301
  (port dropped, GL:7079) and §13.277; or add an ADR-0032 addendum.
- L24: closed with live small defects "registered, not scheduled" (archive manifest without trailing newline reported
  as I/O failure; lock errors inside `runCorrelatedGate` labelled as gate failures). Should be 〔部分｜1.4.14｜核心〕
  (archive reader rewrite) or cite a won't-fix ruling.
- C13: slot `1.4.12 D0` nobody can act on - D0 part 2 landed (cf704782) and `README.zh-CN.md:167` on dev at 1dbb633b
  still says 九个. Fix the word in the commit that lands the register and close C13 with it, or slot W.
- G15, I20, Z8 marked 〔宿主约束〕 but are Wakeflow's own scan/contract or model behaviour (register legend line 11).
  The old head's "宿主约束与观察" bucket was mapped wholesale. G15 -> 〔已关闭｜§13.267〕 (GL:6351,6357); I20 ->
  closed "观察，不改" (§13.232, GL:5748); Z8 -> closed as observation with its §. 3 of the 19 host constraints.
  Z9 holds, but add: the observer finds the workspace from that `cwd` (wakeflow-hook-workspaces.ts:252-264) - F14.
- K26: the roadmap already answers it - move table 2 sends "Controller 技能源文件到了 220 行上限的那一处" to 1.4.14
  (roadmap:185); K26's remainder is exactly that. Should be 〔部分｜1.4.14｜…〕, not `1.4.12 文字`.
- Y33: silent slot change. Written slot "1.4.12, after the layers doc"; now 1.4.14 with no dated line and in neither
  handback table. ADR-0035 exists now: put it in the ruling table (allow a tmux pane read for telling the user, or not).
- L10: roadmap:189 puts "L10 的现场第 3 行" into the 1.4.14 Codex round; the entry is 等真实发生 with no pointer.
  Add a dated line naming that row and its slot.
- K30 and C13 at landing: bc7fc174 (xhigh) is on dev/1.4.12; when this lands, K30 becomes 〔部分｜1.4.12 W｜…〕
  (measure turn time), C13 as above. Re-run `register:build` after rebasing onto 1dbb633b.
- Tool: an entry line the parser does not recognise is dropped silently. `**h30**`, `-  **H30**`, an indented line,
  `* **H30**`, `**H30a**` give 0 problems; only the block goes stale, and after `register:build` the entry is gone
  from counts and head with the test green. Add: every line matching `^\s*[-*]\s+\*\*[A-Za-z]+\d` outside the
  路线图 section must parse as an entry.
- Impact selection: a register-only edit (and an edit of the `.mjs`, loaded dynamically) selects no test at tier 0
  or tier 1, so E1-E3 closing entries see a wrong marker only at the W gate. Add a `RESOURCE_EDGES` entry
  (tooling/testing/impacted-tests.ts) from `docs/references/open-items.md` and the tool to the test.
- J2: defect confirmed and wider (`src/workspace/managed-integration/wakeflow-external-instruction-body-authority.ts:
  210-214` ids; `:268` "perform identity alignment only and wait"; `:275` "report the blocker"). 等真实发生 holds
  because first-run.md:42-45 warns "every clone sees once committed"; write the trigger ("the first workspace that
  selects managed-block") and name the wait/blocker wording.
- A3: a host wrapper-format change makes every delivery indeterminate with no user action (first-clause, reached by a
  Claude Code auto-update). 搁置 hides it; tie it to ADR-0035's "read the host at each close of version" as
  〔部分｜等真实发生｜宿主会话层〕 with that trigger.
- Generated head: titles of K12-K18 are sub-point fragments ("① 第二步不做：用户 2026-11-18 说继续做" for K17),
  useless as the list people read. Take the title from the text before ①, or let an entry carry a short title.
- Z14: closed (§13.334) with no closing line while its body says "status 自己仍然分不出"; add the dated line
  (GL:7593: the inspection judgment tells "gone"; status alone stays host-limited).

## NIT

- Test level: pure functions over repository text is level 0 (testing-standard.md:34), header says 4 (:38).
- Basis is format-only (`deadbeef`, `§13.99999`, `ADR-9999`, `并入 <self>` pass); an entry moved to another section passes.
- Old head list: "旧清单在 git 历史里" - name 37a72ddc so it is findable (it held dated user quotes).
- X25: the line names the digest path; the closure rests on the identity fallback (assets/shared/hook-records.mjs:111-128).
- D1: cite §13.329 (GL:7491) for the blocked re-decision; its commitExpectation clause belongs to D4.
- K24: the measure it named (same question asked twice) is computed nowhere (tooling/metrics/usage-metrics.ts).
- C7: ADR-0018:26 says "没有做" (with the reason), the line says "决定不做".
- X40: its line "（X28 仍开着）" is stale after the fold. V4 begins "G11：" - now points at the diagnostics G11; say I26.
- D12 -> H7: the §13.285 fact (3 of 5 formal repos break `file:../X` at today's location) is not carried into H7.
- J5: also in `src/capabilities/result-review/decide.ts:266-287`, four schemas, `assets/shared/cleared-session-records.mjs:26`.
- B28: the intent is written in `wakeflow-maintenance-execution-transaction.ts:631`, not the cited preview file.
- L40: `wakeflow-window-route.ts:15` reads `governance/pod`, which ADR-0035 marks 混合, not 核心.
- I9: layer 层外 -> 宿主会话层 (the restart sentence is a host-module constant, like L38's tables).
- H2: cite §13.241 + §13.247. J4: §13.244 says the list is still open (GL:5955); cite 27986c41. X38: "accepted limitation".

## Section 1 - closures, all checked (not sampled)

Hold: B17, B18, D1, D4, C7, F1 (ADR-0020:47,80), D13 (chain.ts:356-358), G3 (cause-chain-guard.test.ts:7-38), G13,
K24 (§13.327 record half; batches 3-4 in §13.328 GL:7482-7483; live §13.329), K28, M5, L11, L12, L13, X25, Y26, Z1,
H2, K11 (own points), D15 (95371714 + E6 ruling; range at package.json:55), Y27, B21, J4, X18, Y32, Z2, Z5, X37, the
folds D12, M7, X28, I26 (fixed in §13.209), Y1-Y10 (all were redirects already; D5, A3, I9, K2 targets are 部分).
L21 holds: the entry asked for size; the same count at 37a72ddc is 140,018 lines, about +2k over v1.2.1's 138,014,
against +12,323 when opened - a new baseline, not a remainder. Wrong or doubtful: L5, K4 (MUST); V6/C6, L9, L24, Z14,
G15/I20/Z8 labels (SHOULD). X38 and Z9 hold as host constraints (X38 as an accepted limitation).

## Section 2 - reopened and not closed

All five defects are there. C13 (README.zh-CN.md:167 vs 12 values, codex-agent-text-profile.ts:189-201): slot SHOULD.
J2: wording SHOULD. J5 (hook-observations.ts:106, no producer): 1.4.14 right. K23 (text half GL:7431): MUST 5.
K26 (SKILL.md at the 220 cap, agent-text-honesty.test.ts:73; sentence at review-and-completion.md:379): slot SHOULD.

## Section 3 - slots that are the implementer's own reading (no ruling or roadmap line to cite)

Beyond K23, K12, K18 named in the handback: X13 (等真实发生), B3 (等真实发生), C2 (1.5.0), L1 (T0c - fits T0c's text,
but T0c is first to be cut, roadmap:251), K10 and X33 (1.5.0; K10 matches roadmap:51 "提交里记调用者"), X34 (搁置),
L10 (contradicts roadmap:189), H7 (1.5.0 之后), G9 (搁置), J2 (等真实发生), M6 (1.4.14), D22 (against the M1
decision's 1.4.12), K32 (1.4.14 - ADR-0035 ruling 2 gives no version), K33 (1.5.0 之后), Y33 (silent), E4 (Codex
round - roadmap:189 names E1, E3, E6, E7, not E4), D5 (T0b), K31 (1.5.0 - allowed: roadmap:242-244 "由 D0 定"), all
C.2 first slots (reasonable under the rule, but readings). Cited and right: K29, G19, X40, D18, H19, H22, L32-L34, L39,
B22 (roadmap:257-267), J5 and M4 (roadmap:187-188), E1/E3/E6/E7/H26② (roadmap:189), K22⑥ (roadmap:151), H20 (roadmap:48).
Rule on every 搁置/等真实发生 entry: first-clause and reachable - F14 (MUST 1), A3 (SHOULD, host-triggered). Not:
H27 (30-day corner), Y31, Y24, B24, B25, B23, B16, K27, X13, H32, J2 (disclosed opt-in), B8, B13, B28 (crash-only).

## Section 4 - answers

| row | maintainer's intent | verdict |
| --- | --- | --- |
| D19, D20, D21 | W | agree: row-file problems; the 12-07 addendum registers them for the next version, W owns the rows |
| H26 | whole to 1.4.14 | agree for ①: Design reports it itself, so not an untold dead end; cite where ① was re-slotted |
| J6 | E3 | agree (window bindings); E2 also fits, the remainder is a status route |
| K31 tool half | own small tooling lane in 1.4.12 | agree; add the lane to the batch table so `1.4.12 工具` is a real word |
| H21 + X41 | E3 | agree: the sentence comes from the window tools' results |
| G20 | E2 | agree: it is L12 D4, and E2 already holds L12 D1-D3 and D5 (roadmap:222) |
| F12 | 1.4.14 | agree: permission prompts for compound commands, no dead end |
| C19 | 1.4.14 | agree; 1.4.14 is the latest the order allows (roadmap:200-201) - no slack if 1.4.14 slips |
| H32 | 搁置 | agree; s4 says U7, U8 need their own design (s4:214-215); U8 is not N1's item (N1 is s4's U2) |
| L41, L45 | as written | agree |
| G21 | (option) | ① page only - see below |
| F14 | 搁置 | disagree for the landing half: 1.4.12 E1 (MUST 1) |
| add | - | Y33 and K26 belong in this table (K26 answered by roadmap:185) |

Seven text entries (rule roadmap:210-211 and ruling 5, roadmap:335-337):
- I9 - E3 (in-place restart and plugin update). Fails: the 1.4.11 instance had no consequence; -> 1.4.14.
- K26 - E2 (update/maintenance). Fails, and roadmap:185 already sends it to 1.4.14.
- L38 - E2 (the Controller's reports; init got its language line in B8). Wrong language is no dead end; -> 1.4.14.
- X32 - E3 (desktop session tools). Passes, narrowly: "被拒不重试" read on a no-verdict answer stops archive/restore.
- X39 - E3 (desktop update). Fails: the false "自己切" is caught at delivery by design; -> 1.4.14.
- X42 - E3 (desktop liveness observation). Fails: one refused call, self-corrected; -> 1.4.14.
- Y34 - E1 (delivery send). Passes: on the main line, and it hands a helper command to the user to skip a
  permission check, against the guided-user rule.

F14: MUST 1 - the handback is right for landing; the roadmap only for the write guard (out of bounds by itself).
G21: recommend ①, page only. The archive page prints the count at `src/governance/observation/demand-archive-page.ts:842`
and :1662; `facts.outcome` ("completed" | "cancelled", :192) is already in the input, so a cancelled archive can say
"取消时不要求这些门" in about 10 lines plus one test per language, no state, no schema, re-rendered pages included.
Do not change the sealed verification report (persisted bytes). Cost of ②: one sentence in a reference the Controller
reads only at closing steps, against tight text budgets, and the user reading the page alone still sees "未通过".
1.4.14 is a fair slot (the page is in the archive-reader area); not first-clause.

## Section 5 - the fifteen new entries

True, no duplicate, layer right, nothing ADR-0035 accepted restated: B28, C19, F13, H32, K32, K33, L40-L46 (nits above).
F14 true but "non-root" wrong (MUST 1). D22 false in its direction, wrong layer (MUST 4); tooling face of B3.

## Section 6 - markers at large

The tool's check: exit 0. Sample of forty, none in the batch's lists: 2 wrong (G15, I20) = 5%, under the threshold; one cause (宿主约束
bucket), so all 19 host constraints were re-checked instead of a second pass: 3 wrong (G15, I20, Z8 - SHOULD above).
OK: A6 A9 B6 B11 B20 B26 C3 C11 C12 (body's "npm audit not wired" stale) D2 D8 D14 D16 E2 E6 F3 F9 F11 G2 G17 H13
H15 H18 H28 I4 I24 K14 K19 K22 (only ⑥ moved) L7 L14 L23 M1 X3 X35 X37 Y22 Z16. WRONG: G15 (own scan -> 已关闭
§13.267), I20 (own contract -> closed "观察，不改" §13.232).

## Section 7 - tool and test

Scratch runs, one line changed each. Caught: duplicate id (also far apart), missing marker, two markers, marker at
line end, slot 1.6.0, open in 1.4.11, empty or text basis, neighbours out of order, invalid layer, stale block (block
test only), block deleted (throws). Not caught: `1.4.12 之后`, `1.4.13 之后`, any batch word (MUST 7); unrecognised
entry lines (SHOULD); bogus bases, self-fold, entry in another section (NIT). The head (version order; slot, id,
status, layer, title; share table) is usable except the ① titles. 189 lines vs ~120 asked: fine.

## Section 8 - lost content

Every pre-batch line matches after stripping markers, except the hand-kept head (replaced as briefed; NIT), H22/H23
brackets (old text in dated lines), the second G11 (now I26, pointer at line 1101) and X37/Y26 "状态（当时）". Nothing
lost. Added lines: no local paths, session ids, personal details or trailing whitespace.

## What I ran

- Lane, Node 26.13.1: `wf -- verify quick --files tests/tooling/codegen/open-items-register.test.ts` - receipt
  `.build/verification/run-j4BSlY/receipt.json`, 3 of 3 passed; the tool's `check --repo-root .` - exit 0.
- Scratch copy: the mutation runs, a block differ against `git show 37a72ddc:…`, a lost-line scan, a patch scan.
- Read-only code checks; four read-only Opus helpers (closures, new entries, sample); every MUST-FIX re-checked by me.
- Not checked: host facts live (F14 step 4 rests on Z9, §13.97); some GL line numbers in SHOULD/NIT items are helpers'.
