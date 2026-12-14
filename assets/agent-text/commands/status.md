---
description: Report the Wakeflow workspace state, what is next and who owns it, and verify it strictly when something looks wrong
argument-hint: "[demand id]"
---

Report where this Wakeflow workspace stands.

Load the `wakeflow-controller` skill and follow its "Checking the workspace"
section - again whenever the status shows a `runtime.artifactVersion` or
`runtime.artifactManifestDigest` new to this session: the plugin was updated
and the copy in your context predates it.
`runtime-artifact-outdated` / `server-outdated` describe this serving
MCP process; its `next` owner follows the host - `controller` where this
Controller restarts its own window in place, `user` under desktop sessions,
where the user archives and restores the Controller session. `window-runtime-unverified` describes missing peer runtime evidence,
not a proven stale process. Follow "After a plugin update"; do not infer MCP readiness from SessionStart or Stop records.

First tool call: `wakeflow_status`, passing a Demand id if the user named one,
to attach that Demand's route or its archive receipt.

Report in the user's terms: the overall state, what is on the board (when
`board.counts.parked` is not zero, read `wakeflow_inspect_board` and name each
parked package with its trigger - only the user can say a trigger has come
true), the active
Demand and its frontier, any window that is not registered, any window whose
`attention` is `needed` (the host is waiting for the user there - a permission
prompt, a login or usage limit; an idle prompt is not one - so name it before
waiting on that window), any `legacyResidue` item (old-plugin content the user removes by
hand - name its root, path and line where it has one), any `hostAssets` entry that is not
`current`, any work claim that is held, and the next actions the result named -
with who owns each one. For a window those actions name, inspect it with a
fresh observation and say what the judgment found and what its one action is,
in the user's terms, not as helper commands. When `runtime-artifact-outdated` is yours, do that first: what an outdated server judged about a window is taken again after the restart.
`nextActions` covers the workspace. Without `demandId`, `next` accounts for the recognized caller.
Attribute Controller steps for creating or closing a worktree pod to the primary pod's Controller,
even when the pod's windows are listed or your own `next.owner` is `none`.
A window status does not name was judged from its records only, not inspected: say that no other window is named, not that the others are fine. A window's
`launchIntent` `drifted` (its registered launch values differ from the
configuration now) and the model or permission mode its `session` shows are
information, not faults: do not report them unless they ask.

An idle workspace - no Demand, nothing pending - names `requirement-authoring`
with the user as owner: say in one sentence that the next step is theirs, in
the Design window; no tutorial.

Run `wakeflow_verify` as well when the status contradicts itself, when a
delivery looked sent but no evidence arrived, or when the user asks whether the
workspace is sound. It repairs nothing; report each gate that did not pass, and
report an unavailable gate as unchecked rather than as passing.
