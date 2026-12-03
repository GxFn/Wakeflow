# B4: the maintainer's decisions on the design note (2026-12-02)

These amend `b4-design-note.md` after the adversarial review (`b4-design-critique.md`). Where they differ from the
note, these win. Item names (B1, S2, M3 …) are the review's.

## The way out for a wrong frozen test step

1. **Mechanism (a) stays**: a second kind of pending retest, two new phases, no new event family, no version bump.
2. **Which steps may be named (B1).** A named step must be a step of this result that did not pass and that Test
   classed `harness-defect` OR `needs-decision`; a passed step and a `product-defect` step cannot be named. The
   note's "not doing: `needs-decision` steps do not take this way" is reversed: after the user has answered, a
   failed `needs-decision` step can never be rerun today, so this closes that dead end too. Text for B5: a step
   whose expected value, method or setup contradicts its criterion or the code facts is `harness-defect` (the
   criterion is the authority); `needs-decision` is for an ambiguous criterion; rerun when a corrected run of the
   same step could pass, take the way out when the step's text must change; Test says which in
   `recommendedAction`.
3. **What the replacement may change (S2, M3).** Named steps MAY change (no `contract-step-unchanged` refusal: the
   fix can lie in the contract's other members). Steps that were not named stay verbatim in given/when/then
   (`contract-step-changed:<id>`). The contract's other members (skills, setup policy, attempts, stop conditions)
   are written by the Controller as in any retest. The comparison and every baseline lookup it relies on key on
   record digest plus item, not on item alone. State the true reason in comments and text: named steps have no
   pass in the replaced generation, so no baseline is carried for them; verbatim is this path's rule, it is not a
   precondition of baselines in general.
4. **Both options are always offered; "keep" tells the truth (S3).** The service knows the attempt count: the keep
   option's `impact` says whether a rerun remains, and when none does, that the only ways on are another
   escalation or cancelling the Demand.
5. **The user sees Test's own words (S4).** The replace option's `impact` carries one line per named step:
   `ts-N (ac-M): <Test's recommendedAction, bounded>`, within the existing 2,048 cap; no schema change.
6. **An answer without one of the two tokens is refused** (as the note; null is not read as "keep").
7. **Places the note missed (M1, M4, M8)** are part of the batch: `wire.ts` `testReviewPhasesForDecision` and
   `isTestReviewedPhase`, `review.ts` keep admitting `test-harness-defect`, the two route places; the request
   root `$comment`, `test-step-vocabulary.ts`, `wakeflow-target-phases.ts` comments. Text places go to B5.
8. **Tooling (M7).** Add the two phases to the metrics phase order, and one count to the Test half of
   `wf metrics demands`: contracts replaced per Demand (read from the lineage kind).
9. **Tests**: the note's list plus every case in the review's S8 (a–k).
10. **Size, restated in the plan's unit**: runtime about 800–1,000 lines (inside the plan's 700–1,100), tests about
    750–950.
11. **The scenario count in `CLAUDE.md` (31) is not edited by the implementer.** The maintainer shows that
    one-line change to the owner first. Until then the implementer adds the scenario and leaves `CLAUDE.md` and
    `AGENTS.md` alone, and reports any check that fails because of it.

## The summary limit

1. **Shape (S7).** The per-section cap is the only thing that truncates. The total is checked after that and
   reported as ONE blocker (`summary-total-exceeded`), without shortening or blanking later sections. A truncated
   section and an exceeded total both leave the preview blocked with no `planDigest`.
2. **The numbers are NOT fixed yet (S5, S6).** The note measured a synthetic draft at about half the density of
   the real walk, and it is not known whether the host counts one copy of the result or both (the result is sent
   as text and as structured content). A measurement on the real host with large previews is running; the caps
   are set from it and told to the owner, who agreed to 8,000 per section and 12,000 in total on the condition
   that the numbers survive this check. Implement the mechanism with the two numbers as named constants.
3. **Codex's limit on a tool result is unverified**: register it; do not claim it.
4. This half is its own commit and may land after the way out.

## The summary limit — numbers after the measurement on the real host (`m4-result-limit-notes.md`)

- Measured (Claude Code 2.1.334, plugin 1.4.10): previews whose summaries total 8,016, 11,981, 16,038 and 27,073
  code points all arrived inline, with no warning and no file; the stored result is ONE copy of the JSON
  (structured content is not sent to the model); the largest stored result was 28,658 characters. The documented
  bound for a tool result without the per-tool annotation is 50,000 characters (not measured).
- Density of the real walk projected to 20 criteria: 11,950–15,250 code points in total, 4,700–8,000 for the
  testing decision alone (it already exceeds today's 4,000 cut).
- **Caps, agreed by the owner (2026-12-02): 12,000 code points per section, 24,000 in total** (one cap for every section, the
  testing decision included; total = the sections plus the testing-decision header summary). Basis: the largest
  projected section is 8,000, so 12,000 leaves a margin of one half; the projected total is at most 15,250; a
  result at the total cap is about 25,600 characters, inside what was measured inline. The earlier 8,000 / 12,000
  would block a full 20-criteria package at the walk's density.
- The result schema's per-section `maxLength` follows the per-section cap; the two numbers are named constants.
- Codex's limit on one tool result is unverified: register it.
