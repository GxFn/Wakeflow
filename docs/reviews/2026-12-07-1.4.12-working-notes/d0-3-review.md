# Independent review of the D0 part 3 outputs (row dispositions and register lines)

Reviewed: `d0-3-row-dispositions.md` (167 rows, read at `37a72ddc`) and `d0-3-register-lines.md` (U1-U61), against
the repository at HEAD `63807aed` (clean tree; the two K30 commits after `37a72ddc` touch none of the cited lines that
were checked). Read-only; nothing was built or run. Inputs read: `d0-3-brief.md`, the roadmap sections 2-4 and 8,
ADR-0035 item 2, `verify-brief.md`, V1-V7 in full, the L files where a row needed them, `critique.md` lines 110-165,
`docs/references/open-items.md` by subject. Parts of checks 2, 5 and 6 were done by helper agents that read the code;
their results were read and the decisive ones re-checked (L05 C1 owner line, L05 C3 sentences, the README promise,
the placement of `capabilities/observation`, L02 D2's mechanism).

What was checked in full: check 1 (all seven V files, every row), check 2 (all 33), check 3 (all 59 rows placed in
1.4.12), check 4 (all 72 moved rows), check 5 form, slot and duplicates (all 61), check 6 (all ten). Sampled: check 5
truth at HEAD, 29 lines: U2, U7, U9, U10, U11, U12, U15, U17, U19, U21, U27, U28, U31, U32, U34, U35, U36, U37, U39,
U40, U46, U47, U49, U52, U54, U56, U57, U58, U61 (every line review is represented).

## Check 1 - completeness

- **Clean for the rows the V tables judged.** Per V file and line: V1 L01 8, L11 10; V2 L02 11, L03 14; V3 L04 8,
  L13 14; V4 L05 11 (8 + body G2, G4, G7), L06 14 (G4 split six ways, G2 from the body); V5 L07 13, L08 12; V6 L09 14
  (G6 split two ways), L10 12 (G2 split three ways); V7 L12 18 (G2 from the body), L14 8. Total 167, matching the
  table; no row missing, none doubled, every verdict (成立 / 范围更窄 / 推翻 / 未定) matches its V row.
- **Finding 1.1 - the "not judged" list is incomplete.** The table's section "核实表没判、不列行的" names L01 F9-F11,
  L04 A1, L08 G6, L11 G3-G7 and "A、S 类". It omits ten GAP-class findings that no V file judged (the verify brief only
  required GAP items that claim "no test reaches this"):
  L05 G1, G3, G5, G6, G8 (`L05-requirement-authoring.md:96-145`); L06 G3, G5, G6 (`L06-claim-and-planning.md:122-150`);
  L09 G4, G5 (`L09-test-half.md:127-131`). Two of them may be of the first clause's kind and are unverified:
  L05 G1 (rated Medium: the page the user confirms omits `supersedes`, i.e. that this apply withdraws another package,
  and `supplements`, `parked.trigger`, `taskPlanReview`) and L05 G3 (superseding an already claimed package gives no
  signal; the Controller may claim the correction as a fresh Demand). L05 G8 is the registered H25 residue.
  The row should say: list these ten ids in the section, and the maintainer decides whether to verify them (at least
  L05 G1 and G3) before the table is offered as proof that nothing fell through.
- Note 1.2: V1 did partly judge L01 F11 ("F11 text location checked: true", `V1-L01-L11.md:20`, body `:75-78`); the
  table calls it not judged. Harmless; check 6 below confirms it.

## Check 2 - the 33 "1.4.11 已修" rows

31 settled at HEAD, 2 only partly fixed; none miscited to the point of being wrong.

- **L05 C1 (V4) - partly fixed.** Text, tool description (`src/capabilities/requirement/contract.ts:30`), Design Step 4
  (`assets/agent-text/skills/wakeflow-design/SKILL.md:106-110`) and the request schema description are done. Not done:
  the one-line owner change V4 lists in the fix size (`V4-L05-L06.md:14`, "owner change 1 line"):
  `requirement-publication-apply` still has owner `user` (`src/kernel/next-projection.ts:148`). Row should say: 已修一半;
  the owner half gets its own 去处 (rule ④, misleading `next` owner the B7b text now overrides: `登记：1.4.14`, or a
  stated decision that `user` is correct).
- **L09 G6① (V6) - partly fixed, citation off.** Import-level tests exist for D1
  (`tests/capabilities/result-review/test-review-step-coverage.test.ts:145`), F1 (same file `:211`) and flaky-then-escalate
  (`test-contract-replacement-routes.test.ts:224`). The row cites `decide.test.ts:1051`, a pure unit test. No
  import-level test covers C1 (a remediation retest whose report omits steps that carry a baseline). Row should say:
  已修三项; the C1 part goes with H29 in 1.4.12 E1 (the same rule change), cite the three import tests.
- Citation corrections (fix is real, line wrong or incomplete): L04 D1 - `endpoint/decide.ts:57-63` is the field's doc
  comment; the logic is `src/capabilities/endpoint/decide.ts:280` and `endpoint/service.ts:798-805`. L09 D1 - add the
  import-level test `test-review-step-coverage.test.ts:145`. L09 D3 - test lines are `:224` and `:313`.
- Wording: L06 D4 and L06 G4③ say "被取代的需求包"; the superseded thing is a task package (`requiredEvidenceKinds`
  lives on task packages; the test plans a `lineage: replacement` package, `required-evidence-gate.test.ts:95-111`).
  Should read 任务包.
- The table's flagged doubts resolve as: L06 G4③ settled (test builds the replaced package); L08 C1 and L12 G1 are
  text fixes, but text was the fix V5/V7 proposed (L12 G1's code path still refuses only a switched window,
  `src/capabilities/delivery/service.ts:979-1010`); L14 F1 code settled on both transports, host legs in F12 as stated.

## Check 3 - rows placed in 1.4.12

All 59 are named by a roadmap row or addendum, are one of the nine marked maintainer additions (L01 F5, L05 C4,
L10 DE2, L10 G2②, L10 D2, L10 C2, L04 G1, L04 G4, L11 A1), or are a test-gap part riding on a named row under
roadmap line 293 (L06 G4①②④, L09 G6②, L10 G2③, L12 G3). Two exceptions:

- **L05 C3 (V4) -> E2: not named, and the equivalence the row relies on does not hold.** The row takes E2's "L14 F8"
  as L05 C3 (`critique.md:158`). L14 F8's fix is refusal guidance for `privacy-violation` / `output-boundary`. L05 C3
  is the Design text that says nothing checks paths, still at HEAD: `assets/agent-text/skills/wakeflow-design/SKILL.md:48-50`
  ("the other two nothing checks for you") and `wakeflow-design/references/requirement-package.md:346` ("It does not look
  at paths"). An E2 implementer working from the roadmap line would fix L14 F8 and leave these sentences. By rule ④
  (main line, leads Design into L14 F8's refused preview) E2 is the right place; the row should say "1.4.12 E2,
  维护者点名" with the two sentences cited, or the E2 brief must list L05 C3 by id.
- **L06 G4⑤ (V4) -> W: the destination does not settle the finding.** The finding is "multi-repository Demand not in
  the scenario chain" (a test gap). W's tmux round row (roadmap line 294) is a live check, not a chain scenario; the
  chain half stays in register D4, as the row itself says. Row should say: `登记：<D4's slot>` (existing entry D4),
  with the W live row noted as partial cover.

## Check 4 - rows moved past 1.4.12, rule applied independently

I reach the table's clause and slot for 70 of 72 (the two exceptions are L02 D2 and the README half of L06 G2).
Differences and points the table did not raise:

- **L02 D2 (V2) / U56 - the ruling rests on a wrong mechanism (first-clause consequence).** The row and U56 say an
  older artifact "cannot read" newer records and that the T0a property ("future keys and unknown event names" in hook
  records) guards later readers. V2's evidence (`V2-L02-L03.md:83-93`) is different: `readRuntime` takes the newest
  `sessionStartArtifactVersion` over every session read, bound or not, ended or not
  (`src/capabilities/observation/service.ts:762-790`, `src/application/observation/workspace-observation.ts:604-668`),
  and any newer version makes the running one `superseded`; retention 30 days (`src/kernel/hook-observations.ts:299`).
  The records are readable; the version comparison is what blocks. The T0a property does not touch that comparison.
  Two consequences for the ruling: (a) a forward fix exists (V2: ~15-25 lines, count only live bound sessions), and it
  protects every later rollback, so "往回也修不了" is true only of rollbacks to versions before such a fix; (b) L02's
  own title names a second trigger the ruling does not address, "two installs at different versions"
  (`L02-plugin-update.md:49`), which is not a rollback. Consequence is stuck up to 30 days with no allowed exit. My
  reading: clause ① if two installs count as plausible, else register with a version (the fix is small and forward),
  not `等真实发生`. Must be re-ruled on the correct mechanism; U56's sentence must be rewritten in any case.
- **L06 G2 / U11 - the README half is a decided action filed as "等真实发生".** Ruling 7 (roadmap lines 339-340, 345)
  decided to delete the README promise; only the switch's entry point waits for a real need. The promise is still
  shipped: `assets/agent-text/README.md:65-66`, `README.zh-CN.md:48`. Row/U11 should split: the deletion gets a slot
  (a one-line text deletion: D0's untrue-statement pass or E2; by rule ④ at latest 1.4.14), the entry point stays
  `等真实发生`.
- **L05 C1 owner half** (see check 2) currently has no 去处 at all.
- Concurrence, recorded so the reviewer of record is explicit: by the rule as written L13 DE1 and L13 G1 are clause ①
  and L13 C3 is clause ④'s "main line, dead end", i.e. 1.4.12; the roadmap (line 189) and the maintainer moved them to
  the Codex round of 1.4.14 deliberately. Since real use starts after 1.5.0 and 1.4.14 precedes it, no ordinary-use
  exposure follows; I report it as an override, not an error. Same for L14 F3 (V7 reach "specific but plausible",
  roadmap line 276-277 ③) and L07 AS1.
- Notes (no change asked): L04 C3 is borderline - obeying "never archive a pod's window while the pod is open"
  (`references/desktop-flow.md:213`) leaves a stale product window that holds work in an open worktree pod with no
  exit (the exit at `:294-305` is archive and restore); specific reach, so ④ / 1.4.14 stands. L10 DE1 uses ⑤ for its
  version although the table's own convention files ②-only rows under `等真实发生`; acceptable because ⑤ applies.
  L02 C1's code half "after D2" (C6) now waits on a row filed `等真实发生`; C6's slot should say so.

## Check 5 - register lines U1-U61

Form: all 61 match the prescribed form and cite a V file and row (scripted check). Slots: every slot equals the row's
去处 in the table (scripted). Every `登记` row of the table is covered by a U line or by the existing-entry list.

- **Partial duplicates of OPEN entries (errors):**
  - U45 (L13 C5) - C6 (`open-items.md:342`, open): same mechanism, the old server reads only its own manifest; U45 is the
    Codex instance. Should be a note on C6.
  - U54 (L14 F6), and partly U55 (L14 F7) - K15 point ① (`open-items.md:1037`, open) already records that the scan is
    credentials-only, handles and other absolute paths pass, and the request boundary refuses home/workspace paths;
    U54 is the shipped text contradicting that. Should be a note on K15.
  - U59 (L05 G2) - K27 (`open-items.md:1066-1070`, open): same reader (`delegatedItems` read only the source
    `requirement.md`); U59 is the `landing.md` half. Should be a note on K27 (same `等真实发生` slot).
- **Overlaps with CLOSED entries (name the entry or note it there):** U5 - Z1 residue (`:1602`); U12, U17 - H6 (`:745`,
  the paragraph criticised is H6's fix text); U14 - Z6 (`:1607`); U16, U42 - I19 (`:934`, fixed the skills only);
  U25 - H11 (`:765`); U27 - H9 (`:757`, code changed, `test-execution.md` not); U30 - Z4 (`:1605`, U30 is a consequence
  of Z4's fix); U31 - B21 (`:280`, same journal dead-end class); U52 - Z9 (`:1610`, Z9's "landing unaffected" is false
  in this case).
- **Sentences not true as written at HEAD:**
  - U56 - see check 4 (mechanism and the T0a claim are wrong).
  - U21 - "换键或改了措辞会被当成新的导入" is false: a new key is refused `target-phase:result-reported`
    (`src/capabilities/result-review/service.ts:961-964`), a reworded body under the old key `idempotency-mismatch`
    (`src/governance/demand/demand-append.ts:312-323`). Should say the replay is refused, and the text does not say why.
  - U47 - "Controller 释放认领时造不出来" overstated: the `codex-thread` shape is in the binding-registration request
    schema (`:377-388`); missing is any description of when and how to observe its status.
  - U54 - incomplete: should add that other absolute paths and every handle pass with nothing refusing them
    (target `SKILL.md:94-96` states the boundary correctly; `wakeflow-target/references/craft.md:161-163` does not).
  - Loose, should tighten: U35 (the code comment ties the permission-mode item to the 1.4.9 round, not 1.4.10);
    U36 (the general rule at `windows-and-pods.md:88-90` already covers gone windows; V7 C3 was PARTLY).
- **Layer against the ADR-0035 placement table (`capabilities/observation` is 核心):** U36 and U37 (fix in
  `src/capabilities/observation/service.ts:1018-1035`, `observation/decide.ts:315-322`) and U57 (`observation/service.ts:2149-2160`)
  are tagged 执行组; by the table they are 核心. U39 is tagged 层外, but the code its sentence describes is
  `src/application/observation/workspace-observation.ts:969-977` (核心). U56's code is split between
  `capabilities/observation` (核心) and the maintenance guard in `capabilities/workspace` (层外): 混合.
- **Register ids named in lines:** U49 "E2（形状）已关闭" should read "E2 已关闭，真实的发送返回形状仍未核实"
  (`open-items.md:522`). U3's "X18 相关" is thin: X18 (`:1466`) is about the first-run setup session, not a transport
  switch.
- **Tags:** U9 is a wrong refusal code (`capacity` mapped to `io-failure/ledger`, `requirement/service.ts:223-224`):
  [低 / 缺陷], not 说法. U17's 中 is generous (V5: mangling rare, risk is a resend when a hook did not fire): 低 is
  defensible.
- **File form:** the line "共 55 行" (`d0-3-register-lines.md:67`) is stale; there are 61. U56-U61 are appended after
  U55 and break the "line-review order" numbering the brief prescribes; renumber before the ids become register ids,
  or state the exception.
- Truth spot check otherwise: U2, U7, U9, U10, U12, U15, U17, U19, U27, U28, U31, U32, U34, U37, U39, U40, U46, U49,
  U52, U57, U58, U61 true at HEAD (U32 is softened by `review-and-completion.md:147-148`).

## Check 6 - the ten ids no verification table judged

Verified at HEAD `63807aed` by the method of `verify-brief.md`. None was touched by any batch since the reviews
(B6, B7a, B7b, B8, B9, K30); none has a register entry. Verdicts: 4 confirmed, 5 narrower, 1 unclear.

| 行 | 核实结论 | 去处 | 依据 |
| --- | --- | --- | --- |
| L01 F9（本次核实） | 成立：手改过的托管块、不安全的私有权限、读不出的窗口投影只报阻塞（属主使用者、没有工具），没有文字告诉使用者怎么做 | 1.4.12 E2 | 规则②（要手改才触发，修法 3-6 行文字）；`references/workspace-maintenance.md:89-94`、`src/kernel/next-projection.ts:161`、`src/workspace/managed-integration/wakeflow-managed-text-history.ts:10`（注释自己写着只剩手删）；没有登记条目（C5 是渲染漂移，已关闭）；要维护者点名 |
| L01 F10（本次核实） | 成立：reconfigure 要完整的配置，文字说“经工具读回”，却没有工具返回它 | 登记：1.4.14 | 规则④（agent 读盘上的文件就过去了，不是死路）；`references/workspace-maintenance.md:18-19`、`:60`，`wakeflow-maintenance-public-request.schema.json:91-99`，`wakeflow-status-result.schema.json:53-92`；没有登记条目 |
| L01 F11（本次核实；V1 只核对了文字位置） | 成立：旧传输留下的会话归使用者关掉，这句话只在 tmux 工作区不读的 desktop 参考里 | 登记：1.4.14 | 规则④；`references/desktop-transport.md:16-18` 对 `references/workspace-maintenance.md:56-59`；没有登记条目，可并进 U3（L01 F7） |
| L04 A1（本次核实） | 范围更窄：desktop 的行丢掉宿主的 `needs_input`，会话读作 busy 时“等使用者”的 hook 记录被打折，窗口在等、判断却是正常；落到 busy 还是 idle 取决于宿主与映射哪个字段 | 1.4.12 E3 | 规则①（有出路没人被告知；一次性提问或不在 auto 模式的窗口就会撞到）；`src/application/observation/window-judgment.ts:194-196`、`src/hosts/claude-code/claude-code-window-transport-ports.ts:272-277`、`claude-code-desktop-session-classification.ts:40-48`、`references/desktop-transport.md:34`；没有登记条目；宿主那一半在 W 的 desktop 一轮核对；要维护者点名 |
| L08 G6（本次核实） | 范围更窄：accept 只收 `passed` 的检查、escalate 要 `mismatch`/`unresolved`，参考里没写；拒绝点名字段，代价是多一次调用 | 登记：1.4.14 | 规则④；`controller-implementation-review-decision.schema.json:262-271`、`:356-361`，`references/review-and-completion.md:182`、`:234-238`，`src/capabilities/result-review/service.ts:269-276`；G13 同一类，只部分覆盖 |
| L11 G3（本次核实） | 范围更窄：分支的处置只在关闭途中存在于配置里，关闭完成就删掉，预览也不显示分支名；分支名在 status 里有 | 登记：1.4.14 | 规则④；`src/capabilities/pod/service.ts:536-550`、`:568`，`references/windows-and-pods.md:323-324`；没有登记条目 |
| L11 G4（本次核实） | 范围更窄：并行的 pod 共用 Design 与 Test 的 surface 和固定文件名，草稿可能被覆盖；确认那一步能拦住错误的发布 | 登记：1.4.14 | 规则④（每个技能一句）；`src/capabilities/pod/decide.ts:50-68`，`wakeflow-design/SKILL.md:39,77`，`wakeflow-test/SKILL.md:87-88`；没有登记条目；另一种读法见下 |
| L11 G5（本次核实） | 范围更窄：Test 窗口先于产品登记启动就缺附加目录，执行摘要不变、没人发现；只在违背文字次序或混合宿主的 pod 里出现，投递仍给出路径 | 登记：等真实发生 | 规则③（要 Controller 违背写明的次序）；`src/workspace/window-runtime/wakeflow-window-launch-intent.ts:150-160`、`:229-247`，`src/capabilities/delivery/service.ts:332-338`；没有登记条目 |
| L11 G6（本次核实） | 未定：发出去的处置命令没有测试执行过；1.3.1 与 1.4.3 的三轮关 pod 已在带 `git -C` 的构建上，但门日志没记用的是哪条命令 | 1.4.12 W | W 的 pod 关闭那一行原样记下命令，或补一条执行这条字符串的测试（约 20 行）；`src/governance/pod/worktree-disposal.ts:28-35,85-93`，`tests/scenarios/wakeflow-scenario-acceptance.chain.ts:4562`；Z12 已关闭；要维护者点名 |
| L11 G7（本次核实） | 成立：pod 的几个阻塞码参考里没解释；关闭完成在写配置与退役回执之间崩溃留下的孤儿回执让同一检出被拒为 `worktree-occupied`，`recover` 能清却没人被告知 | 1.4.12 E3 | 规则②（要崩溃才触发，修法 3-5 行文字）；`src/capabilities/pod/service.ts:568-582`、`:637-645`，`src/governance/pod/pod-worktree-receipts.ts:718-733`，`references/windows-and-pods.md:298-299`；与 E3 的 L11 G1 同一段文字；没有登记条目；要维护者点名 |

Readings to note: L11 G4 has a second reading - a silently overwritten working draft is data loss, and two Design
windows in parallel pods is a supported, plausible sequence, which would be clause ① (E3). I picked ④ because the
confirmation step catches a wrong publish and the draft can be rewritten; the maintainer may rule otherwise. L04 A1's
reach depends on host behaviour: windows run in `auto` mode, so permission prompts are rare; a one-time question is the
realistic trigger.

Proposed register lines:

- **U62** [低 / 说法] 〔开放｜1.4.14｜层外〕 reconfigure 要完整的 `desiredConfig`，参考却说“经工具读回、送当前配置”，没有工具返回完整配置，agent 只能读盘上的 `wakeflow.config.json`（核实表 本次核实 的 L01 F10；规则④）
- **U63** [低 / 说法] 〔开放｜1.4.14｜层外〕 切换传输之后旧传输留下的会话归使用者关掉，这句话只在 tmux 工作区不读的 desktop 参考里，desktop 切到 tmux 之后没人提那些侧栏会话（核实表 本次核实 的 L01 F11；规则④；与 U3 同一处，可并入）
- **U64** [低 / 说法] 〔开放｜1.4.14｜核心〕 实现评审决定的两条规则只能靠被拒学到：accept 只收 `passed` 的检查，escalate（包括 rework 刹车之后那一次）要 `requirementAlignment` 为 `mismatch` 或 `unresolved`；目标技能也不提 `commitExpectation` 与 `disposition`（核实表 本次核实 的 L08 G6；规则④；G13 同一类）
- **U65** [低 / 缺口] 〔开放｜1.4.14｜混合〕 pod 关闭时记下的分支处置只活到关闭完成就随配置删掉，关闭预览也不显示分支名，参考却把这一步说成“说明工作结果的那一步”（核实表 本次核实 的 L11 G3；规则④）
- **U66** [低 / 缺口] 〔开放｜1.4.14｜混合〕 并行的 pod 共用 Design 与 Test 的 surface 和固定的草稿、清单文件名，两个 Design 窗口同时起草会互相覆盖，技能里没有按 pod 或需求分目录的说法（核实表 本次核实 的 L11 G4；规则④）
- **U67** [低 / 缺陷] 〔开放｜等真实发生｜执行组〕 Test 窗口先于产品窗口登记启动时缺 worktree 附加目录，执行摘要不含回执路径所以不漂移，回执只按本宿主读，没有路线或拒绝（核实表 本次核实 的 L11 G5；规则③：要 Controller 违背写明的启动次序）

(If U56-U61 are renumbered into line-review order, renumber these after them.)

## Summary

### Must fix before the table is committed

1. Check 1: the "not judged" section omits L05 G1, G3, G5, G6, G8, L06 G3, G5, G6, L09 G4, G5; list them, and decide on
   verifying L05 G1 (Medium, confirmed page omits `supersedes`) and L05 G3 before claiming nothing fell through.
2. Check 6: add the ten rows above and U62-U67; the four 1.4.12 placements (L01 F9 E2, L04 A1 E3, L11 G7 E3, L11 G6 W)
   need the maintainer's word like the nine of today.
3. L02 D2 / U56: mechanism misdescribed (version comparison, not unreadable records), T0a does not guard it, the
   two-installs trigger is unaddressed; re-rule and rewrite U56.
4. L05 C1: not fully fixed (`src/kernel/next-projection.ts:148` owner `user`); mark partly and give the owner half a 去处.
5. L09 G6①: partly fixed (no import-level test for C1); cite the three import tests; the C1 part goes with H29 in E1.
6. L05 C3: the E2 roadmap line does not name it and the L14 F8 fix leaves `wakeflow-design/SKILL.md:48-50` and
   `requirement-package.md:346`; name it in E2 explicitly.
7. U45, U54 (with U55), U59 partly duplicate open entries C6, K15 ①, K27: turn them into notes on those entries.
8. U21 (false clause), U47 (overstated), U54 (incomplete): correct the sentences.

### Should fix

- U11 / L06 G2: split the README deletion (decided by ruling 7, `assets/agent-text/README.md:65-66`) from the
  `等真实发生` entry point and give it a slot.
- L06 G4⑤: W's live row does not close the chain gap; file under D4.
- Layers: U36, U37, U57 -> 核心; U39 -> 核心; U56 -> 混合.
- Name the closed entries in U5, U12, U14, U16, U17, U25, U27, U30, U31, U42, U52 (or make them notes there).
- U49 wording on E2; U3's X18 link; U9 tag (缺陷); U17 severity; U35, U36 tighten.
- "共 55 行" -> 61; U56-U61 out of line-review order.
- L06 D4, L06 G4③: 需求包 -> 任务包. Citations: L04 D1, L09 D1, L09 D3.
- C6's slot: its code half waits on L02 D2, now `等真实发生` (or whatever the re-ruling gives).

### Notes

- L13 DE1, G1, C3, L14 F3, L07 AS1: by the rule as written the first three belong in 1.4.12; the roadmap and the
  maintainer moved them deliberately and 1.4.14 still precedes real use. Recorded as an override, not an error.
- L04 C3 is borderline (obeying one of the two rules leaves a stale pod window holding work without an exit); ④ stands
  because the reach is specific.
- L11 G4 has a clause ① reading (draft loss with parallel pods); L04 A1's reach depends on host behaviour, check in W.
- L01 F11 was partly checked by V1 (text location), not wholly unjudged.
