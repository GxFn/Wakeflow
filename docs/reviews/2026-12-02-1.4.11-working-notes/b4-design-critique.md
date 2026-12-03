# B4 design note: adversarial critique

Read at `464d750e` (the note's `a3f73faa` plus the version stamp). "read" = opened at that path:line; "inferred" = reasoning, not run.
Totals: 1 BLOCKING, 8 SHOULD-FIX, 10 MINOR.

## BLOCKING

**B1. A step whose check contradicts its criterion can be classified `needs-decision`, and the way out leaves that a dead end.**
Test's definition of `needs-decision` includes "a conflicting instruction" (read `assets/agent-text/skills/wakeflow-test/references/test-execution.md:79-81`).
The plan's acceptance walk deliberately writes a wrong expected value into a check (read plan `:147-149`), so Test may plausibly
classify it `needs-decision` (inferred). After the user answers, a failed `needs-decision` step can never be rerun: only harness-defect,
flaky and missing-evidence are rerunnable (read `src/contracts/vocabulary/test-step-vocabulary.ts:40-41`), anything else gets
`classification:<step>:<class>` (read `src/capabilities/result-review/decide.ts:574-579`). Accept needs a union pass (`:646-651`), blocked
needs an environment failure (`:656-660`), and rule 2 refuses to name the step. The only way left is another escalation or cancelling
(inferred). The note's §5 reason ("the criterion is ambiguous, replacing the step can't help") ignores the conflict case.
**Smallest correction:** one sentence in B5's `test-execution.md`: a step whose expected value, method or setup contradicts its
criterion or the code facts is `harness-defect` (the criterion is the authority), and `needs-decision` is kept for an ambiguous
criterion. The note also states that failed `needs-decision` steps stay a dead end, an existing gap to register. Optional, about 5 lines
plus 1 test: rule 2 also admits failed `needs-decision` steps, since the user answers either way.

## SHOULD-FIX

**S1. The "twice the plan" size is a units mismatch.** The plan's B4 figure of 700–1,100 is runtime-only: the batches sum to
"运行时改动 2,000–2,500" (read plan `:28,:107-110`), and the batch study counts changed `src/` lines (read `2026-12-02-1.4.11-batch-study.md:15,201`).
The note's runtime 700–900, plus about 150 for the summary cap, sits inside that range; the overrun is its 700–900 lines of tests
(inferred). §0.4 and §6.2 therefore put a false trade-off to the maintainer ("cut the step comparison to shrink"). Restate the size as
runtime plus tests.

**S2. The reason for "unnamed steps verbatim" is wrong, and "the user's choice is the only key" is overstated.** Baselines carry by
item *by design, even when the wording changes* ("条目号跨代际稳定，措辞不是", read `src/governance/result/test-step-view.ts:45,104-107`), so
verbatim text is a new rule, not a precondition of the existing model. The rule is still self-consistent: named steps never have a pass
in T1, because a passed step cannot be rerun (read `decide.ts:592-605`). Say that instead. Rule 3 sends a mixed result into the
product-defect retest, which may rewrite any step with no user answer: the reducer checks only lineage and baselines (read
`demand-aggregate-state-lifecycle.ts:256-288`), tasking only coverage (read `tasking/decide.ts:318-337`). The key is the only one *on this
path* (design §9 ruled no extra approval).
Inflexibility (inferred): a wrong passed neighbour, such as a shared fixture, cannot be fixed, and "named steps must change" forces a
cosmetic edit when the fix lies in `allowedSkills` or `setupPolicy`. **Smallest correction:** named steps *may* change (drop
`contract-step-unchanged`) and unnamed steps stay verbatim. The general rule "baseline only on identical text" would also change
existing product-defect retests and the re-derived judgments of past archives (inferred), so register it for a ruling.

**S3. "Keep" is a loop once the attempt budget is spent.** With `attempt-capacity` reached (read `decide.ts:571`), resuming T1 admits
only `escalate`: rerun, accept and blocked are all refused (`:571-579,646-660`). The note's step 2b says only "可续评" (can be reviewed
again). **Correction:** the service knows `attemptCount` and `maxAttempts`; its keep `impact` says that no rerun remains and the only ways
out are another escalation or cancelling. Alternatively, offer keep only while a rerun is admissible (one condition).

**S4. The user decides on the Controller's paraphrase.** The service's options carry step ids only (note §3.2). `issue` and
`recommendation` are the Controller's words, and `evidence` has no minimum (read request schema `:265-268`). Test's own account lives in
each step's `recommendedAction` (read `test-target-result-report-v2.schema.json:187-205`), and the user had confirmed the check being
replaced at publication (inferred, design §3.1). **Correction, with no schema change:** the service writes one line per named step into
the replace `impact` (2,048 cap): `ts-N (ac-M): <Test's recommendedAction, bounded>`.

**S5. The measurement departs from the plan and understates density.** Plan §2 asks for a draft previewed in the lab (read plan
`:51-52`); the note re-implemented the algorithm in Python on a synthetic draft (read note `:151-156`). The draft averages 149 code points
per check, against about 270 in the only real walk (note `:163-166`), so against walk density the per-section margin is about 1.3x, not
the ruled 2x (inferred). Re-measure on the §13.338 package, or on a lab preview at walk density, before fixing the numbers.

**S6. The host-limit argument covers one copy and one host.** The Claude Code figures are verified against the official doc *MCP output
limits and warnings*: 10,000-token warning, 25,000 default, over the limit saved to a file and replaced by a path, 50,000 characters
without `anthropic/maxResultSizeChars`. But Wakeflow sends the same JSON as text *and* `structuredContent` (read
`src/entrypoints/wakeflow-public-mcp-tool.ts:202-216`). At the proposed cap the note's own conversion gives about 19,700 tokens per copy;
if both copies count, about 39,400 goes to a file (benign: Design reads the file). Say so, or verify (inferred). The Codex artifact's
limit was not checked; secondary sources suggest truncation with no file fallback (unverified). That would defeat "a truncated section
cannot be confirmed", because Wakeflow's own blocker never fires. Mark Codex unverified in the note and register it.

**S7. The total cap is a new refusal, and its allocation can blank the testing decision.** Today every section is capped at 4,000 (read
`requirement/decide.ts:75,128-131`). A package with every section under 4,000 but a total above 12,000 is shown in full today and becomes
unpublishable, so check real packages before fixing the number (inferred). Allocation runs in document order: the landing's testing
decision comes last and can receive 0, and `truncateToCodePoints(text, 0)` returns `""` (read `src/foundation/text/bounded-text.ts:26-27`).
**Correction:** apply the per-section cap only for truncation, and report the total as one blocker without zeroing later sections.
Design text is missing from §3.9: the total is the budget that binds, and 8,000 per section is reachable only when the rest is small.

**S8. Tests missing from §3.8:** (a) failed `needs-decision` step plus a wrong step (B1); (b) mixed chains in the repository audit,
product-defect retest then replacement and the reverse (consumption accounting is remediation-only today, read
`demand-event-sourcing-repository.ts:874-919`); (c) a `needs-decision` escalation answered "replace-test-contract" writes no retest;
(d) keep at capacity (S3); (e) a replacement that reorders steps (ids are positional, read `tasking/service.ts:409-411`), and supplements
with two `ac-1`; (f) T1→T2→T3 baselines; (g) byte pins for the three new persisted shapes (`demand-event-sourcing-byte-pins.test.ts`);
(h) archive page and judgment for a replaced generation; (i) idempotent replay of the escalation after a change of presentation language;
(j) cancel while awaiting the answer, and after replace but before planning; (k) summary: the testing decision is the section that gets
cut, and `testingDecision.summary` counts toward the total.

## MINOR

- **M1. Places missing from §3.2's list.** `wire.ts:269-289` (`testReviewPhasesForDecision` is a runtime array: if a new phase is missing,
  every state holding it fails relation); `wire.ts:526-549` (`isTestReviewedPhase`); `review.ts:69-71` (keep must admit
  `test-harness-defect`); `demand-post-acceptance-route.ts:182-184,515` (all read). Typecheck catches unions, not these arrays (inferred).
- **M2. Baselines are one generation deep.** Only the direct predecessor's own results count (read `demand-test-step-views.ts:72-80`), so
  T1's inherited T0 baselines never reach T2. Say so next to "基线按条目沿用上一代".
- **M3. Baseline matching keys on item only.** `passedStep` ignores `recordDigest` (read `test-step-view.ts:104-107`), so with supplements a
  baseline can come from the wrong package. The new comparison must key on digest plus item, as `task-package.ts:379-381` does.
- **M4.** A third `stepIds`, undescribed; the top-level one is refused on escalate (read `controller-test-review-decision.ts:240`). ~60 B fits.
- **M5.** A null `chosenOption` is refused and the Demand keeps waiting; null = keep (only the exact token authorizes) is simpler (inferred).
- **M6. Cite the existing isolation for older readers.** Mutations go through the stale-artifact guard (read `src/kernel/command-shell.ts:86`).
  `verify` reads the writer version for each Demand (read `observation/service.ts:1818-1870`). Archive readers count an unreadable Demand
  (read `archived-demand-observation.ts:172-197`). Maintenance treats an unreadable Demand as active (read `maintain-workspace.ts:1176-1178`).
  No all-or-nothing reader found.
- **M7. Metrics.** Tooling `PHASE_ORDER` sorts unknown phases last (read `HEAD:tooling/metrics/archive-report-text.ts:170-192`); tell the T1
  owner about the two phases. No reader counts escalation classifications, so "replacements per Demand" cannot be measured.
- **M8. RC-16 places still stating the old rule.** `review-and-completion.md:178-183`; the request root `$comment` (read request schema
  `:7`); `test-step-vocabulary.ts:5-6`; `wakeflow-target-phases.ts:104`; design `:94` ("那条路今天走不通"): B5 must restate the reason (a
  non-discriminating step passes, so it cannot be named).
- **M9.** Option tokens print raw on the archive page (read `demand-archive-page.ts:1313-1318`); acceptable, `impact` carries the language.
- **M10. Keeping the word `harness-defect` is fine.** Escalation classes mirror step classes (read `decide.ts:612-617`, `wire.ts:283-288`).
  No collision found: the judgment code reads no classification (grep over `src/governance/observation`), the archive prints only options
  and `chosenOption` (read `demand-user-questions.ts:90-112`), and metrics count step classes only. The real risk is choosing between
  rerun and escalate on the same class. Text should say: rerun when a corrected run of the same step could pass; escalate when the step
  text must change; Test says which in `recommendedAction`.

## Checklist items

**RC-01** yes, per Demand (M6); rollback leaves that Demand unreadable, as the note says. **RC-03** yes: +114 B (17 + 107 − 10) recounted,
headroom 904 → 790 (read catalog test `:194-195`), digest at `:199` changes in the same batch. **RC-04** yes: nothing removed or made
required; old sessions never send `harness-defect`. **RC-06** not triggered. **RC-07** yes (inferred): no new apply path, but
record-decision now moves a target phase; check the `active-projection` gate after the scenario row. **RC-16** see M8.

## What is right

- **Mechanism (a) is the smallest by honest count**, 1 public surface plus 3 persisted. (b) adds a test `superseded` variant and a
  planning-request lineage branch, and breaks the test refusal in `supersedeTarget` (read `lifecycle.ts:175`); (c) is (a) plus an event
  family and a compatibility digest change (read `demand-event-sourcing-version-compatibility.ts:19-31`). Dropping the open phase saves
  about 60 lines, but state holds no classification (read `wire.ts:283-288`), so the reducer could not tell them apart. Keep the phase.
- No event change: `chosenOption` is already persisted (read `decision-recorded-event-data-v1.schema.json:14-38`). Rules 2 and 3 rest on
  Test's classification and follow `remediation-step` (read `decide.ts:607-633`). Coverage and judgment stay untouched (read
  `lifecycle.ts:386-393`, `demand-judgment-records.ts:373-389`). The closed-generation predicate is a good, behaviour-neutral first step.
  A truncated summary can no longer be confirmed: no `planDigest`, no apply (read `requirement/service.ts:578-581`).

## Recommendation

Keep mechanism (a), with B1 fixed and S2–S4 and S7 applied: about 800–1,000 runtime lines (inside the plan's 700–1,100 runtime
estimate) plus about 750–950 lines of tests; dropping `contract-step-unchanged` saves about 20, and the B1 option, keep wording and
Test's words in the impact add about 45.
