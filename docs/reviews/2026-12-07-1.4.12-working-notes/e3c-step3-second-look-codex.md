LAND

**F1.** After a completed first turn, a hung stop refused `host-command-timeout` with subcommand `stop` and no reopen at src/hosts/claude-code/assets/desktop.mjs:791–793. Nonzero exit still reopened with `stopped: false`. The only cleanup callers (:633,665) preserved first-turn timeout, listing and missing-session refusals under a hung stop. Line 662 avoids double cleanup. The stub caught swallowing the timeout, reopening first and dropping the cleanup catch. The generated helper matched before rebuild and after restoration.

**F2.** Equivalent for every input by reading src/capabilities/observation/decide.ts:623–629 and src/capabilities/observation/service.ts:1735–1743. Recovery wins even without a route. Otherwise a missing route or next still yields `demand-unavailable` with the same cause. The lowest matching window ID wins, falling back to the original next object. All 648 direct comparisons agreed. The 452,256-set test at tests/capabilities/observation/decide-window-routes.test.ts:285 caught prepare taking precedence over recovery.
NIT. Reversing the sort survived because two matching windows both name `t-a` at :263,278. Distinct targets confirmed the submitted order. Register, do not fix in this pass.

**F3.** By reading, src/capabilities/observation/service.ts:1100,1152 filters before both status projections (:1847,1866), leaving the owner's lookup intact. The only other reader, inspect, uses the caller's inventory at src/capabilities/endpoint/service.ts:401,432,1224. The two runtimes at tests/capabilities/endpoint/release-claim-cut.fixture.ts:115–124 share one workspace without branching on host names. All seven walks passed. Dropping the guard leaked prepare in all three desktop and three tmux walks after replace. The pre-replace walk stayed green. Inverting the check lost the owner's route in all three desktop walks.

**T1–T4 and pins.** Every intended break failed. T1 caught choosing the first pane's window and ignoring its mark at tests/hosts/claude-code/claude-code-tmux-resume-adoption.test.ts:367. T2 caught treating `needs_input` as absent or unknown at tests/capabilities/endpoint/desktop-needs-input.test.ts:146. T3 caught skipping indeterminate, accepting the same binding and ignoring completion at tests/application/observation/window-delivery-facts.test.ts:315–322. T4 caught empty steps on each transport and substituting record-outcome at tests/application/observation/window-judgment-steps.test.ts:396–400. Removing S4's fallback and reverting X1 separately failed tests/artifacts/agent-text-live-guidance.test.ts:843,1129.

**X1 and X2.** The conditional warning at assets/agent-text/skills/wakeflow-controller/references/desktop-transport.md:147–149 holds for results and refusals. At src/governance/demand/model/demand-aggregate-state-delivery.ts:102, “still” applies to accepted and indeterminate outcomes. Both imported after release and replace. Prepared alone returned `target-phase` and preparing again made the old delivery `delivery-unknown`. By reading src/capabilities/result-review/service.ts:464,809,1141–1179, admission checks the current delivery's host and fence. The callback uses the Controller binding. Changing the target binding leaves import open.
Register, do not fix. The preceding sentence at desktop-transport.md:145–147 overstates `background` coverage. The done-turn stop timeout omits it. By reading, the existing reopen refusals at src/hosts/claude-code/assets/desktop.mjs:707–717 also omit it.

**Scope.** The sole extra edit at src/governance/demand/model/demand-aggregate-state-delivery.ts:148 removes the same inaccurate import claim. By reading, no added defensive behavior, refusal, schema, description or budget change. The 14 files total +197/−54, including +36/−26 handwritten source and +155/−23 tests, within the brief.

## Ran
From tree/ on Node 26.13.1, one test file at a time. The runner saves each command and result in .review/logs/.
- `npm run --silent helpers:check` passed before rebuilding. The runner uses `npm run --silent helpers:build`, `node_modules/.bin/tsc -b tooling/tsconfig.json tests/tsconfig.json --pretty false` and focused `node --test` runs.
- `node .review/review.mjs F1 early cleanup T1 F2 tie` and `node .review/review.mjs F3 owner T2 T3 lifecycle same T4t T4d wrong S4 X1` produced the break results above.
- `node .review/review.mjs cutD cutT` and `node .review/review.mjs priority imports recovery route finder live steps pin tmux desktop drift` passed 25 repository tests and six independent tests, including the reverse host arrangement.
- `node .review/review.mjs fields marks unknown` confirmed the cleanup fields and caught both extra breaks. `node .review/review.mjs tmux live` passed after restoration.
- `node .review/review.mjs drift` passed all four `npm run --silent` checks, `helpers:check`, `schema:check`, `refusals:check` and `check:architecture`.
- I restored every deliberate break from backup, touched the files and rebuilt. `node .review/scope.mjs` verified both sides of all 14 patch entries and found no other source differences.

## Obstacles
Initial npm exit 255 and child command lookup errors (EPERM) cleared with explicit executable paths and a local npm cache. I replaced an unmatched search glob with named paths. The first guard drop left an unused parameter (TS6133), so I prefixed it with an underscore for that break. The scope comparison found extra nested node_modules under both plugins. It verified each as a byte-identical copy of the corresponding base dependencies before excluding them.

## Not checked
Plain copy, no git checks or wf verify. No full gate, plugin rebuild, broad artifact suite, smoke, handoff or live host. Only the source-based ADR-0025 text test ran under tests/artifacts. I did not rerun the handback's Tier 0 or measure catalog bytes.
