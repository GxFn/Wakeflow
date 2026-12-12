LAND

Second look at E3d step 3. Tree: `git archive a1886ace` plus `lanes/e3d-v3.patch` (sha256 `21a0da12...`, applied clean;
H51's three files are disjoint from the batch). Delta read: `lanes/e3d-v3-delta.patch` (`3abb99e3...`).

## Fixes before landing
None. Nits, one line each; fix in passing or register:
- N1 `tests/governance/pod/worktree-disposal-commands.test.ts:12` is now level 4 (right: only level 4 allows a real `sh`). It
  does not call `loadSensitive`, which `docs/standards/testing-standard.md:67` asks of real subprocess work. Predates this step.
- N2 B1 gates the judgment's `stale` input as well as the delivery read (`src/capabilities/observation/service.ts:1207`). One case
  differs from the base for another host's window: missing checkout, stale and landed delivery together. The base gave
  `stale`/user; this gives the restart set's route. It takes two conditions at once: register, do not fix.
- N3 The pod tool's `next.blockers` still lists unbound windows in pod-scope order (Test before Product;
  `src/governance/pod/pod-state.ts:122`), now unlike status. It is an inventory and the skill gives the order: register.

## 1. Step A
- The E3d +/- lines of `service.ts` and `decide.ts` match `lanes/e3d-v2.patch` against `lanes/e3d-v3-step-a.patch` line for
  line (the diff is empty). In the catalog test only the comment and digests differ. The removed lines are identical, so no E3c line is lost.
- `windowJudgmentsOf` (`service.ts:1201-1223`): E3c's host-scoped `earlier`, then E3d's `stale`, the five-argument
  `statusDeliveryOf`, `earlierBindingDelivery: earlier !== null`. These are pure reads, so nothing is doubled and their order is
  irrelevant. `windowRoutesOf` keeps `prepare: earlier` on `replaced`.
- Priority: `demandRouteNext` (`src/capabilities/observation/decide.ts:673`, E3c's, untouched) goes recovery, then the replaced
  window's prepare, then the route's `next`. Break (prepare before recovery):
  `tests/capabilities/observation/decide-window-routes.test.ts:285` fails.
- Catalog: 108 KiB budget kept and 109,784 B noted (+79). The projection digest and both host digests are `sha256:0426f0df...`
  (`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts:217,320,321`), and the test passes.

## 2. B1
`stale` is true only for a binding of the calling host (`service.ts:1207`). That one variable drives both the delivery read
(`:1126`) and the judgment row: one place. Walk (`tests/capabilities/observation/status-stale-delivery-route.test.ts:201-210`):
the tmux owner and the Codex runtime on the same workspace both give Controller resume and verify fails `windows-stale:1` on
both; the desktop owner's user route is unchanged. Break (drop the host check): fails at `:204` (actual `user`).

## 3. B2
`podLifecycleOf` (`service.ts:1731-1749`) orders a creating pod's registrations Controller and Design, then products, then Test,
with ids inside a group. That is the order `windows-and-pods.md` step 3 needs. Decommission is `boundWindowIds.toSorted()`, the
same id order as before. Both are pinned on the emitted order (`tests/capabilities/observation/status-pod-lifecycle.test.ts:111`, `:158`).
Break (drop the role group): that test fails, with product and test ahead of design. Ids are derived, so the fixture is stable.

## 4. B3, B5
- The `archives` description (`src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json:266`) is true. Only the
  status-result generated file changed and `schema:check` passes. The catalog digest is unchanged (result Schemas are not listed).
- The level headers (service test 2, pod decide 0) are right and the three comments now match the code.
  `desktop-flow.md:299` is true and its pin (`tests/artifacts/agent-text-claims-and-choices.test.ts:212`) matches; read only.

## 5. B4: three breaks, made in compiled JS and restored
- The archive scan returns every candidate: `status-supplement-pod-unknown.test.ts:492` fails.
- The delivery is read for every claim: `status-stale-delivery-route.test.ts:169` fails in both cases (2 opens, not 1).
- The lock bit is forced false in status's disposal command: `status-pod-lifecycle.test.ts:186` fails (no `worktree unlock`).

## 6. Beyond the brief
Nothing was added that the pass was not asked for: no guard, refusal, fallback, option, action value or stored shape. All
asked items were done. I did not re-grade the left items.

## Ran (scratch tree, Node 26.13.1) / read only
`helpers:build`, `tsc -b` (tooling, tests); the four checks exit 0. Green, one at a time: the three status tests above,
catalog, decide-window-routes, decide-supplement-pod-unknown, pod/decide, worktree-disposal-commands, inspect-judgment,
status-window-judgment, status-caller-pod-supplement, status-codex-unchanged, status-artifact-unavailable-owner,
close-crash-occupied, refusal-reference, caller-pod creation-stage/edges/replay. Read only: `service.test.ts`, `tests/artifacts/*`.
