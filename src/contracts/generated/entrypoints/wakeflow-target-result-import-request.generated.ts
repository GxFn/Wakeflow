/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/entrypoints/wakeflow-target-result-import-request.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../foundation/schema/runtime-json-schema.js";

/**
 * Absolute path of the existing Wakeflow workspace root.
 */
export type WorkspaceRoot = string
export type DemandId = WakeflowBrandPrefixedUuidV4<"demand">
export type TargetDeliveryId = WakeflowBrandPrefixedUuidV4<"target-delivery">
export type Sha256Digest = WakeflowBrandSha256Digest
export type ResultOutcome = ("completed" | "blocked" | "needs-review")
/**
 * No leading or trailing whitespace and no control characters (tabs and CR included) except line feeds inside the text.
 */
export type HumanText = string
export type RepositoryChange = ({
repositoryId: RepositoryId
disposition: ("committed" | "left-uncommitted" | "no-changes")
/**
 * @maxItems 64
 */
commits: GitObjectId[]
branch: (null | BranchName)
})
export type RepositoryId = WakeflowBrandPrefixedUuidV4<"repository">
export type GitObjectId = (GitSha1ObjectId | GitSha256ObjectId)
export type BranchName = string
export type EvidenceKind = ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")
export type PortableResourcePath = string
/**
 * @maxItems 64
 */
export type EvidenceLocators = EvidenceLocator[]
/**
 * @maxItems 64
 */
export type HumanTextList = HumanText[]
export type Token = string
export type TestReportContent = ({
outcome: ResultOutcome
summary: HumanText
evidenceLocators: EvidenceLocators
verification: HumanTextList
risks: HumanTextList
/**
 * @maxItems 20
 */
steps: []|[Step]|[Step, Step]|[Step, Step, Step]|[Step, Step, Step, Step]|[Step, Step, Step, Step, Step]|[Step, Step, Step, Step, Step, Step]|[Step, Step, Step, Step, Step, Step, Step]|[Step, Step, Step, Step, Step, Step, Step, Step]|[Step, Step, Step, Step, Step, Step, Step, Step, Step]|[Step, Step, Step, Step, Step, Step, Step, Step, Step, Step]|[Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step]|[Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step]|[Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step]|[Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step]|[Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step]|[Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step]|[Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step]|[Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step]|[Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step]|[Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step, Step]
/**
 * Instructions received outside the task package; an empty array when there were none.
 *
 * @maxItems 16
 */
outsideInstructions: []|[OutsideInstruction]|[OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]
})
export type Step = ({
stepId: StepId
observed: HumanText
evidence: EvidenceRef
verdict: ("pass" | "fail" | "blocked" | "cannot-conclude")
failure?: Failure
} & {
stepId: StepId
observed: HumanText
evidence: EvidenceRef
verdict: ("pass" | "fail" | "blocked" | "cannot-conclude")
failure?: Failure
} & {
stepId: StepId
observed: HumanText
evidence: EvidenceRef
verdict: ("pass" | "fail" | "blocked" | "cannot-conclude")
failure?: Failure
} & {
stepId: StepId
observed: HumanText
evidence: EvidenceRef
verdict: ("pass" | "fail" | "blocked" | "cannot-conclude")
failure?: Failure
} & {
stepId: StepId
observed: HumanText
evidence: EvidenceRef
verdict: ("pass" | "fail" | "blocked" | "cannot-conclude")
failure?: Failure
} & {
stepId: StepId
observed: HumanText
evidence: EvidenceRef
verdict: ("pass" | "fail" | "blocked" | "cannot-conclude")
failure?: Failure
} & {
stepId: StepId
observed: HumanText
evidence: EvidenceRef
verdict: ("pass" | "fail" | "blocked" | "cannot-conclude")
failure?: Failure
} & {
stepId: StepId
observed: HumanText
evidence: EvidenceRef
verdict: ("pass" | "fail" | "blocked" | "cannot-conclude")
failure?: Failure
} & {
stepId: StepId
observed: HumanText
evidence: EvidenceRef
verdict: ("pass" | "fail" | "blocked" | "cannot-conclude")
failure?: Failure
} & {
stepId: StepId
observed: HumanText
evidence: EvidenceRef
verdict: ("pass" | "fail" | "blocked" | "cannot-conclude")
failure?: Failure
} & {
stepId: StepId
observed: HumanText
evidence: EvidenceRef
verdict: ("pass" | "fail" | "blocked" | "cannot-conclude")
failure?: Failure
} & {
stepId: StepId
observed: HumanText
evidence: EvidenceRef
verdict: ("pass" | "fail" | "blocked" | "cannot-conclude")
failure?: Failure
} & {
stepId: StepId
observed: HumanText
evidence: EvidenceRef
verdict: ("pass" | "fail" | "blocked" | "cannot-conclude")
failure?: Failure
} & {
stepId: StepId
observed: HumanText
evidence: EvidenceRef
verdict: ("pass" | "fail" | "blocked" | "cannot-conclude")
failure?: Failure
} & {
stepId: StepId
observed: HumanText
evidence: EvidenceRef
verdict: ("pass" | "fail" | "blocked" | "cannot-conclude")
failure?: Failure
} & {
stepId: StepId
observed: HumanText
evidence: EvidenceRef
verdict: ("pass" | "fail" | "blocked" | "cannot-conclude")
failure?: Failure
} & {
stepId: StepId
observed: HumanText
evidence: EvidenceRef
verdict: ("pass" | "fail" | "blocked" | "cannot-conclude")
failure?: Failure
} & {
stepId: StepId
observed: HumanText
evidence: EvidenceRef
verdict: ("pass" | "fail" | "blocked" | "cannot-conclude")
failure?: Failure
} & {
stepId: StepId
observed: HumanText
evidence: EvidenceRef
verdict: ("pass" | "fail" | "blocked" | "cannot-conclude")
failure?: Failure
} & {
stepId: StepId
observed: HumanText
evidence: EvidenceRef
verdict: ("pass" | "fail" | "blocked" | "cannot-conclude")
failure?: Failure
})
export type StepId = string

/**
 * Import one target-authored implementation or test Report as a TargetResult: evidence locators must resolve to this Demand's managed evidence, reported commits must exist in the repository, text passes the privacy scan, steps carry observed/evidence/verdict; the same key and body replays.
 */
export interface WakeflowTargetResultImportRequestV1 {
root: WorkspaceRoot
demandId: DemandId
deliveryId: TargetDeliveryId
claimDigest: Sha256Digest
report: (ImplementationReport | TestReport)
/**
 * Client-generated key binding this request to at most one commit.
 */
idempotencyKey: string
/**
 * Optional; leave it out. The delivery identity and claimDigest guard this append, and the stream moves while a target works. When given it must equal the current revision.
 */
expectedStreamRevision?: number
/**
 * Replace the result this delivery already reported (its targetResultId) before the Controller decides; allowed once per delivery and never after a decision.
 */
supersedes?: WakeflowBrandPrefixedUuidV4<"target-result">
}
export interface ImplementationReport {
workType: "implementation"
content: ImplementationReportContent
}
export interface ImplementationReportContent {
outcome: ResultOutcome
summary: HumanText
repositoryChange: RepositoryChange
evidenceLocators: EvidenceLocators
verification: HumanTextList
risks: HumanTextList
/**
 * @maxItems 32
 */
anchorEvidence: AnchorEvidence[]
/**
 * One entry per acceptance anchor of the task package, no more and no fewer: passed (checked, holds), failed (checked, does not hold), blocked (could not check) or not-run (did not check), with what you actually observed. Never passed for something you did not check.
 *
 * @maxItems 32
 */
anchorResults: AnchorResult[]
/**
 * Instructions received outside the task package (the user typing in your window, another session): who, what, and whether you followed, declined or escalated. An empty array when there were none.
 *
 * @maxItems 16
 */
outsideInstructions: []|[OutsideInstruction]|[OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]|[OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction, OutsideInstruction]
}
export interface GitSha1ObjectId {
algorithm: "sha1"
value: string
}
export interface GitSha256ObjectId {
algorithm: "sha256"
value: string
}
export interface EvidenceLocator {
kind: EvidenceKind
ref: PortableResourcePath
digest: Sha256Digest
}
export interface AnchorEvidence {
anchorId: Token
/**
 * @minItems 1
 * @maxItems 32
 */
evidenceRefs: [EvidenceRef, ...(EvidenceRef)[]]
}
export interface EvidenceRef {
ref: PortableResourcePath
digest: Sha256Digest
}
export interface AnchorResult {
anchorId: Token
status: ("passed" | "failed" | "blocked" | "not-run")
observed: HumanText
}
export interface OutsideInstruction {
source: ("user" | "other-session" | "unknown")
summary: HumanText
handling: ("followed" | "declined" | "escalated")
}
export interface TestReport {
workType: "test"
content: TestReportContent
}
export interface Failure {
classification: ("product-defect" | "harness-defect" | "environment" | "flaky" | "missing-evidence" | "out-of-scope" | "needs-decision")
likelyOwner: ("implementation" | "test" | "environment" | "user")
recommendedAction: HumanText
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
export const WAKEFLOW_TARGET_RESULT_IMPORT_REQUEST_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:entrypoints:target-result-import-request:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_TARGET_RESULT_IMPORT_REQUEST_SCHEMA\",\"title\":\"WakeflowTargetResultImportRequestV1\",\"description\":\"Import one target-authored implementation or test Report as a TargetResult: evidence locators must resolve to this Demand's managed evidence, reported commits must exist in the repository, text passes the privacy scan, steps carry observed/evidence/verdict; the same key and body replays.\",\"$comment\":\"The stored Claim and Observation derive work type, Task, Delivery, Host, repository/window, Test lineage, Result identity, and Event identity. report.workType only discriminates the external Agent Report grammar and is rechecked against stored authority.\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"root\",\"demandId\",\"idempotencyKey\",\"deliveryId\",\"claimDigest\",\"report\"],\"properties\":{\"root\":{\"$ref\":\"#/$defs/workspaceRoot\"},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"deliveryId\":{\"$ref\":\"#/$defs/targetDeliveryId\"},\"claimDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"report\":{\"oneOf\":[{\"$ref\":\"#/$defs/implementationReport\"},{\"$ref\":\"#/$defs/testReport\"}]},\"idempotencyKey\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[A-Za-z0-9._:-]+$\",\"description\":\"Client-generated key binding this request to at most one commit.\"},\"expectedStreamRevision\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991,\"description\":\"Optional; leave it out. The delivery identity and claimDigest guard this append, and the stream moves while a target works. When given it must equal the current revision.\"},\"supersedes\":{\"type\":\"string\",\"pattern\":\"^target-result_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\",\"description\":\"Replace the result this delivery already reported (its targetResultId) before the Controller decides; allowed once per delivery and never after a decision.\"}},\"$defs\":{\"implementationReport\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"workType\",\"content\"],\"properties\":{\"workType\":{\"const\":\"implementation\"},\"content\":{\"$ref\":\"#/$defs/implementationReportContent\"}}},\"testReport\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"workType\",\"content\"],\"properties\":{\"workType\":{\"const\":\"test\"},\"content\":{\"$ref\":\"#/$defs/testReportContent\"}}},\"implementationReportContent\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"outcome\",\"summary\",\"repositoryChange\",\"evidenceLocators\",\"verification\",\"risks\",\"anchorEvidence\",\"anchorResults\",\"outsideInstructions\"],\"properties\":{\"outcome\":{\"$ref\":\"#/$defs/resultOutcome\"},\"summary\":{\"$ref\":\"#/$defs/humanText\"},\"repositoryChange\":{\"$ref\":\"#/$defs/repositoryChange\"},\"evidenceLocators\":{\"$ref\":\"#/$defs/evidenceLocators\"},\"verification\":{\"$ref\":\"#/$defs/humanTextList\"},\"risks\":{\"$ref\":\"#/$defs/humanTextList\"},\"anchorEvidence\":{\"type\":\"array\",\"maxItems\":32,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/anchorEvidence\"}},\"anchorResults\":{\"type\":\"array\",\"maxItems\":32,\"items\":{\"$ref\":\"#/$defs/anchorResult\"},\"description\":\"One entry per acceptance anchor of the task package, no more and no fewer: passed (checked, holds), failed (checked, does not hold), blocked (could not check) or not-run (did not check), with what you actually observed. Never passed for something you did not check.\"},\"outsideInstructions\":{\"type\":\"array\",\"maxItems\":16,\"items\":{\"$ref\":\"#/$defs/outsideInstruction\"},\"description\":\"Instructions received outside the task package (the user typing in your window, another session): who, what, and whether you followed, declined or escalated. An empty array when there were none.\"}}},\"testReportContent\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"outcome\",\"summary\",\"evidenceLocators\",\"verification\",\"risks\",\"steps\",\"outsideInstructions\"],\"properties\":{\"outcome\":{\"$ref\":\"#/$defs/resultOutcome\"},\"summary\":{\"$ref\":\"#/$defs/humanText\"},\"evidenceLocators\":{\"$ref\":\"#/$defs/evidenceLocators\"},\"verification\":{\"$ref\":\"#/$defs/humanTextList\"},\"risks\":{\"$ref\":\"#/$defs/humanTextList\"},\"steps\":{\"type\":\"array\",\"maxItems\":20,\"items\":{\"$ref\":\"#/$defs/step\"}},\"outsideInstructions\":{\"type\":\"array\",\"maxItems\":16,\"items\":{\"$ref\":\"#/$defs/outsideInstruction\"},\"description\":\"Instructions received outside the task package; an empty array when there were none.\"}},\"allOf\":[{\"if\":{\"properties\":{\"outcome\":{\"const\":\"completed\"}},\"required\":[\"outcome\"]},\"then\":{\"properties\":{\"steps\":{\"type\":\"array\",\"minItems\":1}}}}]},\"repositoryChange\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"repositoryId\",\"disposition\",\"branch\",\"commits\"],\"properties\":{\"repositoryId\":{\"$ref\":\"#/$defs/repositoryId\"},\"disposition\":{\"enum\":[\"committed\",\"left-uncommitted\",\"no-changes\"]},\"commits\":{\"type\":\"array\",\"maxItems\":64,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/gitObjectId\"}},\"branch\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/branchName\"}]}},\"allOf\":[{\"if\":{\"properties\":{\"disposition\":{\"const\":\"committed\"}},\"required\":[\"disposition\"]},\"then\":{\"properties\":{\"commits\":{\"type\":\"array\",\"minItems\":1}}},\"else\":{\"properties\":{\"commits\":{\"type\":\"array\",\"maxItems\":0}}}}]},\"evidenceLocators\":{\"type\":\"array\",\"maxItems\":64,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/evidenceLocator\"}},\"evidenceLocator\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"ref\",\"digest\"],\"properties\":{\"kind\":{\"$ref\":\"#/$defs/evidenceKind\"},\"ref\":{\"$ref\":\"#/$defs/portableResourcePath\"},\"digest\":{\"$ref\":\"#/$defs/sha256Digest\"}}},\"evidenceRef\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"ref\",\"digest\"],\"properties\":{\"ref\":{\"$ref\":\"#/$defs/portableResourcePath\"},\"digest\":{\"$ref\":\"#/$defs/sha256Digest\"}}},\"anchorEvidence\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"anchorId\",\"evidenceRefs\"],\"properties\":{\"anchorId\":{\"$ref\":\"#/$defs/token\"},\"evidenceRefs\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":32,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/evidenceRef\"}}}},\"humanTextList\":{\"type\":\"array\",\"maxItems\":64,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/humanText\"}},\"resultOutcome\":{\"enum\":[\"completed\",\"blocked\",\"needs-review\"]},\"workspaceRoot\":{\"type\":\"string\",\"minLength\":1,\"description\":\"Absolute path of the existing Wakeflow workspace root.\"},\"humanText\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":8192,\"description\":\"No leading or trailing whitespace and no control characters (tabs and CR included) except line feeds inside the text.\",\"pattern\":\"^(?!\\\\s)(?![\\\\s\\\\S]*\\\\r)(?![\\\\s\\\\S]*[\\\\u0000-\\\\u0009\\\\u000b-\\\\u001f\\\\u007f-\\\\u009f])[\\\\s\\\\S]*\\\\S$\"},\"token\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$\"},\"portableResourcePath\":{\"type\":\"string\",\"minLength\":1,\"pattern\":\"^(?!/)(?![A-Za-z][A-Za-z0-9+.-]*:)(?!\\\\.{1,2}(?:/|$))(?!.*\\\\/\\\\.{1,2}(?:/|$))(?!.*\\\\\\\\)(?!.*//)(?!.*\\\\/$)(?!\\\\s)(?!.*\\\\s$)(?!.*\\\\/\\\\s)(?!.*\\\\s\\\\/)(?!.*[\\\\u0000-\\\\u001F\\\\u007F-\\\\u009F]).+$\"},\"gitObjectId\":{\"oneOf\":[{\"$ref\":\"#/$defs/gitSha1ObjectId\"},{\"$ref\":\"#/$defs/gitSha256ObjectId\"}]},\"gitSha1ObjectId\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"algorithm\",\"value\"],\"properties\":{\"algorithm\":{\"const\":\"sha1\"},\"value\":{\"type\":\"string\",\"pattern\":\"^[0-9a-f]{40}$\"}}},\"gitSha256ObjectId\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"algorithm\",\"value\"],\"properties\":{\"algorithm\":{\"const\":\"sha256\"},\"value\":{\"type\":\"string\",\"pattern\":\"^[0-9a-f]{64}$\"}}},\"sha256Digest\":{\"type\":\"string\",\"pattern\":\"^sha256:[0-9a-f]{64}$\"},\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"repositoryId\":{\"type\":\"string\",\"pattern\":\"^repository_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"targetDeliveryId\":{\"type\":\"string\",\"pattern\":\"^target-delivery_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"stepId\":{\"type\":\"string\",\"pattern\":\"^ts-[1-9][0-9]?$\"},\"evidenceKind\":{\"enum\":[\"hook-observation\",\"transcript\",\"test-output\",\"diff\",\"document\",\"link\",\"commit\"]},\"branchName\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":255,\"pattern\":\"^[A-Za-z0-9][A-Za-z0-9._/-]{0,254}$\"},\"failure\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"classification\",\"likelyOwner\",\"recommendedAction\"],\"properties\":{\"classification\":{\"enum\":[\"product-defect\",\"harness-defect\",\"environment\",\"flaky\",\"missing-evidence\",\"out-of-scope\",\"needs-decision\"]},\"likelyOwner\":{\"enum\":[\"implementation\",\"test\",\"environment\",\"user\"]},\"recommendedAction\":{\"$ref\":\"#/$defs/humanText\"}}},\"step\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"stepId\",\"observed\",\"evidence\",\"verdict\"],\"properties\":{\"stepId\":{\"$ref\":\"#/$defs/stepId\"},\"observed\":{\"$ref\":\"#/$defs/humanText\"},\"evidence\":{\"$ref\":\"#/$defs/evidenceRef\"},\"verdict\":{\"enum\":[\"pass\",\"fail\",\"blocked\",\"cannot-conclude\"]},\"failure\":{\"$ref\":\"#/$defs/failure\"}},\"allOf\":[{\"if\":{\"properties\":{\"verdict\":{\"const\":\"pass\"}},\"required\":[\"verdict\"]},\"then\":{\"properties\":{\"failure\":false}},\"else\":{\"required\":[\"failure\"],\"properties\":{\"failure\":{\"$ref\":\"#/$defs/failure\"}}}}]},\"anchorResult\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"anchorId\",\"status\",\"observed\"],\"properties\":{\"anchorId\":{\"$ref\":\"#/$defs/token\"},\"status\":{\"enum\":[\"passed\",\"failed\",\"blocked\",\"not-run\"]},\"observed\":{\"$ref\":\"#/$defs/humanText\"}}},\"outsideInstruction\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"source\",\"summary\",\"handling\"],\"properties\":{\"source\":{\"enum\":[\"user\",\"other-session\",\"unknown\"]},\"summary\":{\"$ref\":\"#/$defs/humanText\"},\"handling\":{\"enum\":[\"followed\",\"declined\",\"escalated\"]}}}}}") as RuntimeJsonSchema<WakeflowTargetResultImportRequestV1>;
