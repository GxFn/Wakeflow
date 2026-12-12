# Managed evidence

Read this before you call `wakeflow_record_evidence`. It is Controller depth;
the boundaries are in `SKILL.md`.

## Why evidence is a record and not a paste

A claim inside a conversation cannot be re-checked later. A managed evidence
record can: it is immutable, its identity derives from its content, and a
result that cites it is checked against its digest at import time. That is what
makes "the tests passed" reviewable six weeks later instead of merely
remembered.

So the rule for the whole flow is: anything a decision will rest on gets
recorded before the decision, not described after it.

## What can become evidence

Four sources, and nothing else:

- A file or a directory tree under a root the config already knows about - a
  product repository, a support surface (Design/Test), or a worktree pod's
  registered checkout.
- One host hook observation record, projected without its session handle.
- An https link.
- A commit reference.

Each record also carries a kind from a closed vocabulary. The kind is what a
later result may cite it as: citing a document record as though it were test
output is refused, and that refusal is the point - it stops a plausible
sentence from standing in for a run that never happened.

The kind must fit the source: a file or tree is `test-output`, `diff` or
`document`; a hook observation is `hook-observation`, or `transcript` when
that record carries a transcript; a link is `link`; a commit is `commit`. Any
other pairing is refused as `kind-source-mismatch` - change the kind, not the
source.

## Commits are observed, and reported ones are recorded for you

A commit record is not a pointer you vouch for. Wakeflow reads the commit in
the configured repository, read-only, and stores what it saw: tree, parents,
changed paths, and the digest and size of the patch. When Git cannot
answer, the record holds the reference alone. A commit the repository
does not hold blocks the preview as `commit-unknown`; an object that is not a
commit, as `commit-not-a-commit`.

When an implementation result reports commits, the import records each one
this way, so the evidence exists before the callback wakes you. The review
unit lists them under `reportedCommits`: `verified: true` with an `evidenceId`
means Wakeflow observed that commit - cite that id in `anchorEvidence`, and do
not export the diff to a file to record it. `verified: false` means Wakeflow
could not observe or record it (the checkout is not where the config says,
git is unavailable, the privacy scan blocked the record, or the report named
more than eight commits): check that commit yourself and record it with
`wakeflow_record_evidence`.

The record holds the paths and the patch digest, not the patch text. Reading
the change is still yours to do, in the repository, at that commit.

## The procedure

Before the preview, put the file where it stays: your own check outputs and
probes go under the Test surface at `controller-checks/<demandId>/`, one file
per check, saved as they were printed (a `diff` record is for material git
does not hold; a committed change is its commit record). The record copies the
file at apply and is re-read from that copy; keep the source in place until
then, and where you can find it again.

1. Record with one `apply` call and no `planDigest`: Wakeflow derives the
   plan and records it, or reports that this exact content is already
   recorded.
2. A blocked plan writes nothing and comes back as the preview. Read what it
   says about privacy and about opaque members before you decide anything,
   then call `apply` again with the content review you chose.
3. A `preview` call alone still derives the plan without writing - use it
   when you want to look first. An `apply` that carries that preview's
   `planDigest` is refused if the plan changed in between.
4. If an apply is interrupted, finish it with recover. A record and a recover
   never run at the same time: an `evidence-lock` conflict with
   `retryable: true` means another window's record is still running - wait and
   call again, do not recover it.

Because identity derives from the source and its content, recording the same
source unchanged twice is not a duplicate: the second call reports it
as already recorded and returns the
same record. Re-recording is therefore a safe thing to do when you are unsure,
and a cheap way to confirm a file has not changed since you looked.

Every record's `recordedBy` names the workspace's main Controller window and
the config digest under which Wakeflow admitted it - the recording authority,
not the window that captured the source. A test window's own step outputs
show that window too, and so do the records of a pod's Demand; which window
captured what is said by the report that cites them, not by the record.

## Privacy, and the one thing you may confirm

The scan runs on every record, it looks for credentials only, and the two
outcomes are not symmetric:

- A credential finding always blocks. There is no confirmation that lets it
  through, and there is no version of the situation where the right move is to
  strip the string and retry without telling the user what was in their file.
- An opaque member - a binary or a file with control characters - is blocked
  until you confirm it explicitly. That confirmation is a decision you are
  making on the user's behalf about what leaves their machine, so make it
  deliberately: look at what the preview listed, and confirm only the members
  you actually understand.

Paths and identifiers are not findings. A local path or a request id in a test
log records as it is; whether a file holding someone's private handle belongs
in the ledger at all is your judgment, made when you look at the preview.

Never confirm a tree you have not looked at because the preview was long.

## Choosing what to record

Record the artifact that would let a reviewer reach your conclusion
independently:

- The command output that shows the run, not a summary of it.
- The file whose content is in question, at the revision in question.
- The hook observation that proves a window did what it was said to have done.
- The commit that carries the change - already recorded when the result
  reported it.

Do not record an entire repository tree because it is easier than choosing.
Large opaque trees push the confirmation decision onto you for members you
cannot inspect, and they make the archive worse, not stronger.

Do not record a report as evidence for itself. A target's own report is already
the result; citing it back as evidence of its own truth proves nothing.

## How evidence is used downstream

A target cites evidence by locator and digest inside its report: a recorded
file is `artifacts/managed-evidence/<evidenceId>/payload/content` with the
`sha256:` digest of that file's bytes (a recorded directory: `payload/<path
inside it>`). When you hand a target evidence to cite, hand it the pairs
`wakeflow_record_evidence` returned in `publication.evidenceRefs`; when
`evidenceRefsTruncated` is true, a file past the first 32 is cited the same
way, with the `sha256:` digest of its bytes. At import, Wakeflow resolves
each locator inside this Demand's records and checks the digest; an
unresolved locator or a mismatched digest refuses the import. A test
step's observation is bound to its evidence the same way. Who records differs:
an implementation target never records evidence - it imports `needs-review`,
Wakeflow records the commits it reported and you record what else you ran
yourself and the decision rests on; the baseline and after runs in its report
are its reported observation, weighed as `references/review-and-completion.md`
says, not something to record - while a test window records its own step
outputs as `test-output` before it imports, because nobody else observed its
run. Your independent checks on a test result are still yours to run.

At completion, the evidence integrity gate reads these records again. Evidence
that was recorded carelessly becomes a blocker at the least convenient moment,
which is a good reason to record it carefully at the convenient one.
