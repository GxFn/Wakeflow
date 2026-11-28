/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/entrypoints/wakeflow-record-delivery-outcome-request.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../foundation/schema/runtime-json-schema.js";

export type DemandId = WakeflowBrandPrefixedUuidV4<"demand">
export type DeliveryId = WakeflowBrandPrefixedUuidV4<"target-delivery">
export type Sha256Digest = WakeflowBrandSha256Digest
export type UtcInstant = string

/**
 * Record the outcome of one delivery generation: Wakeflow derives accepted, indeterminate, or rejected-before-send from host hook records and the Agent declaration.
 */
export interface WakeflowRecordDeliveryOutcomeRequestV1 {
/**
 * Absolute path of the existing Wakeflow workspace root.
 */
root: string
demandId: DemandId
/**
 * Client-generated key binding this request to at most one commit.
 */
idempotencyKey: string
/**
 * Optional; leave it out to append at the current revision. When given it must equal the current revision.
 */
expectedStreamRevision?: number
deliveryId: DeliveryId
claimDigest: Sha256Digest
attempt?: Attempt
readback?: Readback
resolution?: Resolution
observedAt?: UtcInstant
/**
 * A helper's outcomeFile, in place of attempt, readback and observedAt.
 */
outcome?: {
file: string
digest: Sha256Digest
}
}
/**
 * The Agent's own statement about the send call (agent-reported, not a host observation): sent, failed-before-send (the call failed without touching the target session) or unknown.
 */
export interface Attempt {
status: ("sent" | "failed-before-send" | "unknown")
/**
 * sha256 of the send return's canonical JSON. Computed and checked when sendReturn is given; recorded as given otherwise.
 */
evidenceDigest?: WakeflowBrandSha256Digest
/**
 * The host send call's return value as returned (at most 16 KiB of canonical JSON). Only its sha256 is kept, as evidenceDigest.
 */
sendReturn?: {
[k: string]: unknown | undefined
}
failure?: {
code: string
summary: (string | null)
}
}
/**
 * Supplementary readback; its absence never downgrades.
 */
export interface Readback {
status: ("confirmed" | "pending" | "unavailable")
evidenceDigest?: Sha256Digest
}
/**
 * The Controller's explicit resolution of an indeterminate delivery; accepted must cite a hook record of the target session after issuedAt.
 */
export interface Resolution {
disposition: ("accepted" | "rejected-before-send")
hookRecordId?: string
rationale: string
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
export const WAKEFLOW_RECORD_DELIVERY_OUTCOME_REQUEST_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:entrypoints:record-delivery-outcome-request:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_RECORD_DELIVERY_OUTCOME_REQUEST_SCHEMA\",\"title\":\"WakeflowRecordDeliveryOutcomeRequestV1\",\"description\":\"Record the outcome of one delivery generation: Wakeflow derives accepted, indeterminate, or rejected-before-send from host hook records and the Agent declaration.\",\"$comment\":\"accepted needs the target session's user-prompt-submit hook record matching the envelope's prompt digest, a Codex send-call success return, or an explicit resolution; rejected-before-send only when the send failed without touching the session.\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"root\",\"demandId\",\"idempotencyKey\",\"deliveryId\",\"claimDigest\"],\"properties\":{\"root\":{\"type\":\"string\",\"minLength\":1,\"description\":\"Absolute path of the existing Wakeflow workspace root.\"},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"idempotencyKey\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[A-Za-z0-9._:-]+$\",\"description\":\"Client-generated key binding this request to at most one commit.\"},\"expectedStreamRevision\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991,\"description\":\"Optional; leave it out to append at the current revision. When given it must equal the current revision.\"},\"deliveryId\":{\"$ref\":\"#/$defs/deliveryId\"},\"claimDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"attempt\":{\"$ref\":\"#/$defs/attempt\"},\"readback\":{\"$ref\":\"#/$defs/readback\"},\"resolution\":{\"$ref\":\"#/$defs/resolution\"},\"observedAt\":{\"$ref\":\"#/$defs/utcInstant\"},\"outcome\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"file\",\"digest\"],\"description\":\"A helper's outcomeFile, in place of attempt, readback and observedAt.\",\"properties\":{\"file\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":512},\"digest\":{\"$ref\":\"#/$defs/sha256Digest\"}}}},\"$defs\":{\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"deliveryId\":{\"type\":\"string\",\"pattern\":\"^target-delivery_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"sha256Digest\":{\"type\":\"string\",\"pattern\":\"^sha256:[0-9a-f]{64}$\"},\"utcInstant\":{\"type\":\"string\",\"minLength\":20,\"maxLength\":30,\"pattern\":\"^[0-9]{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12][0-9]|3[01])T(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](?:\\\\.[0-9]{1,9})?Z$\"},\"attempt\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"status\"],\"description\":\"The Agent's own statement about the send call (agent-reported, not a host observation): sent, failed-before-send (the call failed without touching the target session) or unknown.\",\"properties\":{\"status\":{\"enum\":[\"sent\",\"failed-before-send\",\"unknown\"]},\"evidenceDigest\":{\"$ref\":\"#/$defs/sha256Digest\",\"description\":\"sha256 of the send return's canonical JSON. Computed and checked when sendReturn is given; recorded as given otherwise.\"},\"sendReturn\":{\"type\":\"object\",\"description\":\"The host send call's return value as returned (at most 16 KiB of canonical JSON). Only its sha256 is kept, as evidenceDigest.\"},\"failure\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"code\",\"summary\"],\"properties\":{\"code\":{\"type\":\"string\",\"pattern\":\"^[a-z][a-z0-9-]{0,63}$\"},\"summary\":{\"oneOf\":[{\"type\":\"string\",\"minLength\":1,\"maxLength\":256},{\"type\":\"null\"}]}}}}},\"readback\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"status\"],\"description\":\"Supplementary readback; its absence never downgrades.\",\"properties\":{\"status\":{\"enum\":[\"confirmed\",\"pending\",\"unavailable\"]},\"evidenceDigest\":{\"$ref\":\"#/$defs/sha256Digest\"}}},\"resolution\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"disposition\",\"rationale\"],\"description\":\"The Controller's explicit resolution of an indeterminate delivery; accepted must cite a hook record of the target session after issuedAt.\",\"if\":{\"properties\":{\"disposition\":{\"const\":\"accepted\"}},\"required\":[\"disposition\"]},\"then\":{\"required\":[\"hookRecordId\"],\"properties\":{\"hookRecordId\":true}},\"properties\":{\"disposition\":{\"enum\":[\"accepted\",\"rejected-before-send\"]},\"hookRecordId\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256,\"pattern\":\"^[A-Za-z0-9._:-]{1,256}$\"},\"rationale\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":2048,\"pattern\":\"^(?!\\\\s)[\\\\s\\\\S]*\\\\S$\"}}}}}") as RuntimeJsonSchema<WakeflowRecordDeliveryOutcomeRequestV1>;
