LAND AFTER 4 FIXES

# 1.4.12 batch R - second look after the fix pass (base `aeaa314e`)

Reviewer of the first round. I read the fix brief, the fix handback, the overwritten `lanes/r.patch` and the lane files, and ran a
scratch copy of the lane tree without `.git`. The four fixes are small; everything else in the fix pass holds.

## Fixes, most severe first
**F1. Reader a counts another window's inspects when the slot's window has left the configuration.**
`tooling/live/round-facts.ts:518-529`, `tooling/live/round-predicates.ts:551-567`.
- What happens: if the slot's window is not in the configuration at check time (for example, its worktree pod was closed during
  the round), the slot scope falls back to the snapshot's window id with `podPlacement: "primary"` and `repositoryId: null`.
  - A product slot then gives null, so the row is not-observed, which is correct.
  - A controller, design or test slot gives the primary slot (`controller`). `calls` then counts the primary pod's window, and the
    shared-slot check sees only one configured `controller`.
- How I know: a probe in the scratch copy, a round-check case removed afterwards. The marker snapshots map slot C to the
  `feature-x` Controller window, and one inspect line is written for the main Controller window. The row
  `calls register_window_binding operation=inspect slot=C count 1` is `failed` (0 calls) while the pod is configured, which is
  correct, and `passed` (1 call, the main Controller's) after the pod is removed from `wakeflow.config.json`.
- Smallest change: `calls` takes the usage slot only from a window found in the configuration; otherwise it answers not-observed.
  For example, `configuredUsageSlots` returns `[windowId, slot]` and `calls` looks up `window.windowId`. Add one round-check case.
  Section 36 should also say that the shared-slot check reads the configuration at check time.

**F2. One sentence of the reworded addendum is false, and the wording is mine from the first round.**
`docs/decisions/0034-local-usage-records.md:152`, "主 pod 里一个槽恰好是配置里的一个窗口".
- What is wrong: the primary pod may hold several product windows per repository (`src/configuration/wakeflow-config.ts:494`,
  `:509-511`: `count >= 1` in primary, exactly 1 in a worktree pod), and such windows share `product:<id>`.
- The reader already handles this through the shared-slot check; only the text is wrong. My first review wrote "a primary-pod slot
  names one window", and the fix brief and the handback repeated it.
- Smallest change: "a slot is one configured window unless the primary pod has several product windows for that repository;
  windows that share a slot cannot be told apart, and the live check answers not-observed".

**F3. The create apply is listed as a line that shows the Demand's `next`, but its real line never carries the Demand.**
`tooling/metrics/next-adherence.ts:151`; `tests/tooling/metrics/archive-metrics.test.ts:88-98`; ADR `:158`;
`docs/references/maintainer-tools.md:647`.
- Where `demand` comes from: the request's `demandId`, otherwise the result's top-level `demandId`
  (`src/entrypoints/wakeflow-tool-usage-record.ts:316-323`).
  - A `create_demand` request has no `demandId`.
  - The mutation result (`wakeflow-demand-publication-result.schema.json`, `mutationResult`, `additionalProperties: false`) holds
    the id only inside `publication` (`src/capabilities/demand/service.ts:602-605`).
  - Only the preview has a top-level `demandId`, and previews are skipped.
- The test fabricates a result shape the tool never returns. In practice the step after a creation is always replayed.
- How I know: by reading the schema and the writer; not run against a real create.
- Smallest change: drop `create_demand` from `DEMAND_NEXT_APPLIES`, use `quick_demand`'s real apply shape in the test, and correct
  the two doc lists. A writer that reads `publication.demandId` would also work, but that is a `src/`/artifact change and the
  owner's call.

**F4. Three filters of the fix pass that no test catches (breaks I chose).**
- B2b, `next-adherence.ts:535`: `false` passed instead of `differs`. `archive-metrics.test.ts` 4 of 4 pass. The classify test calls
  `classify` directly and the load test has 0 differing steps, so the kind-only comparison is never pinned through the replay.
- B6, `next-adherence.ts:190`: the `mode=apply` condition replaced with `true`. 4 of 4 pass. The test's preview line
  (`archive-metrics.test.ts:78-84`) is excluded by its frontier, not its mode. The condition matters: a blocked preview returns
  `blockedNext` (frontier null, owner `controller`, `src/kernel/next-projection.ts:245-256`), which would otherwise read as "shown
  no frontier" and count as differing.
- B8, `tooling/live/round-predicates.ts:568`: the missing-`next`/`nextOwner` rule made never true. `round-check.test.ts` 8 of 8
  pass; only the missing-slot path has a case.
- Smallest change:
  - make the test's preview a blocked one;
  - add a round-check case with a successful line without `nextOwner` under a `next` filter;
  - add one replayed step whose shown frontier differs (for example, the load test appends one real-recorder line between two
    commits and pins `shown.differs: 1` and that step's class).

## Notes, not blocking
- `next-adherence.ts:41-44` says the shown `next` is "what the Controller saw". But `import_target_result` lines, and `status`
  calls from other windows, are shown to those other windows. Between two commits every listed result reads the same route from
  the same ledger, so the frontier is the same.
- Reader a counts a line as lacking a member even when another filter already rules that line out (`round-predicates.ts:591-593`),
  so it can be over-cautious. Theoretical while the writer's sets equal the source sets.
- Recover-mode applies are skipped. That loses lines but reports nothing false.
- The maintainer's answers hold: the ruling record is on dev (`9f63508d`, roadmap section 8); `record_evidence`'s apply returns
  the route `next` (`src/capabilities/evidence/service.ts:597-607`, `:643`); the pair rule matches the readers; `maximumBytes`
  reaches no line and no reader; R's text does not depend on "(another target)" (with `anyTarget` a kind match returns `named`).

## Per decision of the fix brief
- MF1: done, except the false sentence (F2). ADR `:152` and the writer comment (`wakeflow-tool-usage-record.ts:349-353`) agree.
- MF2: done (`next-adherence.ts:135-213`; verify case at `archive-metrics.test.ts:26-120`). Each listed result builds its `next`
  from the Demand route: the seven append tools via `deriveDemandRouteNext` (`src/application/command/demand-append-tool.ts:152-173`),
  continue/complete/cancel via `nextAfterMutation` (`src/capabilities/demand/lifecycle.ts:1650`, `:2269`), status with a `demandId`
  via `routeSection` (`src/capabilities/observation/service.ts:1494-1543`), quick via its last step. `verify` is the only other
  line that carries the Demand and a `next`, so nothing is missing. The create entry is dead (F3). Handback section 6 is true.
- MF3: done (`tests/entrypoints/wakeflow-public-mcp-usage.test.ts:348-355`); the file passes on this base.
- SF1 and SF2: done (`round-predicates.ts:547-626`, `tooling/live/round-mark.ts:319-344`; cases at
  `round-check.test.ts:1354-1396`). Gaps: F1, and F4/B8.
- SF3: done (`reported-commit-evidence.test.ts:299`, `archive-metrics.test.ts:151`, `round-check.test.ts:1326-1353`). B1 to B4 now
  fail.
- Nits, all done: N1 writer `:400-421`, tests `wakeflow-tool-usage-record.test.ts:548-565`; N2 writer `:203-212`; N3 writer
  `:435-464` (4 lines of logic), at-cap test `:682`; N4 tools page `:647`; N5 inventory `:228`, `:253`.
- Decision 7: true. It matches `requestRoot` (`src/entrypoints/wakeflow-public-mcp-tool.ts:113-117`, `:306`) and the early return
  in `record` (`:575`); `dropped` is not counted.
- Readers c and d: not built, and nothing is half-wired (`commits` is parsed and pinned, but nothing reads it).

## Questions 2, 3 and 5
- N1 without `--root` is unchanged: `next` and `differs` come from the replay, the per-alternative `nextTarget` equals N1's,
  `nextPastGap` reads `routed.next`, and `--since` and the replacement alternative are untouched.
- Output: one more A1 text line and `shown` in the JSON. N1's load-test assertions are kept verbatim, and the load test on the
  lane's artifact passes 1 of 1 (N1's numbers, R's `steps 15, differs 0` and the commit counts).
- With `--root`, R behaves as in round 1, except that the wiring into the replay is unpinned (B2b). `--root` combines with
  `--since`.
- The frontier list is tied to the status schema's 18 route kinds plus three (`archive-metrics.test.ts:122`), each checked against
  the kernel table.
- `planning-facts-unreadable` is handled alike in the writer (a table key, 50 keys), the parser, reader b and reader a. The longest
  key is still 36 characters, so the size pin `[497, 497, 487, 382]` holds.
- N3: a line without the copied members has no `nextOwner`, so reader b drops it in both places and never reads it as "shown no
  frontier"; reader a counts it as lacking (not-observed); the usage report ignores the members.

## Checklist items of question 8
- RC-01: holds. The import result is not persisted, the line is additive, and the fallback keeps the format.
- RC-02: not triggered.
- RC-05: holds; see the first note.
- RC-16: triggered, see F2 and F3.
- RC-18: not triggered in `src/`. The new tooling exports are used by tests; knip was clean per the handback, and I did not rerun
  it.
- RC-25: holds. A dated ruling, with no reasons and no paths; the home-style path in `tests/tooling/metrics/usage-metrics.test.ts` is a
  deliberate poison value.
- RC-26: holds. The Codex start goes through the observed fixture, and the producibility test passed in my run.
- RC-27: holds per the handback's receipts on the final tree, smoke included. I reran the focused set and the load test, not the
  smoke.

## What the landing must watch (dev head `441e9cf4`, with E1b and E2b)
- `src/capabilities/result-review/service.ts`, imports: E1b rewrites the `demandTestStepViews` import (base line 48) and drops
  `unreportedTestStepIds` (93). R's hunk starts at 49. The hunks abut, so expect a conflict.
- The same file, `decideImport`: E1b changes 986-993; R changes `replayImport` (950-956) and `importBody` (1015-1021) beside it.
  Check that the replay and committed paths still return `commitRecording`, and that E1b's superseding test imports settle to null.
- `src/capabilities/delivery/service.ts`: R's `materializedPermit` (about 185-210) is disjoint from E1b's hunks (42-62, 639-675,
  1093-1110).
- Schemas: the status schema change is description-only. E2b's result changes (`effects`, a nested enum; the maintenance launch
  intents) touch no top-level `status`, no `next.owner` and no request enum. So the inventory and frontier-kind tests should hold,
  but I have not run them on the merged tree.
- After the merge, run `schema:build` and `schema:check`, `tests/capabilities/result-review`, this patch's tests, the
  producibility ratchet, the artifact rebuild and the smoke.

## What I ran (scratch copy without `.git`, Node 26.13.1, focused runs one at a time)
- The 10 changed test files plus `tests/entrypoints/wakeflow-hook-record-producibility.test.ts`: 82 of 82 pass, 26.6 s.
- The load test alone: 1 of 1, 48.4 s. `copied-constants.test.ts`: 3 of 3.
- Breaks: B1 alone, 1 of 3 fails (failed 0, skipped 3 against 1 and 2); B4, 1 of 3 fails (skipped 0 against 2); B2,
  `archive-metrics` 1 of 4 fails; B3, `round-check` 2 of 8 fail; B2b, B6 and B8 survive.
- The F1 probe, and a vocabulary print (50 frontier keys, the longest 36 characters).
- Every file was restored and is byte-identical with the lane (`cmp`).

## Not checked
- The patch on dev with E1b and E2b, and any merged run.
- The smoke, the artifact rebuild, `verify quick`, `schema:check`, knip, the full gate and the remote gate.
- Whether the lane's `plugins/` equals a fresh build (I used it as is).
- F3 against a real `create_demand`, and B2b against the load test (both by reading only).
- Real host sessions.
