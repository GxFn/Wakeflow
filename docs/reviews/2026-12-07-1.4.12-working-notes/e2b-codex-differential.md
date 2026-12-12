B LANDS AFTER 4 FIXES - (1) superseded disposition in the plan, ~20 src + 1 text + ~10 test lines; (2) drop the Claude operation kind from shared recover, -7 src + ~20 test lines; (3) the supplement sentence, ~6 lines; (4) three text lines (pod-busy, output-boundary, replay sentence)

# E2b differential: A (landed `80083a67`) against B (Codex trial, `e2b-codex.patch` on `49c68291`)

All findings are by reading only: no build, test or probe was run. B paths and lines are the trial tree's
(`.build/codex/e2b-impl-codex/work/repo/`), A's are `80083a67`'s.

## Step 1 - per item

| # | A | B | Verdict |
|---|---|---|---|
| 1 | `effects` {kind,text}, 4 supersede and 4 supplement cases per language naming the Demand; `supersededDisposition` in the plan, so a claim between preview and apply is `plan-drift`; landed replay settled before blockers; Design Step 4 clause | strings; supersede withdraws/keeps by status (`src/capabilities/requirement/service.ts:547`); one fixed supplement sentence (`:579`); parked line; total counts effects; record bytes pinned by hash | **B lacks** the plan member: Design previews S superseding pending P, the user reads "withdraws", the Controller claims P on "keep going", apply lands and P stays claimed. B's own test pins this as intended (`tests/capabilities/requirement/service.test.ts:1843`, equal digests before and after the claim). **B lacks** the landed-replay check (see step 3). Supplement sentence promises attachment even when the parent is claimed and that Demand is later cancelled; says "attached/并入" though apply attaches nothing |
| 2 | pod-busy: "...or claim an unrelated package into another pod. A package that corrects ... never beside it"; review ref one line | pod-busy: "Complete, cancel or recover that Demand. Claim a corrected package only after..." (`tooling/codegen/refusal-reference.ts:183`); review ref 4 lines for 4 | **B differs**, A right: B drops the general route. Ordinary path: a Demand runs in the main pod, the Controller claims an unrelated pending package, gets `pod-busy`, and the guidance no longer names another pod |
| 3 | `supplements-parent-withdrawn` with `:superseded-by:<id>` or `:demand-cancelled:<id>`, cause read once (`requirementWithdrawalCause`), prefix constants shared | `supplements-parent-withdrawn` on `status === "withdrawn"` (`src/capabilities/requirement/decide.ts:351`, `service.ts:490`); all three causes tested through the public tool | **same behavior** at the level the brief asked ("a named blocker"); **A has more** (the cause), right but not required |
| 4 | alias-only parsing kept; non-alias criteria section shown raw, unnumbered | alias-only kept; such a section omitted from the summary, and a `landing.md` criteria section too (`decide.ts:154`) - the parser reads only `requirement.md`, so this also closes the review's N10 | **B differs**, both right: B is the brief's second option literally; A shows the text the blocker calls empty |
| 5 | escape via the kernel's `isMarkdownFenceLine` | own regex (three backticks or tildes at any indentation) (`src/entrypoints/wakeflow-public-mcp-quick-demand.ts:133`), equal to `FENCE_PATTERN`; test uses a 4-space fence | **same behavior**; A's single source is tidier (nit) |
| 6 | generic guidance for both codes; apply/recover "may have landed: read status"; other reasons named | guidance scoped "For `private-value` in a requirement request/preview"; `output-boundary` says "Nothing was published" for all its reasons (`refusal-reference.ts:153`); Design texts rewritten; output-boundary test | **B differs**, A right: "Nothing was published" is untrue for an apply/recover hit (rare path; one sentence) |
| 7 | "replayed blind is refused without detail: preview it again first - a `claim-state-drift` there usually means it already happened" | same advice; drops the `claim-state-drift` hint | **same behavior** (nit: the hint) |
| 8 | fresh-initialize recover returns intents, digest, `window-launch`; switch registered (B30) | fresh and switch through one `expectedLaunchIntents` (`src/capabilities/workspace/maintain-workspace.ts:590`); switch detected by transport keys before config publication, else by `operationKind === "window-transport-retirement"` (`:1709`) | **B has more**, behavior right on the tested cut (interrupted before the first host step). But shared code names a Claude host operation kind (CLAUDE.md host boundary; the fix brief's "nothing names a host or transport in shared code") |
| 9 | "a landed call returns its record; a landed maintenance apply, complete, cancel or continue does not: read status." | "...to get the existing record, except for maintenance apply, which has no replay (read status)." (`assets/agent-text/skills/wakeflow-controller/SKILL.md:204`) | **B differs**, A right: B keeps the base untruth for complete, cancel and continue (mild: the next step, read status, is the same) |
| 10 | `exposedOperationId` | same line; race test through the real gate asserting `operationId: null` | **same behavior** |

Item 8, the late cut: A does not handle it - A returns no intents for any interrupted switch; status then leads window
by window (review probe D). B handles the pre-publication cut and the post-publication cut with bound windows; the
remaining cut (switch right after Fresh, no binding or locator, interrupted after config publication) needs a crash
plus an unusual order. Register, do not fix.

Tests of B: items 1, 3, 4, 5, 6, 8, 10 would fail if the behavior were removed (the handback's breaks agree by
reading). Gaps: no recover of a non-switch reconfigure asserting `[]` (the switch detection is unpinned); the two new
level-0 schema tests (`tests/contracts/wakeflow-*-result.test.ts`) only restate the schema (nit). Headers name levels.
Nits: `recoverWakeflowMaintenanceExecutionTransaction` lost its declared return type and leaks `request`, `plan`,
`sourceConfig` (`src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts:830`); `effects` schema has no
description or `minLength`.

## Step 2 - size (A `src` +429, B +119; about +310)

- Behavior B lacks that A's review demanded: M1 plan member ~35, M2 landed check with the extracted `requirementIdOf` ~75
  (about 25 of them moved lines): ~110.
- Richer effect words: 8 cases x 2 languages naming the Demand, the cancel warning, case types: ~85 over B's ~45.
- Withdrawal-cause classification and shared prefix constants (`requirement-board.ts`, demand decide, observation):
  ~70; feature beyond the brief, not reached by B's ordinary path.
- Doc comments: ~60 more in A. Criteria, fence and kernel export: ~15 more in A. Item 8: B ~10 more.
- Defensive code on no ordinary path: most of the ~50-line M2 check (needs a host cut plus a parent withdrawal before
  a blind replay) and its try/catch.

## Step 3 - against A's first version (`e2b-review.md`: 5 MUST, 8 SHOULD, 10 NIT)

- M1 (confirmed "withdraws", apply kept it): A's first version had the same gap; B has it and pinned it in a test.
- M2 (landed supplement replay blocked): same gap in both. By this brief's calibration a nit (host cut + parent
  withdrawal + blind replay); the maintainer ruled it a fix for A - if that stands for B it is fix 5, ~50 lines.
- M3 (replay sentence): A's first version wrote a new untrue sentence; B keeps the base's untruth (milder).
- M4 (item 8 reason false): A first had it; B built the half instead, with the host-kind literal (new, MUST-level by
  the review's layer check).
- M5 (test levels): A first had it; B right from the start.
- S1 prefix literals, S2 parked untested, S3 total untested, S5 zh raw status, S7 rule stated, S8 line overflow: B
  right from the start or not applicable. S4 (non-switch recover unpinned): same gap. S6 (supplement sentence
  unconditional): same gap. New in B: pod-busy route lost; output-boundary "nothing was published".
- Count, same scale: A's first version 5 MUST / 8 SHOULD. B's first version 3 MUST (M1, M2, host-kind literal) /
  5 SHOULD (S4, S6, pod-busy, output-boundary sentence, replay sentence) / ~6 NIT.

## Step 4 - verdict and fixes

B LANDS AFTER 4 FIXES:
1. M1 as A did it: `supersededDisposition` in `PublishPlan` (`service.ts` ~136, spread only with `supersedes`), Design
   Step 4 clause, flip `service.test.ts:1843` to expect `plan-drift` at apply. ~20 src, 1 text, ~10 test.
2. Remove the `window-transport-retirement` branch (`maintain-workspace.ts:1704-1710`), keep the transport-key
   comparison, register the post-publication switch (host-supplied kinds, as B30 says); add a non-switch reconfigure
   recover asserting `[]`, null digest, null next. -7 src, ~20 test.
3. Supplement sentence (`service.ts:579` and zh): "goes to"/"交给", and for a claimed parent the cancel clause. ~6.
4. Text: restore "or claim an unrelated package into another pod" in pod-busy; "from an apply or a recover the write
   may have landed: read status" in output-boundary; take A's replay sentence; `refusals:build`. 3 lines.
Register, do not fix: M2 (unless the earlier ruling is applied), the item-8 late cut.
