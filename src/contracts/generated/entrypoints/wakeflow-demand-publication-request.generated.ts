/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/entrypoints/wakeflow-demand-publication-request.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../foundation/schema/runtime-json-schema.js";

/**
 * wakeflow_create_demand 的请求：认领一个 pending 需求包即创建 Demand。apply 一次调用即认领，阻塞时不写并返回 preview；preview 零写；recover 带 operationId（demandId）。podId 缺省为调用的 Controller 所在的 pod，认不出时为 primary；同一 pod 同时只推进一个 Demand。
 */
export type WakeflowDemandPublicationRequestV1 = (CreateRequest | RecoverRequest)
/**
 * Absolute path of the existing Wakeflow workspace root; never returned.
 */
export type WorkspaceRoot = string
export type Sha256Digest = WakeflowBrandSha256Digest
export type RequirementId = WakeflowBrandPrefixedUuidV4<"requirement">
export type IdentityText = string
export type DemandId = WakeflowBrandPrefixedUuidV4<"demand">

export interface CreateRequest {
root: WorkspaceRoot
mode: ("preview" | "apply")
planDigest?: Sha256Digest
requirementId: RequirementId
/**
 * Target pod; omitted means the calling Controller's pod, else the primary pod. The pod must be open (not closing) and must not have an active Demand.
 */
podId?: WakeflowBrandPrefixedUuidV4<"pod">
demand: AuthoredDemand
}
export interface AuthoredDemand {
title: IdentityText
goal: IdentityText
completionDefinition: IdentityText
}
export interface RecoverRequest {
root: WorkspaceRoot
mode: "recover"
operationId: DemandId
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
export const WAKEFLOW_DEMAND_PUBLICATION_REQUEST_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:entrypoints:demand-publication-request:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_DEMAND_PUBLICATION_REQUEST_SCHEMA\",\"title\":\"WakeflowDemandPublicationRequestV1\",\"description\":\"wakeflow_create_demand 的请求：认领一个 pending 需求包即创建 Demand。apply 一次调用即认领，阻塞时不写并返回 preview；preview 零写；recover 带 operationId（demandId）。podId 缺省为调用的 Controller 所在的 pod，认不出时为 primary；同一 pod 同时只推进一个 Demand。\",\"type\":\"object\",\"oneOf\":[{\"$ref\":\"#/$defs/createRequest\"},{\"$ref\":\"#/$defs/recoverRequest\"}],\"$defs\":{\"createRequest\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"root\",\"mode\",\"requirementId\",\"demand\"],\"properties\":{\"root\":{\"$ref\":\"#/$defs/workspaceRoot\"},\"mode\":{\"enum\":[\"preview\",\"apply\"]},\"planDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"requirementId\":{\"$ref\":\"#/$defs/requirementId\"},\"podId\":{\"$ref\":\"#/$defs/podId\",\"description\":\"Target pod; omitted means the calling Controller's pod, else the primary pod. The pod must be open (not closing) and must not have an active Demand.\"},\"demand\":{\"$ref\":\"#/$defs/authoredDemand\"}}},\"recoverRequest\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"root\",\"mode\",\"operationId\"],\"properties\":{\"root\":{\"$ref\":\"#/$defs/workspaceRoot\"},\"mode\":{\"const\":\"recover\"},\"operationId\":{\"$ref\":\"#/$defs/demandId\"}}},\"authoredDemand\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"title\",\"goal\",\"completionDefinition\"],\"properties\":{\"title\":{\"$ref\":\"#/$defs/identityText\"},\"goal\":{\"$ref\":\"#/$defs/identityText\"},\"completionDefinition\":{\"$ref\":\"#/$defs/identityText\"}}},\"identityText\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":16384,\"pattern\":\"^(?!\\\\s)(?![\\\\s\\\\S]*\\\\r)(?![\\\\s\\\\S]*[\\\\u0000-\\\\u0009\\\\u000b-\\\\u001f\\\\u007f-\\\\u009f])[\\\\s\\\\S]*\\\\S$\"},\"workspaceRoot\":{\"type\":\"string\",\"minLength\":1,\"description\":\"Absolute path of the existing Wakeflow workspace root; never returned.\"},\"sha256Digest\":{\"type\":\"string\",\"pattern\":\"^sha256:[0-9a-f]{64}$\"},\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"requirementId\":{\"type\":\"string\",\"pattern\":\"^requirement_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"podId\":{\"type\":\"string\",\"pattern\":\"^pod_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}}}") as RuntimeJsonSchema<WakeflowDemandPublicationRequestV1>;
