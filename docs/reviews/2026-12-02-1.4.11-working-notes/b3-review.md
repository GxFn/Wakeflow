# Review of batch B3 (1.4.11, uncommitted on `dev/1.4.11`): L37 switched window, L38 phrases

Independent, read-only review; one probe ran outside the repository (scratchpad `b3-probe.test.mjs`, on `.build/`).

## MUST-FIX (1)

1. **The user route outlives the conversation it is about (L37; RC-16-like, new kind: a records-only fact that
   never expires).** `src/application/observation/window-facts.ts:196-200` (record branch, now surfaced by
   `src/capabilities/observation/service.ts:1043-1046`) sets `switched` whenever the bound session's process last
   started an unbound `resume` session - also after that session ended. Probe: bind A (pid 7001), `resume` B in 7001,
   then a `session-end` for B (user exits or closes the pane): status still gives `["user","window-session-switched",W]`
   and `next = window-session-switched/user`, indefinitely (until the records age out or the pid is reused), and it
   pre-empts the idle `requirement-authoring` (`decide.ts:367`). Inspect with an observation of the closed pane says
   `absent-*` -> `recover-session` (Controller): status and inspect fight, and the text forbids the recovery
   (`windows-and-pods.md:127-129`) while saying the window "is running another conversation", which is false.
   Smallest correction: in that branch also require `source.sessions.endedBy(movedOn.sessionId) === null` (the
   window then falls back to the pre-batch state: no route, or the stale route), plus one case in
   `tests/capabilities/observation/status-switched-window.test.ts` ("switched-in session ended -> no user route").

## SHOULD-FIX (3)

2. **"Deliver nothing to it" is only a sentence (asked in a).** Nothing in code stops a delivery to a switched
   window: `prepare_delivery` checks host assets only (`src/capabilities/delivery/service.ts:777,868`); tmux
   `deliver` (`src/hosts/claude-code/assets/tmux.mjs:1983-2050`) pastes into whatever the located pane runs (only
   `resume` has `assertNotCleared`, `:1561`, and that covers `/clear` only); desktop `send_message` likewise. The
   paste lands in the user's other conversation and landing is never proven. The delivery reference pulls the
   other way: `planning-and-delivery.md:309` "Do not probe windows before preparing"; with a Demand id `next` is the
   Demand's delivery step (`service.ts:1678`), the user route only sits in `nextActions`, and the `next` loop does
   not re-read status. "Nothing restarts it" does hold in practice (no stale route; inspect gives `ask-user` with no
   steps), though the helper's `resume --in-place` would still restart it if called. Correction: one clause at
   `planning-and-delivery.md:309` ("except a window status names `window-session-switched`: its delivery waits
   until the user has chosen"), and register the code guard (deliver refusing when the pane's process runs an
   unbound session, both transports) as open under L37 so the register does not read as if delivery were stopped.
3. **Nothing says what follows the user's answer.** `windows-and-pods.md:129-131` "inspect it again once they have
   chosen": inspect keeps `switched/ask-user` with no steps until the window runs the bound session again. If the
   user keeps the other conversation the route never clears; for the Controller's own window (status passes
   `self: false` for every window, `service.ts:975`, so the route names it too) the existing way out is to register
   it again with `self` - only the tmux helper's `self-mismatch` hint says so (`tmux.mjs:1106`). Correction: one
   sentence naming both outcomes: switched back -> the route clears; kept -> the Controller's own window is
   registered again with `self`, a peer window stays the user's until it runs its bound conversation again or is
   closed and launched again with their agreement.
4. **Missing cases (h).** No status-level case for: switched + work claim held; switched with a Demand whose next
   step is a delivery to that window (pins that `next` with a Demand id is the Demand's and the user route stays in
   `nextActions`); the Controller's own window switched; the ended switched-in session (item 1).

## NIT (2)

5. `windows-and-pods.md:308-310`: a disconnected server "leaves no record at all" - hooks still write records; and
   "until you inspect it with an observation" is untrue for that half (inspect is `nominal`, gate-log 13.335 E;
   wording carried over from 1.4.10). Say "leaves no record of it, and inspect does not see it either".
6. Desktop `--text` precedence is tested only under `en` (`claude-code-desktop-asset.test.ts:~1830`); tmux tests it
   under `zh-Hans` too. Add one `nudge --text` call after `setPresentationLanguage(..., "zh-Hans")`.

## Checklist (committed `HEAD:docs/standards/review-checklist.md`)

- RC-01, RC-02 no trigger: no Schema or hook-record change; the new frontier is a free `$defs/code`
  (`wakeflow-status-result.schema.json:400-402`); the workspace `next` is not persisted.
- RC-04 yes, sound: a 1.4.10 Controller follows `commands/status.md` (5f3e3481) "for a window those actions name,
  inspect it ... say what the judgment found and its one action" -> inspect `switched/ask-user` (same table in 1.4.10)
  -> tells the user; `next.md` keeps going on its own Demand steps. Only oddity: verify's `windows-stale:<n>`
  exceeds the stale routes; inspect resolves it.
- RC-05 yes, sound: Wakeflow's own restarts, recoveries and `--undo-clear` resume the bound session (not switched),
  launches are `startup` (excluded, `window-session-facts.ts:229`); nudge recognition is by record digest only.
- RC-08 touched files (`tmux.mjs` resume prompt) but not launch values; desktop has no self-restart by design;
  the continue phrase changed on both transports in this batch.
- RC-09 yes, sound: helper bytes changed -> `host-settings-assets` -> maintenance first (`decide.ts:336-338`),
  `assertHostAssetsCurrent` on every permit path; output shapes unchanged; old `Continue.` still counted
  (desktop test classifies old + en + zh as nudges, `[0,3,1]`).
- RC-11 see NIT 5 (otherwise no new host-behaviour claim). RC-12 yes, sound: "Say that status names no other window, never that the others are fine" kept; the route text
  says which window and that the choice is the user's.
- RC-13 no trigger (no model/mode/title); the batch keeps the user's conversation choice.
- RC-14 yes, sound: pins only added, none removed or loosened; no budget constant changed; windows reference
  343/450 lines, target skill 181/210 lines and 11,857/12,800 bytes.
- RC-15 yes, sound: both artifacts render the same paragraph; Codex never judges `switched`
  (`codex-host.ts:27` `unsupported`), so it is inert there; the target sentence is host-neutral; the Claude
  profile parenthetical sits in the tmux helper text where the helper detail lives.
- RC-16 yes: no stale statement left in agent text or tool descriptions; the one pull the other way is item 2.
- RC-17 yes, sound: the by-path agent-text test is selected (receipt run-5UUWxl lists all nine changed tests).
- RC-18 yes, sound: `NUDGE_DEFAULT_TEXT` and the old `SELF_RESTART_PROMPT` have no users left; tier 0 (registries,
  knip both modes) green.

## Verified and sound

- Route: owner `user`, no tool (`next-projection.ts:171`); after checkout routes, before maintenance and Demands
  (`decide.ts:342`); precedes the stale route for fresh and old processes; summary lists it via `named`; verify still
  counts it (`windows-stale:1`, verify `next` unchanged); only the windowId is exposed, as for other window routes;
  pre-1.4.7 start records fall back to the stale route. No running-switched state with zero or two routes in status.
- Phrases: language from the required `presentation.language`, English fallback incl. `toString` (`Object.hasOwn`);
  tables typed `Record<WakeflowPresentationLanguage,string>` (a new language fails typecheck); tokens filled by a
  function replacer (no `$` patterns); the published helpers print/paste exactly the pinned text (tmux buffer, respawn
  argv en/zh, desktop `send.text`); `--text` wins; the record digest is of the sent text (`tmux.mjs:2234-2250`,
  `:1172-1174`) and equals the kernel prompt digest for every phrase; one line, no quotes or apostrophes, no
  full-width `＠`. Chinese uses 用户 like every shipped zh profile value (15 uses, no 使用者). Wording true and short.
- Self-restart prompt: nothing server-side reads prompt text; the Controller holds no delivery claim, so its
  prompts are never classified; it gets no nudge record (as before); the argv position is pinned en/zh. No test of
  a classification is needed because none exists.
- Register: since-1.4.7 correct (f7822137 "1.4.7 batch 4"; pid on session-start/end only,
  `wakeflow-hook-observer.ts:107,403`); L38 "closed" with part 1 left as host behaviour is honest.
- Tests: level in each header (0, 2, 5), 90 s timeouts like sibling status tests, mkdtemp roots removed,
  `useDisposableDurability()`, no skip/only/todo/retry. Residual risk: the desktop half rests on a synthetic test
  (a false positive would now reach `next`); both live rounds are still to come, as the register says.

## Checks (Node 26.13.1)

- `wf verify quick --changed`: passed, run-5UUWxl, 190 files, 1,033/1,033, `inputsUnchanged`.
- `helpers:check` (under the build lock): ok.
- `smoke:artifacts` (under the build lock): both artifacts 21 tools, initialize/reconcile/status/verify/pod
  preview/hook observer all good; lab matrix 5/5.
- `wf handoff`: passed, 11 of 11 (test-durations lists the new status test as unmeasured until a full gate).
- `git diff --check` clean (untracked files too); `git status --short` identical at start and end.
