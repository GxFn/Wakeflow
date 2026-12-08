MUST-FIX 1 / SHOULD-FIX 8 / NIT 8

# 1.4.12 T0a - independent review

Read: the brief, the review checklist, the testing standard, t0a-brief, study s8, the handback, the 13 staged files, and the code on
both sides of each property. Every break ran in a scratch clone of the lane worktree; the lane itself was never written.
Paths are relative to the lane worktree; line numbers are the lane's.

## Findings

### MUST-FIX
M1 privacy model: a changed test without a level header - tests/kernel/privacy-model.test.ts:1-19
- The batch changes the file (+26/-28); no header names its level (the only JSDoc, :19, describes the model).
- Rule: CLAUDE.md "A new or changed test names its level in the file header"; docs/standards/testing-standard.md:51 (a file
  without a header gets one when it is changed). The nine other test files of the batch name theirs.
- Fix: a two-line file header, e.g. `级别 0（纯逻辑）：隐私扫描的命令模型（§13.169；T0a 起经 fc.check 与落盘）`.

### SHOULD-FIX
S1 #1 never builds a clear chain of two links - tests/hosts/claude-code/claude-code-cleared-session-rule-property.test.ts:75-88
- Every injected handoff starts at A (`s: 0`, :82); A -> B -> C on one process never appears. Instrumented in the clone: chains of
  two or more links in 0 of 1000 runs at the gate seed and 0 of 50,000 (seeds 1-5 x10); two clear ends on one process in 10 of 1000.
- Break J survives the gate seed and all 50,000 runs: `clearChainReaches` (src/application/observation/cleared-session-link.ts:219)
  returns false after one step - the shape of the B6 S1 defect. The header claims it (:18): "对任何记录、绑定集合与输入次序…".
- Break C (server predecessor tie-break `end.key > best.key` -> `<`, cleared-session-link.ts:264) is caught only at run 992 of
  1000 (seeds 1-10: runs 35 to 514), about 0.5% of runs.
- Fix: a chained template (A->B->C on one pid, plus a handoff starting at a non-A session), its count asserted like `linked` (:142).
S2 #2 never reaches the permit-id cap - tests/hosts/claude-code/claude-code-helper-prompt-rules-property.test.ts:33-40
- IDS holds three valid ids (the 4th has version 1, the 5th is upper-case); the cap is 4 (assets/shared/prompt-rules.mjs:71).
- Break A (cap 4 -> 5) survives the gate run and 50,000 runs at seed 7. Header claim (:20): "许可标识两边处处相同".
- Fix: two more valid ids, and a fixed example with five distinct permit lines.
S3 #4 counts approval ① only in total - tests/tooling/metrics/landing-rule-differential.test.ts:85-98, :120, :128
- Gate seed: ① hit 116 times; verdicts digest 255, identity 101, not-landed 144. Two identity-branch breaks survive because ① is
  still hit through the digest branch: B, the server's identity branch with `findLast` (src/kernel/prompt-digest.ts:98); B', the
  census copy's identity branch with `find` (tooling/metrics/workspace-census.ts:388).
- By reading (not run): claude-code-landing-conversed-rule.test.ts ties the copy to the published helper, but its only
  recorded-twice vector (:349) matches by digest; nothing ties the copy's identity tie-break.
- Fix: tally ① per `server.match`, require both above 0; add an identity-twice vector to the conversed-rule test (outside T0a).
S4 unnamed options apply WAKEFLOW_MODEL_PATH without WAKEFLOW_MODEL_ONLY - tooling/testing/model-options.ts:37, :59
- Reproduced: a focused replay of a named property over tests/kernel also runs the privacy model with the copied path, which fails
  with "Unable to replay, got wrong path". The handback reports it (last bullet) and keeps it for receipt compatibility.
- Fix: the unnamed shape drops `path`/`replayPath` when ONLY names another property; receipt fields unchanged.
S5 #11 has no property for a blocking screen - tests/application/observation/window-judgment-product.test.ts:149-211
- Break E2 survives: the awaiting-user row holds on `recordsSayAwaitingUser(facts)` only (src/application/observation/
  window-judgment.ts:323), so a present registered window showing a dialog, menu or typed input with no "awaiting" record falls
  to `nominal`/`none` instead of asking. (Break E, `dialog: null` at :170, is caught, but only via the restart property.)
- Fix: a property that a blocking screen on a registered, present, non-self window yields ask-user with that screen as reason, or
  a named exception; check it against the table first - a stale window on a transport without helper restart and with no work in
  flight returns `none` by design (window-judgment.ts:252-253).
S6 the remote gate rotates the seed - .github/workflows/verify.yml:66 (`WAKEFLOW_MODEL_SEED: ${{ github.run_number }}`)
- Confirmed; it contradicts the roadmap's T0a row and the wrapper's own header (tests/support/property.ts:8-9, "门里固定").
- Other readers: tests/tooling/verification/ci-workflow.test.ts:59 (pins the rotation; :48 uploads `.build/model/*.json`),
  tooling/verification/export-ci.ts:72, tooling/verification/verify.ts:228 (receipt), tests/tooling/verification/verify.test.ts:137
  (default 20261003; not named by the handback), tests/support/model-counterexample.ts:7 (header calls the CI seed rotating),
  docs/references/maintainer-tools.md:169, :174 (stale: persister location, "path from the failure text", no SCALE or ONLY).
- Fix (maintainer): fixed seed at verify.yml:66 with ci-workflow.test.ts:59, model-counterexample.ts:7 and the doc together.
S7 a gate receipt does not show WAKEFLOW_MODEL_SCALE - tooling/verification/verify.ts:228
- The receipt records the unnamed shape (seed, numRuns, path). A gate run with SCALE=1000 looks normal and `wf timings apply`
  would take its inflated durations - a consumer the batch's new variable did not reach.
- Fix: record `scale` (and ONLY) in `modelTests`, or let the gate and sandbox profiles refuse SCALE != 1, ONLY or PATH.
S8 #5/#6: the cases that matter depend on the seed - tests/kernel/hook-observations-forward-property.test.ts:125, :175, :224
- 12, 10 and 8 runs with no fixed examples; nothing forces `__proto__`, the 13-40 character keys (:50-69) or the real-record
  copy with an unknown event (`bytes: null`, 1 in 6 per stray, :142; 1 of 24 strays at the gate seed) into those runs.
- Break D (`since` `<` -> `<=`, src/kernel/hook-observations.ts:1017) fails at run 1, but through the deterministic checks :121-122.
- Fix: `examples` with a `__proto__` key, a 40-character key, a real-copy stray `session-start-` in the day folder and one flat.

### NIT
N1 The replay line prints a literal `<file>` - tests/support/property.ts:38. Fix: interpolate `t.filePath`.
N2 #2's approvals name no id - helper-prompt-rules-property.test.ts:21-29, :67-80. Empty/over-limit is the kernel's documented
   domain (src/kernel/prompt-digest.ts:6-11, §13.97 D3): cite it. Ill-formed rests on the helpers' strict UTF-8 decoding, read in
   code and stated in the header, with no kernel or register text: cite it, or register it with the #3 fix.
N3 #9's expected anchor uses the function under test - markdown-sections-property.test.ts:95 (`normalizeMarkdownAnchor`): that
   field compares a copy with itself. Drop it from the model or pin a few literal anchors.
N4 #9 never writes an H1 in mid-document (:36, :62-64, :74): only in the preamble, and `# fake` only inside fences.
N5 #7's corpus (snapshot-replay.test.ts:26-30) never has `delivery.delivery-rearmed`, `lifecycle.demand-continued` or
   `review.product-defect-remediation-authorized`; all 70 events are eventVersion 1 (no upcast on a restored tail); one of 69
   commits holds two events. Register a wider golden stream for later.
N6 #3 writes the binding file by hand (hook-observer-prompt-facts.test.ts:45-63); the record goes through the real observer, so
   RC-26 holds - the binding is the observer's gate input.
N7 Size, 1,300 lines against about 700. Cut: `hook-record-order` (~35), the list half of #9 (~40), header prose, and
   `sinceLatestEnd`, duplicated in cleared-session-rule-property.test.ts:106 and cleared-session-rule.test.ts:45 (move to a
   fixture). Keep: #11's product builder, #4's tallies, #2's fixed examples.
N8 #11 took 808 ms in my tier 0 run against level 0's 1 s budget under gate load (enumeration ~110 ms, the rest is module load):
   expect it on the D9 list. #5/#6 4.2 s and #7 2.6 s are well inside level 1's 20 s.

## Settled questions
- #3 defect: real. `promptFacts` (src/entrypoints/wakeflow-hook-observer.ts:256-271) wraps all three facts in one try; a scratch
  test through the real observer records `[null, null, null]` for `"x\ud800\n- permitId: <id>"`. Fix: ~5 lines (separate try
  around `computePromptDigest`), verified in the clone. Reachable: a JSON `\ud800` escape on stdin; a Wakeflow delivery prompt is
  well formed, so a host would have to split a surrogate pair - not observed. Cost: no digest and no ids, so the delivery never
  lands, and the prompt counts as an outside prompt (src/governance/result/target-session-prompts.ts:179-182), which after an
  earlier landing blocks the `stalled` -> continue row. Register it; under 10 lines, for the next batch touching the observer.
- #4 open question: not a defect in 1.4.12. The digest-only `landing` (src/hosts/claude-code/assets/desktop.mjs:1030) is ADR-0027
  decision 6's legacy form; shipped text always passes `--prompt-ref` with `--prompt-digest`
  (src/hosts/claude-code/claude-code-agent-text-profile.ts:396). Only an off-script call or a pre-ADR-0027 session reaches it.
  A note under L32, or retire the form; no approval in #4.
- L32 vs #4: ① approved and hit; ② and ③ left unapproved per the 2026-12-06 note (no D/P records before issuance). Holds.

## Per property
- #1 holds with a reservation: helper = fragment assets/shared/cleared-session.mjs (what helpers:build assembles), server = real
  builder; 227/1000 linked, asserted (:142); the slice view uses a test-side copy of the helper's file slicing (:106). C late, J
  survives (S1).
- #2 holds with a reservation: helper = fragment prompt-rules.mjs, kernel real; both approvals hit every run (examples :110-116;
  seed 7 x100: 6165/15657). A survives (S2).
- #3 holds: real observer in process, disposable root, pins `[null, null, [id]]` (:78-81).
- #4 holds with a reservation: server real `findPromptLanding`, helper the census copy tied as in S3; all three verdicts and ①
  asserted (:127-128). B and B' survive (S3).
- #5 future keys holds: D caught at run 1 (:121-122).
- #6 unknown events holds with a reservation: the name guard exists twice (hook-observations.ts:1013, :1150), so a one-site
  mutation is masked; real-copy strays are rare (S8).
- #6 order holds: not broken by me; the handback's sort break is plausible by reading.
- #7 holds with a reservation: break I (restore's `streamRevision` from `commitSequence`, demand-event-sourcing-snapshot.ts:174-206)
  caught: "cut after commit 7 of 9: the snapshot did not restore". The induction is sound: `load` = restore +
  `replayCommits(applyDemandEventStreamCommit)` (demand-event-sourcing-repository.ts:428-508), given apply depends only on
  deep-equal content. The repository part uses the real `publishSnapshot` (:1566) and asserts `["used", cut, n-cut]`. Gaps: N5.
- #9 sections holds: break G (heading without a space, HEADING_PATTERN in markdown-sections.ts) caught at test 3; anchor: N3.
- #9 list items holds: break H (ordinal of 1-2 digits) caught at test 3, marker `999)`.
- #11 holds with a reservation, no product hole: checked against `assembleWindowFacts` (window-facts.ts:276) - transports from
  host values; unbound windows have no cleared/switched/conversed/awaiting/stale; cleared and switched exclusive, only on rebind
  transports, never while the bound session runs; delivery only with a claim; branch only with a missing checkout. The safety
  properties are independent statements, not row restatements. E caught, E2 survives (S5).
- Privacy model holds; header missing (M1).
- Wrapper holds: the replay reproduces (break C's printed line failed after 1 test); `.build/model/<name>.json` holds only kind,
  name, seed, numRuns, path, numShrinks, counterexample text and recordedAt; bounds: scale 1-1000, at most 100,000 runs, name
  `^[a-z][a-z0-9-]{0,63}$`, path at most 512 digits and colons.
- Determinism: no load-only failure. No time limits; fixed seed and runs; hook retention is relative to records, not the wall
  clock; listings are sorted by name; each run uses a fresh root, closed in `finally`.

## Checklist
- RC-01 not triggered: no shipped persisted shape (only the local .build/model file gains numShrinks).
- RC-02 not triggered.
- RC-03 not triggered.
- RC-04 not triggered; it bears only on the #4 question (a pre-ADR-0027 session could send digest-only).
- RC-05 not triggered.
- RC-06 not triggered.
- RC-07 not triggered.
- RC-08 not triggered.
- RC-09 not triggered: helpers unchanged; tests import the fragments.
- RC-10 not triggered.
- RC-11 holds: #3 states observer behaviour (reproduced), not host behaviour.
- RC-12 not triggered.
- RC-13 not triggered.
- RC-14 not triggered.
- RC-15 not triggered.
- RC-16 triggered: headers over-claim at #1 :18, #2 :20 (S1, S2) and property.ts:8-9 for the remote gate (S6).
- RC-17 holds: src imported, never read by path; #7 reads its golden fixture under tests/ (outside the trigger); fragment edits
  select the tests through imports.
- RC-18 not triggered.
- RC-19 not triggered.
- RC-20 holds by reading: roots closed (`finally` in #5/#6 :86-88, `t.after` in #3 :75); no fs.cp. Not run on Node 24.
- RC-21 not triggered.
- RC-22 holds: the three modified files change only their own lines.
- RC-26 holds with a reservation: #3 through the observer (N6); #5/#6 through the storage layer on purpose; #1/#4 in memory on
  shapes the observer writes.
- RC-27 not triggered (first review).
- RC-23 not triggered.
- RC-24 not triggered.
- RC-25 holds: no personal content, local paths or real identifiers; all ids are synthetic.

## What I ran (Node 26.13.1, pinned)
- Lane, tier 0: `npm run --silent wf -- verify quick --files <the 10 test files>` passed, 19/19, seed 20261003; receipt
  .build/verification/run-ZpZAWm/receipt.json; file times 0.09-0.81 s (level 0), 2.6 s (#7), 4.2 s (#5/#6).
- Clone, focused runner: breaks A, B, B', C (+ replay, seeds 1-10), D, E, E2, G, H, I, J (+ seeds 1-5 x10); #2 at seed 7 x100;
  a scratch observer test for the surrogate before and after the fix. All restored; the clone was cmp-equal to the lane at the
  end; the scratch test deleted.
- Lane unchanged: blob hashes of the 13 files equal the staged blobs in t0a.patch's index lines; `diff -rq` of src, tooling,
  assets, tests, docs, plugins and .github against `git archive f0061f52` lists exactly the 13 paths (3 modified, 10 new).
- `git status --short` in the lane: NOT RUN - this session's worktree isolation refuses git commands aimed at the lane. By the two
  checks above the 13 files are staged with nothing unstaged in them; I wrote nothing in the lane beyond its ignored .build/.
- Not run: the conversed-rule test, Node 24, any gate, any artifact build, any real host.
