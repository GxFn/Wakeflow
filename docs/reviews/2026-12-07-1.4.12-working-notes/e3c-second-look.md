LAND AFTER 2 FIXES

Second look at E3c: tree `38ee0ab0` + `lanes/e3c-v2.patch` (sha256 `2af53003...`, 52 files, applied clean); fix pass
read alone in `lanes/e3c-v2-delta.patch` (sha256 `b7aad71f...`, 28 files). Node 26.13.1.

## Fixes needed

1. **A hung `claude stop` no longer stops a launch whose first turn is done** (`src/hosts/claude-code/assets/desktop.mjs:588-594`,
   call at `:790`). The catch is right on the three refusal paths, but `stopBackgroundSession` also runs on the success
   path before `claude --desktop --resume`, where a hang used to refuse `host-command-timeout`. Built helper, test stub,
   `WAKEFLOW_STUB_HANG=stop`: `ok: true`, `background {firstTurn: done, stopped: false}`, and the reopen ran. On a host
   the reopen of a running session is likely `desktop-resume-refused`, which carries no `background` and whose row says
   "`launch` again" - on top of the running job, which the new N3 sentence forbids. Smallest change: at `:790` call
   `run(...).ok` directly. Better: the reopen refusals carry the launch's `background` (covers the older failed stop too).
2. **"An interrupted transaction still comes first" is pinned by no test** (`src/capabilities/observation/service.ts:1727-1729`).
   My break (the prepare wins over a recovery in `activeRouteSection`) passed `demand-recovery.test.ts` and both cut
   files. Smallest change: take the recovery into the pure `replacedWindowNext` (or a sibling in `decide.ts`) and add
   one case to the comparison in `decide-window-routes.test.ts`.

Nits: the profile's S4 clause (`claude-code-agent-text-profile.ts:169`) has no pin; the lifecycle guard of
`earlierBindingDeliveryOfAggregate` (`window-delivery-facts.ts:191`) is caught by no test (my break passed; likely
unreachable, a finished Demand leaves the active set); the N3 sentence (`desktop-transport.md:147-149`) should say it
holds for a result as well as a refusal.

## Questions

**1 (S1).** The named prepare is admitted wherever I reached the fact: the six walks (two transports; landed, prepared,
rejected) commit it under `next.subject`; indeterminate and test targets share predicate and mapping, not walked.
Blockers the finder ignores (a dependency no longer accepted, an escalation's source, a claim) cannot meet the fact in
the normal order. Recovery first is right (fix 2: unpinned); `demand-unavailable` still fails first. The prepare does
displace `decision-required` (user): N2 lists other targets after the user's decision, but the prepare is admitted for
a non-source target and the decision returns as `next` right after - acceptable; to keep N2's order, keep `next` when
its owner is `user`. The comparison covers `replacedWindowNext` alone over the whole route space (my breaks - no
`demandId` filter, a copied return - both fail it); it cannot see the service wiring, where fix 2 lies.
**2 (S2).** One predicate decides both sides. No state the admission passes is unnamed: "yes" phases and a rearm
exhausted on the same binding are the Demand route's planning frontier; a binding change in the six in-flight phases
or the rejected phase is the `replaced` route; a window judged otherwise (stale, awaiting the user) rightly routes that
first. The withdraw cuts sit after each tool or helper call - real stops; the desktop form cuts only after `replace`.
**3 (found, not fixed).** (a) Walked by probe, landed, both transports. After release and after close, status with
`demandId` names the import (owner target) and the window's launch route heads `nextActions`, so `/next`'s "nothing you
own is ready" fails and it leads out. After `launch` (records only) the window reads `nominal / none`, no route, `next`
the import: a stall until an inspection with an observation (recover-session). (b) The tmux extra pane, and the
withdraw's rearm on the old binding (it claims the window; the send then fails at the host and the refusal leads to
an inspection): not dead ends. Grade all three **register**, one item with the desktop X45 - a cut between `launch`
and `replace`; linking the launched session's start record to the window settles them, which is design work.
**4 (N2 catch).** Source and generated form match (`helpers:check` 0). Swallowing any throw as "not stopped" is fine for
a best-effort stop except on the success path (fix 1); the timeout hint now follows `stopped`.
**5 (step A).** The catalog conflict kept every E3a line and added E3c's after; the constant names the step (107 to
108 KiB), the batch, the 2026-11-18 ruling and the user's agreement; digest `9c487c24` in 3 places, catalog 5/5. Of
E3a's added lines the patch removes only the old digest and one comment line it extends. E3a's `decide-caller-pod`
and `status-caller-pod-supplement` pass.
**6 (text).** All true and pinned except the nits. S3 names both ask reasons. S4's two places agree in meaning, not
words. N3's rows match the helper. N7 matches the refusal guidance (`refusals:check` 0). N9 says "may". N11 matches
the desktop withdraw walk.
**7 (split).** Both files and the fixture state level 2; 90 s per test; alone under the other lane tmux 40 s, desktop
26-42 s. Every assertion of the old file is in the pair, and each walk now also checks status with `demandId`.

## What I ran

`schema:check`, `helpers:check`, `refusals:check`, `check:architecture`, typecheck: 0; Biome on the changed files clean.
One at a time, all pass: catalog, `decide-window-routes`, `decide-caller-pod`, `status-caller-pod-supplement`, desktop
asset 25/25, three agent-text files, judgment product, `checkout-missing-desktop`, `checkout-missing-withdraw`, both
cut files. Breaks (restored, touched): the `demandId` filter, a copied return, recovery order, the lifecycle guard.
A public-tool probe of the before-replace cuts; the built helper with a hung stop on success.

## Not checked

Indeterminate and test-target walks; a reopen with a running job on a real desktop; full tier 0, artifacts, smoke.
