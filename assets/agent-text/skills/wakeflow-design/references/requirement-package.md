# Writing a requirement package

Read this before you write the first section. It is Design depth; the
boundaries are in `SKILL.md`.

## The package is the whole handoff

A requirement package is two documents plus optional text attachments:
`requirement.md` says what must become true, `landing.md` says what is
already true in the code and how the change lands. Once published, the record
is immutable. A correction is a new package.

Everything an implementer will ever learn from you is in here. Anything you
only said in the conversation is lost.

## Before you write

The conversation is where the requirement becomes concrete; the package only
records the result. While it is still fuzzy:

- Repair an activity goal ("improve it", "continue") into an observable
  outcome with an actor: who does what, and what they see afterwards.
- Establish read-only facts from the code before asking the user for them.
  Ask only questions whose answer changes the goal, the scope, the acceptance
  criteria or the testing decision - one consequential question at a time,
  with your recommended answer and its trade-off.
- When a repository you are writing criteria for has a `REVIEW.md` at its
  root, read it: it is the user's note on what counts as a failure there and
  which checks are unreliable, and a criterion that contradicts it will be
  argued at review instead of settled here.
- Keep verified facts, your recommendations, the user's decisions and open
  questions apart. A recommendation the user has not confirmed is not scope.
- Probe a vague term with a concrete scenario ("when X happens, what does
  the user see?") rather than asking for a definition. Write down every place
  where the code and the documentation contradict each other. A decision the
  user has not answered, and that would make the implementer guess, means the
  package is not ready - say which decision, not "needs clarification".
- When the change can land in more than one way, offer two to four real
  alternatives compared on the same dimensions, recommend one, and say which
  evidence would overturn the recommendation. An interface, a mock or an
  adapter on its own is not an alternative.

## Sections

Headings are matched by name, in either language, so write natural headings.
Each demand type requires a different set, and a missing section is reported by
preview before the user ever sees the package.

**requirement** - a new capability:

- `requirement.md`: goal, completion definition, non-goals, acceptance
  criteria, user confirmation.
- `landing.md`: code facts, landing plan, testing decision.

**bug** - something is wrong:

- `requirement.md`: reproduction, scope, non-goals, acceptance criteria
  (required before publication), user confirmation.
- `landing.md`: code facts, fix plan, testing decision.

**supplement** - an addition to work already done:

- `requirement.md`: requirement delta, completion definition, acceptance
  criteria (required before publication), user
  confirmation.
- `landing.md`: code facts, landing plan, testing decision.
- `supplements` (required): the `requirementId` of the requirement it adds to -
  the package the original Demand was claimed from - a requirement or a bug,
  never another supplement or a research package.
  Find it with `wakeflow_inspect_board`. The supplement does not become a
  Demand of its own: once that requirement's Demand is completed, the
  Controller continues it with this package (while its pod is open; otherwise
  withdraw the supplement and publish it on its own), and its acceptance criteria join
  the original ones. Write only the delta, and number its criteria from the
  top - they are the supplement's own `ac-1`, `ac-2`. The testing decision's
  mode must be the parent's (`supplements-testing-mode:<mode>` otherwise); a
  change of testing mode is a new requirement, not a supplement.

**research** - a question to answer, not code to ship:

- `requirement.md`: research question, boundaries, user confirmation.
- `landing.md`: known facts, method.

Two sections are optional in every type and required in none, both in
`requirement.md` (below): "Decisions the Controller may take" and "Defaults
and assumptions". A package without them is complete; nothing checks for
them.

## What each section has to carry

**Goal, requirement delta, research question or reproduction.** The single
thing this package exists for, in the user's terms. For a bug, reproduction
means the exact steps and the observed wrong behavior, not a theory about the
cause.

**Completion definition.** What is observably true when this is done. Write
it so that someone who did not read the discussion can check it, including
the failure paths (what happens when the input is wrong or the dependency is
down) and how the user will verify it themselves.

**Non-goals.** What this package deliberately does not do. This is what
prevents a target from widening the change, so name the adjacent work that
someone would otherwise be tempted to include.

**Scope / boundaries.** Which repositories, which areas, which are untouched.

**Acceptance criteria.** A non-empty numbered or bulleted list of independently
checkable items. Requirement, bug and supplement packages are rejected before
publication when this list is absent or empty; prose and tables do not create
referenceable items. Only top-level items count: a line starting (after at most
three spaces) with `-`, `*`, `+`, `1.` or `1)` and a space. A bullet under an
item is part of that item only when indented to the item's content column - at
least three spaces under `1. `, two under `- ` - while one indented less is a
criterion of its own; an indented line that is not a bullet joins the item at
any indent. The ids `ac-1`, `ac-2`, … follow the top-level order, not the
numbers you write. The confirmation summary shows the section as that parsed
list, so what the user confirms is exactly what the Controller will reference.
These are load-bearing: the Controller binds each task's acceptance anchors to
these items by their position, and a target's report answers them one by one.
So each item must be:

- observable - a behavior, an output, a state, not an intention;
- singular - one item, one check;
- stable - it will still mean the same thing after the code changes;
- stated without naming an implementation, unless the implementation is the
  requirement.

Do not write an item you have no way to check. Write the question for the user
instead.

**Criteria about checks.** A repository's tests, type check, lint and build
have a state before anyone changes anything, and you have not run them: you
are read-only and run no build. So an item never says that a check "passes" on
your word, and never "all checks pass" for a repository nobody measured. Write
one item per repository and check, with the command exactly as the repository
declares it, in one of two forms.

*No new failures* - the work is something else and the checks must stay as
good as they were:

```text
In `<repository>`, `<command>` reports no new failures: every check failing
after the change was already failing in the baseline run - the same command
on the unchanged checkout, before the first edit. The report names the
failing checks of both runs.
```

*The red set is the work* - the requirement is to make failing checks pass:

```text
In `<repository>`, every check failing in the baseline run of `<command>` -
the same command on the unchanged checkout, before the first edit - passes
after the change, and none that passed fails. The report names every check
fixed, every check still failing with its cause, and every check newly
failing.
```

In the second form a check left failing means the item is not met. When the
user already accepts that some may stay red - a check that cannot pass without
a change in another repository - say so in the item, or delegate it in the
decisions section below; when they want only part of the red set fixed, name
that part.

After either form, say what is known about the baseline:

- nobody ran it: "Baseline: not measured.";
- known from the user's notes, a CI run or an earlier archive: "Baseline: 6
  failing as of `<date>`, from `<source>`", with the names or the attachment
  that lists them and whether they are in scope.

The target measures in any case; when its baseline run differs from what you
wrote, its run stands and its report says so. Written this way an item needs
no ruling later: whatever the baseline turns out to be, the item still says
what counts as met.

**Decisions the Controller may take** (optional). The situations the user lets
the Controller settle without stopping to ask, as a numbered list - the
situation, then the decision:

```markdown
## Decisions the Controller may take
1. A check fails only because a sibling repository's build output is absent:
   listed with its cause; it does not hold up acceptance.
2. A check gives different results on two runs of the same tree: listed as
   flaky, not blocking.
3. The landing plan leaves the order of two repositories open: the Controller
   chooses it.
```

These three are examples, not defaults. Preview shows the section in the
summary as `cd-1`, `cd-2`, ... in the order you wrote them, and the Controller
names the item whenever it decides under it. You may propose items as
recommendations; they count only because the user confirms the summary that
shows them, so write only what was agreed. Leave the heading out when nothing
is delegated - then the Controller asks. It is no place for scope, for a
criterion, or for anything that widens what a target may change.

**Defaults and assumptions** (optional). What you decided or assumed that the
user did not say: a default you picked where they left a choice open, the
reading you took of an ambiguous sentence, a fact you rely on and could not
check. The user confirms one page, and this section is where that page shows
them the forks you took on their behalf. One numbered item each, with the
alternative you did not take or the way to verify it; when a default follows
a standing rule in the workspace `{{instructionFile}}`, cite that rule:

```markdown
## Defaults and assumptions
1. Dates are shown in the viewer's time zone. Alternative: UTC everywhere.
2. The export is assumed to fit one response. To verify: export the largest
   account in the test environment.
3. New modules use named exports: the workspace {{instructionFile}} says so
   under "Conventions".
```

These are examples, not a template: list only what you actually settled.
Preview shows the section in the summary as `da-1`, `da-2`, ... so the user
can say which item is wrong; nothing else refers to those ids. A package
without the section shows Wakeflow's own line "None listed." in its place
(in the workspace language), and the user confirms that line too - so write
the section whenever you settled something. It is no place for a
requirement: what must become true belongs in the goal, the scope or the
criteria, and a choice that would change one of those is still a question to
ask ("Before you write"), not a default to list.

**User confirmation.** Who confirmed what, and when. This section exists
because publishing without the user's confirmation is the failure the flow is
built to prevent.

**Code facts.** What you verified by reading the product repositories: files,
symbols, current behavior, and the places the change touches. Every claim here
must come from a file you actually opened. This is the section that makes the
difference between a requirement an implementer can act on and one they have
to re-investigate from scratch.

**Landing plan or fix plan.** Where the change lands and what it affects.
Enough for the Controller to split it into tasks; not a line-by-line design.

**Testing decision.** The mode - `controller-only` or `real-environment`
(`not-applicable` is the research package's mode and no other type's) - and
how each criterion is checked. Recommend
`real-environment` when the change has runtime behavior or behavior across
repositories. The Controller writes the test contract from this section, so
vagueness here becomes an untestable contract later. With real-environment
testing that contract must cover every acceptance criterion with one step, so
write only criteria the test window can check and never promise that the
Controller will check one outside the contract. Whatever the mode, name each
repository's check commands here with the file that declares them, what a
check needs that its own checkout cannot give - a sibling repository's install
or build output, a service - and who provides it, and which repositories must
never be worked on at the same time (two that install into the same sibling).
The Controller orders the work from this, and a target never builds a sibling
to get it.

*One check per criterion.* Give every acceptance criterion one check, as a
top-level item of this section that starts with the criterion's `ac-N`: what
is observed, how (the command or the action, taken from the code facts you
read) and against what (an expected value, a baseline run, a threshold).
Write the checks here and never under the criterion: a line indented under a
criterion becomes part of that criterion's text (a bullet from the content
column on - three spaces under `1. `, two under `- `; indented less it is a
criterion of its own), which the user confirms and nobody may change
afterwards. Who runs a check follows from the mode: the
Controller hands it to the target as the anchor's probe, and the target runs
what its checkout can run before its first edit and after its last commit;
under `real-environment` Test also runs it in the environment, as a step of
the contract. A criterion stays free of the implementation; its check may name
commands and files. A supplement numbers its criteria from `ac-1` again and
writes their checks in its own testing decision.

```text
## Testing decision
real-environment; the staging environment, seed data reset before each attempt.
- ac-1: run the export on the seed data and compare row count and checksum;
  against: the same command before the change, run by the target before its
  first edit.
- ac-2: open the export page as a viewer; the download button is absent.
```

*Measured checks.* For a criterion with a number in it - a time, a size, a
count - the check states, before anything is run, what is measured and how,
how many runs are taken and how the verdict is read from them (for example
"the median of five runs against 200 ms"), and what the threshold is relative
to: an absolute value, or the code before the change. With `controller-only`
testing, the code before the change is the target's own measurement in the
same session before its first edit. With real-environment testing, a check
whose threshold is relative to the code before the change names the measured
check below, and its base is Test's own runs of the code before the change,
alternating with the landing's; the target's measurements before and after
its edits are background, not the base. A miss is a miss: it is not washed
out by running again until a run passes.

*Verification forms* (real-environment). Test can run a check under one of
two forms its skill carries: the differential check, which runs the same
inputs through the code before the change and through the landing and sets
every difference left against the ones the check allows, and the measured
check, which takes a number over fixed runs, alternating the two sides when
the rule is relative. The differential check and a relative measured check
run both sides in Test's own clones of the repositories, at commits Test
takes from the implementation results - do not write them; an absolute
measured check runs where the check says. The form says how to observe; the
check keeps the rule. To use one, name it in the check and write what it
needs:

- the differential check: the inputs (a list, a text attachment of this
  package, or a generator with its seed and count), how one input runs
  (command, directory, environment variables, time zone, locale), each
  normalisation rule with the noise it erases, and the allowed differences,
  each with its `ac-N`, marking those that are required - "none" is an
  answer for the last two;
- the measured check: the metric and its unit, the command, the warm-up and
  measured runs per side, the statistic, the spread limit beyond which the
  runs do not decide, and the rule - absolute, or relative to the code
  before the change;
- for either: whether Test may install dependencies in its own clones and use
  the network, and, when both sides use one real environment, what is reset
  between them and between runs.

The summary the user confirms shows this section but not attachments, so a
check that relies on one says what it holds and how many entries. A
repository's own verification entry is a pointer in the check -
`<repository>: <directory>` - which Test reads at the code before the change.

*The environment* (real-environment). Write what Test needs to run the steps
without guessing: where the steps run, and whether the dependencies are
installed there and who installs them - a contract that forbids installing in
a checkout that has none cannot run; how data is prepared, and what is reset
between attempts and how, so a second attempt does not test what the first
one left behind; what else uses the same checkout or resource while the steps
run, and which resources are exclusive; where each configuration value comes
from and which operations are allowed; and about how long each step takes.
Write each check so Test can follow it as given / when / then. When the Test
surface - the entry of `topology.supportSurfaces` in `wakeflow.config.json`
whose `capability` is `test`, its `path` relative to the workspace root -
holds `harnesses/inventory.md`, read it first and name a harness it lists that
fits a check.

*Limits.* A real-environment package holds at most 20 acceptance criteria:
its test contract carries exactly one step per criterion and at most 20
steps, so preview blocks a larger one
(`real-environment-criteria-exceeded:<count>:20`) and it cannot be confirmed.
Split the result into a chain of packages, or choose `controller-only`. A
supplement's criteria join its Demand's: when they would take the Demand past
20, the continuation that attaches the supplement is refused with the same
reason, and preview cannot see that total. So before you write a supplement
for a real-environment Demand, count the criteria of the requirement it
supplements and of the supplements already attached; when the sum would pass
20, publish that work as a requirement of its own, parked until the Demand
completes. When the result the user wants is larger than one package, stage
it as a chain: the package for now, and the later ones published parked with
their triggers ("Parking" in `SKILL.md`), each with its own completion
definition and checks. How large the result is, the user decides; do not
enlarge a requirement on your own.

**Correcting after an escalation.** A package that answers an escalation
states the observed effect and the expected effect side by side, and what in
the original package led to the difference.

**Known facts and method** (research only). What is already established, and
how the question will be answered.

## The summary and its confirmation

Preview returns a one-page summary drawn from the goal-level sections, the
completion definition, the non-goals, the scope, the acceptance criteria as
parsed, the decisions the Controller may take when the package has that
section, the defaults and assumptions or the line that none are listed, and
the testing decision. That summary is what the user confirms. If your draft
has one of the two optional sections and the summary does not show its items,
the heading was not recognized: use the heading above.

Give it to them verbatim. Do not paraphrase it into something more agreeable,
and do not answer on their behalf because the intent seems obvious. If the
summary reads wrong to you, the package is wrong - fix the draft and preview
again.

Each section of the summary holds at most 12,000 code points, and the whole
summary at most 24,000. A longer section is cut and ends with "…"
(`summary-section-truncated:<path>#<anchor>`), and a longer whole is
`summary-total-exceeded`: either one blocks the preview, which then returns
no `planDigest`, so nothing can be confirmed or published until you shorten
the package or split it.

## Privacy

The scan refuses credentials outright. A path under this machine's home or the
workspace is refused as a private value in a request field such as the title
(`privacy-violation`), and at the output boundary when it sits in a section the
summary shows (`output-boundary`); in any other section it is recorded as
written. None of them belongs in a package that other windows read and the
ledger keeps forever: refer to a file by its repository-relative path; refer to
a service by its name, not by a token.

## Skeletons

Start from these when the drafts directory is empty. The headings are the
ones preview recognizes; the prompts under them are what to replace. For a
`bug`, `supplement` or `research` package swap in the headings its section
list names above (`Reproduction`, `Scope`, `Fix plan`; `Requirement delta`;
`Research question`, `Boundaries`, `Known facts`, `Method`). Keep the
`Acceptance criteria` heading for every type except `research`: planning cites
its `ac-N` items, and a package without them cannot be planned.

`requirement.md`:

```markdown
# <Title>

## Goal
What changes for whom, in the user's terms. One paragraph.

## Completion definition
What is observably true when this is done.

## Non-goals
- The adjacent work this package deliberately leaves alone.

## Acceptance criteria
1. One observable, singular, stable check.
2. In <repository>, <command> reports no new failures against the baseline
   run. Baseline: not measured.

## User confirmation
Who confirmed which summary, and when.
```

Add `## Decisions the Controller may take` only when the user delegated
something, and `## Defaults and assumptions` whenever you settled something
they did not say; the skeleton leaves both out on purpose.

`landing.md`:

```markdown
# <Title> - landing

## Code facts
- `path/in/repository`: what it does today (from the file you opened).

## Landing plan
Which repository and area the change lands in, and what it touches.

## Testing decision
controller-only | real-environment - for a real environment
also where the steps run, who installs what, what is reset and how, what is
shared.
- ac-1: what is observed, how, and against what.
```

## Before you preview

- Every factual claim traced to a file you opened.
- Every acceptance criterion checkable by someone else, with its check in the
  testing decision under its `ac-N`; a measured one with its runs and its
  verdict rule.
- A real-environment package: at most 20 criteria (a supplement together with
  its Demand's), and the environment written down.
- No item says a check passes on your word: one of the two forms, and the
  baseline with its source or "not measured".
- Every item under "Decisions the Controller may take" agreed by the user.
- Everything you settled that the user did not say listed under "Defaults and
  assumptions", each with its alternative or its check.
- Non-goals written down, not assumed.
- No absolute local path, no credential, no private handle.
- The demand type's required sections all present, with real content under
  each - an empty heading is a missing section with extra steps.
