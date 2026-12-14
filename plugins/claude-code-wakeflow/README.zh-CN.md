# Wakeflow

Wakeflow 把"我想做这个"变成一条可追溯的工作线：需求包、Demand、任务包、投递、
结果、评审，以及几个月后仍然读得懂的归档。

它完全在本地、封闭世界内运行。Wakeflow 持有状态、证据与历史；Agent 持有判断，
并在你的机器上执行全部效果。Wakeflow 从不开窗口、不发送 prompt，也不改你的
产品代码：在产品仓库里它只写你明确选择的指令托管块。

## 你会得到什么

- **一个工作区** —— 与产品仓库分开的控制器目录，存放配置、活动状态与持久
  ledger。
- **四种窗口角色** —— controller、design、test，以及每个仓库一个 product 窗口。
  窗口由 Controller 里的 Agent 替你启动，Wakeflow 只记录哪个是哪个。Claude Code 上
  窗口住在 tmux 窗格里，或是桌面 app Code 标签里的会话——每个工作区一种窗口传输，
  第一次使用时选定。
- **四份技能** —— `wakeflow-controller`、`wakeflow-design`、`wakeflow-target`、
  `wakeflow-test`。每个窗口加载自己角色那一份。
- **Pod** —— 每套窗口就是一个 pod：主套（`primary`）在你的检出里，其余各在自己的
  worktree 中（Claude Code 上 tmux 传输时
  在自己的 tmux 会话里，桌面会话传输时是侧栏里自己的一组会话），用来并行推进两件事
  而互不干扰。

## 第一次使用

1. 装好插件，在将要作为工作区的目录里启动你的 Agent 宿主，说"在这里初始化一个
   Wakeflow 工作区"。这个会话是引导会话：它问你几个问题（程序名、仓库、账本放
   在哪），预览计划，你点头后应用。
2. 然后它自己开好全部窗口——Controller、Design、每个产品仓库一个、Test——并在
   每个只有你能做的点上告诉你那一件事：Claude Code 上 tmux 传输时是进入这些窗口的
   那条命令和每个窗口里要接受的信任对话，桌面会话传输时是要打开一次、让 Claude Code
   信任的目录，和每个目录一张确认窗口权限模式（缺省 `auto`）的卡片，窗口则出现在 app 的侧栏里。
3. 最后给你一张交接卡：每个窗口是做什么的、怎么在窗口之间移动、以后怎么回来、
   第一步做什么——去 Design 窗口把第一个需求说清楚。然后关掉引导会话；从此
   Controller 窗口就是 Controller。

## 日常使用

1. 在 Design 窗口与 Agent 一起把需求讨论清楚。它只读地核实你的代码、写出需求
   包，并给你一页摘要。你确认后，需求包发布上板。
2. Design 发布之后没有东西会唤醒 Controller：在 Controller 窗口说"继续"，它就
   认领需求包、规划任务、准备投递，并把它送进产品窗口。
3. 产品窗口在它那个仓库的检出里执行任务——检出里当前的分支，或者 worktree pod 自己的分支
   （`wakeflow-<pod>`；Claude Code 上是 `worktree-wakeflow-<pod>`）——任务要求提交时就在那里
   提交，然后导入结果报告并唤醒 Controller。Wakeflow 从不推送也不合并：这两步是你的。
4. Controller 读结果与证据、作出判断，或者发回返工，或者继续往下走。
5. 全部接受后，完成与归档在一个事务里一次做完。

流程要求你确认的是需求摘要。没有你确认过的需求，不会有人开始动手。拿不准时问
Controller"下一步是什么"；空闲的工作区会回答：去 Design 窗口，提一个新需求。

不问任何人也读得到状态。`.wakeflow-active/index.md` 列出进行中的 Demand，开头是
正在等你的事项。每个做完的 Demand 在 ledger 里它的归档旁边留下一页——要求了什么、
改了什么、验证了什么、还剩什么——ledger 根上的 `history.md` 把它们全部列出，新的
在前。这些页面由记录生成，权威仍是记录本身：只读，不要手改。

## 入口

`/wakeflow:init` 初始化或修复工作区，`/wakeflow:status` 报告当前状态，`/wakeflow:next` 在活动 Demand 上推进一步，`/wakeflow:quick` 把一句话变成一个仓库里的小 Demand，`/wakeflow:pod` 创建或关闭 pod。Claude Code 的插件命令一律带插件名前缀，`wakeflow:` 是命令名的一部分。

任何时候直接说人话都可以："在这里初始化工作区"、"现在什么状态"、"继续"、
"开一个 pod"。

## 安装

1. 为你的 Agent 宿主安装插件。
2. 确认 Agent 宿主能启动 `node`：在它启动时所用的 `PATH` 上，或由宿主自带
   （Codex 桌面应用）。插件的工具服务与它的 hook 都以 `node` 启动，找不到它时
   会静默失败。Wakeflow 需要 Node 26.13.1 及以上、低于 27 的版本，它在这一条线上
   开发与过门；另接受 24.22.3 及以上、低于 25 的版本，因为 Codex 桌面应用用它自带的
   Node 启动插件（其他版本，包括 25，在任何代码运行之前就以 stderr 上的一行拒绝）、
   `git`，Claude Code 上还需要 `tmux` 或已用订阅登录的 Claude 桌面 app，取决于工作区
   用哪种窗口传输；
   只支持 macOS 的本地文件系统，不支持 Linux 与 Windows。Claude Code 可以是原生
   二进制，也可以是 npm 安装的 `claude` 脚本，两者都能识别。
3. 完成下面这一节的一次性宿主动作。
4. 在你想作为工作区的目录里打开 Agent，说"初始化一个 Wakeflow 工作区"。该目录
   本身必须是一个 Git 仓库（不是时 Agent 会提出替你在那里 `git init`；Wakeflow 靠
   Git 判定它维护的 `.gitignore` 块，否则会报 `gitignore-git-repository`），且不能是
   产品仓库根。

Wakeflow 会在工作区的 `CLAUDE.md` 里维护一个托管块。那个块归
Wakeflow 所有，块以外的内容都是你的。产品仓库或外部拥有的 Design/Test 支撑面
只有在配置里以 `instructionManagement: managed-block` 明确选择时，才会在它自己
的 `CLAUDE.md` 里得到同样的托管块；否则 Wakeflow 绝不写入那里。
worktree pod 打开期间，Controller 的宿主动作还会碰每个产品仓库：为 pod 建一份关联检出
（Claude Code 上在仓库的 `.claude/worktrees/` 下，并在 `.git/info/exclude` 加一行），
位于 pod 自己的分支（`wakeflow-<pod>`；Claude Code 上是 `worktree-wakeflow-<pod>`）上。
关闭 pod 会移除检出；分支与 exclude 行留着，直到你删除。

## 工作区基线

当前文件结构是这个版本的首个支持基线。请在新工作区初始化；此前开发版的本地文件和目录结构不做升级，需要保留的历史请留在原目录。
当前格式内的正常配置变更、对账和中断恢复继续支持。

## 安装后的一次性宿主动作

第一次在工作区目录里启动 Claude Code 时，必须接受工作区信任对话。不接受时插件的 hook
与状态栏都不运行：没有会话被观察到，投递也拿不到落地证据。tmux 传输下状态栏命令由
`wakeflow_maintain_workspace` 写进工作区根与 Design、Test 面的 `settings.local.json`；那一项归
Wakeflow 所有并保持最新。你自己配置的 `statusLine`（没有 Wakeflow 标记的）不会被覆盖，在
`wakeflow_status` 里显示为 `custom`，那个窗口就没有 Wakeflow 的标签。桌面会话传输下不写状态栏：
app 的侧栏自带标记。

你不需要自己配置窗口传输。在工作区目录里运行 `claude`——在终端里，或在桌面 app 的 Code 标签里——
执行 `/wakeflow:init`：引导会话按自己所处的环境提议传输（在桌面 app 里、带着 app 的会话工具
时是桌面会话，否则是 tmux），你可以选另一种，选择写进 `hosts.claude-code.windowTransport`，
每个工作区一种。tmux 传输下 Controller
会通过维护装到 `.wakeflow-local/runtime/hosts/claude-code/operations/assets/tmux.mjs` 的助手自己
建 tmux 会话、开全部窗口，窗口开好后告诉你要执行的那一条 `tmux attach` 命令（worktree pod 各有
自己的会话 `<会话名>-<pod 名>` 和各自的 attach 命令）、要接受哪些信任对话；投递 prompt 也走同一个
助手。桌面会话传输下 Controller 通过装在同一位置的 `desktop.mjs` 把每个窗口作为一个会话开进 app 的
侧栏，用 app 自己的会话消息投递 prompt；只有你能做的事：用 Claude 订阅登录桌面 app，Wakeflow 工作
期间让 app 开着；对 Claude Code 还不信任的目录只需决定一次——工作区根（它的信任同时覆盖工作区内的
Design、Test 面）与每个产品仓库：引导会话把它们列出来、说明信任意味着什么，
你同意后由它在桌面 app 里逐个打开，app 随即记下信任（当前版本不再弹窗）；想自己来也可以：在 app 里
打开该目录或在终端里到该目录运行 `claude`，接受信任对话。没有你的同意，不会信任任何目录。
Controller 把窗口切到它的权限模式（缺省 `auto`）时，app 可能每个目录弹一次确认卡，确认一次
即可（目录会记住）。关闭或重启一个窗口要归档它的会话；`auto` 模式下 app 可能在你同意之后仍然拒绝 Controller 的这个请求，这时由你自己在侧栏里归档那个会话，Controller 会说是哪一个。要再打开它：把鼠标停在会话列表的一个标题上，点分组与排序的图标，选“View all”，在“Your library”页面的“Code”标签里把下拉选成“Archived”，从那里恢复。维护还会往工作区根的 `.claude/settings.json` 写只放行所发布助手和
Wakeflow MCP 工具的 allow 规则；助手启动的每个窗口也带着它的角色的 Wakeflow 工具与它那一份助手放行启动——
Controller 是整个助手，产品窗口和测试窗口只有发回调的子命令（tmux 下 `deliver`、桌面会话下 `landing`），
Design 没有——所以产品窗口和测试窗口同样不会为它们弹权限。不会写 `Bash(tmux *)` 之类更宽的规则。Controller 之外的窗口启动时还带着
对 Wakeflow 自身文件（`.wakeflow-local`、`.wakeflow-active`、`wakeflow.config.json`、根上的 Claude
settings 与账本）的编辑拒绝规则：它降低误改的机会，不是隔离——以你的身份运行的进程仍然写得了那里。
桌面会话传输下这些启动规则过不了应用对会话的接管；两种传输下，插件自己的 hook 还会拒绝已绑定的非 Controller 窗口用编辑工具改这些路径，shell 命令不在检查之列。
因此 Wakeflow 写过的根，
其信任对话框只会列出这几条；对话框里若出现 `Bash(git *)`、`Bash(node *)`、`Bash(tmux *)` 或 `..` 目录，
那是 0.9.x 的残留或仓库自己的设置——接受就会生效，先删掉或确认再接受。

助手启动的每个窗口缺省以 Claude Code 的 `auto` 权限模式运行：常规操作由 Claude Code 自己审，
不再逐条问你。窗口第一次仍可能问你一个一次性的问题（例如是否允许读取工作目录之外的文件），
Controller 会告诉你是哪个窗口在问。你的账号没有 auto 模式时，让 Controller 经维护把
`hosts.claude-code.launch.permissionMode` 设为 `acceptEdits`；之后窗口执行命令时会弹权限确认。
你在窗口里改的会留着：重开时权限模式在配置允许的范围内保留，
所以已经跑在更紧的模式下的窗口一直保持它，直到你在那个窗口里改；tmux 传输下恢复时权限模式与推理强度照旧，重开时推理强度也保留。桌面会话传输下 app 接管会话时会丢掉启动传的强度，所以 Controller 在接管之后请 app 给它开出的每个会话设一次这次启动选定的强度；你在那个会话做完第一轮之前改的强度，Wakeflow 看不出来。
Controller 重开窗口时会说出哪些取值是从那个窗口保留的、被收紧到配置的或没能保留的。

tmux 传输下，窗口只在 tmux 服务还在运行时存在。tmux 服务没了（比如机器重启之后），在工作区目录里启动
`claude`、执行 `/wakeflow:init`：这个会话检查工作区，把窗口在它们各自原来的对话上接回来，Controller
窗口也在其中，之后在那里继续；进到这些窗口的 `tmux attach` 命令与以前相同。还没有工作要给的产品窗口与
Test 窗口，等到有工作给它们时再接回来。

两个宿主共同的部分，以及"东西静默缺失"的常见原因：

- `node` 必须能被 Agent 宿主找到 —— 在它启动时所用的 `PATH` 上，或作为宿主
  自带的运行时 —— 这与工具服务配置的假设是同一条。
- 当 `wakeflow_verify` 的 `host-hook-channel` 门报 `absent` 或 `records-0` 时，
  第一排查项就是上面那些动作。这道门是 Wakeflow 观察窗口的依据；在 Claude Code 上它也是判断
  "窗口确实收到了发给它的东西"的依据——没有观察记录，投递看起来发出去了却拿不到证据，
  Wakeflow 会正确地拒绝把它算作 accepted。Codex 上发送成功返回即算落地。

## 更新

更新是两步宿主动作加一次 Wakeflow 读取。先用 `/plugin marketplace update gxfn`（shell 里是
`claude plugin marketplace update gxfn`）刷新 marketplace 目录，再更新插件：会话里打开 `/plugin`，
在 Installed 下选中 Wakeflow 点 Update now；shell 里是 `claude plugin update wakeflow@gxfn`。
Claude Code 只在插件清单的版本号变化时替换已安装的副本，Wakeflow 每次发布都会改它。正在运行的
会话在 `/reload-plugins` 或新会话之前仍用旧的 hook 与 MCP server，所以 Controller 的
`wakeflow_status` 会对自己的 server 报 `runtime-artifact-outdated`、对在旧制品下启动的同伴窗口报
`window-artifact-stale`（verify 计作 `windows-stale:<n>`）。tmux 传输下 Controller 按技能的
"After a plugin update" 一节先就地重启自己的窗口，再对账——重装这一版带的 tmux 助手——然后用它刷新这些窗口；
桌面会话传输下一个会话的进程可能几个小时都跑着旧的 Wakeflow 服务——Controller
说它自己的服务仍然过期时，把 Controller 会话归档、恢复，再给它发一条消息，它的进程就以当前制品重起——然后 Controller
校验并对账。没有窗口再是 stale 之后，
`wakeflow_verify` 的 `runtime-artifact` 门重新通过；`unverified` 不是失败。

在受支持的工作区基线内，更新不需要迁移工作区；更新后的 `wakeflow_status` 会点名剩下要做的事
（过期的 server、stale 的窗口、`reconcile` 可修复的宿主资产）。由 Wakeflow 0.9.x 初始化的工作区
不同：这个版本拒绝在那里初始化（`fresh-legacy-residue-present`），它的预览以
`fresh-legacy-residue-<kind>` 逐种点名找到的残留——指令文件里的 `<!-- wakeflow:scope:start -->` 块、
Claude Code 的 `.claude/settings*.json` 里宽泛的
`Bash(node *)`、`Bash(tmux *)`、`Bash(git *)` 规则与 `..` 附加目录、`workspace.config.json`、
`.workspace-active`、`.wakeflow-publish` 根标记、`.wakeflow-stage*`、`.wakeflow-maintenance-*`、
`.wakeflow-create-stage-*` 目录，以及 `wakeflow-ledger` 目录。手工归档或删除后重新初始化；
0.9.x 的 Demand 历史不迁移。0.9.x 工作区用过的产品仓库带着同样的 `.claude/settings.json` 规则与
scope 块；`wakeflow_status` 按仓库根列出它们，往那里开窗口之前先删掉。

## 怎么确认它在工作

问一下状态就行。`wakeflow_status` 一次读遍所有域并给出下一步动作；
`wakeflow_verify` 是严格读，每道门只有通过、失败或不可用三种结果。不可用与失败
分开计数是有意的："没能检查"永远不会被报成"没问题"。

## 它会碰你机器上的什么

- 完全在你的机器上运行：一个走 stdio 的工具服务与插件的 hook，都由 Agent 宿主以
  `node` 启动。不联网、不发遥测、不需要账号。工具调用的本机日志（工作区有了 hook 记录之后每次调用一行：工具、
  操作、结局、耗时与 Demand id，没有请求的内容）记在 `.wakeflow-local/` 下，不离开这台机器。
- 在工作区内写 `wakeflow.config.json`、`.wakeflow-active/`、`.wakeflow-local/`（运行时
  状态、hook 记录与它发布的宿主资产）、你选的账本目录、它管理的 Design 与 Test
  支撑面，以及 `CLAUDE.md` 和 `.gitignore` 里的托管块。
- 宿主设置（有这种设置的宿主，即 Claude Code）：在工作区根与受管的 Design、Test
  面的 `.claude/settings.json` 里只放行它自己的工具与所发布助手（tmux 传输下是
  `tmux.mjs`，桌面会话传输下是 `desktop.mjs`）的精确规则，tmux 传输下还在同样三处的
  `.claude/settings.local.json` 里写状态行条目。不写更宽的规则，也不写进产品仓库。
- 产品仓库由 Design 只读，只有产品窗口按投递的任务改动它；托管块只出现在明确选择
  的仓库里；pod 会添加"安装"一节说明的关联检出。
- 窗口、会话与 prompt 是宿主效果，由 Controller 里的 Agent 经宿主执行、以它自己的
  命令可见；Wakeflow 的进程从不执行任何一个。

## 停用 Wakeflow

退出是一个维护意图，不是手工清理：告诉 Controller，它先预览计划、给你看每一条阻塞，
你确认后才应用。不要手删 Wakeflow 的文件——托管块按精确正文准入，手改只会被报成漂移。

- **"把仓库 X 从 Wakeflow 分离出去"**：删除该仓库 `CLAUDE.md` 里 Wakeflow 的
  托管块（只删正文确系 Wakeflow 写出的块），退役它的窗口投影，发布去掉该仓库及其产品
  窗口的配置。
- **"在这里停用 Wakeflow"**：对每个仓库与窗口做同样的事，删除工作区 `.gitignore` 与 `CLAUDE.md` 里的
  Wakeflow 块，在有宿主设置的宿主（Claude Code）上从工作区根与受管的 Design、Test 面的
  `.claude/settings.json` 删除 Wakeflow 的允许规则、从 `.claude/settings.local.json`
  删除 Wakeflow 自己的那条 `statusLine`（你自己的规则与状态栏保留），最后把
  `wakeflow.config.json` 改名为 `wakeflow.detached.json`。

在这里停用 Wakeflow 时，任何 worktree pod 打开或 Demand 活动都会拒绝；分离单个仓库只在某个 worktree pod
含它的检出、或活动 Demand 有目标在它里面时拒绝。先关闭 pod 或完成 Demand。
正文无法证明是 Wakeflow
写出的块、读不出的设置文件，只报告、不碰。

不碰、并在结果的 `leftBehind` 里列出：`.wakeflow-active/`、`.wakeflow-local/`、账本、
受管的 Design 与 Test 支撑面目录、worktree 检出、分支，以及插件自己的 hooks。它们归你保留、
归档或删除。

之后这个目录是一个已分离的工作区：问状态会回答 `detached` 且无事可做，严格校验不失败，
维护在这里拒绝运行。`wakeflow.detached.json` 是有意留下的证据，说明这里曾是 Wakeflow
工作区；要在这个目录重新使用 Wakeflow，把它改回 `wakeflow.config.json`，再让 Controller
reconcile；要全新初始化，先把这个文件与列出的残留一并移走。

## Wakeflow 不会做的事

- 代你接受工作。接受是 Controller Agent 自己措辞记录的决定，且对着你能复读的证
  据作出。
- 在没有落地证据的情况下把一次发送报成已投递：证据是观察记录，Codex 上是宿主发送成功的返回。
- 覆盖 `.wakeflow-active/` 下被你删掉 Wakeflow 标记行的文件：它只会被报告，不会被重写。
- 修改已发布的需求记录。更正是新的需求包，不是编辑。
- 导入含凭据、或含你的 home、工作区、账本之下路径的报告。会话句柄与其他本机路径由产品窗口按规则不写，Wakeflow 不检查。
