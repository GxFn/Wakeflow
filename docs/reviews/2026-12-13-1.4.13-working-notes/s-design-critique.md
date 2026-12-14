BLOCKING 1 / SHOULD-FIX 7 / NIT 5

# Critique of the S1/S2 design note (`s-design.md`), read against the clean snapshot
Critic: Claude Opus, effort `high`, read-only. Paths are relative to the snapshot root. Nothing was built, run or measured.

## Citation tally (A)
Checked 104 `path:line` citations, including every one a recommendation rests on: kernel parse and render, observer
mapping and workspace loop, launch resolver and both renderers, the choice rule, binding values, endpoint register and
replace, desktop steps, transport port, result and status Schemas, the three event enums and their test, both helpers'
launch and resume code, honesty caps, register entries, gate-log, round notes and s7.

- Exact: 101. True but lines off: 3. Wrong: 0. The three: `docs/references/retirement-conditions.md:10-12` is the
  procedure (the table is 19-23); `src/hosts/claude-code/assets/tmux.mjs:895-899` is `claudePaneCommand` (the drop rule
  is 1015-1049, cited beside it); `src/capabilities/endpoint/service.ts:674-692` declares `LoadNeeds` (the merge
  starts at 588-599).
- The note's register corrections hold: Codex model (`src/kernel/hook-observations.ts:154-165` against
  `tests/support/observed-hook-record.ts:38-44`); s7 R5 names two of three enums (`s7-own-observations.md:76`,
  `tests/contracts/vocabulary/host-hook-events.test.ts:60-73`); ADR-0035 `:83` predates the release split.

## Findings
### BLOCKING
**B1. O1 picks the costliest source for "what this launch passed" without weighing the one Wakeflow already writes,
and the owner's page hides the mechanism.**
- H22's own direction names that source: "Wakeflow 自己记下启动一个会话时带的取值与其中哪些是带过去的"
  (`docs/references/open-items.md:1181`). The note answers only the argv half.
- What a tmux launch passes is fully Wakeflow's: the renderer passes `resolved.effort.used`
  (`claude-code-window-launch-instructions.ts:280-309`), which is `carried ?? configured` by construction (`:196-209`),
  and the register or replace that follows writes exactly those two into the binding (`launch.values.effort`, plus
  `sessionEffort` only when `source: session`; `src/capabilities/endpoint/service.ts:1070-1095`,
  `src/workspace/wakeflow-window-session-values.ts:78-89`).
- Neither of the note's objections (`s-design.md:47,49`) touches the one comparison it wants: the first
  effort-carrying `Stop` against the value passed.
  - "A value recomputed at registration proves nothing": registration re-resolves seconds after inspect, from the
    same config and the old chain, and the old tmux window is closed first (`claude-code-window-steps.ts:111-117`).
    A stale baseline can only misclassify the value the window really ran. `resolveEffort` returns `configured`
    whenever that equals the config. No harmful path is shown.
  - "An in-place restart after a config change reads as a window change": only if the baseline applies to every
    segment. Apply it only to the segment opened by the bound session's own `startup` start and it never meets a
    restart or recover, whose start is `resume` (`tmux.mjs:1026-1049`, `claude-code-window-steps.ts:103-108,149-150`).
    An adopted chain's bound session starts with `clear`, so the adopt-time renewal (`windows-and-pods.md:282`) is
    excluded too.
  - Desktop excludes itself: the bound id's `startup` is the unbound `--bg` segment, and the first bound `Stop`
    follows the takeover's `resume` (`desktop.mjs:787-794`, `wakeflow-hook-observer.ts:510-530`).
- Cost of the note's route, for a case desktop cannot use at all (`s-design.md:12,54`): a `ps` child process in every
  matching synchronous `SessionStart` (5 s budget, `claude-code-hook-fragment.ts:18-21`) on both transports; a parser
  of the host's argv spelling over a whitespace-flattened `ps -o args=` (`tmux.mjs:1421-1439`); a second spawn site
  the pinned single-`spawnSync` test refuses (`tests/hosts/claude-code/claude-code-hook-observation.test.ts:97-120`);
  a new stored key whose resume half is "实际可见性待核" (`:12`).
- The page says the observer takes "本次启动实际可读的 `--effort` 标签" (`:12`). Reading another process's argument
  list, and what that costs, appears only in M1 (`:53`). The owner would confirm a stored key without seeing the
  route or the alternative that needs none.
- Do not send the page as is. Re-decide O1 (see Routes) and show the mechanism and its cost on the page.

### SHOULD-FIX
**S1. O2 rests on an unmeasured premise.**
- O2 assumes a fresh start's first `Stop` reports the passed effort; `host-facts.md` gives no fresh-start `Stop` value
  (row 7 lists keys, row 8 only the resumed `medium`). If the host reports another level for some model, O2 records a
  "user change" on every launch under any baseline route (template default `xhigh`,
  `wakeflow-workspace-host-resource-profile.ts:52-53`); it lands in `sessionEffort` and is named after every relaunch.
  The note lists "宿主自己调整的值" (`:67`) but not this consequence. Read the value from the existing tmux capture
  before building; add a W tmux row with a non-Opus configured model.

**S2. H19's carry-over leaving the version needs its own owner decision.**
- The plan promises "手设的模型留得住" and `--model` on relaunch (`plan.md:17-18,47,72`). The note narrows that
  inside O4 ("此项收窄 H19 的交付范围", `s-design.md:22`).
- Make it a separate decision: drop `model-switch` and the `--model` carry from 1.4.13; amend plan 0, 2, 3 and H19.
- The deferral itself is right on the facts: `PostModelSwitch` never fired and documents no source
  (`host-facts.md:30-31,61`); a carried full id pins the resolved name; no desktop set-model mapping is known (`:91-97`).

**S3. O4's Stop-only model grammar is premature, and the status change has no acting reader.**
- The letters/digits/`.`/`_`/`-` projection (`:20`) serves only the deferred carry and its 128-character limits (`:92`).
  With the carry deferred, one key gets two grammars (`session-start` keeps `MODEL_LABEL_PATTERN`,
  `hook-observations.ts:403-405`): a cloud-resource model shows from the start and vanishes at `Stop`. Record
  `Stop.model` with the kernel grammar (`wakeflow-hook-observer.ts:400-401`).
- The status re-meaning has no reader that acts ("no action follows from it", `windows-and-pods.md:280-281`): a
  paragraph, not half a batch; its value is evidence for the next H19 measurement.

**S4. O5's "never over the user's choice" guard cannot be observed.**
- After takeover `get_session` reports no effort (`open-items.md:2323` ①, `w-desktop-round-notes.md:101`) and no `Stop`
  exists, so "使用者已经改选就不设" (`s-design.md:24,111`) and "Leave any choice the user has made there in place"
  (`:112`) ask for an impossible check. Say: the step runs once at setup, before handover; register the seconds between.
- Otherwise "once, only for a session just launched" holds on every path: first run and pod (`launch-and-bind`);
  release and withdraw (`claude-code-window-steps.ts:82-95,179-197`); a requested relaunch (no steps, so
  `afterTakeover.effort`, falling back to `launchValues.effort.used`); restore, adopt and app restart (no step); a cut
  after `replace` (re-inspect gives only `prepare-delivery`, `release-claim-cut-desktop.test.ts:46,64,96`). The cut
  leaves the app default although `launchValuesNotConfigured` named the carried value; the note registers it, rightly.
- Helpers never read `steps` (only `desktop.mjs:680` reads `launchValues`), so the enum change trips no helper. The
  deployment paragraph (`s-design.md:31`) is right.

**S5. Whether the set effort survives the app's own process restart is unmeasured, and that is the common case.**
- The app batch-ends idle processes and restarts them on the next message (`consolidation-gate-log.md:8556`, X46;
  `claude-code-host.ts:103-107`). If `set_session_effort` does not persist, the window drops to the app default after
  its first idle period, and status shows no effort; the rule reads a boundary change (`window-session-choices.ts:76-95`),
  right for the next relaunch, invisible in between. Add a W desktop row (set, let the app end the process, deliver,
  read the `Stop`); until then the text must not imply that the effort persists.

**S6. Proposed sentences (D).**
- Budgets are fine: `windows-and-pods.md` is at 399 of 490 lines (`agent-text-honesty.test.ts:97,441`), and no
  command or `SKILL.md` is touched.
- M6, "Report only the effort that `get_session` returns" (`s-design.md:150`): read alone, it contradicts the kept
  rule to name every `launchValuesNotConfigured` value with its way back (`windows-and-pods.md:189-197`). Say which
  question each answers.
- M2, "can count when that start recorded the effort passed" (`:68`): the Controller cannot see that. Name the cases
  per transport instead, and replace the clause at `windows-and-pods.md:200` or the two contradict.
- M4, "A fresh launch uses the configured model" (`:89`): unverified on desktop (measurement 1 pending,
  `open-items.md:2323` ③). Write "passes".
- O5: see S4; `windows-and-pods.md:186-189` and `agent-text-cleared-window.test.ts:106` change with it (listed).

**S7. Batching (G).**
- "O5 直接使用 S1 的解析结果" (`s-design.md:164`) is wrong: O5 reads `launchValues.effort.used`, which exists today.
  All three items rewrite one paragraph (`windows-and-pods.md:179-203`) and the same tests
  (`inspect-launch-values.test.ts`, `window-session-choices.test.ts`); with B1's route S1 shrinks to a few dozen lines.
- Build one batch: O2 on the binding baseline, O4 as one observer line, O5. Nothing waits for the desktop short test;
  measurement 1 only decides a later set-model step (H19/X28).

### NIT
- N1. The three line offsets above.
- N2. "缺值省键" (`:12,52`) adds a second convention to a format that renders null on every record
  (`hook-observations.ts:89`). Older readers skip the key either way.
- N3. O3 is register text only (`:76`): the maintainer's, filed as the owner's.
- N4. The page's paragraph on adding events (`:29`) is not needed when no event is added; move it to M4.
- N5. If a key survives, `launchFlags` names the mechanism (argv), not the fact.

## Section B per item
- O1/O2: worth answering. A tmux window opens idle with no startup prompt (only desktop sends one,
  `desktop.mjs:769`), so "before the first completed turn" spans launch to the first delivery, exactly when users
  adjust a new window. The reader is the endpoint's carry rule, which then keeps the choice instead of reverting it.
  The route is not the smallest (B1).
- O3: register, do not fix: right size. O5: right item and size, apart from S4 and S5.
- O4: see S2 and S3. The three-Schema claim is true; the test pins all three enums verbatim
  (`host-hook-events.test.ts:60-73`).

## Routes
**H22 with H20 point 3**

| Route | Stored bytes | tmux | desktop | Codex | Cost |
| --- | --- | --- | --- | --- | --- |
| Register the limit | none | unchanged | unchanged | n/a | 0 |
| **Binding baseline, derived on read** (build) | none | fresh launch and relaunch; resume and restart as today | nothing (register X) | unchanged | ~15 src, ~60 test |
| Helper exports the passed effort as an env pair with the session id; observer stores it | new key | launch, relaunch, resume, restart | nothing (app restarts the process) | n/a | helpers:build, ~40 src |
| Note: `ps` of the parent's argv | new key | startup; resume unverified | nothing | n/a | child process per start, argv parser, ~60 src |

- Build the binding baseline. `windowSessionChoicesOf` gets the bound id and `sessionEffort ?? values.effort`, used
  only for the first effort-carrying `Stop` after that session's own `startup` start. The rest of O2 stands.
- Fallback, if the owner wants resume segments: the env pair. It is a value Wakeflow writes, with no argv parsing. The
  observer already reads the host's env (`TMUX`, `TMUX_PANE`, `CLAUDE_PROJECT_DIR`).

**H19**

| Route | Stored | Answers | Cost |
| --- | --- | --- | --- |
| Register only | none | nothing new | 0 |
| **`Stop.model` for bound sessions, kernel grammar, status re-described** (build, folded in) | meaning only | last reported model; evidence for a later carry | ~15 src, ~40 test |
| Note's O4 (Stop-only grammar) | meaning only | the same, with two grammars | ~20 src |
| `model-switch` plus `--model` carry | new event, 3 Schemas | alias and source, unproven | ~150 src (s7) |

**X40**

| Route | Effect | Verdict |
| --- | --- | --- |
| Register only | effort lost at every takeover (measured on four sessions) | no |
| Text: set the configured value | overwrites a carried `low` | no |
| Step only, no helper output | requested relaunch has no step: X41's hole again | no |
| **Step plus `afterTakeover.effort`** (note; build) | parity with tmux `--effort` | yes, without S4's guard, plus S5's row |

## Section E: transports and host boundary
- O1/O2: tmux gains the fresh-launch baseline; desktop nothing (register in X: no baseline in the takeover segment);
  Codex unchanged. O4: one shared `Stop` path on both transports; Codex keeps start-only. O5: desktop only, restoring
  parity; the desktop flag stays in the host resolver (`claude-code-window-launch-instructions.ts:235`).
- No proposal makes shared code check the host or the transport; the observer goes through the host profile.

## Section F: who decides
- O1: owner (stored key); under B1's route no key, so the maintainer's. O2: owner acceptable (visible carry
  behaviour), no shape. O3: maintainer's (N3).
- O4: owner for the meaning and status description. The H19 scope change is missing as its own decision (S2).
- O5: owner (result enum, helper output, new step): right. M1-M6: maintainer's: right. M7: keeping two batches is the
  maintainer's; merging (S7) is a schedule change for the owner.

## Section H: missing
The Wakeflow-own-record half of H22 (B1); the fresh-start `Stop` against the passed effort (S1); persistence of the set
effort across the app's own restarts (S5).

## Not checked
- Live behaviour: argv visibility in the hook on resume or desktop; fresh-start `Stop` effort on non-Opus models;
  persistence of `set_session_effort`; `PostModelSwitch` payloads. The tmux capture file behind `host-facts.md`.
- Codex sources beyond two files; test-file citations sampled (10 of about 30 ranges); whether older builds really read
  new bytes (reasoned from parser code and comments only).
