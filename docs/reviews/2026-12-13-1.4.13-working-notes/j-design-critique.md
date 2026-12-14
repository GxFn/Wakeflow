# J 批设计说明的批评（j-design.md）

只读核对，没有构建、测试、npm 或写入 git；行号指开版时这棵树（与快照同一提交）。

## 1. 结论

- O1 保留，缩小：计数照做，与 O3 的布尔放进同一个对象，文字只换一处。
- O2 缩小：记 `user-interrupt` 可以，但 status 的枚举直接加名字（结果 Schema），只让证据一侧封闭；不改助手、不重建助手；先过两道门：旧宿主对 hooks.json 里未知事件键的处置，与 desktop 的量。
- O3 缩小：只动 `stalled` 一行（按停与外来提示同等，关掉续跑）；恢复、换代、清空三行登记一行；`cleared/none`、status 为清空窗口读投递、`deriveCompletionQuiet` 排除 I 都删。
- O4 缩小：不用补抓，文字照改，归维护者；O5 换掉：不在每次 status 里放固定句，改发货文字（或按计划挪 1.4.14）；O6 换掉：desktop 不报这组标签时 O2、O3 不做，只登记加一句文字。发现：BLOCKING 1，SHOULD-FIX 8，NIT 7。

## 2. 发现

### BLOCKING

**B1　旧宿主遇到未知的 `Interrupt` 键会怎样，是 O2 的前提，使用者那页没有写。**
O2 往两种传输共用的 `hooks/hooks.json` 加一个事件键（`src/hosts/claude-code/claude-code-hook-fragment.ts:145–154`）。
宿主 2.1.335 才有 `Interrupt`（open-items X43 的 2026-12-07 一行），Wakeflow 没有写下宿主的最低版本（`src/hosts/claude-code/` 里查不到）。
已经有过整份文件不生效的先例：同一文件第 39 行写着，认识 `onFailure` 的宿主遇到非法取值，`PreToolUse` 所在的整份 hooks 都不生效。
整份失效时 `UserPromptSubmit` 也跟着没了，这正是落地唯一的宿主证据（ADR-0035 第 8 条 Q3），这个工作区里所有投递都证明不了落地。
s7 第 99–100、161–162 行建议先确认宿主忽略未知事件键再发。说明只在第 123 行和第 199 行写了“not sure”，给使用者的 O2 与 M6 的次序都没有把它列成门。
改法：O2 的那一段写明前提，“比 2.1.335 早的宿主载入带未知事件键的 hooks.json 时，其余事件照常运行”，由宿主文档或发布说明证明，或在旧宿主上测一次；证明不了就声明最低宿主版本，再请使用者定。M6 里这一步排在接入写入之前。

### SHOULD-FIX

**S1　“私有事件”不比把名字加进 status 的枚举小，只有证据一侧必须封闭。**
三个枚举的性质不同。`wakeflow-status-result.schema.json:986–994` 与 `wakeflow-record-evidence-result.schema.json:76–84` 是结果 Schema，不进 `tools/list`：MCP 工具里没有 `outputSchema`，结果由 `src/kernel/tool-registry.ts:81` 按本版校验。
`managed-evidence-manifest.schema.json:110–118` 才是存下的合同：旧构建读到含新名的清单会失败。
说明的路线要拆公开子集，在 `workspace-observation.ts:617–669` 跳过 I，还要让 `lastObservationOf`（`src/capabilities/observation/service.ts:958–973`）另外记住“前一条公开观察”，这是新的逐会话状态。
直接把名字加进 status 的枚举，这几处一行都不用改，Controller 还能看到最近一条是 `user-interrupt`。证据一侧不论走哪条路都要排除 I（`managed-evidence-capture-planning-service.ts:624–637` 按记录号投影事件）。
改法：`HOST_HOOK_EVENTS` 是全表；另立 `EVIDENCE_HOOK_EVENTS` 给清单与 record_evidence 结果用。W32 测试（`tests/contracts/vocabulary/host-hook-events.test.ts:26–71`）改成 status 对全表、证据两份对子集；status 的结果 Schema 重新生成。

**S2　助手的事件表不用改，也就不用重建、不用重新发布。**
说明第 120 行要给 `shared/cleared-session-records.mjs:20–27` 加上 I，“重建两个助手”。这份表只用来找已绑定的旧会话在清空结束之后的记录（同文件 68–80 行）。
I 只为已绑定的会话写（`wakeflow-hook-observer.ts:514–531`）。旧会话已经结束，接替的会话还没绑定，两边都不会写 I。旧会话要先恢复才可能有 I，而恢复会先留下一条 `session-start`，助手已经看得到。所以服务端与助手的结论一样，ADR-0035 第 5 条（两份规则一致）不受影响。
反过来，改助手的字节会让每个工作区的 `host-settings-assets` 在对账之前一直是红的。改法：删掉这一项，在 `wakeflow-hook-record-producibility.test.ts:458–463` 的例外里写明为什么不列 I。

**S3　O3 超出了 H63，`cleared/none` 还另外造出一种状况与动作的组合，并逼 status 多读一次。**
`stalled` 以外的几行，都要在按停之后再发生第二件事才走得到：关窗或归档之后恢复、插件更新、`/clear`。这几种都没有出现过。
三行里本来就有不带那句话的动作可用：`recover-session`、`restart-in-place`、`return-to-session-quietly`（`claude-code-window-steps.ts:119–153,193–211`）。
说明却给清空那一行发明了 `cleared/none`。status 不为清空的窗口读投递（`service.ts:1119–1134`），算出来的仍是 `return-to-session-quietly`，路线是 `window-session-cleared`（`decide.ts:345–347`）。检查给 none，status 却一直列着这条路线，所以说明第 105 行只好再让 status 多读一次。
它还只在有 I 时不撤销 `/clear`，与现行的 Y22 做法和 `windows-and-pods.md:172–175` 不一致。
改法：这一批只改 `stalled`。要成套做的话，用同一个谓词换成已有的三个安静动作，不新增组合，status 不改。三行先登记一行。

**S4　`deriveCompletionQuiet` 排除 I：没有出现过，又要动一份已经顶着上限的参考。**
走到这里的顺序是：报告、按停 I、没有 Stop。钟只是从报告挪到 I，通常就几秒（`decide.ts:331–342`）。使用者刚停下就准入再做一遍，本来也不该。
改法：删掉；不改 `review-and-completion.md:56`。

**S5　O4 不用补抓。**
`classifyTargetSessionPrompts`（`target-session-prompts.ts:176–182`）只看许可与推送摘要。先量第 13 行说宿主自己开的一轮会先写 `UserPromptSubmit`。观察器对已绑定会话的每一条提示都照写，不看内容（`wakeflow-hook-observer.ts:391,514–531`）。X46 ④ 也已经在一个绑定的会话（pod 的 Controller）里看到过这样一条记录。cross-host-study 第 50 行同样记着，后台的子代理回报也会触发它。
所以它算作外来，是由代码推出来的，补抓证明不了更多。它还要在 W 里占一行，O4 也因此等着现场。
另外，这只是文字，不改存储、公开字节或判断：归维护者，不是使用者的决定。改法：现在就改 `review-and-completion.md:41–48` 那几行，行数不增，保留 permit 与 nudge 两类的定义和“不是对目标的指责”。

**S6　O5 每次 status 都带一句固定的话，几种办法里它长期的代价最大，计划也说它最先挪。**
三种办法的读法：
(a) SessionStart 的 hook 往会话里送文字。今天的观察器什么也不回给宿主：ADR-0023 写明记录之外唯一允许的宿主写效果是 tmux 的窗口选项（`claude-code-hook-observation.ts:62–67`）。要回文字，得改 ADR，又是 ADR-0035 第 14 条所说的新机制。tmux 自重启已经送了一句（`claude-code-tmux-asset.ts:121`）；Codex 能不能这样做，读代码看不出来。这一版不宜做。
(b) status 读的时候推出来。status 认得出调用的窗口（`service.ts:2002`），会话记录也都带着 `artifactManifestDigest`。对“调用者的会话在当前运行时这一段开始之前就有记录，且那些记录的摘要不同”，说一句。不用存“读过”的回执；只在恢复的那个会话里出现，那个会话结束就不再有；Codex（`callerResolution: none`）照今天的样子。大约 30 行源码加 Schema。
(c) 只改文字。在 H61 里 Controller 照着走的正是 `desktop-flow.md:303–305`，以及渲染时加进去的 `claude-code-agent-text-profile.ts:257`：status 当前就去 verify，中间没有重读这一步。在这两处与 Codex 那句（`codex-agent-text-profile.ts:165–169`）里加“先从盘上重新加载技能和要用的参考”，约 3 行，不动技能的预算（技能是 220/220 行，渲染后 2,481/2,500 词，再加一句就超过词数上限）。

只有 (a)、(b) 和说明的办法够得着更新之前开始的对话。可是 H61 里每一步都做对了（open-items 1382–1386）。
改法：做 (c)，(b) 登记为下一步；固定的 `controllerHint` 删掉。要是工期紧，照计划第 3 节最后一条整件挪到 1.4.14。

**S7　O6 要求 desktop 不报也照装，与这一页要解决的事不相称。**
真实发生过的只有一次，在 desktop 上（H63，第 7 行）。tmux 上的几次停都是行文件为了造“停住”故意按 Esc（`tooling/live/rounds/tmux-1.4.12.ts:158–171`）。
如果 app 不报这组标签，O2、O3 只对一种在真实使用里还没见过的情形起作用。这批又会把各轮造停住的办法拿掉：tmux 上按 Esc 之后就不再是 `stalled`，推一句继续那条路在现场就验证不到了（说明第 188 行自己也写了“没出现就记未见”）。
改法：O6 写成有条件的。desktop 量到 `user/stop`，就做 O2 与 S3 收窄后的 O3；量不到，就登记 X 一行，只加文字：窗口回复说它的使用者停下了，就不再推，告诉使用者一次。D29 ② 另登记一行：各轮要换一种造停住的办法。

**S8　O3 的英文句与留着的句子打架。**
“or you know the user stopped the turn … Never send a push” 让 Controller 凭自己的判断跳过 `judgment.steps`，可 `windows-and-pods.md:103` 写的是 “Do the steps as given”。
要留这条例外，就写清楚例外是什么：在窗口自己说使用者停下的时候，并且与那一句写在同一处。
“rearm a wake” 容易读成 `wakeflow_rearm_delivery`；规划参考的说法是 “arm it once more”（`planning-and-delivery.md:443–444`）。
步骤已经不带那句话了，“add a continue phrase on recovery” 就是多余的。

### NIT

- N1　说明第 90 行规定 I 的 `turnId`、`permissionMode` 为 null。现在的 `recordInput` 对每种事件都写这两项（`wakeflow-hook-observer.ts:390,399`，`turnId` 取 `prompt_id`）。走 `recordInput` 的代码更少，也不用为 I 另写一条路径；`permissionMode` 在 `workspace-observation.ts:655` 还有读者。
- N2　Interrupt 为什么要沿用 Stop 的同步处理器，说明没有说。Stop 同步是因为它是完成证据（`codex-hook-fragment.ts:19–21` 讲了同样的理由）。I 只问“落地之后有没有”，与先后无关，用异步就不会拖慢 Esc 之后的界面。
- N3　tmux 的窗口状态在 Esc 之后一直停在 `working`（`claude-code-hook-observation.ts:75–94` 没有对应的事件，没有 Stop 也就不变）。加一行 `case "user-interrupt": return "idle"` 就是使用者看得见的修正。说明第 118 行说“不从顶栏判活”，没有错，只是漏了这一处。
- N4　ADR-0035 第 14 条与 `retirement-conditions.md:10`：新增一种记录要在同一批里加一行退场条件，说明只写了“复核”。
- N5　部署那段（第 123 行）可以压成一句：部署前 status 不应列出过期的窗口。1.4.10 的服务在任何更新之后都会被判过期。
- N6　估的量：O2+O3 的 80 行 src 偏少。光是拆分、两处收窄、前一条公开观察、证据排除、观察器与画像、判断四处、status 多读，就超过 120 行。
- N7　引用错一处：结果 Schema 的校验不在 `wakeflow-public-mcp-tool.ts:197–216`（那里是规范化与脱敏），在 `src/kernel/tool-registry.ts:81`。

### 对 brief 各问的回答

- O1 出现的条件对，也推得出来，不用再读第二次：`delivery !== null` 说明读全了，再加上 `landing !== null` 和 `!resultImported`，都在 `windowJudgmentOf` 手里（`endpoint/service.ts:1259–1268`）。
  有没有这个数，Controller 的动作只差一点：现行文字（`planning-and-delivery.md:425–428`）是安静久了就问使用者；有了数，计数为 0 而还没静够时就不会问早，问的时候也能说出“有 1 条”。
  另设一个判断值的代价大一倍，也不给别的行带数，说明的取舍成立。
- O3 的“记录了按停，对判断来说是不是只是又一件不是我们做的事”：对 `stalled` 一行，是的。最小的改法是把 `deliveryStalled`（`window-judgment.ts:311–319`）的条件加上“落地之后没有 I”，并在 `afterLanding`（`window-delivery-facts.ts:97–108`）已经读出的同一份清单上数一下。这样不加动作，也不加组合。
  留着没解决的，是 S3 里的三行，和使用者先停、又在窗口里叫它继续、之后真的停住这种情形。后一种的顺序是 L、I、P（外来）、Stop、静：今天光凭 P 就已经是 nominal/none（H54），I 什么也没多加。
  谁会发觉：Controller 自己再设一次的唤醒，到点检查，按现行文字问使用者。说明那句 “never … rearm a wake” 把这一次也拿掉了，以后只能等使用者自己来说。建议保留一次唤醒，报告一次之后才不再设，并把这一点登记。
- 旧构建：1.4.11 起，事件名不认识的文件在解析之前就跳过，不计数，照龄修剪（`hook-observation-directory.ts:21–25`、`hook-observations.ts:93–98,1150–1152`）。1.4.10 及更早把它算作 skipped，永远不修剪（同一处注释；s7 第 87 行说 status 会降级、verify 会红）。
  宿主一侧见 B1。Codex 的 hook 片段不变，按定义哈希的信任也就不受影响（`codex-hook-fragment.ts:13–23`）。
- 两种传输：观察器和 hooks.json 是同一份，所以代码同时落在 tmux 和 desktop 上。app 要是不写 I，缺的是宿主的事实，登记 X 一行就合双传输的规矩。
  共享代码里没有按宿主或传输名的分支：`isUserStop` 是宿主画像的成员，ADR-0035 第 5 条 (a) 允许；Codex 那边恒为假，而 Codex 的在场本来就总是 unknown，从来不会判成停住（`codex-window-transport-port.ts:33–35,51`）。
- “desktop 的答案只改表里一行”：对代码来说成立。谓词不看 `via`；标签不一样，就当作没有证据。对决定来说不成立，见 S7。

## 3. 引用核对

逐条打开核对了 103 处 `path:line`，覆盖了每一项建议依据的引用：完全对 97，说法对、行号偏 5，错 1。

- 行号偏：`claude-code-hook-observation.ts:75–94`（那是窗口状态的映射，剥外壳在 32–59）；`target-session-prompts.ts:65–83`（解析的字段表，归类在 159–195）；`result-review/service.ts:1238`（释放栅栏）与 `:1515`（准入视图）引来说快照，不贴切；`demand-archive-page.ts:1111`（列提醒项，数字在 1709）。
- 错：`wakeflow-public-mcp-tool.ts:197–216`，见 N7。
- 核对过、成立的说法（选几条）：
  - 停住一行要求外来提示为 0（`window-judgment.ts:311–319`）。
  - 两个调用者都只按窗口筛推送记录（`window-delivery-facts.ts:103–107`、`result-review/service.ts:1103–1107`），所以第 160 行注释里说的“区间里”与代码不符。
  - 导入数到 `reportedAt` 为止（`service.ts:1071`）。
  - status 的两种回去，路线是同一条（`decide.ts:345–347`）。
  - 1.4.11 的未知事件规则（见上）。
  - `-<事件>-` 的子串规则，因此不能叫 `user-stop`（`hook-records.mjs:39`、`host-hook-events.test.ts:79–90`）。
  - 预算：技能 220/220 行、13,597/13,824 字节；评审参考 490/490；命令上限 50；目录余 480 字节（`agent-text-honesty.test.ts:73–105`、`wakeflow-public-mcp-catalog.test.ts:217–218`）。
  - 测试引用 22 处，全部对得上。

## 4. 我会怎么做

**O1。** `windowJudgmentOf` 把它已经取到的 delivery 交出来。`inspectionResult` 在 `judgment` 旁边加一个可省的 `sinceLanding: { outsidePrompts, userStopped }`，第二项只在 O2 做的时候才有。只换 `planning-and-delivery.md:425–428` 一处文字，判断表那一行不动。约 15 src、30 测试、4 文字。

**O2（以 B1 与 desktop 的量为前提）。** 改动是：hook 片段加 `Interrupt`，用异步处理器；观察器的 `HOST_EVENTS` 映射加一项，按画像的 `isUserStop` 只收 `user/stop`，其余的照“未知事件”略过；`HOST_HOOK_EVENTS` 加 `user-interrupt`，另立证据子集；status 的结果 Schema 加这个名字；证据按记录号选到 I 时拒绝。
助手不改。tmux 的窗口状态映射加一行（N3）。约 40 src、10 hook、60 测试。

**O3。** `WindowDeliveryFacts` 加 `userStoppedSinceLanding`，`deliveryStalled` 读它，就这些。恢复、换代、清空三行登记一行，写明可用的安静动作，等真的发生再做。
文字一句，放在 `planning-and-delivery.md` 停住那一段：落地之后使用者按停过，判断就不再给 `continue`，Controller 告诉使用者一次，再设一次唤醒之后就不再设，继续与否由使用者在那个窗口里决定。约 5 src、30 测试、5 文字。

**O4。** 不补抓。重写 `review-and-completion.md:41–48`，行数不增：外来提示里也可能有宿主在后台命令结束之后自己开的一轮；`unobserved` 有三种原因，都表示这一段没数到。约 0/0/0/6。

**O5。** 改 `desktop-flow.md:303`、`claude-code-agent-text-profile.ts:257` 和 Codex 的更新那一段，各加一句：status 当前之后、verify 之前，先从盘上重新加载技能和要用的参考。三条命令的条件从只看版本号改成版本号或摘要。
(b) 登记下来，等哪一轮现场证明文字不够再做。约 0/0/4/6；也可以整件挪到 1.4.14。

**合计。** O2、O3 都做时，约 60 src、10 hook、125 测试、20 文字，大约 215 行；desktop 量不到时，只做 O1（去掉 `userStopped`）、O4、O5 和一句“窗口回复说使用者停下了就不再推”，大约 70 行。

## 5. 没有核对的

- 没有运行任何代码、测试或生成。上面估的行数、会变红的断言、预算的实际差额，都没有量过。
- 旧宿主（早于 2.1.335）对 hooks.json 里未知事件键怎么处置：没有联网，没有查宿主文档，也没有旧宿主可试，见 B1。
- desktop 的 app 里按停，写不写 `Interrupt`、带什么标签、`via` 是什么：要使用者在场量。Codex 的 `Interrupt` 能不能看出是使用者停的：没有样本。
- SessionStart 的 hook 能不能在 `resume` 时把文字送进会话（O5 的 (a)），读代码看不出来。
- 门日志 §13.380 至 §13.382 只读了引用到的几行。桌面一轮的笔记只信了说明转述的那几行，没有逐行重读。s7 说 1.4.10 会让 status 降级、verify 变红，依据是它引的研究，我没有在 1.4.10 的代码上核对。
