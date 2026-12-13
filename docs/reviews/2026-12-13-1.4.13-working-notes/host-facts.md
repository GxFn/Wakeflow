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

## 没有量到的

- `PostModelSwitch` 实际带什么、什么时候来：没有触发。desktop 短测里配了另一个模型的会话被接管时可能会来一次。
- desktop 上按停：`via` 是不是 `client`，`source` 是什么。
- 文档里没有查到的：`/desktop` 点名的是哪几个参数；用 `--settings` 传的 hook 要不要另行确认（这次在已信任的目录里
  没有被问）。
- 抓取的会话里部署的 Wakeflow 插件有没有加载，窗格里看不出来；没有调用任何 Wakeflow 工具。

## 对设计的含义（只是输入，各批的设计说明自己定）

- **J（H63）。** “使用者有意停下”在记录上分得出了：登记 `Interrupt`，`source: user` 的一条就是使用者按停。要定的是
  记成一种新的记录、还是并进已有的一种，以及判断表里 `stalled` 那一行怎么读它。
- **S1（H22、H20）。** 新启动时三个启动取值读得到，而且只在新启动时：恢复的那一段参数里没有，`SessionStart` 也不带
  模型。所以 `launchFlags` 记的是“启动时传了什么”，恢复的一段是空的；“最后的取值”仍要从 `Stop` 读，`Stop` 三项都带。
- **S2（H19、X40）。** 强度活不过不带参数的恢复，这一点 tmux 与 desktop 相同；助手在 tmux 上恢复时留着 `--effort`
  正是为此。模型的那一半等 desktop 短测。
