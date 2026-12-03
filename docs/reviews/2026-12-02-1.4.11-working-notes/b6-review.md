# B6 review (uncommitted tree on `dev/1.4.11`, 35 modified + 1 untracked) - independent reviewer

Counts: **MUST-FIX 0, SHOULD-FIX 2, NIT 5.** Repository untouched; probes `b6r-probe.mjs`, `b6r-probe2.mjs` (this
folder) ran the rebuilt server (`plugins/claude-code-wakeflow/lib`) and the helper fragment (new and `HEAD`).

## SHOULD-FIX
**S1. Nine or more unadopted `/clear`s in one process now lose the cleared route; inspect then says `switched`
(M1 x S2 together; ran).** M1 writes every intermediate session's clear end, so a walk that used to jump straight
to A now takes one step per clear. S2 makes the successor depend on that walk, capped at 8.
- `src/application/observation/cleared-session-link.ts:212-221,239` and `assets/shared/cleared-session.mjs:126-135,175`:
  A cleared into C1..C9, none adopted: server and new helper both give successor `null`. The pre-B6 observer plus the
  old rule gave C9, and so does the old helper. `switchedByRecords` is false too (`window-facts.ts:201-216` gives up at 8).
- So status gives no route and prepare issues the permit. Inspect with an observation sees C9 running, not the
  successor, and says `switched/ask-user`. The paste goes to unbound C9 and can never land. This is the same
  one-says-switched, other-acts class as M1.
- Same cause, safe side only: `runtimeOf(C9)` after adoption is `null`, so the window reads `unverified`, not
  `stale` (ran). B2's `clearedSessionChainOf` fills its 8 places with unbound sessions that have no mode records.
- Smallest correction: drop the step cap in `chainReaches` (both sides) and in `clearChainStartsElsewhere`. Each step
  goes strictly back in time: the predecessor's clear end comes before the current clear start, which comes before
  that session's own clear end. So the walk ends; a session-count bound is enough as a guard. Add a 9-clear vector to
  `cleared-session.fixture.ts`. Otherwise register the limit under L37 and correct the B6 note
  (`docs/references/open-items.md:1183`, "按任何会话都可能有结束记录写" is not true of the bounded walks).

**S2. RC-26's trigger would probably not have fired on B3's diff (read).** B3's tests wrote the end records through
`writeJudgmentRecord` -> kernel `writeHostHookObservation` (`window-judgment-workspace.fixture.ts:153-158`). A
reviewer can fairly call that the records' "写入方". The decision whether to write lives in the observer.
- `docs/standards/review-checklist.md:133-137`. Correction: trigger = "the records are written by calling the kernel
  writer (`writeHostHookObservation`), writing the file, or appending the event directly, instead of through the one
  that decides whether to write (the observer's `runWakeflowHookObserver`, the register tool, the decider)".
- With that wording, the "怎么查" line would have caught M1 (the observer's `:513` gate).

## NIT
1. `windows-and-pods.md:151` (pinned at `tests/artifacts/agent-text-cleared-window.test.ts:117`): "status stops
   naming the window" overclaims. Only the switched route goes. On tmux, when A has an `other` end, the window
   becomes `absent` and gets the stale route (`window-facts.ts:164-175`). Say "stops naming it as switched".
2. `open-items.md:1183`: "普查…结束记录不进计数" is not accurate. The census's `hooks.records` and its `complete`
   flag (all events, 16,384; `tooling/metrics/workspace-census.ts:279,811`) do count the new ends.
3. RC-09, not stated: until maintenance republishes, an old helper keeps the old rule. New is a subset of old, so a
   status `window-session-cleared` route never meets a refusing old helper (read; ran case 6). But in the
   "cleared, switched, cleared" state, an old `resume --in-place` (the user asked to go back) refuses `session-cleared`
   and hints `rebind`. Old `rebind` then binds the user's conversation, and `replace` accepts it (no successor
   check). Maintenance is ordered first (`observation/decide.ts:312-338`). Add one clause to L37.
4. `tests/tooling/metrics/copied-constants.test.ts:4-7`: the header still says "这两个值" and names two; now three.
5. RC-26's source "§13.339 或之后": put the real gate-log section in once it is written.

## Verified sound
- **a. Readers of `session-end`** (grep `src`, `tooling`, helpers):
  - Endpoint `decide.ts:235,256-266,292` (forced claim release, decommission) and `service.ts:602-609` read only
    `binding.handleValue`. `recordedPresence` reads A's end; B's end only clears `movedOn` (correct: B no longer runs).
  - `movedOnIn`, `predecessorIn`, `runtimeSessionIn`, the successor rule, `clearedSessionChainOf`: see S1. Helpers'
    `latestSessionEnd` gets the bound session only (`tmux.mjs:1101,1215,1612`, `desktop.mjs:951`). Status line, write
    guard and lab read none; `projectWindowState` stays bound-only (`observer.ts:500`).
  - Volume: at most one record per unbound session lifecycle. Ends never outnumber starts, and starts were already
    written, so the per-event 16,384 caps (endpoint `:508`, `window-switched-records.ts:50`) and status's session cap
    are not reached sooner. Example: test workspace 13 has 29 sessions in 27 days, so about one extra record a day.
  - Extra cost on the synchronous SessionEnd: one write and one prune pass, as bound sessions already pay. The
    binding lookup already ran before the skip.
- **b. Host.** Measured (2.1.333, unbound sessions): SessionEnd `clear` on `/clear` (row 9) and `prompt_input_exit`
  on `/exit` (row 13), for the session running in the process. The fix needs only these.
  - Inferred: the same holds for a session resumed into the window. Unmeasured: pane kill (stated in code, register
    and text), and an end for the conversation left behind by an in-session `/resume`. That one affects only A's own
    end (always written) and is stated at `open-items.md:1183`.
- **c. Both sides line by line.** Same order key, latest clear start and latest clear end per session, strict `<`,
  same null-pid exclusion, cap 8 pinned by a test.
  - Ran: clear then adopt; clear twice (with and without the middle end); clear, adopt, clear; relaunched then
    cleared; undo-clear restart; switch then clear; S2 with and without an end for C. Server equals new helper in
    every case, and `rebind` accepts exactly the server's `cleared` (pid check unchanged).
  - Retention prunes whole days oldest first, and A's end is the oldest record in the chain, so no gap opens in the
    middle. Only an unreadable intermediate clear start flips `cleared` to `switched` (ran; rare; status shows
    `skipped`).
- **d. Tests.** `tests/support/claude-hook-observer.ts` calls the real `runWakeflowHookObserver` with the real Claude
  profile (only the tmux projection stubbed). Status (rules 1, 2 and S2), the prepare `sessionBoundary` (which
  asserts what was written) and the observer fan-out would each fail at `HEAD` (read, not run at `HEAD`).
- **f.** Status sentence = `attentionOfRecord` (`window-session-facts.ts:151-159`). S3-S6 edits match the code
  (`claudeCodeMcpPermissionRulesFor` fills the token; `RESUME_DROPPED_FLAGS`; H22 order; D7 note from the constant).

## Checklist (committed `HEAD` copy)
- RC-01 and RC-02: not triggered (no kernel or schema change; in spirit the shape is unchanged and 1.4.10 readers
  ignore extra ends). RC-05: yes, an end Wakeflow causes (in-place kill) still truly means "not running".
- RC-09: yes, maintenance first; NIT 3. RC-11: yes, conditional wording, the pane case says "may". RC-12: yes,
  inspect with a fresh observation, no role-based claims. RC-14: yes, the pins still guard the rule.
- RC-16: yes; agent-text, `refusals.md:103`, plan 8 and tool text searched, only NIT 1. RC-17: yes, the `, "src")`
  edge selects `copied-constants`. RC-21: rebuilt in the tree, `build:check` green. RC-26: S2.

## Checks (Node 26.13.1, all exit 0)
- `wf verify quick --changed` 980/980 over 181 files (receipt `.build/verification/run-d7Usxi`, `inputsUnchanged`;
  it recommends the full gate, selection-too-large); `helpers:check` ok; `smoke:artifacts` (under `npm run locked`)
  green, including the 5 lab experiments.
- `wf handoff` passed (remote gate green at a3f73faa; 12 tests without timing yet); `git diff --check` clean, the
  untracked file has no trailing whitespace; `git status --short` at the end equals the start (`cmp`).
