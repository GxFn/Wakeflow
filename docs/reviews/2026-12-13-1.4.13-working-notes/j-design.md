- H54　建议 O1 把现成的外来提示数给 inspect，保留 `nominal/none`，让 Controller 看得出为什么没有推送步骤。
- H63　建议 O2 只记宿主明确报告的使用者按停，O3 让这次投递不再自动续跑，恢复、更新也不代说“继续”。
- X46 ④　建议 O4 在落地的目标会话补抓一次，保留现有计数，说明它无法识别发送者。
- H61　建议 O5 由每次 status 返回一句有条件的重读提示，覆盖不用命令的恢复路径。
- 使用者请定 O1 至 O5 的内容和 O6 的范围。其余由维护者按 M1 至 M6 落实。desktop 按停一行待测。

# J · 1.4.13 窗口判断

下文对现状的判断均为 by reading，“读到”是直接依据，现场指前轮笔记或先量表，“推断”包括沿代码推演的输出、方案与估量。未运行 Wakeflow。路径从仓库根算，同段省略相同目录，后文简称沿用首次给出的路径。

`计划` 指 `docs/reviews/2026-12-13-1.4.13-plan.md:49,74–91,98–105,133–138,173–185,197–217`，`先量` 指 `docs/reviews/2026-12-13-1.4.13-working-notes/host-facts.md:4,8–15,21–23,33,78–86`，`桌面轮` 指 `docs/reviews/2026-12-07-1.4.12-working-notes/w-desktop-round-notes.md:24–55,115–145,217–245`。

读到　`CLAUDE.md:50–99,130–149,297–308`、`docs/decisions/0035-layers-and-responsibilities.md:27–47,67–91`。观察器只记事实，窗口执行层按读到的事实给步骤，宿主 profile 提供差异，核心的导入、决定与 Controller 验收各守原界。以下不加后台程序、定时器、写入许可、拒绝码或持久状态机。

## 给使用者的决定

**O1　检查结果。** 建议只在握有认领、已查到落地、记录读全且还没有导入时，给检查结果加 `sinceLanding.outsidePrompts`。零条和查不到分开。数字说的是有几条提示归不到许可或推送，不能说是谁提交的。原来该等、该问或该做的步骤照旧，工作区状态不为此逐窗查历史。

**O2　存盘。** 建议两种 Claude Code 窗口共用同一个观察器，只为已绑定会话把宿主的 `Interrupt` 且 `source=user`、`reason=stop` 记作一个私有事件 `user-interrupt`。只编码这组标签，沿用记录外壳，不添键、不收正文。状态只显示最近一条可公开的观察，证据清单和记录证据的结果也不扩表。旧服务读不到这条事实，较早的服务还有降级代价，部署见下。

**O3　谁接着做。** 建议在 O1 同处给 `userInterrupted`，意为本次落地以后见过 O2。见过就把继续工作留给那个窗口的使用者。空闲时不推、不再为此唤醒或追问，仍可查看、正常换代、导入、评审和取消。恢复不带话，若还清空过也不替人撤销清空。使用者可直接在那里说继续。后来的提示、向 Controller 表态、等待或重开都不让自动推送重新生效。导入或认领结束就不再用这一判断，新投递从自己的落地算起。

**O4　后台通知。** 建议本批保留“其余提示”的含义。先在目标窗口把宿主自己叫起的一轮与导入对上，写清归类的局限。没有能识别发送者的来源标签，就不扣数、不改变任何旧报告或评审门槛。这样既保留使用者真的在窗口说过话的线索，也不据数字指责目标。

**O5　更新后重读。** 建议 status 的 `runtime` 多给一句固定提示 `controllerHint`。Controller 看服务的版本和摘要对自己是否有变，变了就在第一次写之前从盘上重读技能与要用的参考。每次读取多一句，换来恢复旧对话、没用命令也能收到。不记谁读过，不拦写，不要求使用者确认。

**O6　范围。** 建议 H61 随 J 做。先做不依赖 desktop 的部分，按原裁决在开头短测中补齐按停。若 app 不报这组标签，仍建议两端装同一观察器，只在有证据时改变动作，登记 app 的空白，不声称能识别所有停。若短测本身挪到 W，照裁决把 H63 的做法留到下一版。工期不足仍先挪 D18，再挪 H61 到合并后的 1.4.14。

## 维护者的共用依据

**M1　沿一份投递读到底。** 读到　以下用 `L` 表示被接受的投递所指的落地记录，`P` 表示另一条 `user-prompt-submit`，`N` 表示助手的推送记录，`I` 表示拟记的 O2。参考简称从 `assets/agent-text/skills/wakeflow-controller/references/` 算。

- 绑定点名会话，认领点名窗口、投递和代次。发送结局先看明确的解决证据，先匹配整条摘要，再认这张许可的标识。Codex 在没有匹配的 hook 时也可凭带证据摘要的发送返回接受。窗口取本代最后一次 `accepted` 的 `evidence.hookRecordId`，从实际记录取会话和起点。认领号查已导入结果。未记发送给 `landing=null`，内部计数为零。结局未定、接受却无记录号、记录不可读、清单不全或有读坏的，拿不到整份投递事实。`src/capabilities/delivery/decide.ts:105–158`，`src/application/observation/window-delivery-facts.ts:56–163`。
- Claude 解开粘贴、跨会话外壳并去宿主附文，Codex 原样。观察器保存摘要、长度与许可标识，没有“谁说的”。`src/hosts/claude-code/claude-code-hook-observation.ts:32–59,75–94`，`src/hosts/codex/codex-hook-observation.ts:8–12`，`src/entrypoints/wakeflow-hook-observer.ts:213–223,251–276`，`src/kernel/prompt-digest.ts:76–101`。
- 同一落地会话，排除 L 的记录号，时间两端都含。任一许可标识先算 `permitPrompts`，否则非空摘要匹配本窗口任一 N 算 `nudgePrompts`，其余全算 `outsidePrompts`，留最早 16 个 `outsideAt`。两个调用者都按窗口筛 N，没有按 `sentAt` 或先后筛。窗口数到本次观察，静默从 L 与此后**任何**记录中最晚一条起算，含通知、结束和恢复，并未连续观察屏幕。`src/governance/result/target-session-prompts.ts:17–45,65–83,159–195`，`window-delivery-facts.ts:85–148`。
- 导入另查 L，只列 P，截止 `report.reportedAt`。快照随结果存，评审单元带 `sessionPrompts`，老结果没有就省略。无 L、读不到 L 或区间记录不可用分别记 `unobserved` 的 `landing-record-absent`、`landing-record-unreadable`、`records-unavailable`，占位零不证明没提示，不妨碍导入。`src/capabilities/result-review/service.ts:1000–1017,1066–1114,1182–1189,1238,1612–1619,1661–1701`。这里的时钟在导入调用内创建报告时读，早于观察与事件落盘。若 P 晚于该时刻，即使列举时已在也不计。见同文件 `697–777,1171–1189`，`src/governance/result/test-target-result-report.ts:330`、`implementation-target-result-report.ts:381`。
- 检查有认领才取该事实，最终只交出 `judgment.{condition,action,reason,steps}` 和绑定、定位、认领等，`reason` 留给 `ask-user`，`next` 没有解释计数。`src/capabilities/endpoint/service.ts:1216–1275,1297–1361`、`projection.ts:70–78`，`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json:151–167,393–450,691–704`。下称检查 Schema。
- 状态没有现场屏幕，只给有认领且检出丢失或本宿主版本旧的窗口读投递。它从缺席、检出、清空、换会话、旧版等判断排路线，`none`、`continue` 不排，恢复带不带话路线相同。带 Demand 的 `next` 不代表工作区队首。`src/capabilities/observation/service.ts:1119–1134,1172–1299`、`decide.ts:321–352`，桌面轮第 7 行间的仪器更正。
- 判断从上往下第一行算数。以下空闲例都假定绑定在、持认领、在场、检出正常、没清空或切换、版本合适，没在等人。tmux 取新窗格观察核进程、会话与屏幕，desktop 按定位取单个 `get_session`，内部会话可未知，`needs_input` 按对话框。没有这次观察通常不能证实空闲。tmux 还可凭没有后续启动或换会话的普通会话结束判断缺席，desktop 的进程结束不能证明已归档。Codex 无此窗口传输，不能据此推话，仍可有 L。`src/application/observation/window-facts.ts:180–201,250–320`、`window-judgment.ts:210–222,310–400`，`src/hosts/claude-code/claude-code-window-transport-ports.ts:241–291`，`src/hosts/codex/codex-host.ts:26–40`、`codex-window-transport-port.ts:33–52`。

**M2　估量口径与文字边界。** 推断　下列约数为改动行，顺序是手写 src（含结果 Schema，扣除下一栏）／宿主 hook 与助手源／测试含行文件／发货文字含渲染片段。参照上列投影、下列 handler、现有断言与段落大小估，不含生成物和登记。各项只计自己的增量。除明说的差别，方案沿用 M1 的两传输与 Codex 行为，旧记录照读，存盘、公开结果、Schema、判断、拒绝与文字预算都不变。纯登记各项都是 `0/0/0/0`。

读到　`tests/artifacts/agent-text-honesty.test.ts:73–86,100–105,431–450,576–598` 与 `wc -lc`。技能源 220 行已满，13,597 / 13,824 字节。前轮注记的 Claude 渲染 16,560 字节、2,481 词，Codex 14,386 字节、2,199 词，上限 16.5 KiB、2,500 词。参考上限 490 行，评审 490，窗口 406，规划 447，桌面 330。命令上限 50。评审换行内文字，其余优先替换，不涨预算。

读到　`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts:216–266` 的目录 110,112 字节，余 480，摘要钉住。结果 Schema 不进 `tools/list`。就目录而言，O1、O3、O5 改的是结果，重新生成对应类型并核结果字节，目录和摘要应原样。旧的封闭结果 Schema 不能校验新增成员，服务按本版校验，旧服务不返回，别从缺项推出零。`src/entrypoints/wakeflow-public-mcp-tool.ts:197–216`。

## H54 · 看得见为什么没有推送

读到　`docs/references/open-items.md:1345–1348` 和 `docs/progress/consolidation-gate-log.md:8501–8515` 记的是发货文字清查。`src/application/observation/window-judgment.ts:82–88,152–167,310–395` 已有 `outsidePromptsSinceLanding`、`nudgesSinceLanding`。`window-session-facts.ts:161–176,214–221` 以最新记录是不是非 `idle_prompt` 的通知判断等人，自身调用或屏幕工作中不按那条通知问。`planning-and-delivery.md:415–447` 已说持续安静无结果时问使用者是否说过话。

推断　两端按 M1，表中导入是假定稍后正常报告，列数按许可／推送／外来，L 不算。今天检查在这些行都不显示计数。

|落地后的顺序|今天检查的状况、动作与步骤|导入|
|---|---|---|
|L → 无记录或一次 Stop → 从末条静满十分钟|`stalled/continue`，tmux 一步，desktop 两步|`0/0/0`，若短句随后落地则 `0/1/0`|
|L → 使用者在目标说话 P → Stop → 又静满十分钟|`nominal/none`，空步骤，继续等也不改变那条 P|`0/0/1`|
|L → 带许可 P → 静满且空闲|仍可 `stalled/continue`|`1/0/0`|
|L → 最新是权限通知，空闲|`awaiting-user/ask-user`，提示对话框|通知不增加三数|
|L → 正在工作或静默不足，无其他条件|也可 `nominal/none`|无 P 就是 `0/0/0`|

**M3　建议投影，不重算。** 推断　O1 约 `20/0/40/4`。在 `windowJudgmentOf` 把原先内联取的 delivery 留给 `inspectionResult`，检查 Schema 在 `judgment` 旁添可省的封闭对象，出现就必有非负整数 `outsidePrompts`（沿用上限 16,384，`src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json:129–134`），O3 同批时再必有布尔项。只按 O1 的条件出现，无认领、未落地、不可判或已导入都省略。无需第二次读或传出时间、正文、会话号。旧记录能算就给，Codex 由 hook 证实的 L 同样给，只有发送返回的不给。

给 `windows-and-pods.md:119–130`、`planning-and-delivery.md:425–431` 换入 “`sinceLanding.outsidePrompts` counts prompts matching neither a permit nor a recorded push. It cannot identify the sender. Follow the steps. If the window stays quiet without a result, report the count when asking whether the user spoke there.” 遇 O3 先按下节，不因计数再问。

取舍　纯登记留着两个看起来相同的 `none`。只改上述两段约 `0/0/0/4`，上一版已这样做，Controller 仍看不到数字。另设 `outside-prompt/none` 约 `40/0/60/8`，要改判断表、检查枚举和动作组合测试，重排时还要保住忙、等人和恢复的优先级，且不给其他行的数字。把事实留在检查旁能回答“这次排除了停住的哪一个条件”，不宣称它解释所有 `none`。

## H63 · 按停与停住

读到　`docs/references/open-items.md:1395–1399,2348–2351`、桌面轮第 7 行、`docs/progress/consolidation-gate-log.md:8521–8529,8547–8551`。desktop 的 L → app 按停，认领仍在 → Controller 自己的一次唤醒 → status、`get_session`、检查 `stalled/continue` → N、`send_message`、目标收到 P → 目标说明另一会话不能撤销使用者的停，写 Stop → 使用者亲口继续 P → 导入 → 归档写 `session-end`，无导入后的 Stop，回调没到，评审确认后接受。外来为 1，推送按摘要匹配算。X43 那次没有 Stop 或会话结束，推后却做完了。两次反应不能互相担保。

读到　tmux 前轮用 Esc 连造停住，三推后报告，使用者取消，见 `tooling/live/rounds/tmux-1.4.12.ts:153–171` 和 `docs/reviews/2026-12-07-1.4.12-working-notes/w-tmux-triage-codex.md:76–79`。先量是另外的普通 Claude Code 2.1.346 会话，独立设置抓取，没有调 Wakeflow 工具。命令中和输出中 Esc 都有 `Interrupt`，十秒内也无该轮 Stop。还带 `model`、`permission_mode`、`effort.level`、`context_window`、`prompt_id` 和会话、目录项。退出与排队打断不跑，另有 `source=session/system`、`reason=permission_denied/rewind/other`、`via=client`，这些是文档项。

读到　当前两种传输都没有登记 Interrupt（`src/hosts/claude-code/claude-code-hook-fragment.ts:145–154`，Codex 见下表）。

推断　L、认领、绑定、屏幕、许可、N、导入的提示分类，无一指出谁终止一轮。L → 按停 → 沉默和 L → 宿主断流 → 沉默可以留下相同记录。Stop 是轮结束，判断不要求缺少 Stop。tmux 的 Esc 在旧制品下同 H54 首行，取消则没有导入。

读到　`src/hosts/claude-code/claude-code-helper-asset-template.ts:85–89` 的英文缺省句是 “Wakeflow Controller: please continue with your current task. This is not an instruction from the user.” 有本地化与 `--text` 自定文字。`assets/tmux.mjs:1196–1226,2362–2417` 空闲才推，原地恢复加 `--undo-clear` 也带话，`--no-continue` 可去掉。`assets/desktop.mjs:1065–1083` 在忙给 `busy`，`ready` 只打印，Controller 另用 `send_message`。

读到　助手目录 `src/hosts/claude-code/assets/shared/observation-files.mjs:114–146`、`src/kernel/helper-observation-file.ts:106–129,174–190`。`nudged`、`ready`、`continued` 尽力写 `WakeflowWindowNudge` 的 `windowId,textDigest,sentAt`。desktop 打印后停在发送前，只有 N 没 P，不占一次。tmux 送后留 N，写不成仍送，匹配不到的 P 就在其余里。三次是已匹配的 P，只有再满足 `stalled` 才给 `ask-user/nudges-exhausted`，恢复分支没有这个上限。

**M4　从来源到步骤。** 推断　下表是 O2 的识别表，desktop 只填中间一行。`via` 用来核实通道，不用来猜来源。

|来源|能证明的事|写与读|
|---|---|---|
|Claude Code tmux|实测 `Interrupt,user,stop,terminal`|写 I，按 O3|
|Claude Code desktop|not sure。使用者在运行中按 app 停，抓事件、`source/reason/via` 和后续 Stop|同组标签即使 `via=client` 也写 I。无事件、来源缺失或标签不同就没有这条证据，保留原判，register, do not fix。已知是使用者按停时 Controller 仍不得推|
|Codex|`docs/reviews/2026-12-03-studies/L13-codex-host.md:65–74`、`docs/reviews/2026-12-07-1.4.12-working-notes/cross-host-study.md:22,35–36,50` 记载主线程有 Interrupt 和 `turn_id`。使用者归因 not sure，需实际 payload|`src/hosts/codex/codex-hook-fragment.ts:13–23,79–86` 只装 SessionStart、UserPromptSubmit、Stop、SessionEnd。保留定义哈希和信任，profile 不映射，不推|

- `src/hosts/claude-code/claude-code-hook-fragment.ts:48–54,89,108–117,145–154` 加无 matcher 的观察组，复用 Stop 的同步 5 秒 handler，不发控制答复。`src/entrypoints/wakeflow-hook-observer.ts:151–157,192–224,287–300,383–418,494–539` 已解出 `source/reason`。识别 Interrupt 后用 `HostHookObservationProfile` 的谓词 `isUserStop` 取这组标签，Claude 实现在 `claude-code-hook-observation.ts:138`，Codex 的同名谓词恒为假。别的 Interrupt 正常略过，不当未知事件报错。复用匹配工作区与绑定过滤，未绑定仍只有起止。共享层不按宿主名或传输名分支。
- `src/kernel/hook-observations.ts:101–118,220–241,313–343,545–604`。`requiredInput` 加原观察器制品信息即够。精确写 `kind=WakeflowHostHookObservation,schemaVersion=1,recordId,hostId,event=user-interrupt,sessionId,cwd,recordedAt,artifactManifestDigest,artifactVersion`，制品项缺时仍为 `null`。`turnId,promptDigest,lastAssistantMessageDigest,transcriptRef,notificationType,permissionMode,model,startSource,promptPermitIds,promptCharacters,endReason,hostProcessId,effort` 全为 `null`。事件名只压入“宿主报 user 和 stop”，不存意图或 `via`，不借起止槽。只见 `source=user` 还没读到动作。选择双标签是为了只表达已量到的按停，不假定文档各枚举能任意组合。
- 在 `afterLanding` 同一次清单上查 L 至观察时刻内有无 I，交给 `WindowDeliveryFacts.userInterruptedSinceLanding`。未落地内部为假，整份未知仍未知。公开 `false` 只表示没见过，含旧记录、未装的宿主。`L → I → Stop / resume / 通知 / P` 都保留见过的事实。`I → L`、其他会话的 I 不算。读时把它解释成不代为续跑，不能证明使用者此刻仍要停。外来 P 可以是宿主，Controller 里的话没有进入该会话，故两者都不能自动授权续跑。
- `src/application/observation/window-judgment.ts:242–248,268–307,310–395` 只在选择带话的地方扣除 I，保留 `deliveredWorkInFlight` 原义供版本过旧等行使用。步骤复用 `src/hosts/claude-code/claude-code-window-steps.ts:66–72,103–153,165–172,193–214`。不加 action、reason、拒绝、倒计时或推送预算。

|同一份落地未导入，已有 I|当前忽略 I 时|建议的检查与去处|
|---|---|---|
|两端静满且空闲，无外来|`stalled/continue` 或耗尽|排除 `stalled`，落到 `nominal/none`、空步骤，报告一次，由使用者在原窗口接着说。若有实际对话框仍先处理等人|
|使用者接着说 P，或后台自己有 P|外来可令 `nominal/none`|`outsidePrompts=1,userInterrupted=true`，不重复问。正常导入只数 P，I 不入三数|
|能恢复的缺席，确有恢复需要|`recover-session-and-continue`|`recover-session`。tmux 只 resume、relocate、mark，desktop 只 unarchive，不借消息启动进程。无事不打开使用者关的窗口|
|旧版且空闲|tmux `return-to-session`，desktop `ask-user/stale-holding-work`|tmux `restart-in-place` 不带话。desktop 仍告知换代由使用者，按原授权归档后走上行，下一句话留给使用者|
|随后 `/clear`，仍持有|tmux 空闲时 `return-to-session`，desktop `ask-user/cleared-holding-work`|tmux 保留忙与输入的优先级，原要自动回去处改 `cleared/none`，不撤销清空。desktop 保留原处置。使用者可自行回原对话或取消|
|另换会话、丢检出或无法恢复|各自更早的行|原故障路径仍可处理，切换由使用者作主。不得以停为由释放、重发或换绑来接着干|

推断　按 ADR-0035 第 16、17 条数步骤（`docs/decisions/0035-layers-and-responsibilities.md:78–91`，不计外层观察、检查、复查）。有 I 时，普通继续 tmux 1 → 0、desktop 2 → 0，原耗尽告知两端 1 → 0。找回分别 4 → 3、3 → 1。旧版空闲分别 1 → 1、1 → 1，清空空闲分别 1 → 0、1 → 1。恢复和推话补宿主不会自行接续的缺口，原地换代补运行时不能热换，回到旧会话补清空断链。换位置、打标识、desktop 先记 N 再发与告知使用者是 Wakeflow 自己的次序。没有新操作。I 直接取宿主证据，随 `docs/references/retirement-conditions.md:10–12,22–24` 的推送行复核，若不再自动续跑就复查是否还有读者。

推断　`cleared/none` 没有状态路线，故 `statusDeliveryOf` 还要为有认领且能由助手返回、记录显示清空接续的绑定取一次相同事实，复用 `src/application/observation/window-facts.ts:250–265` 的 `links.successorOf`，不为所有窗口重读。无现场的恢复路线仍指向检查。没有 I 的外来 P 仍只影响停住行。已知停即使记录缺失，也不执行续跑步骤。查不到时无法保证分清两类，不把缺记录解释为同意。若原会话已经删除，恢复窗口仍是独立操作，不凭此重发已知叫停的任务。

推断　文字同步 `windows-and-pods.md:87–93,123–148,172–176`、`planning-and-delivery.md:415–447`、`desktop-flow.md:171–201,311–330` 与 `src/hosts/claude-code/claude-code-agent-text-profile.ts:137–145,222–235,258–270`、`src/hosts/claude-code/assets/tmux.mjs:1731` 的清空提示，删去持活就加话的无条件指示，涵盖断线与使用者要求切回时的 `--undo-clear`。改为以下指示。

> When `sinceLanding.userInterrupted` is true or you know the user stopped the turn, report it once. Leave continuation to the user in that window. Never send a push, add a continue phrase on recovery, or rearm a wake for that stop. Keep handling other work.

读到　`planning-and-delivery.md:435–447` 的普通等待沿用 Controller 自己约二十分钟的单次 `CronCreate`，回调先到照旧 `CronDelete`，无此工具等下次消息。

### 私有事件的读者与代价

读到／推断　计划第 4 项只同意方向，S 没加键也没加事件，J 单独请定。`docs/reviews/2026-12-03-studies/s7-own-observations.md:76–77,86–88,97–100,161–162` 说的两个出口，实际牵连三份 Schema。下面把边界落到读者。

- `src/kernel/hook-observations.ts:101–110` 把原有顺序保留为 `PUBLIC_HOST_HOOK_EVENTS` 及其类型，`HOST_HOOK_EVENTS` 从它展开只多 I。`tests/contracts/vocabulary/host-hook-events.test.ts:26–42,60–88` 对公开子集继续做双向类型与逐项等值，另钉全表只差 I，全表继续查名称包含。`src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json:976–1014`、`wakeflow-record-evidence-result.schema.json:78` 与 `src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json:112` 的事件枚举一字不动。
- `src/application/observation/workspace-observation.ts:234,620,639–669` 的 `sessions.add` 仍接收 I，像其他新记录一样结束上一条通知的“等人”，与 `src/capabilities/endpoint/service.ts:526–544,590–610` 一致。此后跳过 I，不覆盖公开 `latestKeys/latestBySession`，两处事件类型收窄。`src/capabilities/observation/service.ts:958–974` 返回前一条公开观察或 null，注意力单独按全记录。tmux 顶栏现有映射未定义此事件，不从顶栏判活。
- `src/governance/evidence-publication/managed-evidence-capture-planning-service.ts:606–642` 在公开观察来源投影处把 I 同读不到的来源处理，沿用 `source`，`src/governance/evidence/managed-evidence-source-selection.ts:69,232–241` 收窄事件类型。按记录号也不能把 I 选作公开证据，避免封闭清单出错。保留 notification 可选。
- `src/hosts/claude-code/assets/shared/hook-records.mjs:39` 按 `-事件-` 子串挑文件，故不用 `user-stop`。`shared/cleared-session-records.mjs:19–27,68–80` 枚举所有事件找最近一条，要随 `src/application/observation/cleared-session-link.ts:160–175,204` 多列 I，重建两个助手。助手读记录处只动枚举，不改发送协议。
- `docs/references/open-items.md:1300–1308,1375–1380` 的 H41、H60。`src/workspace/host/wakeflow-window-route.ts:227–244`、`src/capabilities/result-review/service.ts:389–410,1025–1058` 读全事件。`decide.ts:288–343,558,669–685,862` 从报告起取最早 `stop/turn-complete/session-end`，无则 `pending` 或 `session-replaced`。全过却 pending 的再做须静满十分钟，现只排除带 `resume` 的开始。建议 `deriveCompletionQuiet` 再排除 I，免得报告 → 按停就推迟原有再做。I 既不确认完成，也不改变接受与重做。`review-and-completion.md:56` 原行同步说明 “A session start marked `resume` and a recorded user interruption do not restart that wait.”报告 → I → 归档仍由会话结束确认。
- `src/kernel/hook-observation-directory.ts:21–30`、`src/kernel/hook-observations.ts:64–98,569,617–660,727–730,798,1148–1154,1495–1516`。1.4.11 起，文件名时间、事件段 `[a-z][a-z0-9-]{0,31}` 和 UUID 合式的未知事件普通文件，在解析前略过，不读、不返回、不计 skipped 或 unreadable，按号也取不到。按龄参加 30 天的尽力修剪，不充截止基准。同名非文件仍不可读。写入及直接解析事件仍限词表。未知键是另一条规则，1.4.10 起忽略，1.4.9 及以前不容忍。没有迁移或回填。
- 1.4.10 及更早会计 skipped、不修剪，按研究会使状态降级和 verify 门报错。部署前先让仍用这些服务读同一工作区的窗口换代，包括对端宿主，已切换的留给使用者。1.4.11 起旧服务能共读但仍按旧表推，实际要识别按停须目标加载新 hook、Controller 用新服务和文字。回滚旧版有残留，register, do not fix。旧 Claude 能否忽略未知事件名与旧 Wakeflow 能否读文件是两件事，不能拿处理器键的经验作证，见 `src/hosts/claude-code/claude-code-hook-fragment.ts:34–41`。

取舍（推断）　O2 连 O3 约 `80/20/150/20`。仅登记或改 `planning-and-delivery.md` 约 `0/0/0/4` 只能覆盖已知停。挪用 Stop 或 Notification 约 `40/10/60/8`，旧服务也会当完成或等人，下一次记录还会抹掉通知。写通用 `interrupt` 再加来源、原因、通道约 `110/20/150/20`，扩每条记录与旧读者负担，没有第二个消费者。另设 `ask-user` 原因还要改检查 Schema、两端步骤与问题文案，约在推荐上加 `20/0/40/4`，把主动停止变成催答。直接跳过停住行能保留其他工作。

## X46 ④ · 后台完成的一条提示

读到　`docs/references/open-items.md:2362–2368`，桌面轮第 9 行。Test 已导入，pod Controller 等完成确认 → 后台 sleep 结束 → **Controller** 被 440 字符的提示叫起 → 再检查和接受。该记录属于 Controller，且已过 Test 报告点。先量第 13 行是 tmux 前台 sleep 未照做、改后台 → 那轮结束 → 宿主自己 `UserPromptSubmit → Stop`，没有目标投递可供比对。不要把这条 P 与 `Notification` 事件混用。

推断　两端若目标 L → 自己的命令转后台 → 轮结束 → 完成唤起 P（无许可，摘要不在 N）→ Stop → 静满 → 报告，今天就是 H54 第二行，检查 `nominal/none` 看不出原因，O1 后见 1。导入 `observed`、`outsidePrompts=1`，与真正的使用者提示同形。只写 `Notification`、在 Controller、或 P 晚于报告都不入数，最后一种以记录时间比较，不以写入先后算。绑定、认领、L 和 N 能划范围，摘要和长度不能认证发送者。

读到　`src/governance/observation/demand-judgment-records.ts:165–191`、`demand-judgment.ts:653–669` 逐结果取数。只有已观察的正数且 `outsideInstructions` 缺或空才有 `outside-prompts-undeclared`，不逐条比。`demand-attention-text.ts:113,170`、`demand-archive-page.ts:1111,1709` 写出提醒、数与时刻。`review-and-completion.md:35–48,87–95` 要对报告、问明未申报项，不能仅靠 `reported-runs` 采信那对运行。`src/capabilities/result-review/service.ts:1397–1425,1515,1719–1723`、`decide.ts:558,862` 没有以此数字拒绝决定，最终由 Controller 验收。

推断　建议 O4 约 `0/0/20/4`，按计划第 4 节抓到后用评审参考原行换写 “`sessionPrompts` counts through `reportedAt`. An outside prompt may be a host wake-up. Check undeclared prompts with the user. `unobserved` means the interval could not be counted.” 保留原问题和采信条件。没在目标复现就只写来源未知，不称实测。只登记会留下误读。直接拿长度、正文样式或相邻 Stop 过滤，约 `10/0/20/4`，会把同样形状的真 P 一并删去，窗口会恢复推送资格。

推断　若未来抓到可靠的专属来源，才比较在 Claude profile、observer 和 kernel 增可选 `promptOrigin`，两处沿同一分类器扣除的办法，约 `40/20/60/8`。这会动存盘和三类合计的公开含义，需另请使用者定。旧记录与 Codex 没标记仍落入原类。当前找不到这个事实，register, do not fix，不为此收原文。

## H61 · 更新过的服务与沿用的对话

读到　`docs/references/open-items.md:1382–1386,1461–1470` 和桌面轮第 1、2 行。旧 Controller 已向产品投递 L → 使用者更新、归档 Controller → `session-end → session-start(resume)` → 使用者分轮用自然语言要求 status、verify、对账 → 预览、确认、apply 首写、再 verify。工具名中无 Skill 或读参考，操作仍然正确。产品另在旧服务上导入被 `runtime-artifact-outdated` 拒绝，Stop 后检查 `stale/ask-user`，获准归档 → `absent-resumable/recover-session-and-continue` → 恢复、推送再导入。Controller 自己的 P 没进产品的 `sessionPrompts`。

读到　tmux 走自己的原地重启，`session-start(resume)` 后自带固定提示要求重读技能、参考再 verify。前轮看到提示到达，见 `w-tmux-triage-codex.md:64–67`、`src/hosts/claude-code/claude-code-tmux-asset.ts:121`。推断　自身这条 P 也不能证明已经读过，不改变其他窗口的判断、检查或导入。若旧产品当时在工作，tmux 检查先 `stale/wait-for-turn`，空闲后无 I 时 `stale/return-to-session`，收到的短句按 N 算。Controller 的重读与这个短句分开。

读到　`src/capabilities/observation/service.ts:920–951,1692–1700,2055`、`decide.ts:68–86,542–555` 和 `src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json:437–460`。`runtime.artifactVersion`、`artifactManifestDigest` 是本服务启动身份，可为空。缺摘要时 `artifactOnDisk=unknown`，服务版本已知且有更高启动版本时 `superseded`，同路径摘要换了 `changed`，否则 `same`。前沿 `runtime-artifact-outdated` 针对过期服务，写入处 `src/entrypoints/wakeflow-artifact-identity.ts:66–82` 实查本路径摘要，不能从另一版本出现就推出每次写必被拒。

推断　更新后直接恢复到新服务就可为 `same`，没有过期前沿。`lastObservation` 认观察器，窗口 `stale/unverified` 认启动事实。两者、绑定、认领、许可、N、L 或 P 都没有“这段对话上次读的技能和参考是哪版”。I9 记上轮换号时曾重读，同号重建时没有，故仅看版本也漏。无须新存阅读回执。

读到　发货入口逐处核对如下。
- `assets/agent-text/commands/status.md:8–17` 遇新版本再加载技能，`next.md:8–17` 包括用到的参考，`pod.md:8–15` 指技能和窗口参考。`quick.md:8–14` 要加载并先 status，`init.md:14–18` 和 pod 先预览。`assets/agent-text/skills/wakeflow-controller/SKILL.md:19–30,177–182,207–208` 日常每轮从 status 起，按步读参考，未给恢复后的新版本条件。
- `windows-and-pods.md:226–265,289–290` 说按重读的技能和参考做，旧工具定义可能仍在。`{{windowResume}}` 在 Claude 渲染时还加 `src/hosts/claude-code/claude-code-agent-text-profile.ts:211–221,251–270` 的 tmux 自重启说明与 desktop 更新后先重读要用参考的明文。`desktop-flow.md:291–308` 本身从服务换代直达 verify、对账。`src/capabilities/delivery/prompt.ts:231–232,267–268,480–482` 的投递重载给目标与 Test。
- `src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts:46,78` 与 `src/hosts/codex/wakeflow-workspace-host-resource-profile.ts:27` 决定换代归属。tmux 由 Controller 原地做，desktop 由使用者恢复后发消息，Codex 要重启应用。`src/hosts/codex/codex-agent-text-profile.ts:45,165–169`、`tooling/artifacts/build-plugin-artifacts.ts:968` 说明 Codex 不发命令。

**M5　建议跟着真正读到的结果走。** 推断　O5 约 `10/0/20/1`。在上面的 `runtime.view` 和 status Schema 加必有的固定字符串 `controllerHint`，摘要档、完整档、带不带 Demand 都一样。建议原句如下。

> Controller, if the artifact version or manifest digest has changed since you last read the skill, reload wakeflow-controller from disk and reread the references you need before your first write.

由读者比较已知值，空值或没有上次值不声称变过。已有过期处置仍优先。每个角色读 status 都多这句，只指向 Controller，不改 `next`、工具目录、技能、命令和参考。未读 status 的入口、没有留住可比身份的对话和旧服务仍无保证。能把句子送到不等于证明会照做。

取舍　只登记可省字节，但自然语言恢复路径已漏一次。只换技能 `Reading order` 和两个更新段落约 `0/0/0/4`，可压回原行，首次重读前仍拿着旧文本。只改命令漏 Codex。改 `src/capabilities/observation/contract.ts:27–36` 约 `1/0/10/1`，会占目录余量并改摘要，旧定义又可能留存。改 `src/entrypoints/wakeflow-public-mcp-server.ts:74–80` 的 instructions 同量，限 1,024 字节，恢复后是否重送 not sure，要看宿主会话。只在过期前沿加提示约 `10/0/20/1`，恰好漏掉新服务。以上文字办法均不改变历史读法或重启归属。

## M6 · 实施与核对次序

推断　先定 O1、O4、O5，做检查投影、目标补抓、status 提示与断言。O2、O3 的实现可按实测标签设计并独立验证，等开头 desktop 短测填表、使用者再裁决后才纳入存储和动作改动。先分开公开词表与私有读者，再接写入、判断与恢复，最后对齐参考、行文件、登记和制品。技术上能先做留一行的候选，不能把未测的一行当成两端已验。若按 O6 后移，O1 对象先只有计数。

计划第 3、4、9 节与 S 裁决定为 V1 → N → S → J → T → W，原来的 V2 已另列 H66。每批独立评审，修后重跑全部检查，主会话核对，第 1 档，源码和制品重建分开提交。W 之前封范围，W 跑 tmux、真实走查、使用者在场的 desktop 与一次整门。推断　全取约 **400 行**，其中手写 src 约 110，hook 与助手约 20，测试与行文件约 230，文字约 30。实际差量须实现后统计。

### 静态预期与要补的断言

以下都是推断，not checked。“预计变红”指先改实现仍留旧断言，未声称运行结果。

- H54　现有 `tests/application/observation/window-judgment.test.ts:470–498` 的外来后不推应保留，单加投影未找到必须变红的判断断言。`tests/capabilities/endpoint/inspect-observation.test.ts:128,386`、`inspect-stale-delivery.test.ts:177` 增两端真实检查结果，核零、一、缺项，旧结果与未知落地不伪造零。`tests/application/observation/window-delivery-facts.test.ts:85,128` 的对象等值在新增 O3 内部项后预计变红，沿同文件第 147 行的外来例补 Codex 有 L 与只有返回的区别。
- H63　`tests/hosts/claude-code/claude-code-hook-fragment.test.ts:26–37,111–115,145,161,225` 的键序与 `tests/support/observed-hook-record.ts:48–67,117–124` 的穷举预计先红。`tests/entrypoints/wakeflow-hook-observer.test.ts:568,803`、`wakeflow-hook-record-producibility.test.ts:112,156,300,456,524` 加实测样本、顺序、读者与助手枚举，核绑定写、未绑不写、别的原因不写、空槽、不投影成 Stop，Codex 片段不变。
- 直接扩全表会使 W32 类型和三枚举等值变红，按 M4 拆并钉住。`tests/kernel/hook-observations-forward.test.ts:153`、`hook-observations-forward-property.test.ts:156` 保留未知名用例。`tests/capabilities/observation/service.test.ts:452,659` 与 `tests/capabilities/evidence/service.test.ts:422` 加通知 → I，前条公开观察仍在，attention 清掉，按号不可选 I，通知照常可选。
- `tests/application/observation/window-judgment-product.fixture.ts:42–58` 给落地未导入加 I 案例，`window-judgment-product.test.ts:89–95,190–205,254` 的“恢复必推”和组合总数预计变红，按实际枚举更新。`window-judgment-steps.test.ts:467,497–526` 也钉住总数，连同 `window-facts-observation.test.ts:106`、`window-judgment.test.ts:112` 先补必填事实。
- 在 `tests/capabilities/endpoint/nudge-limit.test.ts:120`、`recover-without-nudge.test.ts:215`、`tests/capabilities/observation/status-window-judgment.test.ts:154,235` 核 M4 每行与无 I 对照，尤其 N 未送不计、三次以后、换绑、清空与恢复无暗推。`tests/capabilities/result-review/completion-redo.test.ts:221` 加报告后 I 对照。
- X46 ④　分类不改，原断言应留。`tests/governance/result/target-session-prompts.test.ts:30,69,88`、`tests/capabilities/result-review/session-prompts.test.ts:130–177`、`decide.test.ts:149`、`tests/governance/observation/demand-judgment.test.ts:768` 补同形 P、报告前后、异会话、未申报提醒、已有申报和允许决定不变。用存入事件对评审单元，不以文字推导来源。
- H61　`tests/capabilities/observation/service.test.ts:1648,1700,1730,1875` 的 runtime 等值预计变红。补所有服务状态、同号异摘要、两宿主与摘要档，提示不改路线。`tests/artifacts/agent-text-live-guidance.test.ts:1282`、`agent-text-cleared-window.test.ts:88,172`、`agent-text-claims-and-choices.test.ts:172,231,262,305` 钉住的旧句随 H54、H63 重写预计变红。重查 M2 的行数、渲染字节、词数与目录摘要。

### 只能在现场核对的行

推断　借 `tooling/live/rounds/tmux-1.4.12.ts:92,153–171,253,394,594` 与 `tooling/live/rounds/desktop-1.4.12.ts:61–83,88,123,149,240–266,303` 分开写 W 的行，保留无 I 的对照。工具调用核步骤，记录核落地和导入，人工见证按键、背景来源与重读。

|项目|tmux|desktop|
|---|---|---|
|H54|在 `text.continue-phrase-recorded-as-nudge` 另开一份，落地后使用者直接给目标一条普通消息，留到静满再看窗格和检查|在 `desktop.quick-demand` 加同样切点，以单会话观察检查。两端都看 `none`、外来 1、无 N，再对导入事件与评审单元|
|H63|把原 Esc 行改为命令中与输出中按停，等够后检查无推。用 `window.absent-after-landing-resumed-once` 对比关窗恢复，加更新与清空切点|第 7 行由使用者按 app 停，观察一次唤醒与检查，按 M4 实测行核对，不代发。使用者在那里继续，再核外来、归档确认与认领。第 2 行复核有无 I 的旧版恢复|
|普通停住|另让任务自然结束一轮而未导入，没按停没外来，再看一次推送、三推耗尽。没出现就记未见|第 7 行另外留无按停对照，按 `ready → send_message → P` 核，不能再拿停键证明正常 nudge|
|X46 ④|借 pod 行在目标 L 后让实际后台命令在报告前结束，记哪一会话、事件次序、许可与摘要匹配结果|第 9 行把观察放在产品或 Test，Controller 等待作异会话对照。两端都对检查、存入数、评审提醒，若没触发就不定来源|
|H61|更新行核自重启提示，再用自然语言恢复，按工具名核首写前确实加载技能、读所需参考|第 1 行继续仅用自然语言，归档恢复后先 status，再验证、对账。核新服务为 `same` 时提示仍到，逐项见证重读，不能只看 apply 做对|

### 查阅与障碍

只用 `cat`、`ls`、`rg`、`sed`、`head`、`tail`、`wc` 等读文本、定位和计数，只写本页。长输出有截断，改按行段核对。起初查的 result-review 下 projection 与 delivery 下 landing 文件没有匹配，参考目录也没有按 tmux 命名的文件。改查 `windows-and-pods.md:289–290` 的渲染取值，并从 `src/capabilities/result-review/service.ts:1000–1017`、`src/kernel/prompt-digest.ts:92` 追调用。`docs/reviews/2026-12-07-1.4.12-working-notes/w-tmux-triage-codex.md:3` 说明驱动者原笔记未提交，只能交叉读追查、行文件和门日志。

## 没有核对的

- not checked　没有运行代码、构建、生成、测试、门或现场轮次，未联网核宿主文档。预期变红、预算实差、目录摘要、产物与实际步数须由 M6 的检查和重建确定。
- not sure　desktop 按停是否跑 Interrupt、`source/reason/via`、后续 Stop，须使用者在场抓取。tmux 普通会话的样本也未证明部署的插件能收，须在绑定窗口核落盘。未测 2.1.335 之前的 Claude 对整份 hooks 配置的处理，须用旧宿主加载并观察原有事件。Codex 归因须看主线程事件样本。
- not checked　落地目标的后台完成提示、真实停住、恢复动作和按停后的再次工作、自然语言恢复是否真重读，须看上表各端记录与见证。现有资料不足以承诺没有记录时能防止每一次误推。

## 对登记簿的更正

- H54　`open-items.md:1345–1348` 的“一直”只在前提不变时成立。数已经在窗口层，缺在检查投影。外来不等于使用者。门日志 §13.380 记录的是文字清查，没有测到无限等待。
- H63、X43　`open-items.md:1395–1399,2348–2351` 说的没有记录限当时登记的事件。先量推翻了 tmux 宿主不报的泛说，app 仍未知。判断也没有“缺 Stop”这个条件。先量第 85 行只看来源的建议与本页的双标签取舍不同，其他原因组合未实测。两次推后反应相反，不能把任一次当规律。
- X46 ④　`open-items.md:2362–2368` 的标题 T 按最后落地的批次标记（`docs/progress/consolidation-gate-log.md:8617`），不用改标题，计划把④交 J，①至③留 T。“导入之前”实际截到 `reportedAt`，推送摘要集合也没有 `target-session-prompts.ts:160` 注释所说的区间限制。`src/contracts/schemas/entrypoints/wakeflow-target-result-review-inspection-result.schema.json:1717,2842` 与评审参考对 `unobserved` 的无落地解释比代码窄，本批只换参考原句，Schema 说明差异登记。计划说分类不用量，仍要求在目标抓一次，原轮没有那份证据。
- H61、I9　`open-items.md:1382–1386,1461–1470` 对桌面轮工具次序的记录成立。窗口参考相关句现在在 `windows-and-pods.md:244` 附近。只数三个命令和一段源文字漏掉了渲染时加入的 desktop 参考重读句和 tmux 自重启提示。更新了进程、重读过文字、正确完成操作是三件可以分开的事。
