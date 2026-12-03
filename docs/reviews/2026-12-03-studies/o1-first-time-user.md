# O1 - Wakeflow read by someone who has never used it

Read-only, committed state (`HEAD` of `dev/1.4.11`; the two files `git status` lists that matter here,
`windows-and-pods.md` source and `open-items.md`, were read with `git show HEAD:`). Sources: the four rendered
READMEs, the five Claude Code commands, the skills and references as they tell each window what to say, and the
root `README.md` (the GitHub page the marketplace entry links to, and the only place an install command is written).
Paths are repository paths; `plugins/cc/` = `plugins/claude-code-wakeflow/`, `plugins/cx/` = `plugins/codex-wakeflow/`.
READ = seen in text or code; INFER = follows from what was read; LIVE = only a real host can settle it.

## 1. Journeys

Columns: what the user sees · what they must do or decide · what they must already know · where that is written
(or "nowhere") · the natural wrong thing and what follows.

### J1 Install and first start

| Step | Sees | Does / decides | Must know | Written | Natural wrong thing |
| --- | --- | --- | --- | --- | --- |
| Find install | plugin README "Install the plugin for your agent host" (`plugins/cc/README.md:83`) | type the marketplace commands | `/plugin marketplace add GxFn/Wakeflow`, `/plugin install wakeflow@gxfn`; Codex `npx codex-marketplace add ...` | root `README.md:98-109` only; neither plugin README; Codex update says "run the same `add` command you installed with" (`plugins/cx/README.md:153-154`) without it | reads only the plugin README: stuck at step 1 |
| Read requirements | root README "For the Claude Code edition, `tmux`: the fleet lives in tmux windows" (`README.md:85`); marketplace entry "tmux-resident fleet" | install tmux, or not | desktop transport needs no tmux | plugin README `:91-93` says "either tmux or the desktop app"; root README and marketplace text do not | desktop user installs tmux needlessly, or believes desktop is unsupported |
| Node | "Node 26.13.1 or later below 27 ... refused with one line on stderr" (`plugins/cc/README.md:87-91`) | check which `node` the host starts | where stderr is (`/mcp`); that a current package-manager `node` may be 27 | nowhere says how to see the refusal | host starts Node 27/25: no Wakeflow tools at all; the agent is told to "ask them to reconnect it" (`SKILL.md:209-210`) - a loop (G4) |
| Codex extras | "Open `/hooks` and trust Wakeflow's four hooks ... by their definition hash" (`plugins/cx/README.md:131-136`) | trust four hooks | what a definition hash is; that the workspace must exist as a Codex project | project: nowhere (the Controller "resolves the existing outer workspace project", `plugins/cx/.../windows-and-pods.md:31`) | no project for the folder: thread creation has nothing to resolve (INFER, LIVE) |

### J2 Initialise a workspace

| Step | Sees | Does / decides | Must know | Written | Natural wrong thing |
| --- | --- | --- | --- | --- | --- |
| Start | "start `claude` in the workspace directory ... run `/wakeflow:init`" (`plugins/cc/README.md:135-136`) | pick a new directory, not a product repo | it must be its own Git repo, not inside a product repo | README `:97-102`; agent offers `git init` | starts in a product repo root: refused, explained |
| Preflight | text promises tmux/node/claude problems are named "before the first tool call" (`first-run.md:20-29`) | install what is missing | - | the helper it names is published by maintenance (`README.md:141-142`), so it cannot run before apply (READ: no helper file in the plugin) | missing tmux surfaces only after the workspace is written (INFER) (G4) |
| Questions | program name, repositories, surfaces, storage, language, hosts, transport (`first-run.md:31-59`) | answer six topics | what owner-managed vs managed-block means; tmux vs desktop | asked in plain words with recommendations | fine; "hosts" block is mentioned once |
| Transport | "propose the one this session's surroundings support" | choose tmux or desktop | desktop needs a subscription sign-in and the app open | README `:146-149` | - |
| Trust (desktop) | one question listing folders to trust; one approval card per folder (`desktop-flow.md:32-46`) | say yes; click cards | that the card is safe to approve | asked in plain words | declines: told to open folders themselves |
| Trust (tmux) | an `attach` command; "accept the dialog where one is shown" (`windows-and-pods.md:18`) | open a second terminal, attach, accept dialogs, keep setup session open | that the attach goes in another terminal tab | nowhere explicit (G21) | `/exit`s the setup session to get a shell: helper adoption recovers (`windows-and-pods.md:18`) |
| Card | handover card (`first-run.md:103`, `claude-code-agent-text-profile.ts:349-372`) | read once, close setup session | that the card is not repeated | card only; README `:43-46` | keeps typing in the setup session: it has every tool (role gate does not narrow at the root, `wakeflow-caller-role-gate.ts:148-149`) but is not the bound Controller (G10) |

### J3 First small request through `/wakeflow:quick`

| Step | Sees | Does / decides | Must know | Written | Natural wrong thing |
| --- | --- | --- | --- | --- | --- |
| Where | README "`/wakeflow:quick` turns one sentence into a small Demand" (`:76`) | type it in the Controller window | which window | nowhere (G10) | types it in Design: tool hidden there, Design says it cannot; in a fresh root session: runs unbound (INFER) |
| Fit | "one repository, one implementation task, nothing ... a separate test target" (`quick.md:9-12`) | phrase a small change | quick is always controller-only (`planning-and-delivery.md:249`) | Controller text only (G8) | asks "and test it in staging": sent to Design |
| Busy | `pod-busy:<demandId>` relayed if a Demand runs (`planning-and-delivery.md:248`) | wait or open a pod | one Demand at a time per window set | nowhere in README (G22) | retries; same refusal |
| Confirm | title, goal, criteria; "ask once" (`quick.md:22-23`) | yes/no | that the product window will commit on the repo's checked-out branch | nowhere (G2) | confirms on `main` with local edits: commits land there (INFER) |
| Result | attention lines and the archive page (`review-and-completion.md:357-364`) | nothing | that nothing was pushed | Controller-only sentence `review-and-completion.md:342-343` (G2) | assumes it shipped |

### J4 A full requirement through Design

| Step | Sees | Does / decides | Must know | Written | Natural wrong thing |
| --- | --- | --- | --- | --- | --- |
| Talk | Design asks one consequential question at a time (`requirement-package.md:23-26`) | answer | nothing special | - | - |
| Testing | a testing decision `controller-only` / `real-environment` / `not-applicable` in the summary (`requirement-package.md:234-241`) | accept Design's recommendation | what each mode means for them: whether a Test window runs, what environment it needs | Design recommends real-environment for runtime behaviour; README "Daily use" never mentions Test (`plugins/cc/README.md:48-60`) (G8) | accepts `controller-only` for runtime work without knowing no independent test runs |
| Confirm | summary "verbatim", up to 24,000 code points (`requirement-package.md:328-334`); `ac-N`, `cd-N`, `da-N` lists | confirm | the parsed criteria are the contract; completion checks the list, not the non-goals (`review-and-completion.md:383-386`) | nowhere for the user (G23) | skims a two-screen page (I20) and confirms |
| Plan review | README promises a second confirmation "on the task plan when the package asks for it" (`:62-63`) | ask for it | it exists only when Design publishes with `taskPlanReview: "user"` (`requirement/service.ts:446`) | no shipped text names the field; Design never offers it (G9) | waits for a plan confirmation that never comes |
| Publish | "the package is on the board and the Controller claims it next" (`wakeflow-design/SKILL.md:107-108`) | go to the Controller and say something | nothing wakes the Controller; which phrase moves it | card: "come back ... `/wakeflow:status` answers what is next" (`first-run.md:103`) - status only reports (`status.md:20`) (G1) | waits in Design; or runs `/wakeflow:status`, reads "next: claim, owner controller", waits again |

### J5 Watching a Demand run and being asked

| Step | Sees | Does / decides | Must know | Written | Natural wrong thing |
| --- | --- | --- | --- | --- | --- |
| Run | Controller reports each delivery and ends its turn (`next.md:41-43`) | leave it | callbacks wake the Controller; it arms a one-time wake-up (`planning-and-delivery.md:373-385`) | Controller text only | types "status?" every few minutes: harmless, read at next boundary (`next.md:38-39`) |
| Markers | tmux: green `+` working, red `?` "waiting for you" (card) | watch the list | `?` is set only for a permission prompt (`claude-code-hook-observation.ts:88-91`) | card says otherwise (G5) | Controller asked an escalation question, no mark: the Demand waits unseen |
| Parked question | one message with every open question, options, recommendation (`planning-and-delivery.md:157-169`) | answer in the Controller | answering moves nothing until the Controller records it | - | answers in the product window: declared as outside instruction, not recorded |
| Escalation (rework brake) | accept with risks / one more rework / cancel, with a recommendation (`review-and-completion.md:233-237`) | choose | - | answerable | - |
| Escalation (wrong test step) | `replace-test-contract` / `keep-test-contract`, one cut line per step (`review-and-completion.md:208-217`, `test-execution.md:138-143`) | choose | what the contract and the step said; the user never saw the contract (13.338) | nowhere (G14) | picks by token name |
| Parked package | status names it with its trigger, "only the user can say a trigger has come true" (`status.md:20-23`) | say it came true | that activation is done in the Design window | Design skill only (G20) | tells the Controller: not its tool |
| Closing question | "should any of these answers hold from now on?" (`review-and-completion.md:366-375`) | pick answers | - | answerable | - |

### J6 Something going wrong

| Step | Sees | Does / decides | Must know | Written | Natural wrong thing |
| --- | --- | --- | --- | --- | --- |
| Window closed | Controller restores it when needed, says so in one sentence (`windows-and-pods.md:85-90`) | nothing | - | - | - |
| `/clear` in a window | tmux: adopted, or `--undo-clear` when holding work; desktop holding work: `ask-user` / `cleared-holding-work`, "no way back ... Cancelling the Demand releases the claim" (`desktop-flow.md:157-163`) | decide with no listed options | when `/clear` is safe | nowhere for the user (G7; X38, K21) | `/clear`s a busy product window on desktop: the Demand must be cancelled |
| Switched conversation | "running another conversation; the choice is yours" (`windows-and-pods.md:124-149`) | `/resume` back or keep | what `/resume` is | explained | - |
| Permission prompt | "window X is asking" (`planning-and-delivery.md:368-371`) | answer there | which answer keeps the flow going (e.g. allow reads outside the working dir) | nowhere (G16) | denies: target reports blocked |
| No auto mode | README: "If your account has no auto mode, ask the Controller to set ... `acceptEdits`" (`:177-180`) | know their account | how to tell | nowhere; detection undescribed (G17, LIVE) | windows fail to start or stop on every command (INFER) |
| Usage limit | status may name `attention` "a login or usage limit" (`status.md:24-26`) | wait for reset, then restart work | that 4+N sessions draw on one plan; nothing resumes after reset; say "continue" in the Controller | nowhere (G6; A7 partly) | waits; nothing happens |
| Plugin update | README "Updating" (`:206-223`); desktop: "archive the Controller session, restore it and send it a message" | follow | where archived sessions are | README + `desktop-flow.md:252-263` | - |
| Long output (tmux) | a long summary or report in a tmux pane | scroll back | `Ctrl-b [` copy mode; the helper sets no mouse option (`tmux.mjs` HEAD, `SESSION_STATUS_OPTIONS`) | nowhere (G11) | wheel-scrolls: no scroll; in many terminals arrow keys reach Claude's input and recall old prompts, so the next `deliver` refuses `input-not-empty` (INFER, LIVE) |
| Tools missing | agent says the tool server is unavailable, "reconnect it" (`SKILL.md:209-210`) | reconnect | the real cause is Node's range, visible in `/mcp` | README `:87-91` only (G4) | reconnects; fails again |

### J7 Finishing, pushing, the next piece of work

| Step | Sees | Does / decides | Must know | Written | Natural wrong thing |
| --- | --- | --- | --- | --- | --- |
| Archive | attention lines + page under the ledger (`review-and-completion.md:357-364`) | read | which commits, on which branch, unpushed | nowhere for the user (G2) | believes it shipped |
| Push / merge | nothing | push themselves | that it is theirs; primary pod committed on the current branch (`craft.md:134-138` covers only worktrees) | Controller-only `review-and-completion.md:342` | asks the Controller to push: no text says whether it may (INFER) |
| Pod close | "after the user has merged or abandoned the pod's branch" (`pod.md:27-31`) | merge `worktree-<name>` in each repo | that merging is theirs and comes first | README `:109-113` names the branch, not the merge (G19) | asks to close: refused or asked |
| Next piece | idle status: "the next step is yours, in the Design window" (`status.md:38-40`) | go to Design | whether to start windows afresh | Controller-only "prefer a new session per Demand" (`SKILL.md:177-179`) (G7, K21) | keeps one ever-growing conversation per window |

### J8 Coming back the next day with everything closed

| Step | Sees | Does / decides | Must know | Written | Natural wrong thing |
| --- | --- | --- | --- | --- | --- |
| tmux, machine on | card: "the same `attach` command, the sessions outlive the terminal" | type it | the command (shown once, on the card) | card only (G12) | forgot it; no place to look it up |
| tmux, after reboot | `tmux attach`: no server | `claude` + `/wakeflow:init` | that init revives windows | README `:188-193` (added in B5); not on the card (G12) | opens `claude`, says "continue": an unbound root session drives the Demand; callbacks go to the bound Controller (INFER, LIVE) (G10) |
| Desktop | sessions in the sidebar group | message the Controller | sending a message restarts a session | card | opens a "new session" in the folder and works there: unbound (G10, INFER) |
| Codex | "resume the existing chats" (`plugins/cx/README.md:155`) | find the Controller thread | windows are threads in a project | Codex card only; README nowhere (G18) | - |

## 2. Findings, ranked by likelihood x how stuck

All NEW unless a register id is given. Classes as in the brief.

1. **G1 GAP - publishing does not move the Controller, and nobody tells the user what to type.** Design ends with
   "the Controller claims it next" (`assets/agent-text/skills/wakeflow-design/SKILL.md:107`); the card sends the user to
   `/wakeflow:status`, which only reports (`assets/agent-text/commands/status.md:20`); README calls `/wakeflow:next`
   "takes the next step" although it runs to a stop point (`assets/agent-text/README.md:76`). Every full Demand hits it. READ.
2. **G2 GAP - where the work lands.** Product windows commit in the main checkout on whatever branch is checked out
   (a pod on `worktree-<name>`); nothing is pushed. The user is told neither before the quick confirmation, nor in Design,
   nor at archive; "merging and pushing are outside Wakeflow" is a Controller-only line (`review-and-completion.md:342`).
   H12 records "commit to the current branch" as the norm. READ (text), INFER (consequence).
3. **G3 CONTRADICTION - the first page a newcomer reads.** Root `README.md:41-43` "an agent window you launch", `:56-57`
   "In the Controller window, ask to initialize ... launch the windows it asks for", `:85` tmux required, `:136-138`
   "managed block in settings.local.json", `:154-155` update "through the tmux helper"; the marketplace description says
   "tmux-resident fleet". The plugin READMEs, which are right, carry no install command. READ.
4. **G4 DEFECT/GAP - a wrong Node is a silent dead end.** The first-run preflight is ordered "before the first tool call"
   (`first-run.md:20-29`) but names a helper that only maintenance publishes; with Node outside the range the tool server
   never starts and the stop condition says "ask them to reconnect it" (`SKILL.md:209-210`). The refusal is on stderr the
   user never sees. READ; likelihood of a too-new package-manager Node is INFER.
5. **G5 CONTRADICTION - the tmux `?` does not mean "waiting for you".** It is set only for `permission_prompt`
   (`src/hosts/claude-code/claude-code-hook-observation.ts:88-91`); the card says "a red `?` means it is waiting for you,
   nothing means idle" (`claude-code-agent-text-profile.ts:359`). Escalations, parked questions, the quick confirmation and
   the closing question all show nothing. I15 D6 meant `?` for login and quota too; the code does not. READ.
6. **G6 GAP - usage limits.** 4 + one session per repository run on one account; when a limit stops them, nothing resumes
   (`planning-and-delivery.md:357-359` "a stopped turn does not resume on its own"); the user is not told to say
   "continue" in the Controller after the reset. A7 covers observability only, never verified with a real notification. READ/INFER.
7. **G7 GAP/ASYMMETRY - `/clear` and fresh sessions.** Nothing tells the user when `/clear` is safe; on desktop a cleared
   product window holding work leaves cancelling the Demand as the only exit (`desktop-flow.md:157-163`, X38). Context
   growth per window is K21 (1.5.0). READ.
8. **G8 GAP - testing modes are invisible to the user.** README "Daily use" omits the Test window; the summary shows the
   mode token; quick is always controller-only (`planning-and-delivery.md:249`) and the user is not told at confirmation.
   Gate-log 13.338 point 6 (no register id). READ.
9. **G9 CONTRADICTION - "confirm twice" is unreachable.** README `:62-63` promises a plan confirmation "when the package
   asks for it"; that needs `taskPlanReview: "user"` in the publish request, which no shipped text names, so Design never
   offers it and the user cannot ask for it by name. Register D4 notes the scenarios never reach this branch. READ.
10. **G10 GAP - which session is the Controller.** Commands show in every window; a session started at the workspace root
    (the kept setup session, a new terminal, a desktop "new session") gets every tool (`wakeflow-caller-role-gate.ts:148-149`,
    `:116`) yet is not bound, while callbacks go to the bound Controller (`desktop-flow.md:170-172`). INFER; LIVE.
11. **G11 GAP (LIVE) - tmux scrolling.** No mouse option, no copy-mode hint; long summaries cannot be scrolled with the
    wheel, and arrow keys reaching the input box would make `deliver` refuse `input-not-empty`. INFER.
12. **G12 GAP - coming back.** The card's "how to come back" omits the reboot case README `:188-193` now covers; the attach
    command is shown once and written nowhere the user can look it up. READ.
13. **G13 GAP - raw vocabulary.** `windows-and-pods.md:109` "tell the user which window and the `reason`" (e.g.
    `cleared-holding-work`); `status.md:22` "the active Demand and its frontier"; README shows `runtime-artifact-outdated`,
    `windows-stale:<n>`, `host-hook-channel`, `records-0`, `legacyResidue`, `leftBehind`, `gitignore-git-repository`,
    `hosts.claude-code.launch.permissionMode` without a gloss; "Demand" is never defined. READ.
14. **G14 GAP - an unanswerable question.** The harness-defect escalation asks replace or keep a test contract the user
    never saw, from one cut line per step (`test-execution.md:140-143`). Rare, but fully stuck. READ.
15. **G18 ASYMMETRY - Codex README.** Never says a window is a thread in a Codex project for the workspace, that such a
    project must exist (`plugins/cx/.../windows-and-pods.md:31` "resolve the existing outer workspace project"), or what
    the user does in the app; First run step 2 lists only Claude Code transports. E1/E4 partly. READ.
16. **G16 GAP - one-time host questions.** The Controller names the asking window but no answer is recommended
    (`workspace-maintenance.md:136-138`). READ.
17. **G17 GAP (LIVE) - "if your account has no auto mode".** The user must know it; how the absence shows is undescribed.
18. **G19 GAP - pods.** Merging `worktree-<name>` before close is the user's, the reverse of the primary pod's direct
    commits; README names the branch only. READ.
19. **G20 GAP - parked packages.** Status asks the user to say a trigger came true but not that Design activates it. READ.
20. **G21 GAP - tmux bootstrap needs a second terminal** while the setup session stays open; adoption covers the mistake. INFER.
21. **G22 GAP - one Demand at a time** per window set is not in the README; quick returns `pod-busy:<id>`. READ.
22. **G23 GAP - the criteria are the contract.** The user is not told the parsed list is what is built, tested and
    checked at completion, while the "one-page" summary may run to 24,000 code points (I20). READ.
23. **G24 README EN/ZH.** No content difference in either host's pair (section-by-section check of code spans). The
    Chinese text mixes `ledger` (`:13`, `:51-52`) with `账本` (`:27`, `:184`), `支撑面` with `面`, and leaves
    `reconcile`, `stale`, `accepted` in English (`:146`, `:156`, `:219`). READ.
24. **G15 (part of G7) DEAD END on desktop** - `cleared-holding-work` lists no option short of cancelling. X38.

Verified sound for a newcomer: the init conversation (plain questions, recommendations, preview before apply); desktop
trust asked once with consequences; a closed or archived window is restored without asking; a switched window is left to
the user with the two ways back explained; typing into a product window is declared, not silently followed; the README's
plugin-update steps for both Claude transports; the deactivation section; the rework-brake escalation's three options.

## 3. The ten sentences to add or change first

1. `assets/agent-text/skills/wakeflow-design/SKILL.md:107` (step 4), replacing the last sentence: "Tell the user the
   package is on the board and that the Controller does not notice it by itself: they switch to the Controller window and
   say "continue" (on Claude Code, `/wakeflow:next`), and from then on it keeps going until it needs them."
2. `assets/agent-text/README.md` after `:60` (and zh): "Nothing wakes the Controller when Design publishes: go to the
   Controller window and say "continue" (`/wakeflow:next`); it then runs until it needs you, and each window that
   finishes wakes it again."
3. Same place: "A product window commits in your repository's current checkout, on the branch checked out when the work
   starts (a pod uses its own `worktree-<name>` branch); Wakeflow never pushes or merges, so check out the branch you want
   before you confirm a requirement."
4. `review-and-completion.md:357` (archive report): "Then name, per repository, the commits the accepted results made,
   the branch they are on, and that nothing was pushed: pushing and merging are the user's."
5. Card, `claude-code-agent-text-profile.ts:359`: "a red `?` means a window stopped at a permission prompt; a question
   the Controller or Design asks you shows no mark, so look at the Controller after each report -
   `.wakeflow-active/index.md` opens with what waits on you."
6. `assets/agent-text/README.md`, new paragraph under "Daily use": "Every window is its own session on your account - a
   workspace with three repositories runs up to seven - so a Demand uses your plan's limits faster than one chat; when a
   limit stops the windows, nothing resumes after it resets until you say "continue" in the Controller window."
7. Same README section: "Between Demands you may `/clear` any window; the Controller adopts the new conversation. Do not
   `/clear` a product or Test window while it works on a delivery: under desktop sessions that delivery cannot be
   recovered and the Demand has to be cancelled."
8. `SKILL.md:209-210` (stop conditions), replacing "(ask them to reconnect it)": "(ask them to open `/mcp` and read the
   server's error: "outside the supported range" means the host starts a Node other than 26.13.1 or later below 27, or
   24.22.3 or later below 25 - reconnecting will not help)"; and move the `first-run.md:20-29` preflight to "right after
   apply", checking `tmux` and `claude` by name before the first tool call.
9. `assets/agent-text/README.md:48-60`: "Design asks how the work will be checked: `real-environment` means a separate
   Test window runs one check per acceptance criterion after the implementation is accepted; `controller-only` means the
   Controller checks it alone - every quick Demand is `controller-only`. Ask for real-environment when you would check the
   change by running it."
10. Either delete "and once on the task plan when the package asks for it" (`assets/agent-text/README.md:62-63`, zh), or
    add to `wakeflow-design/SKILL.md` step 3: "Ask once whether the user wants to see the task plan before work starts;
    if so, publish with `taskPlanReview: "user"` and say the Controller will show it."

Next in line: the card's reboot sentence ("after a restart, start `claude` here and run `/wakeflow:init`; it brings
the windows back and prints this command again"), a tmux scroll line (`Ctrl-b [`, arrows or PgUp, `q`), "type these
commands in the Controller window" in Entry points, and one Codex README paragraph on projects and threads.

## 4. Better said by the tool at the moment than by documentation

- **Design's publish result**: the Design window says the "go to the Controller and say continue" sentence itself (1),
  since no daemon and no Design-to-Controller wake exists.
- **Quick preview and Design summary**: the Controller (or the preview result) names the repository's checked-out branch
  and any uncommitted changes before asking; status already reads repository pointer facts.
- **Archive and idle status**: commits per repository, branch, "not pushed"; an idle status could list unpushed commits
  the archived Demands made, as it already lists a pod's unmerged branches.
- **The `?` marker**: a Controller turn that ends while the route's owner is the user could mark its own window (the
  Stop hook knows the binding); otherwise a waiting question is invisible under tmux. Design choice, not text.
- **`/clear` in a window holding work**: the SessionStart(clear) hook of a bound window that holds a claim could put one
  line in front of the user in that window - what was cleared and the way back - instead of a README warning.
- **Wrong Node**: only `/mcp` shows the launcher's line; the agent's stop text must point there (8).
- **After a usage-limit reset or a reboot**: the first Controller turn after a gap reads status, names stopped windows
  and the attach command, and continues - the user only has to know "say continue".
- **Escalations**: show the frozen step and the replacement side by side instead of tokens and a cut line.

Three things to look at first on a real host: (a) what a newcomer actually sees with Node 27 on the PATH (`/mcp` text,
the agent's reply); (b) mouse-wheel scrolling in a Wakeflow tmux pane in Terminal and iTerm2, then a `deliver` to that
window; (c) a desktop user opening a "new session" in the workspace folder next day and saying "continue" - which session
receives the callback.
