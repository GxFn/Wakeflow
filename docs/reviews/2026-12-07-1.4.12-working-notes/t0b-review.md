MUST-FIX 8 / SHOULD-FIX 6 / NIT 2
# 1.4.12 T0b: independent review (the reviewer did not write the batch)
Lane f0061f52 + the 10 staged files; breaks in a clone (Ran). test = wakeflow-hook-record-producibility.test.ts, join = its join test.
## MUST-FIX
M1 The shape of 13.342 case 1 cannot be seen by the contract, and the RC-26 retirement claims too much
- Claims: handback:242 "retired as a manual check"; handback:74 "breaking them is caught (b2)". Code: test:428-496.
- Case 1 was two lines added to a module that already read session-end (e74656fe, window-session-facts.ts:235,
  `endedIn(state, running.sessionId)`, running = the unbound switched-in session). (event, field, state) is paired by hand;
  the scan only proves "module M names E and touches F somewhere".
- R1: after :235 add `if (!state.conversed.has(running.sessionId)) return null;`. It reads the UPS of the unbound switched-in
  session, which the observer never writes. Contract 3/3 green. b2 covers only the observer side. Limit 1 (handback:63) and
  the "stays manual" list admit this, but the headline still retires RC-26.
- Fix: "RC-26 narrowed": a new read's state inside an already-declared module stays manual; 13.342 case 1 is of that class.
M2 A new reader module escapes discovery
- Claim: handback:60 "a new module that reads records fails discovery". Code: test:374-386, :458-463.
- R2: new src/application/observation/zz-review-probe.ts with `records.filter((r) => r.event === "stop").at(-1)?.effort`
  over `HostHookObservation[]`. Green: DISTINCT_EVENT omits "stop"/"notification"; effort, permissionMode, model, turnId,
  promptDigest and artifactVersion are not HOOK_ONLY; the records arrive as a parameter.
- Fix: also discover modules that import kernel/hook-observations.js or name HostHookObservation / WindowSession*Record.
  That adds observation-policy.ts, maintain-workspace.ts and wakeflow-hook-workspaces.ts to NOT_READERS (three lines).
M3 Session choices read records from a session's unbound period; the row declares bound only
- Row test:306-309. endpoint/service.ts:553-563 chainOf -> window-session-choices.ts:48-60 walks predecessorOf;
  service.ts:596-603 collects every record of every chain member, and the last permissionMode/effort wins.
- Counter-example: P0 bound; /clear starts P1, never adopted; /clear starts B, adopted. Chain = B, P1, P0. The observer never
  writes P1's UPS/Stop or B's before adoption (unbound), so the rule falls back to P0's mode (documented: open-items:789 (2)).
- Green only because the row says ["bound"]: the 13.342 pattern under a green test, even though the limit is accepted.
- Fix: declare ["bound","unbound"]; add a named EXCEPTION citing open-items 789 (2) (never looser than the configuration).
M4 Four start-record rows declare fewer states than the code reads
- Caller window (test:311-318, ["bound"]): wakeflow-caller-window.ts:44-56 takes session-start.hostProcessId from every
  session the parent process started, bound or not, before filtering by binding.
- Registration evidence, runtime identity, helper session-start evidence (["unbound","bound"]) also read switched-in
  sessions: (11) `self` + `replace` (open-items:789); observation/service.ts:774 (newest version over every session).
- Hides no gap today (start/end are written for every session; switched = unbound on the writer side), but the table is
  wrong, which is the brief's must-fix class. Fix: ANY_STATE on these four rows.
M5 The observed fixture does not refuse host-impossible records, although the handback says it does
- Claims: handback:249 "refuses a record no host produces"; observed-hook-record.ts:22-26. The mapping at :108-131 ignores the host.
- Counter-example: status-codex-unchanged.test.ts:110-131 writes Codex endReason "clear" and startSource "clear"/"resume"
  through writeJudgmentRecord -> writeObservedHookRecord; the observer writes them and the test passes. L13 and test:75-78
  say Codex reports neither.
- Fix: reword to "refuses what the observer does not write in that binding state or on that event"; comment the Codex sites
  as deliberate. Optional: refuse payload keys absent from HOST_PAYLOADS[host][event].
M6 Raw helper records are undercounted and not commented
- Claims: handback:110 "tmux-asset: 3 sites ... Now commented"; test:498-502 says each raw site is commented where written.
- Not commented: tmux-asset.test.ts:1316, :2420, :2536, :3485 and stub `claude` scripts :117, :121, :132
  (`{"kind":"stub",...,"source":"resume"}`, a host key no kernel record carries); desktop-asset.test.ts:118 (stub script).
- Fix: a comment per site or script; correct the count (tmux: 3 commented, 7 not; desktop: the writer plus 1 stub script).
M7 Tier 0 does not select the contract for the src edits it guards (RC-17)
- impacted-tests.ts:92-98 picks path-reading tests by the text `, "src")`. test:458 writes `relativeFiles("src")` (grep: 0).
  The test imports only the observer side, so an edit to window-session-facts.ts or endpoint/service.ts, or a new reader
  module, does not select it; the scan runs only at the gate.
- Fix: write the root as `path.join(process.cwd(), "src")` so the existing edge selects it. Test 3 scans tests/ with no
  edge: register it (tooling is outside the batch).
M8 The turn-complete exception survives the removal of its reader
- Claim: handback:73 "The test fails if the entry stops being needed". test:450-454 checks only that the read is still missing.
- R3: decide.ts:279 and :287 reduced to "stop" (branch gone, type literals kept). 3/3 green. Staleness (test:490-495) covers
  fields, and this row has none. Low impact: a stale exception hides nothing.
- Fix: in the exception check, call deriveTargetCompletion with one turn-complete record and require "confirmed".
## SHOULD-FIX
S1 HOST_PAYLOADS gives the switched start more than the host sends; bound sessions start only as "startup"
- test:82 and :186: the switched Claude SessionStart overrides only `source` and keeps `model`. m1: clear and resume starts
  omit model. A bound session started by clear (adopted successor) or `--resume` is never modelled. No read depends on it
  ("status session model" tolerates null and by test:249-250 should not be listed). Fix: `model: undefined` in the override.
- Evidence for the rest: Claude startup source+model, permission_mode, effort (m1); prompt_id, turn_id, transcript_path (observer
  tests); Codex model, reason other, last message (L13). None: the `effort: {level}` shape; Codex sending no `source` (o2).
S2 Event-agnostic reads are declared per event; one mask has the wrong reason
- Any event: workspace-observation.ts:642 (permissionMode); lastPermissionMode (chain, starts too); cleared-session.mjs:146 and
  the link latestBySession (the bound session's latest record); observation/service.ts:807 (latest.event).
- test:363 masks UPS/Stop/notification/turn-complete in cleared-session-records.mjs as "only start and end"; its own :19 says
  the successor check reads every kind. All bound: nothing hidden today. Fix: an "any" event in R(); a true mask reason.
S3 Part 3 joins a desktop route the shipped text excludes; the half that mattered is open
- The desktop half feeds the helper's `sessions` process view into inspect liveness. desktop-transport.md:156-166 and
  desktop-flow.md:144-149 send liveness to the app's session tools; X17 (open-items:1465, high) was this route.
- The desktop outputs that do enter a tool: launch -> register (not joined), rebind -> replace (joined). Closure files ->
  decommission, where Z11 (tmux windowName vs the closed contract) escaped, are not joined.
- Fix: swap the desktop `sessions` half for launch -> register, or register both gaps with a batch (dual-transport rule).
S4 Unrelated import reorders (RC-22)
- delivery-workspace.fixture.ts (patch:987-1023) and the review fixture (patch:1112-1133) move unrelated imports (generated
  types, codex profile, binding root ref, DemandEventSourcingRepository). The old order passed lint. Fix: put them back.
S5 HAND_WRITTEN pins exact per-file counts (test:503-540)
- Every honest new store test (or T0a property test) fails it, and the fix is to bump a number. Pin instead: (1) zero kernel
  writes in the converted fixtures and their importers; (2) one total outside tests/kernel that may only fall;
  (3) a `hand-written:` reason comment at each remaining site, required by the scan.
S6 Duplication and size (about 1,000 lines against 550)
- runObserver (observed-hook-record.ts:58-69) repeats observeClaudeHook (claude-hook-observer.ts:74-95, 7 importers): fold
  them (about 40 lines). Cut or swap the desktop `sessions` half (about 40 lines, S3). Keep READS, the scan, the tmux join.
## NIT
N1 desktop-asset.test.ts:1840 moved the record cwd from parent/ProductA to the workspace root (the observer writes only to a
   matching workspace). No assertion reads cwd, but the product session now "runs" in the root: say so in the comment.
N2 The contract drives cwd = workspace root only; matching (endpoint/service.ts:586-593, checkouts, pod worktrees) is untested.
## Checked, holds
- Writer set: only from running the observer (test:125-190, read back through the kernel reader); no expected-output table;
  HOST_PAYLOADS keys equal the fragment's observer events (test:170); bound/unbound self-check at test:431-433.
- States: "unbound" has no binding file; "switched" = bound SessionEnd reason resume + unbound start (13.342; H27 2026-12-06).
  Peer host: per-host records and readers. Pod windows: one bindings directory per host (wakeflow-hook-observer.ts:405-420).
- Pre-B6, observer side: b2 rerun in the clone fails test 1 on 'session ended', the link ends and the helper rebind ends.
- turn-complete exception is real: no fragment event, payload map null (observed-hook-record.ts:33-40), reader decide.ts:279.
- Desktop inline refusal: real (privacy-violation at $request.liveness.sessions[0].cwd, join:145-151), fails once admitted; the
  text never passes `sessions` as liveness (desktop-transport.md:156-166, desktop-flow.md:302). Accepted shape, no register.
- Part 2: six files read hunk by hunk, no assertion dropped or weakened, no case removed; ObservedHookRecord typechecks; the
  observer computes prompt facts from the same text; the stub skips only tmux; the two deliberate kernel writes are commented.
- Part 3: bytes unmodified (observationFile by reference; observation from the one stdout line; rebind stdin = inspect JSON).
  Stubs: 12-column list-panes row in the helper's order, `ps` pid/ppid/command, `claude agents` row as interactiveRow.
- Standards: header levels true (1 and 2); 1.9 s of 20, 6.7 s of 90; useDisposableDurability; loadSensitive on the join; no
  skip/only/todo/retry; no secrets, local paths or real ids; HOME as existing helper tests; placement mirrors src.
## Reads (my list from the code, against the 22 rows)
| # | row | declared | from the code | verdict |
| 1 | delivery landing | bound UPS | delivery/service.ts:1490, the route's bound handle; window-route.ts:227 | agree |
| 2 | callback landing | bound UPS | Controller window (bound); result-review/decide.ts:296 | agree |
| 3 | completion at accept | bound stop | decide.ts:271-289, target session (bound) | agree |
| 4 | turn-complete | exception | decide.ts:279; never written | agree; M8 |
| 5 | prompts after landing | bound UPS | target-session-prompts.ts:177-182; result-review/service.ts:881 | agree |
| 6 | managed evidence: stop | bound stop | managed-evidence-capture-planning-service.ts:606-640, route session | agree |
| 7 | managed evidence: prompt | bound UPS | same | agree |
| 8 | registration evidence | unbound, bound start | endpoint/service.ts:586-593 every start; (11) switched | differs: +switched, M4 |
| 9 | session ended | any end | window-session-facts.ts:213, :235; window-switched-records.ts; status | agree |
| 10 | links: start | any start, Claude | cleared-session-link.ts:296-298; window-facts.ts:204-237 | agree |
| 11 | links: end | any end, Claude | same; latest record of any event of the bound session | agree; S2 |
| 12 | runtime identity | unbound, bound start | workspace-observation.ts:662 every session; observation/service.ts:774 | differs: +switched, M4 |
| 13 | conversed | bound UPS | window-facts.ts:268, bound only | agree |
| 14 | host awaits the user | bound notification | window-facts.ts:300-301; observation/service.ts:829 | agree |
| 15 | choices: prompt | bound UPS | endpoint/service.ts:553-603 chain with unbound periods; status :642 any event | differs: M3, S2 |
| 16 | choices: stop | bound stop | same chain | differs: M3 |
| 17 | status session model | bound start | workspace-observation.ts:639-641; observation/service.ts:1238 (bound) | agree; S1 |
| 18 | caller window | bound start | wakeflow-caller-window.ts:44-56, every start of the parent process | differs: any state, M4 |
| 19 | helper landing | bound UPS | hook-records.mjs; tmux.mjs:2100, :2122; desktop.mjs:1047, :1062 | agree |
| 20 | helper start evidence | unbound, bound start | launch waits for an unbound start; (11) self on a switched session | differs: +switched, M4 |
| 21 | helper rebind: start | any start | cleared-session.mjs:145-175 | agree |
| 22 | helper rebind: end | any end | same; latest record of any event (cleared-session.mjs:146) | agree; S2 |
No reader is missing. capabilities/observation/service.ts (398, 725, 774, 807, 829, 1238) reads workspace-observation's
projection, not record fields, so it rightly stays outside.
## Checklist
- RC-01 old readers of new writes: not triggered (no src or record-shape change).
- RC-02 strict inventory meets an unknown entry: not triggered.
- RC-03 tool catalog bytes: not triggered.
- RC-04 long-lived sessions with old definitions: not triggered.
- RC-05 echo of our own writes: applies; the fixture's read-back always echoes through the host-neutral map (M5).
- RC-06 update path to new surfaces: not triggered.
- RC-07 derived pages refreshed: not triggered.
- RC-08 launch arguments vs actual values: not triggered.
- RC-09 helpers change only on reinstall: not triggered (the join test publishes fresh).
- RC-10 tools outside the gate reading artifacts by name: not triggered.
- RC-11 host behaviour written as fact: applies; S1 names the key the host does not send and the unverified ones.
- RC-12 reporting windows from status only: not triggered.
- RC-13 the user's choices in a window: touched by M3; no new behaviour.
- RC-14 text budgets and pinned sentences: not triggered.
- RC-15 both hosts render the same thing: not triggered.
- RC-16 text vs code: applies to comments: the NOT_RECORD_EVENTS reason (S2), the fixture header (M5), the HAND_WRITTEN header (M6).
- RC-17 tests reading files by path: applies, and fails (M7).
- RC-18 registries by file and name: not triggered (no src move).
- RC-19 comments between arguments: not triggered (tests only).
- RC-20 Node-dependent tests: no cp/cpSync and no unclosed handles (RootedDirectory closed in t.after); holds.
- RC-21 source without artifacts: not triggered (test-only).
- RC-22 unrelated import reorders: applies (S4).
- RC-26 records written directly by tests: the subject of the batch (M1 to M6, M8).
- RC-27 reruns after review fixes: not triggered (first review).
- RC-23 changes after the gate: not triggered (no gate cited).
- RC-24 version before artifacts: not triggered.
- RC-25 personal content: none in the new files or the handback.
## Ran (Node 26.13.1 for every node/npm command)
Scratch: <scratch>/
- Lane, read-only: `npm run test:typescript:focused` on producibility, join, status-codex-unchanged: 3/3, 2/2, 1/1 passed
  (t0b-review/baseline.txt). It wrote only the lane's ignored /.build/.
- The harness refused lane edits (writes limited to dev), so breaks ran in a clone (`cp -c -R`, no .git) at t0b-review/copy:
  baseline 3/3 (copy-baseline.txt); R1+R2 3/3 green (break-r1-r2.txt); b2 rerun (UNBOUND_SESSION_EVENTS = session-start
  only) test 1 fails (break-b2-rerun.txt); R3 3/3 green (break-r3-turn-complete.txt). Not run: wf verify, --changed, gate.
- Each break restored from a backup; touched files' sha256 equal the lane's; `diff -rq` lane vs clone (src, tests, assets,
  tooling, docs, plugins): identical.
- Final `git status --short` of the lane: NOT RUN - the harness refuses git aimed at any worktree but dev (`git -C` and cd
  both refused). I wrote nothing in the lane; the maintainer should run it once (expected: exactly the ten staged files).
