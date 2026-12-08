MUST-FIX 5 / SHOULD-FIX 8 / NIT 10

# Review of batch E2b (independent reviewer; line numbers are the lane tree's; runs in one scratch copy only)
## MUST-FIX
M1 effects-apply-drift (supersede): `src/capabilities/requirement/service.ts:627`, `src/capabilities/requirement/decide.ts:411`
- Calls (the handback's own test, `tests/capabilities/requirement/service.test.ts:856-882`): publish P (pending); preview S with
  `supersedes: P` -> effect "applying this withdraws it from the board", digest d; `wakeflow_create_demand` claims P (Demand D);
  apply S with d -> `published`, `superseded.status: "claimed"`. The user confirmed a withdrawal the apply did not make.
- Cause: `PublishPlan` is `{action, requirementId, draft, supersedes}`; the target's board state is not in the plan, so the re-plan
  at apply yields the same digest. Existing drift checks here cover only: digest of draft, documents and header (`plan-drift`),
  `record-conflict`, `claim-state-drift` (activate/withdraw only), and the existence checks `supersedes-unknown`/`supplements-unknown`.
- Smallest fix (~12 lines + 1 test): add `supersededDisposition: "withdraw" | "keep"` to `PublishPlan`, only when `supersedes` is set,
  outside `draft`: "withdraw" when the target is pending or parked, or withdrawn with cause superseded-by this requirementId (so a
  replay after landing keeps the digest); otherwise "keep". Record bytes, requirementId and every plan digest without `supersedes`
  stay as they are; the S case above becomes `plan-drift`. An apply in flight across the upgrade gets `plan-drift` once (acceptable).
- Supplements: the only parent transition that contradicts a previewed sentence (to withdrawn) is caught by the new blocker
  between preview and apply; no plan member needed there (but see M2 for landed replays).
- Same root: the user confirms the first preview (no digest); Step 4 applies with the second preview's digest
  (`assets/agent-text/skills/wakeflow-design/SKILL.md:108-111`) and nothing says to compare effects. Fix: one Step 4 clause -
  "if its effects differ from the summary the user confirmed, show them and ask again".
M2 landed-supplement-replay-blocked: `src/capabilities/requirement/decide.ts:376-378`, `src/capabilities/requirement/service.ts:603`
- Calls (probe A): publish parent P; preview+apply supplement S -> `published`; replay apply S (same digest) -> `current`;
  Design withdraws P (preview+apply); replay apply S (same digest) -> `precondition-failed/plan-blocked`, details null.
  With the new blocker switched off in scratch (base behaviour) the same replay -> `current`. Regression confirmed.
- Probe C, same result: P claimed by D, S lands ("attached to Demand D after that Demand completes it"), D cancelled, replay S ->
  `plan-blocked`. The Controller rule "a landed call returns its record" no longer holds for S.
- Where the check must sit: before the blocked return. `planPublish` returns `blocked(...)` at :603, before `deriveRequirementId`
  (:607) and long before `ensureRecord` (:724) could answer `current`.
- Smallest fix (~15 lines + probe A as a test): when `confirmedAt` and the confirmation digest are present, derive requirementId
  first; if `loadExistingRecord` finds the same content (the `ensureRecord` comparison), drop the board-read blockers -
  `supplements-parent-withdrawn*` and an effects-driven `summary-total-exceeded` - so apply reaches `ensureRecord` -> `current`.
- Other blockers the batch adds or moves: the effects share of `summary-total-exceeded` is board-dependent too (after a landed
  supersede the target is withdrawn and the "kept" sentence is longer than "withdraws"): same fix. Item 4's empty-criteria
  blocker reads only the documents (in the digest): replay-stable.
M3 replay-sentence-untrue: `assets/agent-text/skills/wakeflow-controller/SKILL.md:204-205` (item 9)
- "a landed maintenance apply, complete, cancel or continue is refused: read status". `wakeflow_complete_demand` is documented as a
  direct apply (no planDigest); replayed on an archived Demand it returns a blocked preview (`already-archived:<outcome>`), not a
  refusal. The handback says this itself (lines 158-159), then says the sentence "holds for all four" (line 163).
- Handback also wrong on cancel: without a planDigest it is `invalid-request/plan-digest-required` (only complete is `directApply`).
- Effect is mild (the next step, read status, is the same), but it is an untrue shipped sentence.
- Smallest fix, inside the budgets: "...cancel or continue does not: read status." (-2 bytes, 0 words; true for all four).
M4 handback-item-8-reason-false: handback item 8 (lines 137-144); `src/capabilities/workspace/maintain-workspace.ts:437-441`
- "host profiles are derived from the desired config in both cases": false - a non-switch reconfigure takes
  `hostProfilesFor(context.host, currentModel)` (:438); only a switch takes the desired config (:432).
- "the stored intent cannot tell a switch from another reconfigure": the handback's next bullet names the marker - the
  `window-transport-retirement` operation the Claude host adds on a switch.
- "detecting it would be shared code branching on host data": consuming a host-supplied list of operation kinds is the existing
  pattern (`maintenance.privateAssetOperationKinds`, `maintain-workspace.ts:1743`; Codex `[]`), not an ad hoc host check.
- "needs a new intent member, a persisted fact": not with such a list; the recovered receipt already carries the request (and
  its desired config). "Source config survives only as a digest": until publish-config runs, the current config is the source.
- Fix: correct the reason in the register entry before it lands (handback line 352); whether to build it is ruling (a).
M5 test-level-missing: `tests/entrypoints/wakeflow-maintenance-entrypoints.test.ts:1`,
`tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts:1`
- CLAUDE.md: "A new or changed test names its level in the file header". The first has no header; the second a one-line header
  without a level. The handback's "existing files at their existing levels" names none.
- Fix: one header line each - the transaction file is level 2 by the standard (a maintenance transaction's full effect;
  15.1 s alone); the entry-points file level 3 if it goes through the MCP client, else 2 (7.3 s alone). The author confirms.
## SHOULD-FIX
S1 cancel-prefix-not-shared: `src/capabilities/demand/decide.ts:131` (writer), `src/application/observation/workspace-observation.ts:1104`
and `src/governance/ledger/requirement-board.ts:131` (readers): three `demand-cancelled:${id}` literals; `superseded-by:` has one
constant (`requirement-board.ts:106`). Fix: export `DEMAND_CANCELLED_REASON_PREFIX` beside it (governance; both callers sit above).
S2 parked-supersede-untested: `src/capabilities/requirement/decide.ts:411-421`. Break B1 (parked treated as "kept") survived:
focused item-1 tests 47/47 green. Fix: a parked row in the decide effects test (:570) or a service case asserting the withdrawal.
S3 effects-total-untested: `boundSummarySections` in `decide.ts` (~:205). Break B2 (effects left out of the total) survived.
Fix: one decide case - sections just under the total, one effect pushing it over -> exactly one `summary-total-exceeded`.
S4 recover-other-kinds-unpinned: `src/capabilities/workspace/maintain-workspace.ts:1465-1479`. Break B3 (intents for every
recovered action) survived the item-8 tests; under B3 probe D returned 4 intents and `window-launch` for a recovered reconfigure.
The schema no longer forbids it either. Fix: recover an interrupted non-switch reconfigure, assert `[]`, null digest, null next.
S5 zh-kept-raw-status: `decide.ts:482` renders "它已是 withdrawn" - only withdrawn reaches "kept" (`supersedesCase`, :419).
Fix: zh "，它已撤回：应用后它保持原样。"; en may keep "which is withdrawn".
S6 supplement-after-unconditional: `decide.ts:461-462` (en), `:490-491` (zh). Probe C: the sentence promises attachment to D;
D is cancelled, the parent withdrawn, nothing attaches and nobody is told (ruling b). Fix: "...after that Demand completes it;
if that Demand is cancelled, no Demand takes this work until Design withdraws or republishes it" (both languages).
S7 claimed-sentence-states-a-rule: `decide.ts:449` (en), `:478` (zh): "this package is claimed after that Demand is completed or
cancelled". Nothing enforces it: by reading, status names `requirement-claim` for a pending package and a second pod can claim it
beside D (the blocker is registered for later). Fix: "should be claimed only after..." (matches the `pod-busy` note), or the blocker.
S8 merge-overflow-with-E1b: `assets/agent-text/skills/wakeflow-controller/references/review-and-completion.md:230-231`. E1b brings
the file to 490 and raises the cap 480 -> 490 (`tests/artifacts/agent-text-honesty.test.ts`); E2b's +1 line makes 491.
Fix: fold back into one line ("on it; escalate: Design's new package is claimed after this Demand ends.") or drop the clause -
the `pod-busy` note in `refusals.md` and lines 440-442 already say it.
## NIT
N1 record pin is two substrings (`service.test.ts:893`), not bytes; the summary pin (:237-240, sha256 of the whole no-effects
summary) is real and fails on any byte change. The record is unchanged by construction (`PublishPlan` and `draft` untouched).
N2 zh parked "搁置上板，直到：" (`decide.ts:498`) reads awkwardly: "在看板上搁置，直到：".
N3 "this work is attached to" (en/zh supplement rows): the apply attaches nothing; `wakeflow_continue_demand` does. "goes to".
N4 fence escape output (`src/entrypoints/wakeflow-public-mcp-quick-demand.ts:137`): a raw backslash shows, the indentation is
dropped, and the two backticks left after "\`" can pair with a later backtick as inline code. Rendering only.
N5 break B5 (a fence indented 4+ spaces not escaped, while `FENCE_PATTERN` still reads it as a fence) survived 4/4: add one case.
N6 the handback's merge note names E1b for `tooling/codegen/refusal-reference.ts`; `e1b.patch` does not touch it.
N7 `requirement-board.ts:115-117` says readers never echo Design's reason; board inspection does
(`src/contracts/schemas/entrypoints/wakeflow-board-inspection-result.schema.json:196`). Fix the comment.
N8 a Design reason "superseded-by:<valid id>" is read as superseded. Harmless; "demand-cancelled:" cannot collide (Design
cannot withdraw a claimed package).
N9 status `attachTo` description: add that a supplement published before the parent's withdrawal stays pending until withdrawn.
N10 pre-existing: an alias criteria heading in `landing.md` still gets ac-N numbering in the summary (with C5/G2).
## Per item
1 effects: M1, S2, S3, S5, S6, S7, N2, N3. Rows true at apply time except as listed; caps hold (effects 1-3, text <= 12000, title
  <= 256, trigger <= 4096); absent when none applies (pinned); privacy holds (titles were scanned at their own publication, the
  result boundary rescans, a hit nulls the whole summary). Design shows effects with no new sentence: Step 3 "Give that summary
  to the user and ask them to confirm it" and "The one-page summary, verbatim, before publishing" (effects are a summary member).
2 pod-busy note and the review-reference sentence: true as guidance; merge S8.
3 supplement blocker: M2, S1, N7, N8, N9. Prefixes: `superseded-by:` one constant, `demand-cancelled:` three literals.
4 criteria heading rule: holds; N10 pre-existing.
5 fence escape: holds for what the kernel reads as structure (ATX `#` at column 0, ``` and ~~~ fences); setext underlines and
  HTML are not parsed by `src/kernel/markdown-sections.ts`, so no other line form breaks the sections; N4, N5.
6 privacy text (refusal guidance, Design sentence, Privacy paragraph): true against the scan.
7 blind activate/withdraw replay "refused without detail": true (re-plan -> `plan-blocked`, no details).
8 recover: fresh-initialize half holds - same inputs and digest; config and bindings cannot change in between (gate residue and
  operation scope refuse it); intents do not depend on bindings, as with the apply. S4, M4; ruling (a) below.
9 replay sentence: M3.
10 operation id on `recovery-required`: holds; the test asserts null for the refused attempt.
Schemas: three changed, `schema:check` green; additive (`effects` optional; recover-branch loosening only widens the server's own
  output; one description each); descriptions true except N9's missing half.
Hard limits: no new event, persisted fact, state member or tool; no stored digest or snapshot version moves; claim-state reason
  bytes unchanged. Layers: nothing names a host or transport.
Merge (11): review reference S8. Status schema: E2b's `attachTo` sentence and N1's `uncovered` members touch different lines; both
  needed; rebuild the generated contract after merging. Controller SKILL: N1 adds 17 B, 2 words -> 13,307/13,312 B (M3 fix -2 B).
## Point 7
(a) Not a dead end - a missing convenience. Probe D (interrupted tmux -> desktop reconfigure, then recover): recover
  `recovered`, 0 intents, next null; config is desktop; `wakeflow_status` lists all 4 windows unregistered and names
  `pod-window-registration` per window; inspect on the Controller window gives `unregistered` -> `launch-and-bind` with the
  helper `launch`, the register step and the two host-tool steps. The user is led to the launch, one window at a time.
  Register it for after 1.4.12 with the corrected reason (M4) and the host-list design.
(b) Only Design's `wakeflow_publish_requirement` action `withdraw` ends it. The Controller cannot claim the supplement
  (`supplement-of:<parent>`) or attach it (`pendingPackageActions` skips a null `attachTo`). No result or row tells anyone:
  the cancel result (probe C keys: kind, schemaVersion, tool, mode, next null, disposition, demandId, terminalEvent, archive,
  package, releasedClaims), status `nextActions` and the successor's publication are all silent. Not a dead end, but a way out
  nobody is told about. In 1.4.12 fix the sentences (S6); register a status action for Design or a stranded-supplement line in
  the parent's cancel/supersede/withdraw previews.
## Hook records (point 9)
- The six changed test files write no hook record and cause none (no observer run, no binding registration) in the lines this
  batch adds or changes.
- Pre-existing, outside the batch's lines: `tests/capabilities/workspace/maintain-workspace.test.ts:424` writes one through the
  kernel (`writeHostHookObservation`) - within T0b's ratchet on dev; it moves to `tests/support/observed-hook-record.ts` on merge.
- Not a hook record: the transaction test plants a foreign intent file `"{}\n"` (see RC-26).
## Checklist
RC-01 holds: new result members optional and absent when empty; nothing stored changes shape.
RC-02 not triggered: no new stored file or entry kind.
RC-03 not triggered: no request schema or tool description changed.
RC-04 holds: an old session meets only extra result members and one rewritten sentence.
RC-05 holds: the withdrawal cause is read from reasons Wakeflow wrote; Design's text counts as plain withdrawn.
RC-06 holds: no migration; existing workspaces get effects and the blocker on the next preview.
RC-07 not triggered: no new mutation path refreshes a derived page.
RC-08 not triggered.
RC-09 not triggered: no helper asset changed.
RC-10 not triggered.
RC-11 holds: no host behaviour stated as fact.
RC-12 not triggered.
RC-13 not triggered.
RC-14 checked: Claude Controller 16,253/16,384 B, 2,430/2,450 words, 220/220 lines, source 13,290/13,312 B; Codex 14,079 B,
  2,148 words; Design 9,355 B, 164 lines; `requirement-package.md` 425, `refusals.md` 138 lines; review ref. 476/480 (S8).
RC-15 holds: both hosts render the same statements.
RC-16 findings M3, S6, S7; every other new sentence checked against the code and true.
RC-17 not triggered.
RC-18 not run by me (knip, architecture); the handback's tier-0 run reports them green.
RC-19 holds: no comment between arguments.
RC-20 not triggered.
RC-21 not checked: the patch excludes `plugins/`; no artifact rebuild here.
RC-22 holds: no import reordered outside the change.
RC-23 not triggered: no gate yet.
RC-24 not triggered.
RC-25 holds: no personal content.
RC-26 note: the transaction test writes the intent file directly; a real interrupted maintenance leaves one: producible.
RC-27 applies to the fix round: rerun every check of the first round, smoke included.
## What I ran (scratch copy, Node 26.13.1, one heavy command at a time, load average 10-24)
- Focused, each file alone (durations table in brackets): requirement `decide.test.ts` 15/15 0.26 s; requirement
  `service.test.ts` 30/30 8.25 s (20.7); `maintain-workspace.test.ts` 8/8 18.1 s (28.3); maintenance transaction test 16/16
  15.1 s (41.5; handback 231 s loaded); quick-demand test 1/1 8.3 s (19.5; handback 48 s loaded); maintenance entry points 5/5
  7.3 s (19.4).
- `npm run schema:check`: 100 schemas, passed. `npm run refusals:check`: 211 reasons, 138 lines, passed.
- Biome lint and format on the 14 changed source and test files: clean.
- No skip, todo, only or retry in the changed tests. Items 1, 3 and 8 are tested through the public tools.
- Probes (scratch-only test cases through the public tools, removed afterwards): A and C (outputs in M2, point 7), D (point 7).
- Breaks, each restored afterwards: B1, B2, B3, B5 survived (S2-S4, N5); the M2 blocker off -> replay `current` (base).
- Typecheck reported TS6133 under break B2 (needed `void effects;`); I did not record a typecheck of the unmodified copy.
## What I could not check
- The scenario chain (handback: 32/32), `check:architecture`, knip, the artifact rebuild and `smoke:artifacts`.
- A real Design session reading the effects to a user; any live host.
- Durations at normal load (load average 10-24 throughout); the per-file numbers above are upper bounds.
- Whether a second pod's `wakeflow_create_demand` admits the superseding package beside D (S7 is by reading, not by a run).
- Building the transport-switch half (M4/ruling a): feasibility by reading only.
