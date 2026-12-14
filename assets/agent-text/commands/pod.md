---
description: Create a Wakeflow pod for parallel work, or close one after its branch has been merged or abandoned
argument-hint: "create|close [pod name]"
---

Create or close a Wakeflow pod.

Load the `wakeflow-controller` skill and follow its "Step 13 - Close the pod"
section; the full create and close procedure is in its
`references/windows-and-pods.md`. Load both again when the plugin was
updated since this session read them (`wakeflow_status` shows a
`runtime.artifactVersion` or `runtime.artifactManifestDigest` new to this
session): your copy predates the update.

Start with `wakeflow_status`, then call `wakeflow_pod` in preview, for the
create or close intent the user asked for. Preview changes no workspace state; show the user the plan before applying
it with exactly what preview returned.

On create: one config transaction registers the pod's window set and one
worktree intent per repository. Creating the worktrees and launching the
windows are your host actions, and each window must then be registered.
A pod is always the full set: if the user wants fewer windows, say that the
pod stays in creation and its other windows keep being named until they are
registered.
A known limit: a dependency a repository reaches by relative path outside
itself (`file:../Name`) does not resolve inside a worktree checkout. The
preview's `advisories` list the repositories this applies to - read them to
the user before applying, because that repository's own tests may not run
in the pod.

On close: no Demand may be active on the pod, and the user must have merged
or abandoned its branch. Record the branch dispositions truthfully -
never record a branch as merged that you have not seen merged - then retire the
windows, remove the checkouts, and remove the pod in that order. Closing leaves
each repository's pod branch and its exclude line to the user; say what remains.
