# Review 2 of batch B3 (1.4.11): the ended-conversation fix and the `window-session-switched` refusal (read-only, nothing edited)

## MUST-FIX (0): none. No prepare is refused over an unrelated unreadable file; no callback, import or outcome is refused.

## SHOULD-FIX (4)

1. **(a) `/resume` then `/clear` slips past both status and the refusal.** `src/application/observation/window-facts.ts:190` drops every moved-on
   session that started from `clear`. Example: A is bound in process P; `/resume B` in P; `/clear` in B gives C in P. Then `successorOf(A)` is null
   and `movedOnFrom(A)` is C, so status and prepare both say "not switched", while inspect with an observation says `switched` (`:207-209`). The
   window runs the user's cleared copy of B, and a delivery lands there unproven. Smallest fix: when `movedOn.startSource === "clear"`, walk
   `links.predecessorOf` from `movedOn` (at most `CLEARED_SESSION_CHAIN_MAXIMUM`) and call it switched unless the walk reaches `sessionId`. A plain
   clear of A reaches A, so today's answer stays. Add one status case and one prepare case, or register it as a limit under L37.
2. **(d) The records-only `switched` still never expires in two cases, and now it blocks deliveries.** (i) The switched-in session leaves no
   `session-end`, e.g. its pane is killed (not measured). (ii) A new `claude --resume` or `--continue` process reuses the dead window's pid. The host
   documents source `resume` for that, the same as an in-session `/resume`, and `window-session-facts.ts:230` treats only `startup` as pid reuse.
   A way out exists: an inspect with an observation judges the window absent (the absent rows come before `switched`,
   `window-judgment.ts:269-289`), and its steps bring it back. But `windows-and-pods.md:128-133` forbids touching the window until the user answers,
   and says nothing of this. Fix: one sentence after `:147` ("If the user says that window is closed or was never switched, inspect it with an
   observation: a window that is gone is judged absent and its steps bring it back"), and register both cases.
3. **(d) With a Demand id, `next` still names the Controller for the step the server refuses.** The test pins
   `["implementation-delivery-planning","controller"]` (`tests/capabilities/delivery/host-assets.test.ts:611`). `commands/next.md:25-28` says to
   reread status after a refusal and to keep going while the owner is the Controller, and status returns the same `next`. This is not a dead end,
   since the refusal note says to tell the user, but the authority and the refusal disagree. Fix: one stop clause at `next.md:28-32`: "a call was
   refused with `details.nextOwner` naming someone else".
4. **(h) Missing tests.** (i) The cannot-tell branches of `window-switched-records.ts:48,52-55`: an unparsable session-start file, a directory where
   a record should be, and an unreadable hook directory should each leave the prepare committed, neither refused nor failed. (ii) A rearm replayed
   with the same key while switched (the prepare replay is covered). (iii) A callback-mode rearm while the Controller's window is switched: it must
   pass (`service.ts:2032` returns before the check). (iv) Codex never refusing (guarded by `clearedSessionRebind` only).

## NIT (3)

5. **(a) "Same fact, same limit" is close but not exact** (`window-switched-records.ts:16-17`, `service.ts:974`, the note's "status names the
   window"). The rule functions are shared. Prepare feeds only start and end records, while status's `successorOf` reads A's latest record of any
   event; I checked that this cannot make prepare true while status is false. Three exceptions: (i) an unparsable record, or a leftover directory
   or link in the hook tree, makes prepare pass while status still names the route (the safe side); (ii) on a worktree window whose checkout is
   gone, `checkout-missing` comes first (`window-judgment.ts:279-289`), so status gives the Controller `window-launch` while prepare refuses and
   names `window-session-switched`; (iii) status drops all hook facts when `summarizeIncidents` fails or above 16,384 sessions across all events
   (`workspace-observation.ts:633-635,673-714`), so prepare can refuse while status shows no route. Fix: make the comments and the note say
   "the same rule over start/end records; no refusal when any record cannot be read".
6. **Dead guard and a second read.** `src/capabilities/delivery/service.ts:985` can never fire: `readWakeflowWindowBinding` already fails
   `binding-host` (`wakeflow-window-route.ts:134-136`). `:987-992` rereads the binding inventory that `loadRoute` has just read.
7. **`windows-and-pods.md:136-148`.** (i) The helper's `resume --in-place` cannot bring back the Controller's own window (`tmux.mjs:1104-1107` refuses
   with `self-mismatch`); add "(not your own window: there only the user can `/resume`)". (ii) After closing, the window is routed as gone: its bound
   conversation is resumed when it has held one, so "launching it afresh" is true only otherwise.

## Checklist (`HEAD:docs/standards/review-checklist.md`)

- **RC-04** (yes, sound): no request member changed and the descriptions list no preconditions. A Controller still reading 1.4.10 references gets the
  new reason with `details.nextOwner: user`; its `next.md` rereads status on refusal, and inspect gives `switched`/`ask-user`.
- **RC-06** (no trigger from the addition): no new directory, lock or file kind, and the status order is as checked in review 1. A Demand updated in
  flight, with a prepared delivery to a switched window, can still record its outcome or be cancelled (cancel blocks only on a pending review).
  **RC-07** (no trigger): no new apply or recover path; the refusal precedes `takeClaim` and the command, a replay writes nothing (`demand-append.ts:270-279`).
- **RC-12** (yes): "never that the others are fine" is kept. `:321-324` gives one example of records that cannot tell; SHOULD 1-2 add more.
  **RC-16** (yes): `planning-and-delivery.md:309` names the refusal and the reference is regenerated; descriptions need no change; SHOULD 3 remains.
- **RC-17** (yes, sound): the new tests import their modules, the phrases fixture reads only its temporary config, all six ran in run-bO9dSg.
  Others: RC-05, Wakeflow's own restarts resume the bound session (excluded), the pid-reuse echo is SHOULD 2; RC-15, the paragraph is identical
  in both artifacts (diffed) and Codex never judges `switched`; RC-18, knip passes in both modes and the architecture check is green.

## Verified and sound

- **Review-1 must-fix:** `endedIn` is the one definition used by status, by inspect (the endpoint feeds every start and end record) and by prepare.
  When B ends, the window falls back to the bound session's own records: no route, or `stale-window-resume` once A has also ended. A later
  `/resume B` makes it switched again. The status test covers this, including a held claim and the Controller's own window.
- **Layering and shared code:** `application/observation` may import kernel, workspace and foundation (`layer-map.cjs`); it reads only the
  transport's `clearedSessionRebind`; `details` carry the window, route and owner, no session id. **Cost:** on Claude, each prepare, rearm or
  replay adds one binding-inventory read and two listings of the 30-day hook tree, reading every start and end file: less than one status scan.
  Memory is capped at 16,384 records per event; above the cap, on an unreadable directory, a listing failure or the session limit, the answer
  is false, and only an abort propagates. Codex returns before reading anything.
- **Placement:** a new prepare is checked after host assets and before `prepareSources`/`takeClaim`; a rearm after `binding-changed` and before
  `takeClaim`. Replays go through `replayPermit`, so a refused replay leaves the prepared delivery as it is and returns it once the window is back.
  A refused new prepare frees its key. Outcome, callback rearm (`:2032`) and import are untouched; the test records `rejected-before-send` while switched.
- **Dead ends:** cancel stays reachable and releases claims; going back to the bound conversation clears the route on both transports; the register
  honestly says that keeping the other conversation has no binding path except the tmux Controller's own window.

## Checks (Node 26.13.1)

- `wf verify quick --changed`: passed (run-bO9dSg: 64 changed files, 194 test files, 1,065/1,065, `inputsUnchanged`, architecture check
  included; full gate recommended because the selection is large). `refusals:check`: ok (209 reasons, 126 lines).
- Under the build lock: `smoke:artifacts` exit 0 (21 tools in each artifact, all 5 lab experiments passed, 0 failed); `build:check` exit 0.
  `git diff --check`: clean; the five untracked files have no trailing whitespace. `git status --short` is identical at start and end.
