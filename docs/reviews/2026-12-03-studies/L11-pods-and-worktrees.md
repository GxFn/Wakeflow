# L11 - Pods and parallel work (worktree pods)

Reviewed: committed `dev/1.4.11` (HEAD 857a9c9c). `windows-and-pods.md` and `shared/workspace.mjs` were read with
`git show HEAD:`. Abbreviations: w&p = `assets/agent-text/skills/wakeflow-controller/references/windows-and-pods.md`
(HEAD line numbers), pod/svc = `src/capabilities/pod/service.ts`, pod/dec = `src/capabilities/pod/decide.ts`,
rcpt = `src/governance/pod/pod-worktree-receipts.ts`, ep = `src/capabilities/endpoint/`.

## 1. Step table

| # | Actor, tool | Checks / refusals and blockers | Writes | `next` after (owner) | Shipped text |
|---|---|---|---|---|---|
| 1 | User → Controller `/wakeflow:pod create <name>` | - | - | - | commands/pod.md:6-16 |
| 2 | Controller `wakeflow_pod` preview create `{name, idempotencyKey}` | `name-reserved:main`, `name-taken`, `name-mismatch` (same key, other name), `repository-unavailable` (pod/dec:123-129, pod/svc:292-329); `advisories` relative-path-dependency (D12) | nothing | `pod-create-apply` (controller) | pod.md:14-25; w&p:271 |
| 3 | Controller apply + planDigest | global pod lock, config still current, plan re-derived = `plan-drift`; config CAS `concurrency-conflict/config`, `recovery-required/config`; same key replays `already-created` | config: pod + 4+N windows + worktree intents (`suggestedName wakeflow-<name>`); own-host projections refreshed | `pod-window-registration`, blockers `window-unbound:*`, `worktree-receipt-missing:*` (controller) | w&p:272-273; pod.md:18-20 |
| 4 | Controller `register_window_binding` inspect per window | launch intent carries the worktree intent (`local-head`), Test intent lists attached worktrees; tmux session `<cfg>-<pod>` | - | - | w&p:27-31, 274-282 |
| 5 | Helper `launch` (tmux / desktop); Codex: Controller runs `git worktree add` by hand | `prepareWorktree` (shared/worktree.mjs:104-140): `worktree-root-not-toplevel`, `worktree-branch-exists`, `worktree-path-occupied`, `worktree-head-detached`, `worktree-head-mismatch`, `worktree-reattach-failed`, `worktree-add-failed`; then `worktree-cwd-mismatch`; tmux may print `worktreeObservation: "pending"` | `<repo>/.claude/worktrees/wakeflow-<name>` on `worktree-wakeflow-<name>`; exclude line | - | profile `WORKTREE_LAUNCH` (claude-code-agent-text-profile.ts:407-433); codex profile:97-106; w&p:283-288 |
| 6 | Controller register (order: Controller, Design, products, Test) | `hook-evidence-missing`, `worktree-receipt-required`, `worktree-execution-root-required/-unexpected`, `worktree-receipt` (`common-dir`, `main-checkout`, `execution-worktree`, `gitdir-pointer`, `gitdir-backpointer`, `head-mismatch`), `worktree-outside-workspace`, `worktree-occupied` (this host only, ep/service.ts:1427-1438), `worktree-repository-unavailable` | binding, then receipt (0600; ep/service.ts:1489-1502) | pod `ready` when all bound and every receipt is current-generation and present (pod-state.ts:27-48) | w&p:33-41, 276-288 |
| 7 | A Controller `wakeflow_create_demand {podId}` | `pod-busy`, `pod-closing:*`, `pod-unknown:*`; podId defaults to primary | Demand root in that pod | Demand route | w&p:292-293 (no `podId` named anywhere) |
| 8 | Controller plan / prepare | window derived inside the Demand's pod (`repository-window-missing/-ambiguous`, `assignment-window-pod-mismatch`); route needs the current-generation receipt (`worktree-receipt-missing/-stale`, wakeflow-window-route.ts:198-220) | task package; prompt with relative checkout path; Test prompt with attached worktrees (this host's receipts) | as the Demand route | SKILL.md:86-90; planning-and-delivery.md:148-153 |
| 9 | Product window import | `worktree-branch-required` (result-review/service.ts:320-330); callback to the pod's Controller | result | review | target SKILL.md:32-37 |
| 10 | Complete / cancel (archive) | claims released (cancel) or required released (complete) | manifest `worktree` member: branch + registration HEAD | - | - |
| 11 | status between archive and close | `unmergedAccepted` `source: archived` (tip deleted, or tip = main checkout HEAD on another branch) | - | no pod action | w&p:294-306 |
| 12 | Controller preview/apply close `{podId, branches}` | `pod-unknown`, `pod-primary`, `demand-active:*`, `branch-disposition-missing/-duplicate/-unknown` | config: `lifecycle closing`, `closing.branches` | `pod-window-decommission` (`window-bound:*`) | w&p:297-306; SKILL.md:141-144 |
| 13 | Controller decommission each window (tmux `close`; desktop `archive_session`, user-authorized) | `claim-held`, `closure-blocked`, binding expectation | binding + locator retired | `pod-worktree-disposal` (`worktree-present:*`; `worktree-checkout-unknown:*` owner user) | w&p:53-59, 307-311; desktop-flow.md:243-246 |
| 14 | Controller removes checkouts with `disposal.suggested` | - (Wakeflow never removes) | git | `pod-close-apply` | w&p:307-317 |
| 15 | Controller preview/apply close-complete | `window-bound:*`, `worktree-present:*`, `worktree-checkout-unknown:*` | config without pod/windows; projections retired on all hosts; receipt dirs deleted on all hosts | none | w&p:318-319 |
| 16 | User tidies branch, exclude line, empty dir | `worktree-branch-exists` on the same pod name while the branch lives | - | - | w&p:311-317; README.md:108-113 |
| R | Controller `wakeflow_pod recover {podId}` | retires receipts whose checkout is absent or whose window binding differs; orphan dirs when the pod left config | receipt files | from current facts | w&p:289-290 |
| J | inspect / status on an open pod's product window | `checkout-missing` (current-generation receipt, checkout absent, helper transports only) → `launch-and-bind`, `release-claim-and-launch`, or `ask-user checkout-branch-exists`; status `window-launch` | - | per judgment steps | w&p:116 |

## 2. Findings (most severe first)

### DEFECT

**D1 - pod `recover` erases what close-complete needs to see (NEW; READ code, INFER sequence).** pod/svc:649
`const stale = entry.checkout === "absent" || bound !== entry.receipt.bindingId;` - `bound` is `undefined` for every
decommissioned window, so every receipt of a retired window is retired even when its checkout is still on disk.
Sequence: close-request applied → all windows decommissioned (step 13) → session interrupted → Controller follows
w&p:289-290 ("reconcile with recover before doing anything else") → recover retires all receipts → `derivePodState`
sees no checkouts → result `next` = `pod-close-apply` → close-complete passes `worktree-present` (pod/svc:338-348) →
pod removed while the checkouts and branches remain, unknown to Wakeflow. Same in an open pod: decommission one
product window, recover, then close-request no longer asks a disposition for that repository
(`registeredRepositoryIds` = receipts, pod/svc:361). No test covers it (tests/capabilities/pod/service.test.ts:925-934
removes the checkout before recover). Fix: stale only when the checkout is `absent`, or when the window is bound
under a *different* binding (`bound !== undefined && bound !== receipt.bindingId`).

**D2 - a closed pod's identity is reborn by its idempotency key (NEW; READ, INFER consequence).** pod/dec:25-28 derives
`podId` deterministically from the key; pod/svc:297-299 treats it as a replay only while the pod is in config. After
close, `create` with the same key (natural choice: the pod name; no text says what key to use) yields the same podId
and the same window ids under any name. Consequences: archives of the old pod pass the "still a worktree pod in
config" filter (archived-demand-observation.ts:17-26) and their accepted branches reappear in `unmergedAccepted`
`source: archived`; `wakeflow_continue_demand` on an old Demand is no longer blocked `pod-unknown` and reopens it in
the new pod, whose fresh checkout lacks the old commits. Fix: refuse create when the ledger holds an archive with
that podId (or derive from key + config digest), or one sentence: "a new key for every new pod".

**D3 - `release-claim-and-launch` on a present window can never start (NEW; READ).** window-judgment.ts:197-203 gives
`release-claim-and-launch` for `checkout-missing` while a claim is held, whatever the presence; the steps begin with
`release-claim` on the inspect liveness (claude-code-window-steps.ts:76-84), which for a live window is refused
`claim-active` (ep/decide.ts:283-298: not orphan, not absent, holder not ended, `expired && !alive` false). Inspect
again gives the same judgment: a loop. Reached when a checkout is removed while its target works. Fix: for a present
window holding a claim, `ask-user` (the work sits in a deleted directory), or close first and release on post-close
liveness.

### DEAD END

**E1 - a supplement to a Demand of a closed pod (NEW; READ).** `supplementAttachTarget` (requirement-board.ts:93-100)
ignores the parent Demand's pod, so status keeps naming `supplement-attach` (observation/decide.ts:364); the attach is
refused `pod-unknown:<podId>` (demand/decide.ts:363-364) for as long as the package exists. Status with that
`demandId` likewise names `demand-continuation` (observation/service.ts:1505-1515, "pod occupancy and closing are left
to the continue preview"). Nothing tells Design to withdraw and republish, nor the user that closing a pod ends the
continuation of its Demands (SKILL.md:141-144, w&p:297-319). Fix: drop the attach/continuation route when the
archive's pod is not in config, plus one sentence in step 13.

### GAP

**G1 - status names no pod step while a pod is being brought up or closed (NEW; READ).** Unregistered windows are
routed only for pods that are primary or hold an active Demand (observation/service.ts:1428-1437,
observation/decide.ts:302-308); no status action exists for `closing` (decommission, disposal, close-complete) and
verify does not fail on `pending-registration` or `disposal-pending` (observation/decide.ts:895-916). Only the pod
tool's own `next` routes these. SKILL.md:177-179 says status "holds everything" and to "prefer a new session ... after a
pod is created or closed" - that new session sees no pod work. Fix: feed `podMutationNext` for creating/closing worktree
pods into `deriveNextActions`.

**G2 - who runs a pod, and how a pod Controller claims into it (NEW; READ).** The request schema says only the main
Controller calls `wakeflow_pod` (wakeflow-pod-request.schema.json:6); no shipped sentence says so, and close retires the
pod's own Controller (desktop-flow.md:243). w&p:292-293 says the pod's Controller "claims its own package", but Step 5
(SKILL.md:77-85) never says to pass `podId`, which defaults to primary (demand contract.ts:47): a pod Controller
following the skill claims into the primary pod and delivers to the main checkout. Status does not expose the caller
window (wakeflow-caller-window.ts: identity only for self-judgment and usage). Fix: two sentences (main Controller
creates/closes; pod Controller passes its `podId`, found from its window id in status `windows[]`).

**G3 - branch dispositions are not kept and not shown (NEW; READ).** `closing.branches` lives only in config and is
deleted with the pod at close-complete (pod/svc:557-573); nothing else reads it. The close preview hides the branch
names the plan records (pod/svc:796-798; the pod result schema has no `branch`), so "show the user the plan"
(pod.md:15-16) shows repository ids only, and `git branch -d <branch>` (w&p:314-315) has no Wakeflow source. w&p:300-301
calls it "the phase that says what happened to the work". Fix: put `plan.branches` in the preview; record the
dispositions durably (or say they are transient).

**G4 - parallel pods share the Design and Test surfaces (NEW; INFER).** Pod windows reuse the primary templates' roots
(pod/dec:50-68). Two Design windows both write `drafts/requirement.md`/`landing.md` (design SKILL.md:39, 73); two Test
windows edit `harnesses/inventory.md` and `controller-checks/` (test SKILL.md:80-84). No text gives per-requirement or
per-Demand subfolders. Fix: one sentence per skill; LIVE: draft in two Design windows at once.

**G5 - a Test window launched early lacks the worktrees, silently (NEW; READ).** `--add-dir` comes from receipts at
launch; the recorded `executionDigest` ignores attached paths (ep/service.ts:1064-1068), so later product
registrations cause no drift, route or refusal - only the order in w&p:278-282 prevents it. Receipts are read for this
host only (ep/service.ts:616-626, delivery/service.ts:333-338): products registered on the other host leave the Test
window's list `receipt-missing`. Fix: include attached paths in the execution digest or check before a test delivery.

**G6 - the shipped disposal command never ran (NEW; READ).** `disposal.suggested` is `git -C <checkout> [worktree
unlock .; ]worktree remove .` (worktree-disposal.ts:28-35, 85-93); the chain removes with `git worktree remove --force
<path>` (wakeflow-scenario-acceptance.chain.ts:4561); no live round after Z12 (gate-log 13.256/13.258 predate it).
LIVE.

**G7 - pod blocker codes unexplained; occupied by an orphan (NEW; READ, low).** refusals.md:10 says preview blockers are
explained in w&p, which names none (`worktree-checkout-unknown`, owner user; `name-mismatch`; `branch-disposition-*`).
`worktree-occupied` also fires on an orphan receipt dir left by a crash after close-complete's config write (rcpt:718-733
scans every pod dir on this host); w&p:278 says "another live pod" and gives no `recover {podId: details.podId}`.

### CONTRADICTION

**C1 - the Claude disposal alternative (NEW; READ).** worktree-disposal.ts:101-102: "End the Claude Code worktree
session; Claude Code removes a worktree it created when the session ends". The value is shared by both transports
(wakeflow-workspace-host-resource-profile.ts:16-21), yet the helper, not Claude Code, creates the checkout, desktop
sessions never use `--worktree` (profile:420-422), and w&p:311 says Wakeflow never removes a checkout. Shipped in every
closing pod's status and pod result. Fix: "Retire the window, unlock and remove the checkout with git, then prune".

**C2 - "recognises a fast-forward" (NEW; READ).** w&p:303-304. Code (active-projection-facts.ts:77-83) counts a branch
merged only while the main checkout sits on another branch exactly at the pod branch tip: one more commit on the target
branch (e.g. merging the next pod) lists it again; a fast-forward into a branch not checked out in the main checkout is
never recognised. Fix: say exactly that.

**C3 - Claude names in the shared close text (NEW; READ).** w&p:312-317 names the branch `worktree-<name>` and the
refusal `worktree-branch-exists`. The Claude branch is `worktree-wakeflow-<pod>` (`<name>` is the worktree name, not the
pod name); on Codex the branch is the suggested name `wakeflow-<pod>` (codex profile:97-99) and there is no such
refusal. Fix: "the branch the registration reported", or a placeholder.

### ASYMMETRY

**A1 - desktop relaunch of a bound window has no close step (NEW; READ).** tmux `launch-and-bind` starts with `close`
when bound (claude-code-window-steps.ts:96-103); desktop does not (:150-162) and its `launch` refuses `locator-live`
while the old session is listed (desktop.mjs:473-487). Reached by `checkout-missing` with the session still open; the
test pins the desktop list (claude-code-window-presence-steps.test.ts:336-341). Fix: an `archive_session` host-tool
step (user-authorized) when bound and present, or `ask-user`.

Registered, not repeated: Codex has no `checkout-missing` (Y26); a detached checkout is still admitted and import does
not check the reported branch against the receipt (X33 remainder, K10); relative `file:` dependencies (D12);
multi-repository pods are not in the chain (D3); full window set per pod (H7).

### SIMPLIFY

**S1 - `repository-unavailable` cannot fire (NEW; READ).** pod/dec:127 blocks only at zero repositories; the config
schema requires `minItems: 1` (wakeflow-config.schema.json:262). Drop it, or make it the per-repository placement check
the gate-log planned (an absent repository root now fails only later, in the helper).

### LIVE

- L1: `checkout-missing` has never run on a host (Y26 note): remove a pod checkout with the window open and closed, on
  tmux and desktop; look at the judgment, the steps (A1, D3) and the status route.
- L2: desktop pod with a test target: does the Test session keep `--add-dir` after `claude --desktop --resume`?
  (write-deny rules do not survive takeover, X30). Look at whether Test reads the worktrees without a prompt.
- L3: close a pod with `disposal.suggested` as shipped (G6), once with a locked checkout.

## 3. Verified sound

- Create is one config CAS under the global pod lock; apply re-derives the plan and refuses `plan-drift`; same-key
  replay is `already-created`, a renamed replay `name-mismatch`.
- Window ids derive from podId + role + root; one product window per repository (first primary template); the worktree
  name `wakeflow-<name>` fits the helper's 64-character pattern; tmux session per pod.
- Registration admits a checkout only after strict porcelain parsing and filesystem cross-checks (common dir is the
  configured repository's `.git`, not the main checkout, pointer, back-pointer, HEAD); receipts are private, results
  carry no paths; a replay rewrites a missing receipt (crash between binding and receipt write).
- Receipts merge across hosts with an explicit conflict; bindings on either host block close-complete (W7, W9).
- Close-request and Demand creation serialize on the same lock; `pod-closing` blocks new Demands and continuation.
- Claims are released on cancel and required released on complete, so decommission at close meets no `claim-held`.
- An unreadable checkout (G7) blocks close, goes to the user, and recover never retires its receipt.
- Close-complete retires projections and receipt dirs on all hosts; a crash after the config write leaves an orphan
  that `recover {podId}` removes.
- `unmergedAccepted` never drops a branch on incomplete refs, survives archive until close, and the text's "merge
  commit or squash stays listed; check with merge-base or ask the user" matches the code.
- The helper refuses to reuse a branch without its checkout and reattaches only a detached checkout standing on its
  branch commit (X33); import in a worktree pod requires a branch; callbacks go to the pod's Controller.
- Planning derives the product window inside the Demand's pod and refuses a window of another pod.

## 4. First three things on a real host

1. A desktop pod end to end with a test target, driven as shipped: does the pod Controller find and pass its `podId`
   (G2), does Test read the worktrees (L2), and does Design in the pod collide with the primary's drafts (G4)?
2. Remove a pod checkout under an open window on both transports, once while the target holds work (L1: A1, D3).
3. Close a pod with an interruption after the decommissions: run `recover`, then follow `next` (D1), and remove the
   checkouts with the shipped command (G6, C1).
