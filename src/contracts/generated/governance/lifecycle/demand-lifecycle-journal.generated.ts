/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/governance/lifecycle/demand-lifecycle-journal.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../../foundation/schema/runtime-json-schema.js";

export type DemandId = WakeflowBrandPrefixedUuidV4<"demand">
/**
 * Wakeflow portable records 使用的完整 lowercase SHA-256 digest 文本；算法前缀和 256-bit hexadecimal payload 都属于词法合同。
 */
export type WakeflowSha256DigestText = WakeflowBrandSha256Digest
export type DemandEventId = WakeflowBrandPrefixedUuidV4<"demand-event">
export type DemandEventCommitId = WakeflowBrandPrefixedUuidV4<"demand-event-commit">
export type RequirementId = WakeflowBrandPrefixedUuidV4<"requirement">
/**
 * Wakeflow 持久协议使用的根内逻辑资源路径：以正斜杠分段、非空、相对且已经处于唯一结构形式。
 */
export type WakeflowPortableResourcePathText = string
export type WindowId = WakeflowBrandPrefixedUuidV4<"window">

/**
 * 完成、取消与续接一个 Demand 的步骤日志（.wakeflow-active/current/lifecycle/<demandId>.json）：在第一步之前写下已接受的计划，recover 按它向前重放，事务收尾时删除。
 */
export interface WakeflowDemandLifecycleJournal {
kind: "WakeflowDemandLifecycleJournal"
schemaVersion: 1
plan: (TerminalPlan | ContinuePlan)
planDigest: WakeflowSha256DigestText
verify: (null | VerifyReport)
}
/**
 * 完成或取消的计划：终态事件、归档包、需求包的终态与（取消时）工作声明的释放都按它做。
 */
export interface TerminalPlan {
action: ("complete" | "cancel")
demandId: DemandId
expectedStreamRevision: number
expectedStateDigest: WakeflowSha256DigestText
eventId: DemandEventId
commitId: DemandEventCommitId
/**
 * 取消的理由；完成时为 null。
 */
reason: (null | string)
/**
 * 完成的依据，只在接受后路由已到 completion-preflight 时存在；取消时为 null。
 */
completion: (null | {
routeDigest: WakeflowSha256DigestText
reviewSnapshotDigest: WakeflowSha256DigestText
testingMode: ("controller-only" | "real-environment" | "not-applicable")
})
package: PlannedTerminalPackage
/**
 * 并入本 Demand 的 supplement 包，与 package 一起结算；没有并入过时不写这一项。
 */
supplements?: PlannedTerminalPackage[]
verify: {
observationDigest: WakeflowSha256DigestText
}
archive: {
archiveRef: WakeflowPortableResourcePathText
sourcePayloadTreeDigest: WakeflowSha256DigestText
}
/**
 * 本 Demand 曾派工的窗口；取消时逐个释放它在这些窗口上的工作声明。
 */
windowIds: WindowId[]
configDigest: WakeflowSha256DigestText
}
/**
 * 完成或取消计划里的一个需求包：再加上计划时认领状态的修订号，归档清单记它。
 */
export interface PlannedTerminalPackage {
requirementId: RequirementId
expectedClaimStateDigest: WakeflowSha256DigestText
claimStateRevision: number
recordRef: WakeflowPortableResourcePathText
recordDigest: WakeflowSha256DigestText
}
/**
 * 续接的计划：从归档放回活动根、追加续接事件、把需求包认领回本 Demand。supplement 是 requirement-supplement 续接这一次并入的包，别的谱系没有这一项。
 */
export interface ContinuePlan {
action: "continue"
demandId: DemandId
archiveRef: WakeflowPortableResourcePathText
archiveManifestDigest: WakeflowSha256DigestText
payloadTreeDigest: WakeflowSha256DigestText
/**
 * 归档里终态事件的流修订号。
 */
expectedStreamRevision: number
eventId: DemandEventId
commitId: DemandEventCommitId
continuation: {
kind: ("optimization" | "requirement-supplement" | "verified-bug")
summary: string
}
package: PlannedPackage
supplement?: PlannedPackage
/**
 * 归档清单里此前并入的 supplement 包，与源需求包一起认领回来；没有时不写这一项。
 */
attached?: PlannedPackage[]
configDigest: WakeflowSha256DigestText
}
/**
 * 计划里的一个需求包：看板认领状态的 CAS 预期与 Ledger 记录的谱系。
 */
export interface PlannedPackage {
requirementId: RequirementId
expectedClaimStateDigest: WakeflowSha256DigestText
recordRef: WakeflowPortableResourcePathText
recordDigest: WakeflowSha256DigestText
}
/**
 * 计划时 verify 门的报告；完成或取消把它封进归档包。
 */
export interface VerifyReport {
kind: "WakeflowDemandVerifyReport"
schemaVersion: 1
demandId: DemandId
gates: VerifyGate[]
observationDigest: WakeflowSha256DigestText
}
export interface VerifyGate {
gate: string
status: ("pass" | "fail" | "unavailable")
detail: (null | string)
}

/** 递归冻结生成的 Schema，阻止校验器首次使用前发生嵌套漂移。 */
function freezeGeneratedSchema<Value>(value: Value): Readonly<Value> {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeGeneratedSchema(child);
    Object.freeze(value);
  }
  return value;
}

/** 从 JSON 文本恢复 Schema，保留 `__proto__` 等普通 JSON 自有键。 */
function restoreGeneratedSchema(
  serialized: string,
): Readonly<Record<string, unknown>> {
  const value: unknown = JSON.parse(serialized);
  if (value === null || Array.isArray(value) || typeof value !== "object") {
    throw new TypeError("Generated Schema must be an object.");
  }
  return freezeGeneratedSchema(value as Record<string, unknown>);
}

/** Ajv 严格校验器使用的 Schema 派生运行时权威，与同一 Schema 生成的值类型成对；不得手工修改。 */
export const WAKEFLOW_DEMAND_LIFECYCLE_JOURNAL_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:governance:lifecycle:demand-lifecycle-journal:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_DEMAND_LIFECYCLE_JOURNAL_SCHEMA\",\"title\":\"WakeflowDemandLifecycleJournal\",\"description\":\"完成、取消与续接一个 Demand 的步骤日志（.wakeflow-active/current/lifecycle/<demandId>.json）：在第一步之前写下已接受的计划，recover 按它向前重放，事务收尾时删除。\",\"$comment\":\"1.4.4 的写者与今天的写者逐字段相同，这份 Schema 描述的正是它们写下的形状，只加写者保证了的约束：项数、去重与计划内部的跨字段条件（例如完成时 completion 不为 null）写者没有单独保证，这里不加，否则一份中断在半路的旧日志会被拒收。各成员之间的关系由读取者核对（capabilities/demand/lifecycle-journal）：计划属于文件名里的那个 Demand，planDigest 是计划的规范 JSON 摘要，verify 属于这份计划（完成或取消带着计划时的报告，同一个 Demand、同一个观测摘要；续接是 null）。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"plan\",\"planDigest\",\"verify\"],\"properties\":{\"kind\":{\"const\":\"WakeflowDemandLifecycleJournal\"},\"schemaVersion\":{\"const\":1},\"plan\":{\"oneOf\":[{\"$ref\":\"#/$defs/terminalPlan\"},{\"$ref\":\"#/$defs/continuePlan\"}]},\"planDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"verify\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/verifyReport\"}]}},\"$defs\":{\"terminalPlan\":{\"description\":\"完成或取消的计划：终态事件、归档包、需求包的终态与（取消时）工作声明的释放都按它做。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"action\",\"demandId\",\"expectedStreamRevision\",\"expectedStateDigest\",\"eventId\",\"commitId\",\"reason\",\"completion\",\"package\",\"verify\",\"archive\",\"windowIds\",\"configDigest\"],\"properties\":{\"action\":{\"enum\":[\"complete\",\"cancel\"]},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"expectedStreamRevision\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740990},\"expectedStateDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"eventId\":{\"$ref\":\"#/$defs/demandEventId\"},\"commitId\":{\"$ref\":\"#/$defs/demandEventCommitId\"},\"reason\":{\"description\":\"取消的理由；完成时为 null。\",\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":8192,\"pattern\":\"^(?!\\\\s)[\\\\s\\\\S]*\\\\S$\"}]},\"completion\":{\"description\":\"完成的依据，只在接受后路由已到 completion-preflight 时存在；取消时为 null。\",\"oneOf\":[{\"type\":\"null\"},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"routeDigest\",\"reviewSnapshotDigest\",\"testingMode\"],\"properties\":{\"routeDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"reviewSnapshotDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"testingMode\":{\"enum\":[\"controller-only\",\"real-environment\",\"not-applicable\"]}}}]},\"package\":{\"$ref\":\"#/$defs/plannedTerminalPackage\"},\"supplements\":{\"description\":\"并入本 Demand 的 supplement 包，与 package 一起结算；没有并入过时不写这一项。\",\"type\":\"array\",\"items\":{\"$ref\":\"#/$defs/plannedTerminalPackage\"}},\"verify\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"observationDigest\"],\"properties\":{\"observationDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}},\"archive\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"archiveRef\",\"sourcePayloadTreeDigest\"],\"properties\":{\"archiveRef\":{\"$ref\":\"urn:wakeflow:foundation:filesystem:portable-resource-path:v1\"},\"sourcePayloadTreeDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}},\"windowIds\":{\"description\":\"本 Demand 曾派工的窗口；取消时逐个释放它在这些窗口上的工作声明。\",\"type\":\"array\",\"items\":{\"$ref\":\"#/$defs/windowId\"}},\"configDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}},\"continuePlan\":{\"description\":\"续接的计划：从归档放回活动根、追加续接事件、把需求包认领回本 Demand。supplement 是 requirement-supplement 续接这一次并入的包，别的谱系没有这一项。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"action\",\"demandId\",\"archiveRef\",\"archiveManifestDigest\",\"payloadTreeDigest\",\"expectedStreamRevision\",\"eventId\",\"commitId\",\"continuation\",\"package\",\"configDigest\"],\"properties\":{\"action\":{\"const\":\"continue\"},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"archiveRef\":{\"$ref\":\"urn:wakeflow:foundation:filesystem:portable-resource-path:v1\"},\"archiveManifestDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"payloadTreeDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"expectedStreamRevision\":{\"description\":\"归档里终态事件的流修订号。\",\"type\":\"integer\",\"minimum\":2,\"maximum\":9007199254740990},\"eventId\":{\"$ref\":\"#/$defs/demandEventId\"},\"commitId\":{\"$ref\":\"#/$defs/demandEventCommitId\"},\"continuation\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"summary\"],\"properties\":{\"kind\":{\"enum\":[\"optimization\",\"requirement-supplement\",\"verified-bug\"]},\"summary\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":4096,\"pattern\":\"^(?!\\\\s)[\\\\s\\\\S]*\\\\S$\"}}},\"package\":{\"$ref\":\"#/$defs/plannedPackage\"},\"supplement\":{\"$ref\":\"#/$defs/plannedPackage\"},\"attached\":{\"description\":\"归档清单里此前并入的 supplement 包，与源需求包一起认领回来；没有时不写这一项。\",\"type\":\"array\",\"items\":{\"$ref\":\"#/$defs/plannedPackage\"}},\"configDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}},\"plannedPackage\":{\"description\":\"计划里的一个需求包：看板认领状态的 CAS 预期与 Ledger 记录的谱系。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"requirementId\",\"expectedClaimStateDigest\",\"recordRef\",\"recordDigest\"],\"properties\":{\"requirementId\":{\"$ref\":\"#/$defs/requirementId\"},\"expectedClaimStateDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"recordRef\":{\"$ref\":\"urn:wakeflow:foundation:filesystem:portable-resource-path:v1\"},\"recordDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}},\"plannedTerminalPackage\":{\"description\":\"完成或取消计划里的一个需求包：再加上计划时认领状态的修订号，归档清单记它。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"requirementId\",\"expectedClaimStateDigest\",\"claimStateRevision\",\"recordRef\",\"recordDigest\"],\"properties\":{\"requirementId\":{\"$ref\":\"#/$defs/requirementId\"},\"expectedClaimStateDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"claimStateRevision\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991},\"recordRef\":{\"$ref\":\"urn:wakeflow:foundation:filesystem:portable-resource-path:v1\"},\"recordDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}},\"verifyReport\":{\"description\":\"计划时 verify 门的报告；完成或取消把它封进归档包。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"demandId\",\"gates\",\"observationDigest\"],\"properties\":{\"kind\":{\"const\":\"WakeflowDemandVerifyReport\"},\"schemaVersion\":{\"const\":1},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"gates\":{\"type\":\"array\",\"items\":{\"$ref\":\"#/$defs/verifyGate\"}},\"observationDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}},\"verifyGate\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"gate\",\"status\",\"detail\"],\"properties\":{\"gate\":{\"type\":\"string\",\"minLength\":1},\"status\":{\"enum\":[\"pass\",\"fail\",\"unavailable\"]},\"detail\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\"}]}}},\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"requirementId\":{\"type\":\"string\",\"pattern\":\"^requirement_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"demandEventId\":{\"type\":\"string\",\"pattern\":\"^demand-event_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"demandEventCommitId\":{\"type\":\"string\",\"pattern\":\"^demand-event-commit_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"windowId\":{\"type\":\"string\",\"pattern\":\"^window_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}}}") as RuntimeJsonSchema<WakeflowDemandLifecycleJournal>;
