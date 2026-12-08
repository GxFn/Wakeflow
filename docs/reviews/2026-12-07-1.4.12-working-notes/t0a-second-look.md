LAND AFTER 1 FIXES

# 1.4.12 T0a - second look at the fix pass (Opus, effort high, no agents)
Lines are the lane's (<lane worktree>). The lane was only read; every run happened in a scratch copy-on-write copy.
Required fix: F1, the gate refusal also covers RUNS, REPLAY_PATH and SEED (point 4). Everything else is a nit or a register line.

## 1. Per decision
| Item | Verdict | Evidence |
| --- | --- | --- |
| M1 | done as decided | tests/kernel/privacy-model.test.ts:9 level-0 header |
| S1 | done, one difference; acceptable (point 2) | property :94-115 (handoff from any session, chain), counts :188-190; J after 5, C after 34 |
| S2 | done as decided | VALID_IDS :29 (five valid), five-line example :118; my break B2 fails after 13 |
| S3 | done, both halves | differential tally per server.match :103/:122; conversed vector :357-366 (11 lines), `differing` :481 |
| S4 | done as decided | tooling/testing/model-options.ts:71, :76-77; field names unchanged, `scale` added |
| S5 | done; 2 of the 4 exceptions hide product gaps (point 3) | window-judgment-product.test.ts:150-202, reach check :280-293; E2 fails (re-run) |
| S6 | done as decided | workflow minus exactly 2 lines (point 5); ci-workflow.test.ts:60; model-counterexample.ts:5-10 |
| S7 | done; both halves at ~30 lines vs the ~25 cap, said in the handback | verify.ts:206, model-options.ts:82-101, cli.ts:1063/:1070; see point 4 |
| S8 | done as decided | hook-observations-forward-property.test.ts:132-136, :186-196 |
| N1 | done | tests/support/property.ts:36-42 (`t.filePath` mapped to the .ts source) |
| N2 | done | helper-prompt-rules-property.test.ts header cites prompt-digest.ts:6-11 and the helpers' strict decoding |
| N3 | done | markdown-sections-property.test.ts:117 four literal anchors; anchor out of the round trip |
| N4 | done | same file :66 optional `# 第二部分` before a section |
| N5, N6, N8 | nothing, as decided | - |
| N7 | done | cleared-session.fixture.ts:20-37 shared `sinceLatestEnd` (code-unit order instead of localeCompare: better) |
| #3 | not fixed, as decided | no surrogate assertion pinned, so E1a turns nothing round; claim checked against the observer test (82 lines) |

## 2. S1: the slice restriction
- Generator: noise (any session, any event, `start: "clear"` possible) plus handoffs/chains into sessions 1-3 (:85-115), so a clear target
  often has earlier records. `clearsOpenSessions` (:141-154) keeps the slice comparison only when each clear start is its session's first record.
- That is exactly the unproducible class: a real `/clear` opens a new session id (tmux, and desktop as observed for 1.4.10), so its
  clear start is its first record. The helper states the slice contract at cleared-session.mjs:139-140; the full-set comparison
  still runs on every run (:173).
- Measured (instrumented copy, then restored), 9 seeds x 1000 runs: sliced 354-389, of which linked 51-70 and chained 18-36;
  helper-slice vs server disagreements in the excluded runs: 1 in 9,000 (seed -9 only). It hides no real disagreement.
- Generator-side realism would raise slice coverage but drop the full comparison on abnormal records, which the server defends
  (visited set, cleared-session-link.ts:219-232). Wide generator plus the filter is the better shape.
- Nit (1-2 lines): `sliced` (:190) counts null==null runs; assert `slicedLinked * 50 >= runs` so the slice check cannot go vacuous.
- Register sentence: "The helper's cleared-session reader sees only records after A's latest end, so it links only when every
  /clear opens a new session id (observed on both transports); a reused id would make it miss a successor the server finds."

## 3. S5: the four exceptions against window-judgment.ts
- checkout-missing (:162-166): holds. Relaunch (row :308-311) closes and relaunches a window whose checkout is gone; an answer on the
  old screen achieves nothing. Typed input is lost, but in a window that cannot work any more. Acceptable.
- switched (:172-176): holds. It asks `session-switched` (:317), so the user is asked anyway.
- cleared (:167-171): the reason holds only without a claim (adopt-session, which types nothing). With a claim on tmux the verdict
  is return-to-session (:240-244) on a dialog/menu/typed screen; the helper refuses that step with `window-busy` (tmux.mjs:1183-1190),
  so it is safe but a wasted step, while stale on tmux asks first (restartByHelper :226-231). Register line: clearedAction asks on
  a blocking screen before return-to-session (~2 lines). Probe: tmux, cleared, claim, dialog -> {cleared, return-to-session}.
- stale, nothing in flight (:177-185): a product gap, not only an exception. On desktop and Codex (restartInPlace not helper) a
  window holding a claim whose delivery has NOT landed gets `none` behind a dialog or a records-say-awaiting prompt; the same window
  when not stale gets ask-user `dialog`. After every plugin update each live desktop window stays stale until its next message, so
  this is reachable on the user's transport. Probe: desktop+claim+not landed+dialog -> fresh {awaiting-user, ask-user, dialog},
  stale {stale, none}; records-awaiting, screen unknown -> same split. Register line: the stale row holds only when it acts (helper
  restart or delivered work in flight), so awaiting-user applies otherwise (~2 lines plus deleting this exception), batch E1a/E-next.

## 4. S7: the gate refusal in verify.ts and cli.ts
- Placement: verify.ts:206, after requirePinnedNode, before resolveSelection, the input digest, the run directory (:219) and
  withBuildLock (inside runPhasesUnderLock); the CLI takes no lock around verify. Holds.
- Message: accurate ("unset WAKEFLOW_MODEL_SCALE ..."); exit 2, code `model-options-not-standard`, same form as NodePinError.
  Edge: SCALE="01" is refused although it means 1; harmless.
- Tests: model-options.test.ts third test; verify.test.ts:264 (no .build/verification left; quick records scale 25). Shown by me
  through the real CLI (below).
- Normal `wf verify gate`, no env: requireStandardModelOptions returns, the path is the old one; the only difference is `scale: 1`
  in the receipt's modelTests. export-ci's modelSummary (export-ci.ts:68-80) ignores it. Holds.
- F1 (required): the gate should refuse WAKEFLOW_MODEL_RUNS (not 200), WAKEFLOW_MODEL_REPLAY_PATH (set) and WAKEFLOW_MODEL_SEED (not
  20261003) too. Probe: all three pass requireStandardModelOptions. RUNS=1 runs the privacy model once; REPLAY_PATH replays one fixed
  command path; a chosen SEED can pass where the fixed seed fails. Each would yield a receipt cited as the stage gate that is not the
  standard run - the maintainer's own S7 rationale. Cost: 3 rows plus one word of the message in model-options.ts:93-101 (~4 lines;
  ~6 with the two defaults exported as constants) and 3 entries in the two tests (~4 lines).
- Nit: with WAKEFLOW_MODEL_ONLY set, a quick receipt drops `path` (:76-77) and records no `only`, so it shows no replay. Gate receipts
  are unaffected (refused); recording `only` would be 1 line.

## 5. S6: the workflow
- Lane workflow vs base (dev head = base bytes): exactly the comment and `WAKEFLOW_MODEL_SEED: ${{ github.run_number }}` (base :65-66).
- ci-workflow.test.ts:57-60 pins the verify step and the absence of any `WAKEFLOW_MODEL_` in the whole file; passes.

## 6. Timing of window-judgment-product.test.ts
- Alone, twice: file 262 ms and 257 ms (test body 120/117 ms), load average about 10. The 1.8 s run was 8-worker contention.
- testing-standard.md §2: level is set by dependencies (pure -> 0), and the 1 s budget is "not a hard threshold": an over-budget
  file goes to the D9 list. §5: loadSensitive is for real processes, wall clock, external CLIs, large trees; not CPU enumeration.
- Right fix: nothing now. Keep level 0, keep all 245,376 cells; if the stage gate's durations show it over 1 s, it joins D9 (N8).

## 7. My own breaks (none in the handback's list), gate seed 20261003 unless named
| Break | File | Owning test | Result |
| --- | --- | --- | --- |
| B1 helper predecessor `<` -> `<=` | assets/shared/cleared-session.mjs:112 | #1 property | after 389; seeds 1-5: 323, 44, 103, 870, 106 |
| B2 helper trims ASCII space only | assets/shared/prompt-rules.mjs:81 | #2 property | after 13 (full-width pad); seeds 1-5: 10, 20, 10, 10, 8 |
| B3 kernel digest branch needs ids | src/kernel/prompt-digest.ts:96 | #4 differential | after 5 (helper landed / server not); 4, 10, 11, 2, 7 |
| B4 checkout-missing on any transport | window-judgment.ts:310 | #11 model | fails (exhaustive), the S5 property's message |
- Re-run of review breaks: J after 5 and C after 34 (as the handback says); E2 fails with the S5 message.
- B1 is late: templates start a clear one second after its end (:66-83), so a tie comes only from noise; a real end and start are
  written by two hook processes, so a same-millisecond pair is not expected. A note, not a fix.

## 8. Anything the fix pass broke (MUST-FIX standard)
- None found. No property lost its teeth (J, C, A-equivalent B2, B3, E2, B4 all fail); the pinned literals (245,376 cells, four
  anchors, scale 25) fail loudly on change rather than hide one; level headers present on all changed tests; the boundary is
  as briefed (21 paths, blob ids equal the patch in lane and scratch); `git apply --check` of t0a.patch on the dev head passes.
- Handback claims checked true: J/C counts, the CLI refusal output, about 37% sliced, the S4 shapes, the 21 blob ids.
- Small inaccuracy: the S5 `why` for cleared (:169) is true only without a claim (point 3); reword with the register line.
- Merge note: tooling/cli.ts context changed on dev (wf capture deleted); the patch still applies cleanly today.

## What I ran (Node 26.13.1, pinned; scratch copy of the lane with its own git index, no commits)
- `npm run --silent test:typescript:focused -- tests/application/observation/window-judgment-product.test.ts`, twice: pass,
  duration_ms 262 / 257. (`wf verify quick` refused in scratch: no HEAD commit, and I made none.)
- Instrumented cleared-session property (seeds default, 1-8, -9), breaks B1-B4, J, C, E2: each restored, cmp-equal to the lane.
- `... focused -- tests/tooling/testing/model-options.test.ts tests/tooling/verification/ci-workflow.test.ts`: 5 of 5 pass.
- requireStandardModelOptions probe: RUNS=1000, REPLAY_PATH, SEED=5 allowed; SCALE=01, ONLY="" refused. Window probe: point 3.
- `WAKEFLOW_MODEL_SCALE=2 npm run --silent wf -- verify gate` in scratch: exit 2, `model-options-not-standard`; no .build/verification.
- Blob check of the 21 paths in lane and scratch against t0a.patch index lines: all match. `git apply --check` on dev: passes.
- Not run: verify.test.ts (heavy, covered by reading), `verify quick --changed`, any gate, artifact build, smoke, Node 24, real host.
