# 第 T 批的取舍：文字与说明（H56、H57、H58、H59 ②、H65 ①⑤、I28 ①、X46 ①至③、H68、G23 的写入处）

状态：第 1 节的五项使用者已裁决（2026-12-14，原话“都按建议”：五项各照所写的建议）；第 2 节由维护者定。工作表（[t-worksheet.md](t-worksheet.md)，Codex 起草）是输入：
27 处改动、15 份源文件，每处的原文、替换句与占用；与本页不同的地方以本页为准。

## 0. 一句话

一批句子。公开工具目录多用约 150 字节（余量 480），没有预算要放宽；Controller 技能加一句之后是 2,497 / 2,500 词。
要使用者定的是五处：两句初始化请求的说明、拒绝不改、两行托管文字、一句导入请求的说明、语言那一句管到哪几个角色。

## 1. 要使用者定的

**1. 初始化请求的两句说明（H56；公开工具目录的字节）。**
- 支持目录的 `path`：“Surface root relative to the workspace root (inside it for wakeflow-managed, anywhere for
  external-owned).” 换成 “For either owner, use a workspace-relative path with at most one leading `../`.”
- `instructionManagement`：“Only for external-owned surfaces.” 换成 “Required for external-owned surfaces and
  forbidden for wakeflow-managed surfaces.”
建议：照换。配置对两种归属都只收工作区之内或至多上一层，对外部自有的目录要求必填这一项；照原来的两句写会被拒。

**2. 那条拒绝不改（H56 的另一半；计划第 2 节把它列成代码改动）。** 拒绝只点名条目、不带规则。让它带规则要穿过
配置、选择编译、维护三处，而且带得出来的只是“缺哪个成员”这一类记号，路径太深那一种仍只会是“pattern”。改成：
上面两句说明，加首次运行参考里选目录的那一处一句（“For either owner, allow at most one leading `../` and include
`instructionManagement` (`owner-managed` or `managed-block`) exactly when ownership is `external-owned`.”），照这三句
选就走不到这两种拒绝。
建议：不改拒绝，只改文字。

**3. 支持记忆与工作区说明块里的窗口标识（H57 ①；托管文字，已有的工作区下一次对账时换成新的）。** 这两处写的标识
永远是主 pod 那个窗口的，别的 pod 的窗口读到的是同一份。在标识后面各加一句：
- 支持记忆，英文：“(primary pod only). In another pod, use the window ID in your delivery or find your pod and
  role in full status.” 中文：“（只是主 pod 的）。在别的 pod 里，以投递里的窗口 ID 为准，或在完整的 status 里按 pod
  与角色找。”
- 说明块，英文：“(primary pod only). In another pod, use that pod's Controller window ID from full status.”
  中文：“（只是主 pod 的）。在别的 pod 里，用完整的 status 里那个 pod 的 Controller 窗口 ID。”
旧的正文登记进托管文字的历史（两种语言、两个宿主，12 个钉住的摘要），已有的工作区对账预览时显示要重排、应用时
换新，块外的文字不动。
建议：照加。

**4. 导入请求里报告文字的一句说明（H58；公开工具目录的字节，约多 130 字节）。** 十处文字字段共用一个定义，只有
正则、没有说明。在那个定义上加一句：“No leading or trailing whitespace and no control characters (tabs and CR
included) except line feeds inside the text.” 产品窗口写验证条目的那一段（`craft.md`）同样加一句，并说引用用制表符
分隔的输出时换成空格。拒绝保持原样（不带是哪一类字符）。
建议：照加，拒绝不动。

**5. “用工作区的语言对使用者说话”管到哪几个角色（H59 ②；计划只列了 Controller）。** 那一句现在只在 `init` 命令里。
加进 Controller 技能的汇报一节，并加进产品窗口的技能（Test 窗口必读这份技能，所以一句管两个角色）：“Reply to the
user in the workspace language (`config.language` in `wakeflow_status`) until they write in another.” 两轮现场里产品
与 Test 窗口同样用英文回答过中文工作区的使用者。
建议：三个角色都加。

## 2. 维护者定的

- **与工作表不同的四处。** ① 中文的托管文字与中文 README 里的补句写中文，不混进英文句子（工作表照任务书一律给了
  英文）。② 评审参考里“回调之后完成还没确认”那一句不写“等几秒”（宿主不让前台等），改成说明原因与做法：回调是在
  目标那一轮里发的，它的 `Stop` 晚几秒才到——再读一次评审单元再决定，不为此起后台等待。③ desktop 传输参考里关于
  检出的那一句不写“有一次观察到”，写成：app 把 pod 的检出记为会话自己的工作树；归档会话没有删掉检出，仍由关闭 pod
  的步骤去删。④ 那条注释照仓库的习惯写中文，同文件另两处把终点简称“导入”的地方一并改成“报告的时刻”。
- **tmux 的 `self`（H57 ②）。** 已证实、在 tmux 里、并且 socket 相符才用 `self`，否则 `launch`；实现者对着助手的输出
  核实成员的名字。
- **desktop 的标题（H65 ①）。** 工作表读出来：登记簿用带 pod 前缀的显示标题判断“漏设”，启动结果的 `window.name`
  本来就不带前缀，那一次未必是漏。文字改成：新开并登记或换绑之后，拿侧栏标题与启动结果的 `window.name` 比，不同
  才设一次。
- **归档的会话从哪里恢复（I28 ①）**：六处照 app 的位置改写（“Your library”页的“Code”标签，下拉选“Archived”）。
- **X46 ①至③、H68、G23 的写入处**：照工作表。G23 之后建立 Demand 的那一行带上 Demand；`wf metrics next` 仍不选
  这一行（读的一侧不在这一批，登记）。
- **谁做。** 实现 Opus，按登记簿 D27 的 (d) 用 `high`（与用 `xhigh` 的各批对比）；评审 Codex。
- **次序。** 请求 Schema 三处与结果 Schema 一处同改、生成、量目录、换三处钉住的摘要；托管文字与历史、摘要一次改；
  其余文字成组改；最后重建制品。

〔落地时与本页、与工作表不同的（门日志 §13.394）：标题那一步写成不带条件的（步骤里总有它，评审指出“不同才设”与“步骤照做”相左）；回调之后那一句改成“回调可能比目标那一轮的结束早到，先看证据再读一次，不起后台等待”；tmux 交接的命令在 socket 不符时用 `attach`；拒绝归档与拒绝恢复分开说；首次运行参考多一句路径的写法；支持记忆的历史项从当前正文撤回那一句（它调不到渲染器）。〕

## 3. 登记

- 工作表“对登记簿的更正”里成立的：H56 的拒绝现在能下钻到成员（旧审计说只到条目）；同一份请求里另有几处说明比
  配置宽或说得过满，已有字段或预览可读，只登记；G23 补上标识之后 `metrics next` 仍把建立 Demand 排除在外。
- I28 ②（清空之后的“Undo clear”）等 desktop 短测量过再看。

## 4. 没有验证的

工作表全部是读出来的：目录的新字节数与摘要、渲染后的词数、12 个新摘要，都要落地时生成与测试来定。
