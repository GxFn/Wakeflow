CONFIRMED 14 / NARROWER 19 / REFUTED 0 / HOST 0 - MUST-FIX 0 / SHOULD-FIX 12 / NIT 21

# Verification of text-audit-c.md (Design, Target and Test skills, commands, READMEs)

Report order. No finding reaches MUST-FIX. Two of the report's grades go down: R3 drops from MUST-FIX to SHOULD-FIX, because editing a generated page is not an ordinary path. Fourteen SHOULD-FIX grades become NIT: on those paths either the agent's next step still lands right, or the preview or skill around the sentence catches it. No NEW findings. Two twins outside this report's scope repeat errors found here:
- `assets/agent-text/skills/wakeflow-controller/SKILL.md:166` repeats C2;
- `assets/agent-text/skills/wakeflow-controller/references/windows-and-pods.md:372` repeats R3.

### R3 - CONFIRMED - SHOULD-FIX
`src/workspace/active-projection/active-projection.ts:904-912` calls a file `handwritten` (unsafe, round writes nothing) only when its Wakeflow marker is gone; an edited file that keeps the marker is `stale` and `writeTarget` (:1027-1032) replaces it. `tests/capabilities/observation/verify-blocked-plan.test.ts:258-276` appends "edited" to the status page and reconcile replaces it; `tests/workspace/active-projection/active-projection.test.ts:392-415` covers the marker-removed case. The README's own line 76 already says "an edit is overwritten", so the two lines contradict each other; the ordinary way to edit (append, keep the marker) loses the edit. Not MUST-FIX: editing generated pages is not an ordinary path. The proposed wording ("Refresh replaces edits on marked pages") is accurate but reads as an instruction in a "will not do" list; archive pages (R4) behave the other way round, so scope it to `.wakeflow-active/`.
Replacement: EN (README.md:235): "- Overwrite a file under `.wakeflow-active/` whose Wakeflow marker line you removed: it is reported, not rewritten." / ZH (README.zh-CN.md:176): "- 覆盖 `.wakeflow-active/` 下被你删掉 Wakeflow 标记行的文件：它只会被报告，不会被重写。" (pair with R4.)
Tests quoting it: none (the Controller reference `skills/wakeflow-controller/references/windows-and-pods.md:372` makes the same unqualified claim - outside this report).

### D1 - CONFIRMED - SHOULD-FIX
`assets/agent-text/skills/wakeflow-design/SKILL.md:121-126` opens the section covering correction, parking and withdrawal with "each one ... returns the package's `stateDigest`, which is the `expectedStateDigest` the action needs". The correction is a `publish`, and `publishRequest` in `src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json:23-43` is `additionalProperties: false` with no such member. Only activate (`:71`) and withdraw (`:119`) require it. Publish binds the old package through `supersedes` (`src/capabilities/requirement/service.ts:562,639`). If you follow the sentence on a correction, schema validation refuses the request. You recover by dropping the field. Corrections happen, but only once a published package proves wrong.
Replacement: "each one starts from `wakeflow_inspect_board` in the `package` view. Activate and withdraw send its `stateDigest` as `expectedStateDigest`, while a correction's publish sends none because its `supersedes` names the old package."
Tests quoting it: none.

### D2 - NARROWER - SHOULD-FIX
The sentence holds while the pod of the completed Demand is still configured. If that pod was closed (a worktree pod closed after its merge, which is an ordinary end for a pod), `deriveContinueBlockers` adds `pod-unknown:<pod>` (`src/capabilities/demand/decide.ts:374-375`). Status then names the supplement `pod-unknown`, owned by the user (`src/capabilities/observation/decide.ts:293-296`). The way out is Design's: withdraw the supplement and republish its content. That is written only in the Controller's refusal reference (`tooling/codegen/refusal-reference.ts:187`). Publication does not check the pod (no pod term in `src/capabilities/requirement/`), so Design publishes a supplement that can never attach. Nothing in the Design skill tells it what to do next. The primary pod never closes, so the case needs a worktree pod.
Replacement: SKILL.md:136: "...the Controller attaches it to the Demand that completed that requirement while that Demand's pod is open. If status names the supplement `pod-unknown`, withdraw it and publish its content as a package of its own." requirement-package.md:70-71: "...the Controller continues it with this package (while its pod is open; otherwise withdraw the supplement and publish it on its own)".
Tests quoting it: none.

### D3 - CONFIRMED - SHOULD-FIX
"the first of the flow's two confirmation points" (`assets/agent-text/skills/wakeflow-design/SKILL.md:96-97`) implies that a second confirmation always follows. Publication defaults `taskPlanReview` to `controller` (`src/capabilities/requirement/service.ts:457`). Plan review by the user exists only when a package sets `taskPlanReview: user` (`src/capabilities/tasking/service.ts:269-277`). Otherwise, a Controller that sends `planReviewConfirmedAt` is refused with `task-plan-review-not-requested` (`src/capabilities/tasking/decide.ts:148-161`). No Design text names `taskPlanReview` (grep of `assets/agent-text/skills/wakeflow-design/`). A user who asks to see the plan therefore cannot get that, and on the default path the "second" confirmation never comes. Cold-read item 2 is the same finding.
Replacement: "This confirmation is not yours to skip or to answer on their behalf. If the user also wants to approve the task plan before implementation starts, set `taskPlanReview: user` in the package; otherwise there is no later confirmation."
Tests quoting it: none.

### D4 - CONFIRMED - SHOULD-FIX
`assets/agent-text/skills/wakeflow-design/references/requirement-package.md:236-237` and the skeleton line `:403` give `not-applicable` as the third mode for the requirement, bug and supplement packages that carry this section. `src/capabilities/requirement/decide.ts:583-584` blocks `testing-decision-mode` whenever (research) differs from (not-applicable). The mode comes from the request (`src/capabilities/requirement/service.ts:581`), so editing the draft never clears the blocker. Nowhere does Design text say that a research package must send `not-applicable`. Every research publication is on this path, and it blocks only at preview.
Replacement: `:236-237` "**Testing decision.** The mode - `controller-only` or `real-environment` (`not-applicable` is the research package's mode and no other type's) - and how each criterion is checked." `:403` "controller-only | real-environment - for a real environment ...". The proposed "Supplements inherit the parent mode" is already at `:73-75`.
Tests quoting it: `tests/artifacts/agent-text-live-guidance.test.ts:1608-1621` (deepEqual of the three schema modes, plus an `includes` of the exact "**Testing decision.** The mode - ... or ... - and how each criterion is checked" sentence built from them). The test has to be rewritten together with the sentence.

### D5 - CONFIRMED - NIT
`assets/agent-text/skills/wakeflow-design/references/requirement-package.md:67-68` excludes only a supplement parent. `deriveSupplementBlockers` also blocks a research parent (`supplements-parent-type:research`, `src/capabilities/requirement/decide.ts:372-377`), and a research Demand cannot be continued (`src/capabilities/demand/decide.ts:373`). The text leaves this out, but the result is a preview-only blocker whose code names the cause, nothing gets written, and extending research by supplement is a rare path. This is NIT rather than SHOULD-FIX.
Replacement: "the package the original Demand was claimed from - a requirement or a bug, never another supplement or a research package."
Tests quoting it: none.

### T1 - CONFIRMED - SHOULD-FIX
"Replaying the import with the same delivery identity and fence returns the existing result" (`assets/agent-text/skills/wakeflow-target/SKILL.md:101-105`) leaves out the key that replay actually depends on. `src/governance/demand/demand-append.ts:314-325` looks up the commit by `idempotencyKey` (required, client-chosen: `src/contracts/schemas/entrypoints/wakeflow-target-result-import-request.schema.json:10,34`). A fresh key reaches `decideImport`, which refuses with `target-phase:<phase>` (`src/capabilities/result-review/service.ts:1140-1145`), and the callback permit is not returned. The test pins exactly this (`tests/capabilities/result-review/service-import-and-callback.test.ts:200-213`, ran green). The target skill never says "idempotency" anywhere, and a host-error retry is the path the sentence itself describes.
Replacement: "Replaying the import unchanged - the same `idempotencyKey`, delivery identity and fence - returns the existing result..."
Tests quoting it: none.

### T2 - CONFIRMED - SHOULD-FIX
`assets/agent-text/skills/wakeflow-target/SKILL.md:82` says both lists are required in the report's `content`. The Test skill tells you to read the target skill first and says it "overrides one target rule" (evidence: `assets/agent-text/skills/wakeflow-test/SKILL.md:14-17`). Its own step 5 never says to leave out `anchorResults`. `testReportContent` is `additionalProperties: false` with `steps` and `outsideInstructions` and no `anchorResults` (`src/contracts/schemas/entrypoints/wakeflow-target-result-import-request.schema.json:139-150`), so a Test that adds anchor results is refused at validation. Ordinary Test path, recoverable. Cold-read item 3 is the same finding.
Replacement: target `:82` "Both lists are required members of an implementation report's `content`; a test report carries `steps` in place of `anchorResults`." Test `:16-17` "...and it overrides two target rules: you do record managed evidence - `test-output` for each step you ran - and your report carries `steps` in place of `anchorResults`."
Tests quoting it: none.

### T3 - NARROWER - NIT
`recordReportedCommitEvidence` tries only the first `AUTO_COMMIT_EVIDENCE_MAXIMUM` (eight) commits, and any one of them can be `unobserved`/`blocked`/`failed` (`src/capabilities/result-review/service.ts:935-966`). The counts come back as `commitRecording` (pinned in `tests/capabilities/result-review/reported-commit-evidence.test.ts`, ran green). The sentence holds for tasks of up to eight commits, which is the ordinary case. The target never cites commit evidence in its own report (its locators must already exist), and the reviewer sees the counts, so nobody goes wrong.
Replacement: "...appends the result, records up to eight of those commits as evidence (`commitRecording` counts them), and releases your work claim."
Tests quoting it: none.

### T4 - NARROWER - NIT
The count starts at the landing hook record. Without one the observation is `unobserved` with `landing-record-absent` (`src/capabilities/result-review/service.ts:1074-1080`). That is the ordinary Codex path when a delivery is accepted by send return, and also any delivery the Controller resolved by hand. On Claude Code hook landing it holds. The instruction the sentence serves, "declare what you were told", is right on both hosts. So the target acts correctly either way.
Replacement: "When a landing record marks the start, Wakeflow also counts the prompts that reached this session between it and your import and shows the count beside what you declared - so declare what you were told."
Tests quoting it: none.

### T5 - NARROWER - NIT
The request scan's redaction boundary is the request root, the workspace path and this user's home (`src/kernel/command-shell.ts:213-226`). An absolute path under home or the workspace, which covers every product checkout in ordinary use, does refuse the whole import. A path elsewhere (`/tmp/...`) and a session handle pass (`tests/capabilities/result-review/service-import-and-callback.test.ts:75-126`, ran green). So `craft.md:96-97` holds in the ordinary case. `craft.md:162-163` is wrong about private handles ("the import scan refuses it"), and `wakeflow-target/SKILL.md:96-99` states it correctly ("nothing checks those for you"). The behaviour asked for, keeping both out, is right either way.
Replacement: `:96-97` "Use repository-relative names: a path under this machine's home or the workspace refuses the whole import." `:162-163` "Do not paste an absolute local path or a private handle into anything that will end up in the report: a home or workspace path refuses the import, and nothing checks the rest for you."
Tests quoting it: none.

### T6 - NARROWER - NIT
The mismatch only appears for a `leave-uncommitted` package (`src/governance/result/implementation-target-result.ts:84-91`). No shipped text mentions `commitExpectation` or `leave-uncommitted` (grep of `assets/agent-text/`), so the Controller is never led to that value and the ordinary path is `commit`. A target holding a package that says leave-uncommitted follows the package, which is the contract. The fix is wording only.
Replacement: target `:121` "After your last commit (your last edit, when the package leaves the change uncommitted) run the same commands again..."; `craft.md:78-79` "**After your last commit** (last edit when the package leaves it uncommitted), run the same commands the same way on the finished tree." Design `:261` can stay.
Tests quoting it: `tests/artifacts/agent-text-live-guidance.test.ts:1301` ("After your last commit run the same commands again"), `:1600` ("...before its first edit and after its last commit", Design reference). Both survive the proposed wording if the parenthesis goes after the quoted fragment. The `:1301` fragment does not survive it as written above: put the parenthesis after "again", or update the test.

### T7 - CONFIRMED - SHOULD-FIX
This is wider than reported, because both hosts are affected. The shared `{{deliveryAction}}` placeholder is rendered into the target (`SKILL.md:161`) and Test (`SKILL.md:152`) callback steps. Claude Code's value says "then, before recording the outcome, run ... landing" (`src/hosts/claude-code/claude-code-agent-text-profile.ts:409-414`). Codex's says "When you record the outcome, pass that return value unchanged" (`src/hosts/codex/codex-agent-text-profile.ts:89-95`). Product and test roles cannot call `wakeflow_record_delivery_outcome` (`src/contracts/vocabulary/wakeflow-role-tool-access.ts:27-32`; gate `src/entrypoints/wakeflow-caller-role-gate.ts:163-167` → `tool-not-for-role`). Callback landing is derived from hook records, not from an outcome (`src/capabilities/result-review/service.ts:1374-1379`). "That send is the last thing you do" follows right after, so many agents stop there, but an attempt is a refusal on the ordinary callback path.
Replacement: the placeholder is shared with the Controller, so add one sentence after it in both skills (no new placeholder): "A callback has no outcome to record: once it is sent - and, where the helper prints `landing`, once that has printed - you are done."
Tests quoting it: `tests/artifacts/agent-text-live-guidance.test.ts:919` ("before recording the outcome", deliveryAction). This stays unchanged with the additive fix.

### E1 - NARROWER - NIT
The definition "steps that are not a valid pass" fails only in the completion redo. In that case every step passed but completion was never confirmed, and the redo scope is the last attempt's work set (`src/capabilities/result-review/decide.ts:657-664`; `src/governance/result/test-step-view.ts:173-194`). That is uncommon, since it needs a session ending without its completion record. In that case the operational half of the same sentence ("the steps the prompt's 'run only' line lists, or every step when the prompt has no such line") still sends Test to the right steps, because the prompt carries the work set. "The other steps keep their passes" refers to steps outside that set.
Replacement: "The attempt's work set is the steps the prompt's "run only" line lists, or every step when the prompt has no such line. Wakeflow works it out: usually the steps that are not a valid pass when the attempt starts, and the last attempt's set again when its passes still lack a completion record." The definition of a valid pass and "The other steps keep their passes" stay.
Tests quoting it: none.

### E2 - NARROWER - NIT
On a first review an `environment` step does block: a rerun is admitted only once the Demand is resumed (`classification === "environment" && view.resumed`, `src/capabilities/result-review/decide.ts:719-722`). Unreported steps and the completion redo also open an attempt (`:713-716`). These rules are the Controller's. Test classifies by fact and runs the work set it is delivered. Nothing in the Test's own path changes, so it is imprecise, not misleading.
Replacement: `:138` "This blocks until someone restores the environment; only then can it be rerun, and it is not the product's fault." `:147` "Only harness defects, flakiness, missing evidence and an environment failure after a resumption can justify another attempt, and only inside the attempt budget."
Tests quoting it: none.

### C2 - CONFIRMED - NIT
`src/capabilities/observation/service.ts:1382-1411`: `launchIntent` compares the launch values registered at the handshake with what the configuration compiles now; `drifted` means the configuration (or the window's root, pod, title, host profile) moved since registration, not a choice made in the session. The session's own model and mode are the separate `session` view (:1460-1466), shown side by side and never compared. `tests/capabilities/observation/service.test.ts:774-838` drifts by reconfiguring the Controller's model with `observed: null`. The instruction's effect (do not report it) is right and no `nextAction` follows from it (same test); only the explanation is wrong, and it surfaces only if the user asks. The Controller reference `windows-and-pods.md:275-280` describes it correctly; `wakeflow-controller/SKILL.md:166` repeats the misattribution (outside this report).
Replacement: "A window's `launchIntent` `drifted` (its registered launch values differ from the configuration now) and the model or permission mode its `session` shows are information, not faults: do not report them unless they ask."
Tests quoting it: tests/artifacts/agent-text-claims-and-choices.test.ts:105 (status.md sentence, verbatim); :128 quotes the SKILL.md twin.

### C4 - NARROWER - NIT
`src/kernel/next-projection.ts:280-293` (`subjectOf`) gives `demandId`, `streamRevision`, `targetTaskId`, `deliveryId` - enough for planning, delivery preparation and outcome recording. For the two review-decision tools (:91-97, :115-125) the request requires `targetResultId` and `reviewUnitDigest` (`src/contracts/schemas/entrypoints/wakeflow-implementation-review-decision-request.schema.json:10-22`), which `next.subject` never carries. Wrong only on the review step; there the skill's own Step 10 (`wakeflow-controller/SKILL.md:115-121`) already sends the agent through `wakeflow_inspect_target_result_review` first, and a decision cannot be formed without reading the unit, so nobody calls the decision tool on `next.subject` alone.
Replacement: "it names the following tool and `next.subject` the Demand, task and delivery it concerns; for a review decision, inspect the unit first (Step 10) for its `targetResultId` and `reviewUnitDigest`."
Tests quoting it: none.

### C5 - NARROWER - NIT
`src/kernel/next-projection.ts:374-389`: with no movable frontier and a result parked on a condition (or with no `waitingOn`), `next` keeps `owner: controller` with `suggestedTool: null` (`tests/kernel/next-projection.test.ts:137-146`; after a `blocked` decision, `tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts:162-176`). None of next.md's stop items (:28-34) names this case, so "keep going while the owner is the Controller" has nothing to call. True only in that case (every open target parked on a condition); the agent has no tool to call, so it re-reads and reports - wasted calls, no wrong effect. The proposed "Continue while you have actionable work" drops a sentence a test pins; add a stop item instead.
Replacement: keep "Keep going while the owner of `next` is the Controller." and add to the stop list after "a preview reports a blocker you cannot resolve;": "`next` names you with no `suggestedTool` (a result parked on a condition): say what it waits for;"
Tests quoting it: tests/artifacts/agent-text-live-guidance.test.ts:479 ("Keep going while the owner of `next` is the Controller" - kept by the replacement).

### C6 - NARROWER - NIT
`src/capabilities/pod/decide.ts:134-151` (`deriveCloseRequestBlockers`) blocks on `pod-primary`, `demand-active:<id>` and missing/duplicate/unknown branch dispositions for registered worktrees; `src/capabilities/pod/service.ts:334-364` feeds it `activeDemandOnPod`. "Archived" covers every Demand that ended (completed or cancelled); the sentence is wrong only for a pod that never had a Demand, which is not an ordinary path, and pod.md's first call is the close preview, which shows it ready.
Replacement: "On close: no Demand may be active on the pod, and the user must have merged or abandoned its branch."
Tests quoting it: none.

### R1 - NARROWER - NIT
`src/workspace/maintenance/wakeflow-static-materialization-preview.ts:830-845` plans `recompose-external-instruction` and the step executor (`wakeflow-static-materialization-step-executor.ts:964-966`) writes the managed block into a product repository's instruction file when its config entry opts in (`tests/capabilities/workspace/maintain-workspace-external-instruction.test.ts:89-135`). So README.md:9-10 ("never edits your product repositories") / README.zh-CN.md:7-8 are false for the `managed-block` opt-in only. The same README states that opt-in at :110-112 and :187-188 (line 187 is already qualified and needs no change), and `commands/init.md:30-32` recommends `owner-managed` and explains the committed block at choice time, so the user is not misled into the choice. The proposed wording drops the paragraph's point (host effects belong to the agent).
Replacement: EN (README.md:9-10): "Wakeflow never opens a window, never sends a prompt, and never edits your product code: in a product repository it writes only the instruction block you opt into." / ZH (README.zh-CN.md:7-8): "Wakeflow 从不开窗口、不发送 prompt，也不改你的产品代码：在产品仓库里它只写你明确选择的指令托管块。"
Tests quoting it: none.

### R2 - CONFIRMED - SHOULD-FIX
The pod's worktree name is `wakeflow-<pod>` (`src/capabilities/pod/decide.ts:17,100`). Codex uses it as the branch (`src/hosts/codex/codex-window-launch-instructions.ts:46`, `hostBranch: intent.worktree.suggestedName`); Claude Code's helper prefixes `worktree-` (`src/hosts/claude-code/assets/shared/worktree.mjs:112`), giving `worktree-wakeflow-<pod>` (`tests/hosts/claude-code/claude-code-window-launch-instructions.test.ts:218-224`). README.md:57,116 and README.zh-CN.md:44,88 are shared, not placeholders (both rendered READMEs carry `worktree-<name>`): wrong on Codex for any name, and on Claude Code when `<name>` is read as the pod name. The user merges and deletes these branches by hand (README.md:59-60,117), so they act on it; they recover by listing branches.
Replacement: EN (both lines): "the pod's own branch (`wakeflow-<pod>`; on Claude Code `worktree-wakeflow-<pod>`)" / ZH (both lines): "pod 自己的分支（`wakeflow-<pod>`；Claude Code 上是 `worktree-wakeflow-<pod>`）"
Tests quoting it: none (tests/scenarios/wakeflow-scenario-acceptance.chain.ts:4801 mentions `worktree-<名字>` in a comment about the Claude layout only).

### R5 - CONFIRMED - SHOULD-FIX
`src/hosts/codex/codex-host.ts:26` sets `landingEvidence: "send-return"`; `src/capabilities/delivery/service.ts:1700` passes it to `deriveDeliveryDisposition`, which accepts a `sent` attempt with an evidence digest as `host-send-return` (`src/capabilities/delivery/decide.ts:146-152`). Claude Code uses `session-hook` (`src/hosts/claude-code/claude-code-host.ts:69`). So README.md:137-140,233 / README.zh-CN.md:103-106,175 are right for Claude Code and wrong for every Codex delivery (shared text, rendered unchanged into `plugins/codex-wakeflow/README.md:145-150`). A Codex user checking the first send against line 233 doubts a correct acceptance; recovers once the Controller explains.
Replacement: EN (:137-140): "That gate is how Wakeflow observes the windows; on Claude Code it is also how it knows a window really received what was sent to it - without the observation records a delivery can look sent and produce no evidence, and Wakeflow will correctly refuse to call it accepted. On Codex a send that returned successfully is accepted on its return." EN (:233-234): "- Report a send as delivered without evidence that it landed: the observation record, or on Codex the host send's successful return." / ZH (:104-106): "这道门是 Wakeflow 观察窗口的依据；在 Claude Code 上它也是判断"窗口确实收到了发给它的东西"的依据——没有观察记录，投递看起来发出去了却拿不到证据，Wakeflow 会正确地拒绝把它算作 accepted。Codex 上发送成功返回即算落地。" ZH (:175): "- 在没有落地证据的情况下把一次发送报成已投递：证据是观察记录，Codex 上是宿主发送成功的返回。"
Tests quoting it: none.

### R6 - CONFIRMED - SHOULD-FIX
`wakeflow_status` opens the workspace authority first (`src/capabilities/observation/service.ts:358-368`); a directory without `wakeflow.config.json` is refused `precondition-failed/config-authority` (`tests/entrypoints/wakeflow-public-mcp-request-admission.test.ts:121-135`). A 0.9.x workspace has `workspace.config.json` (the README lists it as a residue marker), so status cannot list its `legacyResidue`; the fresh-initialize preview names the kinds as `fresh-legacy-residue-<kind>` (`src/workspace/maintenance/wakeflow-static-materialization-preview.ts:1117-1126`). Status does list residue per root in a configured workspace, so README.md:159-160 (product repositories) stays. The user asking for status gets a refusal and recovers through init.
Replacement: EN (README.md:149-151): "this version refuses to initialize there (`fresh-legacy-residue-present`), and its preview names each kind it found as `fresh-legacy-residue-<kind>` - `<!-- wakeflow:scope:start -->` blocks ..." / ZH (README.zh-CN.md:113-115): "这个版本拒绝在那里初始化（`fresh-legacy-residue-present`），它的预览以 `fresh-legacy-residue-<kind>` 逐种点名找到的残留——指令文件里的 ..."
Tests quoting it: none for this sentence; tests/artifacts/agent-text-live-guidance.test.ts:532 and :541 pin "they are deleted before a window is launched there" / "往那里开窗口之前先删掉" in the same paragraph - keep those.

### R7 - NARROWER - NIT
`src/capabilities/workspace/maintain-workspace.ts:1108-1120` counts, for `detach-repository`, only non-primary pods with that repository's worktree, and :1160-1175 only active Demands with a target in that repository; `detach-workspace` counts all (`tests/capabilities/workspace/detach-repository.test.ts:274-335`). README.md:213 / README.zh-CN.md:159 are right for workspace detach and over-broad for repository detach. The effect is that a user may wait longer than needed; the Controller always previews and sees the real blockers.
Replacement: EN: "Stopping Wakeflow refuses while any pod is open or a Demand is active; taking one repository out refuses only while a pod holds its checkout or an active Demand has a target in it. Close the pod or finish the Demand first." / ZH: "在这里停用 Wakeflow 时，任何 pod 打开或 Demand 活动都会拒绝；分离单个仓库只在某个 pod 含它的检出、或活动 Demand 有目标在它里面时拒绝。先关闭 pod 或完成 Demand。"
Tests quoting it: none.

### R8 - NARROWER - SHOULD-FIX
Every request and result is screened against the workspace root (lexical and real), the user's home and, for import, the ledger root (`src/kernel/command-shell.ts:213-227,244`; `src/capabilities/result-review/service.ts:1757`; process boundary `src/entrypoints/wakeflow-public-mcp-tool.ts:206`), and the import refuses credentials. Session handles and absolute paths outside those roots are admitted and kept in the record (`tests/capabilities/result-review/service-import-and-callback.test.ts:74-122`: an absolute example path and a registered session id import as `committed`; ADR-0031 moved that rule to the target skill). So README.md:237-238 / README.zh-CN.md:178 hold for credentials and paths under home/workspace/ledger, not for private handles or other absolute paths. A user relying on it as a privacy promise (sharing the ledger) acts on something false; not ordinary.
Replacement: EN: "- Import a report that carries a credential or a path under your home, workspace or ledger. Keeping session handles and other local paths out is the product window's rule, not a check." / ZH: "- 导入含凭据、或含你的 home、工作区、账本之下路径的报告。会话句柄与其他本机路径由产品窗口按规则不写，Wakeflow 不检查。"
Tests quoting it: none.

### R9 - CONFIRMED - NIT
`windows-stale:<n>` is a code of verify's `runtime-artifact` gate (`src/capabilities/observation/decide.ts:1268`); status names the peers through the summary action `window-artifact-stale` (:424, :1788) and each window's own stale state. The Claude `pluginUpdateSteps` value (`src/hosts/claude-code/claude-code-agent-text-profile.ts:603-604`, ZH :620-621; rendered at README.md:144 / README.zh-CN.md:110) attributes the count to status. User-facing only; the Controller follows its skill, which routes `windows-stale` correctly; nobody acts on the README's code name.
Replacement: EN: "`wakeflow_status` then reports `runtime-artifact-outdated` for its own server and `window-artifact-stale` for peer windows started under the previous artifact (verify counts them as `windows-stale:<n>`)." / ZH: "`wakeflow_status` 会对自己的 server 报 `runtime-artifact-outdated`、对在旧制品下启动的同伴窗口报 `window-artifact-stale`（verify 计作 `windows-stale:<n>`）。"
Tests quoting it: none for the placeholder value (tests/artifacts/agent-text-live-guidance.test.ts:283 pins `windows-stale:<n>` in the Controller reference's update section, not here; :994-1004 and :1972-1982 pin the desktop half of this value, which is unchanged).

### R10 - CONFIRMED - NIT
A server whose artifact changed refuses every mutating call (`src/entrypoints/wakeflow-artifact-identity.ts:76-82`; `tests/entrypoints/wakeflow-artifact-mutation-guard.test.ts:137-161`: maintenance apply gets `runtime-artifact-outdated`), so under tmux the Controller cannot reconcile first; its reference orders "this server first, then the published host assets, then the peer windows" (`windows-and-pods.md:282`), restarting itself in place. The Claude `pluginUpdateSteps` value (`claude-code-agent-text-profile.ts:604-607`, ZH :621-622) skips that step. User-facing description only; the Controller follows its skill, so nobody goes wrong.
Replacement: EN: "Under the tmux transport the Controller restarts its own window in place first, then reconciles, which reinstalls the tmux helper this version ships, and refreshes the peers through that helper (its skill section "After a plugin update");" / ZH: "tmux 传输下 Controller 按技能的 "After a plugin update" 一节先就地重启自己的窗口，再对账——重装这一版带的 tmux 助手——然后用它刷新这些窗口；"
Tests quoting it: none for the tmux half.

### C1 - NARROWER - NIT
`src/capabilities/observation/service.ts:1179-1230` judges every window from recorded facts; `detail: "summary"` (:1984-1991) only filters the listing and counts the rest in `windowsQuiet`. So "was not looked at" is literally wrong (status did judge it from its records), but in its paragraph it contrasts with the "fresh observation" of the previous sentence, and the instruction tells the agent what to say ("no other window is named, not that the others are fine"), which is right.
Replacement: "A window status does not name was judged from its records only, not inspected: say that no other window is named, not that the others are fine."
Tests quoting it: tests/artifacts/agent-text-claims-and-choices.test.ts:118 (verbatim).

### C3 - NARROWER - NIT
`src/workspace/wakeflow-legacy-residue-scan.ts:244,267` gives a line for blocks and settings rules and `null` for whole paths (root markers, `.wakeflow-stage*` directories, `wakeflow-ledger`); `src/capabilities/observation/service.ts:1925-1938` passes that through. The agent names no line where there is none; nobody goes wrong.
Replacement: "name its root, path and line where it has one"
Tests quoting it: none.

### C7 - NARROWER - NIT
`src/entrypoints/wakeflow-public-mcp-tool.ts:307-314` records every public call, previews included, as one usage line under the host's observations directory when that directory exists (`src/entrypoints/wakeflow-tool-usage-record.ts:478-484,545-550`; `tests/entrypoints/wakeflow-public-mcp-usage-neutrality.test.ts:127-157`). So a preview writes that one log line, nothing in workspace or Demand state. init.md:40, pod.md:15 and quick.md:21 mean the latter; nobody goes wrong.
Replacement: init.md:40 and pod.md:15 "Preview changes no workspace state;" (pod: "Preview changes nothing;" also acceptable) / quick.md:21 "Nothing is recorded yet." - or as proposed ("Preview leaves workflow state unchanged.").
Tests quoting it: none.

### R4 - NARROWER - NIT
`src/governance/observation/ledger-reading-pages.ts:438-439` leaves an archive page alone while it contains its current marker, so an edit that keeps the marker survives; an edit that drops it, an obsolete marker (`tests/capabilities/demand/reading-pages.test.ts:154-158`) and `history.md` (`publishPage` :224-231, rewritten whenever its bytes differ) are rewritten; `.wakeflow-active/index.md` behaves as R3. So "an edit is overwritten" (README.md:76 / README.zh-CN.md:55) is wrong only for archive pages that keep their marker. The useful instruction is "do not edit them".
Replacement: EN: "These pages are generated from the records, which stay the authority: read them, do not edit them." / ZH: "这些页面由记录生成，权威仍是记录本身：只读，不要手改。"
Tests quoting it: none.

### R11 - NARROWER - NIT
`src/entrypoints/wakeflow-tool-usage-record.ts:478-484,545-550` writes nothing (`absent`) while the host's observations directory does not exist (`tests/entrypoints/wakeflow-public-mcp-usage-neutrality.test.ts:159-176`: no line before it exists, one per call after). Only the calls before a workspace's first hook record go unlogged (bootstrap, early setup); nobody acts on the count.
Replacement: EN (README.md:173-174): "A local log of its tool calls (one line per call once the workspace has hook records: tool, operation, ..." / ZH (README.zh-CN.md:131): "工具调用的本机日志（工作区有了 hook 记录之后每次调用一行：工具、..."
Tests quoting it: none.

### R12 - NARROWER - NIT
`src/capabilities/workspace/maintain-workspace.ts:1221-1232` lists `support-surface:<path>` only for `wakeflow-managed` surfaces; an externally owned Design or Test surface is not Wakeflow's and is not listed. README.md:217-218 / README.zh-CN.md:162-163 omit that qualifier; nobody goes wrong.
Replacement: EN: "the managed Design and Test surface directories" / ZH: "受管的 Design 与 Test 支撑面目录"
Tests quoting it: none.

## Cold read (`.build/handover-2026-12-05/text/cold-read.md`)

Tally of the nine: CONFIRMED 5 / NARROWER 4 / REFUTED 0 - SHOULD-FIX 5 / NIT 4. Three duplicate a finding above (items 2, 3, 4). Items 1, 5, 6, 7 and 9 sit in Controller text that this report does not cover.

### 1 - CONFIRMED - SHOULD-FIX - no duplicate
`assets/agent-text/skills/wakeflow-controller/references/review-and-completion.md:57` ends "the decision is the stop". `commands/next.md:34-37` and `skills/wakeflow-controller/SKILL.md:132` say the opposite: "A recorded decision is a step boundary, not a stop", so go on from `next` to the next target to plan or deliver. Line 57 came in with 1.4.11 B5 (`1778c336`), well after the step-boundary rule of 1.2.1 (`ef6d35fe`). An agent following line 57 stops after accepting the implementation target of a real-environment Demand, even though test planning is next. No delivery is outstanding to wake it, so the work waits until the user says "keep going".
Wording: `:57` "The turn in which the callback landed may run from the inspection to the decision in one go; after the decision, go on from its `next` while it names you."
Tests: none quote line 57. `tests/artifacts/agent-text-live-guidance.test.ts:481,488` pin the step-boundary sentences, which stay.

### 2 - CONFIRMED - SHOULD-FIX - duplicates D3
`skills/wakeflow-design/SKILL.md:96-97` ("the first of the flow's two confirmation points") and `references/requirement-package.md:322` ("confirmation point 1") present plan review as a fixed second point. In fact it exists only when the package sets `taskPlanReview: user` (schema `:215`). The default is `controller` (`src/capabilities/requirement/service.ts:457`), and `references/planning-and-delivery.md:134-136` makes the second point conditional. No Design text names `taskPlanReview`.
Wording: the D3 replacement settles it. The heading at `requirement-package.md:322` can become "The summary and its confirmation".
Tests: none.

### 3 - CONFIRMED - SHOULD-FIX - duplicates T2
`skills/wakeflow-test/SKILL.md:14-17` says the Test skill "overrides one target rule" (evidence), and `skills/wakeflow-target/SKILL.md:82` requires `anchorResults`. The closed `testReportContent` has no `anchorResults` (`src/contracts/schemas/entrypoints/wakeflow-target-result-import-request.schema.json:139-150`), so adding one is refused at validation.
Wording: the T2 replacement, which states that step records replace `anchorResults`.
Tests: none.

### 4 - CONFIRMED - SHOULD-FIX - duplicates R5
`README.md:137-140,233-234` require a hook observation for acceptance. Codex accepts a send on its return (`src/hosts/codex/codex-host.ts:26`; `src/capabilities/delivery/decide.ts:146-152`), as `skills/wakeflow-controller/SKILL.md:108-109` and `references/planning-and-delivery.md` already say.
Wording: the R5 replacement, given in both README editions.
Tests: none.

### 5 - NARROWER - NIT - no duplicate
The real tension is inside `references/review-and-completion.md` itself.
- The "rely" list (`:79-80`) excludes only tests "the task did not ask for".
- The "run" list (`:89`) triggers on any diff that "touches tests or check configuration".
- The table row (`:71`) concerns what the repositories do together, and does not govern this case.

Following the run list costs one redundant run. The decision is still right.
Wording: `:89` "- the diff touches tests or check configuration the task did not ask for;"
Tests: `tests/artifacts/agent-text-live-guidance.test.ts:1338` pins the rely-list bullet, which is unchanged. Nothing pins the run-list bullet.

### 6 - CONFIRMED - SHOULD-FIX - no duplicate
`references/review-and-completion.md:37-39` says to put into `independentChecks` "only the anchors you re-checked or disagree with". `:117-121` and `:277-279` want a check with `establishedBy: reported-runs` when an accept rests on the report's pair. Relying on that pair is the default path (`:79` "do not repeat it by default").

If the anchor is left out, the judgment takes the target's own `passed` and records basis `target-word`, conclusion `met` (`src/governance/observation/demand-judgment.ts:328-333`). The attention lines skip a `met` unit (`:567`), so nothing warns the agent. A recorded decision cannot be amended. The result is an append-only record whose stated basis is weaker than what the Controller actually did.
Wording: `:37-39` "record in `independentChecks` the anchors you re-checked, rested on the report's named runs for (`establishedBy: reported-runs`), or disagree with - not a retelling of every one."
Tests: none quote the fragment. `tests/artifacts/agent-text-live-guidance.test.ts:1432,1435` pin the `establishedBy` sentences, which stay.

### 7 - NARROWER - NIT - no duplicate
`skills/wakeflow-controller/SKILL.md:82-84` reads "claim it and say which ... Then call `wakeflow_create_demand`", which sounds like two operations. There is no claim tool: the claim is `wakeflow_create_demand`. Its request takes `preview` or `apply` with an optional `planDigest` (`src/contracts/schemas/entrypoints/wakeflow-demand-publication-request.schema.json:17-41`), consistent with `:59-60`. An agent looking for a claim tool finds only this one, so the cost is one moment of doubt.
Wording: `:82-84` "With exactly one pending package, say which and claim it with `wakeflow_create_demand` (one `apply`, no `planDigest`); with several, choose with the user first. A package with `supplements` joins its completed Demand instead (reference); a preview names a non-primary pod."
Tests: none. `tests/artifacts/agent-text-claims-and-choices.test.ts:194` pins a different claim sentence.

### 8 - NARROWER - NIT - no duplicate
`commands/quick.md:14-16` ("tells you whether your pod is idle; a quick Demand needs an idle pod") is read by the Controller agent, and `wakeflow_status` answers the question itself. The README's pod bullet (`README.md:24-27`, ZH `README.zh-CN.md` same bullet) introduces only extra pods, so a user reading quick.md could think a worktree is needed. The agent does not go wrong.
Wording: `quick.md:15` "tells you whether your pod - this window set; the main one is the `primary` pod in your checkouts - is idle". Optionally, README EN "**Pods** - each window set is a pod: the main one (`primary`) in your checkouts, and any further one in its own worktree (...)" / ZH "**Pod** - 每套窗口就是一个 pod：主套（`primary`）在你的检出里，其余各在自己的 worktree 中（……）".
Tests: none.

### 9 - NARROWER - NIT - no duplicate
`skills/wakeflow-controller/SKILL.md:20-21` ("Start every turn here") meets `commands/init.md:18` ("First tool call: `wakeflow_maintain_workspace` in preview"). The same file already narrows itself at `:23-24`, where `first-run.md` covers a fresh workspace. A stray `wakeflow_status` in a fresh directory costs one refused read (`config-authority`, as under R6), and the agent then follows init. On an existing workspace, status first is harmless. This is related to R6 but is not the same sentence.
Wording: `init.md:18` "First tool call - before `wakeflow_status`, which needs a configured workspace: `wakeflow_maintain_workspace` in preview, after you have asked ..."
Tests: none.

## Ran / read

Ran, in a scratch tree outside the repository (`git archive HEAD`, root `node_modules` copied, `tsc -b tooling/tsconfig.json tests/tsconfig.json` green on Node 26.13.1), three test files: `tests/capabilities/result-review/service-import-and-callback.test.ts`, `tests/capabilities/requirement/decide.test.ts` and `tests/capabilities/result-review/reported-commit-evidence.test.ts` (28 tests, all pass).

Everything else was read:
- the cited schemas, services, decide modules and tests;
- both host agent-text profiles;
- the five commands and both README sources, with the rendered READMEs and target skill under `plugins/`;
- the Controller SKILL and its `review-and-completion.md`, `planning-and-delivery.md`, `first-run.md` and `windows-and-pods.md` for the cold read;
- `src/governance/observation/demand-judgment.ts` for item 6.

`tests/` was grepped for a distinctive fragment of each sentence. The work was split between this verifier and two forks of it on the same model and brief. Their blocks were checked against the code before being merged here (R3, D1, T7 and the cold-read items read again). Nothing in the development tree was changed, and no session or host binary was started.
