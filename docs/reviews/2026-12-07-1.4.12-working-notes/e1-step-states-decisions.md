# E1 (H29 + H30): the maintainer's decisions on the design note (2026-12-07)

These amend `e1-step-states-design.md` after the adversarial review (`e1-step-states-critique.md`). Where they
differ from the note, these win. Item names (B1, S3, M2, P1 ...) are the review's. Sections of the note that are
not named here stand as written (the facts of section 1.1, the readers table of 2.3, the generations table of 4).

## The step-state rule (H29)

1. **The definition stands** (note 2.1, four clauses; latest record wins inside a target; a pass carries from the
   previous generation only over an unchanged link; chained pairwise). No new field, fact, event, schema or refusal.
2. **What an unchanged link is (P3).** A pass carries over a link P' -> P only when all of these hold:
   - the two packages' `implementationBaselines` are equal as sets keyed by target, all nine members each;
   - the two contracts' `environment` (record digest and member reference) and `setupPolicy` are equal;
   - the step with the same criterion key has the same given, when and then, word for word;
   - the step is a valid pass in P' (recursively).
   The first two are conditions of the link (they fail for every step at once); the third is per step. The reason
   for the second: a pass is an observation of this step on this product under these conditions; when the place or
   the way the environment is prepared changes, the earlier observation is of something else. In doubt the step
   runs again. The replacement guard in `tasking/decide.ts` keeps comparing given/when/then only (B4 decision 3
   still lets a replacement change the environment or the setup policy); the per-step text comparison is the one
   function both use.
   Residual, registered and not compared: setup prose in the package's `confirmedContext` (it is rewritten for
   every package, so comparing it would end every carry).
3. **How the carry takes effect (P1): option B, written as one projection (S4).** The work set of an attempt is the
   contract's steps that are not a valid pass when the attempt starts. One function gives it: for an attempt that
   carries a decision's scope it is that scope (the decision's admission already requires the scope to be exactly
   the failed and undecided steps; a test pins the equality); otherwise it is every step that the link does not
   carry. Four readers call it and none has a case of its own:
   - the delivery prompt's "run only" line, written whenever the work set is not the whole contract;
   - the coverage a `completed` import must meet;
   - the inspection's `attemptScope.stepIds` (the result schema already allows a list or null on any ordinal:
     null stays "every step", a list is given when the work set is a strict subset; no schema change);
   - the three texts that speak of "the attempt's scope" (`wakeflow-test/SKILL.md`, `test-execution.md`,
     `review-and-completion.md`): define it once, in these words, and let the others refer to it.
   There is no "first attempt of a lineage" branch in the import or in the prompt.
4. **The replace option's impact sentence** says what now happens: steps that were not named and had passed keep
   their passes when the replacement leaves the environment and the setup policy as they are; otherwise every step
   runs again. Both languages, inside the existing cap.
5. **An empty work set (M4)** cannot be reached on today's two routes: a replacement names at least one step that
   did not pass, and a remediation changes at least one baseline. Say so in a comment where the work set is
   computed and pin it with one pure test per route. No code for a route that does not exist (ADR-0031).
6. **"Undecided and budget spent" (M5)** is the D4 class: the user's only act is to cancel. The table of exits says
   it in those words.
7. **Corrections to the note that carry no decision (M7):** the reason B4 kept one generation was only that the
   depth be documented; the retest lookup is `test-step-view.ts:113-121`. Comments cite the right places.

## Stopping when one cause blocks step after step (H30)

8. **No stop leaves a step without a record (B1, P2).** The note's "not started, not recorded" is reversed. Every
   stop - the contract's frozen conditions, the budget, an environment that does not come up, and the new rule -
   records every step of the work set: a step that was tried, with what was observed; a step that was not started,
   as `blocked` with the classification of the cause that stopped the run, `observed` saying in plain words that it
   was not started and why ("not started: the run stopped after ts-a and ts-b were stopped by ..."), and citing the
   one managed record of the stop (steps may share evidence). This is what `test-execution.md:234` says today; it
   stays, and so do `:77-78`, `:226-227` and `SKILL.md:39`, `:136-141` (S2 does not arise). Consequences that the
   review asked for and that now hold without code: every such step can be named in one `harness-defect`
   escalation (S1 does not arise); an `environment` cause keeps the guard that waits for the user; in the next
   generation these steps are undecided, because they were not a valid pass in the replaced one.
   Why this is not "inferring a result from a neighbouring step": the record does not say the step failed or would
   fail; it says it was not run, and names the observed cause of the stop.
9. **The rule (S3).** Stop when two steps in a row did not pass for the same cause: the same classification and the
   same obstruction (the same failing setup step, the same missing access, the same unreachable service), whatever
   verdict each was recorded with. A step classed `product-defect` is never counted. A pass or a different cause
   in between starts the count again. When in doubt, it is not the same cause.
10. **The report's label** follows the schema, not the rule: `blocked` when no step is recorded `fail`,
    `needs-review` otherwise. The text says it once.
11. **Text only** (note 6.5 stands): no default stop condition in the contract, no runtime change for H30.

## The three items H23 left for E1 (not in the note; text only, decided here)

12. **One question to the user.** A failed step that Test classed `needs-decision`, `out-of-scope` or a second
    `flaky` takes `escalate{harness-defect}` naming it; that is the question "replace the contract or keep it".
    The review reference already says so; the place it was missed is the refusal. The reason
    `escalation-steps-unexpected` gets a note in the refusal reference (`tooling/codegen/refusal-reference.ts`,
    then `refusals:build`): a `needs-decision` escalation carries no steps; to ask about named steps use
    `harness-defect`, and do not record a second escalation for the same question. No change to what either
    escalation admits.
13. **An answer that names none of the offered options is asked once more**, with the options as they were given;
    the Controller does not map it to the option it prefers and adds no value the user did not state. One sentence
    in the review reference, next to the rule that the answer is quoted.
14. **The two fixed options go to the user as returned**, impact lines included; one sentence at the same place.
    Whether the text is followed at the default effort is a row of this version's live round, not a claim.

## The ledger that already exists

15. **The archive page version goes from 3 to 4 (M2).** The page prints the judgment, and the judgment of an
    archive can now differ; the marker is what says under which rule a page was rendered, so it changes with the
    rule. No census of existing archives is needed for this. The cost is named in the gate log: every existing
    page is rewritten once within the refresh limit, and only the marker line differs except on an archive that
    took the L09 C1 path.
16. **Visible changes that follow on their own (M1)** are named in the gate log and where the comment belongs:
    `wf metrics` counts on old archives can move; a target that was accepted over the L09 C1 path gets an
    `accepted-unchecked` line in the completion return and in the replay of its old accept.
17. **The update-moment cases 5.3.2 and 5.3.4 (M3)** need an active Demand at the moment of deployment. The formal
    workspace is never updated with an active Demand, so these are cases of a test workspace; the gate log says so.

## Tests (M6) and size

18. The note's list, with these changes: capability case 3 follows decision 8 (the `blocked` report records the two
    tried steps and every not-started step; after the resume a scope that leaves one out is refused, the full one
    is admitted); add the B1 sequence through public tools (the setup is wrong, the first run stops, every step is
    recorded, one `harness-defect` escalation names them, the replacement is planned, the first prompt of the new
    generation has no "run only" line); add one chained carry through public tools (two replacements in a row, the
    untouched step is still a valid pass in the third generation and its source is the first generation's result);
    add the link conditions of decision 2 as pure cases (environment changed, setup policy changed: nothing
    carries). Capability files stay inside their level's budget; split rather than squeeze.
19. Size as the note estimates plus the above: runtime about 120-150 lines, tests about 320-400. The Controller
    review reference may go from 480 to 490 lines (one stated step, reason in the test's comment).
20. Tier 1 needs `refusals:build` (decision 12). No `schema:build`.

## Not decided here

- Whether a Test window follows "run only" on a first attempt and the new stop rule at the default effort: the
  live round of this version.
- The archive page's "carried from attempt N" not naming the generation (note section 4): register, not this batch.
