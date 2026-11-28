/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/entrypoints/wakeflow-board-inspection-result.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../foundation/schema/runtime-json-schema.js";

/**
 * wakeflow_inspect_board 的结果：列表带各状态计数与排序后的需求包，package 视图附记录头部、成员摘要与章节锚点。
 */
export type WakeflowBoardInspectionResultV1 = (ListResult | PackageResult)
export type RequirementId = WakeflowBrandPrefixedUuidV4<"requirement">
export type SingleLineText = string
export type DemandType = ("requirement" | "bug" | "supplement" | "research")
export type Priority = ("P0" | "P1" | "P2" | "P3")
export type Status = ("pending" | "parked" | "claimed" | "withdrawn" | "archived")
export type UtcInstant = string
export type Sha256Digest = WakeflowBrandSha256Digest
export type DemandId = WakeflowBrandPrefixedUuidV4<"demand">
export type Text = string
export type PortableResourcePath = string
export type WindowId = WakeflowBrandPrefixedUuidV4<"window">
export type Anchor = string

export interface ListResult {
kind: "WakeflowBoardList"
schemaVersion: 1
tool: "wakeflow_inspect_board"
view: "list"
counts: Counts
totalMatched: number
truncated: boolean
/**
 * @maxItems 256
 */
packages: BoardEntry[]
next: NextProjection
}
export interface Counts {
pending: number
parked: number
claimed: number
withdrawn: number
archived: number
}
export interface BoardEntry {
requirementId: RequirementId
title: SingleLineText
demandType: DemandType
priority: Priority
status: Status
publishedAt: UtcInstant
updatedAt: UtcInstant
revision: number
stateDigest: Sha256Digest
recordDigest: Sha256Digest
supersedes: (null | RequirementId)
/**
 * The requirement this supplement package adds to. Such a package is not claimed on its own: continue the Demand that completed that requirement with a requirement-supplement continuation naming this package. Absent on every other package.
 */
supplements?: WakeflowBrandPrefixedUuidV4<"requirement">
claim: (null | {
demandId: DemandId
})
parked: (null | {
trigger: Text
})
/**
 * Why and when a withdrawn package left the board: `superseded-by:<requirementId>` or the withdraw request's reason; null unless withdrawn.
 */
withdrawal: (null | {
reason: Text
withdrawnAt: UtcInstant
})
}
export interface NextProjection {
/**
 * Identifiers the suggested call needs, so the next step does not begin with another status read. Absent when no Demand route applies.
 */
subject?: {
demandId: WakeflowBrandPrefixedUuidV4<"demand">
streamRevision: number
targetTaskId?: WakeflowBrandPrefixedUuidV4<"target-task">
deliveryId?: WakeflowBrandPrefixedUuidV4<"target-delivery">
}
frontier: (null | string)
owner: ("controller" | "target" | "test" | "user" | "none")
suggestedTool: (null | string)
/**
 * @maxItems 64
 */
blockers: string[]
}
export interface PackageResult {
kind: "WakeflowBoardPackage"
schemaVersion: 1
tool: "wakeflow_inspect_board"
view: "package"
package: BoardEntry
record: RecordView
next: NextProjection
}
export interface RecordView {
recordRef: PortableResourcePath
originWindowId: WindowId
testingDecision: TestingDecision
taskPlanReview: ("controller" | "user")
confirmedAt: UtcInstant
/**
 * @maxItems 18
 */
documents: []|[{
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}]|[{
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}]|[{
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}]|[{
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}]|[{
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}]|[{
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}]|[{
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}]|[{
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}]|[{
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}]|[{
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}]|[{
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}]|[{
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}]|[{
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}]|[{
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}]|[{
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}]|[{
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}]|[{
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}]|[{
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}, {
role: ("requirement" | "landing" | "attachment")
path: PortableResourcePath
mediaType: string
digest: Sha256Digest
}]
/**
 * @maxItems 256
 */
sections: {
path: PortableResourcePath
anchor: Anchor
heading: SingleLineText
line: number
}[]
}
export interface TestingDecision {
mode: ("controller-only" | "real-environment" | "not-applicable")
summary: Text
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
export const WAKEFLOW_BOARD_INSPECTION_RESULT_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:entrypoints:board-inspection-result:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_BOARD_INSPECTION_RESULT_SCHEMA\",\"title\":\"WakeflowBoardInspectionResultV1\",\"description\":\"wakeflow_inspect_board 的结果：列表带各状态计数与排序后的需求包，package 视图附记录头部、成员摘要与章节锚点。\",\"type\":\"object\",\"oneOf\":[{\"$ref\":\"#/$defs/listResult\"},{\"$ref\":\"#/$defs/packageResult\"}],\"$defs\":{\"listResult\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"tool\",\"view\",\"counts\",\"totalMatched\",\"truncated\",\"packages\",\"next\"],\"properties\":{\"kind\":{\"const\":\"WakeflowBoardList\"},\"schemaVersion\":{\"const\":1},\"tool\":{\"const\":\"wakeflow_inspect_board\"},\"view\":{\"const\":\"list\"},\"counts\":{\"$ref\":\"#/$defs/counts\"},\"totalMatched\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":1000000},\"truncated\":{\"type\":\"boolean\"},\"packages\":{\"type\":\"array\",\"maxItems\":256,\"items\":{\"$ref\":\"#/$defs/boardEntry\"}},\"next\":{\"$ref\":\"#/$defs/nextProjection\"}}},\"packageResult\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"tool\",\"view\",\"package\",\"record\",\"next\"],\"properties\":{\"kind\":{\"const\":\"WakeflowBoardPackage\"},\"schemaVersion\":{\"const\":1},\"tool\":{\"const\":\"wakeflow_inspect_board\"},\"view\":{\"const\":\"package\"},\"package\":{\"$ref\":\"#/$defs/boardEntry\"},\"record\":{\"$ref\":\"#/$defs/recordView\"},\"next\":{\"$ref\":\"#/$defs/nextProjection\"}}},\"boardEntry\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"requirementId\",\"title\",\"demandType\",\"priority\",\"status\",\"publishedAt\",\"updatedAt\",\"revision\",\"stateDigest\",\"recordDigest\",\"supersedes\",\"claim\",\"parked\",\"withdrawal\"],\"properties\":{\"requirementId\":{\"$ref\":\"#/$defs/requirementId\"},\"title\":{\"$ref\":\"#/$defs/singleLineText\"},\"demandType\":{\"$ref\":\"#/$defs/demandType\"},\"priority\":{\"$ref\":\"#/$defs/priority\"},\"status\":{\"$ref\":\"#/$defs/status\"},\"publishedAt\":{\"$ref\":\"#/$defs/utcInstant\"},\"updatedAt\":{\"$ref\":\"#/$defs/utcInstant\"},\"revision\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991},\"stateDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"recordDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"supersedes\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/requirementId\"}]},\"supplements\":{\"description\":\"The requirement this supplement package adds to. Such a package is not claimed on its own: continue the Demand that completed that requirement with a requirement-supplement continuation naming this package. Absent on every other package.\",\"$ref\":\"#/$defs/requirementId\"},\"claim\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"demandId\"],\"properties\":{\"demandId\":{\"$ref\":\"#/$defs/demandId\"}}}]},\"parked\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"trigger\"],\"properties\":{\"trigger\":{\"$ref\":\"#/$defs/text\"}}}]},\"withdrawal\":{\"description\":\"Why and when a withdrawn package left the board: `superseded-by:<requirementId>` or the withdraw request's reason; null unless withdrawn.\",\"oneOf\":[{\"type\":\"null\"},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"reason\",\"withdrawnAt\"],\"properties\":{\"reason\":{\"$ref\":\"#/$defs/text\"},\"withdrawnAt\":{\"$ref\":\"#/$defs/utcInstant\"}}}]}}},\"recordView\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"recordRef\",\"originWindowId\",\"testingDecision\",\"taskPlanReview\",\"confirmedAt\",\"documents\",\"sections\"],\"properties\":{\"recordRef\":{\"$ref\":\"#/$defs/portableResourcePath\"},\"originWindowId\":{\"$ref\":\"#/$defs/windowId\"},\"testingDecision\":{\"$ref\":\"#/$defs/testingDecision\"},\"taskPlanReview\":{\"enum\":[\"controller\",\"user\"]},\"confirmedAt\":{\"$ref\":\"#/$defs/utcInstant\"},\"documents\":{\"type\":\"array\",\"maxItems\":18,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"role\",\"path\",\"mediaType\",\"digest\"],\"properties\":{\"role\":{\"enum\":[\"requirement\",\"landing\",\"attachment\"]},\"path\":{\"$ref\":\"#/$defs/portableResourcePath\"},\"mediaType\":{\"type\":\"string\",\"pattern\":\"^[a-z0-9][a-z0-9!#$&^_.+-]*/[a-z0-9][a-z0-9!#$&^_.+-]*$\"},\"digest\":{\"$ref\":\"#/$defs/sha256Digest\"}}}},\"sections\":{\"type\":\"array\",\"maxItems\":256,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"path\",\"anchor\",\"heading\",\"line\"],\"properties\":{\"path\":{\"$ref\":\"#/$defs/portableResourcePath\"},\"anchor\":{\"$ref\":\"#/$defs/anchor\"},\"heading\":{\"$ref\":\"#/$defs/singleLineText\"},\"line\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":1000000}}}}}},\"counts\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"pending\",\"parked\",\"claimed\",\"withdrawn\",\"archived\"],\"properties\":{\"pending\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":1000000},\"parked\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":1000000},\"claimed\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":1000000},\"withdrawn\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":1000000},\"archived\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":1000000}}},\"nextProjection\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"frontier\",\"owner\",\"suggestedTool\",\"blockers\"],\"properties\":{\"subject\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"demandId\",\"streamRevision\"],\"description\":\"Identifiers the suggested call needs, so the next step does not begin with another status read. Absent when no Demand route applies.\",\"properties\":{\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"streamRevision\":{\"type\":\"integer\",\"minimum\":1},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"deliveryId\":{\"type\":\"string\",\"pattern\":\"^target-delivery_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}}},\"frontier\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"owner\":{\"enum\":[\"controller\",\"target\",\"test\",\"user\",\"none\"]},\"suggestedTool\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"blockers\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256}}}},\"sha256Digest\":{\"type\":\"string\",\"pattern\":\"^sha256:[0-9a-f]{64}$\"},\"utcInstant\":{\"type\":\"string\",\"minLength\":20,\"maxLength\":30,\"pattern\":\"^[0-9]{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12][0-9]|3[01])T(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](?:\\\\.[0-9]{1,9})?Z$\"},\"portableResourcePath\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":1024,\"pattern\":\"^(?!/)(?![A-Za-z][A-Za-z0-9+.-]*:)(?!\\\\.{1,2}(?:/|$))(?!.*\\\\/\\\\.{1,2}(?:/|$))(?!.*\\\\\\\\)(?!.*//)(?!.*\\\\/$)(?!\\\\s)(?!.*\\\\s$)(?!.*\\\\/\\\\s)(?!.*\\\\s\\\\/)(?!.*[\\\\u0000-\\\\u001F\\\\u007F-\\\\u009F]).+$\"},\"requirementId\":{\"type\":\"string\",\"pattern\":\"^requirement_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"windowId\":{\"type\":\"string\",\"pattern\":\"^window_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"anchor\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[\\\\p{L}\\\\p{N}][\\\\p{L}\\\\p{N}-]{0,127}$\"},\"singleLineText\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256,\"pattern\":\"^(?!\\\\s)[^\\\\u0000-\\\\u001F\\\\u007F]*\\\\S$\"},\"text\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":4096,\"pattern\":\"^(?!\\\\s)[\\\\s\\\\S]*\\\\S$\"},\"status\":{\"enum\":[\"pending\",\"parked\",\"claimed\",\"withdrawn\",\"archived\"]},\"priority\":{\"enum\":[\"P0\",\"P1\",\"P2\",\"P3\"]},\"demandType\":{\"enum\":[\"requirement\",\"bug\",\"supplement\",\"research\"]},\"testingDecision\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"mode\",\"summary\"],\"properties\":{\"mode\":{\"enum\":[\"controller-only\",\"real-environment\",\"not-applicable\"]},\"summary\":{\"$ref\":\"#/$defs/text\"}}}}}") as RuntimeJsonSchema<WakeflowBoardInspectionResultV1>;
