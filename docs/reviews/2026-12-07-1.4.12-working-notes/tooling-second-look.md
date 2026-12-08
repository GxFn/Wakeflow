LAND AFTER 2 FIXES

# 1.4.12 tooling lane: second look after the fix pass (Opus agent, effort high)

Fixed lane tree reviewed in my own copy (no `.git`); `lanes/tooling.patch` (sha256 `8df650be…`, 15 files) applied with `patch -p1`
to a copy of the dev head `a00ccc7e`. Line numbers are the lane tree's. One record read: record 1 of my first round, structure
only. A fixed-clock version of my round-1 selector found it, and two round-1 fingerprints (wall time; 81 calls / 115 s) confirmed
it before any further read. No other record, no main-session record.

## Fixes

**F1. Error entries for a cut stream: adopt the maintainer's ruling, and remove the no-request fallback with it.**
Where: `tooling/metrics/transcript-time.ts:178-187` (an `isApiErrorMessage` entry becomes a block, so a response), `:281` (the
fallback) and its comment `:251-255`; `docs/references/maintainer-tools.md:474` (the fallback clause of the model sentence) and
`:475` ("今天也算一个回应、结束一轮"); `tests/tooling/metrics/transcript-time.test.ts:7-8, 228-233, 246-251, 262, 290-294`.
- What the record holds: 4 such entries (`assistant`, `isApiErrorMessage`, model `<synthetic>`, a `message.id`, no
  `requestId`). Each comes right after a `tool_use` block of the response it cuts (720.2 s in all, about 180 s each) and is
  followed by that call's `tool_result`, then a new `api-request` - never an opening. So it is not an answer and ends no turn: the
  ruling is right on the code and on the record.
- Today on record 1 they are 4 of the 23 turns and 4 of the 816 responses, put 12m 00s on the model line, and add about 3 s of
  "origin not recorded" wait.
- The fallback fires exactly 4 times on record 1 under the module's own grouping, all on these entries; my first round counted the
  same 4, and "as many as its compactions" was a wrong guess (equal counts by coincidence; no compaction sits next to them). No
  other shape fires it here, none on the implementer's records. Under the ruling it has no real shape left: decision 2 removes it.
- Smallest change (built and run in a copy): in `takeTimed`, an `assistant` entry with `isApiErrorMessage === true` pushes
  `{ order: mark.order, at: previousAt ?? mark.at }` onto `sink.requests` instead of a block (a request that went unanswered, from
  the entry before it); `start` becomes `between.at(-1)?.at ?? firstAt`; `Block.previousAt` goes. The next response then holds
  the entry as a request sent again, so the existing retry rule puts the stretch on that line and counts it. About 4 lines added,
  4 removed; no new member or branch.
- Pinning case: the second synthetic record, with the cut call's result after the error entry as on the record
  (`result(105.5, "k")`). Expected: model 4,000; retry 101,000; unrecorded wait 0; unattributed 3,000; 2 turns; 4 responses;
  1 sent again; 0 without a result. With the change, 6 of 6 pass in the copy; the current code fails these expectations. Fuzz on
  the changed module: 4,000 records x 5 windows, 0 failures.
- Effect on record 1 (today → with the change): turns / responses / sent again 23 / 816 / 9 → 19 / 812 / 13; model 1h 49m 07s →
  1h 37m 07s; requests sent again 20m 01s → 32m 04s; inside tools 20m 16s → 20m 13s; unattributed 5m 15s (1.6%) unchanged.
- Texts that change with it: section 28 (drop the fallback clause; the error bullet says the entry counts as a request sent again
  from the entry before it and ends no turn), the comment at `:251-255`, the test's header and title, the K31 register note in the
  handback; rerun the third record's table.
- Residual: if a host writes the failed request's own `api-request` before the error entry, one failure counts as two requests
  sent again. The time stays right. Not on record 1.

**F2. No test catches the wait starting at the last result.** `transcript-time.ts:415`. `const from = response.lastAt;` leaves 6 of
6 green: tool time outranks waits, so no line moves; only the ten longest steps change (the hand-back's parent wait would read
3,601,000 ms). Smallest change, one line: assert `report.longest[0]` equals
`{ category: "wait-parent", tool: null, ms: 3_600_000 }` in the second test.

## Per decision of the fix brief

- M1: done as decided. `turnOf` `:402-428`; the mark is read from the result entry (`:113-114`, `:156`); turns counted at `:528`;
  the synthetic hour lands on the parent line (`test:234-296`). Note `:550`; section 28 at `maintainer-tools.md:474-475`.
- M2:
  - remainder share: done (334/333/333 at `test:238-243`; 334 + 666 in the first record). `requestRef`: done, member gone,
    comment line at `:252-253`. Fallback: done differently, kept and tested (`:281`, `test:246-251`); under the ruling it goes (F1);
  - queued-attachment origin: removed; nothing lost on record 1, whose one `queued_command` attachment (origin coordinator) is
    mid-turn. Dedupe: removed; record 1 shows 877 calls on the first-pass and the fixed module alike;
  - compact-summary exclusion: kept and tested (`:164`, `test:141-146`); real shape on record 1: 4 summaries sit between a result
    and the next request, so without it there would be 4 false turn ends.
- M3: done (`tests/tooling/testing/test-levels.test.ts:67-73, 146-151`).
- S1: done (`:557`; section 28 at `:474`). S2: done (`:561`; reading unmeasured; calls only counted on the tools line).
  S3: done, no code (`maintainer-tools.md:472`).
- S4: done, comment lines only (`tests/governance/observation/demand-judgment-records.test.ts:43-47`); `wf test levels` on the
  patched dev head says level 0, 1,994 ms against a 1 s budget.
- S5: done (`maintainer-tools.md:377`); nine `.load.test.ts` files on the patched dev head, and the names match.
- N1: done (`host-transcript.ts:57-61`; the BOM line in the test). N2: done (`:325-334`; `mcp__SECRETserver` prints `other tool`).
  N3: done (below). N4: done (both tests use `disposableRoot`). N5: done (`:584`, `:605`, `tooling/cli.ts:149`, section 28 at
  `:478`). N6: done (title at `test:298`).
- Size: done (692 → 613 lines).

## The maintainer's answers

- Error entries: right; F1 has the smallest change and the pinning case.
- Fallback: it goes; I cannot name another shape, and my round-1 four were these error entries.
- Opening trigger: agree to accept. Of record 1's 796 tool-call responses, 793 end no turn, 2 end by mark plus a coordinator
  opening, 1 by mark only (the final hand-back), 0 by an opening only.
- "Origin not recorded": an honest label. On record 1 it is five text answers resumed by `isMeta` entries without an origin
  (829.7 s).
- N3: I concede. The writer writes new records to `partitionedHostHookRef` (`src/kernel/hook-observations.ts:975-977`);
  `shardedHostHookRef` is the 1.4.2-and-earlier layout and only read (`src/kernel/hook-observation-directory.ts:32-57`); the
  precedent writes the flat root. My first round had it the wrong way round. The new tag reason says what the test does.

## M1's rule, both directions

The code tells queued notifications from an opening by entry type: `takeTimed` reads only `api-request`, `assistant`, `user` and
compact boundaries, so an `attachment` (home of `queued_command` and its origin) is never an opening. On record 1 the only `user`
entries with an origin between a call's last result and the next request are the 2 coordinator resumes after marked hand-backs -
both correct. Synthetic probes on the fixed module:
- A1, real wait not counted: a hand-back without the mark, resumed by an origin-less `isMeta` entry; the 600 s go to
  unattributed. Not seen: record 1's hand-backs all carry the mark.
- A2, real wait counted but mislabelled: a marked hand-back resumed only by a `queued_command` attachment; the 600 s read "origin
  not recorded" (the removed branch would have said parent). Not seen.
- B1, false turn end: a task notification written as a `user` entry mid-turn gives one extra turn and 0.5 s of wait. Not seen:
  record 1's mid-turn delivery is an attachment.
- B2 (queued attachment mid-turn) and B3 (notification while the call runs): no turn end, as they should.

## Removals, kept branches, counting reader

- Nothing record 1 needs is lost by the three removals (see M2). Each kept branch fails a test when removed (I reran both:
  fallback, model 4,000 vs 104,000; compact summary, unrecorded 2,000 vs 0).
- `measureSessionTranscript` against the base reader: whole output identical in 88 comparisons (22 inputs x 4 windows). Inputs:
  BOM, FF, VT, NBSP and LSEP padding, whitespace-only lines, duplicate entries, an id repeated across names, within one entry and
  across a window edge, missing ids, CRLF, CR-only, invalid UTF-8, a 3 MiB line. The same script finds 9 differences against the
  first-pass reader, so it is sensitive; single padded lines count 0 in both the old and the fixed reader.

## Breaks

- Caught, restored byte-equal after each: remainder share removed (2 of 6 fail: 10999 vs 11000, 2999 vs 3000); subprocess sign
  restricted to the filesystem pattern (1 of 3: 0 vs 1); mark trigger removed (turns 2 vs 3); opening trigger removed (parent wait
  0 vs 3,600,000); fallback removed; compact-summary exclusion removed.
- Not caught: the wait starting at the last block (F2); the opening searched after the last block instead of the last result (only
  a notification written as a `user` entry while a call runs would then end a turn - unseen shape, no change asked); the wait
  ending at the answered request (retry outranks waits, so only the longest steps change - no change asked).

## Texts

- Sections 19, 25 and 28 and the printed labels are true against the code, apart from F1. Section 28 says the table is measured on
  sub-agent records only, names the three unverified points, and says only the table goes into the gate log. A scan of the
  patch's added lines for local paths, UUIDs and names finds none (only the synthetic `SECRET` fixtures).
- Optional: the 10% note (`:550`) could say "between a tool result or an opening and the next request" - the opening-to-request
  stretch is unattributed too (seconds on record 1).

## Patch on the dev head

- It applies cleanly: offsets in `tooling/cli.ts`, `tooling/live/round-predicates.ts` and the doc; no fuzz, no reject. 11 files
  equal the lane tree.
- `round-facts.ts`: D22's line 252 passes `since`, which batch R leaves at 211-214 unchanged; R's insertions do not touch it.
  CLI: the usage line, help line and flags sit beside R's lines.
- Sections 19, 25, 28 and 36 keep their numbers; `第 28 节` in `transcript-time.ts:14,46` and the test still points at "Demand
  的三个度量".
- Runs there (Node 26.13.1): seven files (transcript-time, demand-metrics, test-levels, impacted-tests, cli,
  demand-judgment-records, workspace-census) 44 of 44; `round-check.test.ts` 8 of 8 (20.8 s); `round-landing-range.load.test.ts`
  1 of 1, run and not skipped (6.5 s); Biome check on the 14 code files clean; knip default and production clean.
- For the gate log, `wf test levels` on the dev head differs from the handback's base table: 14 level changes, not 12 (the extra
  two are T0c files); levels 0/1/2 go 119/133/158 → 133/125/152, not 119/131/155 → 131/125/149. Unchanged: 8 reason-only
  changes, level 4 50 → 52, over budget 9 → 10.

## Checklist

- RC-16: no stale wording of the changed rules in `docs/` (outside the archive and older reviews), `assets/agent-text/` or the
  CLI help; F1 changes section 28 again. RC-17: unchanged since round 1. RC-18: not touched (no `src/`). RC-25: clean.
- RC-27: the implementer's tier 0 on the final tree is `run-szhIGs` (passed, `inputsUnchanged`). I reran my round-1 checks on the
  fixed tree (breaks, fuzz, readers, focused runs, levels). No smoke was needed: nothing reaches the artifacts.

## What I ran, what I could not check

- Ran, in scratch copies, one run at a time: the focused tests and breaks above; the F1 change with its test; fuzz on both modules
  (4,000 x 5 each, 0 failures); the reader comparison; 6 M1 probes; the time table and counts-only scripts on record 1.
- Could not check: the implementer's three records (not mine), so the third record's table under F1 is unverified; a main-session
  record; a person-approved call; a real `wf live check` round; the Node 24 leg, the gate and the smoke.
