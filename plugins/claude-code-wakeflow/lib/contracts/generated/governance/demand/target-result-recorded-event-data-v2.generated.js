/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json
 */
/** 递归冻结生成的 Schema，阻止校验器首次使用前发生嵌套漂移。 */
function freezeGeneratedSchema(value) {
    if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
        for (const child of Object.values(value))
            freezeGeneratedSchema(child);
        Object.freeze(value);
    }
    return value;
}
/** 从 JSON 文本恢复 Schema，保留 `__proto__` 等普通 JSON 自有键。 */
function restoreGeneratedSchema(serialized) {
    const value = JSON.parse(serialized);
    if (value === null || Array.isArray(value) || typeof value !== "object") {
        throw new TypeError("Generated Schema must be an object.");
    }
    return freezeGeneratedSchema(value);
}
/** Ajv 严格校验器使用的 Schema 派生运行时权威，与同一 Schema 生成的值类型成对；不得手工修改。 */
export const WAKEFLOW_TARGET_RESULT_RECORDED_EVENT_DATA_V2_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:governance:demand:event-sourcing:target-result-recorded-data:v2\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_TARGET_RESULT_RECORDED_EVENT_DATA_V2_SCHEMA\",\"title\":\"WakeflowTargetResultRecordedEventDataV2\",\"description\":\"result.target-result-recorded persisted event v1 的严格 payload。\",\"$comment\":\"完整TargetResult是目标窗口陈述与Wakeflow authority闭合后的review输入；事件不表示Controller已经接受结果。callback 是 Wakeflow 渲染的 wake-controller 回调记录（落地由 Controller 会话的 user-prompt-submit 记录证明）；evidenceResolution 是导入时对证据定位符的解析收据。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"result\",\"callback\",\"evidenceResolution\"],\"properties\":{\"result\":{\"$ref\":\"urn:wakeflow:governance:result:target-result:v2\"},\"callback\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"callbackId\",\"controllerWindowId\",\"bindingId\",\"bindingDigest\",\"portablePrompt\",\"promptDigest\",\"generation\",\"issuedAt\"],\"properties\":{\"callbackId\":{\"type\":\"string\",\"pattern\":\"^target-delivery_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"controllerWindowId\":{\"type\":\"string\",\"pattern\":\"^window_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"bindingId\":{\"type\":\"string\",\"pattern\":\"^window_binding_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"bindingDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"portablePrompt\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":65536},\"promptDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"generation\":{\"const\":1},\"issuedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"}}},\"evidenceResolution\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"ref\",\"digest\",\"evidenceId\",\"bytes\"],\"properties\":{\"ref\":{\"$ref\":\"urn:wakeflow:foundation:filesystem:portable-resource-path:v1\"},\"digest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"evidenceId\":{\"type\":\"string\",\"pattern\":\"^evidence_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"bytes\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":9007199254740991}}}},\"sessionPrompts\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"status\",\"reason\",\"from\",\"until\",\"permitPrompts\",\"nudgePrompts\",\"outsidePrompts\",\"outsideAt\"],\"properties\":{\"status\":{\"enum\":[\"observed\",\"unobserved\"]},\"reason\":{\"enum\":[null,\"landing-record-absent\",\"landing-record-unreadable\",\"records-unavailable\"]},\"from\":{\"anyOf\":[{\"type\":\"null\"},{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"}]},\"until\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"},\"permitPrompts\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":16384},\"nudgePrompts\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":16384},\"outsidePrompts\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":16384},\"outsideAt\":{\"type\":\"array\",\"maxItems\":16,\"items\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"}}}}}}");
