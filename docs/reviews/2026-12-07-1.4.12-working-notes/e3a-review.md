MUST-FIX 1 / SHOULD-FIX 5 / NIT 8

# 1.4.12 E3a (the caller's pod): independent review

Reviewer: Opus, effort xhigh. Tree: `git archive 4d82e737` + `lanes/e3a-v1.patch` (sha256 `dc4cd51f...`, 28 files,
applies clean) in a fresh scratch directory, with a bare base copy built beside it. X1-X7 are my own scratch-test runs
and B1-B12 my own breaks; none of them is in the patch.

## Findings

**M1 - Quick in a closing pod: the preview is `ready`, then the apply publishes and stops.**
`src/entrypoints/wakeflow-public-mcp-quick-demand.ts:242-246` (`topologyOf`) takes the caller's pod without checking
its lifecycle. X2 (`feature-x` closing): the pod Controller's preview is `ready` with `summary.pod`. The apply
publishes, then stops at the claim (`stoppedAt: claim`, `pod-closing:<pod>`). That leaves a pending package: the pod
Controller's head is `NO_NEXT`, and the primary Controller's head becomes that claim, which would pull the pod's
change into the main pod. This breaks preview/apply honesty and the comment at `:595-597` ("check before publishing so
no package is left"). On the base, quick ran only in the main pod, which never closes. Fix: in `topologyOf`, push
`pod-closing:<podId>` when `pod.lifecycle !== "open"`, as `src/capabilities/demand/decide.ts:449` does. Add one case
to the closing test in `tests/entrypoints/wakeflow-caller-pod-edges.test.ts`: preview blocked, nothing published.

**S1 - A recognised Controller is led to a supplement attach its tool refuses (E2a's rule).**
`src/capabilities/observation/decide.ts:543-545` treats supplement packages as belonging to no pod, so
`callerNextFromActions` (`:548-566`) lets them head. But a supplement re-opens an archived Demand in that Demand's
pod, and `src/capabilities/demand/lifecycle.ts:1831` refuses with `pod-busy` while that pod is busy. Level-0 run: the
main pod is busy at planning, with a supplement pending for an archived main-pod Demand. The unrecognised caller's
head is the planning step; the `feature-x` Controller's head (`canClaim: true`) is `supplement-attach`
(`wakeflow_continue_demand`). On the base this was unreachable, because the busy pod's frontier came first. Fix: carry
the target's pod (from the archive manifest) on the pending entry, and let `supplement-attach` head only for that
pod's Controller or when the pod is unknown. Add a level-0 case in
`tests/capabilities/observation/decide-caller-pod.test.ts`.

**S2 - Ruling 5: name a non-primary pod in the create preview, instead of Step 5's clause and the 13.5 KiB raise.**
The clause in `assets/agent-text/skills/wakeflow-controller/SKILL.md:84` ("or the primary pod where Wakeflow cannot
tell your window") is a condition the Controller cannot evaluate. It always holds on Codex
(`src/hosts/codex/codex-host.ts:40`). On Claude Code it holds after any MCP server restart that comes more than 5
minutes after the last session-start record (`src/entrypoints/wakeflow-caller-window.ts:34`). X7 shows the effect,
with the pod Controller's server reconnected 10 minutes in. The old digest correctly gets `plan-drift`, but the
re-preview names no pod, and its apply silently opened the Demand in the main pod. Quick already returns
`summary.pod`, and `references/planning-and-delivery.md:240-244` relies on it. Fix: an optional `pod {podId, name}` in
the create preview (`src/capabilities/demand/service.ts:623`), only for a non-primary pod. That is the result Schema
plus generated code, about 4 lines and one assertion. Catalog bytes: 0, since result Schemas are not in `tools/list`;
other callers' bytes are unchanged. Then drop the clause and the raise
(`tests/artifacts/agent-text-honesty.test.ts:80-83`), and have `references/windows-and-pods.md:313-318` say "a preview
naming no pod is for the primary pod: pass `podId`". That is true on both hosts. I would land this.

**S3 - The H45 reasoning (`lanes/e3a-handback.md:58-60`) is false.** It claims a pod reserved by a pending creation
always shows a recovery before any claim. X3 cut a `feature-x` create at its final rename, leaving only the stage.
Status then listed no recovery at all. `claimablePodIdsOf` (`src/capabilities/observation/service.ts:1594`) still
counted the pod, so all three callers' heads were `requirement-claim`. The pod Controller's second create preview and
its quick were both refused with `pod-busy:<pending demandId>`. `mode: recover` worked from any caller and landed the
Demand in `feature-x`. Re-sending the same apply from a now-unrecognised caller conflicted
(`precondition-failed/publication`). No E3a code is needed. Fix the records: H45 part 1 does move heads; the missing
recovery item for a stage-only pending creation gets its own register entry (pre-existing, every caller); and "the
same request again" fails once recognition has changed.

**S4 - Five rules no test catches.** With each of these breaks the five E3a files still pass 17/17. B1,
`src/capabilities/observation/service.ts:733`: the recovery `podId` set to null. B2, `:1624`: the role check dropped.
B3, `src/entrypoints/wakeflow-public-mcp-quick-demand.ts:796`: the role check dropped. B4, `:363-377`: `checkout`
dropped from the digest. B5, `:312`: the receipt blocker removed. With the receipt really removed (X1), the preview is
blocked with `worktree-receipt-missing:<repo>`, the apply is `precondition-failed`, and status `next` is
`workspace-maintenance`. Caught, with failing tests: B7 (2, Codex included), B8b (3), B9 (2), B10 (1), B11 (1). Fix:
add assertions to the existing level-3 files. For B2 and B3, the pod's Design and product status and its Design quick
preview equal the unrecognised caller's (X5 shows they do). For B5, a removed receipt blocks the preview and publishes
nothing. For B4, a receipt branch rewritten between preview and apply gives `plan-drift`. For B1, check a `feature-x`
recovery through the public tool.

**S5 - Three copies of one question: is the caller a Controller whose pod is in this snapshot?** They already differ.
Create (`src/capabilities/demand/service.ts:171,182-186`) checks that the pod is present. Quick
(`wakeflow-public-mcp-quick-demand.ts:796` and `:242-245`) falls back when it is not. Status
(`src/capabilities/observation/service.ts:1624`) does not check at all. Fix: one function in `src/configuration/`
(caller and snapshot in, pod id or null out), used by all three. It also covers nit 8.

**Nits**
1. `src/kernel/command-shell.ts:95`, `wakeflow-caller-window.ts:29`, `-public-mcp-tool.ts:286`: stale "never refuses".
2. `src/entrypoints/wakeflow-public-mcp-quick-demand.ts:595` says "the workspace is idle"; it is the plan's pod.
3. `docs/decisions/0029-call-shapes-and-confirmation-points-realigned.md:83` (main pod, idle workspace): addendum.
4. `SKILL.md:84` lost "exactly" and "has" to fit the budget; restore them with S2.
5. `src/capabilities/observation/service.ts:1619-1630`: decide can derive `canClaim` from `claimablePodIds`.
6. Untested: a status scoped by `demandId` keeps `next` but reorders `nextActions` for a recognised Controller.
7. `wakeflow_inspect_board` `next` offers a claim to a pod that cannot claim (pre-existing): register it beside H45.
8. Untested belts: create's snapshot check (`service.ts:183`, B6) and quick's explicit claim `podId` (B12).

## The nine questions

**1 Recognition and re-check.** The resolver keeps `{root, windowId}` and re-reads role, pod and placement from the
current config on each call. A window or pod gone from the config gives null (patch test, B7). On the same workspace,
these results are byte-identical to the base for the unrecognised caller, every non-Controller window and the main
Controller: the main-pod quick plan and digest, create previews, and status `next`/`nextActions`. The one exception is
intended: while `feature-x` is busy, the main Controller's head is now a claim, not the other pod's planning. New
refusals come only through the chosen pod: `pod-closing` on create (accepted by the patch), and `pod-busy`,
`worktree-receipt-missing` and M1 on quick. Usage lines carry role and placement, never a pod id (X5). A quick
package's `originWindowId` is the plan pod's Controller window (X6).

**2 Create, drift, recover.** The pod is the explicit `podId`; else the caller's pod, if in the snapshot; else the
primary pod. The digest covers `podId`: a recognition change gives `plan-drift`, and the re-preview silently plans the
primary pod (X7, S2). Recover uses `pending.identity.podId` and restores the right pod whoever calls; re-applying
after a recognition change conflicts (X3, S3). A closing pod gives `pod-closing`, a busy one `pod-busy:<demandId>`.

**3 Status head.** Window routes, maintenance, artifact, registration, unreadable and drafting items pass through.
Another pod's frontiers, decisions and recoveries are listed but never head; a recovery with an unknown pod counts for
everyone. A claim heads only with `canClaim`. Two states lead to a refused step: S1 and S3. No state reports "nothing
to do" to a pod Controller that has a step; a closing pod's `NO_NEXT`, with the claim listed, is correct. A mutation's
`next` is Demand-scoped, ignores the caller, and agrees with the pod Controller's head (X6:
`implementation-host-effect-execution` after prepare). A `demandId`-scoped status keeps its `next` (X5; nit 6).

**4 Quick Demand.** The main-pod plan and digest are byte-identical to the base. I checked this with my own comparison
test, not the one-pod test's labelled pins. In a worktree pod the `checkout` member and the missing-receipt case are
untested (S4). X6 (apply from the pod Controller) ends `prepared`: all four steps pass, the Demand is in `feature-x`,
and the permit names that pod's product window. A closing pod is M1.

**5 Size.** 228 code lines (+93 comment and blank): quick 86, decide 43, status service 38, resolver 31, create 26.
Every part serves a rule. The receipt read (about 40 lines) serves two: blocking before publishing, and the digest's
`checkout`. Removable with no rule lost: the three copies (S5), `canClaim` (nit 5), the belts (nit 8), and the clause
plus the raise (S2).

**6 Text and budget.** See S2. Every other changed sentence holds on both hosts and transports, except
`windows-and-pods.md:313-316` ("its Controller claims ... into its own pod"), which is never true on Codex; S2's
wording fixes it. `commands/quick.md` and `planning-and-delivery.md` rest on `summary.pod`, so they hold on Codex too.
The old rule survives only in nits 1-3. The tool description and request Schema are updated, and the catalog is at
109,480 of 109,568 B.

**7 Layers and hosts.** The kernel gains only a type member, and the shared additions name no host or transport. The
host value switches the resolver on or off (Codex `"none"`, Claude Code `"server-parent-process"`); B7 is caught.
`check:architecture` is green.

**8 Desktop.** Recognition needs four things. The hook observer's parent
(`src/entrypoints/wakeflow-hook-observer.ts:671`) must be the MCP server's parent. The session-start record must be at
most 5 minutes older than the server start, so a later reconnect fails (X7). That pid's sessions must be bound to
exactly one window. And that window and its pod must be in the current config. Otherwise the behaviour silently stays
the base's. The live row should record, on desktop and tmux: the pod Controller's usage line
(`controller`/`worktree`), `demands[].podId` after a create without `podId`, quick's `summary.pod` with its branch,
and that the primary Controller stays `primary`. It should also try one MCP reconnect more than 5 minutes in; expect
recognition to be lost, and register it.

**9 H45.** X3 is the counterexample: see S3.

## Whole batch

**Hard limits:** no new event, hook event, tool, timer or stored member. Only the create request (descriptions) and
quick result (`summary.pod`) Schemas change, as the handback says. No stored digest moves. `schema:check` and
`refusals:check` (212 reasons, unchanged) are green.

**Tests:** levels as named (one level-0, one level-1, three level-3 files, plus the fixture). Disposable roots; no
skip, only, todo or retry. Alone at load 15-20: `caller-pod` 9 s, `-edges` 16 s, `-one-pod` 5 s, all within 30 s.
Under the other lane's load the edges cases summed to about 42 s, so watch the timings table. Breaks: S4.

**Checklist.** Not triggered: RC-01 (nothing persisted), RC-02, RC-05 (`hostProcessId` is a host fact), RC-07 (no new
apply or recover path), RC-08 to RC-11, RC-13, RC-17, RC-18 (no new `src` file; complexity allowlist green), RC-19 (no
comment between arguments in the additions), RC-20 (no `fs.cp`), RC-22, RC-23 to RC-25 and RC-27. RC-21 belongs to the
landing's rebuild. Triggered: RC-03 (+96 B, logged at `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts:205`;
green); RC-04 (the `podId` default changed, but a session on the old reference passes `podId` anyway); RC-06 (next
order only, nothing new on disk, recognised callers only); RC-12 (the paragraph is about claims, not window reports);
RC-14 (13 to 13.5 KiB, reason beside the constant, re-pinned sentences keep their rules; S2 argues against it); RC-15
(S2); RC-16 (nits 1-3); RC-26 (records go through `writeJudgmentRecord`, the observed-record fixture, and bindings
through the registration tool; the closing pod is a hand-written config that `wakeflow_pod` close-request also writes;
producibility test green).

**What the landing must watch against E3b.** In `src/capabilities/observation/decide.ts`: `NextActionInput.caller`,
`windowRouteActions` with the new `ownPod` and `ownPodFirst` after it, `podWindowRegistrationActions`,
`demandFrontierActions`, `deriveNextActions` and the new `callerNextFromActions`. In `service.ts`:
`DemandRecovery.podId`, `demandRecoveries`, `recoveryActions`, `nextActionInput`, `claimablePodIdsOf` and the new
`callerOf`, and `assembleStatus`. Also `references/windows-and-pods.md:313-318`, the catalog digest and its budget
comment (88 B left), and the skill budget constant. E3a does not change the refusal reference.

## What I ran

All on Node 26.13.1, one runner at a time: `tsc -b` (tooling, tests); `node --test` on the five E3a files (17/17),
catalog (5/5), `agent-text-honesty` (19/19), `agent-text-claims-and-choices` (6/6),
`wakeflow-public-tool-descriptions` (5/5), `wakeflow-hook-record-producibility` (3/3) and `complexity-allowlist`
(1/1); Biome `lint` and `format` on `src`, `tests` and `tooling` (three pre-existing diagnostics, outside E3a, the
same on the base); `schema:check`, `refusals:check`, `check:architecture`; X1-X7, the base comparison and B1-B12, with
`src` checked byte-equal to a backup afterwards. `wf verify quick` refused (`tooling-input-or-execution-unavailable`;
the scratch tree is not a git checkout), so I ran its parts by hand.

## What I could not check

Live desktop and tmux (the host-process match and the reconnect), the gate, the artifact rebuild, the smoke and the
scenario chain (all not allowed), rendered artifact sizes (the skill was measured as source), and Node 24.
