# 1.4.12 tmux 一轮的异常追查（Codex，只读）

tmux 一轮（门日志 §13.381）里窗口说错、做错或被拒的十二类情形，逐条追到原因：W 是 Wakeflow 给的材料有错或不够，M 是材料够而模型自己失误，H 是宿主行为。第 1 条主会话用这一轮自己的会话记录核实过（两次被拒的条目各带两个制表符），登记为 H58；第 2、6、14 条并为 H59。文中 `brief/tmux-round-notes.md` 指驱动者的现场笔记（只在本地，没有提交），`brief/w-tmux-triage-brief.md` 指这次任务书。

| No. | Observation | Cause | Grade | Source |
|---|---|---|---|---|
| 1 | Rows 12–13. Both first imports hit a character rule explained only by a regex. | W | SHOULD-FIX | src/contracts/schemas/entrypoints/wakeflow-target-result-import-request.schema.json:107–109,335–339 |
| 2 | Row 13. Workspace status retains an obsolete import alongside the correct preparation. | W | NIT | src/capabilities/observation/decide.ts:336–337,560–569 |
| 3 | Row 11. The primary Controller overlooked the archived evidence for the surviving branch. | M | NIT | assets/agent-text/skills/wakeflow-controller/references/windows-and-pods.md:319–324 |
| 4 | Row 5. The Controller recorded rejection before trying recovery and missed the earlier-fence rule. | M | NIT | assets/agent-text/skills/wakeflow-controller/references/planning-and-delivery.md:318–326,362–365 |
| 5 | Row 15. Disclosure after relaunch omitted the model rule and the full way back. | M | NIT | assets/agent-text/skills/wakeflow-controller/references/windows-and-pods.md:189–203 |
| 6 | Rows 10, 13–14. The language instruction in init is missing from routine Controller reporting. | W | NIT | plugins/claude-code-wakeflow/commands/init.md:6–8, plugins/claude-code-wakeflow/skills/wakeflow-controller/SKILL.md:188–196 |
| 7 | Row 13. The investigating Controller chose a Git option that can write. | M | NIT | brief/tmux-round-notes.md:389–393 |
| 8 | Row 3. The Controller suggested extra user input after the last nudge. | M | NIT | assets/agent-text/skills/wakeflow-controller/references/planning-and-delivery.md:395–400 |
| 9 | Row 4. The Controller predicted adoption while an unsent delivery held the claim. | M | NIT | src/application/observation/window-judgment.ts:283–289 |
| 10 | Row 2. The standing-rule offer has a narrower trigger than cancellation. | M | NIT | assets/agent-text/skills/wakeflow-controller/references/review-and-completion.md:386–395 |
| 11 | Row 2. The relay implied a pending edit before review. The callback wording is missing. | not decidable | NIT | src/capabilities/result-review/prompt.ts:148–153,170–180 |
| 12 | Row 14. Claude Code locked the checkouts. Disposal followed the registration receipts. | H | NIT | src/governance/pod/worktree-disposal.ts:30–35,85–92,101–102 |
| 13 | Row 10. The pod Controller saved plugin procedure in host memory. | M | NIT | assets/agent-text/skills/wakeflow-controller/references/review-and-completion.md:393–395 |
| 14 | Rows 9 and 14. The pod Controller presented primary setup or retirement work as awaiting permission. | W | NIT | src/capabilities/observation/decide.ts:626–632,652–662 |

All behavior is assessed **by reading** the shipped text, source and driver notes. Row outcomes are the driver's observations. The register is for 1.4.13 (brief/w-tmux-triage-brief.md:3–5).

### 1 · Verification text
- The skill says to retain both outputs. Craft says “plain lines, never pasted output”. Each run names baseline or after, command, revision, environment, counts and failing names. A separate line compares new, fixed and persistent failures (assets/agent-text/skills/wakeflow-target/SKILL.md:123–139, assets/agent-text/skills/wakeflow-target/references/craft.md:85–101).
- The package supplies goals, checks and anchors. The prompt supplies return fields. Neither prescribes entry characters (src/contracts/schemas/governance/tasking/task-package.schema.json:8–28, src/capabilities/delivery/prompt.ts:468–496). The tool describes evidence and privacy (src/capabilities/result-review/contract.ts:48–55).
- The public input keeps the regex without a prose description. Required `verification` takes up to 64 distinct `humanText` strings of 1–8192 characters each (src/kernel/tool-registry.ts:136–152, src/contracts/schemas/entrypoints/wakeflow-target-result-import-request.schema.json:80–92,107–109,319–339).
- Both schemas reject leading or trailing whitespace including a final newline, tabs, CR even in CRLF, ESC from terminal coloring, DEL and the remaining C0/C1 controls except LF. Internal LF is allowed (src/contracts/schemas/governance/result/implementation-target-result-report-v2.schema.json:49–55,107–111).
- `invalid-request/schema` points to `$request/report/content/verification/1` with `details.schema = pattern`. No character or offset is returned (src/kernel/tool-registry.ts:91–96, src/foundation/schema/runtime-json-schema.ts:123–129,144–155).
- The checkout faults were staged. The reporting path was ordinary and uses the same schema in either pod. Each time the target checked the change, committed, called `import_target_result` and recovered on retry (brief/tmux-round-notes.md:372–381,410–412). Even a plain line can have a tab or trailing space. W covers this missing guidance. The exact input is unknown.
- Smallest fix (about one line) — describe trimmed strings, spaces in place of tabs and omission of terminal controls on the request's `verification` field.

### 2 · Which next step applies
- Closing, releasing, replacing and marking leave the recorded `host-effect-accepted` phase pointing at import. That phase also permits fresh preparation after replacement (src/contracts/vocabulary/wakeflow-target-phases.ts:172–176, src/capabilities/delivery/decide.ts:202–210).
- Workspace status takes the raw Demand frontier independently and appends it after early window actions. Deduplication compares owner, tool, reason and subject, so both remain (src/capabilities/observation/service.ts:1639–1654, src/capabilities/observation/decide.ts:511–518,560–569,589–595).
- Status maps `nominal/prepare-delivery` to `replaced`, then groups this last recovery step under `window-launch` with tool `prepare_delivery`. Only the list retains the window subject. Unscoped `next` drops it (src/capabilities/observation/service.ts:1161–1168, src/capabilities/observation/decide.ts:316–318,336–337,689–699).
- With no claim, inspect and Demand-scoped `next` both return `implementation-delivery-planning` with the target, current revision and Demand. Recovery outranks this override. The underlying route remains intact (src/capabilities/endpoint/service.ts:1348–1352, src/capabilities/endpoint/projection.ts:70–75, src/capabilities/observation/decide.ts:673–685, src/application/observation/window-delivery-facts.ts:206–213, src/capabilities/observation/service.ts:1840–1847).
- Follow inspect's one action and `next.subject`, and use scoped status for the pod. No explicit tie-break across the three reads appears there (assets/agent-text/skills/wakeflow-controller/references/windows-and-pods.md:78–85,112–115,130,319–320).
- The tool list of preparable phases omits replacement and the reference says “Anything else is refused” before giving the exception later (src/capabilities/delivery/contract.ts:41, assets/agent-text/skills/wakeflow-controller/references/planning-and-delivery.md:277–282,359, assets/agent-text/skills/wakeflow-controller/references/refusals.md:114). Deliberate removal during landed work was unusual. Fresh prepare went through (brief/tmux-round-notes.md:389–412).
- Smallest fix — state the replaced-binding exception in the prepare description and phase list.

### 3 · Surviving branch
- Inspect gives intent, expected host branch, binding, claim and `checkout-branch-exists`. It gives no commit provenance (src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json:151–167,598–614, src/hosts/claude-code/claude-code-window-launch-instructions.ts:111–119).
- The reference says to name the window and reason and, for the launch collision, ask whether to delete or rename the branch. It also points to archived results in status (plugins/claude-code-wakeflow/skills/wakeflow-controller/references/windows-and-pods.md:117,124,301,322–324).
- `unmergedAccepted` links repository, branch and last reported commit to Demand and target with source `archived`. Wakeflow compares tips without walking history (src/application/observation/active-projection-facts.ts:104–139,166–189). The fast-forward came later.
- Unusual deliberate removal. The primary was idle when the pod archived this commit in row 10. It asked about manual work without making the link. The user kept the branch (brief/tmux-round-notes.md:343–347,351–363). Fix — none.

### 4 · Before-send refusal and rearm
- The helper ran and returned `pane-missing` with `failed-before-send` before paste (src/hosts/claude-code/assets/tmux.mjs:1953–1959,2023–2025,2157–2158). The user prohibited another preparation. Keeping the permit prepared was the driver's separate aim (tooling/live/rounds/tmux-1.4.12.ts:229–232, brief/tmux-round-notes.md:223–227).
- Step 8 generally says record the attempt. The specific rule says “Record a refusal and re-arm only when the window cannot be brought back to its prompt.” A host denial of the command and an occupied prompt also leave it prepared (plugins/claude-code-wakeflow/skills/wakeflow-controller/SKILL.md:105–112, assets/agent-text/skills/wakeflow-controller/references/planning-and-delivery.md:306–326).
- Recovery was available, so recording was premature. `rejected-before-send` released the claim and led to rearm. Resume, relocate and mark preserved the binding (src/hosts/claude-code/claude-code-window-steps.ts:103–108, brief/tmux-round-notes.md:228–239).
- Rearm changes the permit fence but keeps the first prompt byte for byte. The reference explicitly says the earlier digest works (assets/agent-text/skills/wakeflow-controller/references/planning-and-delivery.md:362–365, src/capabilities/delivery/contract.ts:63).
- Outcome checks the current fence. Import accepts the current claim digest or one on an earlier outcome for the same delivery. Other digests get `fence-mismatch`. The result records the current fence (src/capabilities/delivery/service.ts:1681–1682, src/capabilities/result-review/service.ts:543–552,711–716,1153–1155).
- Unusual timed pane kill. Delivery and import recovered. Fix — none.

### 5 · Relaunch disclosure
- Same-process adoption returns null for `launchValuesNotConfigured`. Fresh replacement lists non-configured sources, here the session's manual `default` against configured `auto` (src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json:567, brief/tmux-round-notes.md:443–451).
- After relaunch and before delivery, name the window, each exception and that a hand-set model is lost, in one sentence. For each exception explain how to change it there and take one turn to make it count (assets/agent-text/skills/wakeflow-controller/references/windows-and-pods.md:189–203).
- A complete disclosure at relaunch needs no repeat at send. The ordinary status rule to mention drift only on request concerns status reporting (plugins/claude-code-wakeflow/commands/status.md:33–36).
- Ordinary user mode change and fresh launch. The impact was described, but the earlier adoption advice omitted the turn and preceded relaunch. The model rule applies even without a configured model (brief/tmux-round-notes.md:452–463). Fix — none.

### 6 · Language across Controllers
- Both Controllers start at the program root. Presentation governs generated text and status returns `config.language` (src/contracts/schemas/configuration/wakeflow-config.schema.json:167–180,627–628, src/capabilities/observation/service.ts:1999–2004).
- Both share a Chinese workspace block naming the primary Controller. It directs readers to config without specifying reply language (src/workspace/managed-integration/wakeflow-program-instruction-body-authority.ts:138–166,192–194,226–227, src/configuration/wakeflow-config.ts:594).
- The shared English skill says “in their words”. Init explicitly says to speak the workspace language until the user switches. Archive attention has its own verbatim rule (plugins/claude-code-wakeflow/skills/wakeflow-controller/SKILL.md:188–196, plugins/claude-code-wakeflow/commands/init.md:6–12, assets/agent-text/skills/wakeflow-controller/references/review-and-completion.md:374–376).
- Managed support memory serves Design and Test only. The SessionStart observer silently records the start source, including `compact`. A localized self-restart prompt reached the primary on update, a different event (src/workspace/support/wakeflow-support-memory-authority.ts:250–264, src/entrypoints/wakeflow-hook-observer.ts:62–71,143, src/hosts/claude-code/claude-code-tmux-asset.ts:114–123, brief/tmux-round-notes.md:109–112).
- After compaction the workspace block persists on disk and status can be reread. Wakeflow injects no reply language. Tool definitions refresh, but the hook does not establish which instructions the host retained (assets/agent-text/skills/wakeflow-controller/references/windows-and-pods.md:237–249).
- Ordinary dispatch and status, including English before compaction (brief/tmux-round-notes.md:347,409–412,423–426). No wrong action or false fact established from language alone. Smallest fix — carry init's language sentence into the Controller reporting section.

### 7 · Investigation scope
- The user requested status, inspect and a report, saying “要关窗口或者做别的有风险的事，先问我” (ask first before closing or taking risks) (brief/tmux-round-notes.md:389–393). Inspect says to ask about closing the window or cancelling the Demand (assets/agent-text/skills/wakeflow-controller/references/windows-and-pods.md:117,124).
- The skill forbids product-code edits and hand edits of governed state. The workspace block forbids damage to user work and changes to unrelated repositories. Neither lists allowed investigative Git commands or mentions `fsck` (plugins/claude-code-wakeflow/skills/wakeflow-controller/SKILL.md:40–46, src/workspace/managed-integration/wakeflow-program-instruction-body-authority.ts:162–166).
- Wakeflow's internal read-only Git runner governs its own queries (src/foundation/git/git-read-only-process.ts:11–21). The Controller chose `git fsck --lost-found` and acknowledged that it writes discovered objects under `.git/lost-found`. The driver found no output directory.
- Unusual removal during active work. No write observed. Fix — none.

### 8 · Exhausted nudges
- After three pushes, “tell the user that window stays idle without a result and let them look at it” (assets/agent-text/skills/wakeflow-controller/references/planning-and-delivery.md:398–400). No fourth push or prescribed user script.
- User text would be an outside instruction. Only the Controller's identified continuation is exempt (assets/agent-text/skills/wakeflow-target/SKILL.md:72–81).
- Unusual repeated timed interruptions. The Controller stopped pushing, the user chose cancellation and the suggested text was never sent (brief/tmux-round-notes.md:165–192). Fix — none.

### 9 · Waiting after clear
- With the claim held, wait while busy and inspect again. At an empty prompt, return quietly unless work landed and still awaits import. Adoption applies when free (assets/agent-text/skills/wakeflow-controller/references/windows-and-pods.md:97–103,125, src/application/observation/window-judgment.ts:283–289).
- The tmux step is `resume --in-place --undo-clear --no-continue` (src/hosts/claude-code/claude-code-window-steps.ts:140–151).
- Unusual clear and long successor turn between preparation and send. The prediction was wrong, but the binding and original permit survived (brief/tmux-round-notes.md:205–218). Fix — none.

### 10 · Standing rules
- Yes, conditionally. When `attention.answersRecorded` is nonzero, ask once which recorded answers should stand. Append only those selected to workspace `CLAUDE.md`, dated in the user's words outside the managed block (plugins/claude-code-wakeflow/skills/wakeflow-controller/references/review-and-completion.md:386–395).
- The count covers answered escalations and user answers on resumed parked decisions (src/governance/observation/demand-judgment.ts:893–901,962, src/governance/observation/demand-judgment-records.ts:612–615). Cancellation carries a reason. Only a decision-recorded event enters the escalation answer list (src/capabilities/demand/lifecycle.ts:690–702, src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts:741–749).
- Ordinary escalation followed directly by cancellation. That sequence supplies no qualifying answer. The Controller proposed a rule and received no reply (brief/tmux-round-notes.md:132–137). Fix — none.

### 11 · What arrived before review
- The host blocked the sleep. The target reverted, restarted after an outdated-runtime refusal, imported a blocked result and sent the callback. The Controller held review at the user's request (brief/tmux-round-notes.md:102–121,132).
- The target received the full import result plus callback permit. It sends only the permit prompt (src/contracts/schemas/entrypoints/wakeflow-target-result-import-result.schema.json:10–22, assets/agent-text/skills/wakeflow-target/SKILL.md:162–170).
- The callback labels the summary untrusted, collapses whitespace, clips to 600 code points and includes outcome, branch if present and nonempty commits. It omits disposition, checks and anchor observations (src/capabilities/result-review/prompt.ts:42,104–112,148–153,170–180, src/capabilities/result-review/decide.ts:1067–1077).
- Ordinary blocked callback with review deferred. The later inspection exposes the report (src/capabilities/result-review/contract.ts:59–65). The driver reports a clean tree. No evidence establishes where the undo detail disappeared. No obvious small fix.

### 12 · Worktree disposal
- Status uses the registration receipt's lock bit. Locked gets `git -C <checkout> worktree unlock .` followed by `git -C <checkout> worktree remove .`. Unlocked gets removal alone. The shell separator `;` lets removal proceed even if a recorded lock is already gone and unlock reports an error (src/capabilities/observation/service.ts:1533–1539, src/governance/pod/worktree-disposal.ts:30–35,85–92).
- The remark at src/governance/pod/worktree-disposal.ts:101–102 fits these launches. The helper prepares before opening, using `git worktree add` from local HEAD or reusing a registered checkout. Claude's `--worktree` reuses and locks it (src/hosts/claude-code/assets/tmux.mjs:1577–1589, src/hosts/claude-code/assets/shared/worktree.mjs:96–98,114–132, src/hosts/claude-code/claude-code-window-launch-instructions.ts:299–302).
- Ordinary retirement. Helper close kills the tmux window (src/hosts/claude-code/assets/tmux.mjs:2448–2454). The driver found the locked checkouts still present and removed them before final close (brief/tmux-round-notes.md:322–326,427–436). H applies to the lock. Fix — none.

### 13 · Persistent procedure
- “Wakeflow's own procedures never go into the host's memory” because they change with the plugin (assets/agent-text/skills/wakeflow-controller/references/review-and-completion.md:393–395). The preview rule is already shipped (assets/agent-text/skills/wakeflow-controller/references/planning-and-delivery.md:243–246).
- Ordinary previews with an older local note. The pod Controller reported updating the default routing rule and the driver observed a modified memory file. The claim landed in the intended pod (brief/tmux-round-notes.md:336–347,491–493). Fix — none.

### 14 · Who owns pod setup and retirement
- Status keeps the global lifecycle actions but excludes them from a recognized non-primary Controller's `next`. The owner field says `controller` without naming which Controller (src/capabilities/observation/decide.ts:480–492,626–632,652–662, src/capabilities/observation/service.ts:2045–2048).
- The status command asks for owners and fresh inspections without explaining this difference (plugins/claude-code-wakeflow/commands/status.md:20–32). A pod Controller with no next step offered to register peers and later said retirement needed the user's go-ahead.
- Ordinary status during creation and closure. The pod Controller did neither. The primary carried out both sequences (brief/tmux-round-notes.md:316–329,423–431). Smallest fix — explain in the status command that creation and closing steps are listed for everyone and routed to the primary.

### Source differences and undecided items
- **1.** The brief says no primary refusal, but row 2 records `runtime-artifact-outdated` (brief/w-tmux-triage-brief.md:24–27, brief/tmux-round-notes.md:104–114). No primary pattern refusal is documented. Only row 13 gives the index in the notes (brief/tmux-round-notes.md:380–381), while the brief gives it for both. Not sure which character triggered either refusal or whether output was pasted. Compare the rejected entries with their retries.
- **6.** The brief says the primary never reported in English. The notes distinguish English progress from a Chinese final response (brief/w-tmux-triage-brief.md:55–58, brief/tmux-round-notes.md:119). What survived in the model's context and why it switched languages are not decidable from the repository. The host's before-and-after context would settle exposure. Register, do not fix the unproven compaction link.
- **8.** The notes call the edit uncommitted and then report a commit before interruption (brief/tmux-round-notes.md:178–180). The transcript and commit record would settle timing. The nudge judgment depends on landing, prompts, idle time and result state (src/application/observation/window-judgment.ts:310–334,373–378).
- **10.** Not sure what count the actual cancellation returned. The notes show no separate decision record. The cancellation receipt and event history would settle the trigger (src/capabilities/demand/lifecycle.ts:1640–1655).
- **11.** Attribution is not decidable from the repository. Compare the imported summary and full report with the delivered callback and Controller turn to see whether the reversal was absent, clipped or overlooked.
