import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import { fail } from "../../kernel/error.js";
import type { ImplementationTaskPackage, TaskPackage } from "../tasking/task-package.js";
import {
  type CoveragePackage,
  coverageCriterionLabels,
  coveredCriterionLabel,
  readDemandCoveragePackages,
} from "./demand-acceptance-coverage.js";
import type { LoadedDemandEventSourcingRootAuthority } from "./event-sourcing/demand-event-sourcing-root-authority.js";
import type { DemandTargetTaskState } from "./model/demand-aggregate-state-model.js";

/**
 * Wakeflow Governance / Demand：Controller 路由要的两件规划事实，全由已有的记录推出（1.4.12 批 N1，open-items K29）。
 *
 * - `uncovered`：冻结的验收全集（源需求加并入的 supplement 包，覆盖门同一读法）里，没有被任何未被取代的实现任务包
 *   锚到的条目。已接受的历史包照样算（与覆盖门同一口径）；被取代的包不算。真实环境验证的需求也按实现包算（裁决
 *   3b）。research Demand 没有覆盖门，不读全集，为空。
 * - `dependsOn`：未被取代的实现目标各自的包声明的依赖；路由拿它认出还在等依赖的投递规划（依赖没接受或已被取代）。
 * - `plannedOrder`：目标按规划的先后（1.4.12 批 N2，裁决 3 第 e 条），即已规划事件在审计里的次序；路由按它排前沿，归档页
 *   给目标编号也读它（`plannedTargetOrder`）。
 *
 * 包从完整审计出的已规划事件来（评审快照同一次审计），不逐个目标扫事件流。这里不写任何东西，也不进任何持久化的
 * 摘要：路由不持久化，完成时的路线与它的摘要不读这里。
 */

export interface DemandPlanningDependency {
  readonly targetTaskId: WakeflowDurableId<"target-task">;
  readonly dependsOn: readonly WakeflowDurableId<"target-task">[];
}

export interface DemandPlanningFacts {
  readonly uncovered: readonly string[];
  readonly dependsOn: readonly Readonly<DemandPlanningDependency>[];
  readonly plannedOrder: readonly WakeflowDurableId<"target-task">[];
}

/** 目标按规划的先后：已规划的包在完整审计里的次序。路由的前沿与归档页的编号读这同一份。 */
export function plannedTargetOrder(
  taskPackages: readonly Readonly<{ readonly targetTaskId: WakeflowDurableId<"target-task"> }>[],
): readonly WakeflowDurableId<"target-task">[] {
  return Object.freeze(taskPackages.map((taskPackage) => taskPackage.targetTaskId));
}

/** 一个实现目标的包：找不到、或找到的不是实现包时，拒绝与覆盖门相同。 */
function implementationPackageOf(
  target: Readonly<DemandTargetTaskState>,
  taskPackages: readonly Readonly<TaskPackage>[],
): Readonly<ImplementationTaskPackage> {
  const taskPackage = taskPackages.find(
    (candidate) => candidate.taskPackageId === target.taskPackageId,
  );
  if (taskPackage === undefined || taskPackage.workType !== "implementation") {
    fail("precondition-failed", "coverage-task-package-missing", "$coverage");
  }
  return taskPackage;
}

/**
 * 纯推导。`criteria` 为 null 时（research）不算缺口；每个未被取代的实现目标都必须在 `taskPackages` 里找到它的包，
 * 锚点必须指向全集里的某一份需求包的验收标准一节——对不上的拒绝与覆盖门相同（`$coverage`）。
 */
function deriveDemandPlanningFacts(
  criteria: readonly CoveragePackage[] | null,
  targetTasks: readonly Readonly<DemandTargetTaskState>[],
  taskPackages: readonly Readonly<TaskPackage>[],
): Readonly<DemandPlanningFacts> {
  const covered = new Set<string>();
  const dependsOn: Readonly<DemandPlanningDependency>[] = [];
  for (const target of targetTasks) {
    if (target.workType === "test" || target.phase === "superseded") continue;
    const taskPackage = implementationPackageOf(target, taskPackages);
    if (criteria !== null) {
      for (const { requirementRef } of taskPackage.acceptanceAnchors) {
        covered.add(coveredCriterionLabel(criteria, requirementRef));
      }
    }
    if (taskPackage.dependsOn !== undefined && taskPackage.dependsOn.length > 0) {
      dependsOn.push(
        Object.freeze({
          targetTaskId: target.targetTaskId,
          dependsOn: Object.freeze([...taskPackage.dependsOn]),
        }),
      );
    }
  }
  const uncovered =
    criteria === null
      ? []
      : coverageCriterionLabels(criteria).filter((label) => !covered.has(label));
  return Object.freeze({
    uncovered: Object.freeze(uncovered),
    dependsOn: Object.freeze(dependsOn),
    plannedOrder: plannedTargetOrder(taskPackages),
  });
}

/** 读验收全集（research 不读）再推导；`taskPackages` 是调用方那一次完整审计出的已规划包。 */
export async function readDemandPlanningFacts(
  ledgerRoot: RootedDirectory,
  loaded: Readonly<LoadedDemandEventSourcingRootAuthority>,
  taskPackages: readonly Readonly<TaskPackage>[],
  signal?: AbortSignal,
): Promise<Readonly<DemandPlanningFacts>> {
  const criteria =
    loaded.identity.demandType === "research"
      ? null
      : await readDemandCoveragePackages(ledgerRoot, loaded, signal);
  return deriveDemandPlanningFacts(criteria, loaded.aggregate.state.targetTasks, taskPackages);
}
