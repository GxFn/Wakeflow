# B7a independent review (1.4.11, uncommitted, 94 files) - 2026-12-05
Reviewer did not write the batch and changed nothing in the repository. Counts: MUST-FIX 4, SHOULD-FIX 5, NIT 7.

## MUST-FIX
M1. detach-workspace now deletes every window binding, with no document saying so and no test.
- `src/workspace/maintenance/wakeflow-static-materialization-step-executor.ts:1171-1199`: for the workspace target key `repositoryId`
  is null, so `wakeflowDetachedWindowIds(sourceConfig, null)` covers every window, and the new binding retirement runs for every host profile.
- Sequence: detach-workspace deletes every `.wakeflow-local/runtime/hosts/*/identity/window-bindings/*.json`. Re-enable as ADR-0024:49/59
  says (rename back, reconcile), and every window is unregistered and must register again.
- Contradicts ADR-0024:47 and `leftBehind` (".wakeflow-local is not touched"). The ADR's re-enable measurement (verify 16/16) was
  taken with bindings present. J6 (`open-items.md:909`) names only detach-repository, and neither detach-workspace test mentions bindings.
- L01 F1 does not need it: while detached nothing reads bindings, and re-enable brings back the same windows.
- Smallest fix: retire bindings only when `repositoryId !== null`. If the deletion is intended, add a test and update ADR-0024,
  `leftBehind` and J6.

M2. Shipped text still says the whole helper is pre-approved in every window (RC-16, item 4). Since item 4, Design gets no helper
rule; product and test windows get only `deliver *` (tmux) or `landing *` (desktop). Stale places:
- `src/hosts/claude-code/claude-code-agent-text-profile.ts:94` "starts with `--allowedTools` for its role's Wakeflow tools and the helper".
- `:497-500` (README): "every window the helper launches is started with those two tools allowed, so product and test windows do not stop at a permission prompt for them".
- `references/desktop-flow.md:63-64` ("...and the helper itself").
- `desktop-transport.md:121` ("the role's Wakeflow rules and this helper").
- `desktop-transport.md:113-115` still describes a deny-list; the helper now refuses any flag outside
  `--permission-mode/--effort/--model/--add-dir` and any positional argument.
- Smallest fix: one clause per place (Controller: whole helper; product and test: their callback subcommand; Design: none), the
  allow-list instead of the deny-list, then rebuild.

M3. The new `claim-active` guidance is false about the rule this batch changed (item 3).
- `tooling/codegen/refusal-reference.ts:171` (rendered `refusals.md:105`): "Under desktop sessions and Codex no session end closes the
  window, so there only a window observed absent releases the claim."
- `src/capabilities/endpoint/decide.ts:294-297`: `orphan || absent || holderEndedOtherThanClear || (expired && !alive)`. An orphan
  claim releases, and so does a claim older than two hours whose window is not observed alive (`unknown` counts).
- Fix: "...there a session end alone never releases it; a window observed absent does, and so does a claim older than two hours
  whose window is not observed alive". Then `refusals:build` and rebuild.

M4. The register and the hand-back claim an RC-26 test that does not exist (item 6).
- G20 (`open-items.md:688`) says the component test writes "经真实的 hook 观察器" (through the real hook observer); the hand-back
  says RC-26 holds for "the status tests".
- `tests/capabilities/observation/status-cleared-window.test.ts:125-135` writes through `writeHostHookObservation`, the very store
  writer RC-26 names; the desktop case (`:343-380`) adds `takeWorkClaim`.
- Fix: feed the clear's session-end and session-start through `tests/support/claude-hook-observer.ts`, as the endpoint tests do, or
  correct G20.

## SHOULD-FIX
S1. The caller guard (`shared/workspace.mjs:259-274`) passes a cleared or switched non-Controller session, and it is advisory.
- After `/clear`, a product window's new id is unbound (if the host updates `CLAUDE_CODE_SESSION_ID`), so `launch/resume/close` pass.
- `clearedSuccessorOf` (`shared/cleared-session-records.mjs`, used by both helpers) can walk from each non-Controller bound
  session to the caller, which closes the cleared half without any host fact.
- The caller can set the variable itself, so F12 should call the guard a mistake-catcher, not a boundary.

S2. RC-26 for item 1: the new `stale` rule reads `claimHeld` and `delivery.landing`/`resultImported`, but only pure tests cover it
(`inspect-judgment.test.ts` changed one expectation).
- Add one inspect case per side (tmux `return-to-session`, desktop `ask-user stale-holding-work`). Write the landing through the
  observer and the claim through the delivery tools.

S3. L02 D3 is half closed, and A1 is neither closed nor registered (`docs/reviews/2026-12-03-studies/V2-L02-L03.md:72,80,94-127`).
- D3: the Design skill now names `runtime-artifact-outdated`. On desktop, though, a stale Design window still gets `none` and no
  route, and `desktop-flow.md:276` says "Restart none of them" while Design says "needs a restart".
- A1: Codex `WINDOW_RESUME` (`codex-agent-text-profile.ts:113-118`) refreshes peers verify calls `stale`. Codex staleness is
  `unverified`, so that never happens, and `stale-holding-work` is unreachable on Codex.
- Register both under H26 or I24 with the batch that closes them.

S4. No committed test ties the helper allow-lists to the renderer, so a new renderer flag would make every launch refuse unnoticed.
- My scratch check found 0 failures in 192 real renderings: 3 host configs x ledger on/off x 2 transports x every role x pod/non-pod x 0/2 worktrees.
- Fix: export `TMUX_LAUNCH_FLAGS` and `DESKTOP_LAUNCH_FLAGS` to the asset tests, or assert the subset in the renderer tests.

S5. The guarded set is incomplete.
- Desktop `trust` records folder trust but is missing from `WINDOW_MANAGING_COMMANDS` (`desktop.mjs:116`).
- `nudge` is unguarded on both transports; on tmux it types into any window's pane.
- Guard them, or say in F12 why not.

## NIT
- N1. J6 gives the reason "the detached windows are no longer in the config". At order 15 (publish-config is 16) `sourceConfig`
  still lists them, so only the identity-profile reason holds.
- N2. `wakeflow-target/SKILL.md:52-55` (end the turn on `runtime-artifact-outdated`) contradicts `:133-134` ("A refusal means the
  report is not yet importable - fix what it named and import again; it is not a reason to stop working"). Add an exception there.
- N3. The W&P `stale` row (`windows-and-pods.md:123`) omits: never conversed with a claim held is `wait-for-turn`, not `launch-and-bind`;
  on next-message hosts a dialog or typed input gives `ask-user` and a working window `wait-for-turn`.
- N4. `commands/next.md:14` "always that pod's own Demand" says nothing about a user who names another Demand in a pod Controller.
- N5. The new pins in `agent-text-claims-and-choices.test.ts` are substrings: they keep sentences, not rules.
- N6. The host-only checks of F12, H26 and H27 exist only in register prose; add them as rows to the T2 round files.
- N7. A workspace already broken by a stray binding gets no status route to reconcile; register it or add a `next`.

## Departures from the brief
- Item 7 store-level retirement: ACCEPTED, on the identity-profile reason only (N1). Locators left: ACCEPTED (no reader lists them).
- Design without a helper rule: ACCEPTED (its skill calls none; text must follow, M2). Desktop `landing`: ACCEPTED (`desktop-transport.md:166`).
- "Unbound caller passes": NOT ACCEPTED as is. It is right for the Controller's switched conversation, but it also passes a cleared
  product window (S1).
- Self-restart test moved to the Controller: ACCEPTED, because `self` and the `mark` after it are Controller-only (`windows-and-pods.md:146-148`).
- `stale-holding-work` also on Codex and peer hosts: ACCEPTED (harmless, though unreachable on Codex, S3).
- Dropped W&P pointer (RC-15), test skill without backticks, L06 G2 read as G1: ACCEPTED.

## Checklist items triggered
- RC-01: OK. The new enum value is only in the registration result's output schema, which is never stored.
- RC-02: OK. The stray inventory lists regular `<windowId>.json` files outside the config, capped at 1024. Retirement holds the
  `window-binding` lock, settles only those refs' stages and unlinks exact nodes.
- RC-06: OK. Reconcile suppresses `inventory-unavailable` when strays exist and offers one step, tested with hand-restored bytes.
- RC-07: OK. The new step kind runs through the shared maintenance tail.
- RC-08: both helpers changed in one batch; items 2 and 9 are tmux-only by nature; renderer and allow-lists agree (S4).
- RC-09: `return-to-session` reuses `resume --in-place --undo-clear`, which exists since 1.4.7, so a pre-B7a helper runs it.
- RC-12: the stale text looks up the delivery's own `windowId` in this step's status. OK.
- RC-14: no budget changed (pins: N5). RC-15: both artifacts read (gap: S3/A1). RC-16: M2, M3.
- RC-26: OK for the endpoint tests (desktop and Codex) and the detach test; fails for the status test (M4) and item 1 (S2).
  Item 5's direct session-start write is acceptable, because the observer writes session-start regardless of binding.

## Checks (Node 26.13.1, each alone, read before the next)
- `wf verify quick --changed`: passed, 1150/1150, inputsUnchanged (run-uFtB2G); recommends tier 2 (schema change, large selection).
- `check:architecture`: ok. `schema:check`, `helpers:check`, `refusals:check`: exit 0.
- `build:check`: exit 0, Claude manifest d1af56ce693c (matches the hand-back).
- Artifact and release tests: passed, 83/83 (run-S1BSHq).
- `smoke:artifacts` (under the build lock): exit 0, lab 5/5.
- `wf handoff`: passed, 11/11 (94 modified, ahead 26 of origin/main, remote gate green at c4b226f5).
- `git diff --check`: clean. Not run, as instructed: `npm test`, `gate:sandbox`.

## Only a real host can confirm (live-round rows)
1. tmux, auto mode: a product window's own `deliver` runs without a prompt; its `panes` or `launch` prompts or gets `caller-not-controller`.
2. Desktop after takeover: `--allowedTools` still applies (X30 measured only the deny rules); a product window's `landing` runs unprompted.
3. Both transports, product window: after `/clear` and after an in-session `/resume`, does `CLAUDE_CODE_SESSION_ID` name the new
   session, and is `launch` from that window refused or passed?
4. tmux, in-place update mid-delivery: the import is refused with `runtime-artifact-outdated`; inspect gives `return-to-session`;
   the pane restarts with the continue phrase; the import then succeeds on the current artifact.
5. Desktop, same update: inspect gives `ask-user stale-holding-work`. After an archive and a second inspect,
   `recover-session-and-continue` (unarchive, nudge, `send_message`) starts the current artifact. Check how `unconfirmed` is handled.
6. Desktop: a stale window the user keeps talking to keeps refusing writes. Record how long until its old process ends.
7. Desktop: Design's publish after an in-place update is refused and Design reports it. Record the user's real way out (S3).
8. tmux: after `kill-server` or a machine restart, `panes` returns a complete empty list, and inspect judges the window absent.
9. tmux: a never-conversed stale window with typed input in its prompt gets `ask-user`, not a restart (Y28).
10. Desktop and Codex: after an idle holder's process ends, force release is refused with `claim-active`; once the window is
    observed absent, release succeeds.
11. Detach-workspace, then rename back and reconcile: record what the windows need afterwards (M1).
12. From B6: does the host send a session-end for a conversation left by an in-session resume?

## Verified sound
- Judgment: a claim without a landing restarts in place (the delivery then lands on the current artifact); a never-conversed window
  checks the screen first (Y28); the enum is pinned (`window-judgment.test.ts:562`).
- Endpoint reads `sessionEndMeansGone` from the transport. `replayPermit` refuses `binding-changed` after a replace (the test rules
  out the old binding's permit). The cleared route goes to the user, with no tool, exactly when the verdict is `ask-user`.
- Detach-repository: exact-path unlink under the binding lock; the stray step is recomputed at apply and checked against the pinned digest.
- Pod recover keeps a receipt whose checkout is on disk; the disposal text is right (both helpers prepare pod checkouts themselves).
- tmux no-server matches only tmux's two messages. The allow-lists refuse duplicates (except `--add-dir`) and dash-led values. The desktop
  guard matches (bindings hold the Claude session id). The helper settings rule exists only at the program root, so the narrowing holds.
