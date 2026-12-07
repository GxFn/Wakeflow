# B7a fix round - second review (2026-12-05)
Same independent reviewer as round one. Nothing in the repository was changed. Counts: MUST-FIX 1, SHOULD-FIX 0, NIT 5.

## MUST-FIX
R1. The new N7 sentence tells the Controller to apply a plan that belongs to the user to confirm.
- The sentence, at `assets/agent-text/skills/wakeflow-controller/SKILL.md:50`: "When its `local-layout` gate names a `step:`, preview and apply `reconcile`, then call again".
- What the code does:
  - `applyOwnerOf` (`src/capabilities/workspace/maintain-workspace.ts:1443-1458`) returns `controller` only when every step is a private host
    asset or `materialize-local-protocol`.
  - `retire-stray-window-bindings` is a `shared-static` step, so the preview's `next.owner` is `user`. This matches
    `references/workspace-maintenance.md:88` ("Any other step in the plan puts the apply back with the user").
  - It also matches J6 ② ("使用者确认之后应用退役", the user confirms, then the retirement is applied). J6's N7 note ("技能这时预览并应用对账", the skill then previews and applies the reconcile) contradicts ② in the same entry.
- The sentence covers every `step:` the gate can name, including managed blocks in the user's own files.
- The detach test (`detach-repository.test.ts:210-240`) checks the gate code and the step, but not `next.owner`.
- Smallest fix: "...preview `reconcile` and apply it as its `next` says (the user confirms a plan with any step outside the
  reference's short list), then call again"; update the pin and the J6 note; add `equal(reconcile.next.owner, "user")` to the detach test.

## NIT
- N-a (RC-22): import lines were re-sorted beyond the change.
  - `src/hosts/claude-code/assets/shared/host-process.mjs:7` is an import swap and nothing else (it still changes both generated helpers).
  - Same in `wakeflow-static-materialization-preview.ts` and `-step-executor.ts` (import blocks only), `tmux.mjs` (`LOCATORS`/`listJsonNames`)
    and `tests/artifacts/agent-text-live-guidance.test.ts`.
  - Revert at least `host-process.mjs`; the repository uses lint and format only.
- N-b (RC-14): the Controller SKILL budget went from 2,300 to 2,350 words (renders 2,312); the reason is written beside the constant.
  The 1.4.11 gate-log section must also name it.
- N-c: no guard test covers a product window cleared twice. The walk does return the end of the chain: latest clear-sourced start
  in the same host process, and `clearChainReaches` walks back with no cap (`shared/cleared-session.mjs:125-180`). One extra
  `clearClaudeSessionThroughObserver` call in the asset test would pin it at the guard.
- N-d: guard cost when the caller has no binding (cleared or switched Controller, setup session) is not measured: for each
  non-Controller window it reads every session-end record and the records after the latest one. A bound caller reads only the
  binding files; polling paths run the guard once per invocation. Acceptable.
- N-e: `tests/capabilities/endpoint/inspect-stale-delivery.test.ts` is untracked; the commit must add it.

## Guard `assertCallerMayRun` (brief item 2)
- Call sites: once in each helper's `main` (`tmux.mjs:2367`, `desktop.mjs:1091`), after parsing and `readConfig`, before the
  `switch`, so before any effect. The callback subcommand returns first, with no reads.
- Contexts that are not a Controller window, none refused wrongly:
  - The status-line script and the hooks never run a helper. `deliver` and `landing` run in-process with no nested helper call.
  - A pod's Controller has role `controller`.
  - A Controller cleared several times passes: Controller chains are not walked.
  - A window missing from the config passes (fail-open).
  - Unreadable bindings or hooks pass: `readBoundedJson` returns null, and `clearedSuccessorOrNull` catches `HelperFailure`.
- Product, test and Design skills call only `{{deliveryAction}}` and `{{resendGuard}}`, which render `deliver` or `landing`; checked as decided.
- Tests on both helpers:
  - A bound product window is refused for launch, resume, nudge, panes and teardown on tmux, and for launch, nudge, trust and sessions on desktop.
  - Its callback is allowed, and so is a session with no binding.
  - A cleared product successor is refused and the Controller's cleared successor is allowed. The clear records go through the real observer.

## Round-one items
- M1: closed (preview `projectionFileExists(..., repositoryId !== null)`, executor `continue` when null; the detach-workspace test
  asserts the binding bytes stay, registered through the real observer and the tool; J6 says so).
- M2: closed (profile `:94-96` and README in both languages, desktop-flow `:63`, desktop-transport allow-list and `:121`).
- M3: closed (refusals and the W&P release clause; true to `decide.ts:294-297`).
- M4: closed (the clear goes through `observeClaudeHook`; G20 is now true).
- S1+S5: closed (one rule; F12 calls it a mistake-catcher and registers in-session `/resume` for the live round).
- S2: closed (new level-2 test: landing through the observer, claim through the prepare and record tools).
- S3: closed (texts agree; two routes registered under H26).
- S4: closed (lists read from the published bytes, checked both ways across roles, transports, pods, session values and extra directories).
- N1-N5: closed (N5 imports actions and ask reasons; subcommands and flags stay substrings). N6: not done, by decision.
- N7: NOT CLOSED as written (R1). The status route is registered in J6 for 1.4.12.

## Checks (Node 26.13.1, each alone)
- `wf verify quick --changed`: passed, 1165/1165, inputsUnchanged, run-KAGaDL (111 changed; recommends tier 2).
- `check:architecture`: ok (1219 modules).
- `schema:check`, `helpers:check`: exit 0. `refusals:check`: exit 0 (209 reasons).
- `build:check`: exit 0. Claude Code manifest 155833cbba03, matching the hand-back.
- Artifact and release tests: 83/83, run-N4T6dO. `smoke:artifacts`: exit 0, lab 5/5.
- `wf handoff`: passed, 11/11 (110 modified, 1 untracked, ahead 26 of origin/main, remote gate green at c4b226f5).
- `git diff --check`: clean. Not run, as instructed: `npm test`, `gate:sandbox`.
