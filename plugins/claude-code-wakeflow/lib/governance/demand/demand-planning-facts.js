import { fail } from "../../kernel/error.js";
import { coverageCriterionLabels, coveredCriterionLabel, readDemandCoveragePackages, } from "./demand-acceptance-coverage.js";
/** 目标按规划的先后：已规划的包在完整审计里的次序。路由的前沿与归档页的编号读这同一份。 */
export function plannedTargetOrder(taskPackages) {
    return Object.freeze(taskPackages.map((taskPackage) => taskPackage.targetTaskId));
}
/** 一个实现目标的包：找不到、或找到的不是实现包时，拒绝与覆盖门相同。 */
function implementationPackageOf(target, taskPackages) {
    const taskPackage = taskPackages.find((candidate) => candidate.taskPackageId === target.taskPackageId);
    if (taskPackage === undefined || taskPackage.workType !== "implementation") {
        fail("precondition-failed", "coverage-task-package-missing", "$coverage");
    }
    return taskPackage;
}
/**
 * 纯推导。`criteria` 为 null 时（research）不算缺口；每个未被取代的实现目标都必须在 `taskPackages` 里找到它的包，
 * 锚点必须指向全集里的某一份需求包的验收标准一节——对不上的拒绝与覆盖门相同（`$coverage`）。
 */
function deriveDemandPlanningFacts(criteria, targetTasks, taskPackages) {
    const covered = new Set();
    const dependsOn = [];
    for (const target of targetTasks) {
        if (target.workType === "test" || target.phase === "superseded")
            continue;
        const taskPackage = implementationPackageOf(target, taskPackages);
        if (criteria !== null) {
            for (const { requirementRef } of taskPackage.acceptanceAnchors) {
                covered.add(coveredCriterionLabel(criteria, requirementRef));
            }
        }
        if (taskPackage.dependsOn !== undefined && taskPackage.dependsOn.length > 0) {
            dependsOn.push(Object.freeze({
                targetTaskId: target.targetTaskId,
                dependsOn: Object.freeze([...taskPackage.dependsOn]),
            }));
        }
    }
    const uncovered = criteria === null
        ? []
        : coverageCriterionLabels(criteria).filter((label) => !covered.has(label));
    return Object.freeze({
        uncovered: Object.freeze(uncovered),
        dependsOn: Object.freeze(dependsOn),
        plannedOrder: plannedTargetOrder(taskPackages),
    });
}
/** 读验收全集（research 不读）再推导；`taskPackages` 是调用方那一次完整审计出的已规划包。 */
export async function readDemandPlanningFacts(ledgerRoot, loaded, taskPackages, signal) {
    const criteria = loaded.identity.demandType === "research"
        ? null
        : await readDemandCoveragePackages(ledgerRoot, loaded, signal);
    return deriveDemandPlanningFacts(criteria, loaded.aggregate.state.targetTasks, taskPackages);
}
