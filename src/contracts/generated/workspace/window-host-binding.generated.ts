/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/workspace/window-host-binding.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../foundation/schema/runtime-json-schema.js";

/**
 * Wakeflow portable records 使用的完整 lowercase SHA-256 digest 文本；算法前缀和 256-bit hexadecimal payload 都属于词法合同。
 */
export type WakeflowSha256DigestText = WakeflowBrandSha256Digest
/**
 * Wakeflow 持久记录与事件使用的严格 UTC instant 文本：四位年份、大写 T/Z，并允许省略小数秒或保留 1 至 9 位小数秒。
 */
export type WakeflowUtcInstantText = string

/**
 * Portable shape of one private current-host binding. The TypeScript owner additionally validates hostId and the opaque handle against the supplied Host Identity Profile. `launch` is absent on bindings written before 1.3.0.
 */
export interface WakeflowWindowHostBinding {
kind: "WakeflowWindowHostBinding"
schemaVersion: 1
programId: WakeflowBrandPrefixedUuidV4<"program">
hostId: ("codex" | "claude-code")
windowId: WakeflowBrandPrefixedUuidV4<"window">
bindingId: WakeflowBrandPrefixedUuidV4<"window_binding">
handle: {
kind: string
value: string
}
source: {
kind: "agent-host-create-result"
launchIntentDigest: WakeflowSha256DigestText
observedAt: WakeflowUtcInstantText
}
/**
 * What this window was launched with, as Wakeflow resolved it at the handshake from the config and host profile of that moment. Drift is reported by comparing these values with the current ones.
 */
launch?: {
executionDigest: WakeflowSha256DigestText
values: {
[k: string]: (null | string) | undefined
}
/**
 * The host CLI version the launch helper read, as the Agent reported it; null when it was not reported.
 */
hostVersion: (null | string)
}
registeredAt: WakeflowUtcInstantText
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
export const WAKEFLOW_WINDOW_HOST_BINDING_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:workspace:window-runtime:host-binding:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_WINDOW_HOST_BINDING_SCHEMA\",\"title\":\"WakeflowWindowHostBinding\",\"description\":\"Portable shape of one private current-host binding. The TypeScript owner additionally validates hostId and the opaque handle against the supplied Host Identity Profile. `launch` is absent on bindings written before 1.3.0.\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"programId\",\"hostId\",\"windowId\",\"bindingId\",\"handle\",\"source\",\"registeredAt\"],\"properties\":{\"kind\":{\"const\":\"WakeflowWindowHostBinding\"},\"schemaVersion\":{\"const\":1},\"programId\":{\"type\":\"string\",\"pattern\":\"^program_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"hostId\":{\"enum\":[\"codex\",\"claude-code\"]},\"windowId\":{\"type\":\"string\",\"pattern\":\"^window_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"bindingId\":{\"type\":\"string\",\"pattern\":\"^window_binding_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"handle\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"value\"],\"properties\":{\"kind\":{\"type\":\"string\",\"pattern\":\"^[a-z][a-z0-9-]{0,63}$\"},\"value\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":1024,\"pattern\":\"^(?!\\\\s)(?![\\\\s\\\\S]*[\\\\u0000-\\\\u001f\\\\u007f-\\\\u009f])[\\\\s\\\\S]*\\\\S$\"}}},\"source\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"launchIntentDigest\",\"observedAt\"],\"properties\":{\"kind\":{\"const\":\"agent-host-create-result\"},\"launchIntentDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"observedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"}}},\"launch\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"executionDigest\",\"values\",\"hostVersion\"],\"description\":\"What this window was launched with, as Wakeflow resolved it at the handshake from the config and host profile of that moment. Drift is reported by comparing these values with the current ones.\",\"properties\":{\"executionDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"values\":{\"type\":\"object\",\"maxProperties\":16,\"propertyNames\":{\"pattern\":\"^[a-z][A-Za-z0-9]{0,31}$\"},\"additionalProperties\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[^\\\\u0000-\\\\u001f\\\\u007f-\\\\u009f]+$\"}]}},\"hostVersion\":{\"description\":\"The host CLI version the launch helper read, as the Agent reported it; null when it was not reported.\",\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":64,\"pattern\":\"^[^\\\\u0000-\\\\u001f\\\\u007f-\\\\u009f]+$\"}]}}},\"registeredAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"}}}") as RuntimeJsonSchema<WakeflowWindowHostBinding>;
