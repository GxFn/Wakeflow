# Does the 1.4.10 artifact read what 1.4.11 writes? - check notes (2026-12-06)

Check only: no repository file changed, no host session, all copies disposable under the session scratch directory.
Node 26.13.1 (`.nvmrc`). Every tool call went through the maintainer CLI's `mcp call` (the compiled `.build` CLI, the
same code `npm run wf -- mcp call` runs after its tsc step): artifact verified per file against its own manifest, one
new stdio process per call.

## Artifacts
- NEW: `plugins/claude-code-wakeflow` at HEAD, manifest version 1.4.11, committed bytes, not rebuilt.
- OLD: the same directory on local `main` (its tip is the commit the B4 review archived), manifest version 1.4.10,
  extracted with `git archive`. It passed the CLI's manifest verification on every call (candidate version 1.4.10).

## Fixtures
- F1, all NEW: `wf lab run --scenario dual-product --candidate plugins/claude-code-wakeflow` (passed: two Demands'
  worth of bound sessions, prompts, stops, landed deliveries, imported results, retirement), copied, then a driver
  that writes only through the NEW hook entry (`hooks/observe.mjs --wakeflow-hook-observer-v1 --host claude-code`,
  one long-lived wrapper per synthetic session so each session has its own host process id; no TMUX variables) and
  the NEW public tools. Snapshots: s1 = five windows bound again (SessionStart with source, model, mode and a
  `session_title`), a second Demand (controller-only), Alpha delivered, landed, evidence recorded, result imported,
  callback landed, not decided; Beta planned and conversed once. s2 = Stop records with effort (Controller high; Beta
  high then low, mode default). s3 = two sessions bound to nothing start and end (Controller root, Beta checkout).
  s4 = Beta relaunched (end, new start) and replaced by NEW: the binding carries `sessionPermissionMode` default and
  `sessionEffort` low.
- F2, just after an update: `wf lab create` with the OLD candidate (OLD-published helpers), then the same driver
  with OLD tools and the NEW hook entry (s1-s4, s4 replaced by OLD), plus one variant of s3 where NEW replaces Beta
  (carried values) on the OLD helpers.
- F3, control: as F2 but with the OLD hook entry (everything 1.4.10).
- Records carry absolute cwd, so each run restored a snapshot at its original path: every call set saw a fresh copy.
- Compared with a normalising deep diff (ids, digests and times masked).

## Record kinds: how produced, what OLD did
| Kind | Produced by | OLD server |
| --- | --- | --- |
| Every 1.4.11 record: `effort` key, no `sessionTitle` | NEW hook entry; input carried `session_title`, 0 of 41 records have the key (F3: 20 of 20 have it) | status hook channel 41 records, skipped 0; verify `host-hook-channel` pass; window facts (identity, projection, attention, last observation, observed mode and model, claim) equal to F3 |
| Stop with effort | NEW hook entry, `effort: {level}` | read; value ignored; s1->s2 changes only what any prompt/stop changes (count, last event, observed mode) |
| Session-end of a session bound to nothing | NEW hook entry (F3's OLD observer wrote neither of the two) | read; s2->s3 changes only the record count |
| Same, inside a resume-then-clear in one host process | NEW hook entry: bound S, resume U, U ends with reason clear, C starts with source clear | OLD status and inspect identical with or without U's end (inspect says switched / ask-user both times); NEW names `window-session-switched` (owner user) only when U's end is there |
| Binding with carried session values | NEW `replace` | read; status `changes` [] (OLD lists changes only when the digest drifts); inspect launch arguments use configured mode `auto` and effort `xhigh` where NEW uses `default` and `low` (same from s2 on, from the records alone); an OLD `replace` of that binding drops both names (binding file before/after), after which NEW falls back to the configured effort |
| Landing, callback and completion records | NEW hook entry in F2, OLD tools | OLD accepted them: `register`/`replace` took NEW SessionStart records as evidence, the delivery outcome was accepted from the NEW landing prompt, the import committed on the NEW Stop, the review inspection shows the callback landed and completion confirmed |
| Demand that used the test-contract replacement | not produced | not repeated (needs a full Test walk with a harness-defect decision, no lab scenario has it); the B4 review measured this OLD commit: that Demand only is refused |

## OLD vs NEW on the same copy (F1 s4; s1-s3 show the same set)
- status: OLD `runtime.artifactOnDisk` superseded, `next` runtime-artifact-outdated, subject 1.4.11, owner
  controller; NEW same / workspace-maintenance (a lab settings drift both see). With `demandId` both name the same
  route frontier; OLD puts runtime-artifact-outdated first in `nextActions`. Cause: session-start records stamped
  1.4.11. Proof: F3 says same; an F2 copy with every session-start record removed says same and passes the gate.
  Predicted: README sentence on updates, L02 step 3 (and D2 for the superseded axis).
- verify: OLD fails `runtime-artifact` (`server-outdated:1.4.11`, same cause), `artifact-older-than-stream`
  (`stream-newer:1.4.11`: Demand streams a 1.4.11 server wrote; absent in F2 where OLD wrote them; predicted, L02
  writer stamps) and `host-settings-assets` (`tmux.mjs:drift`: helpers a 1.4.11 reconcile published; absent in F2;
  predicted, review item 5 helper row). `host-hook-channel` passes: review item 9 holds for that gate.
- inspect, all five windows, with a tmux pane observation and without: same judgment, claim, binding and locator;
  OLD has no `launchValues`; Beta's launch arguments as in the table.
- `wakeflow_inspect_target_result_review` (the read that lists the target session's prompts from the records):
  identical.
- No window is reported stale, absent, switched or cleared differently by the OLD server.
- The order of two route frontiers differed between fixtures only by target id order; both servers agree on any one
  copy.

## Step 5: OLD prepares a delivery to Beta, whose records the NEW observer wrote
- F1 s4 (helpers republished by 1.4.11): refused `precondition-failed` `host-asset-drift`; NEW on the same copy
  issues. The helpers are the cause, not the records (next point).
- F2 s3 (Beta's first binding, NEW records with effort and the unbound ends) and the F2 variant (binding carrying
  values from a NEW replace): issued, `send-prompt-to-window` to the current binding. Against F3's prepare the only
  differences are the superseded runtime and the frontier order. NEW on the variant: `host-asset-drift` (OLD
  helpers), expected until its reconcile.
- In-place update, emulated (OLD server started from a scratch copy, NEW bytes copied over that copy while it ran):
  status, verify and inspect still answer and read every record; prepare refused `runtime-artifact-outdated`, the
  documented guard (L02 step 4, D1).
- OLD reconcile preview on F1 s4: blocked `runtime-artifact-outdated:1.4.11`, owner user (F3: ready), so an old
  server cannot put its 1.4.10 helper back over the 1.4.11 one.

## Beyond what the plan says
- The records themselves neither lock nor mislead a 1.4.10 window: all read, none skipped, same window facts.
- Not in plan section 8, all with a named exit: (a) after a 1.4.11 reconcile, an old server on a side-by-side
  install cannot prepare (`host-asset-drift`), while its status already says runtime-artifact-outdated, so the exit
  is the restart the text names; (b) an old server's inspect ignores the session choices and its `replace` erases
  carried names (the review predicted it, S4 / H20; section 8 names only the desktop text); (c) the review's "status
  lists them in `changes`" happens only after a configuration change moves the digest, not observed here.
- "A reader from 1.4.10 tolerates": confirmed. "A reader from 1.4.9 refuses": not checked (no 1.4.9 artifact here).

## Could not produce or run
- The test-contract replacement Demand (cited above, not repeated).
- Desktop transport (the lab uses the default tmux transport; no desktop session observation), Codex, Notification
  records, any real host session. The effort input shape comes from the observer code, not from a host.
- The OLD server ran from its own intact directory, which is the versioned (side-by-side) install; the in-place case
  is covered only by the emulation above.
- Left behind: two lab receipt directories under `.build/labs/` (git-ignored, they hold local paths) and the compiled
  tooling under `.build/`; the scratch copies can be deleted.
