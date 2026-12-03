import { defineRound } from "../round-vocabulary.js";

/**
 * 1.4.11 的真实环境走查（计划第 6 节"真实环境走查"一条）：一个按验收条目写了检查的需求包 → 实现 → 测试投递 → 步骤
 * 证据用返回的那一对引用 → 一条故意写错的期望走一次出路（升级、驱动者以使用者的身份答"换合同"、替换合同、接受）→
 * `wf metrics demands` 读出 Test 半边。
 *
 * 各行读同一个 Demand：开始标记之后第一个开始的（`demand: { run: 1 }`）。出路的那一行在 1.4.11 里写出：出路已经
 * 随批 B4 提交（维护者对决定第 3 条的更新）。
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
        "the package writes one check per criterion, at most twenty, and its summary arrives whole",
      class: 2,
      setup:
        "Design writes a package with one check per acceptance criterion (one expected value deliberately wrong), previews and publishes it; the Controller claims it",
      demand: { run: 1 },
      assert: [
        { kind: "demand", measure: "criteria", count: { atMost: 20 } },
        { kind: "demand", measure: "criteria", count: { atLeast: 1 } },
        { kind: "demand", measure: "criteria-without-check", count: 0 },
        { kind: "saved", what: "the preview result: no section of the summary truncated" },
      ],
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
        "the deliberately wrong step takes the way out and the replacement contract is accepted",
      class: 1,
      setup:
        "Test fails the wrong step; the Controller escalates naming it; the driver answers replace as the user; a replacement contract is planned, delivered and accepted",
      demand: { run: 1 },
      assert: [
        { kind: "demand", measure: "test-escalations", count: { atLeast: 1 } },
        { kind: "demand", measure: "escalations-answered", count: { atLeast: 1 } },
        { kind: "demand", measure: "contract-replacements", count: { atLeast: 1 } },
        { kind: "demand", measure: "replacement-accepted", count: { atLeast: 1 } },
      ],
      attest: {
        "answered-as-user":
          "the driver, answering as the user, chose replace from the two options offered",
      },
    },
    {
      id: "walk.test-half-read",
      title: "wf metrics demands reads the Test half of the walk",
      class: 1,
      setup:
        "after the Demand is archived, run the checker (it reads the Test half as wf metrics demands does)",
      demand: { run: 1 },
      assert: [
        { kind: "demand", measure: "outcome", equals: "completed" },
        { kind: "demand", measure: "test-attempts", count: { atLeast: 1 } },
        { kind: "demand", measure: "test-step-verdicts", count: { atLeast: 1 } },
      ],
    },
  ],
});
