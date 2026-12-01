import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import type { UtcInstant } from "../../foundation/time/utc-instant.js";
import {
  type ActiveProjectionDemandEvidence,
  type ActiveProjectionDemandFacts,
  type ActiveProjectionFacts,
  type ActiveProjectionProgressFacts,
  type ActiveProjectionTargetInspection,
  type ActiveProjectionUnmergedFacts,
  inspectActiveProjectionTargets,
  renderActiveProjectionFiles,
} from "../../workspace/active-projection/active-projection.js";
import { WakeflowError } from "../../kernel/error.js";
import { deriveNextProjection } from "../../kernel/next-projection.js";
import {
  currentTestTargetsOf,
  type DemandAggregateState,
} from "../../governance/demand/model/demand-aggregate-state-model.js";
import type { DemandResultReviewSnapshot } from "../../governance/demand/demand-result-review-snapshot.js";
import { openUserQuestionsOf } from "../../governance/observation/demand-user-questions.js";
import { repositoryBranchesComplete } from "./repository-pointer-observation.js";
import {
  issueReasonOf,
  type ObservedDemand,
  type ObservedDomain,
  type ObservedPod,
  type WorkspaceObservation,
} from "./workspace-observation.js";

/**
 * Wakeflow Application / Observation：把观察记录压成内核投影事实（gate-log §13.94 D5）。
 *
 * 事实只含标识、显示名与摘要，没有路径与句柄；活动投影与 status 的 `unmergedAccepted`
 * 都从这里取。分支是否合并只在 full 作用域里按仓库指针核对；projection 作用域全部列出。
 */

export interface AcceptedBranchFact extends ActiveProjectionUnmergedFacts {
  /** 评审决定的 decidedAt。 */
  readonly acceptedAt: UtcInstant;
  /** 是否按仓库指针核对过（分支仍在且未合并）；仓库未观察时为 false，条目保留。 */
  readonly repositoryObserved: boolean;
  /**
   * 事实来自活动 Demand，还是仍在配置里的 worktree pod 的已归档 Demand（§13.130）。归档的
   * 只在 full 作用域出现：投影读不到归档，页面与指纹因此不变。
   */
  readonly source: "active" | "archived";
}

/** 一个仓库的指针事实：当前 HEAD 解析到的提交与每个分支的尖端。 */
export interface RepositoryBranchTips {
  readonly head: string | null;
  /** HEAD 所在分支；分离头为 null。 */
  readonly branch: string | null;
  readonly tips: ReadonlyMap<string, string>;
  /** 分支清单是否读全；为 false 时 `tips` 里的缺席不等于"分支已不在仓库里"。 */
  readonly branchesComplete: boolean;
}

/** 测试进度只数当前测试代际：续接前留下的 test 目标是上一轮的历史。 */
function progressOf(state: Readonly<DemandAggregateState>): ActiveProjectionProgressFacts {
  const targets = state.targetTasks;
  const implementation = targets.filter(
    (target) => target.workType !== "test" && target.phase !== "superseded",
  );
  const tests = currentTestTargetsOf(state);
  return Object.freeze({
    implementationTargets: implementation.length,
    implementationAccepted: implementation.filter((target) => target.phase === "accepted").length,
    deliveriesInFlight: targets.filter(
      (target) =>
        target.phase.includes("delivery-prepared") || target.phase.includes("host-effect-"),
    ).length,
    resultsAwaitingReview: targets.filter((target) => target.phase.endsWith("result-reported"))
      .length,
    testTargets: tests.length,
    testAccepted: tests.filter((target) => target.phase === "test-accepted").length,
  });
}

/** 尖端等于仓库当前所在分支的尖端才算已合并；正检出在该分支上或分离头时无法判定，保留。 */
function mergedIntoCurrentBranch(
  repository: Readonly<RepositoryBranchTips>,
  branch: string,
  tip: string,
): boolean {
  return repository.branch !== null && repository.branch !== branch && tip === repository.head;
}

/**
 * 仓库已观察时该条目是否已经了结。分支清单读不全就什么都不能断定：缺席不等于删除，而在场的
 * 尖端也可能是 `packed-refs` 里的过期备份（松散引用才是权威，而它正是读不出的那一个），拿它
 * 判"已合并"会把未合并的分支悄悄删掉。读全之后，分支不在即已删除，分支还在就看尖端是否等于
 * 当前分支尖端。
 */
function resolvedAway(
  repository: Readonly<RepositoryBranchTips>,
  branch: string,
  tip: string | undefined,
): boolean {
  if (!repository.branchesComplete) return false;
  if (tip === undefined) return true;
  return mergedIntoCurrentBranch(repository, branch, tip);
}

/**
 * 已接受实现结果里带分支与提交、且分支仍未合并的条目（§13.94 D2）：分支引用仍在仓库，且尖端
 * 不等于仓库当前所在分支的尖端。没有对象图不能判祖先，"尖端等于当前分支尖端"是唯一可用的已合并
 * 判定；分支已删除即不再列出。仓库未观察、或分支清单读不全时都无法核对，条目保留且
 * `repositoryObserved` 为 false——读不出引用绝不能让未合并的分支悄悄消失。
 */
function acceptedBranchFacts(
  demandId: string,
  snapshot: Readonly<DemandResultReviewSnapshot>,
  repositories: ReadonlyMap<string, Readonly<RepositoryBranchTips>> | null,
  source: AcceptedBranchFact["source"],
): readonly Readonly<AcceptedBranchFact>[] {
  const facts: Readonly<AcceptedBranchFact>[] = [];
  for (const target of snapshot.targets) {
    if (target.status !== "review-decided" || target.phase !== "accepted") continue;
    const report = target.targetResult.report;
    if (report.kind !== "WakeflowImplementationTargetResultReport") continue;
    const change = report.repositoryChange;
    const commit = change.commits.at(-1);
    if (change.branch === null || commit === undefined) continue;
    const repository = repositories?.get(change.repositoryId);
    const tip = repository?.tips.get(change.branch);
    if (repository !== undefined && resolvedAway(repository, change.branch, tip)) continue;
    facts.push(
      Object.freeze({
        demandId,
        targetTaskId: target.targetTaskId,
        repositoryId: change.repositoryId,
        branch: change.branch,
        commit: commit.value,
        acceptedAt: target.reviewDecision.decidedAt,
        // 核对过 = 分支清单读全了，并且在里面真的看见了这个分支尖端。
        repositoryObserved: repository?.branchesComplete === true && tip !== undefined,
        source,
      }),
    );
  }
  return Object.freeze(facts);
}

function repositoryBranchTips(
  observation: Readonly<WorkspaceObservation>,
): ReadonlyMap<string, Readonly<RepositoryBranchTips>> | null {
  if (observation.repositories.status !== "observed" || observation.repositories.value === null) {
    return null;
  }
  const map = new Map<string, Readonly<RepositoryBranchTips>>();
  for (const repository of observation.repositories.value) {
    if (repository.status !== "observed") continue;
    map.set(
      repository.repositoryId,
      Object.freeze({
        head: repository.head,
        branch: repository.branch,
        tips: new Map(repository.branches.map((branch) => [branch.name, branch.tip] as const)),
        branchesComplete: repositoryBranchesComplete(repository),
      }),
    );
  }
  return map;
}

/**
 * 未合并的已接受分支：status 的 `unmergedAccepted` 与投影的同名段都取这一份。活动 Demand 之外，
 * full 作用域还带仍在配置里的 worktree pod 的已归档 Demand（§13.130）；投影作用域的归档域是
 * unavailable，所以投影只有活动的那部分。
 */
export function unmergedAcceptedFacts(
  observation: Readonly<WorkspaceObservation>,
): readonly Readonly<AcceptedBranchFact>[] {
  const repositories = repositoryBranchTips(observation);
  const active = (observation.demands.value ?? []).flatMap((demand) =>
    demand.reviewSnapshot === null
      ? []
      : [...acceptedBranchFacts(demand.demandId, demand.reviewSnapshot, repositories, "active")],
  );
  // 同一 Demand 既活动又有归档（续做后重开）时只取活动的一份；不依赖看板状态（gate-log §13.130）。
  const activeIds = new Set<string>(
    (observation.demands.value ?? []).map((demand) => demand.demandId),
  );
  const archived = (observation.archives.value?.demands ?? []).flatMap((demand) =>
    activeIds.has(demand.demandId)
      ? []
      : [...acceptedBranchFacts(demand.demandId, demand.reviewSnapshot, repositories, "archived")],
  );
  return Object.freeze([...active, ...archived]);
}

function demandFacts(
  demand: Readonly<ObservedDemand>,
  podName: string,
  windowTitles: ReadonlyMap<string, string>,
): Readonly<ActiveProjectionDemandFacts> | null {
  if (demand.loaded === null || demand.route === null || demand.reviewSnapshot === null)
    return null;
  const state = demand.loaded.aggregate.state;
  const next = deriveNextProjection(demand.route);
  return Object.freeze({
    demandId: demand.demandId,
    title: demand.loaded.identity.title,
    demandType: demand.loaded.identity.demandType,
    podId: demand.loaded.identity.podId,
    podName,
    lifecycle: state.lifecycle,
    streamRevision: demand.loaded.aggregate.streamRevision,
    stateDigest: demand.loaded.aggregate.stateDigest,
    reviewSnapshotDigest: demand.reviewSnapshot.snapshotDigest,
    route: Object.freeze({
      disposition: demand.route.disposition,
      frontier: next.frontier,
      owner: next.owner,
      suggestedTool: next.suggestedTool,
      blockers: next.blockers,
    }),
    progress: progressOf(state),
    targets: Object.freeze(
      state.targetTasks.map((target) =>
        Object.freeze({
          targetTaskId: target.targetTaskId,
          workType: target.workType === "test" ? ("test" as const) : ("implementation" as const),
          phase: target.phase,
          repositoryId: target.workType === "test" ? null : target.repositoryId,
          windowId: target.windowId,
          windowTitle: windowTitles.get(target.windowId) ?? null,
        }),
      ),
    ),
    lastEventId: demand.reviewSnapshot.eventStream.lastEventId,
    awaitingDecision: state.awaitingDecision?.issue ?? null,
    // 搁置着等使用者回答的问题：读内存里已有的评审快照，status 每次读都重排投影，所以这里不读盘。
    parkedQuestions: openUserQuestionsOf(demand.reviewSnapshot),
    evidenceCount: state.managedEvidence?.length ?? 0,
    goal: demand.loaded.identity.goal,
    completionDefinition: demand.loaded.identity.completionDefinition,
    requirementId: demand.loaded.identity.source.requirementId,
    testingDecision: Object.freeze({
      mode: demand.loaded.authority.testingDecision.mode,
      summary: demand.loaded.authority.testingDecision.summary,
    }),
  });
}

/**
 * pod 的"本地运行时"部分：由绑定派生的 `state`，以及检出目录此刻在不在磁盘上。两者都不受
 * 任何 Wakeflow 变更控制——工作区外的一次 `git worktree remove` 就能改变 `checkoutPresent`，
 * 而它不触发刷新，进了指纹就让投影永久 stale（§13.96 对 `overall` 与看板计数的同一裁决）。
 * 投影只认回执本身是否存在；live 的检出状态由全作用域的 `wakeflow_status` 报告。
 */
function projectionScopePods(
  observed: ObservedDomain<readonly Readonly<ObservedPod>[]>,
): ObservedDomain<readonly Readonly<ObservedPod>[]> {
  const pods = observed.value;
  if (pods === null) return observed;
  return Object.freeze({
    ...observed,
    value: Object.freeze(
      pods.map((pod) =>
        Object.freeze({
          ...pod,
          state: null,
          receipts: Object.freeze(
            pod.receipts.map((entry) => Object.freeze({ ...entry, checkoutPresent: true })),
          ),
        }),
      ),
    ),
  });
}

/**
 * 投影事实只从 projection 作用域的域派生：变更之后的刷新只读这些域，而 status 与 verify 用
 * full 作用域观察；两边必须算出同一份指纹，否则每次 status 都会把投影判成 stale。宿主域
 * （绑定、hook 通道、资产、仓库指针）与 pod 的本地运行时部分是"本地运行时"，指纹有意忽略
 * （§13.94 D5）。
 */
function projectionScopeOf(
  observation: Readonly<WorkspaceObservation>,
): Readonly<WorkspaceObservation> {
  const pods = projectionScopePods(observation.pods);
  const notInScope = Object.freeze({
    status: "unavailable" as const,
    issue: "scope:projection",
    value: null,
  });
  // 归档域（§13.130）只属于 full 作用域：投影作用域的观察本来就不读它，这里也把它拿掉。
  if (observation.scope === "projection") {
    return Object.freeze({ ...observation, pods, archives: notInScope });
  }
  return Object.freeze({
    ...observation,
    scope: "projection" as const,
    bindings: Object.freeze([]),
    hooks: Object.freeze([]),
    assets: Object.freeze([]),
    repositories: notInScope,
    archives: notInScope,
    pods,
  });
}

/**
 * 退休证据：demands 域本身观察到、且其中每个 Demand 都读得出，这一轮才算把活动 Demand
 * 看全。事实里的 `demands` 已经丢掉了读不出的 Demand，不能当活动集合用（读失败会让在用的
 * 页面看起来"不活动"）。
 */
function demandEvidenceOf(
  observation: Readonly<WorkspaceObservation>,
): Readonly<ActiveProjectionDemandEvidence> {
  const demands = observation.demands.value;
  return Object.freeze({
    observed:
      observation.demands.status === "observed" &&
      demands !== null &&
      demands.every((demand) => demand.status === "observed"),
    activeDemandIds: Object.freeze((demands ?? []).map((demand) => demand.demandId).sort()),
  });
}

/** 从观察记录建立投影事实；读不出的 Demand 不进投影（status 单独报告它）。 */
export function buildActiveProjectionFacts(
  input: Readonly<WorkspaceObservation>,
): Readonly<ActiveProjectionFacts> {
  const observation = projectionScopeOf(input);
  const model = observation.snapshot.model;
  const repositoryNames = new Map<string, string>();
  for (const repository of model.topology.repositories) {
    repositoryNames.set(repository.repositoryId, repository.displayName);
  }
  const podNames = new Map<string, string>();
  for (const pod of model.pods) podNames.set(pod.podId, pod.name);
  // 窗口的显示名来自配置：两种传输下都是使用者看得到的名字，不依赖绑定（投影作用域看不到绑定）。
  const windowTitles = new Map<string, string>();
  for (const window of model.topology.windows) {
    windowTitles.set(window.windowId, window.displayName);
  }
  const pods = observation.pods.value ?? [];
  const evidence = demandEvidenceOf(observation);
  return Object.freeze({
    language: model.presentation.language,
    program: Object.freeze({
      programId: model.program.programId,
      displayName: model.program.displayName,
    }),
    configDigest: observation.configDigest,
    pods: Object.freeze(
      model.pods.map((pod) => {
        const observed = pods.find((entry) => entry.pod.podId === pod.podId);
        return Object.freeze({
          podId: pod.podId,
          name: pod.name,
          placement: pod.placement,
          lifecycle: pod.lifecycle,
          activeDemandId: observed?.activeDemandId ?? null,
          worktrees: Object.freeze(
            pod.worktrees.map((worktree) => {
              const receipt = observed?.receipts.find(
                (entry) => entry.receipt.repositoryId === worktree.repositoryId,
              );
              return Object.freeze({
                repositoryId: worktree.repositoryId,
                repositoryName: repositoryNames.get(worktree.repositoryId) ?? worktree.repositoryId,
                // 检出目录此刻在不在已由 projectionScopeOf 归一化掉：这里只看回执有没有。
                receipt: receipt === undefined ? ("absent" as const) : ("present" as const),
              });
            }),
          ),
        });
      }),
    ),
    unmergedAccepted: Object.freeze(
      unmergedAcceptedFacts(observation).map((fact) =>
        Object.freeze({
          demandId: fact.demandId,
          targetTaskId: fact.targetTaskId,
          repositoryId: fact.repositoryId,
          branch: fact.branch,
          commit: fact.commit,
        }),
      ),
    ),
    demands: Object.freeze(
      (observation.demands.value ?? [])
        .map((demand) =>
          demandFacts(
            demand,
            podNames.get(demand.loaded?.identity.podId ?? "") ?? "?",
            windowTitles,
          ),
        )
        .filter((facts): facts is Readonly<ActiveProjectionDemandFacts> => facts !== null)
        .sort((left, right) => left.demandId.localeCompare(right.demandId)),
    ),
    // 读不出的 Demand 不进列表，但页面必须说出"可能缺项"，不能看起来像 idle（§13.129）。
    demandCoverage: evidence.observed ? ("complete" as const) : ("incomplete" as const),
    activeDemands: evidence,
  });
}

/**
 * 投影目标的分类：按同一份观察渲染目标文件，再零写检查磁盘。读不出只让该域 unavailable，
 * 中止照常上抛。放在这里而不是观察模块，是为了让"观察 → 事实 → 目标"保持单向依赖。
 */
export async function observeProjectionTargets(
  root: RootedDirectory,
  observation: Readonly<WorkspaceObservation>,
  signal: AbortSignal | undefined,
): Promise<ObservedDomain<readonly Readonly<ActiveProjectionTargetInspection>[]>> {
  try {
    const files = renderActiveProjectionFiles(buildActiveProjectionFacts(observation));
    const targets = await inspectActiveProjectionTargets(
      root,
      files,
      signal === undefined ? {} : { signal },
    );
    return Object.freeze({ status: "observed" as const, issue: null, value: targets });
  } catch (error: unknown) {
    if (!(error instanceof WakeflowError)) throw error;
    return Object.freeze({
      status: "unavailable" as const,
      issue: `projection:${issueReasonOf(error) ?? error.reason}`,
      value: null,
    });
  }
}
