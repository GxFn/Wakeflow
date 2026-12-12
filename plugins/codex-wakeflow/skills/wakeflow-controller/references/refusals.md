# Refusals by code and reason

<!-- Generated from the source by `npm run refusals:build`. Do not edit: change the code or the generator's notes, then rebuild. -->

A refusal is the tool telling you why it did nothing. Act on its `code` first; the
`reason` narrows it and `path` names the field or the state concerned. `invalid-request`
is not listed: its `path` names the field to fix, and `details.schema` (the request schema) or
`causeReason` (a rule of the record) says what is wrong. `io-failure`
and `unexpected` are failures, not refusals - the skill's rule for them applies. Preview
`blockerCodes` are explained where their tool is (`workspace-maintenance.md`, `windows-and-pods.md`,
`planning-and-delivery.md`, `review-and-completion.md`). A reason written `<like-this>` carries a value in that place.

## `concurrency-conflict` - something changed between your read and this call

A revision, a claim, a binding or a lock is no longer what the request assumed. Do not resend the same call. Read again - `wakeflow_status` (with the Demand id), or the tool's own inspect or preview - take the new revision, digest or generation from that result, and decide whether the call is still wanted. `retryable: true` marks the transient ones (a writer or a lock was busy): after reading status once, the same call may be repeated.

- **demand**: `archive-raced`, `payload-changed`, `publication`, `read-changed`, `stream-advanced`, `stream-revision`
- **endpoint**: `binding-changed`, `binding-lock`, `claim-changed`
- **evidence**: `evidence-lock`
- **governance**: `board-index-contended`, `claim-state-changed`, `claim-state-exists`, `claim-state-lock`, `pod-lifecycle-in-flight`, `pod-lock`, `publication-lock`, `stream-revision`
- **kernel**: `maintenance-busy`, `operation-scope`, `read-changed`
- **pod**: `config`
- **requirement**: `claim-state-drift`, `ledger-lock`
- **workspace**: `maintenance-gate`, `projection-contended`

## `idempotency-mismatch` - this idempotency key already belongs to a different request

If you are retrying a call whose response was lost, resend the original request unchanged with the same key - it replays the stored outcome and writes nothing. If you rebuilt the request from memory and a field differs, do not repair it with a new key: a new key is a second write. Read the stored outcome first (status, or the tool's inspect) and use a new key only for an operation that is new.

- **demand**: `request-digest`
- **governance**: `request-digest`

## `precondition-failed` - the workspace state does not allow this now

The reason names the condition; `path` names the request field or the state it concerns, and `details.blocker`, `details.blocker2`... carry every blocker of a refused preview. Resolve the condition with the tool that owns it, then preview or call again. A stale digest or snapshot means read again, not retry; a refusal about a claim or a window in use means wait or read status - never release a live claim and never edit state by hand to make a refusal pass.

- **application**: `board-unavailable`
- **configuration**: `config-authority`, `config-version-unsupported`, `ledger-root`, `ledger-root-alias`, `ledger-root-missing`
- **delivery**: `binding-changed`, `callback-phase`, `fence-mismatch`, `observation-file-content`, `outcome-missing`, `record`, `remediation-history`, `remediation-phase`, `requirement-record`, `requirement-record-drift`, `rerun-decision`, `rerun-history`, `rerun-phase`, `result-missing`, `rework-decision`, `rework-history`, `rework-phase`, `target-work-type`, `task-package-missing`, `window-session-switched`
- **demand**: `archive-conflict`, `archive-manifest-digest`, `archive-manifest-missing`, `archive-manifest-schema`, `archive-outcome`, `archive-payload-drift`, `command`, `completion`, `completion-route`, `creation-abandoned`, `decision-rejected`, `demand-authority`, `demand-root-absent`, `demand-root-drift`, `demand-root-not-directory`, `demand-root-special-node`, `lifecycle-state-undecided`, `package-authority`, `package-claim`, `package-record-absent`, `pod-lifecycle-residue`, `pod-unknown`, `publication`, `terminal-commit-mismatch`
- **endpoint**: `binding-drift`, `claim-active`, `claim-drift`, `claim-held`, `closure-blocked`, `handle-changed`, `handle-conflict`, `handle-unchanged`, `hook-evidence-missing`, `launch-intent-drift`, `locator-provider`, `observation-file-content`, `registered-at-not-monotonic`, `relocate-not-applicable`, `worktree-occupied`, `worktree-outside-workspace`, `worktree-repository-unavailable`
- **entrypoints**: `plan-drift`, `runtime-artifact-outdated`, `runtime-artifact-unavailable`, `tool-not-for-role`
- **evidence**: `capacity`, `config-authority`, `demand-authority`, `evidence-commit-missing`, `evidence-publication`, `source-changed`, `source-missing`, `source-root`, `source-type`
- **governance**: `archive-manifest`, `claim-<transition>-from-<status>`, `claim-archive-without-claim`, `claim-drift`, `claim-reclaim-other-demand`, `claim-state-chain`, `commit-id-conflict`, `commit-kind`, `config-authority`, `config-stale`, `coverage-reference-drift`, `coverage-task-package-missing`, `decision-rejected`, `demand-archived`, `demand-authority`, `event-id-conflict`, `idempotency-key-conflict`, `index-anchor`, `pod-busy`, `pod-lifecycle-residue`, `pod-publication-residue`, `recovery-demand-identity`, `recovery-plan-drift`, `requirement-member-drift`, `requirement-member-missing`, `requirement-record-drift`, `window-claimed`, `worktree-receipt`
- **kernel**: `active-layout-exists`, `active-layout-node-policy`, `active-layout-not-current`, `config-authority`, `maintenance-recovery-required`, `observation-conflict`, `observation-file`, `observation-file-content`, `observation-file-digest`, `operation-scope-expired`, `operation-scope-missing`, `operation-scope-promotion`, `operation-scope-root-mismatch`, `plan-blocked`, `plan-drift`, `writer-protocol-unsupported`
- **observation**: `demand-unavailable`, `demands-unavailable`
- **pod**: `config`, `plan-drift`
- **requirement**: `design-surface-alias`, `design-surface-root`, `plan-drift`, `record-conflict`
- **result-review**: `binding-changed`, `commit-kind`, `controller-authority`, `delivery-host`, `evidence-digest-mismatch`, `evidence-kind-mismatch`, `evidence-locator-invalid`, `evidence-member-missing`, `evidence-unknown`, `evidence-unreadable`, `fence-mismatch`, `lifecycle-<lifecycle>`, `outcome-missing`, `outcome-rejected`, `pod-unknown`, `record`, `review-unit-stale`, `task-package-missing`, `work-type`, `worktree-branch-required`
- **tasking**: `authority-reference-unknown`, `requirement-member-drift`, `requirement-member-missing`, `requirement-record`, `requirement-record-drift`, `research-demand-has-no-implementation`
- **workspace**: `binding-host`, `binding-missing`, `binding-store`, `capability`, `contribution`, `launch-intent`, `plan-blocked`, `plan-stale`, `shared-preview`, `source-config`, `window-unknown`, `worktree-receipt-missing`, `worktree-receipt-stale`

## `root-invalid` - a directory Wakeflow must hold is not where or what it should be

With `path` `$request.root` the workspace root you passed is not a canonical real directory - the reason says why (`root-not-found`, `root-symlink`, `root-type`, `root-alias`, `root-changed`; `root-scope` from a maintenance preview). Pass the workspace's canonical absolute path, not a symlink or a subdirectory. `demand-root` (the Demand's own directory) and `claim-layout` (the work-claim store) are not fixed by retrying or by hand: run `wakeflow_verify` and tell the user what it reports.

- **governance**: `claim-layout`, `demand-root`
- **kernel**: `root-alias`, `root-changed`, `root-input`, `root-not-found`, `root-symlink`, `root-type`
- **workspace**: `root-scope`

## `not-found` - the identifier names nothing here

Take identifiers only from a previous result. Read `wakeflow_status` or the board again; an archived Demand is addressed through its archive receipt.

- **delivery**: `delivery-unknown`, `envelope-unknown`, `target-unknown`
- **demand**: `demand-unknown`, `journal-absent`, `publication-absent`
- **endpoint**: `binding-absent`, `claim-absent`, `window-unknown`
- **governance**: `claim-absent`
- **kernel**: `observation-file`
- **observation**: `demand-unknown`
- **requirement**: `design-surface`, `origin-window`, `package-document`, `package-unknown`, `record-absent`
- **result-review**: `delivery-unknown`, `envelope-unknown`, `result-unknown`, `target-unknown`

## `capacity-exceeded` - a bounded size or count is full

Reduce what the request carries, or tell the user which bound was reached; do not split one record into several to get around it.

- **delivery**: `prompt-capacity`
- **governance**: `index-bytes`
- **kernel**: `public-request-bytes`, `public-result-bytes`
- **result-review**: `prompt-capacity`
- **workspace**: `projection-bytes`

## `recovery-required` - an earlier write was interrupted

Finish that operation's recovery before anything else. When `details.tool` is present it names the call that finishes it, even if you called a different tool: call it with `mode: recover` and the id the refusal gives (`operationId` = `details.operationId`; for `wakeflow_record_evidence`, `demandId` = `details.demandId`); `wakeflow_maintain_workspace` without an `operationId` means preview and apply `reconcile`. Then repeat the refused call or read status again - the next refusal or `next` names the step after. Without `details.tool`: for maintenance, `details.operationId` goes to maintenance recover and, without one, preview reconcile; a requirement publish or a Demand create that was cut short is finished by sending the same request again (once the package shows as claimed, by `mode: recover` with the id of that Demand instead); the other Demand tools and the evidence and pod tools take `mode: recover` themselves, with the operation the refusal names. See "Interrupted writes and cancellation" in `workspace-maintenance.md`.

- **demand**: `append-candidates-pending`, `claim-state-vanished`, `demand-publication`, `demand-root-restore`, `demand-root-vanished`, `evidence-publication-pending`, `lifecycle-journal-pending`, `lifecycle-journal-unusable`
- **endpoint**: `binding-store`
- **evidence**: `evidence-publication-pending`
- **pod**: `config`
- **requirement**: `claim-state-vanished`, `ledger-publication`, `record-vanished`
- **workspace**: `intent`, `maintenance-gate-residue`, `maintenance-recovery-artifact-mismatch`, `recovery-required`, `terminal-closure`

## `privacy-violation` - the request carries a private value

With `private-value` a request field holds this machine's home directory or the workspace root - an absolute local path; `path` names the field, never the value. Nothing ran and nothing was written or published. Write that field without the absolute path (a repository-relative path, or a name) and send the call again. A credential in a requirement draft is not this refusal: the publication preview reports it as a `privacy-violation:` blocker, and the draft is what you change.

- **kernel**: `private-value`

## `output-boundary` - Wakeflow withheld a result it may not publish

With `private-value` the result would have carried this machine's home directory or the workspace or ledger root; `path` points at that place in the result, never at the value. From a preview nothing was written or published: in a requirement publication preview the place is a section the summary shows, so replace the absolute path in that draft section with a repository-relative one and preview again (the same path in a section the summary does not show is recorded as written). From an apply or a recover the write may have landed: read status or the board before anything else. `public-request-bytes` means the request itself is over the boundary's size: send less. `result-schema` and `public-result-bytes` are Wakeflow's own bounds: tell the user the tool and the reason.

- **kernel**: `private-value`, `public-request-bytes`, `public-result-bytes`, `result-schema`

## Reasons where the first instinct is wrong

- `request-digest` - the key was used with a different request body. Replay the original unchanged, or read the stored outcome; never "fix" it with a fresh key.
- `stream-advanced` - the Demand's event stream moved while you worked. Read status with the Demand id and continue from what it names.
- `review-unit-stale` - the review unit changed after your inspection (a parked or escalated decision recorded on it); a corrected result refuses the old id as `result-unknown`, a decided unit as `target-phase`: then inspect again; the decision must cite the current `reviewUnitDigest`. Recording evidence or another target moving does not cause this.
- `fence-mismatch` - the report carries a claim digest that no recorded outcome of this delivery has: it was written for another delivery. The target imports with the digest from its own delivery prompt - never edit the digest to make it pass.
- `window-claimed` - the window already works on another delivery. Wait for that result or read status; do not release its claim.
- `binding-changed` - the window was replaced after this permit was issued, so its envelope can no longer be recorded against, re-armed or replayed. Unless its result was imported, prepare the target again with a new idempotency key: the replaced window gets a new envelope at once, without using up the re-arms, and the new prompt names the current binding. Only when the window was replaced other than by the steps an inspection gave (`release-claim-and-launch`, `withdraw-delivery-and-launch`) and its delivery landed or stayed indeterminate, ask the user first whether the earlier conversation is gone (it may still exist, for example archived), because after the new prepare it can no longer import its result.
- `window-session-switched` - the session start and end records show the target window (`details.windowId`) running a conversation Wakeflow did not bind - someone resumed another one there - so a prompt sent now would land in that conversation and its landing could never be shown; when any of those records cannot be read nothing is refused. The next step is the user's (`details.nextOwner`); `details.route` is the route status gives such a window. Tell the user which window it is and that the choice of conversation is theirs (`references/windows-and-pods.md`), and prepare or re-arm again once they have answered and that window runs its bound conversation again. If they say the other conversation is over or the window was closed, inspect that window with a fresh observation and follow the judgment: a window that is gone is judged absent and its steps bring it back. Do not restart, resume or relaunch the window on your own to get past it.
- `claim-held` - the window still holds a work claim, so its binding cannot be retired. Let the delivery finish or cancel the Demand first; never release a live claim to get past it.
- `claim-active` - the claim still protects work, so it is not force-released. `details` says what was seen: `orphan`, `expired`, `sessionEnded`, `endedByClear`, and `presence` from your liveness observation. A claim older than two hours is kept while its window is observed alive, and a session ended by `/clear` leaves the window running - bring that session back instead. So does a session the user left with `/resume` while the conversation resumed in its place still runs: that window is theirs to decide (`window-session-switched`), and the end counts once that conversation ends. Under desktop sessions and Codex a session end alone never releases the claim, because it does not close the window; a window observed absent does, and so does a claim older than two hours whose window is not observed alive. An orphan claim is released on every transport. `presence: unknown` with a window you believe gone means the observation did not cover it (a list cut short, or one taken for another window): take it again for this window and inspect, whose steps release the claim when that is the action. Otherwise wait for the result; there is nothing to work around.
- `pod-busy` - the pod already carries an active Demand, or an interrupted Demand publication still reserves it. One Demand per pod: complete, cancel or recover that one, or claim an unrelated package into another pod. A package that corrects the running Demand's requirement is claimed after that Demand is completed or cancelled, never beside it.
- `pod-unknown` - the pod in `details.podId`, or after `pod-unknown:` in a preview's `blockers` or in `details.blocker`, is not in the configuration: it was closed, or never was one (check the `podId` you sent). With no pod named, the Demand's own pod could not be read: read `wakeflow_status` with its `demandId`, and without one, which lists an unfinished creation as a recovery. An active Demand is only left in a closed pod by a change made outside Wakeflow - tell the user. A Demand archived there cannot be continued, so a supplement to it is never attached: status names that package with the action `pod-unknown`, owned by the user. The way out is Design's: withdraw the supplement and publish its content as a package of its own, which a pod can then claim. Never edit the configuration to bring the pod back.
- `worktree-occupied` - the checkout in the observation is still held by the receipt of another pod (`details.podId`). If status lists that pod in `pods`, it works there: give this window its own checkout, or close that pod first. Otherwise, a close of it was cut short after the pod left the configuration: call `wakeflow_pod` with `mode: recover` and `podId` = `details.podId`, which retires the leftover receipt, then register again. Never delete a receipt yourself.
- `hook-evidence-missing` - no hook record proves the session named in the observation started in that window. Launch or resume the window with the host procedure, then register again - never register a handle the host did not report.
- `lifecycle-journal-pending` - a complete, cancel or continue of this Demand was cut short. `details.tool` names which one - it may not be the tool you called; recover with it before anything else on this Demand.
- `lifecycle-journal-unusable` - a complete, cancel or continue of this Demand was cut short and its step journal is damaged, belongs to another plan, or is missing, so it cannot be replayed. `details.tool` names the recover that finishes the operation from the workspace state instead - call it with `mode: recover` and `operationId` = `details.operationId`. A continue whose event had not been written is undone: the Demand is back in its archive and can be continued again. Afterwards tell the user the journal could not be used and what the result shows; never edit or delete the journal yourself.
- `demand-archived` - this Demand is already archived as `details.outcome`, so it takes no more imports, decisions, deliveries or evidence, and nothing was written. A recovery that `wakeflow_status` names for it comes first. A `completed` Demand that is not research can be continued with `wakeflow_continue_demand`, and only when the user asks for more work on it; a `cancelled` one cannot - nothing is left to do on it. Tell the user, and do not retry.
- `archive-outcome` - the recover you called finishes the other outcome: this Demand is already archived as `details.outcome`. Nothing is left to recover with this tool; read `wakeflow_status` with the Demand id instead of retrying.
- `lifecycle-state-undecided` - the workspace state of this Demand does not say how its interrupted complete, cancel or continue ends (`details` names the Demand root, the latest archive, the package claim and the journal as observed), so Wakeflow changed nothing. This only follows a change made outside Wakeflow: stop work on this Demand and tell the user those facts; do not retry, and never edit Wakeflow's files.
- `pod-lifecycle-residue` - the lifecycle directory holds a step journal of a Demand this workspace has neither an active root nor an archive of (`details.demandId`), or an entry that is not a journal; it reserves every pod. Preview `reconcile`: its `WakeflowLifecycleJournalResiduePlan` lists it - show the user the plan and apply it once they confirm. If the plan only counts the entry as `kept` (a directory, a link, or a stage file whose writer may still be running), or no such plan appears, Wakeflow does not remove it: tell the user.
- `append-candidates-pending` - an event append on this Demand was cut short. Preview and apply `reconcile`, then repeat the call - it may then name a second step.
- `evidence-publication-pending` - an evidence recording on this Demand was cut short. Call `wakeflow_record_evidence` with `mode: recover` and `demandId` = `details.demandId` (this tool's recover takes no `operationId`), then repeat the call.
- `demand-publication` - the creation of this Demand was cut short. With `details.tool`, recover with `wakeflow_create_demand` and the Demand id. Without it the create tool itself refused (apply or `mode: recover`): a writer of that creation may still be running - wait, then send the same request again.
- `creation-abandoned` - this unfinished creation could never claim its requirement package (`details.packageStatus`: withdrawn, or claimed by another Demand), so its recover removed the unclaimed Demand root and the pod is free. Nothing is left to recover: do not retry - create from a package that is pending.
- `demand-authority` - the Demand's stored authority could not be loaded for this call, so it may be stopped on an interrupted write: read `wakeflow_status` with its `demandId` before retrying - a `demand-recovery` route there names the recover call.
- `authority-reference-unknown` - the task package cites a ledger member that the Demand's requirement packages do not contain. Use the member references the inspection of the requirement returned.
- `package-claim` - a requirement package this complete or cancel must settle is in a state the step cannot move (`details.status`), so nothing more was written. Only a change made outside Wakeflow does this: stop work on this Demand and tell the user the status; never edit the board by hand.
- `public-result-bytes` - the call ran, but its result is larger than the public bound and was withheld, so a write may already be done. Read `wakeflow_status` (or the tool's inspect) before repeating anything, and tell the user which call it was.
- `capability` - the maintenance plan was previewed with another host's maintenance capability (for example in the other host's window). Preview again in this window and apply that plan.
- `read-changed` - the file or directory at `path` kept changing while Wakeflow read it, even after reading it again (`causeReason` says how): another writer is active. It is retryable - read status once and repeat the call; never edit the file to make it hold still.
- `observation-file` - the helper observation the request points at cannot be used: it is missing (`not-found`), or it is not the plain file the helper wrote, or it is too large (`precondition-failed`); `causeReason` says which. Run the helper step again and pass the observation file it prints unchanged - never write or edit the file yourself.
- `demand-unavailable` - Wakeflow could not load this Demand, so status has no route for it; `causeReason` names what failed. It is not an interrupted write (status would name the recover): run `wakeflow_verify` and tell the user what it reports - do not edit the Demand's files.
- `evidence-locator-invalid`, `evidence-unknown`, `evidence-member-missing`, `evidence-digest-mismatch`, `evidence-kind-mismatch`, `evidence-unreadable` - the report cites evidence that does not resolve to a managed evidence record of this Demand; `path` points at the first such citation and `details.unresolvedCitations` counts them. Fix the locator in the report and import again - never edit a digest to make it match.
- `shared-preview`, `contribution` - the maintenance preview could not be put together: the host's profile, the recorded request or the host's own contribution does not fit (`causeReason` says which). Previewing again does not change it: run `wakeflow_verify` and tell the user what it reports.

## Pod preview blockers

A blocked `wakeflow_pod` preview lists these in `blockers`, some with a value after the colon. The close steps in
`windows-and-pods.md` cover `demand-active`, `window-bound` and `worktree-present`; `pod-unknown` is noted above.

- `name-reserved:main`, `name-taken` - `main` is the primary pod's name, or a pod in the configuration already has this one. Ask the user for another name.
- `name-mismatch` - this idempotency key already created a pod under another name. A new pod takes a new key; the original name with that key only replays the creation.
- `repository-unavailable` - the configuration has no product repository, so the pod would have no checkout. Add one with `wakeflow_maintain_workspace` (`reconfigure`) first.
- `pod-primary` - the primary pod is never closed; only worktree pods are.
- `branch-disposition-missing`, `branch-disposition-duplicate`, `branch-disposition-unknown` - the first close gives exactly one disposition for each repository the pod registered a checkout for, and names only configured repositories (the repository id follows the colon). Record `merged` only for a branch you saw merged; otherwise ask the user.
- `worktree-checkout-unknown` - Wakeflow could not read that repository's checkout path (permissions, a broken link), so it neither counts the checkout removed nor retires its receipt; status shows it `checkout-unknown` in `pods[].worktrees`, and the close waits for the user. Once they have made the path readable or removed it, preview the close again.
