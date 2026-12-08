import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import { errorReasonOf } from "../../foundation/error/module-error.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import { readStrictTextFile } from "../../foundation/filesystem/strict-text-file.js";
import { OperationAbortedError } from "../../foundation/node/abort-signal.js";
import { parseByteCount } from "../../foundation/numeric/byte-count.js";
import { fail } from "../../kernel/error.js";
import {
  type AcceptanceCriterion,
  acceptanceCriterionLabel,
  type ControllerDecisionItem,
  parseAcceptanceCriteria,
  parseControllerDecisionItems,
} from "../ledger/requirement-acceptance.js";
import { ledgerAuthorityMemberRef } from "../ledger/ledger-authority-paths.js";
import { LedgerAuthorityStore } from "../ledger/ledger-authority-store.js";
import { DemandEventSourcingRepository } from "./event-sourcing/demand-event-sourcing-repository.js";
import type { LoadedDemandEventSourcingRootAuthority } from "./event-sourcing/demand-event-sourcing-root-authority.js";
import { currentTargetsOf } from "./model/demand-aggregate-state-model.js";

const MAXIMUM_BYTES = parseByteCount(4 * 1024 * 1024);

/** 验收全集里的一份需求包：它的验收条目与认它的记录摘要。 */
export interface CoveragePackage {
  /** 源需求为 null，并入的 supplement 包为它的 requirementId。 */
  readonly requirementId: string | null;
  readonly recordDigest: string;
  readonly itemIds: readonly string[];
}

type RequirementLineage = Readonly<{
  readonly requirementId: WakeflowDurableId<"requirement">;
  readonly recordDigest: string;
}>;

/**
 * 一份需求包记录里 requirement 文档的已核对正文：记录摘要与成员摘要都要和谱系对上。对不上的三种拒绝
 * 指到 `errorPath`——覆盖门是 `$coverage`，评审决定核对 `delegatedItems` 时是请求里的那个成员。
 */
async function readVerifiedRequirementText(
  store: LedgerAuthorityStore,
  ledgerRoot: RootedDirectory,
  lineage: RequirementLineage,
  errorPath: string,
  options: { readonly signal?: AbortSignal },
): Promise<Readonly<{ readonly recordDigest: string; readonly text: string }>> {
  const record = await store.loadRequirement(lineage.requirementId, options);
  if (record.recordDigest !== lineage.recordDigest)
    fail("precondition-failed", "requirement-record-drift", errorPath);
  const document = record.documents.find((entry) => entry.role === "requirement");
  if (document === undefined) fail("precondition-failed", "requirement-member-missing", errorPath);
  const text = await readStrictTextFile(
    ledgerRoot,
    ledgerAuthorityMemberRef(record.record, document.path),
    { maximumBytes: MAXIMUM_BYTES, ...options },
  );
  if (text.digest !== document.digest)
    fail("precondition-failed", "requirement-member-drift", errorPath);
  return Object.freeze({ recordDigest: record.recordDigest, text: text.text });
}

/** 一份需求包记录的验收条目。 */
async function coveragePackage(
  store: LedgerAuthorityStore,
  ledgerRoot: RootedDirectory,
  lineage: RequirementLineage,
  requirementId: string | null,
  options: { readonly signal?: AbortSignal },
): Promise<CoveragePackage> {
  const verified = await readVerifiedRequirementText(
    store,
    ledgerRoot,
    lineage,
    "$coverage",
    options,
  );
  return Object.freeze({
    requirementId,
    recordDigest: verified.recordDigest,
    itemIds: Object.freeze(parseAcceptanceCriteria(verified.text).map((entry) => entry.itemId)),
  });
}

/**
 * Demand 的源需求里交给 Controller 直接决定的事项（`cd-N`），从已核对的不可变需求正文读出（1.4.8）。
 * 只读源需求：并入的 supplement 包各自编号，一个字符串里放不下"哪个包的哪一条"（请求 Schema 里凡是带
 * UUID 的模式都必须恰好是 `<前缀>_<uuid>`），那是登记在案的缺口。需求没有这一节时一条都没有。
 */
export async function readDemandDelegatedItems(
  ledgerRoot: RootedDirectory,
  loaded: Readonly<LoadedDemandEventSourcingRootAuthority>,
  errorPath: string,
  signal?: AbortSignal,
): Promise<readonly ControllerDecisionItem[]> {
  const verified = await readVerifiedRequirementText(
    new LedgerAuthorityStore(ledgerRoot),
    ledgerRoot,
    loaded.identity.source,
    errorPath,
    signal === undefined ? {} : { signal },
  );
  return parseControllerDecisionItems(verified.text);
}

/** 一份需求包里可以引用的两类条目：验收条目（`ac-N`）与交给 Controller 直接决定的事项（`cd-N`）。 */
export interface RequirementPackageItems {
  readonly criteria: readonly AcceptanceCriterion[];
  readonly delegatedItems: readonly ControllerDecisionItem[];
}

/**
 * 一份需求包记录的两类条目，从已核对的不可变正文读出；读不出或摘要对不上（记录不在、成员缺失、漂移）时为
 * null，不拒绝——给只把条目原文印出来的读者（归档页）用，它有没有原文都照样成立。中止与没有原因的错误上抛。
 */
export async function readRequirementPackageItems(
  ledgerRoot: RootedDirectory,
  lineage: RequirementLineage,
  signal?: AbortSignal,
): Promise<Readonly<RequirementPackageItems> | null> {
  try {
    const verified = await readVerifiedRequirementText(
      new LedgerAuthorityStore(ledgerRoot),
      ledgerRoot,
      lineage,
      "$requirement",
      signal === undefined ? {} : { signal },
    );
    return Object.freeze({
      criteria: parseAcceptanceCriteria(verified.text),
      delegatedItems: parseControllerDecisionItems(verified.text),
    });
  } catch (error: unknown) {
    if (error instanceof OperationAbortedError || errorReasonOf(error) === null) throw error;
    return null;
  }
}

/** 任务包引用的那条验收项的标签：引用必须指向已核对的某个需求包的验收标准一节，否则是引用漂移。 */
export function coveredCriterionLabel(
  packages: readonly CoveragePackage[],
  requirementRef: Readonly<{
    readonly recordDigest: string;
    readonly sectionAnchor: string;
    readonly itemId: string;
  }>,
): string {
  const referenced = packages.find((entry) => entry.recordDigest === requirementRef.recordDigest);
  if (referenced === undefined || requirementRef.sectionAnchor !== "acceptance-criteria") {
    fail("precondition-failed", "coverage-reference-drift", "$coverage");
  }
  return acceptanceCriterionLabel(referenced.requirementId, requirementRef.itemId);
}

/**
 * Demand 的验收全集：源需求的条目加上历次 requirement-supplement 续接并入的 supplement 包的条目（Q7 裁决），按并入
 * 顺序，每份从已核对的不可变正文读出（漂移的三种拒绝指到 `$coverage`）。覆盖门与 Controller 路由的规划缺口读这一份。
 */
export async function readDemandCoveragePackages(
  ledgerRoot: RootedDirectory,
  loaded: Readonly<LoadedDemandEventSourcingRootAuthority>,
  signal?: AbortSignal,
): Promise<readonly CoveragePackage[]> {
  const options = signal === undefined ? {} : { signal };
  const store = new LedgerAuthorityStore(ledgerRoot);
  const packages = [
    await coveragePackage(store, ledgerRoot, loaded.identity.source, null, options),
  ];
  for (const supplement of loaded.aggregate.state.supplements ?? []) {
    packages.push(
      await coveragePackage(store, ledgerRoot, supplement, supplement.requirementId, options),
    );
  }
  return Object.freeze(packages);
}

/** 验收全集的标签，按需求包与条目的顺序：源需求的写作 `ac-N`，supplement 包的写作 `<requirementId>/ac-N`。 */
export function coverageCriterionLabels(packages: readonly CoveragePackage[]): readonly string[] {
  return Object.freeze(
    packages.flatMap((entry) =>
      entry.itemIds.map((itemId) => acceptanceCriterionLabel(entry.requirementId, itemId)),
    ),
  );
}

/**
 * 从不可变需求与已接受目标派生覆盖，不改变聚合或旧状态摘要。验收全集见 `readDemandCoveragePackages`；引用按记录
 * 摘要认包。
 */
export async function readDemandAcceptanceCoverage(
  demandRoot: RootedDirectory,
  ledgerRoot: RootedDirectory,
  loaded: Readonly<LoadedDemandEventSourcingRootAuthority>,
  signal?: AbortSignal,
) {
  const options = signal === undefined ? {} : { signal };
  const state = loaded.aggregate.state;
  const packages = await readDemandCoveragePackages(ledgerRoot, loaded, signal);
  const implemented = new Set<string>();
  const tested = new Set<string>();
  // 当前目标里已接受的（required-evidence 门读同一份当前目标，1.4.11 B7b）。
  const targets = currentTargetsOf(state).filter(
    (target) => target.phase === "accepted" || target.phase === "test-accepted",
  );
  const repository = new DemandEventSourcingRepository(demandRoot);
  for (const target of targets) {
    const planned = await repository.findTargetTaskPlannedEvent(target.taskPackageId, options);
    if (planned === null) fail("precondition-failed", "coverage-task-package-missing", "$coverage");
    const task = planned.event.data.taskPackage;
    const references = task.workType === "test" ? task.testContract.steps : task.acceptanceAnchors;
    const covered = task.workType === "test" ? tested : implemented;
    for (const { requirementRef } of references) {
      covered.add(coveredCriterionLabel(packages, requirementRef));
    }
  }
  const required =
    loaded.authority.testingDecision.mode === "real-environment" ? tested : implemented;
  const criteria = coverageCriterionLabels(packages);
  return Object.freeze({
    total: criteria.length,
    implementationCovered: Object.freeze(criteria.filter((label) => implemented.has(label))),
    testCovered: Object.freeze(criteria.filter((label) => tested.has(label))),
    uncovered: Object.freeze(criteria.filter((label) => !required.has(label))),
  });
}
