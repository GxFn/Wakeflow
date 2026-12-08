import type { WakeflowPresentationLanguage } from "../../configuration/wakeflow-config.js";
import { DELIVERY_PROMPT_MAXIMUM_CHARACTERS } from "../../kernel/prompt-digest.js";
import type { TaskPackage, TestTaskPackage } from "../tasking/task-package.js";
import type { TestEnvironmentSetupDirective } from "../testing/test-execution-attempt.js";

/**
 * Wakeflow Governance / Delivery：投递 prompt 里随任务包而定的行，以及规划时一份测试包的 prompt 至多多长
 * （1.4.12 E1a，L09 D2）。prepare 用这里的行函数渲染，规划用同一组函数量，两边不会走岔；投递切片与规划切片
 * 互不引用，所以它们放在这一层。
 */

export interface DeliveryTestContractStepSection {
  readonly stepId: string;
  readonly given: string;
  readonly when: string;
  readonly then: string;
}

/** 测试合同在 prompt 里的可移植摘要：问题、边界、逐步 GWT、环境成员与尝试预算。 */
export interface DeliveryTestContractSection {
  readonly question: string;
  readonly objectBoundary: string;
  readonly steps: readonly Readonly<DeliveryTestContractStepSection>[];
  readonly environmentMemberRef: string;
  readonly allowedSkills: readonly string[];
  readonly setupDirective: string;
  readonly attemptOrdinal: number;
  readonly maxAttempts: number;
  readonly stopConditions: readonly string[];
  /** 这次尝试的工作集（1.4.12 E1：重跑的范围，或谱系沿用之后剩下的步骤）；null 为整份合同。 */
  readonly runOnlyStepIds: readonly string[] | null;
}

/** prompt 只列前这么多条验收锚点与禁止边界，多出来的点明条数。 */
export const DELIVERY_PROMPT_LISTED_ENTRIES = 4;

/**
 * 换绑之后的新信封（准许是 `after-binding-replaced`）在 prompt 里多的一节，标题与一行（1.4.12 E1a 的改正轮）：先前
 * 的会话可能收到过同一个任务。rearm 用尽之后的新信封没有它：那份 prompt 没有到过任何会话。规划时按较长的语言计入。
 */
export const DELIVERY_PROMPT_EARLIER_SESSION: Readonly<
  Record<WakeflowPresentationLanguage, readonly [title: string, line: string]>
> = Object.freeze({
  en: [
    "Earlier session",
    "An earlier session of this window may have received this same task, and the checkout may hold its uncommitted changes or commits: look at them before you start.",
  ],
  "zh-Hans": [
    "先前的会话",
    "本窗口先前的一个会话可能收到过同一个任务，检出里可能留着它未提交的改动或提交：开始之前先看一看。",
  ],
});

/** 优先上下文那一行与禁止边界的前几条（"其余几条在任务包里"那一行属于 prompt 的框架）。 */
export function deliveryPromptPackageLines(taskPackage: Readonly<TaskPackage>): Readonly<{
  readonly context: string;
  readonly forbidden: readonly string[];
}> {
  return Object.freeze({
    context: taskPackage.confirmedContext[0] ?? taskPackage.objective,
    forbidden: taskPackage.boundaries.forbidden
      .slice(0, DELIVERY_PROMPT_LISTED_ENTRIES)
      .map((entry) => `- forbidden: ${entry}`),
  });
}

/** 测试合同那一节标题之后的行。 */
export function testContractPromptLines(
  contract: Readonly<DeliveryTestContractSection>,
): readonly string[] {
  return [
    `- question: ${contract.question}`,
    `- object boundary: ${contract.objectBoundary}`,
    `- attempt: ${contract.attemptOrdinal} of ${contract.maxAttempts}`,
    // 工作集不是整份合同时点明范围（§13.135 现场：第 2 次尝试的 prompt 列出全部步骤，没说只跑 ts-5）。
    ...(contract.runOnlyStepIds === null
      ? []
      : [
          `- run only: ${contract.runOnlyStepIds.join(", ")} (the other steps keep their earlier passing results; do not run them again)`,
        ]),
    `- environment: ${contract.environmentMemberRef}`,
    `- setup: ${contract.setupDirective}`,
    ...contract.steps.map(
      (step) => `- ${step.stepId}: given ${step.given}; when ${step.when}; then ${step.then}`,
    ),
    ...(contract.allowedSkills.length === 0
      ? []
      : [`- allowed skills: ${contract.allowedSkills.join(", ")}`]),
    ...contract.stopConditions.map((condition) => `- stop when: ${condition}`),
  ];
}

/**
 * Controller 在 prepare 写的三段按请求 Schema 的上限：目标 2,048，完成焦点 2×512，边界 1,024，连同行前缀与换行。
 * Schema 数码点，prompt 的上限数 UTF-16 单元，一个码点至多两个单元。
 */
const AUTHORED_MAXIMUM = 2 * (2_048 + 2 * 512 + 1_024) + 1 + 2 * 3 + 3;
/**
 * prepare 才知道又没有 Schema 上限的部分的预留：头行、各节标题与标签、阅读顺序的路径、身份、交回与派发记录、
 * "其余几条在任务包里"那一行。夹具上这部分是 2,047 个字符（英文标签）；路径更长的工作区超出预留时 prepare 照旧拒绝。
 */
const FRAME_ALLOWANCE = 8_192;
/** 两种准备指令里较长的一种。 */
const LONGEST_SETUP_DIRECTIVE: TestEnvironmentSetupDirective = "reuse-confirmed-environment";
/** 先前会话那一节（空行、标题、一行）在较长的语言里的长度，连同换行。 */
const EARLIER_SESSION_MAXIMUM = Math.max(
  ...Object.values(DELIVERY_PROMPT_EARLIER_SESSION).map(
    ([title, line]) => title.length + line.length + 4,
  ),
);

/**
 * 规划时这份测试包的投递 prompt 至多多长：随包而定的行按 prepare 的同一组函数量，尝试取最后一次、"只跑"列出
 * 全部步骤、准备指令取较长的一种；只在 prepare 才知道的部分按上限计。不超过 prompt 上限的包在 prepare 不因长度被拒。
 */
function testPackagePromptCharacters(taskPackage: Readonly<TestTaskPackage>): number {
  const contract = taskPackage.testContract;
  const { context, forbidden } = deliveryPromptPackageLines(taskPackage);
  const lines = [
    context,
    ...forbidden,
    ...testContractPromptLines({
      ...contract,
      environmentMemberRef: contract.environment.memberRef,
      setupDirective: LONGEST_SETUP_DIRECTIVE,
      attemptOrdinal: contract.maxAttempts,
      runOnlyStepIds: contract.steps.map((step) => step.stepId),
    }),
  ];
  return lines.reduce(
    (sum, line) => sum + line.length + 1,
    AUTHORED_MAXIMUM + FRAME_ALLOWANCE + EARLIER_SESSION_MAXIMUM,
  );
}

/** 规划时的阻塞：量出的长度与上限都写在阻塞项里，Controller 据此把步骤写短。 */
export function testPackagePromptCapacityBlockers(
  taskPackage: Readonly<TestTaskPackage>,
): readonly string[] {
  const measured = testPackagePromptCharacters(taskPackage);
  return measured > DELIVERY_PROMPT_MAXIMUM_CHARACTERS
    ? [`delivery-prompt-capacity:${measured}:${DELIVERY_PROMPT_MAXIMUM_CHARACTERS}`]
    : [];
}
