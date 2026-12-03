# S1 - whole-branch integration review of 1.4.11 (committed `main..6c2de1ae`)

Read-only. Reviewed committed history only (T1, B1-B4 and their build commits; the uncommitted B5 text was not read).
Nothing in the repository was changed or run except read-only `git show/diff/log/grep`. Paths and lines are at `HEAD`
(`6c2de1ae`) unless a commit is named. "Read" = I read the code path end to end; "inferred" = reasoning without running.

Counts: **MUST-FIX 1, SHOULD-FIX 6, live-round checks 9, verified consistent 14.**

## MUST-FIX before the gate

**M1. Two of B3's record rules read `session-end` records of an unbound session, which the hook observer never writes
(B3 x the observer's binding gate; the per-batch tests write those records by hand).** (read)
- The observer writes `session-start` for every session in a matching workspace, every other event only for a bound
  session: `src/entrypoints/wakeflow-hook-observer.ts:513` (`if (record.event !== "session-start" && !binds) continue;`),
  pinned by `tests/entrypoints/wakeflow-hook-observer.test.ts:472` ("user-prompt-submit, stop, session-end only into the
  workspace holding that handle"). A switched-in session is unbound by definition (`window-session-facts.ts:229`).
- Rule 1 (B3 review-1 must-fix): `movedOnIn` drops a switched-in session once it has an end record
  (`src/application/observation/window-session-facts.ts:232`). That record is never written, so the clause is dead on a
  real host.
  Sequence: A bound in pid P; user `/resume B` in P; user quits B or closes the pane. Then status keeps
  `window-session-switched` (owner user) and `wakeflow_prepare_delivery`/`rearm` keep refusing, indefinitely (until a
  `startup` start reuses P or 30 days pass). Meanwhile inspect with an observation says `absent-*` -> recover. The
  text's third bullet (`assets/agent-text/skills/wakeflow-controller/references/windows-and-pods.md:150-155`) is the way
  out, but it says the records "may still say switched (that conversation left no end record ...)". On a real host
  that is always the case, not an exception. Register L37 (second note, ①, `docs/references/open-items.md:1174`) and the
  B3 commit message claim the fact "ends when that conversation ends".
- Rule 2 (B3 review-2 fix, the state "switched then cleared"): `switchedByRecords` walks `predecessorOf` from the clear
  session (`src/application/observation/window-facts.ts:184-219`). `predecessorIn`
  (`src/application/observation/cleared-session-link.ts:226`) only finds clear-ends that were written, and B's is not.
  Sequence: A bound in P; `/resume B`; `/clear` in B gives C. Then `successorOf(A)` is null and `movedOnFrom(A)` is C
  (source `clear`). `predecessorOf(C)` is null at the first step, so the walk answers false. So status gives no user
  route and prepare issues the permit, while inspect with an observation says `switched/ask-user`
  (`window-facts.ts:233-236`). The delivery is pasted into the user's cleared copy of B and can never land. This is
  item 1 of the brief: one component says "switched" and another acts on "not switched". The register says
  "代码修了，status 与 prepare 各有一例" (`open-items.md:1175`). (It answers right only by accident when A was itself an
  adopted clear successor: the walk then meets A's predecessor.)
- Smallest correction (choose before the gate):
  - (a) Preferred, inferred safe: write `session-end` for every session in a matching workspace, as `session-start`
    already is. The record shape does not change (RC-01 untouched).
    - Readers of an unbound session's end are only `movedOnIn`, `predecessorIn` and `runtimeSessionOf` (bounded at 8);
      the helper's `latestSessionEnd` reads only bound sessions.
    - Update the pinned observer test.
    - In `status-switched-window.test.ts` derive at least one case through `observe()` instead of hand-written records.
  - (b) Otherwise retract the claims: fix the comments at `window-session-facts.ts:31-33,227-232`, the L37 notes and
    `windows-and-pods.md:150-152` ("will still say"). Register rule 2 as an open gap under L37 (a delivery to a window
    switched then cleared is neither refused nor routed). Make the live round expect it.

## SHOULD-FIX

**S1. Y27 and L29 ④ were due in B3 and were missed (B2 x B3; RC-09 docs).** (read)
- Y27 (`open-items.md:1416-1418`, added by B2) defers the stale comment above `RESUME_DROPPED_FLAGS`
  (`src/hosts/claude-code/assets/tmux.mjs:965-966`: "会话最后一次的强度要到 1.4.11 才记") to "the next batch that rebuilds
  the helper anyway". B3 (`e74656fe`) changed `tmux.mjs` and republished the helper bytes, and left the comment.
- L29 ④ carries the same deferral (not located; inferred same situation).
- Correction: fix the comment now. Helper bytes change anyway in 1.4.11 and workspaces republish once. Run
  `helpers:build`/`helpers:check`, then close Y27 (and L29 ④ if it is the same helper). Otherwise reword both notes.

**S2. "Cleared, then switched, then cleared" flips to `cleared` and the Controller adopts the user's conversation
(B3 x the shared successor rule).** (read)
- Sequence: A bound in P; `/clear` gives C (not yet adopted); `/resume B`, so status says switched (user route, as
  intended); `/clear` in B gives D. Now `successorIn(A)` returns D (`cleared-session-link.ts:207-224`: D's clear start
  in P follows A's clear end), and `switchedByRecords` returns false at its first line. Status routes
  `window-session-cleared` to the Controller. The helper's `rebind` uses the same rule and binds D.
- So "switched then cleared" stays the user's, but "cleared, switched, cleared" becomes the Controller's.
- Two more effects:
  - B2's chain for an adopted D runs `[D, B]` (once M1(a) writes B's end), so the values come from the user's conversation.
  - `predecessorOf(D) = B` contradicts `successorOf(A) = D`.
- Correction:
  - Register it as an L37 limit now.
  - Once M1(a) lands, `successorIn` can require that `predecessorIn` from the successor reaches A. That rule is shared with
    `assets/shared/cleared-session.mjs` and its vectors, so change it on both sides in one batch.

**S3. Plan section 8 and H18 understate the hook-record change (B2 x kernel rendering; RC-01).** (read)
- Plan `docs/reviews/2026-12-02-1.4.11-plan.md:176` and H18 (`open-items.md:741`) say "Stop 记录多一个可选键".
- The kernel renders every optional key on every record, null included (`src/kernel/hook-observations.ts:89-90`). So
  every 1.4.11 record carries `"effort"` (null except on Stop), and a 1.4.9 reader refuses every record, not only Stop.
- Impact: only servers not restarted since 1.4.9.
- Correction: one clause in section 8 (or H20 ⑦-⑨).

**S4. A Controller still running a 1.4.10 server drops the carried names on its next `replace` (B2 x older reader;
missing from section 8 and the register).** (read)
- 1.4.10 `applyReplace` builds `launch.values` from the configuration only (`git show main:src/capabilities/endpoint/service.ts`,
  `launchFactsFor`: `values,`).
- An adoption or relaunch registered by that server writes no `sessionPermissionMode`/`sessionEffort`. A later
  relaunch with no turn in between then falls back to the configuration. It is never looser, only the user's tighter
  mode is lost.
- Correction: add it as one more update-window case to H20 ⑦-⑨.

**S5. The time-per-phase note in the D7 row (T1) does not cover B4's closed generation (T1 x B4).** (read)
- `phasesOf` folds every target at every commit (`tooling/metrics/archive-metrics.ts:422-440`), so a target in
  `test-contract-replaced` (and `test-product-defect`) keeps accruing time until the archive.
- The note at `tooling/metrics/archive-report-text.ts:338` names only accepted, superseded and test-accepted. B4 added
  the phase to `PHASE_ORDER` (`:300`) but not to the note.
- Correction: name both closed generations in the note, or stop folding a target after it is closed.

**S6. Small cross-batch doc and comment inaccuracies (B2 x B3 x B4).** (read)
- (a) `src/application/observation/window-switched-records.ts:16-19` says the two readings, when they differ, "lean to
  not refusing". Two exceptions lean the other way, so prepare refuses while status shows no route:
  - status drops all hook facts when `summarizeIncidents` fails;
  - status drops them over the session limit across all events (`workspace-observation.ts:625-714`).
  The `next.md` stop clause makes this a question to the user, not a dead end. Say so in the comment.
- (b) Register order: H23 and H24 (B4) sit between H21 and H22 (B2) (`open-items.md:748-758`). Move H22 up.
- (c) `self` keeps the other conversation (`windows-and-pods.md:142-145`). The `replace` carries A's session values into
  B's binding: they are computed from the old binding's chain (`endpoint/service.ts:678-690,1047-1069`). B ran unbound
  and left no mode records, so until B has a turn a relaunch uses A's tighter mode. It is never looser. One H20 line.

## For the live rounds (only a real host shows these)

1. Whether the host writes a `SessionEnd` for the bound session on an in-session `/resume`, and with which `reason`
   (L37's candidate, never measured). It decides `recordedPresence` and whether the clear link can match.
2. The switched route end to end on tmux:
   - `/resume`, then the user quits the other conversation. Expect the route to stay (today's observer).
   - Inspect with a fresh observation: expect absent, then recover. The route then clears.
   - `/resume` then `/clear`: check whether prepare refuses (it will not, unless M1(a) lands).
3. Desktop: is there one host process per session? If sessions share a host process, a `/resume` in an unrelated
   desktop session would mark bound windows `switched`, and B3 now refuses their deliveries. Also check whether
   in-session `/resume` exists on desktop at all.
4. B2 on tmux, from the plan's rows:
   - manual mode survives clear, adopt and relaunch;
   - configured `acceptEdits` with session `auto` is tightened and named;
   - `--effort` is in the argv at resume, in-place restart and `--undo-clear`;
   - relaunch, no turn, relaunch again keeps the mode: the binding file shows `sessionPermissionMode`.
5. B2 on desktop:
   - `set_session_permission_mode` carries the resolved value, with one approval card;
   - configured `bypassPermissions` is set as `auto` and the user is told;
   - effort and model after the takeover (X40, H19).
6. B3 phrases:
   - en and zh-Hans continue phrase from both helpers, and the tmux self-restart prompt;
   - the target does not list the phrase as an outside instruction;
   - `nudgePrompts` at import counts both the new phrase and an unrepublished helper's `Continue.`.
7. B4 on the real walk:
   - the wrong step takes the way out, and the replacement contract is delivered to the Test window without a B3
     false refusal;
   - a Controller still on a 1.4.10 server refuses only that Demand.
8. A 20-criteria preview arrives whole on Claude Code (E7: Codex not measured).
9. Just after the rebuild, windows still on 1.4.10 servers read 1.4.11 records (with `effort`, without `sessionTitle`):
   status is not degraded and verify's host-hook-channel gate stays green.

## Verified consistent (read unless marked)

1. **One switched rule.** Status, inspect and prepare all use `switchedByRecords`, `movedOnFrom` and `endedIn`, one
   definition each. Prepare feeds only start and end records, which is all the rule needs: `successorIn` reads a
   session's latest record of any event, but after a clear-end a later record requires a resume start. Checkout-missing
   before switched in status is acknowledged in the comments.
2. **Clear chain.** The clear-chain walk (B3) and B2's `clearedSessionChainOf` both use `predecessorOf`. The endpoint's
   chain links come from the same start and end records as the facts index.
3. **Switched windows are never relaunched with the user's values.** Inspect's `launchValues` (B2) do not depend on
   `switched`. A switched window gets `ask-user` with no steps, so no relaunch takes values from the user's
   conversation.
4. **Carried names.**
   - They are written only for source `session`. Replace computes them from the old binding's chain plus its carried
     names. Register (first launch, or after retirement) uses the configuration by design. Relocate leaves them alone.
   - `executionDigest` covers configured values only, and status filters the two names out of `changes`.
   - `admitReplacement` (B1) validates every write: open map, at most 6 configured names plus 2, and the values come
     from the closed mode order and effort set.
5. **Hook-record readers.**
   - The kernel skips unknown keys (since 1.4.10), and the record id excludes title and effort.
   - Helpers only require `sessionId` (`shared/hook-records.mjs`). The census reads through the artifact runtime.
   - No reader of `sessionTitle` is left in `src/` or `tooling/`.
   - Unknown event files are skipped the same way in the prefilter, the scan and the pruning basis.
6. **Delivery paths.**
   - New prepare, prepare replay, new rearm and rearm replay are all checked after the host assets and before the claim.
   - Callback reissue, outcomes and imports are not refused, by design.
   - B4's replacement contract goes through the same prepare. A cleared window is not refused (L37 ③, registered).
7. **Nudges.** They are recognised by record digest, not by the phrase text, so the B3 phrase change cannot break the
   B1/B2 counting at import.
8. **B4 closed phases.** Every `test-product-defect` check in `src/` and `tooling/` is paired with
   `test-contract-replaced` or goes through `isClosedTestGenerationPhase` (grep over `HEAD`).
9. **Text against code.**
   - `commands/next.md:32-34` (stop on `details.nextOwner`), `planning-and-delivery.md:309` and the route paragraph in
     `windows-and-pods.md` match the code.
   - B4's "plan with lineage `retest`" matches tasking, which writes `contract-replacement` itself.
   - The README and `workspace-maintenance.md` relaunch sentences match the resolver. B2 review M1 and S1 are fixed in
     the committed text.
10. **Session-values limits** (H20 ②, in the text): "observer writes prompt/stop only for bound sessions" holds.
11. **Prompts are stored, not re-rendered.** Delivery prompts are kept per envelope, so B1's new reading-order line
    never changes a replayed or re-armed permit.
12. **Register numbering.** None of the new entries (D17, E7, H19-H24, L39, X39, X40, Y27) is duplicated. The duplicate
    G11 predates the branch.
13. **RC-21, RC-24, RC-25.** Every `src/` batch has a `build:` commit after it; the version input says 1.4.11; no local
    paths in the added lines (the one "/Users/" is a test's absence check).
14. **RC-03.** Catalogue +259 B in B4, 645 B left (per the B4 review; not re-measured).

## Item 5: what 1.4.11 writes differently, and what an older reader does

| Shape | 1.4.11 writes | 1.4.10 server / helper / text | In section 8 or the register? |
| --- | --- | --- | --- |
| Hook record | `effort` on every record (null except Stop); no `sessionTitle` | server skips the key, title was already optional; helpers lenient; **1.4.9 refuses every record** | partly (S3) |
| Hook file names | no new event yet; readers tolerate unknown names | 1.4.10 would count them as skipped and never prune them | yes (H19) |
| Binding `launch.values` | `sessionPermissionMode`, `sessionEffort` | read fine; status lists them in `changes`; **a 1.4.10 `replace` drops them** | partly (H20 ⑨; S4) |
| Demand stream | `harness-defect` with `stepIds`, Wakeflow-written options, `test-harness-defect` and `test-contract-replaced`, pending kind `test-contract-replacement`, lineage `contract-replacement` | refuses that Demand only (measured in the B4 review) | yes (section 8, H23) |
| Results (not persisted) | inspect `launchValues` and step `value`; evidence pairs; summary cap 12,000; new blockers and refusals; status frontier `window-session-switched` | 1.4.10 desktop text sets `auto` (H20 ⑧); a switched window is inspected and the user asked; old `next.md` has no stop clause, so it rereads status and may try the refused prepare again (a no-op) | yes, except the old `next.md` |
| Helper assets | phrases and restart prompt (bytes) | maintenance republishes first (RC-09); old `Continue.` still counted | yes |
| Delivery prompt | one more reading-order line | stored per envelope | n/a |

## Checklist, once over the whole diff (committed `docs/standards/review-checklist.md`)

- **RC-01:** see the table. S3 and S4 are the gaps.
- **RC-02:** unknown event files are skipped. Inspect and replace now scan every record and fail on one unreadable record.
  Inspect already did in 1.4.10, and replace always follows an inspect, so nothing new is blocked (inferred).
- **RC-04:** old `next.md` (table). Old-definition sessions on B4 `options`: covered by the B4 review.
- **RC-05:** effort echo handled by segments (H22 tracks the root fix).
- **RC-08:** desktop effort registered (X40).
- **RC-09:** S1.
- **RC-11:** M1 (text states as rare what the host always does).
- **RC-12 and RC-13:** consistent.
- **RC-14:** the reference budget rose 450 -> 470 with the reason stated.
- **RC-16:** M1, S2.
- **RC-17 and RC-18:** per-batch receipts green, not re-run.
- **RC-21, RC-24, RC-25:** fine.
- **RC-23:** no gate yet.
- New kind of miss (not in the checklist): a per-batch test writes a hook record the real observer never writes, so the
  rule is green in tests and dead on the host. Suggested item: "a rule that reads hook records names the observer path
  that writes each one, or one case goes through `observe()`".
