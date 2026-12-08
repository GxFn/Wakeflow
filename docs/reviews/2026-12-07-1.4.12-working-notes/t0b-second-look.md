LAND AFTER 1 FIX
# T0b second look: the fix pass against the maintainer's decisions (t0b-fix-brief.md)
Read t0b-fix-handback.md as claims, the patch (18 files) and the staged lane files. The breaks ran in a scratch clone of the lane.
The one fix is F1 below (about 3 lines). Nothing else blocks.

## Per item
| Item | Verdict | Evidence |
| M1 | done as decided | The test header (lines 44-47) states the limit in plain words; R1 stays green, as the handback shows |
| M2 | done as decided | KERNEL_RECORDS plus a 10-name RECORD_TYPES. It also found delivery/decide.ts, now in LANDING (a real miss in pass 1); 3 NOT_READERS with reasons. My R2 rerun: fails "outside the table" |
| M3 | done as decided | Both choices rows are ["bound","unbound"]; CHOICES_GAP cites H20 (2). It fails only when the observer starts writing those records, not when the chain read goes (no stillRead). Acceptable, and the handback says exactly this |
| M4 | done as decided | ANY_STATE on registration evidence, runtime identity, caller window and helper start evidence |
| M5 | done, the strong way | One table, HOST_PAYLOADS, exported by observed-hook-record.ts and imported by the contract (no copy). runObserver refuses a key not in the table, and a value outside an array; 9 funnel calls. My break: fails (Q1) |
| M6 | done as decided | Comments present at tmux :115, :132, :1319, :2177, :2259, :2424, :2541, :3161, :3491 and desktop :112, :458; counts corrected (tmux 10, desktop 2) |
| M7 | done (its half) | Both roots are `path.join(process.cwd(), ...)`; grep finds `, "src")` in the test. The handback's selection check shows the src edge picking it. The proposed tests/ edge (mention `process.cwd(), "tests")`) is right |
| M8 | done as decided | stillRead runs deriveTargetCompletion on one turn-complete record. My R3 rerun: fails "an exception is no longer needed: completion evidence: turn-complete" |
| S1 | done as decided | Switched start `{ source: "resume", model: undefined }`; the model row is gone and model is a tolerated field of "status session facts" |
| S2 | done as decided | `"any"` event form, 4 rows; the mask reason on cleared-session-records.mjs is now true |
| S3 | done by the fallback | The desktop `sessions` half is removed. Joined: tmux panes->inspect and rebind->replace; desktop rebind->replace. The fallback is acceptable under the decision; the gap is in Q2 |
| S4 | done as decided | Only imports related to the change differ in both fixtures (patch :1712-1742 and the review fixture) |
| S5 | done as decided | Rule 1 (no kernel writes in fixture users, transitively) plus an exact total of 27; the choice and its reason are stated. The value of the pin is in Q4 |
| S6 | done, with a knock-on | observeClaudeHook calls runObserver; the 7 importers' call sites are unchanged. The fold made two more files "users", so they were converted (Q3) |
| N1 | done | Comments at clearDesktopWindow and the nudge prompt site |
| N2 | nothing, as decided | |

F1 (the fix): tests/capabilities/endpoint/service.test.ts:126-140 `sessionRecord` picks the observed fixture or the funnel by
`existsSync(input.cwd)`. Today only session-start and session-end go through it, and those are written in every binding state,
so nothing is hidden. But the guard is now chosen by the environment: a future `sessionRecord(..., { event:
"user-prompt-submit" ... })` for an unbound session in a missing checkout would be hand-written silently, which is 13.342's
pattern. Fix: in the funnel branch, throw unless the event is session-start or session-end, which keeps the reason true. Better,
if cheap: create the checkout under a per-test parent and drop the branch.

## Answers
1. M5. Yes, from one table. A payload key absent from HOST_PAYLOADS[host][event] is refused. So is a value outside an array
   entry (Claude SessionStart source; Codex SessionEnd reason ["other"]). Scalar entries accept any value, and a combination
   the host never sends together is not seen (for example model on a clear or resume start); the handback says so.
   My break: in status-codex-unchanged.test.ts the Codex clear-successor start was routed through the observed fixture. It
   failed with "codex does not send source "clear" on SessionStart: a record no host produces ...". That is a key Codex
   never sends, refused.
   The funnel is used in 9 places; I read each reason against the code. All hold: an unbound prompt (session-prompts); a legacy
   landing without promptCharacters, which the test asserts as recordCharacters null (host-assets); a forged stop carrying a
   prompt digest (delivery/service); Codex source on two starts (switched-window); a Codex Notification (observation/service);
   a Codex source or end reason (status-codex, where "startup" is also a source Codex never sends); turn-complete (review
   fixture). The one weak case is endpoint/service: the reason is true, but it is a fixture limit, not a host impossibility,
   and the branch is chosen implicitly (F1).
2. S3. The contract test keeps its name: writer set from the observer against declared reads per state. The join test is
   partial, joining 3 of the 7 helper->tool routes, and should be described that way. Sentence for the register:
   "T0b joins helper output into the public tool only for `rebind` -> `replace` (tmux and desktop) and tmux `panes` ->
   `inspect`; on neither transport are the `launch` output -> `register` and the `close`/`teardown` closure files ->
   decommission joined (the route Z11 escaped by), and the desktop inline `cwd` refusal is no longer tested."
3. S5/S6 knock-on: nothing got weaker. I scanned the whole patch for lines with equal/deepEqual/ok/rejects/throws/assert/
   expectFailure/match: zero removed or added outside the three new files.
   - endpoint/service.test.ts: six writers changed (:146, :162, :217, :1067, :1450, :1975); every assertion around them is
     unchanged.
   - desktop-asset: clearDesktopWindow and the nudge prompt now go through the observer. The digest is computed by the
     observer from the same text and the assertions are unchanged; cwd moved to the root, and no assertion reads it (N1).
   - The other conversions also keep their assertions. The host-assets "unreadable" record file is now found by recordId
     instead of resourceRef.
4. The 27: half guard, half noise. Its falling side is useful, because a conversion must lower it and locks in the gain. Its
   rising side is noise: a legitimate new forged record just bumps it. It counts call sites, not records, so endpoint's
   `sessionRecord` serves six records and counts one. Better form: keep rule 1; pin exact equality only on the 18 direct
   kernel writes in files that do not use the fixtures (a true not-yet-converted ratchet); leave funnel calls uncounted,
   since each must carry a non-blank reason that review reads (or list the reasons, not a number).
5. No new MUST-FIX by my original standard: the breaks and claims I checked hold, and the handback's limits are stated
   honestly. New SHOULD-level items: F1 (the one fix I ask before landing); the one-direction CHOICES_GAP (M3 row above);
   size +1,152 against about +1,003, driven by the decision S5 rule 1 (six more files converted). Acceptable, since the
   maintainer said not to squeeze.

RC-26 can now honestly read "narrowed". Take the handback's wording (t0b-fix-handback.md:167-187) with four edits:
- "every rule's (host, binding state, event, field) read" -> "every read declared in the table".
- "every module under src/ that reads records" -> "every module the scan discovers (read entries, the kernel import, record
  types, hook-only fields, event literals)".
- "refuses a key or value the host does not send" -> "refuses a key the host does not send on that event, and a value outside
  the closed sets the table lists; it does not see a combination the host never sends together (model on a clear or resume
  start)".
- Under "Still checked by hand" add: "a test helper that chooses between the observed fixture and writeUnproducibleHookRecord
  by a runtime condition" (F1's shape).

## Ran (Node 26.13.1)
- Scratch clone of the lane tree (cp -c -R, no .git). Dir: <scratch>/t0b-second/ (copy/, breaks.txt).
- One run, `npm run test:typescript:focused` on status-codex-unchanged and the producibility test, with three breaks applied
  together:
  (a) M5: the Codex `source` start routed through the observed fixture;
  (b) R2: a zz-review-probe.ts reading `.effort` off stop records;
  (c) R3: the turn-complete branch removed from decide.ts.
  Result 1 pass / 3 fail, each failure carrying its own message ((a) host refusal, (b) "outside the table", (c) "no longer
  needed"). The clone was restored afterwards: `diff -rq` of src and tests against the lane is identical.
- No write in the lane or in dev beyond this file; no gate, no artifact build, no wf verify (the handback's receipts were not rerun).
