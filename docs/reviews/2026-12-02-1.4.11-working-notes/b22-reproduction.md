# B22 reproduction (1.4.11) - notes

Reproduce only; nothing in the repository was changed. One lab workspace was built with `wf lab create` from the
committed Claude Code artifact (1.4.11, the artifact's own manifest digest checked by the tool), a requirement was
published and a Demand created with `wf mcp call`; every experiment ran on its own copy of that lab. Each call
below is one `wf mcp call` (new stdio process). Where a refusal's `causeReason`/`details` mattered, the same tool
was also run in-process from the lab's artifact copy (identical bytes to HEAD), because `mcp call` reports only
code/reason. Node 26.13.1 throughout.

**How the crash states were made.** Neither record survives a successful call (both are retired at the end), so
each was left the way a crash leaves it: the real public tool ran in-process with an AbortSignal whose `aborted`
getter flips the first time the record (or a later write) is on disk - the technique the capability tests use. The
bytes left are exactly what the code wrote up to that check. Each crash state was validated: the intact record's
recover call completed it (`recovered`, second call `healthy` / `publication-absent`). Damage then overwrote the
record in place, mode 0600 kept: (a) zero bytes; (b) the writer's own rendering (jq reproduces it byte for byte)
with one required top-level member removed (evidence: `capturePlanDigest`; creation: `initialCommitDigest`);
(c) `garbage\n`; (d) a valid record of the same kind produced by a crash of another Demand in a sibling copy
(same program); (d') evidence only: a valid journal of the same Demand naming another evidence.

Baseline noise in every lab copy, ignored below: `host-settings-assets` fails (copied lab, status-line settings),
so the unscoped status's top `next` is `workspace-maintenance`; after applying the offered reconcile (status-line
steps only) the top `next` becomes the recovery named below (checked once, evidence (a)).

## 1. Evidence publication transaction record

- Place: `<demand root>/transactions/managed-evidence-publication.json`, the demand root being
  `.wakeflow-active/current/<demand>/`; one fixed slot per Demand.
- Path: `src/governance/evidence/managed-evidence-resource-paths.ts:28-32`.
- Writer: `src/governance/demand/managed-evidence/managed-evidence-publication-transaction-store.ts:205`
  (absent-only create), called first in `apply` (`src/governance/evidence-publication/managed-evidence-publication-application-service.ts:487`),
  order journal -> stage -> event -> final -> retire (`store.ts:274`).
- Readers: `store.ts:121-145` (strict read + schema parse); recover `application-service.ts:579-586`, store errors
  -> `journal` (`:228-236`), wrong Demand -> `journal` (`:608`), inventory digest mismatch -> `closure` (`:614-619`);
  public mapping `src/capabilities/evidence/service.ts:184-205` (anything not in the table ->
  `precondition-failed/evidence-publication`). The record-set inventory also reads it
  (`managed-evidence-record-set-inventory.ts:190-223`), which is why the root does not load while it exists.
- Status/verify: `src/governance/demand/demand-interruption.ts:889-894` routes on file presence only (content never
  read); unloadable roots are always asked (`src/capabilities/observation/service.ts:553-555`).

Crash point used: journal written, nothing else (stopped in the stage materializer). Extra point "late": journal,
complete stage and the evidence event's commit written, no final record (stopped in the index refresh).

| exp | status (unscoped / with demandId) | verify | recover, 1st and 2nd | unrelated calls | exit |
| --- | --- | --- | --- | --- | --- |
| intact | row unavailable (issue inventory), frontier demand-recovery, tool record_evidence; scoped next demand-recovery, blocker evidence-publication-pending | next demand-recovery / record_evidence, blocker `demand-recovery:<demand>`; demand-root-audit, evidence-integrity unavailable | recovered / healthy | other evidence apply refused demand-authority (not the pending signpost) | recover |
| a, b, c | same as intact | same as intact | precondition-failed/evidence-publication twice (causeReason journal, authority unknown) | other evidence apply, re-sent original apply, import: precondition-failed/demand-authority; complete and cancel preview: recovery-required/evidence-publication-pending (back to the same recover); reconcile: no step | none by tool; delete the journal |
| d (other Demand) | same | same | same, authority recoverable | same | same |
| d' (other evidence) | same | same | causeReason stage (source no longer matches); at the late point causeReason closure | same | same |
| late, c | same | same | precondition-failed/evidence-publication twice | same | none by tool, and deleting the journal does not help |

Import was probed with a well-formed request naming a non-existent delivery: on a healthy copy it answers
not-found/delivery-unknown, on every damaged copy demand-authority, so the record blocks it before the delivery is
looked up. Completing the Demand was checked as a preview only.

Manual exits. At the journal-only point, deleting the journal restores a healthy Demand: status observed, recover
`healthy`, the same evidence records again (`recorded`). At the late point, deleting the journal leaves a Demand
no tool can open: status row unavailable with no route at all, scoped status refuses demand-unavailable, recover
refuses causeReason closure, reconcile has no step. The intact journal at the late point forward-completes, so
the late state is recoverable only while the journal is readable.

## 2. Demand creation marker

- Place: `transactions/publication.json` inside the stage root `.wakeflow-active/current/demand-publication/stages/<demand>/`
  until the rename, then inside the Demand root `.wakeflow-active/current/<demand>/`.
- Path: `src/governance/demand/publication/demand-publication-paths.ts:31-50`.
- Writer: `demand-event-sourcing-publication-stage.ts:134` -> `demand-event-sourcing-publication-storage.ts:296-317`;
  sequence stage+marker -> rename -> claim -> retire (`demand-event-sourcing-publication-service.ts:88-147`).
- Readers: strict read `storage.ts:216-243` (anything malformed -> `conflict`, `:98-113`, `:239`);
  `readPendingPublication` `service.ts:255-275` (final root, then stage root), recover `:303-326`; capability
  `src/capabilities/demand/service.ts:464-477` and `:520-525` (recover reads the marker first), mapping `:327-351`
  (`conflict` -> `precondition-failed/publication`).
- Pod guard: `src/governance/demand/publication/demand-active-guard.ts:289-306` lists every `demand_*` entry under
  the stage container and `current/`, and reads each marker strictly (`:266-282`) before comparing its pod;
  a foreign `demandId` -> `pod-publication-residue` (`:279-280`). Callers: create preview/apply
  (`demand/service.ts:136-152`, rethrows anything but pod-busy), quick (`src/entrypoints/wakeflow-public-mcp-quick-demand.ts:347`),
  pod close (`src/capabilities/pod/service.ts:262-272`, `:360`), continue (`demand/lifecycle.ts:1752`, `:1989`,
  `:2224`, not exercised). The unmapped module error reaches the boundary through `translateLegacyError`
  (`src/kernel/error.ts:307`): `precondition-failed/conflict`, path `$transaction`, `details.legacyCode`.
- Status/verify: `demand-interruption.ts:875-882` - file presence in the Demand root only; the stage root is never
  asked.

Crash points: P1 marker in the stage root (stopped at its read-back); P2 after the rename, package still pending;
P3 after the claim, before the retire. Damage a-d on P2; c also on P1 and P3.

| exp | status (unscoped / with demandId) | verify | recover, 1st and 2nd | other creations | exit |
| --- | --- | --- | --- | --- | --- |
| P2 intact | row unavailable (inventory), demand-recovery / create_demand; scoped blocker demand-publication | next demand-recovery / create_demand | recovered / not-found publication-absent | main pod: create and quick blocked pod-busy; new side pod: create works | recover |
| P2 a, b, c | same as intact | same as intact | precondition-failed/publication twice (causeReason conflict); re-sent original create: same | create preview on main pod, preview and apply on a new pod, quick preview, pod close preview: precondition-failed/conflict; cancel: recovery-required/demand-publication; pod create, publish: work; reconcile: no step | none by tool; delete the whole Demand root |
| P2 d | same | same | same | create main and side: precondition-failed/pod-publication-residue; quick preview returns blocked [pod-publication-residue]; rest as a-c | same |
| P3 c | same | same, plus board-consistency fail (index-stale) | same | same as P2 c | delete only the marker |
| P1 intact | silent: overall idle, no recovery action | silent | recovered | main pod busy (pod-busy names the Demand), side pod works | recover, if the id is known |
| P1 c | silent; offers requirement-claim -> create_demand for each pending package | silent | precondition-failed/publication twice | as P2 c | delete the stage root |

Manual exits, each checked: P2, deleting only the marker makes the Demand load and look healthy (status observed,
next plan task, verify's board-consistency and demand-root-audit pass) while its package stays pending: the
package can never be claimed again (create blocked demand-root-exists) and the guard no longer sees the pod busy -
a second Demand was created on the same pod and status listed two active Demands. P2, deleting the whole Demand
root (it holds only the creation's own bytes, nothing claimed) returns a clean idle workspace and the original
create succeeds. P3, deleting only the marker gives a healthy Demand (only the board index stale). P1, deleting the
stage root lets the original create succeed.

## 3. The register's two claims

1. "status points at a recovery that refuses" - **confirmed** for the evidence journal (all damage types and both
   crash points) and for the creation marker once it is in the Demand root (P2, P3): status and verify name the
   recover, which refuses with a non-retryable precondition every time, and the lifecycle refusals point back to it.
   **Narrower/worse for P1**: a damaged marker still in the stage root makes status and verify silent (they even
   offer requirement-claim, which refuses), so no tool names the cause at all.
2. "one damaged marker fails every creation on every pod" - **confirmed, and wider**: every creation (create
   preview and apply on any pod, quick preview) and also closing a non-primary pod refuse, for all four damage
   types and all three crash points. Not affected: pod create, requirement publish, status, verify. Form: a-c answer
   `precondition-failed/conflict` (a translated module error, not a documented refusal); d answers
   `precondition-failed/pod-publication-residue` for create but only a blocker for quick.

## 4. What a fix would have to decide (questions)

- Can recover settle from workspace facts alone when the record is unreadable or foreign: for creation, claim state
  plus root location (pending -> retire the root/stage, claimed -> drop the marker); for evidence, journal-only ->
  drop it, event committed -> complete forward from the stage manifest and the event? Is the record then advisory,
  as B21 made the lifecycle journal?
- Who may delete or replace an unreadable record, after which confirmation, and does a damaged record count as
  "outside Wakeflow" (B21's `undecided`) or as a crash residue?
- Should the pod guard read a marker strictly at all, and should an unreadable marker of one Demand block another
  pod (today: yes, every pod) or only the pod it can be tied to (root identity, stage name)?
- Should status/verify look at stage roots, and should status stop offering requirement-claim while every claim
  would refuse?
- Should root loading keep failing on the mere presence of a journal (it hides the pending signpost from apply even
  for an intact journal)?
- Must the "delete only the marker" mistake at P2 (two active Demands on one pod, verify green) be detected by
  verify/board-consistency, whatever the recover fix is?
