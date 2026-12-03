# B2 review (independent; uncommitted tree on `dev/1.4.11` at `54add73a`)

Counts: MUST-FIX 1, SHOULD-FIX 3, NIT 5. The code is sound: the resolver, the chain rule and the binding writes do what
the second set of decisions asks. The one must-fix is a self-contradictory rule in the shipped text.

## MUST-FIX
**M1. The relaunch sentence says two different things; read literally it drops the `tightened`/`not-kept` notices (RC-16, RC-13).**
`assets/agent-text/skills/wakeflow-controller/references/windows-and-pods.md:134-137` tells the Controller to name "every
value whose `used` differs from its `configured` one - whatever its `source` (`session`, `tightened`, `not-kept`,
`transport`)". But for `tightened` and `not-kept`, and for desktop effort `transport`, `used === configured`
(`claude-code-window-launch-instructions.ts:183-208`, confirmed over 1,680 cells). Read literally, a `plan` that is not kept,
a looser mode that was tightened, or a desktop effort the user changed is never named. The decisions' live row "`plan` not kept
(told)" would fail, and so would X40's claim "Controller 照规则点名它" (`docs/references/open-items.md:1356`). The README
says something else again: "names any value that is not the configured one" (`claude-code-agent-text-profile.ts:508`).
H21 (`open-items.md:747`) repeats the contradiction and the pin keeps it (`tests/artifacts/agent-text-cleared-window.test.ts:77`).
The decision's own wording has the same flaw. Its intent, together with note §4 and critique B3, is "name every value
whose source is not `configured`".
Fix: "...every value whose `source` is not `configured` - `session` (the session's tighter value is kept), `tightened` or
`not-kept` (the session's value is not kept), `transport` (this transport sets another value) - ...". Write the same in H21
and the pin. A source-based pin then guards the rule, not just the words (RC-14).

## SHOULD-FIX
**S1. The README promises effort at a relaunch on both transports (RC-16, RC-11).** `claude-code-agent-text-profile.ts:505-507`
(EN) and `:547` (ZH): "its permission mode and reasoning effort come back when it is resumed, and when it is relaunched
within what the config allows". On desktop a changed effort is `transport` and the configured value is used (X40). Fix: append
"(reasoning effort under tmux; under desktop sessions a relaunch uses the configured effort for now)", and the same in ZH.
**S2. The register does not say what a Controller holding the 1.4.10 desktop text does (RC-04).** It still sets `"auto"` after a
relaunch. That overrides a carried tighter mode (manual is lost again until the next relaunch) and, with a configured
`acceptEdits`, loosens past the configuration as in 1.4.10. The relaunch after that tightens it again. Plan §8 says this, but
H18, L36, H21 and X40 do not. Fix: one line in X40 or H21, citing the profile's "read a reference again" rule and the desktop
round as the check. In the same line: after a rollback to 1.4.10, an already-drifted window's `changes` lists
`sessionPermissionMode`/`sessionEffort` (`git show 5f3e3481:src/capabilities/observation/service.ts`, `launchValueChanges`, no filter).
**S3. Two cheap endpoint vectors are missing (decisions "Tests", B1 for effort).**
`tests/capabilities/endpoint/inspect-launch-values.test.ts` proves B1 for the mode only. Add to its first test:
(a) a turn in S1 with an in-segment effort change, then after the replace into S3 assert that `sessionEffort` is written and
that `again` carries `--effort <that>`;
(b) a later replace after a turn whose mode equals the configured one, then assert that `sessionPermissionMode` is gone. It is
gone today because `applyReplace` builds `launch` fresh (`service.ts:1525-1530`); the assertion keeps it that way.

## NIT
- `launchValues` schema description (`...registration-result.schema.json:265`): "the value used in execution and the steps"
  is not true for the permission mode at a resume, in-place restart or undo-clear (the helper drops the flag). Add "the
  permission mode applies only at a relaunch".
- H20 status (`open-items.md:742-744`): the decisions say the limits go into "the text and the register", but ③–⑥ are only in
  the register. Either add one clause to the windows reference or note that the owner agreed to register-only.
- `clearedSessionChainOf` (`window-session-choices.ts:48-61`) is a second chain walk beside `runtimeSessionIn`
  (`cleared-session-link.ts:239-250`). A `chainOf` on `ClearedSessionLinks` would serve both.
- Desktop, configured `bypassPermissions`, observed `plan`: reports `transport`, so "plan not kept" is never said. This is
  correct under the M4 precedence. Once M1 is fixed, the sentence for `transport` covers it.
- A carried name is dropped when the used value equals the configuration at a replace (by decision). If a carried
  `acceptEdits` meets a configuration toggled to `acceptEdits` and back, with two relaunches and no turn between them, the
  session's tighter mode is lost. It is never looser than the configuration. Rare; one line in H20 would be enough.

## The four departures
1. **Names written only for `session`, not desktop `transport`: agree.** Writing the substitution `auto` would turn a
   transport rule into a remembered "session" choice. On desktop the result is the same either way: with no records the
   configured `bypassPermissions` maps back to `auto`. Desktop effort `transport` has `used === configured`, so the decision
   would not write it either.
2. **Desktop changed effort reported `transport`, configured value used: agree.** This matches "desktop effort stays as today
   (the launch flag)" and critique S2. Reporting `transport` (rather than `configured`) is what lets the user be told. That
   needs M1 fixed, or the notice is lost.
3. **`--bg` gets the resolved mode (`bypassPermissions` starts as `auto`): agree.** The change is never looser, and it is
   consistent with "never bypassPermissions on desktop". It is stated in `desktop-transport.md:79-91` and pinned by the
   endpoint test (`--permission-mode auto`). A carried `default` makes the background first turn run in manual, as tmux does
   at a relaunch. The published helper and the MCP tools stay allowed by the allow rules.
4. **About 2,000 added lines (runtime about 770, tests about 1,180, text 49, register 23) against 900–1,000: acceptable.** No
   dead code (knip green). The mode order and the effort set exist once. The overrun is mainly test vectors the decisions
   list and dense comments. The only duplication is the NIT above.

## Checklist (committed version)
- RC-01 yes: 1.4.10 `parseHostHookObservation` requires the known keys and ignores the rest, and the record id ignores
  `effort` (`5f3e3481`, `:590-633`, `deriveHostHookObservationId`). The binding schema and module are unchanged since 1.4.10
  and `launch.values` is open (16 names; the names match its pattern). The inspect result is not persisted, and helpers
  ignore unknown members (`tmux.mjs:305-325`, `desktop.mjs:267-286`). 1.4.9 still refuses `effort` (plan §8).
- RC-02 yes: unknown-event files are skipped in `namePrefilter`/`scanEntry`, not counted, pruned by age
  (`isExpiredRecordEntry` uses the relaxed pattern) and never used as the pruning basis (`newestOtherRecordCompact`). A
  record-named leaf directory is still unreadable. Tests: `hook-observations-forward.test.ts`. The oversized-load fixture
  uses `stray-*.txt`, so it is unaffected.
- RC-04 partly: no request members change. Desktop old-text behaviour is not in the register (S2).
- RC-05 yes for effort: I traced two config changes with in-place restarts, the first restart after 1.4.10 (no `effort` on
  older records) and a hand-edited `--effort` before registration. None is judged the user's (changes sit on segment
  boundaries, nothing is carried at register). The mode is not inferred, by design.
- RC-08 yes: on tmux `--permission-mode`/`--effort` decide a relaunch, the helper drops mode and model at resume, and effort
  is passed. On desktop the step sets the mode. Desktop effort is X40, the model H19.
- RC-09 yes: helpers unchanged. The server needs no new helper output. Stale comment registered as Y27.
- RC-13 yes for code (kept within limits, nothing reverted). Text: M1.
- RC-14 partly: old pins "covers every window" and "the next launch intents carry it" are now asserted absent; the new
  windows pin guards contradictory words (M1). Budgets unchanged, artifact tests green.
- RC-15 yes: the Codex rendering of `windows-and-pods.md` reads correctly (`launchValues` null branch). Desktop text is
  Claude-only.
- RC-16 no: M1 and S1. The rest checked: desktop-flow Step 1 and the resume list, desktop-transport, README `:41`/Q4,
  workspace-maintenance 128-142.
- RC-17 no trigger: the new tests read no `src/` by path; agent-text pins go through existing resource edges.
- RC-18 yes: two new `src/` files. The inventory, complexity, error-family and registry tests were all selected and passed in
  tier 0. Architecture check green. RC-19/22: handoff whitespace and `build:check` green, no unrelated import reorders.

## What I verified and found sound
- Resolver: an independent script against `plugins/claude-code-wakeflow/lib` covered 3 configured modes × 4 efforts ×
  10 observed modes (null, `plan`, `dontAsk`, unknown, empty, wrong case) × 7 efforts × 2 transports = 1,680 cells. No cell
  is looser than configured, no desktop cell is `bypassPermissions`, the source is correct in every cell, and the rendered
  `--permission-mode`/`--effort` always equal `used`.
- B1 by hand: S1 manual plus a turn; clear; the adoption replace (chain S1) writes `sessionPermissionMode=default`. The
  relaunch inspect (chain S2,S1) sends `default`, and the replace writes it again. With no turn in S3, chain [S3] has no mode
  and the carried name gives `default` again. Effort follows the same path through step 2.
- `executionDigest` covers configured values only (`service.ts:1064-1069`), and `launchValueChanges` filters the names. The
  endpoint test shows drift `current` and later reports only `permissionMode`. A replace never keeps old names.
- `launchValues` comes from the one producer (`inspectionResult`) and is null on Codex (tested). The generated module
  matches (`schema:check`).
- New register numbers H19–H22, L39, X40, Y27 are not used anywhere else in `docs/`. H18 and L36 close with the open items
  listed. Plan §12 already corrects "偏向紧的一侧".
- The naming-rule test enumerates `HOST_HOOK_EVENTS`. Observer test: `effort` is recorded only on Stop, with each bad field
  set to null.

## Checks (Node 26.13.1, `.nvmrc`)
- `wf verify quick --changed`: passed 1,330/1,330, 245 files, `inputsUnchanged`. Receipt `.build/verification/run-yEs1UR`.
  New files: level 0 at 7-21 ms, `inspect-launch-values` (level 2) at 16.6 s, forward test (level 1) at 2.0 s; all within budget.
- `schema:check` ok (100 schemas); `helpers:check` ok; `smoke:artifacts` exit 0 (verify ok on both artifacts, 5/5 lab).
- `wf handoff` passed all 11 items (remote gate, node pin, audit included).
- `git diff --check` clean; `git status --short` at the end byte-identical to the start (68 lines). Not run: the full gate
  (tier 2) and any live host round (tmux and desktop both unverified, as the register says).
