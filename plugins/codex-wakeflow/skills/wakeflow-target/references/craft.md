# Craft: how to execute a target task

Read this before you change code. It is target depth; the boundaries and the
import procedure are in `SKILL.md`.

## The order that keeps a change honest

1. **Read the package before the code.** Restate the goal in one sentence and
   write down the boundary. If you cannot restate it, the problem is
   comprehension, not implementation, and asking now costs one turn while
   guessing costs a whole review cycle.
2. **Reproduce or observe the current behavior.** Before you believe a
   description of a defect, see it. Before you believe a feature is missing,
   check that it is missing rather than merely differently named.
3. **Diagnose against the code as it is.** Find the place where the current
   behavior is actually produced. A fix applied one layer away from the cause
   is the change most likely to be accepted and most likely to be wrong.
4. **Choose the smallest coherent change.** Smallest is not "fewest lines" -
   it is the change that a reviewer can hold in their head and that does not
   leave the code in a half-migrated state.
5. **Make it.** Follow the conventions the file already uses, not the ones you
   prefer.
6. **Check it.** Run the same commands as your baseline run, and keep what
   both runs printed.
7. **Re-read your own diff twice.** First pass: the package's own words
   against the diff - is this what was asked, every anchor, nothing more.
   Second pass: quality, worst problem first - correctness, then the seams
   you touched, then style.

## Before you change code

- **Make the baseline run.** Run the checks the package names, or the suite
  that covers the files you will touch, before the first edit ("The baseline
  run, and the same run after", below). A red baseline is reported as a
  finding with what failed; unless fixing it is the task, it is never adopted
  as yours and never "fixed" as a side effect.
- **Write the failing check first.** For a defect or a behavior change, the
  check that fails today and passes after your change comes before the change.
  One per acceptance anchor: write down what fails today and what will pass.
- **Reproduce through the real entry point.** Call the command, the endpoint
  or the function the user reaches, not a helper two layers below it. Do not
  mock the boundary you are verifying; a mock there proves nothing about it.
- **Fix the first place the fact is lost**, not the place where the symptom
  appears. A guard added where the bad value is noticed hides the defect.
- **Leave a regression test at a public seam** - the entry point someone
  would use again - not against a private detail that the next refactor
  deletes.
- **Rank your hypotheses and change one variable at a time.** Write the
  candidates down, test the one a single observation can refute, then the
  next. Two changes at once leave you unable to say which one did it.
- **Multi-step work gets an ordered plan**, each step with its own check. When
  your context was compacted or your turn was cut, re-read the package and
  the plan before continuing; the plan in your head is the one that was lost.

## The baseline run, and the same run after

Whether a check "passes" cannot be judged without knowing what it did before
you touched anything. Nobody measured that for you: you measure it, in the
checkout you work in, so that before and after differ by your change alone.

- **Before the first edit**, run the checks the package's anchors name - an
  anchor's probe is the command, or names the testing decision's check for
  its criterion, which you then run as far as your checkout can - or, when
  none is named, the repository's own checks for the files you will touch.
  Write down the exact command, the revision, the runtime version, anything
  outside your checkout the result depends on (a sibling repository's build
  output: present or absent), the totals, and every failing check by the name
  the runner prints.
- **A red baseline is a finding.** It is not a stop, and beyond what the
  package asks you to fix it is not yours: never "fix" a pre-existing failure
  as a side effect, and never install or build in another repository to make
  one go away. Name its cause when you can see it and go on with the task.
  Report before editing only when the run cannot be made at all, or leaves an
  anchor impossible to check, and neither the package nor the requirement's
  "Decisions the Controller may take" says what to do then. Those decisions
  are the Controller's to apply: a situation they name is one you report and
  work past, not one you settle.
- **After your last commit** (last edit when the package leaves it
  uncommitted), run the same commands the same way on the finished tree.
- **Compare by name, never by count.** Equal counts can hide one check fixed
  and another broken. Sort the failing checks into newly failing (after, not
  before), fixed (before, not after) and still failing. A check that changes
  between two runs of the same tree is flaky: run it once more and say so.

In the report this goes into `verification`: one entry per run and one for the
comparison, as plain lines, never pasted output. No leading or trailing
whitespace and no control characters except line feeds inside the text: when
you quote tab-separated output, put spaces for the tabs.

```text
baseline | <command> | <revision> | <runtime; sibling state> | <n> passed, <n> failed | failing: <names>
after | <command> | <revision> | <runtime; sibling state> | <n> passed, <n> failed | failing: <names>
compared | newly failing: <names, or none> | fixed: <names, or none> | still failing: <names with cause>
```

Always name the newly failing and the fixed checks in full. Still-failing
checks are named one by one with their cause when making them pass is the
task; when the task is something else and the list is long, counts per file
with a cause per group are enough. Use repository-relative names: a path
under this machine's home or the workspace refuses the whole import.
The anchor that asks about the checks then
carries the comparison in its `observed`, in a sentence or two with the
numbers, and the pre-existing failures you left alone go into `risks`.

The anchor's status follows its own words. "No new failures" is `passed` when
nothing is newly failing, however red the baseline was, and `failed` when
something is. "Every check failing in the baseline run passes" is `passed`
only when all of them are fixed and nothing is newly failing; one you could
not make pass inside your repository keeps it `failed`, with the cause named,
unless the item itself allows that case. That is a normal report, and what
follows from it is the Controller's decision.

A rework keeps the first round's baseline: repeat only the after run.

## Staying inside the boundary

The boundary paragraph in the package is a hard limit, not advice.

- A file outside the assignment stays untouched even when the fix would be
  easier there. Report it.
- A refactor you did not need in order to do the task is out of bounds, even a
  good one. Report it as an observation.
- Fixing an unrelated defect you happened to notice is out of bounds. Report
  it: what you saw becomes work only through a supplement package, a
  confirmed bug inside the completion definition or an optimization the user
  authorized - never through your diff.
- Deleting or rewriting a test to make your change pass is never in bounds.
  A test that is now wrong is a finding you report, with the reason it is
  wrong.

If the assigned work genuinely cannot be done without leaving the boundary,
stop and report that. Unbounded work is the one failure a reviewer cannot
correct after the fact, because they cannot see what you decided not to say.

## Working inside a worktree

When your delivery assigns a worktree, that checkout is your entire world. Do
not reach into the main checkout or another worktree to read "just one file";
their state is not the state you are working against. Keep your work on the
branch the assignment names, and report the branch and the commit exactly as
they are.

Never rewrite history, never force a branch, never touch another window's
working tree. Leave the branch clean: no work-in-progress or debugging
commits, no commented-out leftovers, and commit messages that say why.

## When the delivery is a rework

A rework delivery carries the Controller's failed checks as its correction
list. Read each one against your diff, not against your memory of what you
did; the Controller read the diff. Answer every check: when you agree, fix it
and say what changed; when you disagree, say so with the evidence - the file,
the output, the line of the package - and leave the code alone on that point.
Treat each check as a defect first: reproduce the failure before you change
anything, and never patch the code so that the hint disappears without the
cause being found. A rework that only makes the complaint go quiet comes back.

## Evidence while you work

You cite evidence at import time by locator and digest, and the locators must
resolve to records that already exist for this Demand. So while you work:

- Keep the actual output of the checks you ran, not your summary of it.
- Note the exact command and the exact revision you ran it at.
- Do not paste an absolute local path or a private handle into anything that
  will end up in the report: a home or workspace path refuses the import,
  and nothing checks the rest for you.

If a check you were expected to run could not run, that is a fact about the
environment worth reporting precisely: what you tried, what it did instead.

## Answering the acceptance anchors

Each anchor is bound to an acceptance-criteria item in the requirement. Answer
every one of them explicitly, with the status its entry in `anchorResults`
takes:

- **`passed`** - you checked it and it holds: give the specific observation
  that shows it. A file name and the behavior you saw beats an adjective.
- **`failed`** - you checked it and it does not hold: say what is missing.
  This is a normal outcome, not a confession.
- **`blocked`** - you tried to check it and something stopped you: say what.
- **`not-run`** - you did not check it: say why.

Do not mark an anchor `passed` because the code now looks like it should
work. The reviewer is going to check, and a claim that does not survive that
check costs far more than an honest `not-run`.

## Writing the report

Write it for someone who did not watch you work and will read your diff:

- **Outcome** in one line.
- **What changed and why** - the diagnosis, then the change, then why this
  change and not the larger one you considered.
- **Branch and commits.** The result's `commits` lists every commit of this
  task's work that is in the landing, not the tip alone; a rework's result
  lists the earlier rounds' commits with its own.
- **Per-anchor answers** with observations.
- **The baseline and after runs** and their comparison, in `verification`.
- **Evidence locators.**
- **What you did not do** - the boundary you respected, the adjacent problems
  you saw, the cleanups you left alone.
- **Residual risk** in one paragraph: what could still be wrong, what you could
  not verify, what would fail first if you are mistaken.

The last two sections are the ones a reviewer values most and the ones an
agent is most tempted to leave out. A report with no uncertainty in it reads
as a report that did not look.

## Things that look like progress and are not

- Broadening a change until the check passes for a reason you cannot name.
- Adding a special case for the exact input the check uses.
- Silencing a warning, a type error or a failing check rather than resolving
  it.
- Declaring success from a partial run.
- Re-running a flaky check until it is green and reporting only the green run.
