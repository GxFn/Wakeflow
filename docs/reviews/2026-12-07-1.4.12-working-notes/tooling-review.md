MUST-FIX 3 / SHOULD-FIX 5 / NIT 6

# 1.4.12 tooling lane: independent review (Opus agent, effort as launched)

Reviewed the implementer's finished tree in my own copy with no `.git` (base `9f63508d`, patch of 14 files). Lines below are the
lane's lines. I ran only focused tests, the tool and counts-only structure scripts; nothing from a record is quoted here.

## MUST-FIX

**M1. A turn that a tool ends is not a turn end: the wait after it goes to "unattributed" and the wait line reads 0.**
`tooling/metrics/transcript-time.ts:499` (`if (response.uses.length > 0) return;`), `waitAfter` 456-482, `turns` 589, note 611;
`docs/references/maintainer-tools.md:474` (waits only after "a response without a tool call").
- Real: one finished sub-agent record of this repository (wall 5h 26m) hands back through a tool whose entry carries
  `toolEndsTurn`; the parent resumes it with an `isMeta` opening of origin `coordinator`. Two such stretches, 6,714 s together,
  land in "unattributed" (35.9% of the wall); "waiting for a message from the parent" prints 0.0s, the turn is not counted, and
  the note says the gaps are ones "no ... wait in the record explains" - the record does explain them.
- Synthetic: request, a hand-back call with `toolEndsTurn`, its result, an opening of origin `coordinator` an hour later, a
  request, a text answer: parent wait 0.0s, unattributed 1h 00m 02s (99.5%), "1 turns".
- The handback's reading ("almost all unattributed time is the client's own time between a result and the next request") holds
  for its two records only.
- Fix: when a response's results are followed by an opening before the next request (or a call entry carries `toolEndsTurn`),
  add the wait from the last result to min(opening, next request), classified as now, and count the response as an ended turn;
  one case in the test; correct the note text and the wait sentence of section 28.

**M2. Rules of the time table that no test notices being removed - one of them guards the stated invariant.**
`tooling/metrics/transcript-time.ts:435-439`; fixture `tests/tooling/metrics/transcript-time.test.ts:101-146`.
- Replacing the remainder share with `const extra = 0 * position;` leaves all five tests green (focused run, 5 of 5): every
  shared stretch in the fixture divides evenly (2 calls over 2 s and 1 s). Then per-tool lines no longer sum to the tools line:
  my fuzz of that build broke the per-tool sum in 53 of 7,500 cases (e.g. tools 14,510 ms, per-tool sum 14,509).
- Also unpinned (removing each leaves the test green by construction of the fixture): the `requestRef` choice 310-312 (the named
  request is always the last one; in the records I read it never named an earlier one), the no-request fallback 313 (fired 4
  times in one real record, as many as its compactions), the queued-attachment origin 469-478, the compact-summary exclusion 196, the
  duplicate-call dedupe 542.
- Fix: add three parallel calls over one second (expect 334/333/333) and one line each for the four fallbacks, or drop the
  branches that never fire (see Size).

**M3. The level tool's subprocess sign in a fixture is a rule no test notices.** `tooling/testing/test-levels.ts:138-143`.
- Restricting fixture text to the filesystem sign (`pattern === FILESYSTEM_PATTERN && pattern.test(fixture)`) leaves
  `tests/tooling/testing/test-levels.test.ts` green (3 of 3). On the real tree it changes no level today, only the reason of 8 files.
- Fix: one fixture in the tree with `runGit(` only and one importer asserting `subprocess in a fixture`.

## SHOULD-FIX

**S1. "model" silently holds tool time.** `transcript-time.ts:491`, label 617; doc 475. A call starts at its block; the model
interval runs to the last block, and model outranks tool, so a call running while the response still streams counts as model.
Real records: 81 calls / 115 s (about 9% of a 20 m tools line) and 12 calls / 4.8 s. The doc states the precedence, not this
consequence; the table's label does not. Fix: one sentence in section 28 and a label such as "model (request to last block)".

**S2. "waiting for a permission decision" is wait plus run, on an unverified reading.** `transcript-time.ts:511`, label 621.
A person-approved call counts whole, so a 3-minute approved `npm test` reads as 3 minutes of waiting for a decision; the per-tool
line then shows "0.0s, 1 call" under "inside tools" (562-568). `source` starting with `user` rests on one value seen once in a
main-session record; no record I may read has one. Fix: label "calls a person approved (wait and run)"; say the reading is
unmeasured in section 28.

**S3. Section 28 says main-session records are read the same way; that was never measured.** `maintainer-tools.md:472`.
At risk there: `api-request` is not filtered by `querySource` (209), so any side query between two responses becomes
"requests sent again" and outranks tools; API-error assistant entries would count as responses and turns; in a Wakeflow window
the delivery prompts and nudges arrive as openings and would read as "waiting for the user" (checklist RC-05). Fix: say it is
measured on sub-agent records only, or count requests of another `querySource` apart.

**S4. `tests/governance/observation/demand-judgment-records.test.ts:32-47` now says something false** ("`wf test levels`
classifies the file the same way", level 1). See the answer below; outside the lane's paths, so the maintainer's edit.

**S5. Section 19's count of `.load` files** (`maintainer-tools.md:377`, "现在七份"): eight at the base and on dev now (the list
omits `helper-observation-join`), nine with this lane. Sentence: "整个文件都带标签的用 `.load.test.ts` 后缀（现在九份：
permission-mode、助手观察的接合（helper-observation-join）、hook 观察的大目录用例、证据、维护与生命周期的三份强杀恢复、
`wf live` 的现场 Demand 与落地读取范围、`wf metrics` 的归档测量；…）".

## NIT

- N1 `tooling/metrics/host-transcript.ts:59`: `.trim()` strips Unicode whitespace that `JSON.parse` rejects, so a line padded with
  BOM, FF, VT, U+2028 or NBSP was skipped by the old reader and is counted now (old 0, new 1, all five). No host writes such
  lines, so "the counting output is unchanged" holds for real records. Fix: parse the untrimmed text, trim only to test emptiness.
- N2 `transcript-time.ts:376-384`: a name `mcp__<id>` with no tool segment fails `separator > 3` and prints whole if it matches
  `SAFE_TOOL_NAME`; the leak test would not see it. Fix: any `mcp__` name without a tool segment prints `other tool`.
- N3 `tests/tooling/live/round-landing-range.load.test.ts:58,81-89`: the tag reason says the files are read back - with the
  change they are only written; they go to the legacy unsharded day layout, not the writer's sharded path (`shardedHostHookRef`).
- N4 `tests/tooling/metrics/transcript-time.test.ts:25-31` re-implements `disposableRoot` (testing standard §4).
- N5 "1 turns" (684); the CLI help line (`tooling/cli.ts:149`) omits the "sent again" line; section 28 does not say that only the
  table goes to the gate log, which the lane's brief asked for.
- N6 counts take responses by their end (569) and calls by their start (562); the test title says "starts inside".

## Checked, holds

- Partition (item 1): sums hold by construction and under fuzz - 4,000 random records x 5 windows (out-of-order entries, results
  before blocks, shared timestamps, zero/negative/huge/string compaction durations, junk lines, inverted, cutting and outside
  windows, empty and one-entry files): 0 failures in sum, tool sum, sign, integrality, longest <= wall; no crash. On three real
  records sums held. Unknown `--since` is refused by the CLI; an inverted window gives wall 0.
- Readings (item 2): `requestRef` always named the last request (904 responses counted); unnamed requests are real (9 in one
  record, one stretch of 18 m) and the retry line is meaningful there (6.1%); compaction `durationMs` equals the gap to the
  previous timed entry (4 of 4, within 0.1 s), so "ends at the boundary" holds; `isMeta` openings with and without origin occur.
- Output safety (item 3): text and `--json` hold counts, labels, durations and the user's own `--since`/`--until`; the CLI catch
  prints only a code; parse errors are swallowed; unknown types are counted; MCP server segments are dropped. The leak test covers
  ids, paths, commands, contents, a server segment, a slash name and an unknown type.
- Shared reader (item 4): old and new counting identical on LF, CRLF, no trailing newline, empty lines, a 3 MiB line, multi-byte
  characters across the 1 MiB chunk, arrays/scalars, CR-only, invalid UTF-8 (3 windows each). The old `toolUsesOf` was private;
  its only caller was `measureSessionTranscript`.
- D22 (item 6): kernel as the handback says - name prefilter before the cap (`src/kernel/hook-observations.ts:1016-1017`),
  `sinceDay` (1304-1306, `hook-observation-directory.ts:160`), cap and `complete` over the filtered set (1346-1369). One `since`,
  from `HOOK_READ_LEAD_MILLISECONDS` (`round-facts.ts:59`, 211-214), feeds the inventory and `hostHooks`. No verdict gets worse:
  rows pick Demands started in the segment or at/after the begin marker (`pickDemand`, 544), so their deliveries and landing
  records are after `since`; `helperPick` loses only records older than begin - 24 h, which cannot carry a new permit id;
  `serverLanding` reads from `preparedAt` unchanged; no upper bound, so midnight or multi-day rounds are fine; a missing begin
  gives the old full read; a malformed begin throws in the inventory read as before. Census unchanged
  (`workspace-census.ts:799`). Test alone 21.1 s; change undone 73.9 s, both verdicts not-observed (handback: 19 s / 109 s).
  The tag is right (16,385 files), level 4 by directory; its cost pins two arguments a fake runtime could pin in ms, but the
  maintainer's brief asked for the volume workspace.
- Level tool (item 7): the before/after table reproduces exactly (12 level changes, 8 reason-only; 119/131/155 -> 131/125/149;
  over budget 9 -> 10). Each of the twelve: its whole relative import closure under `tests/` has no filesystem or subprocess sign;
  the only I/O there is `persistModelCounterexample` (writes on failure only) and `setPresentationLanguage` (not called by the
  importer). Five headers already said level 0. One-hop rule: 0 real files misclassified today (no level-0 file has a sign anywhere
  in its closure, support modules included; no fixture holds the MCP sign; no side-effect or dynamic fixture import).
- Document (item 8): sections 25 and 36 true against the code; section 28 true except M1, S1-S3, N5.
- Pin (item 9): five to six artifact-loading tests is right (the new test loads the committed artifact by path; RC-17 edge exists).

## Size (item 5)

About 65 of the 692 lines can go without losing the invariant, the output safety or a line anyone acts on:
the header 13-40 repeats section 28 sentence by sentence (keep ~6, -23); `Collected` 148-161 restates `Sink` 168-175 (-8);
`STEP_LABELS` 631-643 can derive from one table (-12); `firstAfter` 330-340 can be a `find` (once per turn end, -10);
`requestedAt` 279/321 derives from `sentAgain` (-3); the `requestRef` match 310-312 plus its member never changed an outcome in
the records read (-5, or keep and test it, M2). The rest - request and retry matching, waits by origin, the partition, the safe
labels, the typed report, the renderer - is what the format takes; the chunked reader is needed by the counting command on
main-session records. So ~620 lines is the honest size, plus ~10 for M1; 250 was not realistic once retries and waits mattered.

## demand-judgment-records (item 7)

By the standard's own table it is level 0: pure functions on repository text (the golden-replay corpora and a byte-pin fixture
are "仓库内的…夹具文本"), nothing written, no subprocess; the golden replay test is level 1 only because it copies corpora into
disposable roots. At 1,994 ms it is over the 1 s budget. Smallest honest resolution: correct its header to level 0 and leave it on
the over-budget list for D9 (the tool already lists it). A tool sign for "reads a corpus" would make slowness a level, which the
standard says levels do not measure.

## Landing watch (item 11)

The dev head's copies of all ten modified files equal the base, so the patch applies as is. Human eye in a three-way merge:
- `tooling/cli.ts` usage block: this lane's `metrics transcript` line sits four lines above R's `metrics next` line (clean, but one
  hunk window); the boolean-flag arrays in `flags()`, where "--time" is appended after "--compare" - any lane appending conflicts.
- `docs/references/maintainer-tools.md` section 36: the "hook 记录" bullet (739) and the "夹具" paragraph (813) are each one long
  line; any concurrent edit by R/N2 to them is a whole-line conflict. R edits rows and notes nearby (752-770).
- Section 19's count (S5) if R/N2 add a `.load` file; the six-name pin in `impacted-tests.test.ts` if a lane adds an artifact loader.
- `round-predicates.ts`/`round-facts.ts`: R's insertions (startOrder, calls, buildSlotScope) do not touch `landing` or line 252.
- After landing rerun `wf test levels`: on the dev tree as I read it, 14 files change level (the twelve plus two T0c files
  whose headers say level 0), not 12.

## Checklist (review-checklist.md as committed)

RC-01..04 not touched. RC-05 yes - S3 (Wakeflow's own prompts read as user waits in window records). RC-06..16 not touched.
RC-17 yes - new test reads the committed artifact by path; resource edge and pin updated (`impacted-tests.test.ts` passes).
RC-18 not touched (no `src/`). RC-19 not touched. RC-20 yes - explicit `closeSync`, no `fs.cp`; Node 24 leg not checked.
RC-21 not touched. RC-22 no unrelated import reordering (diff read). RC-26 yes - landing records via the real observer; the
volume records are raw files the producibility count does not see (as the service-test precedent). RC-27 not a fix round.
RC-23, RC-24 not touched. RC-25 yes - new doc sentences hold no personal content, path or identifier.

## What I ran

- Focused runs in the copy (Node 26.13.1): five fast lane test files 27/27; landing test alone 1/1 (21.1 s); the same with the
  `since` change undone 0/1 (73.9 s, both not-observed); with `since` dropped only from the prompt read 0/1 (44.7 s, caught);
  remainder share removed 5/5 green (not caught); subprocess-in-fixture sign removed 3/3 green (not caught). All restored and
  compared byte-equal with the implementer's files. Biome lint and format clean on the lane's files.
- `wf test levels` with the lane's and the base classifier on the copy, and both read-only on the dev tree.
- Old vs new counting reader on 15 synthetic inputs; time-table fuzz (20,000 cases clean; 53 failures with the break).
- The time table and counts-only structure scripts on sub-agent records of this repository (see below).
- Receipts of the implementer read: `run-suOpQr`, `run-s9Ivlu` passed 114/114; `run-XXKB9w`, `run-JeXouW` failed as described.

## Could not check

- Main-session records and any person-approved call (not allowed / none in allowed records): S2 and S3 stay unmeasured.
- `wf verify quick --files` fails in a copy without `.git` (`tooling-input-or-execution-unavailable`); used the focused runner,
  `tsc -b` and Biome instead. No gate, no smoke, no Node 24 run, no live round.
- Deviation: my record selector picked "the median of the 60 most recent finished records" anew in each run; as records aged past
  its three-hour filter the median moved, so a fourth record received two counts-only scripts. Nothing but counts was printed.
