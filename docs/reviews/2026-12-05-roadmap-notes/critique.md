# Critique of the post-1.4.11 roadmap draft (adversarial, read-only, committed HEAD bfc63043)

Keys: draft = `first-draft.md`; S/ = `docs/reviews/2026-12-03-studies/`; OI = `docs/references/open-items.md`;
P11 = `docs/reviews/2026-12-02-1.4.11-plan.md`; NV = `docs/reviews/2026-11-30-next-versions-plan.md`; BM = `docs/references/backbone-and-measurements.md`.
"read" = I opened the cited line; "inferred" = my reasoning, not run. Nothing was built or run.

## BLOCKING
B1. The real all-roles Demand (D9) moves by three versions, silently, against the draft's own principle.
- read: D9 is slotted "未开始（排在 1.4.10 之后）" (BM:128); the ruled sequence is "1.4.10 → real Demand → 1.4.11 in parallel"
  (NV:169). The draft puts it after 1.4.13 (draft:13, :41) and ruling 1 (draft:124-125) does not say a recorded slot moves.
- read: the draft's reason for its order is "越早走真实的 Demand，后面的排序越有依据" (draft:24-25); 1.4.13's forms are optional
  skills (S/s6:9-10), so nothing in 1.4.13 is a precondition for running a Demand. inferred: the order contradicts its rationale.
- Correction: ruling 1 names the D9 move explicitly and offers "D9 right after 1.4.12" as the default (B2 lists what 1.4.12 then needs).

B2. What would mislead D9 is not in 1.4.12: pod routing and the desktop transport.
- read: D9 is "测试那一半与 pod 第一次真实使用" (BM:128); the formal workspace runs on desktop (NV:8).
- read, all unaccounted by the draft: L06 G1 work goes to the primary pod's windows from a second pod's Controller (S/V4:91,
  "wrong place"); L11 G2 same root (S/V1:95); L12 E2 a pod Controller advances the primary Demand (S/V7:124); register H14 (OI:734).
  Desktop: L04 G3 an `unconfirmed` send filed as not sent re-arms and sends a second permit (S/V3:62); L04 C1 second session, old one
  left unbound (S/V3:57); L14 F4 a cleared desktop window has no edit guard (S/V7:14); X38 is absent altogether (B3).
- Correction: add L06 G1 + L11 G2 + L12 E2 (one root cause; ~2 sentences and a ~10-line default) and L04 G3/C1 (text + ~3 steps) to
  E3 or a small E4; the E3 boundary items L14 F2/F3 are the ones to drop for room (S5).

B3. Promises for 1.4.12 are dropped or moved without a list.
- read, dropped (no mention in the draft): X38 "desktop 一轮之后的第一个版本" = 1.4.12 (OI:1380); R33 → 1.4.12 (P11:39); X40 recovery
  parity "1.4.12" (OI:1389); D18 build `saved` in 1.4.12 (OI:492); L39 merge in 1.4.12 (OI:1200; only implicitly in s2's optional P4,
  S/s2:143).
- read, moved to 1.4.13 without listing: G19 "1.4.12 设计" (OI:679); H19 PostModelSwitch "1.4.12" (OI:752, P11:248); H22 (OI:759).
  Moved to 1.4.14 without a reason: the B22 fix (P11:38; one word at draft:42); L32 (OI:1163, only via T0a at draft:62).
- inferred: with D18/G19 gone, the 1.4.12 tmux rows on `next` (draft:86-87) read "not observed" in `wf live check` (s7 put R1-R3 first
  for this, S/s7:134-135); N's proof must rest on the `wf metrics next` replay.
- Correction: a move table (id, promised, new slot or "dropped, because") as in P11 §1, the standing practice (read: P11:201, NV:170).

B4. T0's credibility rule (draft:80-81) cannot be executed for three of its four named examples.
- read: the landing-rule differences are live, approved behaviour, not fixed defects; the approvals empty only when the helper rule
  is retired, now 1.4.14 (S/s8:123-126). There is no "commit before the fix".
- read: the `＠` fold was fixed in 1.3 batch 1 (OI:1411); inferred: the helper then had another layout, so back-porting the property is
  a project, not a check.
- read: "nine clears" never existed in a committed tree: the step cap was in B6's own draft and removed before the commit (B6 diff of
  `src/application/observation/cleared-session-link.ts`, comment "B6 的评审 S1"). inferred: a helper-vs-server differential cannot fail
  on a defect both sides shared before B6; read: s8's generator allows at most 2 hand-offs (S/s8:86), so it never builds a long chain.
- Correction: validity by planted mutants of the current code (re-introduce each defect as a small mutant; the property must fail),
  plus "every approval must be hit" for differentials (S/s8:121), run once per property outside the gate.

B5. T0c cannot land green before N and E, and it does not "find this class".
- read: P6 checks "a frontier whose template `decide` accepts" at the aggregate decider (S/s8:170). Most verified dead ends are
  refused elsewhere: capability services (`dependency-pending`, S/V4:105-110), window claims (S/V5:40-48), status and maintenance
  (S/V7:138-146), pods (S/V1:98-109), archives (S/V6:99-110). inferred: P6 sees perhaps 4-5 of the ~20; draft:27-28 overstates it.
- inferred: if templates do run capability decide (completion's coverage refusal, S/s4:57), P6 fails on HEAD for K29 until N lands,
  and the gate forbids skip/todo (`docs/standards/testing-standard.md` §6). The draft orders T0c → N → E and sends T0c's findings
  "进 E 批" (draft:72-73) with no expected-failure mechanism.
- Correction: T0c carries an expected-failure table keyed by register id that N/E must empty (a dead entry fails, like approvals);
  state which decide layer P6 calls; reword draft:27-28; or land T0c's route file after N.

## SHOULD-FIX
S1. Batch H rests on a misattribution. read: the write guard does the same discovery without reading the manifest and costs 71-74 ms
  against the observer's 78-80 ms (S/o6:128-131), so moving the manifest read saves ~6 ms, not ~40. read: o6's "~40 ms" is for its
  whole item 9 (a session→workspace index at binding, prune by name; S/o6:229-233); s2 left the hook walk unchanged on purpose
  (S/s2:74, :167). read: the manifest is read first only to stamp `artifactManifestDigest`/`artifactVersion` on records for staleness
  (`src/entrypoints/wakeflow-hook-observer.ts:368-384, 627-664`); reading it after `matchingWorkspaces` is safe (inferred) and ~40
  lines is plausible, but worth little. Move H to 1.4.14 with the index, or re-scope it as "measure import vs discovery first".
S2. 1.4.13 raises the reach of an unaccounted dead end. read: L09 D2 (prompt > 65,536 → cancel only, ~20 lines; S/V6:15, :35-54);
  forms make the testing decision longer (S/s6:112) and a differential step must state commits, inputs, invocation, normalisation,
  allowed and required differences (S/s6:54). Take L09 D2 in 1.4.12 or as 1.4.13's first batch.
S3. 1.4.14's oracle and inventories go stale. read: s2's differential uses the 1.4.11 bytes at `6c2de1ae` as oracle (S/s2:148-150);
  1.4.12 E3/H and 1.4.13 R4/R5 change those readers (draft:68-69; S/s7:61-62). inferred: s2's 28 pairs / 9 approvals and s3's 21
  differences must be re-derived against a 1.4.13 oracle. Same-code double work: L14 F2's equality test vs s2 P3 (the guard imports the
  deny table); L14 F3 `workspaceMatches` (s2 finding 4); L08 DE1 / L07 GP2 lookups vs s2 P1/P2 (`selectLanding`, the cleared rule);
  L03 D2 locator facts (s2 P3); L10 D1 archive check vs s3. Keep those rows for 1.4.14 or budget the re-derivation explicitly.
S4. "Sentences that lead into a dead end" have no batch. read: draft:95 says 1.4.12 fixes them; no batch D0..W carries text and none is
  listed. Candidates: L08 C1 (S/V5:105), L06 D1 text (S/V4:85), L10 C1 (S/V6:92), L04 G2 (S/V3:61). The fix batch's ~15 sentences
  are named nowhere I can read; list them so E and the text rule do not double them.
S5. E3's boundary items contradict standing rulings unless justified. read: ADR-0031 d.1 ("'它可能有用'不是理由") and d.3 (role gate
  and write guard "不再加层") (`docs/decisions/0031-defense-retention-rule.md`); protective items "只在现场遇到时再做"
  (`docs/reviews/2026-11-29-highlight-tracks-plan.md:49`). L14 F2/F3 need a misbehaving agent (S/V7:12-13). Register them by default,
  not "cut first if late" (draft:75).
S6. D0's risk control is false and its import re-bloats the register. read: the handoff pointer check covers only the README index of
  reviews/references, the latest gate-log section and the retirement table's links (`tooling/handoff/handoff.ts:328-378`); links into
  moved files are not seen, yet draft:102 says it "会守住". read: o3 aims at 1,446 → ~550 register lines (S/o3:231-232); ~110 imported
  rows at 3-6 lines undo much of that (inferred). Keep the V tables as evidence; register only rows deferred past 1.4.12, one line
  each citing V file and id with a slot. The 34,000-line archive move and the prose-count test are tidiness: move them to 1.4.15.
S7. T0a needs s8's CI change. read: CI rotates the model seed on every gate leg (S/s8:10-13); with ten properties a counterexample on an
  unrelated push turns the remote gate red (S/s8 §5 "CI"), and a red remote gate fails `wf handoff` (CLAUDE.md, Verification).
  Add "fixed seed in gate legs, a scheduled rotating job" and the test standard's new §5a to T0a.
S8. Rulings that are wrong or missing.
  - Ruling 4 contradicts ADR-0034 without naming it: "不进这一行的：…会话与窗口标识" (`docs/decisions/0034-local-usage-records.md:57`;
    also :53 "不写 pod 或窗口的标识"). A yes needs an addendum. It also omits the recorded alternative "窗口按配置里的槽认而不是标识" (OI:679).
  - Ruling 5's "取代 1.4.8 裁决里与之冲突的部分": the two rules do not conflict with "不定期试删" (NV:81), so a yes is ambiguous about
    whether periodic deletion is now allowed. Name the changed sentence or drop the clause; "代价大的当次就加" needs a named judge.
  - Ruling 6 reopens the 2026-11-29 shelving of the ledger verifier (highlight plan :49) with no real-use trigger; say so.
  - Ruling 7: CLAUDE.md names `capture` (CLAUDE.md:114, :117), so a yes edits CLAUDE.md/AGENTS.md (parity check); "93 秒" is CPU,
    not gate wall (S/o2:201).
  - Missing: s4's owner points (S/s4:199-211), above all U5, which ends "the whole Demand stops during an escalation" (a product rule),
    and the owner-aware `next`; ruling 2 silently assumes them. Missing: D0's three corrections to CLAUDE.md/AGENTS.md (S/o3:13-14)
    shown as exact lines. Missing: o1 G9, the README's second confirmation that no text offers (S/V4:153-154).
S9. 1.4.13 as sketched (draft:107-120). read: "no schema, state or tool change" holds for the forms (S/s6:9), not for 1.4.13: R3 adds an
  import result member (`schema:build`), R5 a new event kind with status/evidence exclusions (S/s7:60-62, :76-77); "已发布的读者都不用改"
  holds (S/s7:84-87). read: Codex is silent; s6 says Codex discovery is unmeasured, register the gap (S/s6:44, :119). inferred: P3 publishes
  into `.claude/skills`, which Codex does not read (Design text needs a host marker, E4 class); `git show <base>:<path>` yields SKILL.md only,
  not a verify skill's scripts; P3 files land in the tracked Test surface, a new published kind existing workspaces get only by reconcile.
S10. 1.5.0 is mis-described. read: its ruled content is the three merges (review lines, asking the user, re-delivery basis), K21 and the
  outward entry (NV:67, :169); draft:44 lists only s7 records and a per-role catalogue.

## MINOR
M1. N vs s4: s4 recommends two batches P1/P2 (S/s4:170-171); "4 rows" excludes U5/U3 effects and two scenarios "to be checked" (S/s4:189);
  the lab judgment pins may move and the smoke runs that experiment (S/s4:190). No persisted digest moves (S/s4:149-153, draft:93); the status
  schema gains `uncovered` and a blocker kind (S/s4:131, :177-178). After deployment, stale active pages make status name maintenance before
  the Demand (S/V7:138-141); draft:103-104 does not say so.
M2. Re-derive the "≤ 448" usage-line pin (`tests/entrypoints/wakeflow-tool-usage-record.test.ts:398`) for R1/R2 (inferred). M3. C7 is "两周，且不少于 5 条真实 Demand" (BM:110); draft:13 drops the second half.
M4. L01 F3 (crash after the intent, ~30-80 + crash-matrix points, S/V1:14) breaks draft:94's own rule; L12 D3 is borderline (S/V7:120).
M5. E2's "关闭途中的检出" matches no single row (L11 D1 is in the fix batch; L11 G1 or D3?); name ids for every E item.
M6. T0c's level-0 file is 2-4 s against the 1 s budget (S/s8:175-178; testing standard §2): class it level 1. M7. L08 D1's fix takes
  the evidence lock inside an import that holds a Demand scope; check lock order against ADR-0033 (inferred).
M8. Size: one stage by the rules (one gate) but ~1,100 runtime + ~2,500 test lines in 10 batches, open-ended via T0c; a version costs a
  gate, a tmux round, a walk, a fast-forward and a desktop round with the owner. Option (inferred): s6's forms into 1.4.12 (one batch in s6);
  D0's archive, T0b's selection completeness, T0c's route file and H to the readers version; D9 after 1.4.12: one fewer transitional version.

## Attack 2: verified CONFIRMED/PARTLY rows not accounted for (outside the fix batch, E1-E3 and N, no stated home)
Accounted: E1 = L07 DE1, DE2, GP3; L08 D1, D2, DE1. E2 = L12 D1-D3; L10 D1; L05 D1; L01 F3; L11 D2, E1. E3 = L03 D2, E3 (= L11 D3);
L14 F2, F3. N = L06 D2. Stated homes: every L13 row → Codex round (1.4.15); text-only misleading rows → 1.4.15 (draft:95). Home only via
a study: L10 DE1, DE2, C2 → s3 (1.4.14). Fixes that depend on 1.4.14 readers: L08 DE1, L07 GP2, L14 F2-F5, L03 D2, L10 D1/DE1/DE2, H.
| row | verdict | consequence | fix | read |
| --- | --- | --- | --- | --- |
| L01 F2 | CONFIRMED narrow | misleading message (crash race) | 1 line | S/V1:13 |
| L01 F8 | PARTLY | incomplete `next` after recover | ~15 | S/V1:19 |
| L11 C1 | CONFIRMED | misleading, every closing pod on Claude | 1 string | S/V1:90 |
| L11 A1 | PARTLY | one wasted step (desktop) | ~5 | S/V1:93 |
| L11 G1 | CONFIRMED spot | way out exists, status never names it (maybe E2) | ~20 | S/V1:94 |
| L11 G2 | CONFIRMED text | possibly work to the primary pod | 2 sentences | S/V1:95 |
| L02 D2 | CONFIRMED | stuck up to 30 days after a rollback | ~15-25 | S/V2:71 |
| L02 C1 | PARTLY | misleading; old server keeps writing | text, after D2 | S/V2:73 |
| L02 G1 | CONFIRMED | stuck, way out untold (manifest vanishes) | ~3 + 1 text | S/V2:76 |
| L02 G4 | CONFIRMED low | cross-pod restarts | text or ~10 | S/V2:79 |
| L03 E1 | CONFIRMED | stuck, way out untold (pod resume > 20 s; maybe E3) | 1 + ~20 | S/V2:132 |
| L03 C1 | CONFIRMED | misleading; possible early claim release | ~5 | S/V2:135 |
| L03 G1 | PARTLY | stray continue phrase | ~2 | S/V2:138 |
| L03 G2 | PARTLY | one extra read | ~4 + schema | S/V2:139 |
| L04 C1 | CONFIRMED | second desktop session, old one unbound | 2 text + ~3 steps | S/V3:57 |
| L04 G2 | CONFIRMED | no instruction after a refused mode step | 1 sentence | S/V3:61 |
| L04 G3 | CONFIRMED | possible second delivery (desktop) | 1-2 sentences | S/V3:62 |
| L04 G4 | CONFIRMED low | background session left running | ~6 + helpers:build | S/V3:63 |
| L05 C5 | CONFIRMED | misleading preview | ~3 | S/V4:18 |
| L05 X1 | CONFIRMED | quick preview unusable (unclosed fence) | ~2 | S/V4:20 |
| L06 D1 | CONFIRMED | planning admitted during escalation, text says refused | 2 lines | S/V4:85 |
| L06 D3 | CONFIRMED | crash: prompt names a missing package file | ~6 (small: draft:94 says take) | S/V4:87 |
| L06 D5 | PARTLY | misleading message | ~6 | S/V4:89 |
| L06 G1 | CONFIRMED | work delivered to the wrong pod | 2 sentences, ~10 | S/V4:91 |
| L07 DF2 | CONFIRMED | wrong message; with a crash a dead end | ~10 | S/V5:14 |
| L07 AS1 | CONFIRMED | resend risk on tmux | ~50 or a Y entry | S/V5:20 |
| L07 GP2 | CONFIRMED | wrong `callbackLanding`, redundant reissue (maybe E1) | ~15 | S/V5:22 |
| L08 C1 | PARTLY | stuck, cancel only, via the Controller's own text | 2 text or ~10 | S/V5:105 |
| L08 G1 | CONFIRMED | user never told nothing was observed | ~10 | S/V5:109 |
| L09 D2 | PARTLY | stuck, cancel only (prompt cap) | ~20 | S/V6:15 |
| L10 D2 | PARTLY | stuck until a plugin fix | ~4 | S/V6:91 |
| L10 G1 | CONFIRMED | closing question skipped or repeated (ordinary) | ~10 | S/V6:96 |
| L14 F4 | CONFIRMED | desktop cleared window unguarded | ~15 or X38 note | S/V7:14 |
| L14 F5 | CONFIRMED | outside prompt counted as a nudge | ~5 | S/V7:15 |
| L14 F8 | CONFIRMED | preview refused, no guidance (= L05 C3) | ~4 + generator | S/V7:18 |
| L12 D4 | PARTLY | misleading owner in status | ~6 | S/V7:121 |
| L12 D5 | CONFIRMED low | wrong pending package named | ~8 | S/V7:122 |
| L12 E1 | PARTLY | verify never ok after an update | ~5 | S/V7:123 |
| L12 E2 | CONFIRMED | pod Controller advances the primary Demand | ~3 text | S/V7:124 |
Count: 39 rows (3 may be meant by a vague E phrase: L11 G1, L03 E1, L07 GP2); text-sized rows may sit in the fix batch's ~15 sentences.

## What is right
- Ordering by "what a real Demand needs" (NV:169-170); N = s4 option (b), no persisted digest, no new event (S/s4:149-153), with U4 = L06 D2;
  harness before the merges (s8 §4; fast-check already pinned, S/s8:7); pass rules on the page, forms without thresholds (S/s6:35);
  one gate after the live rounds, no tag, no install. The producibility idea targets B6's cause (S/o2:219-221), but it must enumerate
  binding state too (B6's dead rule was an unbound session's end record), and "what consumers read" is best defined as the records
  the 121 hand-written test writes produce (inferred).
