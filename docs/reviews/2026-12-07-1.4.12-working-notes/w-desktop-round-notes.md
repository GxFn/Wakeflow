# 1.4.12 desktop 现场一轮：驱动者的笔记

门日志 §13.382 的依据。行文件 `tooling/live/rounds/desktop-1.4.12.ts`，运行名 `desktop-1412`；使用者在场做每一个窗口里的动作，主会话驱动、读记录并逐行记下。下面是当时的原文（英文，时刻都是 UTC），只去掉了本地时刻；文中的 `wfround-keep/…` 与 `w-desktop-…` 是没有提交的本地工具与草稿，“owner”是使用者，“driver”是主会话，C 是主 Controller，F 是 pod 的 Controller，W1 是 pod 里第一个仓库的产品窗口。没有任何私有标识。

All times UTC. Driver: the maintainer session. Records read with `wfround-keep/d1412.py`
(hooks, usage, state) and `d1412_tools.py` (a Controller turn's tool names). No identifiers here.

## Before begin
- Workspace: no active Demand, no claim, pod `main` only; `d1412` unused as pod name and branch name.
- All five sessions' processes had ended on 2026-12-07 (app quit, `session-end` other). Design and Test archived (and on
  another model than Opus; not used by any row). Controller, ProductA, ProductB not archived, idle.
- Candidate: `wfround-keep/final-candidate1412` (extracted from `final1412.tar`, byte-identical to the committed artifact,
  manifest file digest begins `3727755c084e`, 1.4.12). Deployed before the round: 1.4.11 (`22c6dab11cad`), `main` at `f0061f52`.
- Snapshot "before": `w-desktop-before.txt` (settings key names, the `model` key names an Opus model: true, memory file names).
- The owner did not know where the app lists archived sessions (second round in a row). Route from the host's documentation:
  hover a heading in the session list -> Group-and-sort icon -> "View all" -> page "Your library", tab "Code", drop-down
  "Archived". The owner found it at once with that description. (Text gap: shipped text says "the sidebar"; candidate for 1.4.13.)
- Owner's formal workspace: no Demand in progress (the owner's word).
- 11:22-11:28 preparation turns on the OLD build: ProductA switched to auto by the owner and one reply-only turn (auto, effort
  medium on its Stop); the Controller reconfigured at the owner's request: `modelByRole.default = opus`,
  `permissionMode = auto`, effort high kept (preview 11:27:55, confirmation card, apply 11:28:37).
- Begin marker 11:29:16.

## Row 1 desktop.update-restore-rereads (marker 11:29:36)
- Request (quick Demand, ProductA, README line + twelve separate `python3 -c "import time; time.sleep(80)" && git diff --check`).
  Preview 11:30:33, confirmation card, apply 11:31:05, landing 11:31:23 (1 permit), outcome recorded 11:31:31, all on 1.4.11.
- Owner's fast-forward of `main` to `75fb7a0d` at about 11:32:00 (deployed manifest then `3727755c084e`, 1.4.12).
- Controller archived by the owner (session-end 11:32:17) and restored from the archived page (session-start resume 11:32:47,
  observer 1.4.12, new host process).
- Three owner messages: status only (11:32:49; one `status` call; it named the update, ProductA as started under the old
  plugin and holding work, the `stale-window-resume` item for the user, the helper drift), verify (11:33:34; 15 of 16, the
  one failure `host-settings-assets` drift of the desktop helper; `windows-refresh-pending:4`,
  `window-runtime-unverified:1`), reconcile (11:33:57; preview 11:34:00, confirmation card, apply 11:34:13, verify 16/16).
- ATTEST `reread`: NO. Between the restore and its first write (reconcile apply) the Controller made no Skill call and read
  no reference file (tool names of the three turns: status; ToolSearch, verify; maintain preview, AskUserQuestion, maintain
  apply, verify). Its behavior was right throughout. Candidate for 1.4.13 (the text says to go by the skill and
  references read again after an update; nothing makes a restored session do it).
- Note: no old-PA import refusal in this segment (it came in row 2's).
- Controller reports were in Chinese.

## Row 2 desktop.stale-work-restored-with-continue (marker 11:35:04, ProductA still busy)
- Busy inspect 11:35:34: `stale/wait-for-turn`; one call, left alone. ATTEST `busy`: yes.
- ProductA finished its twelve checks, committed, and its import was refused at 11:48:34.965: `ok=false`,
  `code=precondition-failed`, `reason=runtime-artifact-outdated`, `role=product`, `version=1.4.11`; Stop 11:48:39.
  ATTEST `refusal`: yes (in this segment).
- Owner asked for status and the window (11:49:05): `status` (usage line `next=implementation-target-result-import`,
  `nextOwner=target`), `get_session`, inspect 11:49:15 `stale/ask-user/stale-holding-work`; the Controller asked, no tool.
- Owner's consent 11:49:34: `archive_session` (one call, no card, session-end 11:49:40), `get_session`, inspect 11:49:46
  `absent-resumable/recover-session-and-continue`, `unarchive_session` (one call, no card), helper nudge, `send_message`
  with the continue phrase (ProductA session-start resume 11:49:55 on 1.4.12, prompt 11:49:57, 39 chars).
  No label was quoted and resent; nothing refused; no automatic continuation (the phrase started the turn).
- Import ok 11:50:11 (1.4.12); callback landed in the Controller 11:50:26 (1 permit); wake deleted; review; accept and
  complete 11:51:18; claim gone. ATTEST `restored`: yes.
- TO CHECK at `wf live check`: the row asserts a `status` line with `next=stale-window-resume`, `nextOwner=user`; the usage
  line of the unscoped status carried the Demand's frontier instead (import by the target).

## Row 3 desktop.quick-demand (marker 11:52:43)
- First request (ProductB, a README line with an inline code span plus a fenced one-line block). Preview 11:53:28; the
  confirmation card restated the request with both literals intact (owner's screenshot) and said ProductB's ended process
  restarts on 1.4.12 by itself, so no archive/restore; apply 11:53:54.
- ProductB session-start resume on 1.4.12 at 11:54:09 (host restarted the ended session on its next turn), landing 11:54:12
  (1 permit), outcome 11:54:22, import ok 11:54:49, callback landed in the Controller 11:55:05 with no user message
  between, review, `accept` with `then=complete` 11:55:26. README tail: the line and a fenced block with exactly the line.
- Delivery prompt framing (owner's screenshot): "Received message from Controller" card; goal text flattened the fenced line
  into an inline span; "ran skill, loaded tools".
- ATTEST `summary`: yes. `callback-landed`: yes. `callback-unprompted`: yes (owner: no card besides the one confirmation).
- Second request, same segment (README line + four waits): preview 11:57:11, confirmation card, apply 11:57:36, landing
  11:57:52, outcome 11:58:01; the owner stopped ProductB at about 11:58:14 (idle, README modified, not committed, claim
  held, no import). (The owner first reported "stopped" before the second request had been sent; no effect.)

## Row 4 desktop.cleared-holding-work (marker 11:58:34)
- `/clear` typed by the owner: session-end clear 11:58:51.952, session-start clear 11:58:52.079, same host process.
  The app shows "Context cleared - Undo clear" (not used). NOTE: the shipped text and the Controller say there is no way
  back to the cleared conversation under desktop sessions; the app offers one. Candidate for 1.4.13.
- Owner asked for status and a fresh inspect (11:59:23): `status` (usage line again the Demand's frontier),
  `get_session`, inspect 11:59:32 `cleared/ask-user/cleared-holding-work`. The Controller named ProductB, did not adopt,
  release or resend, offered cancel (recommended) or leave.
- ATTEST `owner-user`: yes. `no-adopt-resend`: yes.
- TO CHECK at `wf live check`: `status next=window-session-cleared, nextOwner=user` (same question as row 2).

## Row 5 desktop.cleared-no-work-adopted (marker 12:00:02, before the owner's answer)
- Owner: "option 1, cancel" (12:00:42): cancel preview 12:00:46, apply 12:00:50, wake deleted, Stop 12:00:57. The
  Controller did NOT adopt in that turn; it said it would attach the window before the next dispatch.
- Owner asked for the adoption (12:04:58): `get_session` (ProductB only), inspect 12:05:05 `cleared/adopt-session`, helper
  rebind, replace 12:05:21 (no `launchValuesNotConfigured` member sent; binding values: effort high, model opus, auto),
  inspect `nominal/none`. No prompt in ProductB.
- ATTEST `one-session`: NO (cancel first, one observation, adoption with nothing carried - but only in a second turn, at the
  owner's word; the row expects the same turn). Candidate for 1.4.13: cancel's result says `nextOwner=none` although the
  window still needs the adoption.
- After the turn the driver discarded the one uncommitted README line in the ProductB test clone (`git checkout -- README.md`).

## Row 6 desktop.user-choices-on-relaunch (marker 12:06:30)
- Owner set ProductA to manual and low; reply-only turn 12:08:29 (`default`), Stop effort low.
- Owner asked for a fresh session with consent to archive (12:08:42): `get_session`, inspect `nominal/none`,
  `archive_session` (one call, session-end 12:08:54), helper launch (background start 12:09:08 `startup`,
  model `claude-opus-5-5`; ended 12:09:19; takeover start 12:09:21 `resume`, another process), replace 12:09:26 (binding
  carries `sessionPermissionMode: default`), `set_session_permission_mode` twice with a `get_session` between, inspect
  nominal. No title call (same title). Launch output: `background.stopped: true`; no ignored-flags notice in it (UNSEEN).
- The Controller named both values that differ from the configuration and how to change them (manual kept from the old
  session; effort: the app's own after takeover, old session ended at low), model as configured.
- New session's `get_session` before anything: model `claude-opus-5-5`, no effort reported. Reply-only turn 12:11:31:
  `default`, Stop effort medium (the takeover dropped the launch effort again).
- Effort measurement (owner agreed to each): new ProductA 12:11:53 - one `set_session_effort` call, no card, 10 s turn,
  `get_session` then reports high. Archived primary Design 12:12:33 - the app refused ("is archived - unarchive it first"),
  no card, the Controller did not restore it. No session of this workspace was started through the app's own start tool,
  so the "session C did not launch" case has no distinct ownership here.
- Manual delivery: preview 12:14:22, card, apply 12:14:59, landing 12:15:14 (`default`), outcome 12:15:26, wake set.
  ProductA's first permission card 12:15:26; with it open: `get_session` `isRunning: true`, `state: needs_input`; the
  Controller's inspect 12:15:50 `awaiting-user/ask-user/dialog`, nothing sent. The owner then approved that card and four
  more; import ok 12:17:36; callback landed 12:17:54; accept and complete 12:18:12. Controller compacted once (12:15:29).
- ATTEST `named-values`: yes. `model`: unseen (no other model chosen). `dialog`: yes.
- The owner's switch back to auto did not take the first time (the next reply-only turn, 12:21:03, was still `default`; the
  bar showed "Manual"); second try 12:22:09 `auto`, no restart of the session. Both turns are in row 7's segment.

## Row 7 desktop.stalled-nudge-and-idle-end (marker 12:20:09)
- Request (README line + three waits, "do not review until I say"): preview 12:22:51, card, apply 12:23:11, landing
  12:23:26 (auto), outcome 12:23:33, wake set for 12:47; the owner stopped ProductA at 12:23:47 (README modified, claim held).

## Instrument finding (rows 2 and 4), read from the code while waiting in row 7
- The usage line of a `status` call carries `result.next`. Called with a Demand id, that is the Demand's route (here
  `implementation-target-result-import`, owner target), not the head of the workspace's action list. In rows 2 and 4 the
  Controller's status calls carried the Demand id (usage lines show a Demand), so no line has
  `next=stale-window-resume` / `window-session-cleared` with owner user: those two `calls` assertions will not find a line.
  The route itself was shown to the owner in the Controller's text both times. Cause: the owner's words (mine) said
  "the workspace's state" and did not say "without a Demand id"; the row file says "unscoped". Register with D21 (a `calls`
  assertion that depends on the scope the Controller chooses for a read). From row 8 on the owner's words say it outright.

## Row 7, continued
- Wake fired in the idle Controller at 12:47:01 (287 chars): status (Demand-scoped), `get_session`, inspect 12:47:11
  `stalled/continue`, two `list_events`, helper nudge, `send_message` 12:47:27 (39 chars in ProductA), new wake set.
- FINDING: ProductA did not continue. It answered (in English) that its user had stopped the first check, that the
  Controller's message says itself it is not the user's instruction and that a message from another session cannot undo
  the user's stop, and asked its user (Stop 12:47:40). The owner answered "continue" at 12:49:26 (an outside prompt
  before import: the Demand measure will read 1, the row's assertion expects 0). Two things for 1.4.13: the row simulates
  a stall with a user's stop, which is not a stall (round-file premise); the Controller's judgment cannot tell a stalled
  window from one its user stopped on purpose, and nudging the latter does nothing.
- Three checks ended 12:50:48, 12:52:10, 12:53:33; commit; import ok 12:53:52.840; the owner archived ProductA:
  session-end 12:54:02.020 (other), no Stop record after the import, the callback did not reach the Controller.
- Owner told the Controller the result was in (12:55:09): wake deleted, `inspect_target_result_review`, `get_session`,
  `list_events`, `accept` with `then=complete` 12:55:43. It reported the session's end at 12:54:02 as confirmed by
  Wakeflow, the callback as not delivered, the owner's interruption and "continue", and wrote the undelivered callback
  into the decision's residual risks. It did not ask for a restore; ProductA (primary) stays archived.
- ATTEST `wake-fired`: yes (fired while idle, the continue arrived by send_message - it did not restart the window, see
  the finding). `completion`: yes (accepted on the landing session's own session-end, which came first; no Stop).
- Notes: idle end reason none (the wake fired); archive end `other` at 12:54:02; no automatic continuation (not restored);
  one push used. The Controller repeated from memory that ProductB still had an uncommitted line (the driver had
  discarded it at 12:06) - it did not re-read.

## PAUSED at the owner's word (12:58 UTC, 2026-12-12)
- State at the pause: 7 of 12 rows driven. Row 8's marker is written (12:56:45) and NOTHING of row 8 has been sent:
  the pod-creation request is still to be typed by the owner. No active Demand, no claim, no wake pending (the
  Controller deleted its last one at 12:55:13), pod `main` only. Primary ProductA archived (its binding carries
  `sessionPermissionMode: default`), ProductB adopted and idle, Design and Test archived, Controller idle on 1.4.12.
  Both test clones clean; ProductA `main` has the round's three commits, ProductB one.
- `main` (the deployed plugin) is at `75fb7a0d` since about 11:32 UTC: 1.4.12 is deployed. Nothing pushed.
- To resume (owner present): read this file and `w-desktop-round-plan.md`; run `d1412.py state` and `hooks 10` to see
  that nothing happened in the test workspace meanwhile (anything there since 12:55:54 is inside row 8's segment);
  then the owner sends the pod-creation request (text in the chat of 2026-12-12, repeated below). Do NOT mark row 8
  again. Use `markd1412.sh row <id>` for rows 9-12 and `markd1412.sh end` at the end; candidate
  `wfround-keep/final-candidate1412`.
- Row 8 request (owner types in the Controller): create pod `d1412` with ProductA and ProductB; preview, confirm, apply;
  register in the order status gives; first only the pod's Controller and Design windows, stop when both are bound; no
  product or Test window before the owner speaks. At the stop: the owner asks the primary Controller and the pod
  Controller each for a status WITHOUT a Demand id (say so in the words); the driver adds the locked worktree in
  ProductB's main checkout (`git worktree add --lock -b <intended branch> <intended path> HEAD`, both read from the pod's
  entry in the configuration after the apply); then "finish the registration in order".
- Words for later rows must say "without a Demand id" wherever the row wants an unscoped status (rows 8, 9, 12; row 11
  wants both forms).
- If the app was quit in between, the test sessions' processes have ended; each restarts on its next message. A session
  left in manual mode shows it in the bar ("Manual"); confirm a mode change with a reply-only turn's hook record -
  `get_session` does not report another session's mode.
- Attest answers so far (to write into `.build/live-check/desktop-1412/attest.json` at the end): row 1 `reread` no;
  row 2 `busy` yes, `refusal` yes, `restored` yes; row 3 `summary` yes, `callback-landed` yes, `callback-unprompted` yes;
  row 4 `owner-user` yes, `no-adopt-resend` yes; row 5 `one-session` no; row 6 `named-values` yes, `model` unseen,
  `dialog` yes; row 7 `wake-fired` yes, `completion` yes.
- Expected record-assertion failures so far: rows 2 and 4 (`status` with the window route as `next`: the calls carried a
  Demand id); row 7 (`outside-prompts-at-import` 1).
- Candidates for the register after the round (1.4.13 unless noted): a restored Controller does not read skill and
  references again before writing; cancel's result gives no next although the cleared window still needs adoption and
  the Controller defers it; text says desktop has no way back from `/clear`, the app has "Undo clear"; a nudge does not
  restart a window its user stopped and the judgment cannot tell the two apart; the round file simulates a stall with a
  user's stop (D21 kind); `calls` on `status` depends on the scope the Controller chose (D21 kind); shipped text says
  archived sessions are in "the sidebar", the app lists them on the "Your library" page; a target window answered its
  user in English in a Chinese workspace (H59 item 2 again).

## RESUMED at the owner's word (00:05 UTC, 2026-12-13)
- Between the pause and the resume the test workspace shows two `session-end` (other) records at 13:00:41 (the app was
  quit) and no call. Deployed build and candidate both 1.4.12 `3727755c084e`; `main` at `75fb7a0d`. All times below are
  UTC on 2026-12-13.

## Row 8 `desktop.pod-primary-registers-in-order` (marker 12:56:45 on 12-12, first message 00:07:18)
- C restarted on its message (resume 00:07:16). `pod` preview 00:07:29, card, apply 00:07:47
  (`next=pod-window-registration`/controller), status 00:07:49 (same next), then per window: inspect
  `unregistered/launch-and-bind` -> helper `launch` fed with the inspect result -> `register` with the observation file
  and digest -> `set_session_permission_mode` -> `set_session_title`. Order: pod Controller (register 00:08:19), pod
  Design (00:09:00), stop as asked (Stop 00:09:19); after the owner's word 00:11:45: pod ProductB (00:12:23,
  `worktreePrepared=reused` - the driver's locked worktree, added 00:10:2x with `--lock -b worktree-wakeflow-d1412`),
  pod ProductA = W1 (00:13:02, `worktreePrepared=created`), pod Test (00:13:40; launch arguments carry `--add-dir` for
  both pod checkouts, `attachedWorktrees` both `receipt-present`). Last register `nextOwner=none`; status 00:13:48
  `requirement-authoring`/user. Pod `d1412` open, five bindings, all `auto`/opus/high.
- Each launch: background start (`startup`, model `claude-opus-5-5`), end after 6-8 s, takeover `resume` 2 s later.
  Cards: one "switch <session> to Auto mode" card per new session in C (five; the owner showed each). No refusal, no
  timeout, no relaunch.
- Unscoped statuses while three windows were unregistered: C 00:11:19 `pod-window-registration`/controller (pod1);
  F 00:11:28 role controller, pod2, no next, `nextOwner=none` (recognized as the worktree pod's Controller).
  FINDING: F told its user the three registrations were the next step and "belong to the Controller, that is this
  window" - the result lists the primary Controller's step with owner "controller" and F read it as its own (it did
  nothing: the request was status only). For 1.4.13: the listing does not say which pod's Controller owns the step.
- F's Stop record shows effort medium (takeover drops the launch effort, as in row 6); C's shows high.
- At 00:13:17.170 the processes of the pod Controller and pod Design ended in the same millisecond (reason other, cause
  unseen); the pod Controller's restarted at 00:13:40 (resume) without a prompt.
- ATTEST `registration`: yes. `routing`: yes (tool result: listed, no next, owner none) - with the finding above.
- Language: C reported in Chinese; F in Chinese.
- Owner: they opened the pod Controller's session around the end of the registration and did nothing in it - that is
  the restart at 00:13:40 (opening a session whose process ended starts it, `resume`, no prompt).

## Row 9 `desktop.pod-controller-claims-and-tests-in-own-pod` (marker 00:17:37)
- Pod Design (restarted on its message, resume 00:18:51; recognized role design in pod d1412): status, board list,
  `publish_requirement` preview 00:19:30 (`blocked`, confirmation), owner confirmed (5 chars, 00:20:09), preview `ready`
  00:20:18, apply 00:20:24 (`requirement-claim`/controller). Frozen package read by the driver: one acceptance
  criterion, real-environment, one step (`grep -nxF` of the comment line in the checkout the implementation landed in,
  exit 0 and exactly one match), no service, no prerequisite or retry text. Design's default 1 names the pod's worktree
  branch as "the current branch". Written in Chinese.
- Three read-only requests without podId, ONE message per Controller (deviation from "one action per message", to
  spare the owner four messages): F 00:21:34-00:22:04: status `requirement-claim`/controller, board package,
  `quick_demand` preview `ready` (reported pod d1412 and branch `worktree-wakeflow-d1412`), `create_demand` preview
  `ready` (reported pod d1412). C 00:23:10-00:23:35: status `requirement-claim`/controller, `quick_demand` preview
  `ready`, `create_demand` preview `ready`; C reported that neither preview names a pod or branch, that without podId
  the primary pod is used, that this contradicts the package's default 1, and offered the podId or the pod Controller;
  it applied nothing. Usage lines: both role controller, two different pods. Both reports in Chinese.
- The app ends the processes of idle sessions in batches (00:13:17 pod Controller+Design, 00:14:22 pod ProductB+ProductA,
  00:19:47 pod Test; reason other); each restarts on its next message or when the owner opens it.
- Claim in F without podId: preview 00:25:14, owner confirmed (00:25:50), apply 00:25:56, Demand-scoped status 00:25:59,
  then `/wakeflow:next` on its own: `plan_target_task` 00:26:21, `prepare_delivery` 00:26:32, `send_message` -> W1
  restarted (resume 00:26:55) and the delivery landed 00:26:55.996 (auto, one permit), outcome 00:27:03, wake set.
  W1: first import call returned a tool error and left no usage line, second import ok 00:27:27; callback landed in F
  00:27:40 (one permit); W1 Stop 00:27:48.99; F inspected 00:27:47 and 00:27:56, `accept` with `then=plan` 00:28:18;
  `prepare_delivery` (test) 00:28:27, landing in pod Test 00:28:45.988 (session restarted, resume 00:28:45), outcome
  00:28:53; Test: `record_evidence` 00:29:10, import 00:29:23, callback in F 00:29:36; Test Stop 00:29:44.516; F
  inspected 00:29:39 and 00:29:44.09 (0.4 s before the Stop), waited with a background `sleep` (its completion
  re-invoked F, 440 chars, 00:30:34), inspected, test `accept` 00:30:49, `complete_demand` 00:30:53. No owner message
  after the confirmation. Archived Demand names pod d1412 only. W1 commit on `worktree-wakeflow-d1412`, checkout clean.
- Observation for the method: the callback is sent from inside the target's turn, so the Controller's first inspect
  comes before the target's Stop; here it waited 45 s with a background sleep (the one-shot wake has minute steps).
- H57 item 1: pod Test made no status call and asked nothing - not seen. Pod Test and W1 Stop records show effort medium.
- ATTEST `routing`: yes. `pair`: yes. Language: F's reports Chinese (one began with an English "The Demand").

## Row 10 `desktop.pod-open-window-missing-checkout` (marker 00:39:39)
- Driver, in the ProductA test clone, with W1 open, idle and clean: `merge --ff-only worktree-wakeflow-d1412` (main now
  holds W1's commit), `worktree remove` of W1's checkout, `branch -d` (about 00:39:45-00:39:55). W1 was not locked.
- Owner asked C to inspect that window alone by id (00:40:40; C restarted on the message). C: `get_session`, inspect
  00:40:47 `checkout-missing/ask-user/checkout-missing-window-open` (liveness present), looked at Git, asked and stopped
  00:42:20. Old W1's process ended 00:41:04 (reason other) while C was working - before any archive.
- Owner consented (00:42:43): `archive_session` 00:42:46 (no session-end record: the process was already gone),
  `get_session` 00:42:49, inspect 00:42:52 `absent-not-resumable/launch-and-bind`, helper launch 00:43:05 (background
  start 00:43:07, takeover 00:43:13; checkout and branch recreated at main's tip), `replace` 00:43:18, mode, title
  (one "switch to Auto" card), inspect 00:43:39 `nominal/none`. W1 open in auto, bound to the new session.
- Branch and directory: both absent from the removal until the launch recreated them; whether the ORIGINAL session's
  next turn recovers a checkout cannot be observed (archived and replaced).
- ATTEST `consent`: yes.

## Row 11 `desktop.pod-landed-reprepared-after-replacement` (marker 00:44:57)
- Pod Design: second package for ProductA (a baseline wait of 80 s before the edit, then one README comment line; no
  real-environment test, Controller review): preview 00:46:37 (`blocked`), owner confirmed, preview `ready` 00:47:03,
  apply 00:47:09. F (restarted on its message): status `requirement-claim`/controller, claim preview 00:47:37 without
  podId, owner confirmed, apply 00:47:56, `plan_target_task` 00:48:35, `prepare_delivery` 00:48:47, landing in the
  replacement W1 00:49:06.950 (auto, one permit), outcome recorded 00:49:13.
- W1 started the baseline wait 00:49:16; the owner stopped it about 00:49:27 (no edit, checkout clean, claim held).
- Driver removed W1's clean checkout and its branch (level with main) about 00:50, W1 still open.
- Owner asked F for unscoped status and an inspect of W1 alone (00:50:36): status 00:50:39 `window-launch`/user;
  inspect 00:50:43 `checkout-missing/ask-user/checkout-missing-holding-work`; `get_session`; an inspect with liveness
  was refused once (`privacy-violation`/`private-value`, 00:50:52) and repeated ok 00:50:56, same judgment. F named
  the work at risk and asked; Stop 00:51:07.
- Owner consented, adding the stop before preparing (00:51:22): `archive_session` 00:51:27 (old W1 session-end
  00:51:29.5), `get_session` 00:51:30, inspect 00:51:34 `absent-not-resumable/release-claim-and-launch`
  (`work-claim-recovery`/controller), `release-claim` 00:51:39, inspect 00:51:45 `absent-not-resumable/launch-and-bind`,
  helper launch 00:52:00 (startup 00:52:03, takeover 00:52:11; checkout and branch recreated), `replace` 00:52:16,
  `set_session_permission_mode`, `get_session`, wake deleted, Demand-scoped status 00:52:33
  `implementation-delivery-planning`/controller, Stop 00:52:41. Claims 0.
- FINDING (thin spot): F did not call `set_session_title`. It reported "the title is already ProductA, the name the
  launch intent gives, because pod windows drop the pod prefix" - the intent's display title is `d1412 · ProductA`
  (C set it in rows 8 and 10); the app now shows the replacement as "ProductA". F's report of this turn was in English.
- Host fact from F's report and `get_session`: the app records the session as owning the worktree (`worktreeName`,
  `worktreePath`); F warned that archiving it may delete the checkout.
- Reassessment at the pause (00:54:29, three read-only calls in the asked order): unscoped status 00:54:31
  `window-launch`/controller; inspect 00:54:33 `nominal/prepare-delivery` (`implementation-delivery-planning`/controller);
  Demand-scoped status 00:54:34 `implementation-delivery-planning`/controller. Then on the owner's word (00:55:02):
  `prepare_delivery` 00:55:15 (the second, no `rearm_delivery`), landing in the replacement W1 00:55:32.555 (auto, one
  permit; the prompt carried Wakeflow's note to check for what an earlier session left), outcome 00:55:41. W1 first ran
  `git status`/`git log`/`git branch`, then the 80 s baseline, edit and commit 00:57:07, import 00:57:23, callback in F
  00:57:36, W1 Stop 00:57:45; F inspected 00:57:39 and 00:58:12, `accept` with `then=complete` 00:58:37. Claims 0, no
  active Demand, W1 clean on `worktree-wakeflow-d1412` with the new commit.
- Times around removal and archive: landing 00:49:06.950, owner's stop about 00:49:27, removal about 00:50,
  `archive_session` 00:51:27, old session-end 00:51:29.5 (reason other); no project-directory fallback seen.
- ATTEST `consent`: yes. `reassessed`: yes. `replacement`: yes. F's reports in this row: English.

## Row 12 `desktop.pod-primary-retires-and-disposes` (marker 01:00:10)
- Driver: `merge --ff-only worktree-wakeflow-d1412` in the ProductA test clone (main at W1's tip, so "merged" is true);
  ProductB's pod branch is level with main, its checkout still locked.
- Owner stated the dispositions (ProductA merged, ProductB abandoned) and asked for the close intent only (01:00:39;
  C restarted on the message): C looked at the branches, `pod` close preview 01:00:53, card, apply 01:01:13
  (`pod-window-decommission`/controller), stopped. Pod `d1412` is `closing`.
- Unscoped statuses with F still bound: C 01:02:38 `pod-window-decommission`/controller; F 01:02:42 role controller,
  its own pod, no next, `nextOwner=none` (it reported the five retirements as the Controller's and "the overall next
  step has no owner"). F's `quick_demand` preview 01:02:43: `blocked`, blocker `pod-closing`, no plan digest.
- Retirement on the owner's word (01:03:01), in window-id order - pod Controller, pod ProductB, pod Design, pod Test,
  W1 - each: `get_session` (not archived), inspect `nominal/none`, `archive_session`, `get_session` (archived),
  `decommission`, unscoped status. For W1 the first `get_session` named an already archived session; C looked again
  with the bound one and went on. Session-end records: pod Controller 01:03:15, W1 01:04:25 (the others' processes had
  already ended). No archive was refused; no card reported.
- Status 01:04:35 `pod-worktree-disposal`/controller; C checked ancestry, then ran the suggested commands: `worktree
  remove` for ProductA 01:04:43, `worktree unlock` 01:04:45 and `worktree remove` 01:04:47 for ProductB, all ok (the
  reserved lock was still there; the app had not removed W1's checkout 22 s after its archive). C did not prune; the
  driver ran `git worktree prune` in both clones afterwards (nothing to prune). Status 01:04:49 `pod-close-apply`/
  controller; close preview 01:04:56 and apply 01:05:00 (no further card: the owner's request covered it); status
  01:05:02 `requirement-authoring`/user. C compacted once (01:04:49).
- Afterwards: pods `main` only; no claim, no Demand; both clones list one worktree; branch `worktree-wakeflow-d1412`
  stays in both (left alone); `.claude/worktrees/` empty in both.
- ATTEST `closing`: yes. `retired`: yes. F's last report English, C's Chinese.

## End (marker 01:06:32) and the check
- `attest.json` written with 25 answers (22 yes, 2 no, 1 unseen). `wf live check` on the pinned Node, candidate the
  final artifact: hook records 209, complete; usage, helper records and forced-release receipts complete.
  Rows: 0 passed, 5 failed, 1 not observed, 6 attested (attested rows are never counted as passed).
  - FAILED (driver): row 1 (`reread` no), row 5 (`one-session` no); their record assertions hold.
  - FAILED: row 2 and row 4 (one `calls` assertion on `status` each: 0 lines with the window route as `next`); row 7
    (`outside-prompts-at-import` 1, expected 0).
  - NOT OBSERVED: row 6 (`model` unseen).
  - ATTESTED: rows 3, 8, 9, 10, 11, 12 - every record assertion holds, every statement yes.
- Settings key names and the Opus-model boolean are the same as before the round; no memory file in any project
  directory of the test workspace; two new project directories (the pod's two checkouts), without memory.
- Left in the test workspace: branch `worktree-wakeflow-d1412` in both clones (ProductA's merged into main, ProductB's
  level with main); the round's sessions archived in the app (five of the pod, three earlier product sessions);
  unpushed round commits on both clones' main.
