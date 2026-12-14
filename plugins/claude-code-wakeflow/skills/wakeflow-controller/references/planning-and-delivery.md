# Planning and delivery

Read this when you reach step 6, 7 or 8, and its section on parked results
when step 11 sends you here. It is Controller depth; the boundaries are in
`SKILL.md`.

## Step 6 - Writing a task package

A task package is an immutable contract between you and one target window. It
is appended, never edited: a changed mind is a new package with declared
lineage, not a correction.

`wakeflow_plan_target_task` appends one package. What you write:

- **Assignment** - which repository and which work type.
- **Goal** - one paragraph a target can restate in a sentence. Several pieces
  of work in one repository still make one goal: say what they add up to.
- **Boundary** - what is explicitly out of scope. This is the most valuable
  paragraph you write, because it is what stops a target from "improving"
  code no one reviewed.
- **Completion expectation** - what must be true and observable when the work
  is done: the end state (content, files touched, branch), never a commit
  count. The package cannot be edited and targets never rewrite history, so a
  rework lands as one more commit on top and "exactly one commit" turns false.
- **Acceptance anchors** - each one bound to an acceptance-criteria item that
  exists in the requirement package. An invented anchor is refused; that
  refusal is protecting the trace from requirement to result. For an item
  about checks the anchor's probe is the exact command and its expected is
  the item's own form - no new failures against the target's baseline run, or
  the baseline's failing checks fixed ("Baseline runs" below). When the
  testing decision lists a check under the item's `ac-N`, the probe cites it
  ("the testing decision's check for ac-3", naming the package for a
  supplement's criterion) instead of copying it.
- **Required evidence kinds** - optional, and every kind you name is a
  completion gate you must then satisfy with a record; the kinds of a package
  that was replaced, or of a closed test generation, stop counting. For
  committed work leave it out or name `commit` alone: the import records each
  reported commit it can observe (up to eight) with its changed paths. Name `diff`, `test-output` or
  `document` only when a criterion cannot be shown by the commit.

Size the package to the task and state each fact once. The target reads the
requirement documents you select as authority, so do not copy their sentences
into the goal, the expectation and the anchor again; a one-file change needs a
few lines. Context you add is what you verified and the target cannot see.

What Wakeflow derives and you must not restate: the window, the environment,
the baselines (the accepted implementation results a test package is tested
against - not the baseline runs below). What you must state when it is true:
an environment prerequisite the checkout cannot satisfy alone - a sibling
repository's build output, a service, a credential - and who provides it; a
product window must not build or change another repository to get it.

Lineage rules that decide which call you make:

- First package for a repository in this Demand: no lineage.
- After an escalation whose recorded answer changes what the target must do: a
  replacement package. The old target and package become superseded. Only a target with nothing in
  flight can be replaced - planned, rework-requested, escalated, review-blocked,
  or rejected before send with its outcome recorded. A prepared delivery that
  was never sent is recorded as `failed-before-send` first, so the window's
  work claim is released before the replacement is planned.
- Follow-up work on a repository whose target was accepted: a continuation
  package - later in the same Demand, or on a finished Demand reached through
  `wakeflow_continue_demand` first (`lineage-continuation-required` names the
  target to continue).
- Re-testing after remediation, or after the user chose to replace the test
  contract: a retest package. After a replacement, steps that keep a valid
  pass are not run again: the first prompt says "run only" for the others.

One active lineage per repository. A second unfinished target in the same
repository is refused - finish or supersede the first.

So everything a requirement asks of one repository goes into one package, not
one package per piece: name each piece of work as its own in-scope line, give
every acceptance criterion its own anchor, and leave the order to the target -
it answers anchor by anchor and you review once. Split only where the rules
split: a second repository is a second target; inside one repository, plan a
continuation after the accept only when the later work depends on what your
review of the earlier work finds.

A planning step whose `uncovered` lists criteria (in `wakeflow_status`) means
no live implementation package anchors them yet. Plan them when `next` names
that step; while a target is still open, plan only a criterion that belongs
to another repository, as that repository's target. One that needs no change
still gets its own anchor whose probe shows it holds. A
`dependency-superseded` blocker names a package that depends on a replaced
target: replace that package.

A test package additionally carries the frozen test contract: the approved
steps bound to acceptance-criteria items, the allowed skills, the setup, the
attempt budget and the stop conditions. Freeze it deliberately, because the
test window is not allowed to revise it. The contract must carry exactly one
step for every acceptance criterion - put every check a criterion needs into
its one step; a second step on the same criterion is refused as `task-package`
with the step's place in `path`, a criterion without a step as
`test-contract-uncovered:<item>` (a supplement's criterion shows only
`test-contract-uncovered`: compare the steps with its package's list), and
`step-item-unknown` names the real count as `acceptance-items:<n>` (a
supplement's as `acceptance-items:<requirementId>:<n>`) -
because a Demand gets one test contract per generation and completion requires
that contract to cover the whole list.

Write the steps from the testing decisions the user confirmed: each step is
the check its criterion has under the same `ac-N` in the testing decision of
the criterion's own package - the requirement's landing document, or for a
supplement's criterion (`<requirementId>/ac-N`) that supplement's landing
document, which you then select in `selectedAuthorityMemberRefs` beside the
requirement's so Test's reading order lists both. Say so in its `given`
("the testing decision's check for ac-3: ...", naming the package for a
supplement's criterion), and a measured check keeps its number of runs and
its verdict rule. Carry the environment the testing decision describes into
the contract: `setupPolicy: fresh-per-attempt` when each attempt starts from a
reset, and who installs what and what shares the checkout into the steps'
`given` or the `confirmedContext`. A check compared against the code
before the change needs that side in the package: put the target's run before
its first edit, as its report gives it, into the `confirmedContext`. Where a
step must depart from its confirmed check - a command the environment needs,
a detail the check left open - write the step as it has to be and put each
departure with its reason into the `confirmedContext`. Test compares the
contract with the testing decision and lists every departure it finds in its
report's `risks`.

A check that names a verification form - the Test skill's differential check
or measured check - keeps it in its step. Say in the step's `when` which form
it runs under, with the path of the form's reference
(`skills/wakeflow-test/references/differential-check.md` or
`skills/wakeflow-test/references/measured-check.md`), and carry the check's
rule into `then` unchanged: the differences it allows and requires, or the
metric, runs, statistic, spread limit and threshold. The form holds no rule
of its own, and it is not a skill: it never goes into `allowedSkills`. For a
differential step, and for a measured one whose rule is relative to the code
before the change, Test runs that code itself, in its own clones, so the
target's run before its first edit is background. For every step under a
form, give in a `confirmedContext` entry after the first, for each
repository, every commit of the work under test - the accepted implementation
results the package is tested against list them; when a reworked target's
last result leaves its earlier rounds out, add them from the earlier result -
and, for each target whose result states it, the revision its baseline run
was taken at, which Test checks the base against. Such a step needs committed
work: when a testing decision names a form, plan the implementation packages
with `commitExpectation` `commit`, and when an accepted result left its work
uncommitted all the same, plan a continuation package that commits it before
the test target.

Planning refuses a test package whose prompt could pass the delivery limit,
as `delivery-prompt-capacity` with the measured length and the limit in
`details.blocker`. Shorten the wording, not the rule: a step cites the
confirmed check that holds a long input or difference list instead of
copying it, and long context goes into `confirmedContext` entries after the
first - the prompt prints only the first, and Test reads the others in the
package. When it is still too long, tell the user.

Writing a test step: one question with a named object boundary, checked at
the lowest layer that can prove that criterion, with an observable signal and
a stated meaning for pass and for fail. "Run the suite" is not a step. A
flaky step is degraded evidence, never a pass. An exclusive environment is a
serial resource across pods: say so in the setup so two Demands do not race
for it.

A landing that is only a connection, an empty API, a mock or a consumer
nobody wired is not complete: rework it and name the missing consumer. What a
target discovered on the way becomes work only through a supplement package,
a confirmed bug inside the completion definition or an optimization the user
authorized - never through its diff, and never through a task you add to make
the discovery go away.

When the requirement package asks for user review of the task plan, show the
plan to the user and get their answer before applying. That is the flow's
second confirmation point.

## Baseline runs

Nobody can judge "the checks pass" without knowing what they did before the
change, and Design ran nothing. The one party that can compare like with like
measures it: each target makes a baseline run in its own checkout before its
first edit and runs the same commands after its last commit (the target skill
has the procedure). You do not measure it for them, and you never plan a task
whose only purpose is to measure - an accepted target counts its anchors as
covered. What is yours at planning:

- Let the requirement speak for the checks. The package's `sectionAnchors`
  are the requirement sections the prompt tells the target to read: name the
  testing decision there (`testing-decision`: the commands, what is known of
  each baseline) and put the command into the anchor's probe, or the citation
  of the testing decision's check when it lists one. "Not measured"
  stays "not measured": never turn it into a fact, and never write "all pass"
  into an anchor on nobody's measurement.
- When the requirement has a "Decisions the Controller may take" section,
  name it there too (`controller-decisions`), so the target knows which
  situations are already settled and reports them instead of stopping.
- Turn what the landing document says about repositories that must not be
  worked on at the same time, or that need a sibling's install or build
  output, into order (`dependsOn`) and into the prerequisite sentence above.
  A check that fails because a sibling's output is absent is reported with
  that cause, before and after; when the requirement wants it green, the
  sibling's own target produces the output first.
- Deliver together everything the order allows, so each baseline is known
  early.

## Parked results and questions for the user

A question from one target does not stop the others. When a result raises
something only the user can settle - a baseline run that could not be made, a
failure neither the criteria nor the decisions section covers - park that
result (`blocked`), keep the remaining targets moving, and ask the user once,
when their answers are what the rest of the work waits for: every open
question in one message, each with its options and your recommendation.
While an escalation waits, only the escalated target's line stops: its own
deliveries are refused, a target depending on it by `dependency-pending`;
planning one that replaces or depends on it, planning a test target,
completing, and re-deciding the target whose escalation waits are refused
(`awaiting-decision`), and so is a second escalation until the first is
answered (`decision-rejected`). The other targets go on, deliveries and
re-decisions included: escalate what only that target waits on.
(Parked here means a `blocked` result. A requirement package parked on the
board with a trigger is Design's, and another thing.) While a parked result
waits and another target can move, `next` names the one that can move.

A parked decision records what it waits for in `waitingOn`, which only
`blocked` carries:

- `{ "party": "user", "question": ... }` when the user must answer
  something: the question as you will put it to them, readable without this
  conversation. It goes here, not into `blockingReasons` as prose - those
  still name the fact that blocks. With this party the question is required:
  the published schema lists it as optional, the server refuses its absence.
- `{ "party": "condition" }`, with no question, when the result waits for
  something else: an environment, a sibling target's output.

Wakeflow tells you when to ask. Once every target still open has its result
parked and one of them waits on the user, the decision's `next` and
`wakeflow_status` give the next step to the user, with no tool. When nothing
of yours is left to plan or deliver either, stop there and make the open
questions your report; when they were already asked, say what is waiting and
wait. A session that did not park them reads each question from the parked
result's review unit, at `currentDecision.decision.waitingOn.question`.

The user's reply moves nothing in Wakeflow by itself: it is your cue to
decide each parked result again - inspect its unit, then record the decision
with the resumption the unit gives. The decision that ends a wait on the
user - `accept`, `rework`, `request-another-attempt` - adds `userAnswer` to
the resumption's `condition-cleared` basis: the user's own words, only the
sentence or two that decide the question, at most 1,024 characters. Leave
out whatever is unrelated to the question, and never include a third party's
name, a credential or a path: the answer is archived with the Demand.
Without `userAnswer` that decision is refused
(`resumption-user-answer-missing`): ask if the user has not answered, and
never write an answer for them. Parking again or escalating needs none. A
question that resolved itself without the user is recorded by parking again
with party `condition`, then deciding.

## Step 7 - Preparing a delivery

`wakeflow_prepare_delivery` does the whole preparation in one call: it takes
the window work claim, renders the prompt skeleton around your three
paragraphs, appends the envelope with its fence token, and returns a one-shot
permit.

Your three paragraphs are the only part a target reads first, so write them as
instructions to a competent colleague who has not been in this conversation:
what to achieve, where to focus, what not to touch. When the work must be
committed, say so here: under the host's auto mode a target can be refused an
action its prompt never asked for. Do not ask for raw `git show` or `git log`
output in the report: it carries the author's name and email into the archive,
and the import already records each reported commit. Do not restate the package
- the target reads it - and do not put an absolute local path or a handle in
them, nor a host session id: the prompt is archived with the Demand, and the
target takes the callback's destination from the callback permit its import
returns, not from the prompt (`references/desktop-flow.md`, "The callback").

A target is preparable when it is planned; for an implementation target, when
a rework or a product-defect rework was requested; for a test target, when
another attempt was requested; and for either, when its re-arms are exhausted
and it needs a fresh envelope, which carries the rejected envelope's rework
basis or resends the same test attempt.
When inspect returns `prepare-delivery` after a binding change, follow
the guidance on the earlier conversation in `references/windows-and-pods.md`.
Prepare the target in inspect's `next.subject` with a new key, even if the
old delivery landed, stayed indeterminate or still had re-arms left.

## Quick Demand

A quick Demand runs in your own pod; in another pod's Controller window the
preview names it and its branch (`summary.pod`). Without `summary.pod` there,
Wakeflow could not tell which window called and the plan is for the main pod:
send the user to that pod's Design window instead. For a small change the user asks for directly - one repository, one
implementation task, nothing to test separately - `wakeflow_quick_demand` does
steps 3 to 7 in one confirmed step instead of five turns. Give it the
repository, a short title, the user's request in their words and, when they
said how they will know it is done, one line per criterion in `doneWhen`. A
line about a check ("the tests pass") is written relative, because nobody has
measured that repository: "`<command>` reports no new failures against the
run made on the unchanged checkout before the first edit".

1. `mode: "preview"` writes nothing. It returns the two-document requirement
   package Wakeflow generated from the sentence (`summary.requirement`,
   `summary.landing`), the criteria and any blocker. Show the user the title,
   the goal, the criteria and any `summary.pod` and ask once; this is the
   requirement confirmation, and the only one.
2. `mode: "apply"` with that `planDigest` and `confirmation.confirmedAt` (when
   they confirmed) publishes the package, claims it, plans one implementation
   target and prepares its delivery. `delivery` in the result is the ordinary
   prepare result: send its permit and record the outcome as in step 8.
3. Review the result as usual, then accept with `thenComplete: true`
   (`references/review-and-completion.md`, "One call after an accept").

The limits are structural, not about size: the pod is idle
(`pod-busy:<demandId>` otherwise), the repository has exactly one product
window in it, checking is controller-only and the task must be
committed. Anything else - several repositories, a design question, a test
target - goes to the Design window. A step that refuses stops there
(`stoppedAt`) and leaves ordinary state: a published package to claim, a
claimed Demand to plan, a planned target to prepare. The generated landing
document says plainly that no code fact was verified; the target verifies what
it relies on.

Replaying the same preparation key returns the first permit and the same
fence while the window keeps that binding and conversation (otherwise the
refusal says what to do). That is the correct response to "did my last call go through" - replay,
do not prepare a second delivery.

## Step 8 - The host effect and its evidence

This is the one place where a confident report is most likely to be wrong, so
the rule is blunt: performing the send is not evidence that it landed.

Wakeflow derives the disposition itself:

- **accepted** - the target session produced a `user-prompt-submit` hook
  record whose prompt digest matches the envelope's (`hook-record`) or that carries the permit id while the digest differs (`hook-record-identity`: the prompt arrived, the host altered its text - tell the user; the target works from the task package), or, on Codex only, the
  host's own send call returned success. Nothing else accepts.
- **rejected-before-send** - the send call itself failed without touching the
  session. Only then is the work claim released and only then may the delivery
  be re-armed.
- **indeterminate** - everything else, including a readback that failed. The
  claim is retained; the delivery is not resent on a hunch - it waits for the
  landing evidence or for your explicit resolution (below).

Under the tmux transport on Claude Code the helper's `deliver` output carries
that lookup for you as `landing`: `observed` with the record id means the prompt was submitted in the
bound session and the outcome will be accepted; `pending` means no record
appeared within the wait after a real send - a late hook, or the wrong or a
dead window; record the outcome as the helper reported it and let Wakeflow
decide. Before it pastes, the helper captures the pane and refuses with
`target-not-at-prompt` (a `failed-before-send` attempt whose `observed` is
`menu-cursor`, `input-box-unseen` or `input-not-empty`) when the window shows a
dialog or menu instead of its input box, or that box holds typed text - a draft
on any of its lines; `--force` does not bypass this. Nothing was sent and
nothing is recorded yet: tell the user which window it is and let them answer
the dialog or clear the draft there - never send keys to it yourself - then send
the same permit again. When the host refuses the `deliver` command or cannot
judge it, nothing was sent either: say so and that the delivery is still
prepared, send it again when the user says to continue, and never hand the
user a command to run. Record a refusal and re-arm only when the window cannot be
brought back to its prompt; the helper's `attempt` then goes in unchanged, its
`failure {code, summary}` being the host's own reason in the outcome record.
Readback is only screen text and never proves landing. Every `deliver` output
that has an `attempt` also prints `outcomeFile`: pass that object as `outcome`
to `wakeflow_record_delivery_outcome` in place of `attempt`, `readback` and
`observedAt` - nothing to copy, no time to write. Under desktop sessions
the send is your own `send_message` call: its return value is
`attempt.sendReturn` with `status: "sent"`, your report of the send
(it never accepts on its own), and the desktop helper's `landing` carries the same
lookup before you record it - `landed: true` with the record id and an
`outcomeFile` to pass as `outcome`, or `landed: false`, where you record
`attempt` yourself; `references/desktop-flow.md` has the steps. A session
that holds the message behind a permission prompt is waiting for the user,
not failed.

An indeterminate delivery is not a dead end. When the landing evidence arrives
before the target has imported, call `wakeflow_record_delivery_outcome` again
with a new idempotency key and the same delivery; it will accept then. Once
the target has imported, review its result: the outcome needs no second record.

Resolving an indeterminate delivery whose evidence never comes: a later
`wakeflow_record_delivery_outcome` is refused with `landing-evidence-missing`,
and once the silence window has passed the refusal also lists
`landing-silence-exceeded`. That, or a host that shows the window is dead or is
not the bound session, is the signal to establish where the prompt went before
you act - on Claude Code the helper's landing lookup and `panes` or
`sessions`, on Codex the receiving thread. Then record the outcome again with a new idempotency key and
a `resolution`: `{"disposition": "rejected-before-send", "rationale": ...}`
when the prompt provably never reached the bound session - the claim is
released and `wakeflow_rearm_delivery` issues a fresh permit, which is the one
sanctioned way to send again - or `{"disposition": "accepted", "hookRecordId":
..., "rationale": ...}` when a matching `user-prompt-submit` record exists and
was merely missed. A resolution is your decision and is recorded as such; it is
refused while the delivery is not indeterminate.

`wakeflow_rearm_delivery` (its `deliveryId` is on the route's rearm frontier in `wakeflow_status` with the Demand id - never search Wakeflow's files for it) re-issues the permit for a rejected-before-send
delivery with a fresh claim and fence, at most three times per envelope. After
that, prepare the target again for a new envelope. A window replaced since the permit was issued is the exception: its old envelope cannot be re-armed (`binding-changed`), so prepare the target again at once - `rearm-available` does not block that, and the new prompt names the current binding. Do not probe windows before preparing: a session that is gone refuses the send, nothing was sent, and you restore the window then; a window whose hook records show it running another conversation is refused by prepare itself (`window-session-switched`, the user's to resolve - `references/windows-and-pods.md`), since Wakeflow reads the records for you; the callback's destination is taken at import, not from the prompt. Given the callback delivery
of a result-reported target instead, it re-issues the wake-controller callback
permit against the current Controller binding, with no claim or fence. A
re-armed target permit carries the first generation's prompt byte for byte -
landing is proven by that prompt's digest - so its dispatch record still names
generation 1 and that claim digest; the target imports with it, and Wakeflow
accepts an earlier generation's fence of the same delivery.

Every recorded outcome names its evidence kind (`evidenceKind`, also shown by
`wakeflow_inspect_target_result_review`): `hook-record` is what the host
observed (a `user-prompt-submit` record whose digest matches the permit);
`host-send-return` and `agent-declaration` are your own report of the send,
which Wakeflow stores only as a digest; `controller-resolution` is your
explicit resolution. Treat a self-reported landing as weaker than an observed
one when you weigh a silent window. `wakeflow_prepare_delivery` itself refuses
with `host-asset-<status>` when the published helper's bytes are not the
artifact's (see `hostAssets` in `wakeflow_status`): reconcile first. Right after a plugin update that drift is the update itself - the workspace still holds the previous version's helper - and needs no remark; otherwise tell
the user that something rewrote the file.

Never resend a prompt by hand because a window "looks idle". Duplicate work in
a target window is expensive and invisible until the results disagree. After
a turn was cut between the send and recording its outcome, check the receiving window's landing record before any second send - the tmux helper's `deliver` does it itself and refuses with `already-landed`, printing that landing; under desktop sessions run the helper's `landing` first - and record or report that landing instead of sending again (tmux `--force` is only for a prompt you have established never reached the window).

A delivered window's turn can also be cut by the host itself - on Claude Code
an `API Error` line such as "Connection lost mid-response" - or simply end
without a result, and a stopped turn does not resume on its own. Whether to
push it is not yours to guess: when a landed delivery brings no callback,
inspect that window with a fresh observation
(`references/windows-and-pods.md`). The judgment answers `continue`
(condition `stalled`) only when the landing was observed, no result was
imported, nobody else has prompted that session since, and it has sat idle
for ten minutes; its steps send one short continue phrase and leave the
record that marks the phrase as yours. A continue is not a second delivery -
the task package is already in that session. `wait-for-turn` or `none` means
there is nothing to push - still working, not yet quiet long enough, or a
prompt that was not yours reached that session since the landing: where the
inspect result carries `sinceLanding.outsidePrompts`, it counts those and
cannot say who sent one. Leave it, and when it stays quiet without a result,
ask the user whether they spoke in that window, with the count when you have
one. `ask-user` means
the window waits for the user - a dialog, a menu, typed input, or a permission
or login prompt (that last kind also shows in status as `attention` `needed`) - so tell them which
window and what it asks for; never push text at such a window. After three
pushes it reads `ask-user` (`nudges-exhausted`): tell the user that window
stays idle without a result and let them look at it.

Nothing calls you back when a callback never comes. Where your host gives a
session a tool to schedule one prompt to itself (on Claude Code, `CronCreate`
with `recurring: false` and the minute, hour and day pinned), arm it before
you end a turn that waits on a delivery: about twenty minutes ahead, with a
prompt that names the window and the target to look at. It fires only while
this session is open and idle, and is gone when the session restarts. When
the callback arrives first, remove the pending wake-up (`CronDelete` with
the id it returned) while you review; when it fires first, read
`wakeflow_status`, inspect the window as above and act on the judgment, then
arm it once more if you are still waiting. Arm it only in your own session,
never in a target's - a prompt there counts against its result. On a host
without such a tool the user's next message is what brings you back: say so
when you end the turn.
