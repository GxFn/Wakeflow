- H22（使用者 O1）建议 S1 只在能读到启动参数时记 `launchFlags.effort`，不另存启动模型和权限模式。
- H20 ③（使用者 O2）建议把这次传入的强度用于首个有值的 `Stop`，识别有基准的首轮前变化。无参数段仍按段内变化读。
- H20 ⑥（使用者 O3）建议保留同一写入权限下的伪造限度，register, do not fix。新键不证明是谁改的。
- H19（使用者 O4）建议 S2 留下 `Stop.model` 并更新 status。暂缓新增 `model-switch`，暂不把观察值送进重开的 `--model`，手设模型跨重开保留仍未解决。
- X40（使用者 O5）建议只在 Controller 新开的 desktop 会话接管后、交给使用者前设一次解析出的强度。仍分 S1、S2，desktop 非缺省模型等使用者在场量。

## 使用者确认页 · 裁决 4

以下是待确认的字节与范围。读到｜`docs/reviews/2026-12-13-1.4.13-plan.md:47,71-72,135-137,172-173,181-183` 同意了方向，要求再看格式。建议本块用一个可选键，不增加事件，不替 J 决定 `Interrupt`。

**O1　启动参数。** 建议把三项缩为一项。私有 v1 的 `session-start` 增加可选 `launchFlags`，有值时恰为 `{"effort":"high"}` 这样的对象，唯一成员 `effort` 必取 `low`、`medium`、`high`、`xhigh`、`max` 之一（现有宿主集合见 `src/hosts/claude-code/claude-code-window-launch-instructions.ts:153-154`）。
- Claude Code 两种传输由同一个 hook 观察器写。在匹配工作区的 `SessionStart`，即使尚未登记，也只摘取本次启动实际可读的 `--effort` 标签。新起的 `startup` 取实参，`resume` 只取父进程参数中 `--resume` 点名本会话且同时带 `--effort` 的值（助手会这样传，实际可见性待核）。无参恢复、desktop 无参接管、进程内清空或压缩、其他或缺失来源均无值。无值就省略整个键，不写空对象，不在每条记录上写 null。
- 不留参数串、路径、提示、进程或会话标识的副本，不留启动模型、模式、来源猜测。键缺席读作 null，表示不知道本段传入的强度，不能补成配置、缺省、上一段的参数或使用者选择。旧记录、旧观察器、未报值的宿主与 Codex 都如此。原有顶层 `effort` 仍专指 `Stop` 的报告。
- 读者是端点调用的 `windowSessionChoicesOf`。它要回答“第一条带强度的回合报告与这次传入的值相同吗”。`status`、证据清单与投递不展示这个键。

**O2　强度的解释。** 建议只用本段 `launchFlags.effort` 与第一条带强度的 `stop` 比较。相同不新增选择，无值按现有段内规则。差异是携带候选，不能证明操作者。可能改变 `inspect.launchValues.effort`、执行参数、重开换绑时的 `launchValuesNotConfigured` 和已有绑定名 `sessionEffort` 的值。没有新成员、来源词或拒绝。权限模式的规则不动。

**O3　证据限度。** 建议把 H20 ⑥ 作为已知限度保留，明确覆盖新增基准及 desktop 重开。没有独立的真实性来源，不新增写守卫、确认或拦截。

**O4　回合的模型。** 建议 Claude Code 两种传输共用现有同步 `Stop`。观察器只为已绑定会话把输入 `model` 写进已有 `stop.model`。Codex 仍只在开始时按输入记模型。只取模型标签，沿用内核 `model` 的可打印无空白词法与 256 字符上限。新增采集的投影只取由英文字母开头、其后为英文字母、数字、点、下划线或连字符的模型名，例 `claude-opus-5-5`。不从参数、路径、资源标识或对话推导，带路径的云资源名不采。未报告或取不到标签仍为 null。原 `session-start.model` 的读写范围不变（`tests/kernel/hook-observations.test.ts:1012-1018` 的旧范围含 ARN，例名见 `docs/reviews/2026-12-07-1.4.12-working-notes/w-desktop-round-notes.md:96`）。
- 读者是 `wakeflow_status`。绑定会话的 `session.model.observed` 改指本会话最近一次带模型的 `session-start` 或 `stop` 所报的值，没有则 null。它没有“现在仍在用”“使用者选了这个别名”的含义。旧记录只能贡献已有的值。不加 `requestedModel`、`switchSource`、`sessionModel` 或新事件。重开仍只按配置传模型。
- 此项收窄 H19 的交付范围。完成一轮后可看见报告值变了，空闲时切换、切换者与应传的别名仍不可知。是否跨 desktop 接管保留另量。

**O5　desktop 新会话。** 建议把 `set_session_effort` 加入开窗序列，使用 `launchValues.effort.used`，并让助手的 `afterTakeover.effort` 把同一值交给没有判断步骤的重开。`inspect` 结果 Schema 的 `host-tool` 增加此工具及需要项 `effort`，与模式同样带 `value`。有效且异于配置的强度由 `transport` 改为 `session`，用会话值，沿用 `sessionEffort`。助手输出与发货文字一起改，tmux、Codex 不变。只在开窗者刚开出的新会话初始化一次，使用者已经改选就不设，不给恢复、接替或已经交给使用者的窗口补设。应用未执行时如实说，不重试、不挡投递。

**旧读者与部署（O1、O4 共用）。** 读到｜`src/kernel/hook-observations.ts:89-98,299,329-341,539-556,604-668`，`src/hosts/claude-code/assets/shared/hook-records.mjs:39,63-67`，`docs/references/open-items.md:1159-1164`，`docs/reviews/2026-12-03-studies/s7-own-observations.md:86-87,97-98`。
- v1、文件名、记录标识算法和 30 天保留期不动。1.4.10 起解析跳过陌生键，认识 `model` 的内核按标签读，旧 status 只挑开始，旧端点不用新基准。两个已发布助手按事件名选文件，读取所需成员，不查完整键集。旧构建不会由此获得新行为。
- 1.4.9 及更早遇陌生键会拒整条，影响 status、verify 和回退。这在 1.4.11 每条都写 `effort` 时已经存在。部署前先让仍驻留这些服务的窗口换到已容忍键的构建，含 Controller。无需为新键预先重开 1.4.10 及以后的窗口。旧观察器漏记的段不补写。
- 本案两宿主的 `hooks.json` 都不动，无未知事件配置问题。若改选事件，1.4.10 及以前的服务须先换代，回退时会把新文件计入 skipped、status 降级、verify 的 hook 通道受影响且本身不修剪。1.4.11 起跳过、不计、照龄修剪（`src/kernel/hook-observation-directory.ts:21-30`，`src/kernel/hook-observations.ts:1146-1150`）。`model-switch` 不包含旧助手匹配的任何完整事件段。2.1.346 接受了含 `PostModelSwitch` 的设置，未验证插件加载（`docs/reviews/2026-12-13-1.4.13-working-notes/host-facts.md:8,30,65`）。老宿主会否拒整份含陌生事件的配置，not sure，须在目标版本加载插件核对。
- 标识不变不代表文件摘要不变。`src/kernel/hook-observations.ts:1523-1529` 与 `src/governance/evidence-publication/managed-evidence-capture-planning-service.ts:622-642` 按文件取摘要，证据投影仍只带原来的成员。无历史迁移。
- 推断｜部署时区分能读记录和能执行新步骤。旧 Controller 的服务不会发新步骤，旧助手不印强度，旧结果 Schema 的枚举也不接受新步骤。S2 随正常更新发布助手、更新 Controller 并重读参考。旧助手缺项时按 X41 现有做法读同一次 inspect 的 `launchValues.effort.used`，不从配置猜，不增版本判断（`docs/references/open-items.md:2331`，`src/hosts/claude-code/claude-code-agent-text-profile.ts:166-173,263-265`）。

## 维护者的依据与选项

下列“读到”均为 by reading，现场事实来自已经写下的记录。“推断”包括设计效果、预计变红及行数。费用依次为手写 src（含手写结果 Schema，扣除助手与发货文字）／助手源／测试／文字，单位为行。留现状均为 0／0／0／0。未另列的选项沿用确认页的旧记录与 Codex 读法，不动请求、拒绝、绑定格式与结果形状。备选不计入总数。

### M1　H22 · 启动时传了什么

读到｜`src/hosts/claude-code/claude-code-hook-fragment.ts:12-21,145-152` 的 `SessionStart` 和 `Stop` 同步。`src/entrypoints/wakeflow-hook-observer.ts:151-165,219-223,385-413,510-530,671` 读入三项，但只在开始留模型和 `startSource`，只在停止留 `effort.level`，权限模式在报告它的事件上都留。起止写到每个匹配工作区，其他事件只为已绑定会话写。后台首轮完成时尚未绑定，不能指望有它的 `stop`。

读到｜`docs/reviews/2026-12-13-1.4.13-working-notes/host-facts.md:8-15,24-34,61-65` 的 tmux 抓取没有经过助手。新起时父进程参数可见三项，输入带解析后的模型，缺强度与模式。无参恢复开始不带模型、参数里也没三项。完成的回合输入三项齐。带 `high` 启动、无参恢复首个 `Stop` 报 `medium`。

读到｜`src/hosts/claude-code/claude-code-window-launch-instructions.ts:123-139,169-208,235-261,284-309,328-346` 两边都按角色取强度与可选模型，模式用整体配置。角色取值依次看本角色、`default`、模板（两边强度 `xhigh`，模式 `auto`），模型没有模板缺省（`src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts:48-57,80-85`）。启动带解析出的模式、强度，配置有模型才带 `--model`。模式次序为 `default`、`acceptEdits`、`auto`、`bypassPermissions`，重开取较紧者，表外不带，desktop 把结果中的 `bypassPermissions` 换成 `auto`。

读到｜`src/hosts/claude-code/assets/tmux.mjs:895-899,1015-1049,1145-1147,1269` 恢复、原地重启和撤销清空保留强度，去掉模型与模式。`src/hosts/claude-code/assets/desktop.mjs:686-696,753-795` 只在 `--bg` 带启动参数，停掉后用 `--desktop --resume` 接管。

读到｜`src/capabilities/endpoint/service.ts:1070-1095,1955-1965` 和 `src/workspace/wakeflow-window-session-values.ts:48-88` 在登记或换绑时记配置与来源为 `session` 的携带项，执行摘要只覆盖配置侧。原地重启不写绑定，`relocate` 不换绑。登记时重算的值不能证明上次进程收到的参数。

推断｜仅用现有记录能回答最近一次报告的强度，不能从首个 `low` 区分“传入 low”与“传入 high 后改为 low”。仅按绑定比较也会把配置更改后的原地重启当作窗口改动。原样收三项（同下列文件，约 120／0／100／5，含 M2 运行代码，量级据 `docs/reviews/2026-12-03-studies/s7-own-observations.md:61,136-139`）能给维护者还原启动模式和别名，但模式决策只问最后观察与配置，启动别名答不了中途选择。收尾用 inspect 与助手调用对照即可。删去这两项，H22 只部分关闭。

推断｜选 O1，约 60／0／80／0。复用顶层 `effort` 会混淆传入与生效，`tooling/live/round-predicates.ts:200-201,241-258` 在最后一次开始之前取任何带值记录，能把上一段的启动误当回合。状态栏只有 tmux，现脚本只显示（`src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts:32-46,61-78`，`src/hosts/claude-code/assets/statusline.mjs:214-224`），不添写入方。
- 在 `src/kernel/hook-observations.ts:192-215,230-239,329-341,584-600,646-663` 接入可选成员、读取和条件展开。构造与读回走同一口径，缺值省键是对现有“每条渲染 null”的明确例外，更新第 89 行注释。不要把未知对象原样写回。解析后缺值仍为 null，内核只按已有强度标签语法取成员（`src/kernel/hook-observations.ts:418-425`）。把 `EFFORT_LEVELS` 移到已有 Claude 观察画像导出，启动解析引用它。反向引入启动模块会超出观察器的制品闭包（`tests/artifacts/plugin-artifacts.test.ts:983-1008`）。
- `src/entrypoints/wakeflow-hook-observer.ts:492-504,517-530` 仅在 O1 指定的开始事件首次命中工作区时调用画像的可选读取器，结果供这次事件复用。无读取器即无值。`src/hosts/claude-code/claude-code-hook-observation.ts:10-16,127-142` 实现读取，按现有父进程号用 `spawnSync` 有界读取一次 `ps` 的参数列，沿用 `src/hosts/claude-code/assets/tmux.mjs:1421-1439` 的进程参数读取办法，只认渲染器的分词写法，原文不输出、不进诊断。取不到不影响开始记录。
- `src/application/observation/window-session-facts.ts:98-115` 说明窗口内 `/resume` 也报 `resume`，原进程参数属于先前对话，故恢复时只取本次 `--resume` 目标相符的强度。desktop 后台能否看到参数待测，接管没有强度参数，绝不跨段借后台值。X 节随 S1 登记，S2 只补新开设值，待宿主直接报段首强度再补无参段。届时删父进程读取，同批在 `docs/references/retirement-conditions.md:10-12` 加此条件。

读到｜`src/hosts/codex/codex-hook-fragment.ts:12-23,78-85` 登记 `SessionStart`、`UserPromptSubmit`、`Stop`、`SessionEnd`。画像原样返回提示且不投影（`src/hosts/codex/codex-hook-observation.ts:8-12`），没有 Claude 参数读取器。`tests/support/observed-hook-record.ts:38-65` 的 Codex 样本开始带 `model`，停止不带，强度、模式、开始来源缺席读 null。共用入口保留开始值，status 读到后一次空值不抹掉它（`tests/capabilities/observation/service.test.ts:829-859`）。两批都不改变这一点。配置仍能给线程模型和强度，缺解析器故 `launchValues` 为 null（`src/hosts/codex/codex-host.ts:17-47`，`src/hosts/codex/codex-window-launch-instructions.ts:15-20`，`src/capabilities/endpoint/service.ts:997-1013`）。

### M2　H20 ③ · 首轮前改变强度

读到｜`src/capabilities/endpoint/service.ts:590-618,674-692,1290-1345,1949-1965` 的 inspect 与 replace 合并开始和链上非起止记录。inspect 把同一次解析交给执行参数、步骤与结果。换绑重新解析旧链。`src/application/observation/window-session-choices.ts:47-95,101-115` 回看清空前至多 8 个前任，排序后看最近一次不同的强度是否在同段，没认出变化就取绑定携带值，再没有才照配置。相同值不清除以前的变化。

推断｜Controller 启动并登记 tmux 窗口，使用者在第一轮前把 `high` 改成 `low`，完成一轮，再由 Controller 查看并重启。若绑定无携带项，现规则只有一个读数，下一次取配置。把最后一次 `Stop` 一律带走（同文件约 10／0／40／5）在两种传输都把未经改动的旧强度也固定下来，改配置再原地重启就跟不上，desktop 还会带走 app 缺省。旧记录也受影响。

推断｜选 O2，约 20／0／40／5。在 `WindowSessionChoiceRecord` 增加可选基准，在原循环里保留分段，把本段传入值只用于第一条非空强度的比较，随后仍按相邻报告。不要把启动当作完成一轮。
- 切段时换掉待比较的基准，保留此前最后报告和变化结论。没读到带强度的 `Stop` 就不作新判断。沿用 `sessionStartLoadsRuntime`，除 `clear` 与 `compact` 都切段，缺来源也切，但不据此猜参数。第一条与已知基准不同，记作段内变化，即使恰好等于上一段末值。比较后即用完基准。
- 第一条等于基准或基准未知，照旧与上次报告比较，比较后即用完基准。不同段且值变了是边界变化，值相同则保留原判断。其后段内再改，以末值为准。因此 `high → low` 后重启带 `low`、首轮仍 `low` 不会忘掉前一次选择。无参恢复首轮 `medium` 不能同上一段的 `high` 作段内比较。
- `src/hosts/claude-code/claude-code-window-launch-instructions.ts:196-208` 继续按宿主集合决定能否携带。仍可能观察到宿主自己调整的值。空闲改完未走一轮、清空后认下前、无基准的第一轮、记录过期且未携带，都保留限度。更新 `assets/agent-text/skills/wakeflow-controller/references/windows-and-pods.md:197-203`。
> A change before the first completed turn can count when that start recorded the effort passed to the host. Without it, Wakeflow looks for a change between reported turns in the same process.

### M3　H20 ⑥ · 同一目录的证据限度

读到｜`src/entrypoints/wakeflow-hook-write-guard.ts:23-33` 的范围不含 shell。`src/kernel/hook-observations.ts:539-556,655-656` 按身份项重算标识，强度不参与。`src/capabilities/endpoint/service.ts:1098-1113` 在新进程的登记或换绑结果中列非配置项，原地重启不经过这里。

推断｜前提是有人另写记录，不是正常工具序列。若一条这样的 `Stop` 被读作段内变化，只要差值还在读到的链上，tmux 重启后的同值报告不会推翻它。带新键的开始记录也在同一目录，首个伪造的差值就能影响选择。S2 后 desktop 新开也会使用该候选。模式仍受配置表约束。

推断｜选 O3，运行、助手、测试均 0，只改 `docs/references/open-items.md:1167-1170,1179-1182` 的限度约 5 行。只认同段两条 `Stop` 的近似方案就是保留旧规则（0／0／0／0），既漏 ③ 也不能辨真伪。不给手造文件加测试或第二次核验。收尾只看正常重开是否如实点名来源，不把那行算作真实性验证。

### M4　H19 · 最近报告的模型与重开参数

读到｜`src/kernel/hook-observations.ts:154-165,403-405,455-461` 允许旧记录缺键。内核不限定 `model` 所在的事件。现在有两道只看开始的选择，第一道是观察器（M1），第二道在 `src/application/observation/workspace-observation.ts:246-249,592-601,629-682`。后者按会话、记录时间、事件名和记录标识保留带值的最近一条。权限模式看所有带值记录。沿清空链找运行时不等于沿链找这两项。

读到｜`src/capabilities/observation/service.ts:1461-1484` 和 `src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json:1163-1233` 无绑定时 `session` 为 null，有绑定时只并列模型与模式各自的 `configured`、`observed`，没有强度。配置别名与解析名不作字符串比较。`src/application/observation/window-judgment.ts:337-400` 判断窗口动作，不按模型差异给动作。`src/application/observation/window-session-choices.ts:35-45,101-115` 不读模型。

读到｜`src/hosts/claude-code/claude-code-window-launch-instructions.ts:255-256,266-278,285-308,329-344` 给模型的 `observed` 恒为 null，渲染器各自取配置的 `modelName`。仅改 status 或仅改解析器都不会让重开带手设模型。`assets/agent-text/skills/wakeflow-controller/references/windows-and-pods.md:179-203,276-282` 要求重开后、投递前说明手设模型不保留及改回办法，差异本身不触发处置。

推断｜现有磁盘记录无法回答 Controller 的“完成一轮时，宿主最后报过什么模型”。选 O4，约 20／0／40／5。
- 在 `src/entrypoints/wakeflow-hook-observer.ts:399-405` 放开 `stop`，沿用可选字段降级。O4 的标签投影放 Claude 画像，未提供该投影的宿主保持原来的 Stop 读法。开始时的模型规则不改，内核更新注释。不要把启动参数读成报告值。
- 在现有聚合点让 `stop` 也参加模型的 `keepLatestFact`，内部 `sessionStartModel` 改名 `lastReportedModel` 并同步上述服务和结果 Schema 说明。只改现有投影，不在核心新增启动逻辑。与运行时摘要、版本、`conversed`、`lastObservation`、`attention` 各自独立。空报告不清旧值，清空换绑后新会话没报就是 null。旧宿主没有 `Stop.model` 仍只见开始值。
> The observed model is the last model the bound session reported at session start or at the end of a completed turn. A fresh launch uses the configured model if one is set. Tell the user before delivery that a manual selection does not carry over and how to select it again.

**为什么不直接携带。** 推断｜把最后的 `model` 传给 `--model`（约 60／0／80／10）须改 choices、`src/workspace/wakeflow-window-session-values.ts:18-21,53-88`、两支渲染器和窗口参考。新旧开始值都可能被误带。配置为 `opus`，未切换也报完整名，按字符串不等携带会固定解析结果，之后改配置仍带旧名。按同段两次报告之差携带也分不出宿主自动切换，更不能恢复别名。桌面接管还丢掉传参机会。
- 写入绑定以跨过没有一轮的第二次重开还要新携带名。内核模型可长 256、可含云资源名或以连字符开头，inspect 与绑定字符串上限均为 128（`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json:659-688`，`src/contracts/schemas/workspace/window-host-binding.schema.json:84-99`）。观察标签没有自动成为启动参数的合同。若采纳要扩结果、绑定的值域或限缩可传词汇，还要改模型的来源、非配置项与告知文字。此次不扩 Schema、不截断、不造别名。

**事件多答什么。** 推断｜只有“切换后未完成一轮，期间发生过哪些切换”及“明确请求的别名和来源是什么”值得另问，前者当前没有要逐次消费它的动作，后者是重开解析器所需。现有抓取未证明后者可得。仅为最近报告重复登记 `PostModelSwitch` 不取。
- s7 方案量级约 150／0／100／10（`docs/reviews/2026-12-03-studies/s7-own-observations.md:62,76-77,138-139`）。会动 Claude 片段、观察器、内核事件、两条读链、绑定与上述渲染器。按研究还要额外的 `requestedModel` 和 `switchSource`，越过本次键预算。旧记录和 Codex 无切换证据，旧服务代价见确认页。
- 只在内核加 `model-switch` 行不通。`src/capabilities/observation/service.ts:958-970`、`src/governance/evidence-publication/managed-evidence-capture-planning-service.ts:622-642` 直接转交事件。除 status 的 `lastObservation.event`（`src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json:976-996`），还有 `src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json:110-118` 及 `src/contracts/schemas/entrypoints/wakeflow-record-evidence-result.schema.json:76-84`。三份与内核逐字同表，隔离要改类型和测试，不能让证据选择多一种拒绝。新事件还会参与 `src/application/observation/window-session-facts.ts:156-169,209-215` 的最近事件判断。
- 保留 H19。待在两种传输上分别抓到使用者改选与宿主恢复，证实可区分且能取可传的别名，再交使用者决定携带与持久范围。届时只给新会话渲染解析结果的 `used`，tmux 恢复仍删模型。desktop 的设模型工具与配置别名没有已核实的对应（`docs/reviews/2026-12-02-1.4.11-working-notes/b2-design-note.md:199-200`），本版不加。

### M5　X40 · 接管后的强度

读到｜`docs/progress/consolidation-gate-log.md:8553-8554` 与 `docs/reviews/2026-12-07-1.4.12-working-notes/w-desktop-round-notes.md:92-106`。四个会话从 `high` 到 `medium`。Controller 给自己刚开的会话调一次 `set_session_effort`，无卡片，随后 `get_session` 报 `high`。归档会话被应用拒绝。配置与缺省同为 Opus，读数相同不能证明接管保留模型。

读到｜`src/hosts/claude-code/claude-code-window-launch-instructions.ts:192-209,255-257` 把 desktop 上可携带且异于配置的强度报为 `transport`，用配置。`src/hosts/claude-code/claude-code-window-steps.ts:174-204` 只设模式、标题。`src/hosts/claude-code/assets/desktop.mjs:670-684,828` 只印 `afterTakeover.permissionMode`。使用者请 Controller 给健康空闲窗口重开时，判断为 `nominal/none`，没有可抄的步骤（`assets/agent-text/skills/wakeflow-controller/references/desktop-flow.md:39-62,162-173`）。

推断｜仅用记录足以解释接管前后，不会使配置或携带的强度生效。保留现状只报告（0／0／0／0）接受已量出的丢失。只改文字让 Controller 照配置设（0／0／10／10，同下参考和文字测试）会把会话里选的 `low` 换掉。在 M5 同一组文件里只在来源为 `session` 时设（费用及结果变化同 O5）又漏掉配置的 `high`。给所有恢复都设会覆盖窗口里的选择。均不取。

推断｜选 O5，约 20／10／100／30。没有新 hook、配置项或拒绝。旧记录仍可由同段变化或绑定给出强度，没观察到就按配置初始化。tmux 和 Codex 步骤不变。
- 从 `resolveEffort` 删掉 desktop 特判。无候选或等于配置仍为 `configured`，集合外为 `not-kept`，其余为 `session`。模式的 `transport` 保留。两端的启动参数、步骤与 inspect 同用 `used`。原有换绑路径会写 `sessionEffort` 并按非配置来源点名，启动摘要仍按配置算。`used` 表示要求使用的值，不证明应用已设成。
- 经 `src/hosts/claude-code/claude-code-window-transport-ports.ts:360,399` 现有 `renderSteps`，给 `desktopLaunch` 的权限模式与标题之间插入 `host-tool`，`tool` 为 `set_session_effort`，`needs` 为 `["session","effort"]`，`value` 取 `input.launchValues.effort.used`。`hostTool` 收到 null 就省略 `value`（`src/hosts/claude-code/claude-code-window-steps.ts:53-64`）。改 `src/workspace/host-runtime/wakeflow-window-transport-port.ts:102,128-148,183` 的 need 词汇、登记结果 Schema（`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json:264-265,442-447,566-567,779-798`）的工具、need 枚举及 `value` 说明。步数和需要项已有空间，不改上限、请求或拒绝。
- 把 `desktop.mjs` 的 `modeAfterTakeover` 按名称与参数名复用，在 `afterTakeover` 并列输出 `effort`。完整 inspect 取解析的 `used`，仅给意图取其 `--effort` 值，无值为 null，沿用现有标签提取。它不增加观察事实。也可只加步骤、无步骤时让 Controller 回查 inspect（约 20／0／100／30，不改助手输出）。X41 在这条路上实际出现过把模式按配置设回去，故沿用它的做法，把两项一起随 launch 给出（`docs/references/open-items.md:2324-2325,2331`）。不复制强度表，不新增构建期值。若引入构建常量才需在 `src/hosts/claude-code/assets/build-values.d.ts:1-7` 声明并由资产模块填 token。
- 只对本次自己 launch 并刚登记或换绑的新会话做，含首跑与 pod，目标取本次 launch 的 `observation.desktop.sessionId`（`src/hosts/claude-code/assets/desktop.mjs:387-394,809-820`）。只做一次。已交接、使用者已调过、重放登记、认下清空、恢复归档、应用自己重启均不设。无参接管的 `SessionStart` 早于这一步，不能把设值要求补写成启动事实。若在 replace 后停下，再 inspect 按现有判断继续，不追补，登记这段限度。工具没设成则报告未应用并继续。不得根据后来的差异重设。说当前值只据 `get_session`，没有就说未报告。
> On desktop, set effort once during setup of a session you just launched. Use the step's value or, for a requested relaunch without steps, `afterTakeover.effort` from launch. If it is absent, use `launchValues.effort.used` from the same inspect. Leave any choice the user has made there in place. If the app declines, say so and continue. Never reapply effort on restore or adoption.

推断｜以下为渲染的调用数，标题相同现场可略。按 `src/hosts/claude-code/claude-code-window-steps.ts:82-95,110-127,179-204` 数，归类据 `docs/decisions/0035-layers-and-responsibilities.md:73,78-91`。开会话、先关、登记、标记、释放或记结局、再准备属 Wakeflow 次序。desktop 接管后设模式、强度、标题补宿主缺口。

| 动作 | tmux 前 → 后 | desktop 前 → 后 |
| --- | --- | --- |
| 新开、已绑定重开 | 3 → 3、4 → 4 | 4 → 5、4 → 5 |
| 先释放再开并准备（已绑定） | 6 → 6 | 6 → 7 |
| 先记未发送结局再开并准备 | 6 → 6 | 渲染器 6 → 7，真实路径见下 |

读到｜`src/application/observation/window-judgment.ts:251-261` 与 `src/hosts/claude-code/claude-code-host.ts:97-107` 在 desktop 活窗口检出缺失时先请使用者，归档后重新判断，不直接走撤回串。使用者要求重开仍先按原流程归档，表里只算开窗序列。恢复、认下、原地重启步数不变。补 `docs/references/retirement-conditions.md:19-23` 一行，宿主接管能直接保留要求的强度时，按非缺省值对照接管后的首个 Stop，成立后移除设值步骤。

### M6　验证与发货

以下均为推断，预计变红指改实现或文字而未改对应断言。not checked。本次没有运行测试。

**S1 · H22 与 H20。**

- 预计变红。`tests/hosts/claude-code/claude-code-hook-observation.test.ts:97-120` 写死只有一处 `spawnSync`。分别钉住一次有界的只读查询和原有 tmux 投影，保留编译后依赖及无输出断言。`tests/artifacts/agent-text-cleared-window.test.ts:107` 的首轮一概看不见应随文字改。
- `tests/kernel/hook-observations-forward.test.ts:47-58,120-150`、`tests/kernel/hook-observations.test.ts:1001-1040` 加旧文档缺键、含键往返、无值不落键、同输入有无标签标识相同、旧文档重复写仍等价。保留陌生键与事件的原断言。
- `tests/entrypoints/wakeflow-hook-observer.test.ts:956-1009,1302-1341,1559-1577` 用画像替身核对只查匹配的开始、多根只查一次、未绑定也写开始、读不到仍写、Codex 不查。共用入口仍不开子进程。画像测试用渲染参数的样本覆盖强度表、新起、同会话带参恢复、无参接管、进程内换对话、清空和压缩，只比提取的标签。
- `tests/application/observation/window-session-choices.test.ts:126-216` 的无基准首轮仍应得 null。并列加传 `high` 首报 `low`、相同首报后改配置、首报空后才有值、同段改回、跨段同值、前段末值等于本段改后值、无回合再重启、清空链及过期。`tests/capabilities/endpoint/inspect-launch-values.test.ts:234-278,318-373` 把变化走到 inspect、参数、换绑、下一次无回合重开和非配置清单。S1 的 desktop 仍报 `transport`，S2 再改。⑥ 无独立真伪断言。
- 两批都维护真实输入表 `tests/support/observed-hook-record.ts:45-75,89-110,162-176,218-226`。S1 在测试画像提供启动读数，不给 stdin 编字段，不查真实进程。S2 才加 Claude 的 `Stop.model`。`tests/entrypoints/wakeflow-hook-record-producibility.test.ts:59-76,142-151,340-353,386-406,544-580` 的 `FIELDS` 加 `launchFlags`，读表点名 Claude 已绑定和未绑定开始的基准、已绑定停止的模型。保留认下前没有停止的例外。只写 `any` 认领不了 status 新点名的 `stop`，漏改预计变红。

**S2 · H19。**

- `tests/entrypoints/wakeflow-hook-observer.test.ts:913-953` 标题写“别的事件”，实际只比提示，预计不会自行变红。补已绑定的停止同时留下三值、旧宿主无模型、未绑定停止不落盘、提示仍无模型。旧内核标签用例保留。
- `tests/capabilities/observation/service.test.ts:829-859` 保留 Codex 空开始不抹旧值。`tests/capabilities/observation/status-window-judgment.test.ts:317-339` 补 Claude 的开始、不同模型的停止、无值恢复、再有值的开始，按记录次序取最后一个，换绑不借前任。对照完整档、安静窗口摘要、模式与后续动作，差异不产生下一步。两种传输的重开仍只从配置取模型，无配置不传。
- `tests/contracts/vocabulary/host-hook-events.test.ts:15-42,60-91` 对齐两种证据类型，运行时比三份 Schema。所选方案保持原断言。若按研究只加内核事件，预计这里变红，登记事件还涉及 `tests/hosts/claude-code/claude-code-hook-fragment.test.ts:145-146`。

**S2 · X40。下列旧断言预计变红。**

- `tests/hosts/claude-code/claude-code-window-launch-instructions.test.ts:733-759` 的 desktop `low` 改为 `used` 取 `low`、`source` 取 `session`，配置摘要仍为 `high`。`tests/hosts/claude-code/claude-code-window-presence-steps.test.ts:349-354,400-480` 改顺序和带值的工具范围。`tests/capabilities/endpoint/inspect-launch-values.test.ts:377-463` 去掉无强度步断言，核对步骤、参数、模式替代、清单与绑定一致。`tests/capabilities/endpoint/inspect-observation.test.ts:418-423` 保留归档只恢复。
- `tests/capabilities/endpoint/relaunch-holding-delivery.test.ts:137-155`、`tests/capabilities/endpoint/checkout-missing-delivery.fixture.ts:313-318,405-416` 改序列及执行列表。`tests/capabilities/endpoint/release-claim-cut-desktop.test.ts:46,64,96` 释放后剩余开窗步数改为 5。用 `tests/capabilities/endpoint/release-claim-cut.fixture.ts:106-115,183-216` 核对换绑后中断再查只剩重新准备，不重发设值。
- `tests/hosts/claude-code/claude-code-desktop-asset.test.ts:1065-1095` 整对象现只期望模式。加完整检查 `xhigh`、仅意图取参数、携带 `low` 的启动与输出一致。另保留 `tests/hosts/claude-code/claude-code-tmux-asset.test.ts:294,792,2474,3237,3440` 恢复删模型与模式、留强度的断言。
- `tests/artifacts/agent-text-cleared-window.test.ts:96-108` 的 desktop 不设强度和 `tests/artifacts/agent-text-live-guidance.test.ts:578-592,843-848,879,1106-1114,1137-1141` 的两份 README、设值顺序、仍为四步等旧句要同步替换。保留手设模型不保留、告知时点、改回办法与读回口径。用 `tests/artifacts/agent-text-honesty.test.ts:97,441,571-588` 核对预算。

**文字落点。** 推断｜改 `assets/agent-text/skills/wakeflow-controller/references/windows-and-pods.md:179-203,276-284` 的三项含义与限度。同步该目录的 `assets/agent-text/skills/wakeflow-controller/references/desktop-flow.md:39-62,125-131,162-173,235`、`assets/agent-text/skills/wakeflow-controller/references/desktop-transport.md:82-96,145`、`assets/agent-text/skills/wakeflow-controller/references/first-run.md:54-62`、`assets/agent-text/skills/wakeflow-controller/references/workspace-maintenance.md:135-144`。覆盖正常开窗、按要求重开、更新后重读、pod 与首跑。改 `src/hosts/claude-code/claude-code-agent-text-profile.ts:166-173,263,330-334,532-537,584-586` 的填词与双语 README。保留 tmux 恢复合同。按现有配置与应用报告区分要求值和实际值。
> When setting up a desktop session you just launched, set the permission mode, then the effort, then the title if needed. Report only the effort that `get_session` returns. If it gives none, say the app did not report one.

**W 的 tmux 行。** 推断｜沿用 `tooling/live/rounds/tmux-1.4.12.ts:30-41,92,225,555-590,594-625` 的场景名，以下是新一轮应加的观察。
- 在 `update.controller-first-busy-window-after-its-result`、`window.absent-before-send-resume-adopted`、`window.cleared-holding-work-undo-clear` 分别核原地重启、恢复、撤销清空。比对本次执行要求、开始的标签与首个完成回合。不把无参恢复的结果套给助手。另做无参对照，开始无键，首报即使变了也不算段内变化。
- 在 `choice.manual-kept-through-clear-adopt-relaunch` 旁加一行，启动 `high`，登记后首轮前仅本会话改 `low`，做完一轮，查 inspect，重开，核携带、投递前告知与新一轮的 `low`。对照未改时跟随配置。另在完成两轮之间改模型，核完整 status、恢复与重开区别，模式不同不触发处置。驱动不得用 `/model`、`/effort` 或写缺省。只有使用者能在本会话改时才量，否则记 `unseen`。Esc 那一轮不能当完成回合。

**W 的 desktop 行。** 推断｜沿用 `tooling/live/rounds/desktop-1.4.12.ts:30-35,61,172,190-236,270,303,361-370`。
- `desktop.user-choices-on-relaunch` 保留手动模式与 `low` 做完一轮后，请求重开健康窗口。核无步骤时的接管输出、换绑清单和告知。对照后台开始、接管开始、设前和设后 `get_session`、首个完成回合及 status。无参接管不继承后台基准。在原有模式断言旁加 `binding.carried.effort` 和 `after-last-start` 的 `low`，记实际卡片与调用次数。另选与缺省不同的配置模型，比对接管前后，手选其他模型另测。删旧行在首轮后另设 `high` 的实验。
- `desktop.pod-primary-registers-in-order` 与 `desktop.pod-controller-claims-and-tests-in-own-pod` 核正常步骤与配置 `high`。在 `desktop.pod-landed-reprepared-after-replacement` 看设值与重新准备的次序。`desktop.update-restore-rereads`、`desktop.cleared-no-work-adopted` 看更新后重读、恢复与认下不重设。另在接管后首轮前由使用者改值，记录无基准仍识别不了的例子，不为此改回去。

读到｜`tooling/live/round-vocabulary.ts:106-120`、`tooling/live/round-predicates.ts:241-258,340-344` 的 `sessionValue` 只比模式或强度，取末次开始前最后一条或该会话开始后首条带值报告。`tooling/metrics/archive-runtime.ts:314-334` 的归档投影没有模型与启动参数。推断｜模型、实参是否可见、设值有没有卡片、实际由谁改和 Controller 说了什么，由维护者当场读标签与调用、在行内记见证。只有值相等不能证明使用者的动作。

### M7　次序与总量

推断｜保留两批。S1 补强度比较的输入与读法，S2 调整报告与接管动作。O4 不依赖 O1，O5 直接使用 S1 的解析结果。拆开能先核定旧记录与段边界，再把 desktop 取值从 `transport` 切到 `session`。
- 读到｜`docs/reviews/2026-12-13-1.4.13-plan.md:78-88,94-102,130-137,181-194`。主线 V1、N、S1、S2、J、T、W。推断｜先请使用者确认 O1 至 O5。每批先补断言，再改写者、读者、结果与文字，由没写它的评审者复核，修后重跑，主会话核对。源码与制品重建各一提交。
- 推断｜S1 两边共用同一观察器，不等 desktop 模型短测。S1 同批在 `docs/references/open-items.md:2314-2323` 的 X 节记接管段没有参数、后台可见性待核和首轮前的盲区。S2 补重新设强度的对等，不能补一个从未报告的基准。S2 的报告与设强度也不等模型读数。短测要使用者在场，在应用设置缺省以外选配置模型，另查 `/desktop` 的忽略提示。只有对模型是否保留的结论、要不要专门的宿主步骤等它。即使配置能保留，仍缺手设来源与别名。
- 推断｜W 按 M6 复核，未见的保留在 X 与 H19、H20、H22。带参恢复若在 tmux 实际读不到，记入 Y。无参首轮要等宿主报有效起值，手设模型要等来源与请求名实测。收尾读两宿主，条件满足时下一版 D0 排恢复批，不把 W 当实现批（`CLAUDE.md:65-78`，`docs/decisions/0035-layers-and-responsibilities.md:72-74`）。
- 读到｜`CLAUDE.md:50-55,79-97,168-186`。实施时用 `npm run wf -- verify quick --changed` 与 `npm run wf -- impact report`，每批做第 1 档。S2 做 `npm run schema:build`、`npm run schema:check`、`npm run helpers:build`、`npm run helpers:check`。两批按影响重建两宿主制品（`npm run build:artifacts:committed`、`npm run build:check`），跑相应测试、`npm run smoke:artifacts` 与 `npm run wf -- handoff`。只改结果 Schema 不动 `tools/list` 请求摘要（`src/kernel/tool-registry.ts:155-173`）。范围封住再走两传输与真实环境，整门 `npm test` 只在 W 一次。

推断｜按上面对应函数与断言块估手写改动，非 diff 实数。参照 `src/application/observation/window-session-choices.ts:76-95` 的整段比较、`src/hosts/claude-code/assets/desktop.mjs:670-684` 的提取、`tests/entrypoints/wakeflow-hook-observer.test.ts:913-953` 的单字段用例和 `tests/hosts/claude-code/claude-code-window-presence-steps.test.ts:400-480` 的步骤矩阵。研究的 120、150 是方案量级，未给分项。

| 批 | src | 助手源 | 测试 | 发货文字 |
| --- | ---: | ---: | ---: | ---: |
| S1 | 80 | 0 | 120 | 5 |
| S2 | 40 | 10 | 140 | 35 |
| 合计 | 120 | 10 | 260 | 40 |

约 430 行。登记簿（含 M3）、退场条件、收尾行文件与生成物另计。没有新守护进程、计时任务、配置、拒绝或重新确认的运行步骤。

## 没有核对的

### 读取障碍

本稿用 `ls`、`rg`、`cat`、`nl`、`sed`、`head`、`tail`、`wc` 等定位和读文件，写稿用 `cat` 和 `python3`，复读并以 `wc -l` 核行数与引用范围。长行与合并输出有截断，按段重读所引位置。按 `src/hosts/claude-code/assets/shared/launch*.mjs` 和 `tests/architecture` 定位未找到，改从两个助手入口、`tests/tooling/architecture` 和制品测试查。`ls tooling/live/rounds` 未见本版行文件，M6 引上版作拟议行的起点。

### 未运行的检查

- not checked。按只读任务未构建、测试、启动助手、读取进程参数、检查实际制品或做现场轮次。旧版兼容据内核说明与登记簿，未让历版服务实际读取新字节。用新旧记录样本交给相应版本的读取器、status 与 verify 才能实证。
- not checked。tmux 抓取绕过了助手。实际插件链能否在同步开始时读到带参恢复、父进程参数列是否完整、进程内切回同一对话能否与进程启动区别，not sure。须按 M6 对照助手及窗口内切换前后的开始记录、进程是否更换和标签，不能把目标相符说成新进程的证明。
- not checked。desktop 本版短测未见记录。后台参数、接管后非缺省模型、实际 `Stop.model`、使用者改选时的事件、应用对不同强度和其他开窗者的行为均须现场对照。按停与 Undo clear 分属 J 和 T。未联网核对宿主文档，使用的是 `docs/reviews/2026-12-13-1.4.13-working-notes/host-facts.md:3-15,61-65` 中的抓取与文档转述。

## 对登记簿的更正

- **H22、H20 ③。** 读到｜`docs/references/open-items.md:1168-1170,1179-1182` 与研究 R4 的“替掉推断”说得过满。`brief/codex-s-design-brief.md:28-31` 与 `docs/reviews/2026-12-13-1.4.13-working-notes/host-facts.md:24-28,34,71-74` 的概括要按测量条件读。新起输入有模型，无参恢复那次才两处都没有。助手带强度恢复见 M1。传入强度与实际起值不是一回事。没有基准仍靠段内推断。
- **H20 ⑤⑥。** 读到｜`docs/references/open-items.md:1168-1170` 后注量的是权限卡拒绝。`docs/reviews/2026-12-13-1.4.13-working-notes/host-facts.md:21-22` 在命令中和输出中按 Esc 都有 `Interrupt`，没有 `Stop`。不能合说没有任何 hook。⑥ 的“每一条真的 Stop 又把它续上”也有限度。`src/application/observation/window-session-choices.ts:79-95,111-115` 的相同值不产生新变化，原差值过期、链上不再有段内变化时只剩绑定或配置。
- **H19。** 读到｜`docs/references/open-items.md:1163-1166` 所称只在开始记模型仍符合观察器。`docs/reviews/2026-12-02-1.4.11-working-notes/m1-capture-notes.md:12-16,25-30,54-61,77-85` 的旧抓取停止无模型，旧文档记有 `requested_model`、`command`、`picker`、`resume`。新抓取停止有模型，新文档转述只确证 `from_model`、`to_model`，未说明来源，新旧均未触发切换（`docs/reviews/2026-12-13-1.4.13-working-notes/host-facts.md:27,30-31,61-62`）。实际别名与来源 not sure，需对照手选与自动恢复的事件。研究 R5 还漏了证据结果 Schema，原排 1.4.12 的事件不在现行片段与 `src/kernel/hook-observations.ts:101-108` 中，见 M4。
- **X40。** 读到｜`docs/references/open-items.md:2314-2323` 后注已更正标题、启动解析和步骤注释中的“没有量过”。接管丢强度已量，自己新开的会话设 `high` 没有卡片，已归档与非本人新开不能混为一例。缺省模型相同仍不能结案。`docs/decisions/0035-layers-and-responsibilities.md:83` 的释放步数早于 `src/hosts/claude-code/claude-code-window-steps.ts:23-28,82-94` 的拆分，释放不再记旧结局，M5 按现代码计。
- **Codex。** 读到｜`src/kernel/hook-observations.ts:154-165` 和 `docs/reviews/2026-12-03-studies/s7-own-observations.md:77` 写 Codex 不报模型，与 M1 的样本和 status 测试相左。当前宿主哪些开始实际会带模型 not sure，需要在 Codex 新起和恢复各读一次输入与记录。
