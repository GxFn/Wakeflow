---
description: Advance the current Wakeflow Demand through the Controller's own steps until a stop point
argument-hint: "[demand id]"
---

Advance the active Demand through the steps that belong to the Controller.

Load the `wakeflow-controller` skill and follow the "Main flow" section for
whichever step the workspace names; the planning, delivery and review depth is
in its `references/planning-and-delivery.md` and `references/review-and-completion.md`. Load it again whenever
`wakeflow_status` shows a `runtime.artifactVersion` or `runtime.artifactManifestDigest` new to this session: the plugin was updated and the copies in
your context predate it - the references too, so read them again before you use them.

First tool call: `wakeflow_status`, passing a Demand id if the user named one - in a worktree pod's Controller, that pod's own Demand unless they named another.
Its next actions are the authority on what comes next - do not infer the step
from the conversation; a window route among them is done when that window is
needed, not because it is listed (`references/windows-and-pods.md`). Pass `detail: "summary"` on these routine reads: it
lists only the windows that need handling and counts the others in
`windowsQuiet`; read the full status when a window problem needs every window.

Before each step, say in one sentence which safe operation you are about to
perform; the urge to act is a hard stop until that sentence exists. Then do the
step and continue from the `next` its result returned: it names the following
tool and `next.subject` the Demand, task and delivery it concerns; for a review
decision, inspect the unit first (Step 10) for its `targetResultId` and `reviewUnitDigest`. Read
`wakeflow_status` again only when you were woken, hold no identifier for what
comes next, or a call was refused.

Keep going while the owner of `next` is the Controller. Stop and report at the
first of these: the owner changes and nothing you own is ready (after the last
pending delivery lands it is the target windows; before a claim it is Design or
the user); the skill asks for the user's confirmation or decision; a preview
reports a blocker you cannot resolve; `next` names you with no `suggestedTool` (a result parked on a condition): say what it waits for; a call is refused with a
`details.nextOwner` other than you (`window-session-switched`: ask the user
about that window, do not retry the call); a completion or cancellation was applied, by its own call or by a decision's `thenComplete`: report the `next`
its result names and whose step it is, and do not start it (a window step is done when that window is
needed; the next requirement starts from the user). A recorded decision or a recorded
delivery outcome is a step boundary, not a stop: go on from its `next`
while it names you - the next target to plan or deliver, a review unit that
landed meanwhile, the completion (apply when nothing blocks). Nor is an escalation: hand its question
to the user at once, go on while `next` names you, and record their answer when you read it at a step
boundary. A fresh Controller session may take over at any step boundary: the state is in Wakeflow, not
in this chat; the user can queue a message at any time and you read it at the next boundary.

Report what you did, the evidence Wakeflow recorded for it, and what is now
next. If the next step belongs to the Design window or to a target window, say
so instead of doing it here.
