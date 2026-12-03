# S7: what Wakeflow should record of its own acts and of what it observes

- Status: design study for 1.4.12 and 1.5.0, read-only, 2026-12-03, tree `dev/1.4.11` at `6c2de1ae` (uncommitted changes ignored).
  Not a plan and not ruled. `path:line` = read; "(inferred)" = not checked in code or on a host.
- Path keys: UR `src/entrypoints/wakeflow-tool-usage-record.ts` · UM `tooling/metrics/usage-metrics.ts` · HO `src/kernel/hook-observations.ts` ·
  HD `src/kernel/hook-observation-directory.ts` · HF `src/hosts/claude-code/claude-code-hook-fragment.ts` · OB `src/entrypoints/wakeflow-hook-observer.ts` ·
  WSC `src/application/observation/window-session-choices.ts` · WJ `src/application/observation/window-judgment.ts` · NP `src/kernel/next-projection.ts` ·
  NA `tooling/metrics/next-adherence.ts` · DJ `src/governance/observation/demand-judgment.ts` · RR `src/capabilities/result-review/service.ts` ·
  EM `src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json` · RE `src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json` ·
  SR `src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json` · EC `src/governance/demand/event-sourcing/demand-event-stream-commit.ts` ·
  VC `src/governance/demand/event-sourcing/demand-event-sourcing-version-compatibility.ts` · KO `src/kernel/command-shell.ts` · WV `src/workspace/wakeflow-window-session-values.ts` ·
  WP `assets/agent-text/skills/wakeflow-controller/references/windows-and-pods.md` · OF `src/hosts/claude-code/assets/shared/observation-files.mjs` ·
  OI `docs/references/open-items.md` · PL `docs/reviews/2026-12-02-1.4.11-plan.md` · BM `docs/references/backbone-and-measurements.md` ·
  LDM `docs/references/local-data-map.md` · CS `docs/reviews/2026-12-01-collaboration-study.md` · GL `docs/progress/consolidation-gate-log.md` ·
  scratchpad `v1411/`: T2 `t2-design-note.md`, T2D `t2-maintainer-decisions.md`, B2 `b2-design-note.md`, B2C `b2-design-critique.md`, M1 `m1-capture-notes.md`, T1U `t1/WakeflowTestWorkspace9-usage.txt`.

## 0. Conclusion

1. **11 questions kept, 5 dropped** (section 1). Eight get a record; two (check runs, a disconnected server) get none now, for reasons in section 6; one
   (helper failures) and the wake-up question are "later, ride another change".
2. **The first three records need no tolerance step in any shipped reader**, because the readers were made tolerant in 1.4.10 and 1.4.11 or are
   never shipped: (a) four optional keys on the usage line - the window an inspect was about, its judgment, the `next` each result showed, the
   outcome of the import's own commit recording (+<=210 B per inspect line, <=70 B on other lines, no new file); (b) a `launchFlags` key on the
   SessionStart record, read from the host process's argv (<=110 B, one `ps` per process start); (c) a `model-switch` hook event (about 1 KiB per switch).
3. **At the 1.5.0 boundary** (ruled there for the caller and the result's model and mode, PL:41-42): the checkout state at import and decision,
   the values a result was produced under, the caller of each commit. Closed, versioned shapes: readers in 1.4.12, writers in 1.5.0.
4. **Not recorded**: conversation content, host tool calls, screens, the previous binding handle, session titles, page-refresh failures, check runs
   (until stage 2 rules on them), server disconnection (no source event; a heartbeat would be the forbidden background program).

## 1. The questions

| # | Question | Where it came up | Who reads the answer | Today |
| --- | --- | --- | --- | --- |
| Q1 | Which judgment (condition, action, reason) did an inspect return for which window, and did the Controller then act as it said? | T2:11-13, :28; T2D:26-28 (registered for 1.4.12); the 1.4.10 round's labels came from the driver's transcript (GL:7617, :7622) | maintainer: `wf live check`, E1/E2 (BM:134-135) | the usage line keeps `operation=inspect`, ok, role; no window, no judgment (UR:26-30, :108-117) |
| Q2 | Which `next` did each result show, including `status`, read-only calls and window and claim routes? | NA:31-32, :99-101; BM:187; T2 row 12 (T2:43); the K29 reading needed a replay to guess it (PL:257-258) | `wf metrics next` (A1, A2), live check | recorded nowhere (NA:101) |
| Q3 | What was each process segment of a window launched with (model, effort, permission mode)? | H22 (OI:763-765); H20 3 and 6 (OI:746); B2C:7-24 (B1), :97-105 (attack 7) | runtime: `windowSessionChoicesOf` (WSC:101-116) -> inspect `launchValues`; status session values; live check (T2D:21-23) | inferred from changes inside segments (WSC:21-25, :76-95); SessionStart carries neither mode nor effort (M1:31-32) |
| Q4 | Did the user switch model mid-session, and to which alias? | H19 (OI:742-744); PL:246-247; M1:77-83 | runtime: relaunch `--model`; status `session.model` | SessionStart `model` only, a resolved id, omitted after clear and on resume (HO:150-158; M1:12, :25-27) |
| Q5 | Why did an import leave a reported commit without a commit record (`commits-unobserved`)? | BM:107 (11 items, 1-2 commits each, 0 observed, none above 8); t1-table.txt:28; DJ:674-698 | maintainer: `wf metrics demands` C4 (maintainer-tools.md:658) | the per-commit status is discarded (RR:819-846) |
| Q6 | What was the assigned checkout's state when the target reported and when the review decided? | CS:298-300 (5.6); PL:165 (not in 1.4.11); R33 (PL:39); `left-uncommitted` rests on the target's own disposition (DJ:730-745) | judgment attentions, R33's check, archive page | only reported commits, observed at import (RR:797-846) |
| Q7 | Under which model, mode and effort was a result produced, and which window made each commit? | H17 (OI:731); PL:41-42; CS:63, :88, :266-271 | review unit, archive page, verify (B11, CS:79) | the server knows the caller (KO:99-103) but keeps it out of records; `recordedBy` is always the Controller (EM:130-142) |
| Q8 | Which check produced a piece of evidence, how many runs, how long? | PL:265; GL:7696 (timed once); GL:7690 (Test's files hold command and exit code); BM:106 (C3); PL:166 | judgment basis `controller-own-run` (DJ:29-37, :360); the measurement-check rule | the agent's word only (`establishedBy`, `controller-implementation-review-decision.schema.json:490-492`) |
| Q9 | Did a helper refuse or fail during a round? | T2:69; T2 row 29 (T2:60) | live check | helpers keep files only for observations, outcomes and nudges (OF:100-145) |
| Q10 | Did a one-shot wake-up fire? | T2 rows 2, 24 (T2:33, :55); E3 (BM:136) | live check, E3 | a fired wake-up is an unmarked prompt record; its text names window and target (`planning-and-delivery.md:373-382`) |
| Q11 | Is a window's Wakeflow server connected? | L37's open half (OI:1179); GL:7621 | status | no hook fires when a server drops (inferred from OI:1179) |

Dropped (nobody would act on the answer, or it is content):
- **D1** What the Controller told the user, whether it asked (T2:69): conversation content; stays a driver attestation, never a pass (T2D:21-23).
- **D2** Host tool calls - `CronCreate`/`CronDelete`, `get_session`, `AskUserQuestion`, skill reads (T2:28): a PostToolUse hook on every tool of every bound
  session; their consequences already land in records (a resume, a prompt, a binding); no reader would change what it does.
- **D3** The previous binding handle after a replace or decommission (CS:239; T2:103-104): R1's window on usage lines dates every replace; no reader needs the old handle.
- **D4** How often a page refresh failed (BM:155, F8): no decision waits on it; the page self-heals at the next refresh or `status` (`active-projection-refresh.ts:28-37`).
- **D5** Session titles (LDM:61): the user's choice, stopped in 1.4.11.

## 2. The smallest record per question

| Rec | Q | Taken where | Holds (bounds; no content, no secrets) | Written where | Kept | Reader |
| --- | --- | --- | --- | --- | --- | --- |
| R1 | Q1 | MCP entrypoint, after a `register_window_binding` result is projected (today's line, UR:302-325) | `window`: the request's typed id (`^window_<uuid>$`); `judgment`: `condition/action[/reason]` from the result (closed sets, WJ:108-128; <=80 chars); `op` gains `liveness=present` (present form, UR:67-69) | usage line, optional keys, `v` stays 1 | 6 months, 8 MiB a month (LDM:40) | `wf metrics usage`: judgment -> the next act on that window within 30 min (a tool op on usage; a nudge file for `continue`, OF:123-135; a `session-start(resume)` for restart or recover); live check `calls` |
| R2 | Q2 | same, on every `ok` result that has `next` (status too, SR:383) | `next`: the frontier (keys of NP:58-178, kebab, <=64); `nextOwner` (NP:12) | usage line | same | `wf metrics next` joins on Demand and time; live check |
| R3 | Q5 | `import_target_result`: the slice returns the counts of its own commit recording (RR:819-846) as a result member; the line copies them | `commits`: `recorded=,already=,unobserved=,blocked=,skipped=` (counts) | import result member + usage line | 6 months | `wf metrics demands` C4: a cause for each item |
| R4 | Q3 | SessionStart with source `startup`, `resume` or none (the same cut WSC uses, `window-session-facts.ts:96-106` per B2:67-68); the host hook profile reads the host process's argv (ppid is `hostProcessId`, HO:180-185) with `ps -o args=` (the helper already does, B2C:100) and parses three flags | `launchFlags`: `{model?, effort?, permissionMode?}`, labels <=64, model without a leading `-` (unlike HO:404); null when unread; never the argv string | hook record, optional key, outside the record id (HO:548-556) | 30 days (HO:299) | `windowSessionChoicesOf` (segment start value); status session facts; live check `sessionValue` |
| R5 | Q4 | a `PostModelSwitch` handler, async like Notification (HF:18-21); bound sessions only (OB:502) | event `model-switch`; `model` = `to_model` (existing key); `requestedModel` (alias, same grammar as R4's model); `switchSource` (label) | new event kind; the name holds no known event as a hyphen run (HO:96-97) | 30 days | WSC -> relaunch `--model <requestedModel>`; status `session.model` |
| R6 | Q6 | import, before the result event, where `sessionPrompts` is computed (RE:86); the review decision call | `checkout`: `{head: oid or null, uncommittedPaths: 0..1000 or null}` of the assigned checkout; decision: `checkoutHead: oid or null` | result event data v3 member; decision record member | with the archive | judgment attentions, R33, archive page |
| R7 | Q7 | import, from the target session's records already read for `sessionPrompts` (`target-session-prompts.ts:42-44` per T2:27) | `producedUnder`: `{model, permissionMode, effort}`, labels or null | result event data v3 member | archive | review unit, archive page, maintainer C rows by model |
| R8 | Q7 | every append, from the recognised caller (KO:99-103) | commit `caller`: `{windowId, role, podPlacement}`, beside `writer`, outside the command digest and idempotency like it (EC:47-48) | commit member | archive | archive page, verify (B11), a true author beside `recordedBy` |
| R9 | Q9 | each helper command's end | `WakeflowHelperAct {command, status, code or null, windowId or null, at}`, closed tokens | helper observation file, new name prefix | 24 h (LDM:38) | live check |
| R10 | Q10 | observer on `user-prompt-submit`, like permit ids (HO:166-171) | `promptWakeTargets`: <=4 typed target ids from a `- wakeflowWake: <id>` line the wake-up prompt carries | hook record optional key + one text line | 30 days | E3, live check |
| - | Q8, Q11 | no record now (section 6) | | | | |

- R1-R3 never become input: no `src` code reads usage (UR:32-34); the reader takes named members only (UM:480-513).
- Line size: today about 175-230 B (inferred from the members); R1+R2 bring an inspect line to about 385 B, an import line with R3 to about 360 B:
  under the 512 B cap (UR:47), no cap change.
- R4 says what was passed, not the effective value: a flagless resume keeps model and mode and drops effort to the model default (M1:43-49). A
  segment without `--effort` keeps today's rule. On tmux every Wakeflow start passes `--effort` (WSC:21; B2:61-62); desktop takeover passes none
  (B2C:64-66), so desktop records stay mostly null (inferred): register it in section X.
- R5 must stay out of two closed enums: status `lastObservation.event` (SR:962-970) and evidence `hookEvent` (EM:110-118). Status skips the
  event; `record_evidence` refuses to select it. Codex: R4 and R5 are null from the host profile, as `model` and `effort` are today (HO:150-158, :186-192).
- R6 covers the assigned checkout only; every configured checkout (B10, CS:87) is open point 2.

## 3. Compatibility

| Shape | Writer | What the previous version does with it | Tolerance first? | 1.4.12 | 1.5.0 |
| --- | --- | --- | --- | --- | --- |
| usage keys R1-R3 | server entrypoint | 1.4.11 `wf metrics usage` reads named members, ignores the rest (UM:487-512); no server reads usage (UR:32-34) | no | write, read | - |
| import result member R3 | server | result schemas are outside `tools/list` (B2:125); an agent ignores a member it does not use (inferred) | no | write (`schema:build`) | - |
| `launchFlags` R4 | hook observer of the plugin each host process loaded | 1.4.10+ skip unknown keys (HO:89-93); 1.4.9 refuses the record, only for windows unrestarted since 1.4.9 (OI:738); helpers do not check key sets (OI:739); an old observer writes none and the reader falls back to today's rule | done in 1.4.10 | write | - |
| `model-switch` R5 | observer + `hooks.json` | 1.4.11 skips unknown event names, uncounted, pruned by age (HO:94-97; HD:21-24); 1.4.10 counts them skipped, degrades status, fails verify, never prunes (B2:30-35); helpers match `-<event>-` (B2C:71-74): no collision | done in 1.4.11 | write | - |
| result event data v3 R6, R7 | server | closed (RE:9): a 1.4.11 server refuses the whole stream of a Demand holding one (precedent PL:175-177) | yes | accept v3, write v2 (the codec's supported set, VC:13-18) | write v3 |
| decision `checkoutHead` R6 | server | closed decision record: the stream is refused (inferred, same precedent) | yes | accept | write |
| commit `caller` R8 | server | the commit parser admits exact keys (`writer`, EC:88-100); refused (inferred) | yes | accept | write |
| helper act file R9 | helpers (rebuild, republish) | the server scans the helper directory by name prefix, so an unknown prefix is ignored (B2C:102-103) | no | with the next helper rebuild | - |
| R10 line + key | observer, agent text | 1.4.10+ skip the key; old text writes no line: unmarked, as today | no | with R4 | - |

- **1.4.12**: R1-R5 written; R6-R8 read but never written. Supported versions change, so the snapshot compatibility digest changes and each
  Demand replays fully once (VC:13-18). Tests: the usage inventory test (UR:91-93), the hook name rule over `HOST_HOOK_EVENTS` (HO:96-97).
- **1.5.0**: R6-R8 written; the judgment reads R6, the archive page R7 and R8; old streams replay unchanged.
- **Residual**: a window still on a 1.4.10 server (a switched window left alone through an update, GL:7622) degrades at the first
  `model-switch` file; a rollback to 1.4.10 keeps verify red until those files age out under a newer build or are removed by hand (inferred).
  Register it, do not engineer it. `hooks.json` gains an event key: check that hosts older than the one M1 captured on (2.1.333, M1:3, :29-30)
  ignore an unknown event name rather than reject the file (inferred risk; open point 5).

## 4. Cost and privacy

| Rec | Per prompt | Per tool call | Per Demand | Files | Reveals | A window's own shell could forge it, to what effect |
| --- | --- | --- | --- | --- | --- | --- |
| R1-R3 | - | +<=210 B on inspect lines, <=70 B on other `ok` lines; no extra I/O (the append exists; F4 0.24 ms, BM:151) | +5-8 KB at 59 calls (BM:85) (inferred); inspect is half of all calls (T1U:11, 191 of 380) | none | which window an inspect concerned and its verdict; no content | fake lines bend maintainer metrics only; usage is never input (UR:32-34) |
| R4 | - | - | one `ps` per process start per window, about 5-15 ms inside the 5 s SessionStart budget (HF:18) (inferred) | none; +<=110 B on runtime-loading SessionStarts; +~22 B on every other record if rendered null (B2C:89) - omit when null (inferred safe: absent reads as null, HO:150-158) | the user's launch settings (alias, effort, mode); never argv, which may hold a first prompt, a settings path or a resume id | a forged SessionStart shifts "changed by the user" against "echo": the mode never ends looser than configured (PL:76-88), effort stays in the host's set, the Controller names every non-configured source at relaunch (OI:750); same exposure as H20 6 (OI:746) |
| R5 | - | - | about 1 KiB per switch, rare (inferred) | one record file per switch | the user's model alias | a forged alias is carried at relaunch: grammar-checked, passed as one argv entry (B2:128-134); cost or quality, never permission; named at relaunch |
| R6 | - | 2 git processes at import, 1 at decision, about 20 ms each (inferred) | +150 B per result, +60 B per decision | none | commit ids (already in evidence) and a count of uncommitted paths, no names | dirtying or committing before import changes an attention line; the judgment decides nothing (DJ:5-6) |
| R7 | - | no extra I/O | +100 B per result | none | model, mode, effort of a target session | forged Stop records mislabel the page; no gate reads it |
| R8 | - | - | +70 B per commit | none | which window appended | written server-side; the caller recognition rests on hook records (CS:268-271), so forging those misattributes (inferred) |
| R9 | - | one ~200 B file per helper command (inferred) | tens per round | 24 h | command names and outcomes | fake failures in a round's check only |
| R10 | one more pattern over a prompt already read | - | - | +~70 B per record | target ids already in prompts | a fake "wake-up fired" in E3 only |

## 5. What this lets Wakeflow delete

- **WSC:21-25, :76-95, the effort inference**, on every segment with a recorded `--effort`: the user's effort is the last Stop value when it
  differs from the segment's start flag. It stays only for flagless starts (desktop takeover, hand resumes) until desktop is measured (X40,
  OI:1377). The limit "effort changed before the first turn after a restart is not seen" goes from WSC:28-29, WP:174-175 and H20 3 (OI:746).
- **WP:165-166, :171-172** ("a hand-set model is not kept") and H19 (OI:742-744), once R5 carries `requestedModel`.
- **NA:31-32, :99-101**: two of three "invisible" notes (read-only calls and window routes get a `next` on usage lines; the shown `next` is
  recorded); only refused calls stay invisible.
- **T2's planned `saved` predicate for judgment and next rows** (T2:95-97, about 200 + 120 lines; registered for 1.4.12 by T2D:5-8) and the
  consequence-only reading of judgment labels (T2:11-13): R1 and R2 make those rows class 1.
- **maintainer-tools.md:658**'s note on the unexported 8 can cite R3's `skipped`. DJ:316 (a copy of RR:758) and the heuristic at DJ:690 stay:
  the import records commit evidence after the result event (RR:848-859), so no Demand record can carry that outcome without reordering (inferred).
- **H17's unfinished half** (OI:731, the result's model and mode) closes with R7; `recordedBy` (EM:130-142) gets a true caller beside it with R8.
- **Kept on purpose**: the binding's carried names (WV:43-55). They cover records past 30 days (WSC:113-114; WP:176-177).

## 6. Recommendation

First three, in this order (all 1.4.12; sizes inferred):

1. **R1+R2+R3, usage line** (about 80 lines runtime, 120 tooling, tests). Zero compatibility cost; answers Q1, Q2, Q5; makes T2's judgment and
   next rows checkable without the `saved` predicate (T2D:5-8, :26-28) and closes A1's blind spot (NA:99-101). Needs open point 1 first.
2. **R4, `launchFlags`** (about 120 lines: host-profile reader, kernel key, the WSC rule; tests). The root fix H22 asks for (OI:765): an echo is
   told from a change by a record, not by a segment walk. Readers tolerant since 1.4.10; RC-05 (T2:97) becomes a plain comparison.
3. **R5, `model-switch`** (about 150 lines: fragment, kernel event, observer, WSC, the status and evidence exclusions, the alias grammar; text).
   1.4.11 made readers tolerant for exactly this (HD:21-24); ruled for 1.4.12 (PL:246-247). After R4, because the carried model uses R4's start value.

Then in 1.4.12 the readers of R6-R8 (about 100 lines each with tests, inferred); writers in 1.5.0. R9 rides the next helper rebuild, R10 the next
change to the wake-up text, each only if a round still lists it as an attestation.

**Not recording, with reasons**:
- Check runs (Q8): Wakeflow runs no checks; the only source is a PostToolUse hook on every Bash call in bound sessions, whose input is not shown
  to carry an exit code or a duration (inferred; capture first, as M1 did); stage 2 rules on a run record member (PL:166).
- Server disconnection (Q11): nothing fires at the source; the last call of a window proves only that it was alive then; a heartbeat is the
  forbidden background program.
- D1-D5 (section 1); every configured checkout at hand-offs until a real all-role Demand shows edits outside a checkout (CS:309);
  the status line as a writer (B2C:94-95): it runs on every refresh, has no permission mode (M1:31) and no desktop counterpart (inferred).

## 7. Open points only the owner can decide

1. **Window ids on usage lines.** UR:26-30 keeps window identifiers out of the line. Recommendation: admit the typed window id on lines about a
   window, used only for grouping and never printed, exactly as the Demand id is today (UM:15-16).
2. **Scope of the hand-off record (R6).** Assigned checkout at import and decision, or every configured checkout at prepare, import and decision
   (B10, C2/C4/C6/C8 in CS:87). Recommendation: the assigned checkout; widen after the all-role Demand (D9).
3. **Check runs.** Recommendation: not now; capture what PostToolUse(Bash) carries, then decide with the stage 2 candidates.
4. **Desktop parity of R4.** Takeover passes no flags, so R4 mostly says nothing there. Recommendation: ship on both transports (one observer),
   register the thin desktop half in section X, measure in the desktop round.
5. **Rollback and old hosts for R5.** Recommendation: accept the 1.4.10 rollback cost and register it; ship the handler only after the host
   changelog confirms that an unknown event key does not invalidate `hooks.json`.
6. **Helper acts and the wake-up line (R9, R10).** Recommendation: build only when a round's receipt still lists them as attested after R1-R5.
