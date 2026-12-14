BLOCKING 2 / SHOULD-FIX 6 / NIT 5
# Critique of the batch N design note (1.4.13)
Read from the snapshot `.build/codex/n-design-codex/work/tree/`; all paths below are relative to it.
Nothing was built or run.

## Citation tally

Checked 92 marks, every one a recommendation rests on included. Exact 91; lines off 1
(`src/capabilities/result-review/service.ts:389-409` is `sessionRecords`, 388-410; `windowRecords` is
379-386); wrong 0. The measured sizes are right too. The note reads the code accurately; what is wrong is
how it weighs the routes.

## Findings

**B1 (blocking) - H62: the note rejects composition for reasons that do not hold. The same reasons,
or none, apply to the text route it recommends.**
- "One more read after the commit, which can fail": the commit is already followed by such a read.
  `nextAfterMutation` reopens the Demand root after the commit (`src/capabilities/demand/context.ts:189-201`;
  open errors become `precondition-failed`). The entry layer already handles a second step after a
  committed mutation: `src/entrypoints/wakeflow-public-mcp-follow-up.ts:104-110,179-187` catches the
  classified error and keeps the first result. A composed status read that keeps `NO_NEXT` on failure
  adds no new failure mode.
- "Still has no window id, the list must be read anyway": equally true of the text route, whose own
  sentences send the Controller to `nextActions` for the `subject`. The composed `next` has exactly the
  shape of the unscoped status `next` (`src/capabilities/observation/decide.ts:689-700`). It is
  caller-scoped: `execution.caller` (`src/kernel/command-shell.ts:99`) reaches `callerControllerPodId`
  (`src/capabilities/observation/service.ts:1969`).
- "The commands cap rises by 5": no command line is needed. `commands/next.md:26-27` already says read
  status again when you "hold no identifier for what comes next", and `next.md:29` says "keep going
  while the owner of `next` is the Controller". `review-and-completion.md:475-477` ("no status read is
  needed after it") stays true.
- The text route adds 7 lines across four capped files and works only if the Controller reads three
  new sentences. H61 is the register's own evidence that a resumed Controller did not re-read its skill
  or references. If it skips them, H62 repeats unchanged.
- The result Schema already admits any frontier and owner (`wakeflow-demand-cancellation-result.schema.json:357-410`).
  Build the composition (table below) as an owner decision.

**B2 (blocking) - H60: the smallest route, the one that removes the cause, is never weighed.**
- The entry's complaint is that the Controller's own resume restarts the clock. `deriveCompletionQuiet`
  takes the maximum over every record of the read sessions (`src/capabilities/result-review/decide.ts:325-335`).
  The resume's `session-start` is the Controller's act, not the target working.
- On both hosts a target turn begins with `user-prompt-submit` (`src/hosts/codex/codex-hook-fragment.ts:29`,
  `src/kernel/hook-observations.ts:101-108`). That record and `notification` still restart the clock when
  the window really works or waits. The one source that does mean "still in a turn" is `compact`
  (`hook-observations.ts:160-165`), so exclude only `startSource === "resume"`.
- Cost: an optional `startSource` on `SessionRecordView` (`decide.ts:261-268`), one mapped field in
  `sessionRecords` (`service.ts:401-407`), one filter in `deriveCompletionQuiet`: about 6 lines of
  `src/`. No result member, Schema, refusal, catalogue digest or stored record changes.
- In the round the Controller counted from the report (gate-log line 8529). The kill came 0.2 s after
  the import, so the resume was the only later record. This route admits at report + 10 min: the
  request made "46 s early" would have passed.
- The note's route keeps the reset, writes it into the text as a rule (S6), and adds three public
  changes (O3-O5) to tell the Controller how long its own act delayed it.

**S1 (should-fix) - H62: the proposed text contradicts a sentence that stays.**
- `references/windows-and-pods.md:88-91`: "A window route says what is open, not what is due ...";
  `commands/next.md:15-17`: a window route "is done when that window is needed, not because it is
  listed".
- Note line 48 ("If the action is `adopt-session`, follow its steps now") sets the opposite policy
  without naming the conflict. The round's Controller ("re-attach before the next dispatch") followed
  the standing rule.
- Under composition the standing rule decides and the result still names the step. Adopting at once
  after an archive is a separate choice: name it, or leave the rule.

**S2 (should-fix) - H62 composition: consequences the note does not state.**
- After an archive the caller head can be `requirement-claim`, owner `controller`
  (`src/kernel/next-projection.ts:63-66`, `decide.ts:299`), so `/next` would go on to claim the next
  package. Idle gives `requirement-authoring`, owner `user` (`decide.ts:580-583`), which is a stop.
- It reverses the 1.4.12 E2a rule "no Controller next after archive" (`context.ts:185-188`;
  `tests/entrypoints/wakeflow-public-mcp-lifecycle.test.ts:487`;
  `tests/scenarios/wakeflow-scenario-acceptance.chain.ts:2768,3004,3636`; the slice-level
  `tests/capabilities/demand/service.test.ts:302-307` stays green).
- One reader the note misses: `tooling/live/rounds/walk-1.4.12.ts:182` asserts `complete_demand` with
  `nextOwner: "none"`.
- File it as a numbered owner decision (O6), not an unnumbered "alternative".

**S3 (should-fix) - Drop O4.**
- Shipped text reads `retryable: true` as "send the same call again now": `SKILL.md:47-50`,
  `references/refusals.md:15`, `references/evidence.md:81`. In code it marks concurrency conflicts
  (`src/kernel/error.ts:226`, `lifecycle.ts:719`).
- On a refusal that clears only after a wall-clock wait it invites a resend loop, and gives one
  `precondition-failed` reason a second meaning of the flag. After B2 the refusal is rare. The review
  reference sentence is the place for its guidance, not a literal `fail` to defeat
  `tooling/codegen/refusal-reference.ts:85-91`.

**S4 (should-fix) - O1 belongs to the maintainer.**
- It corrects the content of `nextActions`, not its shape (no member, Schema, record or refusal).
- The mechanism is sound for every case listed:
  - one row per Demand comes from `demand.next` (`decide.ts:511-519`);
  - `next` prefers the first movable target (`next-projection.ts:334-341`), so a row naming the other
    target stays, and a row naming the rebound one hides nothing shown today;
  - Test imports carry the target (`demand-controller-route.ts:315-320`), and `EarlierBindingDelivery`
    has `targetTaskId` (`window-delivery-facts.ts:167-172`);
  - an import by the old session ends the in-flight phase and with it the `replaced` route.
- Residual for one register line: `earlierBindingDeliveryOf` answers only on the host holding the
  binding (`service.ts:1147-1148`). O2 is filed right and true (`delivery/decide.ts:204-218`).

**S5 (should-fix) - Four of the six cap raises fall away.**
- The rendered skill has 2 bytes and 3 words of headroom (16,382 / 16,384; 2,447 / 2,450). Any skill
  line costs four raises: source lines, source bytes, rendered bytes, words.
- B1 removes the H62 skill lines. H64's Step 13 rewrite (note line 83) adds nothing beyond `status.md`
  and the Pods section, so drop it: the skill stays untouched.
- The review reference gains 0 lines: H60's sentence folds into the long line 56 after "once the unit
  allows it" (at most +2 if wrapped). The refusal reference (S3) and `next.md` (B1) need nothing.
- What remains: `status.md` +3 for H64 (one raise of 5). V1's ~10 lines in the planning reference
  plus N's +3 stay under 490.

**S6 (should-fix) - The H60 text writes the defect down as a rule.**
- Note line 162 ("Resuming the same conversation writes a new session-start and restarts that wait"),
  once shipped, makes the reset the documented contract and works against B2.
- Decide O3 (`redoNotBefore`) after the clock fix, as an optional exactness member, not instead of it.
- O5 is a true correction: `src/capabilities/result-review/contract.ts:85` says "rerun only", and with
  the added sentence the description (about 776 + 135 bytes) stays under 1024. Keep it in N, since O2
  already moves the catalogue digests.

**N1 (nit)** - Note line 111 says planning reference line 281 "stops at 'same test attempt.'". The
line goes on with "Anything else is refused because the", so the edit silently deletes that sentence.
The sentence is false after a rebind, so deleting it is right; say so. V1 is editing this file now:
recount after it lands.

**N2 (nit)** - `next.md`'s "follow Step 12 for any cleared window" points to the skill's Step 12, which
says nothing about windows (only the reference's does). Moot under B1.
**N3 (nit)** - `status.md`'s "even when your window is listed": a pod Controller's own window is
registered, not listed. Write "the pod's windows".
**N4 (nit)** - The Codex host is not discussed for any item. For B2: Codex reports no `startSource`
(`hook-observations.ts:160-165`), so a Codex resume still restarts the clock. Register it in one line.
**N5 (nit)** - The off-by-one citation in the tally.

## Routes

H62 (cancel or complete returns `NO_NEXT` while a cleared window waits)

| Route | src / tests | Shipped lines and caps | Public bytes | Controller skips new text |
| --- | --- | --- | --- | --- |
| Text only (note M1) | 0 / ~10 | +7; four skill caps, review and commands raised | none | same stop as the round |
| Entry composition: after an archive apply or recover, `next` = the unscoped caller-scoped status `next`; keep `NO_NEXT` on a classified failure (as `refusalOf`); also in `thenComplete` | ~30 / ~40 (four `frontier: null` asserts, a cleared-window case, a fallback case) | 0 | none in the Schema; meaning of `next` after an archive (owner) | the result names a Controller step |
| Composition filtered to window-route heads | ~35 / ~45 | 0 | same | adds a filter rule for no gain |

Build: entry composition as O6, with S2 stated. Adopting at once (S1) stays with the standing rule
unless the owner rules otherwise.

H60 (redo admission after a resume)

| Route | src / tests | Text | Public bytes | Controller must know | The 46 s refusal |
| --- | --- | --- | --- | --- | --- |
| Note: `redoNotBefore`, retryable, description (O3-O5, M4) | ~40 / ~80 | +7, review cap +10 | Schema member, retryable meaning, digest | a new member; its resume costs 10 min | avoided only if it reads the member |
| Resume `session-start` does not restart the clock | ~6 / ~25 (resume moves nothing; compact, prompt, notification move it; a redo-after-resume case) | 0 (line 56) | none | 10 min after the report or the last prompt or notification | would not have happened |
| Nudge the resumed idle window (note's estimate) | ~80 / ~120 | +10 | maybe a member | a new inspect action; Stop attribution unproven | not applicable |

Build: resume exclusion (maintainer). Keep O5, decide O3 afterwards as optional, drop O4.

## E - Who decides

- O1 (stale import row): misfiled; the maintainer's (S4).
- O2 (`prepare_delivery` and request Schema descriptions): right party; recommend yes.
- O3 (`reviewUnit.redoNotBefore`): right party; recommend deferring until after the clock fix.
- O4 (retryable on one refusal): right party; recommend no (S3).
- O5 (test decision description): right party; recommend yes.
- Missing O6: H62's composed `next` after an archive (public meaning; reverses the E2a rule).
- M1 (H62 text): wording is the maintainer's, but its "adopt now" policy changes standing guidance (S1).
- M2, M3, M4 (only if O3 is built), M5 (budget steps under the standing ruling): right party.
- New M (B2, resume exclusion): the maintainer's - no shape, derived per read, decision record unchanged.

## F - Missing from the note

- Missing: H61's evidence in weighing text against code; the Codex host (N4); the round reader
  `walk-1.4.12.ts:182` (S2); H59 point 1 on the host without the binding (S4).
- Covered adequately: both transports (tmux `mark`, `claude-code-window-steps.ts:128-133`), the refusal
  reference generator, the pinned catalogue digests, the scenario-chain lines.

## Not checked

- No build, test, schema or architecture run. That the composition stays inside
  `capabilities-do-not-import-each-other` is inferred: `src/entrypoints/wakeflow-public-mcp-catalog.ts:7-15`
  already imports both `tool.ts` files.
- Whether a desktop session restore writes `startSource: "resume"` (assumed, as tmux `--resume`); needs
  a W row. Not opened: the note's test ranges for new assertions (`status-cleared-window`,
  `inspect-observation`, `release-claim-cut*`, `service.fixture.ts`). Description byte growth is
  estimated (about 750 and 911 of 1024).
