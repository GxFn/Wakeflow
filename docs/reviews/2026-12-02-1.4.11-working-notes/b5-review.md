# 1.4.11 B5 - independent review (2026-12-02)

Read the whole diff, every changed file whole in both artifacts, the sources named in the brief, and the code behind each claim.
No repository file touched. Counts: MUST-FIX 2, SHOULD-FIX 8, NIT 7. No stage-2 leak found.

## MUST-FIX

**M1 - Test and Controller text is false for a criterion of a supplement package** (RC-16, usability).
`wakeflow-test/SKILL.md:41-45` ("Each step cites the check its criterion has in the testing decision of the landing document the
prompt names as `environment`"), `test-execution.md:26-33` ("the check under the same `ac-N`"), `planning-and-delivery.md:89-91`.
Code: the Demand authority holds the source requirement's members only (`src/capabilities/delivery/prompt.ts:118-125`), and the
`environment` reference is that one landing (`resolveDemandTestEnvironmentAuthority`, `demand-post-acceptance-route.ts:278-296`).
A supplement numbers its own criteria from `ac-1` (`requirement-package.md:69-72`), and they join the contract as
`<requirementId>/ac-N` (`tasking/decide.ts` `criteriaPackages`, coverage). So for such a step, "the same `ac-N`" in the
`environment` landing is another criterion's check, and Test lists made-up departures or misses real ones. The citation is also
not enforced (the implementer's own note: no member), so "Each step cites" is stated as a fact it is not. Corrected - Test SKILL:
"Each step answers the check its criterion has under the same `ac-N` in a testing decision: the landing document the prompt names as
`environment` for the requirement's own criteria, a supplement's own landing document for `<requirementId>/ac-N` (the step's
`requirementRef` says which); its `given` usually cites it. Compare ..."; step 4 the same; planning: "... under the same `ac-N` in
the testing decision of its own package - for `<requirementId>/ac-N` the supplement's landing, selected in
`selectedAuthorityMemberRefs` with the source's landing so Test's reading order lists both - say so in its `given` (...)".

**M2 - four new Test rules have no pin** (RC-14). Not in any `includesAll` of the B5 Test test (`agent-text-live-guidance.test.ts`):
`test-execution.md:38-40` ("is reported with the step, never worked around"), `:61-63` ("When the check states neither, say so in
the risks"), `:74-76` ("Run the code before the change yourself only when the contract says how ... and a step names it"),
`:119-120` (needs-decision: "Say in `recommendedAction` what the decision is and how the step would read after it"). Removing any of
them keeps the suite green. Fix: add the four sentences to the `TEST_EXECUTION` list (both renderings).

## SHOULD-FIX

**S1 - the probe: two neighbouring instructions disagree, and the target is not told** (RC-16). `planning-and-delivery.md:30-32`
says cite the check "instead of copying it"; `:133-135` of the same file still says "put the command into the anchor's probe".
`wakeflow-target/references/craft.md:61-62` still says "an anchor's probe is the command". Corrected :135: "and put the command
into the anchor's probe, or the citation of the testing decision's check when it lists one". craft.md:61: "- an anchor's probe is
the command, or names the testing decision's check for its criterion, which you then run -".

**S2 - `harness-defect` is defined so that it excludes the rerun case it then describes.** `test-execution.md:100-107`: "the step
itself is wrong: its expected value, its method or its setup contradicts ..." then "another attempt when a corrected run of this
same step could pass (your harness or your setup was at fault)" - a Test-side mistake is not "the step itself is wrong". Same frame
in `review-and-completion.md:203-206`. Corrected: "**`harness-defect`** - the step, or the harness or setup you ran it with, is
wrong: ...". Review: "When a step or the harness that ran it is wrong - ...".

**S3 - the 13.338 case (no dependencies, installing forbidden) has no verdict or class.** `test-execution.md:38-40` "is reported
with the step"; under the new definition it reads as both `environment` and `harness-defect` (its setup contradicts the code
facts). Corrected: "... is reported with the step as `blocked`: `harness-defect` when the contract's own setup forbids what the step
needs (the way out), `environment` when someone outside the contract must provide it."

**S4 - Design is not told where the Test surface is.** `requirement-package.md:286-288` "When the Test surface holds
`harnesses/inventory.md`". The Design skill knows only its own surface; `wakeflow_status` carries no surface path (checked
`wakeflow-status-result.schema.json`); the config does (`wakeflowManagedSurface.path`, capability `test`). Corrected: "When the
Test surface - the support surface whose capability is `test` in `wakeflow.config.json` - holds ...".

**S5 - Limits: the advice does not fit the supplement case, and the dead end is not registered.** `requirement-package.md:290-294`
"Split it, or choose `controller-only`": a supplement must keep the parent's mode (`supplements-testing-mode`,
`requirement/decide.ts:348-350`) and splitting it attaches the same criteria to the same Demand. The sentence on >20 is true
(no item cap at publication; steps `maxItems` 20; a second step on one criterion refused, `task-package.ts:389-399`); a better
true statement: "... can be published, but its test contract can never be planned, so its Demand can only be cancelled. Split it
or choose `controller-only` before publishing; a supplement that would take its Demand past 20 cannot do either - publish that
work as a requirement of its own, parked until the Demand completes." Register the reachable dead end in `open-items.md`
(design 3.4 defers the rule to stage 2; no register entry exists).

**S6 - "the target runs it" is true only conditionally.** `requirement-package.md:255-258`. The target runs "the checks the
package's anchors name" (`craft.md:61`), i.e. only when the Controller cites the check as a probe and it can run in a checkout (the
example's ac-2, a UI action, cannot). Corrected: "Who runs a check follows from the mode: the Controller hands it to the target as
the anchor's probe, and the target runs what its checkout can run before its first edit and after its last commit; under ...".

**S7 - "the user reads your `recommendedAction`" is half true.** `test-execution.md:125-129`, `review-and-completion.md:209-210`.
Code joins it into one line and cuts it at 400 code points per step, fewer when several steps are named (`NAMED_STEP_ACTION_MAXIMUM`,
`oneLine`, `result-review/decide.ts:822-823,852-855,869-884`); the sentence also has the user read it after replacing. Corrected:
"... the Controller puts it to the user, who reads your `recommendedAction` for each named step - joined into one line and shortened
when long, so put the corrected step first - and may replace the contract: then the named steps may change ...".

**S8 - RC-17: the new test reads `src/` by path and tier 0 will not select it.** `agent-text-live-guidance.test.ts:1486-1492,1818`
read `src/workspace/support/wakeflow-support-memory-authority.ts`, outside the test's import closure (computed: 217 modules, not it),
with no `, "src")` mention for `RESOURCE_EDGES` (same pre-existing pattern: `agent-text-honesty.test.ts:35-41`). Fix: a resource
edge for that file, or check the memory rendered through `createWakeflowSupportMemoryAuthority`.

## NIT

- N1 `review-and-completion.md` 469/470 after joining two unrelated lines (60, 66); "options and recommendation" repeats :313 and
  "a step that passes without telling the change apart stays a residual risk" restates Test's rule - either gives a line back.
- N2 `commands/status.md:13-14` ships only to Claude Code (Codex has no commands): "(the application, or the session)" -> "(under
  desktop sessions: archive and restore the Controller session)"; line pushed to 114 chars though plan section 4 approved 45 -> 48.
- N3 `windows-and-pods.md:205-206` names both hosts in shared text (RC-15); reads right in both, a profile value would be cleaner.
- N4 README note (profile :521-527): in 13.338 the session asked before restoring each window; add "after asking you" (RC-11).
- N5 `desktop-flow.md:255-259`: nothing for "still outdated after archive, restore and message" (RC-11): "If it still shows it
  outdated after that message, tell the user and write nothing until it changes."
- N6 Refuted host timing outside shipped text: pin message `agent-text-live-guidance.test.ts:990` ("X20: the desktop app reloads the
  server itself"); comment `src/workspace/workspace-host-resource-profile.ts:107-108` ("MCP 也会自行重载").
- N7 `test-execution.md:126` "`needs-decision` whose text must change is not rerun" clashes with :121 "no rerun settles it": "A
  failed `harness-defect` step whose text must change, or any failed `needs-decision` step, is not rerun".

## Verified true (each against code or a dated record)
Summary caps 12,000/24,000 from constants, the cut with "…", both blocker codes, no `planDigest` when blocked; 20 = steps `maxItems`,
one step per criterion (duplicate refused), coverage includes supplements, publication has no item cap; the three modes; indented
lines merge into the criterion (parser); metrics count `ac-N`-led items (`AC_KEY`); `fresh-per-attempt` prepares fresh on every
attempt (`test-execution-attempt.ts:101-108`); `confirmedContext`, `given`, `risks`, `observed`, `recommendedAction` required; the
three escalation classes; `needs-decision` not rerunnable; `harness-step`, `harness-product-defect`, options refused when sent,
both option texts (keep without rerun = "another escalation or cancelling the Demand"), `decision-option-missing`,
`contract-step-changed`, `decision-recorded`; options with `impact` visible in the unit (inspection schema); no Wakeflow reader of
`harnesses/`, Test may write there (support memory; no deny rule); the prompt's `environment` line and reading-order path; next
owner per host (`controller-in-place` / `user-app-restart` / `host-next-turn` -> user); archive, restore, message restarts on the
current artifact (E5, 13.225); 9 h old process (13.337); sidebar listing shows foreign sessions (13.337); tmux init walk (13.338);
`attach` derived from the configured socket and session; gone windows return when work reaches them (`windows-and-pods.md:85-88`).
Reported places: (1) >20 stated truthfully, improvable (S5); (2) citation in `given` truthful on the Controller side, overstated on
Test's (M1); (3) backticks: `wakeflow-public-tool-descriptions.test.ts:247-311` refuses lowercase non-enum tokens; "the report's
risks" reads clearly. Stale sweep: no "4,000", "few turns", "half an hour", "only cancel" left in agent text or artifacts; relaunch,
switched-window and title texts are B2/B3's and still true.

## Checklist (committed copy)
RC-04 yes (changed steps sit under "read a reference again after an update"). RC-11 partly: X39/13.337, E5/13.225, 13.338 dated; no
fallback lines (N4, N5). RC-12 yes (one-window read explicit; nothing says "the rest are fine"). RC-13 not triggered. RC-14 partly:
budgets unchanged (470 from B4, 45), rewritten pins still guard archive/restore and zh; M2. RC-15 yes with N2/N3, both renderings
read through. RC-16 partly: B4's rules right, S1 left. RC-17 no (S8). RC-25 yes. RC-01..10, 18..24 not triggered.

## Checks (Node 26.13.1)
`wf verify quick --changed` passed 271/271 (44 files, `.build/verification/run-9uLTcZ`); `--files tests/artifacts/*.test.ts
tests/release/*.test.ts` passed 82/82 (`run-AJuIBT`); `smoke:artifacts` passed (21 tools on both, lab 5/5); `wf handoff` passed
(remote gate green at a3f73faa, duration notices only); `git diff --check` clean; `git status --short` end = start (snapshots
`b5-status-start.txt` - may have replaced a same-named file - and `b5r-status-end.txt` here).
