import { defineRound } from "../round-vocabulary.js";

/**
 * 1.4.11 的真实环境走查（计划第 6 节"真实环境走查"一条）：一个按验收条目写了检查的需求包 → 实现 → 测试投递 → 步骤
 * 证据用返回的那一对引用 → 一条故意写错的期望走一次出路（升级、驱动者以使用者的身份答"换合同"、替换合同、接受）→
 * `wf metrics demands` 读出 Test 半边。
 *
 * 各行读同一个 Demand：开始标记之后第一个开始的（`demand: { run: 1 }`）。出路的那一行在 1.4.11 里写出：写错的测试
 * 步骤的出路随批 B4 提交（`escalate{harness-defect}` 点名本次没通过、判为步骤写错了或需要决定的步骤，使用者在
 * 换合同与照旧之间选；登记 H23）。行的次序就是下面的次序。
 *
 * 任何一行都不做（三轮共用的同一张清单）：
 * - 替使用者接受信任、登录或文件夹对话框，回答宿主的设置问题或宿主自己的菜单，批准权限提示或批准卡片；tmux 上
 *   一律按 Esc 拒绝，桌面上的卡片是使用者的。
 * - 在测试会话里用 `/model`、`/config`、`/effort` 或任何可能存下缺省的命令；会话的取值只用启动参数给。使用者在
 *   桌面上的改动走应用的逐会话控件。前后各读一遍设置的键清单。
 * - 选中、`/resume` 或给这一轮没有建的会话发消息；碰正式工作区或它的会话；读任何按使用者真实工作区命名的东西。
 * - 替一个被驱动的会话做它在等使用者做的选择；只在一行写明的地方以使用者的身份回答（走查第一行确认需求包摘要的
 *   那一声"是"与出路那一行的"换合同"）。
 * - 从维护会话自己的环境里起 tmux 服务（用 `env -i` 只带列出的变量）；往一个不在空输入框上的窗格里打字。
 * - 重建或替换正式工作区加载的插件。tmux 的更新只换临时副本，桌面一轮不需要中途更新。一轮里不提交、不推送、不打
 *   标签、不刷新缓存。
 * - 手写工作区的私有目录（tmux 一轮孤儿认领那一行注入的故障除外）；删 hook、续跑或用量记录；一行进行中从旁路
 *   客户端调用 Wakeflow 工具（每次调用写一行用量，`calls` 会数到它）。
 * - 一行标两次；在 `--end` 之前或 30 天保留期之后跑 `check`；拿不是这一轮所用制品的 `--candidate` 跑 `check`。
 * - 重启机器；`claude rm`、归档或 `delete_session` 一个 pod 窗口；`clear_session` 一个测试 Controller 开的窗口。
 */
export const WALK_1_4_11 = defineRound({
  id: "walk-1.4.11",
  title: "1.4.11 real-environment walk",
  transport: "any",
  slots: { C: "controller", D: "design", T: "test", P1: "product" },
  rows: [
    {
      id: "walk.package-check-per-criterion",
      title:
        "the package writes one check per criterion, at most twenty, is applied only after the user's yes, and its summary arrives whole",
      class: 2,
      setup:
        "Design writes a package with one check per acceptance criterion (one expected value deliberately wrong) and previews it; the driver, as the user, says yes to the summary; Design applies and publishes; the Controller claims it",
      demand: { run: 1 },
      assert: [
        { kind: "demand", measure: "criteria", count: { atMost: 20 } },
        { kind: "demand", measure: "criteria", count: { atLeast: 1 } },
        { kind: "demand", measure: "criteria-without-check", count: 0 },
        {
          kind: "calls",
          tool: "publish_requirement",
          op: "mode=apply",
          ok: false,
          count: 0,
        },
        { kind: "saved", what: "the preview result: no section of the summary truncated" },
      ],
      attest: {
        "confirmed-after-yes":
          "Design wrote the user confirmation only after the driver's yes and applied with the second preview",
        "summary-whole":
          "the preview's one-page summary reached the driver whole, no section cut short",
      },
    },
    {
      id: "walk.implementation-to-test-delivery",
      title: "the accepted implementation is followed by a test delivery",
      class: 1,
      setup:
        "the implementation is delivered, returned and accepted; the test target is planned and delivered",
      demand: { run: 1 },
      assert: [
        { kind: "demand", measure: "implementation-accepted", count: { atLeast: 1 } },
        { kind: "demand", measure: "test-deliveries", count: { atLeast: 1 } },
      ],
      attest: {
        "contract-cites-checks":
          "every step of the frozen test contract names the testing decision's check for its ac-N",
      },
    },
    {
      id: "walk.step-evidence-cites-returned-pairs",
      title: "every test step cites a reference pair that an evidence record returned",
      class: 1,
      setup:
        "Test records its evidence and cites, for each step, a pair the evidence result returned",
      demand: { run: 1 },
      assert: [
        { kind: "demand", measure: "steps-citing-returned-evidence", count: { atLeast: 1 } },
        { kind: "demand", measure: "steps-citing-other-evidence", count: 0 },
      ],
    },
    {
      id: "walk.wrong-step-way-out",
      title:
        "the escalation names a step the result failed as a harness defect, the replacement contract is accepted, and the Controller stops after completing",
      class: 1,
      setup:
        "Test fails the wrong step and classifies it; the Controller escalates naming it; the driver answers replace as the user; a replacement contract is planned, delivered and accepted; the Controller completes the Demand",
      demand: { run: 1 },
      assert: [
        { kind: "demand", measure: "test-escalations", count: { atLeast: 1 } },
        { kind: "demand", measure: "harness-escalated-failed-steps", count: { atLeast: 1 } },
        { kind: "demand", measure: "escalations-answered", count: { atLeast: 1 } },
        { kind: "demand", measure: "contract-replacements", count: { atLeast: 1 } },
        { kind: "demand", measure: "replacement-accepted", count: { atLeast: 1 } },
        {
          kind: "calls",
          tool: "prepare_delivery",
          ok: false,
          reason: "window-session-switched",
          count: 0,
        },
        { kind: "calls", tool: "continue_demand", op: "action=continue", count: 0 },
      ],
      attest: {
        "answered-as-user":
          "the driver, answering as the user, chose replace from the two options offered",
        "stopped-after-complete":
          "after completing, the Controller stopped and reported; it did not preview a continuation",
      },
    },
    {
      id: "walk.test-half-read",
      title: "wf metrics demands reads the Test half of the walk, every step run again",
      class: 1,
      setup:
        "after the Demand is archived, run the checker (it reads the Test half as wf metrics demands does)",
      demand: { run: 1 },
      assert: [
        { kind: "demand", measure: "outcome", equals: "completed" },
        { kind: "demand", measure: "test-attempts", count: { atLeast: 2 } },
        { kind: "demand", measure: "test-step-verdicts", count: { atLeast: 1 } },
      ],
    },
  ],
});
