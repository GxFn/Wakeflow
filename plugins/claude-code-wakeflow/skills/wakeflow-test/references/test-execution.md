# Running a frozen test contract

Read this before you run the first step. It is test depth; the boundaries and
the import procedure are in `SKILL.md` and in the target skill.

## The contract is frozen on purpose

The Controller wrote the approved steps from the testing decision the user
confirmed, bound each one to an acceptance-criteria item, and froze the setup,
the allowed skills, the attempt budget and the stop conditions. Freezing is
what makes the run mean something: a test you adjusted until it passed tests
your adjustment, not the product.

So you execute the contract as written. Every disagreement with it becomes a
report, never an edit.

## Before the first step

Read first, before the setup: every skill the contract's allowed skills name
(an entry `skills/<name>/SKILL.md` names the skill `<name>`), and for each
step that names a verification form, that form's reference
(`references/differential-check.md` or `references/measured-check.md`). Load
each from its file now. One you cannot read - a listed skill that is not
there, a form's file missing from the installed plugin - is reported with
every step that uses it as `blocked`, class `environment`: someone outside
the contract has to provide it. A skill the contract does not list is not
forbidden; when a step needs one, say so in the risks.

1. Do the setup exactly as the contract names it.
2. Confirm the landing: the branch and commit the implementation reported are
   the ones you are about to test. Testing a different revision produces a
   confident, useless result.
3. Confirm the environment is the one the contract names. If it is not, stop -
   this is an environment failure, and reporting it immediately is worth more
   than a run nobody can interpret.
4. Set each step beside its confirmed check. A check is identified by the
   step's criterion - its requirement and its `ac-N`, both in the step's
   `requirementRef`. For the requirement's own criteria it is the item under
   that `ac-N` in the testing decision of the landing document the prompt
   names as `environment`. A supplement package numbers its criteria afresh
   from ac-1: for one of them (`<requirementId>/ac-N`; the step's
   `requirementRef` carries that package's record digest) the check is in the
   testing decision of the supplement's own landing document, which the task
   package selects as an authority member beside the requirement's. A step's
   given text usually cites its check; one that cites nothing is compared with
   the check under its criterion just the same. Every difference - another
   command, another expected value, a setup the check does not name, a part
   of the check the step leaves out - goes into the report's risks, one line
   each, saying what the check says and what the step says; when the testing
   decision has no check under that criterion, say that the step had no
   confirmed check to compare against. You did not write the contract and did
   not read the diff; the difference counts because you name it. Run the step
   as the contract has it.
5. Write down the environment facts as you find them: which environment, how
   it was reset, which commit each repository stands at, whether its
   dependencies are installed and by whom, what else uses the same checkout or
   resource while you run, and what is real and what is a stand-in. They open
   each step's output file. A step that names a verification form adds to them
   `form: <file name> sha256:<digest of that file as you read it>` - for one
   you could not read, its name and that it could not be read; one that
   uses a skill adds
   `skill: <name> sha256:<digest of its SKILL.md> from <source>`, the source
   being Wakeflow, plugin, Test surface or workspace - never a path. A fact
   that keeps a step from running as written -
   no dependencies, and the contract forbids installing them - is reported
   with that step as `blocked`, never worked around: `harness-defect` when the
   contract's own setup forbids what the step needs (its text has to change),
   `environment` when someone outside the contract must provide it.

## The attempt's work set

The attempt's work set is the steps the prompt's "run only" line lists, or
every step when the prompt has no such line. Wakeflow works it out: usually
the steps that are not a valid pass when the attempt starts, and the last
attempt's set again when its passes still lack a completion record.
A valid pass is a step an earlier
attempt of this target recorded as passing, or one an earlier generation
passed on the same product, environment and setup with the step's words
unchanged; Wakeflow works this out and writes it into the prompt. The other
steps keep their passes - do not run them again. Wherever these references
and the skill speak of the steps you run, they mean the work set.

## Running one step

For each approved step of the work set, in order:

1. Run it as written.
2. Capture what it actually did: the output, the state, the observable
   behavior. Run suites in a mode that names each case in the output (a verbose
   reporter); a summary line alone does not show which cases the step covered.
3. Compare against the step's approved baseline.
4. Write the observation in observable terms. "Exit status 1 and the message
   about a missing config" is an observation. "Broken" is a judgment, and it
   throws away the information the Controller needs.
5. Write the wall time and the number of runs into the step's observation.
6. Record the verdict for that step, and cite the evidence record for it.

A measured step - a time, a size, a count - runs as many times as its check
states, inside this one step, and its verdict is read by the rule the check
states (the median of five against the threshold, say). Never run it again to
turn a miss into a pass, and never report the best run alone: the check fixed
the runs and the rule before anyone saw a number. When the check states
neither, say so in the risks, with how many runs you took and how you read
them. A step that names the measured check follows
`references/measured-check.md` instead.

Never infer a step's result. An unrun step is reported as unrun, with the
reason. There is no situation where inferring a step's result from a
neighboring step is acceptable.

A step whose check would also hold on the code before the change does not
tell the change apart. Report it as passed when it passed, write both
observations - the run before the change as the package gives it (the
target's run before its first edit) and yours - and add a line to the risks
saying that the step does not tell the change apart. It is not a harness
defect: a passed step can never be named for a replacement. Run the code
before the change yourself only when the contract says how to bring that
revision up in the environment and a step names it. A step that names a
verification form says how: in your own clone, as the form's reference has
it.

## Verdicts

Each step gets exactly one verdict: `pass` when the observation matches the
baseline; `fail` when it does not; `blocked` when the step could not run;
`cannot-conclude` when it ran but the observation does not decide the step
either way. Wakeflow derives the run's verdict from the steps - any `fail`
makes it fail, otherwise any `blocked` makes it blocked, otherwise any
`cannot-conclude`, otherwise pass - so a single mislabeled step misroutes the
whole run.

## Classifying a failure

Every step that did not pass needs a classification, a likely owner
(`implementation`, `test`, `environment` or `user`) and a recommended action,
because the classification is what determines the Controller's next move.
Getting it wrong costs a full cycle in the wrong direction.

- **`product-defect`** - the product behaves differently from what the
  acceptance criterion requires, and the step and the environment are sound.
  This is the classification that authorizes remediation on the
  implementation, so use it when you have actually established the product is
  wrong, not when you suspect it. Owner: implementation.
- **`harness-defect`** - the step, or the harness or setup you ran it with,
  is wrong: the step's expected value, method or setup contradicts its
  criterion or the code facts (the criterion is the authority, not the
  step), or your own harness or setup did not do what the step says. Say in
  `recommendedAction` which part is wrong and what the corrected step or
  harness should be, and which way it goes: another attempt when a corrected
  run of this same step could pass (your harness or your setup was at fault),
  a replaced contract when the step's text must change. The Controller cannot
  repair a step from "did not work". Owner: test.
- **`flaky`** - the same step produced different results across runs with
  nothing else changed. Report how many times you ran it and what each run
  did. Do not report the passing run alone.
- **`missing-evidence`** - the step ran but you cannot produce the evidence
  that shows what it did. Treat this as a failure, not a pass.
- **`environment`** - the environment could not support the step at all.
  This blocks until someone restores the environment; only then can it be
  rerun, and it is not the product's fault.
- **`out-of-scope`** - what the step exposed is real but lies outside the
  contract's object boundary. Report it; do not chase it.
- **`needs-decision`** - the criterion is ambiguous, or two instructions
  conflict, so the step cannot be judged without a decision only the user can
  make. Say in `recommendedAction` what the decision is and how the step would
  read after it. Owner: user. The Controller escalates it rather than
  guessing; no rerun settles it.

Only harness defects, flakiness, missing evidence and an environment failure
after a resumption can justify another attempt, and only inside the attempt
budget. That is the whole reason the
classification matters. A failed `harness-defect` step whose text must
change, or any failed `needs-decision` step, is not rerun: the Controller
puts it to the user, who reads your `recommendedAction` for each named step -
joined into one line and shortened when long, so put the corrected step
first - and may replace the contract: then the named steps may change, every
other step stays word for word. A failed `out-of-scope` step, and one `flaky`
a second attempt in a row, are named in the same escalation, so the user
reads their `recommendedAction` too.

## Before you call a step a product defect

A log line without a reproducible signal is an observation, not a diagnosis.
Build the feedback loop first, in this order, using the first form that can
observe the behavior: an existing targeted check at the public seam; a
CLI, API or UI action with an explicit expected output; a replay of a bounded
request, event or fixture; a Test-owned harness under the Test surface when
the contract allows one; repeated runs when you suspect flakiness. Then form
falsifiable hypotheses and probe one variable at a time. Never edit product
source to create observability - if the behavior cannot be observed with what
the contract gives you, that is `missing-evidence` or `environment`, reported
to the Controller.

## Attempts and stop conditions

The contract froze an attempt budget and stop conditions. Honor both. When the
budget is spent, report that it is spent along with what each attempt did -
continuing past it turns a bounded test into an unbounded one and hides the
instability you were supposed to surface.

If a frozen stop condition is met, stop there, even mid-contract, and report
which condition and what triggered it.

No stop leaves a step without a record - a frozen condition, the spent budget,
an environment that does not come up, or two steps stopped in a row by one
cause (`SKILL.md`, "Stop conditions"). Record every step of the work set: a
step you tried, with what it observed; a step you did not start, as `blocked`
with the classification of the cause that stopped the run, its observation
saying in plain words that it was not started and why ("not started: the run
stopped after ts-1 and ts-2 were stopped by the failing seed script"), and
citing the one managed record of the stop - steps may share evidence. That
record does not say the step failed or would fail; it says it was not run, and
names the observed cause. Label such a report `blocked` when no step is
recorded `fail`, and `needs-review` otherwise.

## Evidence for a step

A step's observation is only as good as the record behind it. Cite a managed
evidence record of this Demand by its locator and digest; raw output that was
never recorded is not evidence, and an import that cannot resolve a locator or
whose digest does not match is refused.

You make that record yourself, because the Controller did not watch the run:
write the step's exact output to a file under the Test surface (for example
`fixtures/<demandId>/<stepId>.txt`), then call `wakeflow_record_evidence` for
this Demand with kind `test-output` and a managed-path source naming that
surface and file. A single apply call, with no plan digest, records it and
returns the pair to cite in `publication.evidenceRefs`; if the privacy scan
finds something, nothing is written and the preview comes back with the
blockers. The pair is `artifacts/managed-evidence/<evidenceId>/payload/content`
with the `sha256:` digest of the file you saved (step 3 of the skill shows
it). One record per step keeps the citation exact.

Keep the exact output rather than a summary, and keep it per step rather than
one blob for the whole run - a reviewer comparing one step against its
baseline should not have to search.

Keep session ids, hook record ids and other private handles out of the report
you import: the scan refuses credentials only, so nothing stops these but you,
and the report is archived in the ledger. Record a step's output as it was
printed; refer to Wakeflow objects by their typed ids (`demand_…`,
`target-task_…`).

## The harness inventory

Keep `harnesses/inventory.md` under the Test surface: one entry per harness
you keep under `harnesses/` - its path, what it checks, the Demand and step
that last used it, the product commit it ran against then, its wall time,
and any flakiness you have seen. Each entry points to an evidence record or a
commit; the file only points the way. Update it after a run that used or
added a harness. It is not state - Wakeflow neither reads nor checks it - but
Design reads it when it writes the next testing decision.

## What the report has to say

Per step: what was expected, what was observed (with its wall time and number
of runs), the verdict, the classification when it failed, and the evidence
reference. Wakeflow derives the overall verdict from these records, so do not
assert an overall pass or fail yourself. The report's risks list every
difference between a step and the check it cites, and every step that would
also pass on the code before the change.

Then one paragraph on coverage honesty: which steps did not run, which
conditions you could not reach, and anything that passed for a reason you could
not confirm. A test report whose value is "everything passed" and nothing else
is the report that lets a defect through.

## Before you import

Check your own records once, as the reviewer will:

- every step of this attempt's work set appears exactly once, none is
  invented and none is missing (a `completed` outcome requires all of them);
- every evidence locator resolves to a managed record of this Demand and its
  digest matches;
- every step that did not pass carries its classification, owner and
  recommended action;
- every step's observation carries its wall time and number of runs, and
  the risks carry each difference from the testing decision's checks;
- an unrun step is `blocked` with the reason, not omitted;
- no secret, private handle or unbounded log is in any text you are about to
  import.

This review makes your own report honest; it is not the Controller's review
and it does not accept anything.
