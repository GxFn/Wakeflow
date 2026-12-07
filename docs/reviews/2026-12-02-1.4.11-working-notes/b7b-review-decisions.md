# B7b review: the maintainer's decisions (2026-12-06)

The review is `b7b-review.md` in this directory: 1 MUST-FIX, 3 SHOULD-FIX, 4 NIT. Fixes by the implementer in the
same tree; nothing committed by the implementer. After the fixes EVERY check of the first round is rerun, the smoke
included (review checklist RC-27).

- **M1 accepted.** `planning-and-delivery.md`, the sentence about a waiting escalation: the other targets' accept,
  rework and blocked decisions are not refused; a second escalation is, until the user has answered the first. Read
  the refusal the Controller meets (`decision-rejected`) and name it in the sentence only if that is what the tool
  returns as `reason`; do not add a refusal, a code or a guidance entry. Update the pin.
- **S1 declined, registered by the maintainer.** No replay audit for the accept coverage: the decide step is the one
  writer and refuses it; a second check at replay would guard only against a hand-built or buggy record, and the
  architecture decision on guards (0031) and the roadmap's rule say such a finding is registered, not built. The
  maintainer adds the line to the register (done, under H23's dated note of this batch). No code.
- **S2 accepted, done by the maintainer** (register line under H23's dated note: an older server cannot read an accept
  on a test result that is not `completed`; that one Demand only; gone once the window restarts on 1.4.11).
- **S3 accepted.** `review-and-completion.md`: the archive report says per repository the branch and the commits the
  accepted result reported, and that Wakeflow pushed and merged nothing - those steps are the user's. Not "nothing
  was pushed or merged". Update the pin if one holds the old words.
- **N1 accepted, done by the maintainer** (H29's fact line: only the previous retest generation's baseline produces
  the case; the same-target clause is dropped).
- **N2 accepted.** Design skill, Step 3: "a blocker other than `user-confirmation-missing`".
- **N3 accepted.** Test reference `test-execution.md`: one clause - a step classed `out-of-scope`, and one `flaky` a
  second attempt in a row, are named in the same escalation, so their `recommendedAction` is read by the user too.
- **N4 accepted.** Completion calls `currentTargetsOf` instead of its own copy (one definition, three readers). No
  behaviour change; the existing completion tests must pass unchanged.
- The reservation on the caps (the Controller skill is at 220 of 220 lines again): none of the fixes touches that
  file. Do not add to it. If a fix cannot be made without it, stop and say so.
- Files that are not yours in this round: `docs/references/open-items.md` and
  `docs/reviews/2026-12-05-roadmap-after-1.4.11.md` (the maintainer's edits), and everything under `tooling/live/`,
  `tests/tooling/live/` and `docs/references/maintainer-tools.md` (another small batch, already handed back by the
  time you start; leave its uncommitted changes as they are).

Checks after the fixes, each alone on its line, on the Node in `.nvmrc`: the impact report and what it names
(`schema:check`, `refusals:build` and `refusals:check` if a reason or its note changed), `verify quick --changed`,
the artifact rebuild under the lock, `verify quick --files tests/artifacts/*.test.ts tests/release/*.test.ts`, the
smoke, the scenario chain if the first round ran it, `handoff`, `git diff --check`.

Hand-back (under 150 words; append to `b7b-handback.md` under a second heading): per item done or not with the
decisive `path:line`; each check with counts and run id; the new manifest digest (first 12 hex) of the Claude Code
artifact; anything you were unsure about.
