# Verifying the findings of the line reviews — shared brief

Fourteen agents each reviewed one line of Wakeflow end to end and wrote findings. Nobody has checked those findings.
Reviewers of this kind produce some findings that are plausible and wrong: a guard two files away prevents the
sequence, a later commit fixed it, the state cannot be reached, the text they quoted is rendered differently for that
host. Your job is to try to REFUTE each finding of the two lines your prompt names, by reading the code yourself.

## Hard rules
- READ-ONLY. Your cwd is the Wakeflow development worktree (branch `dev/1.4.11`). Change no file in the repository; run
  no npm, build or test command (another agent is working in this tree); start no host session; git commands go alone
  on their own line and must not write. Judge against the COMMITTED state at `HEAD` (run `git status --short` once;
  for a file it lists, read `git show HEAD:<path>`).
- Never read, touch or copy anything named the owner's formal workspaces.
- Write only your output file. No local absolute paths, identifiers or personal details in it.

## Inputs
- The line reviews are committed under `docs/reviews/2026-12-03-studies/` (`L01-…md` to `L14-…md`), with the brief
  they followed (`line-review-brief.md`, which also says what Wakeflow is and where things are).
- They were written against a state BEFORE the last fix batch. Read `git --no-pager log --oneline -6` and
  `git --no-pager show --stat HEAD~2` (batch B6: the hook observer now writes an end record for every session; the
  successor rule after a clear changed on the server and in the helper; a few text corrections): a finding may
  already be fixed.
- The register `docs/references/open-items.md` (is the finding already known?), and the 1.4.11 plan
  `docs/reviews/2026-12-02-1.4.11-plan.md` (what this version set out to do).

## What to do, for every finding classed DEFECT, DEAD END or CONTRADICTION in your two lines
1. Restate it in one sentence, with its id in the review.
2. Re-derive it from the code without trusting the review's `path:line`: follow the sequence step by step through
   the real code path, looking specifically for what would stop it (an earlier check, a lock, an idempotency key, a
   route that names the way out, a guidance text on the refusal, a test that already exercises it, a host that never
   produces that input).
3. Give a verdict: **CONFIRMED** (you followed the whole sequence; give the decisive `path:line` and the shortest
   reproduction in words), **REFUTED** (give the code that prevents it), **PARTLY** (true in a narrower form: state
   that form), or **UNCLEAR** (say exactly what would settle it: a named test to write, or a check on a real host).
4. For CONFIRMED and PARTLY add: consequence (data loss / a wrong acceptance / work delivered to the wrong place /
   stuck with no way out but cancel / stuck with a way out nobody is told / a wrong or misleading message / cosmetic);
   how a user would reach it (ordinary use / a specific but plausible sequence / needs a crash or a hand edit / needs
   a misbehaving agent); whether it is already in the register (id) or new; whether it lies in code this version
   changed (`git --no-pager diff --stat main..HEAD -- <path>`) or would be hit by this version's live rounds; the
   smallest correction and its rough size in changed lines.
Do the same, more briefly, for the review's GAP items that claim "no test reaches this" for something whose failure
would be a DEFECT or DEAD END: confirm the absence of the test.
Skip SIMPLIFY and LIVE items, but list the LIVE items verbatim at the end (they feed the live rounds).

## Output
English, at most 220 lines, to the file your prompt names: one table per line (id · verdict · consequence · reach ·
registered? · in this version's code? · fix size), then the evidence for each row in two to five lines, then the LIVE
items. Be exact about what you read and what you infer.

Hand back in under 110 words: for each line, how many findings were CONFIRMED, PARTLY, REFUTED, UNCLEAR, and the
single most consequential confirmed one.
