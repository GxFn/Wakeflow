import { readArchiveAuthority, type StrictArchive, unreadableReason } from "./archive-reading.js";
import type { ArchiveRuntime, RuntimeJudgment, RuntimeRoot } from "./archive-runtime.js";
import {
  addCount,
  commitKey,
  distribution,
  type FirstResultCounts,
  firstDecisionOn,
  firstResultOf,
  histogram,
  median,
  type ResultWalk,
  type SecondsDistribution,
  type StreamWalk,
  secondsBetween,
} from "./archive-walk.js";

/**
 * Wakeflow Tooling / Metrics：`wf metrics demands` 的 Test 半边，与 Design/Test 设计（2026-12-02）第 7 节要读的两项。
 *
 * - **Test 半边**：每个测试目标的尝试（每份测试结果一次）与它们的整体判定、失败步骤的分类（运行时自己的词汇，
 *   `TEST_STEP_VERDICTS` 与 `TEST_FAILURE_CLASSIFICATIONS`）、再来一次的决定、每个 Demand 换过几次合同（谱系的
 *   种类，1.4.11 B4）、合同的步骤数与逐步判定的计数、
 *   测试落地到导入与导入到测试评审的第一份决定；每个 Demand 的测试模式，以及需求包的验收条目里有几条在测试决策
 *   一节有一条以它的 `ac-N` 开头的检查（经运行时读账本里的需求包）。
 * - **提交没有观察到**：判断"需要你看的"第五种（`commits-unobserved`），每一项是报告里的提交数与其中有带观察的
 *   提交记录的个数；导入时自动登记的提交至多 8 个。
 * - **评审时间对改动大小**：每份实现结果从导入到第一份决定，对报告里的提交数、提交证据登记时观察到的改动路径数
 *   与补丁字节数。行数没有记下。
 *
 * 读数都来自归档里的事件与运行时的判断；不跑 git，不读产品仓库。
 */

/** 导入时自动记成证据的提交条数上限：运行时结果评审切片的 `AUTO_COMMIT_EVIDENCE_MAXIMUM`（没有导出，只作标注）。 */
export const COMMITS_RECORDED_AT_IMPORT = 8;

/** 一个测试目标的一次尝试：一份测试结果。 */
export interface TestAttempt {
  readonly attempt: number;
  /** 报告的整体判定；报告里没有时为 `not-recorded`。 */
  readonly verdict: string;
  /** 判定不是 pass 的步骤按失败分类计数；没写分类的计为 `unclassified`。 */
  readonly failedSteps: Readonly<Record<string, number>>;
  /** 针对这份结果的第一份决定；还没有决定为 null。 */
  readonly decision: string | null;
}

export interface TestTargetMeasures {
  readonly target: number | null;
  /** 产品缺陷修复之后的重测（`lineage.kind = retest`）。 */
  readonly retest: boolean;
  /** 使用者选了换合同之后的替换合同（`lineage.kind = contract-replacement`，1.4.11 B4）。 */
  readonly contractReplacement: boolean;
  readonly steps: number;
  readonly attempts: readonly TestAttempt[];
  /** 这个目标上 `request-another-attempt` 的决定数。 */
  readonly reruns: number;
  readonly stepVerdicts: Readonly<Record<string, number>>;
  readonly landingToImport: readonly number[];
  readonly importToDecision: readonly number[];
}

export interface UnobservedCommits {
  readonly target: number | null;
  readonly reported: number;
  readonly observed: number;
}

export interface ReviewAgainstSize {
  readonly target: number | null;
  readonly reviewSeconds: number | null;
  readonly commits: number;
  readonly observedCommits: number;
  /** 有观察的提交改动的路径数之和；一个都没有观察时为 null（没有记下）。 */
  readonly files: number | null;
  readonly patchBytes: number | null;
}

export interface DemandDesignTest {
  readonly testTargets: readonly TestTargetMeasures[];
  /** 只数测试目标的 C1。 */
  readonly testFirstResult: FirstResultCounts;
  readonly commitsUnobserved: readonly UnobservedCommits[];
  readonly reviewAgainstSize: readonly ReviewAgainstSize[];
}

/** 测试模式与验收条目：读不出时带原因，不让整个归档读不出。 */
export interface TestingFacts {
  readonly mode: string | null;
  readonly criteria: number | null;
  readonly keyedChecks: number | null;
  readonly unreadable: string | null;
}

interface Vocabulary {
  readonly verdicts: readonly string[];
  readonly classifications: readonly string[];
}

// ---- 一个归档 ---------------------------------------------------------------------

function attemptOf(walk: StreamWalk, id: string, result: ResultWalk, attempt: number): TestAttempt {
  const failedSteps: Record<string, number> = {};
  for (const step of result.report?.steps ?? []) {
    if (step.verdict !== "pass")
      addCount(failedSteps, step.failure?.classification ?? "unclassified");
  }
  return {
    attempt,
    verdict: result.report?.verdict ?? "not-recorded",
    failedSteps,
    decision: firstDecisionOn(walk, id)?.decision ?? null,
  };
}

function testTargetOf(walk: StreamWalk, targetTaskId: string, ordinal: number): TestTargetMeasures {
  const results = [...walk.results.entries()].filter(
    ([, result]) => result.targetTaskId === targetTaskId,
  );
  const stepVerdicts: Record<string, number> = {};
  const landingToImport: number[] = [];
  const importToDecision: number[] = [];
  for (const [id, result] of results) {
    for (const step of result.report?.steps ?? []) addCount(stepVerdicts, step.verdict);
    const landed = secondsBetween(result.landedAt, result.at);
    if (landed !== null) landingToImport.push(landed);
    const decided = firstDecisionOn(walk, id);
    const reviewed = decided === null ? null : secondsBetween(result.at, decided.at);
    if (reviewed !== null) importToDecision.push(reviewed);
  }
  const testPackage = walk.testPackages.get(targetTaskId);
  return {
    target: ordinal,
    retest: testPackage?.retest ?? false,
    contractReplacement: testPackage?.contractReplacement ?? false,
    steps: testPackage?.steps.length ?? 0,
    attempts: results.map(([id, result], index) => attemptOf(walk, id, result, index + 1)),
    reruns: walk.decisions.filter(
      (decision) =>
        decision.targetTaskId === targetTaskId && decision.decision === "request-another-attempt",
    ).length,
    stepVerdicts,
    landingToImport,
    importToDecision,
  };
}

function reviewAgainstSizeOf(walk: StreamWalk): readonly ReviewAgainstSize[] {
  return [...walk.results.entries()]
    .filter(([, result]) => result.workType !== "test")
    .map(([id, result]) => {
      const change = result.report?.repositoryChange;
      const commits = change?.commits ?? [];
      const observations = commits.flatMap((commit) => {
        const observed =
          change === undefined
            ? undefined
            : walk.commitObservations.get(commitKey(change.repositoryId, commit.value));
        return observed === undefined ? [] : [observed];
      });
      const decided = firstDecisionOn(walk, id);
      const recorded = observations.length > 0;
      return {
        target: walk.ordinals.get(result.targetTaskId) ?? null,
        reviewSeconds: decided === null ? null : secondsBetween(result.at, decided.at),
        commits: commits.length,
        observedCommits: observations.length,
        files: recorded ? observations.reduce((sum, entry) => sum + entry.paths, 0) : null,
        patchBytes: recorded
          ? observations.reduce((sum, entry) => sum + entry.patchBytes, 0)
          : null,
      };
    });
}

/** 一个归档的 Test 半边与第 7 节的两项。纯函数。 */
export function designTestOf(walk: StreamWalk, judgment: RuntimeJudgment): DemandDesignTest {
  const testTargets = [...walk.ordinals.entries()]
    .filter(([targetTaskId]) => walk.workTypes.get(targetTaskId) === "test")
    .map(([targetTaskId, ordinal]) => testTargetOf(walk, targetTaskId, ordinal));
  return {
    testTargets,
    testFirstResult: firstResultOf(walk, "test"),
    commitsUnobserved: judgment.attention
      .filter((item) => item.kind === "commits-unobserved")
      .map((item) => ({
        target: item.ordinal ?? null,
        reported: item.reported ?? 0,
        observed: (item.reported ?? 0) - (item.unobserved ?? 0),
      })),
    reviewAgainstSize: reviewAgainstSizeOf(walk),
  };
}

const AC_KEY = /^ac-([1-9][0-9]{0,2})(?![0-9])/iu;

/** 验收条目里有几条在测试决策一节有一条以它的 `ac-N` 开头的条目（`ac-3：…`、`ac-3: …`）。 */
export function keyedChecksOf(criteria: readonly string[], items: readonly string[]): number {
  const keys = new Set(
    items.flatMap((item) => {
      const match = AC_KEY.exec(item.trim());
      return match === null ? [] : [`ac-${match[1]}`];
    }),
  );
  return criteria.filter((itemId) => keys.has(itemId)).length;
}

function stringMember(value: unknown, ...keys: readonly string[]): string | null {
  let current: unknown = value;
  for (const key of keys) {
    if (typeof current !== "object" || current === null) return null;
    current = (current as Readonly<Record<string, unknown>>)[key];
  }
  return typeof current === "string" ? current : null;
}

/**
 * 一个严格读出的归档的测试模式与验收条目：根权威经运行时读出（同 `wf metrics next`），需求包的两样经运行时的
 * 读法读出。只读源需求包；续接时并入的补充包不在里面。读不出时带原因，不抛出。
 */
export async function testingFactsOf(
  runtime: ArchiveRuntime,
  ledger: RuntimeRoot,
  strict: StrictArchive,
): Promise<TestingFacts> {
  let mode: string | null;
  let lineage: Readonly<{ requirementId: string; recordDigest: string }>;
  try {
    const authority = await readArchiveAuthority(runtime, ledger, strict);
    mode = stringMember(authority.authority, "testingDecision", "mode");
    const requirementId = stringMember(authority.identity, "source", "requirementId");
    const recordDigest = stringMember(authority.identity, "source", "recordDigest");
    if (requirementId === null || recordDigest === null) {
      return { mode, criteria: null, keyedChecks: null, unreadable: "requirement-lineage-missing" };
    }
    lineage = { requirementId, recordDigest };
  } catch (error: unknown) {
    return { mode: null, criteria: null, keyedChecks: null, unreadable: unreadableReason(error) };
  }
  let criteria: readonly string[] | null;
  try {
    criteria = await runtime.readCriteria(ledger, lineage);
  } catch (error: unknown) {
    return { mode, criteria: null, keyedChecks: null, unreadable: unreadableReason(error) };
  }
  if (criteria === null) {
    return { mode, criteria: null, keyedChecks: null, unreadable: "requirement-unreadable" };
  }
  try {
    const items = await runtime.readTestingDecisionItems(ledger, lineage);
    return {
      mode,
      criteria: criteria.length,
      keyedChecks: keyedChecksOf(criteria, items),
      unreadable: null,
    };
  } catch (error: unknown) {
    return {
      mode,
      criteria: criteria.length,
      keyedChecks: null,
      unreadable: unreadableReason(error),
    };
  }
}

// ---- 汇总 -------------------------------------------------------------------------

export interface SizeBucket {
  readonly bucket: string;
  readonly results: number;
  readonly medianSeconds: number | null;
}

export interface DesignTestAggregate {
  readonly testing: Readonly<{
    demands: number;
    modes: Readonly<Record<string, number>>;
    unreadable: number;
  }>;
  readonly criteria: Readonly<{
    demands: number;
    criteria: number;
    keyedChecks: number;
    demandsFullyKeyed: number;
  }>;
  readonly tests: Readonly<{
    demands: number;
    targets: number;
    retests: number;
    /** 有测试目标的 Demand 各换过几次合同（替换合同的个数），按次数计 Demand（1.4.11 B4）。 */
    contractsReplacedPerDemand: Readonly<Record<string, number>>;
    attempts: number;
    attemptsPerTarget: Readonly<Record<string, number>>;
    verdicts: Readonly<Record<string, number>>;
    failedSteps: Readonly<Record<string, number>>;
    reruns: number;
    stepsPerContract: Readonly<Record<string, number>>;
    stepVerdicts: Readonly<Record<string, number>>;
    landingToImport: SecondsDistribution;
    importToDecision: SecondsDistribution;
    firstResult: FirstResultCounts;
  }>;
  readonly commitsUnobserved: Readonly<{
    results: number;
    demands: number;
    reportedTotal: number;
    observedTotal: number;
    reported: Readonly<Record<string, number>>;
    /** 报告的提交多于导入时自动登记的上限（8）的项数。 */
    aboveImportCap: number;
  }>;
  readonly reviewAgainstSize: Readonly<{
    results: number;
    withObservation: number;
    byCommits: readonly SizeBucket[];
    byFiles: readonly SizeBucket[];
  }>;
}

interface DemandInput {
  readonly testing: TestingFacts;
  readonly designTest: DemandDesignTest;
}

function seeded(keys: readonly string[]): Record<string, number> {
  return Object.fromEntries(keys.map((key) => [key, 0]));
}

function commitBucket(commits: number): string {
  if (commits === 0) return "no commit reported";
  if (commits === 1) return "1 commit";
  if (commits <= 3) return "2-3 commits";
  return commits <= COMMITS_RECORDED_AT_IMPORT ? "4-8 commits" : "more than 8 commits";
}

function fileBucket(files: number | null): string {
  if (files === null) return "files not recorded";
  if (files <= 5) return "1-5 files";
  if (files <= 20) return "6-20 files";
  return files <= 100 ? "21-100 files" : "more than 100 files";
}

const COMMIT_BUCKETS = [
  "no commit reported",
  "1 commit",
  "2-3 commits",
  "4-8 commits",
  "more than 8 commits",
];
const FILE_BUCKETS = [
  "1-5 files",
  "6-20 files",
  "21-100 files",
  "more than 100 files",
  "files not recorded",
];

function bucketsOf(
  entries: readonly ReviewAgainstSize[],
  order: readonly string[],
  bucketOf: (entry: ReviewAgainstSize) => string,
): readonly SizeBucket[] {
  return order.flatMap((bucket) => {
    const members = entries.filter((entry) => bucketOf(entry) === bucket);
    if (members.length === 0) return [];
    return [
      {
        bucket,
        results: members.length,
        medianSeconds: median(
          members.flatMap((entry) => (entry.reviewSeconds === null ? [] : [entry.reviewSeconds])),
        ),
      },
    ];
  });
}

function testsAggregateOf(
  demands: readonly DemandInput[],
  vocabulary: Vocabulary,
): DesignTestAggregate["tests"] {
  const targets = demands.flatMap((demand) => demand.designTest.testTargets);
  const attempts = targets.flatMap((target) => target.attempts);
  const verdicts = seeded(vocabulary.verdicts);
  const failedSteps = seeded(vocabulary.classifications);
  const stepVerdicts = seeded(vocabulary.verdicts);
  for (const attempt of attempts) {
    addCount(verdicts, attempt.verdict);
    for (const [kind, count] of Object.entries(attempt.failedSteps)) {
      addCount(failedSteps, kind, count);
    }
  }
  for (const target of targets) {
    for (const [verdict, count] of Object.entries(target.stepVerdicts)) {
      addCount(stepVerdicts, verdict, count);
    }
  }
  const firstResults = demands.map((demand) => demand.designTest.testFirstResult);
  const sum = (pick: (entry: FirstResultCounts) => number) =>
    firstResults.reduce((total, entry) => total + pick(entry), 0);
  return {
    demands: demands.filter((demand) => demand.designTest.testTargets.length > 0).length,
    targets: targets.length,
    retests: targets.filter((target) => target.retest).length,
    contractsReplacedPerDemand: histogram(
      demands
        .filter((demand) => demand.designTest.testTargets.length > 0)
        .map(
          (demand) =>
            demand.designTest.testTargets.filter((target) => target.contractReplacement).length,
        ),
    ),
    attempts: attempts.length,
    attemptsPerTarget: histogram(targets.map((target) => target.attempts.length)),
    verdicts,
    failedSteps,
    reruns: targets.reduce((total, target) => total + target.reruns, 0),
    stepsPerContract: histogram(targets.map((target) => target.steps)),
    stepVerdicts,
    landingToImport: distribution(targets.flatMap((target) => target.landingToImport)),
    importToDecision: distribution(targets.flatMap((target) => target.importToDecision)),
    firstResult: {
      targetsWithResult: sum((entry) => entry.targetsWithResult),
      acceptedOnFirstResult: sum((entry) => entry.acceptedOnFirstResult),
      decidedTargets: sum((entry) => entry.decidedTargets),
      firstDecisionAccept: sum((entry) => entry.firstDecisionAccept),
    },
  };
}

/** 全账本的 Test 半边与第 7 节的两项；词汇给出计数的键与次序（零也列出）。 */
export function designTestAggregateOf(
  demands: readonly DemandInput[],
  vocabulary: Vocabulary,
): DesignTestAggregate {
  const modes: Record<string, number> = {};
  for (const demand of demands) {
    if (demand.testing.mode !== null) addCount(modes, demand.testing.mode);
    else if (demand.testing.unreadable === null) addCount(modes, "not stated");
  }
  const withCriteria = demands.filter((demand) => demand.testing.criteria !== null);
  const unobserved = demands.flatMap((demand) => demand.designTest.commitsUnobserved);
  const reviews = demands.flatMap((demand) => demand.designTest.reviewAgainstSize);
  return {
    testing: {
      demands: demands.length,
      modes,
      // 读不出的是根权威没读出来的；权威读出来了而没有写测试模式的记作 `not stated`（在 modes 里）。
      unreadable: demands.filter(
        (demand) => demand.testing.mode === null && demand.testing.unreadable !== null,
      ).length,
    },
    criteria: {
      demands: withCriteria.length,
      criteria: withCriteria.reduce((total, demand) => total + (demand.testing.criteria ?? 0), 0),
      keyedChecks: withCriteria.reduce(
        (total, demand) => total + (demand.testing.keyedChecks ?? 0),
        0,
      ),
      demandsFullyKeyed: withCriteria.filter(
        (demand) =>
          (demand.testing.criteria ?? 0) > 0 &&
          demand.testing.keyedChecks === demand.testing.criteria,
      ).length,
    },
    tests: testsAggregateOf(demands, vocabulary),
    commitsUnobserved: {
      results: unobserved.length,
      demands: demands.filter((demand) => demand.designTest.commitsUnobserved.length > 0).length,
      reportedTotal: unobserved.reduce((total, entry) => total + entry.reported, 0),
      observedTotal: unobserved.reduce((total, entry) => total + entry.observed, 0),
      reported: histogram(unobserved.map((entry) => entry.reported)),
      aboveImportCap: unobserved.filter((entry) => entry.reported > COMMITS_RECORDED_AT_IMPORT)
        .length,
    },
    reviewAgainstSize: {
      results: reviews.length,
      withObservation: reviews.filter((entry) => entry.files !== null).length,
      byCommits: bucketsOf(reviews, COMMIT_BUCKETS, (entry) => commitBucket(entry.commits)),
      byFiles: bucketsOf(reviews, FILE_BUCKETS, (entry) => fileBucket(entry.files)),
    },
  };
}
