import { deepEqual, ok } from "node:assert/strict";
import { test } from "node:test";

import {
  DELIVERY_PROMPT_EARLIER_SESSION,
  testPackagePromptCapacityBlockers,
} from "../../../src/governance/delivery/delivery-prompt-capacity.js";
import {
  parseTaskPackage,
  type TestTaskPackage,
} from "../../../src/governance/tasking/task-package.js";
import { DELIVERY_PROMPT_MAXIMUM_CHARACTERS } from "../../../src/kernel/prompt-digest.js";
import { fixtureMember } from "../../support/fixture-member.js";
import {
  createTaskPackageFixture,
  SELECTED_AUTHORITY_REF,
  TASKING_REPOSITORY_ID,
  TASKING_WINDOW_ID,
} from "../tasking/task-package.fixture.js";

/**
 * 级别 0（纯逻辑）：规划时一份测试包的 prompt 至多多长，每一项都由这里另算一遍钉住（1.4.12 E1a 的改正轮，评审 B 的
 * S4）。随包而定的行按 prepare 的写法逐行写出：尝试取最后一次、"只跑"列出全部步骤、准备指令取较长的一种、禁止边界
 * 只列前四条；Controller 写的三段按 Schema 上限、每个码点两个 UTF-16 单元；框架预留 8,192；换绑之后多的那一节取
 * 较长的语言。另算的总数正好比上限多一时被拒、阻塞项带着它，少一个字符时不拒。
 */

const LIMIT = DELIVERY_PROMPT_MAXIMUM_CHARACTERS;
/** 目标 2,048、完成焦点 2×512、边界 1,024 个码点，每个两个单元，连同行前缀（"- " 三处）与换行（四处）。 */
const AUTHORED = 2 * (2_048 + 2 * 512 + 1_024) + 1 + 3 * 2 + 3;
const FRAME = 8_192;
/** 空行、"标题:"、那一行，各带换行。 */
const EARLIER_SESSION = Math.max(
  ...Object.values(DELIVERY_PROMPT_EARLIER_SESSION).map(
    ([title, line]) => `\n${title}:\n${line}\n`.length,
  ),
);
const FILLER = 12_000;

function testPackage(padding: number): Readonly<TestTaskPackage> {
  const implementation = createTaskPackageFixture();
  if (implementation.workType !== "implementation") throw new Error("Expected implementation.");
  const {
    assignment: _assignment,
    commitExpectation: _commitExpectation,
    acceptanceAnchors: _acceptanceAnchors,
    lineage: _lineage,
    planReview: _planReview,
    sectionAnchors: _sectionAnchors,
    ...common
  } = implementation;
  const requirementRef = fixtureMember(implementation.acceptanceAnchors, 0).requirementRef;
  const parsed = parseTaskPackage({
    ...common,
    confirmedContext: ["context"],
    boundaries: { ...common.boundaries, forbidden: ["f1", "f2", "f3", "f4", "f5"] },
    assignment: { windowId: TASKING_WINDOW_ID },
    workType: "test",
    acceptanceAnchors: [],
    testContract: {
      question: "q",
      objectBoundary: "b",
      steps: [
        {
          stepId: "ts-1",
          given: "g".repeat(padding),
          when: "w".repeat(FILLER),
          // biome-ignore lint/suspicious/noThenProperty: Given/When/Then 合同步骤字段（§13.85 D1）
          then: "t",
          requirementRef,
        },
        {
          stepId: "ts-2",
          given: "h".repeat(FILLER),
          when: "v".repeat(FILLER),
          // biome-ignore lint/suspicious/noThenProperty: Given/When/Then 合同步骤字段（§13.85 D1）
          then: "u",
          requirementRef: { ...requirementRef, itemId: "ac-2" },
        },
      ],
      environment: SELECTED_AUTHORITY_REF,
      allowedSkills: ["skills/real-environment-test/SKILL.md"],
      setupPolicy: "reuse-existing",
      maxAttempts: 3,
      stopConditions: ["s"],
    },
    implementationBaselines: [
      {
        targetTaskId: "target-task_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        taskPackageId: "task-package_cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        taskPackageDigest: `sha256:${"d".repeat(64)}`,
        repositoryId: TASKING_REPOSITORY_ID,
        windowId: TASKING_WINDOW_ID,
        targetResultId: "target-result_eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
        resultDigest: `sha256:${"e".repeat(64)}`,
        targetReviewDecisionId: "target-review-decision_ffffffff-ffff-4fff-8fff-ffffffffffff",
        decisionDigest: `sha256:${"f".repeat(64)}`,
      },
    ],
    lineage: null,
  });
  if (parsed.workType !== "test") throw new Error("Expected a test package.");
  return parsed;
}

/** prepare 会写出的随包而定的行，逐行另写一遍。 */
function packageLines(padding: number): readonly string[] {
  return [
    "context",
    "- forbidden: f1",
    "- forbidden: f2",
    "- forbidden: f3",
    "- forbidden: f4",
    "- question: q",
    "- object boundary: b",
    "- attempt: 3 of 3",
    "- run only: ts-1, ts-2 (the other steps keep their earlier passing results; do not run them again)",
    `- environment: ${SELECTED_AUTHORITY_REF.memberRef}`,
    "- setup: reuse-confirmed-environment",
    `- ts-1: given ${"g".repeat(padding)}; when ${"w".repeat(FILLER)}; then t`,
    `- ts-2: given ${"h".repeat(FILLER)}; when ${"v".repeat(FILLER)}; then u`,
    "- allowed skills: skills/real-environment-test/SKILL.md",
    "- stop when: s",
  ];
}

function summed(padding: number): number {
  return packageLines(padding).reduce(
    (sum, line) => sum + line.length + 1,
    AUTHORED + FRAME + EARLIER_SESSION,
  );
}

test("测试包的 prompt 长度：另算的总数比上限多一被拒、阻塞项带着它，少一个字符不拒", () => {
  const padding = LIMIT + 1 - summed(0);
  ok(padding > 0 && padding <= 16_384, String(padding));
  deepEqual(testPackagePromptCapacityBlockers(testPackage(padding)), [
    `delivery-prompt-capacity:${LIMIT + 1}:${LIMIT}`,
  ]);
  deepEqual(testPackagePromptCapacityBlockers(testPackage(padding - 1)), []);
});
