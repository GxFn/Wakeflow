# 1.4.13 先量：宿主的事实（文档，与 tmux 上的一次抓取）

日期 2026-12-13。计划 [2026-12-13-1.4.13-plan.md](../2026-12-13-1.4.13-plan.md) 第 4 节的第 3 件（tmux 的一半）与第 5 件。
desktop 的一半（第 1、2 件，第 3 件的另一半）等使用者在场的短测，量到之后接在本页后面。

## 怎么量的

- **抓取。** 宿主 Claude Code 2.1.346。tmux 测试工作区的一个产品替身仓库里起一个普通的 `claude` 会话（不经 Wakeflow 的
  助手），单独的 tmux 服务，清过的环境；启动参数 `--model opus --effort high --permission-mode auto`，另用
  `--settings` 带一份只登记抓取脚本的设置，工作区自己的设置文件没有动。脚本每个事件写一行：事件名、顶层键名、各键
  的类型，取值只在它是短标签时留下；宿主进程的参数串只在脚本里读，留下的是三个启动参数各自“有没有、什么写法、
  取值”。做了四轮（一轮做完、一轮在命令运行时按 Esc、一轮在输出文字时按 Esc、退出），再不带那三个参数恢复同一段
  对话做一轮。执行的是一个 Opus agent（`high`），维护者读了抓取文件核对。没有出现任何对话框。
- **文档。** 宿主文档的 hooks 参考、命令行参考、desktop 一页与发布说明，由另一个 agent 查（2026-12-13）；维护者
  没有逐句复核，下表里凡只有文档依据的都标“文档”。

## 量到的

| # | 事实 | 依据 | 用在哪里 |
| --- | --- | --- | --- |
| 1 | 一轮被 Esc 打断时宿主跑 `Interrupt` 事件；那一轮**不**写 `Stop`（两种情形都是，之后十秒内也没有） | 量到 | J（H63、X43） |
| 2 | `Interrupt` 的键：`source`、`reason`、`via`、`model`、`permission_mode`、`effort`（对象，`level`）、`context_window`、`prompt_id`，以及会话与目录的几项。使用者在终端里按 Esc：`source: user`、`reason: stop`、`via: terminal` | 量到 | J |
| 3 | `source` 还有 `session`、`system`，`reason` 还有 `permission_denied`、`rewind`、`other`，`via` 还有 `client`；宿主退出时、用排队的消息打断时不跑 | 文档 | J（desktop 上按停的取值等短测） |
| 4 | 新启动的 `SessionStart`：`source: startup`，带 `model`（宿主的全名），不带强度与许可模式 | 量到 | S1 |
| 5 | hook 的父进程就是宿主进程（不是 shell）；新启动时三个启动参数都在它的参数里，写法是空格分开的两项 | 量到 | S1（`launchFlags`） |
| 6 | 不带参数的恢复：`SessionStart` 是 `source: resume`，**不带** `model`；参数里三项都没有 | 量到 | S1、S2 |
| 7 | 做完的一轮的 `Stop` 带 `model`、`effort.level`、`permission_mode`（文档的 `Stop` 一节没有列 `model`，发布说明 2.1.345 说加了；以量到的为准） | 量到 | S1（H20） |
| 8 | 带 `high` 启动的会话，不带参数恢复之后第一条 `Stop` 的强度是 `medium`；模型与许可模式仍是原来的值。这次两者与缺省相同，分不出是谁留下的；1.4.10 量过，是会话留下的（助手的恢复因此不带这两项，`assets/tmux.mjs` 里 `RESUME_DROPPED_FLAGS` 的说明） | 量到 | S2（与 1.4.10、1.4.11 的测量一致） |
| 9 | `SessionEnd` 在 `/exit` 时 `reason: prompt_input_exit` | 量到 | — |
| 10 | 登记了 `PostModelSwitch` 的设置被接受，没有提示；这次没有触发它（恢复前后模型相同，也没有用 `/model`） | 量到 | S1 |
| 11 | `PostModelSwitch` 带 `from_model` 与 `to_model`，没有说明来源的键；宿主自己改模型时也触发，例如恢复会话时把模型恢复回来。另有会拦得住的 `PreModelSwitch` | 文档 | S1（`model-switch`） |
| 12 | `claude --desktop` 除调试参数外不带别的参数 | 文档 | S2（X40：启动取值活不过接管的原因） |
| 13 | 宿主不让前台跑 `sleep`：模型把它放到后台，那一轮随即结束；后台命令结束时宿主自己开一轮（先 `UserPromptSubmit` 再 `Stop`） | 量到 | 行文件的写法（D29）；X46 ④ 的那种记录 |
| 14 | Wakeflow 的 tmux 助手启动时三项都用空格分开的写法；恢复时去掉 `--model` 与 `--permission-mode`、留着 `--effort` | 读代码（`src/hosts/claude-code/claude-code-window-launch-instructions.ts`、`assets/tmux.mjs`） | S1、S2 |

## 技能与说明文件的拾取（测量 4；tmux，同日，Claude Code 2.1.346）

一个会话，起在 tmux 测试工作区的 Test 目录，带 `--add-dir <一个工作区之外的目录>`。放了三份什么都不做的技能
（Test 目录里的对照、加进来的目录里一份、起始目录之下一个 git 克隆里一份）和两份各定义一个暗号的说明文件
（加进来的目录、克隆）。同一个问题问四次：列得出哪几份技能、知道哪个暗号。列出与否只从模型的回答读，对照在启动
时列出，说明这个办法看得到。

| 时刻 | 对照技能 | 加进来的目录的技能 | 克隆里的技能 | 加进来的目录的暗号 | 克隆的暗号 |
| --- | --- | --- | --- | --- | --- |
| 启动 | 列出 | 列出 | 没有 | 不知道 | 不知道 |
| 在克隆里跑过一条 shell 命令之后 | 列出 | 列出 | 没有 | 不知道 | 知道 |
| 用 Read 工具读过克隆里的文件之后 | 列出 | 列出 | 没有 | 不知道 | 知道 |
| 用 Read 工具读过加进来的目录里的文件之后 | 列出 | 列出 | 没有 | 不知道 | 知道 |

- **`--add-dir` 的目录**：它的技能启动时就列出；它的说明文件不载入，读过里面的文件之后也不。
- **起始目录之下的克隆**：它的技能一直没有列出（文档说嵌套目录的技能会在读到那里时按需载入，这里没有发生；是不是
  因为它自己是一个 git 仓库，没有验证）。它的说明文件启动时不载入；在克隆里跑一条 `cat` 时宿主载入了它（窗格在那次
  调用下面写着已载入），此后会话照它回答。
- 没有量到：只用 Read 工具、不先跑 shell 命令，会不会同样载入克隆的说明文件（先跑的那一步已经载入了）。
- 含义：worktree pod 里产品工作树是用 `--add-dir` 加进 Test 窗口的，所以它自己的技能 Test 列得出（s6 的 V10 问的
  就是这个），它的说明文件不会自己进来。Test 在自己目录下克隆的仓库则相反：技能进不来，说明文件在 Test 读它的文件
  时进来并约束这个会话。形式的文字怎么对待见 [v1-forms-decisions.md](v1-forms-decisions.md) 第 2 节。

## 第一轮报的强度（2026-12-14 补量；tmux，Claude Code 2.1.346，只用 Opus）

第 S 批的做法要拿“启动时传的强度”与“第一轮报的强度”比，前提是新启动之后第一条 `Stop` 报的就是传的那个值。
原来的抓取没有留下这个值，所以补量一次（同样的专用 tmux 服务与只留标签的抓取，每个会话只做一轮）。

| 情形 | 启动参数 | `SessionStart` 的来源 | 第一条 `Stop` 的强度 |
| --- | --- | --- | --- |
| 新启动 | `--model opus --effort high --permission-mode auto` | `startup` | `high` |
| 照助手的写法恢复上一个会话 | `--resume` 加 `--effort high`，不带另两项 | `resume` | `high` |
| 新启动 | `--model opus --effort xhigh --permission-mode auto` | `startup` | `xhigh` |

- 三种情形里报的都等于传的。强度只在 `Stop` 上（对象，键 `level`），会话启动与提示提交的输入里没有。
- 恢复的那一段没有传许可模式，`Stop` 报的仍是 `auto`：是会话留下的。
- 没有量：别的模型；恢复时传一个与原会话不同的强度（这次两者相同，分不出是参数起作用还是会话留下的——上面
  第 8 行量到不带参数的恢复会掉到 `medium`，所以带着参数时是参数起作用的可能大，但没有直接量）。

## 没有量到的

- `PostModelSwitch` 实际带什么、什么时候来：没有触发。desktop 短测里配了另一个模型的会话被接管时可能会来一次。
- desktop 上按停：`via` 是不是 `client`，`source` 是什么。
- 文档里没有查到的：`/desktop` 点名的是哪几个参数；用 `--settings` 传的 hook 要不要另行确认（这次在已信任的目录里
  没有被问）。
- 抓取的会话里部署的 Wakeflow 插件有没有加载，窗格里看不出来；没有调用任何 Wakeflow 工具。

## 2026-12-14 补：`Interrupt` 的文档、不认识的事件名

- 宿主文档（hooks 一页）：被打断的一轮不跑 `Stop`，改跑 `Interrupt`（2.1.335 起）。`source` 是 `user`（人停的，或说不出发送者）、`session`（别的会话停的）、`system`（hook、插件、权限检查或服务停的）；`reason` 是 `stop`、`permission_denied`、`rewind`、`other`；`via` 可缺，是 `terminal` 或 `client`（来自 app 或服务的请求）。退出时与用排队的消息打断时不跑；除一个终端序列之外，它的输出与退出码被忽略。文档没有写 desktop 的 app 里按停跑不跑。
- 宿主文档：会话开始的 hook 可以把文字交给会话（标准输出或 `additionalContext`），恢复时这个 hook 会再跑；恢复时文字是否照送，文档没有明说。Wakeflow 的观察 hook 约定从不输出，这条路没有走（第 J 批的取舍）。
- 宿主文档：设置文件里不认识的 hook 事件名只跳过那一项，文件其余部分照常生效；插件的 hooks 文件里怎样，没有写。插件清单可以用 `engines` 声明宿主的最低版本（2.1.323 起认这个字段），版本不够时怎么处置没有写。
- 量到（tmux，2.1.346，一次性的测试插件，hooks 文件里放一个宿主不认识的事件名）：`claude plugin validate` 通过并提示那一项“在运行时被忽略”；带着它启动的会话里，同一份文件的 `SessionStart`、`UserPromptSubmit`、`Stop` 各跑了一次；启动时没有提示、对话框或报错。量的是现在的宿主怎么处置不认识的名字，不是 2.1.335 之前的宿主本身；不带那个键的对照会话没有跑。

## 对设计的含义（只是输入，各批的设计说明自己定）

- 〔2026-12-14：第 J 批的取舍见 [j-decisions.md](j-decisions.md)——记不记这种事件看 desktop 短测量到什么。〕
- **J（H63）。** “使用者有意停下”在记录上分得出了：登记 `Interrupt`，`source: user` 的一条就是使用者按停。要定的是
  记成一种新的记录、还是并进已有的一种，以及判断表里 `stalled` 那一行怎么读它。
- 〔2026-12-14：下面两条是量完当时的读法；第 S 批的取舍见 [s-decisions.md](s-decisions.md)——不记 `launchFlags`，
  起点从绑定里读。〕
- **S1（H22、H20）。** 新启动时三个启动取值读得到，而且只在新启动时：恢复的那一段参数里没有，`SessionStart` 也不带
  模型。所以 `launchFlags` 记的是“启动时传了什么”，恢复的一段是空的；“最后的取值”仍要从 `Stop` 读，`Stop` 三项都带。
- **S2（H19、X40）。** 强度活不过不带参数的恢复，这一点 tmux 与 desktop 相同；助手在 tmux 上恢复时留着 `--effort`
  正是为此。模型的那一半等 desktop 短测。
