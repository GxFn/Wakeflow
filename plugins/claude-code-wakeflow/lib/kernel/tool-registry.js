import { parseJsonValue } from "../foundation/data/json-value.js";
import { createRuntimeJsonSchemaValidator, } from "../foundation/schema/runtime-json-schema.js";
import { fail } from "./error.js";
/**
 * 建一份工具合同：两个校验器各从生成的 Schema 常量编一次（首次使用时才编译），请求与结果的类型从常量推出，
 * 不带类型实参。`idempotent` 缺省为真；只有维护（每次 apply 都是一次新事务）声明 `false`。
 */
export function wakeflowToolContract(fields) {
    const validateRequest = createRuntimeJsonSchemaValidator(fields.requestSchema);
    const validateResult = createRuntimeJsonSchemaValidator(fields.resultSchema);
    return Object.freeze({
        name: fields.name,
        title: fields.title,
        description: fields.description,
        shape: fields.shape,
        destructive: fields.destructive,
        idempotent: fields.idempotent ?? true,
        requestSchema: fields.requestSchema,
        resultSchema: fields.resultSchema,
        parseRequest: (value) => {
            const result = validateRequest(value);
            if (!result.ok)
                fail("invalid-request", "schema", `$request${result.path.slice(1)}`, {
                    details: { schema: result.detail },
                });
            return result.value;
        },
        admitResult: (value) => {
            const result = validateResult(parseJsonValue(value, "$result"));
            if (!result.ok)
                fail("output-boundary", "result-schema", `$result${result.path.slice(1)}`);
            return result.value;
        },
    });
}
/**
 * 合同推出的 MCP 注解：读工具只读、不破坏、幂等；其余照合同的破坏性与幂等，从不只读。封闭世界。
 * 推出的矩阵与此前 21 个手写的注解逐个相同（`tools/list` 的摘要钉住它）。
 */
export function annotationsOf(tool) {
    return Object.freeze({
        readOnlyHint: tool.shape === "read",
        destructiveHint: tool.destructive,
        idempotentHint: tool.idempotent,
        openWorldHint: false,
    });
}
/**
 * 请求 Schema 的公开形状：根上的 `description`、`$comment` 与代码生成用的导出标记不随目录发布。
 *
 * 一个工具原来有三层说明——工具描述、请求 Schema 的根描述、`$comment`——说的是同一件事，改一处漏两处
 * （gate-log §13.263 的余项 ⑧）。对 Agent 说话的只留工具描述一层；Schema 里各成员自己的 `description` 不动。
 * 这三个成员不参与校验，去掉之后公开的 Schema 接受与拒绝的请求和原来完全一样。
 */
function publicInputSchema(schema) {
    const { description: _description, $comment: _comment, "x-wakeflow-runtime-export": _runtimeExport, ...published } = schema;
    return Object.freeze(published);
}
/**
 * 公开投影：只带请求 Schema，注解由合同推出；结果 Schema 由服务端校验，不进 `tools/list`。键的次序与字节
 * 和此前从旧登记表投影出的一样（目录摘要钉住它）。
 */
export function publicToolDefinition(tool) {
    return Object.freeze({
        name: tool.name,
        title: tool.title,
        description: tool.description,
        inputSchema: publicInputSchema(tool.requestSchema),
        annotations: annotationsOf(tool),
    });
}
