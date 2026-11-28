import type { WakeflowToolName } from "../contracts/vocabulary/wakeflow-tool-names.js";
import { type JsonValue, parseJsonValue } from "../foundation/data/json-value.js";
import {
  createRuntimeJsonSchemaValidator,
  type RuntimeJsonSchema,
} from "../foundation/schema/runtime-json-schema.js";
import type { CommandExecution } from "./command-shell.js";
import { fail } from "./error.js";

/**
 * Wakeflow Kernel / Tool Registry：公共工具的记录（ADR-0013 决定 C、ADR-0004）。
 *
 * 一个工具是一个值：合同（名字、标题、一到两句描述、调用形状、是否破坏性、是否幂等、完整的请求与结果
 * Schema、唯一一次请求解析与唯一一次结果准入）加一个 `run`。合同由 `wakeflowToolContract` 从生成的带类型
 * Schema 常量建出，请求与结果的类型从常量推出（open-items L22 裁定 4），调用点不点名；`run` 由
 * `application/command` 的工厂绑定（主题 C 批 R）。MCP 注解由合同推出，不再逐个工具手写。
 * 公共目录投影只带请求 Schema，结果 Schema 留给服务端校验（ADR-0004 选项 A 第 1 项）。
 * 本模块不认识 MCP SDK，也不持有任何宿主。
 */

type WakeflowToolShape = "read" | "append" | "effect";

interface WakeflowToolAnnotations {
  readonly readOnlyHint: boolean;
  readonly destructiveHint: boolean;
  readonly idempotentHint: boolean;
  readonly openWorldHint: false;
}

/** 一个公共工具的合同：数据加从同一对 Schema 编出的请求解析与结果准入。 */
export interface WakeflowToolContract<Name extends WakeflowToolName, Request, Result> {
  readonly name: Name;
  readonly title: string;
  readonly description: string;
  readonly shape: WakeflowToolShape;
  readonly destructive: boolean;
  readonly idempotent: boolean;
  readonly requestSchema: RuntimeJsonSchema<Request>;
  readonly resultSchema: RuntimeJsonSchema<Result>;
  /** 唯一一次请求 Schema：失败是 `invalid-request/schema`，`path` 指到请求里的成员，`details.schema` 是规则。 */
  readonly parseRequest: (value: JsonValue) => Readonly<Request>;
  /** 唯一一次结果准入：不是 JSON 或不合结果 Schema 即 `output-boundary/result-schema`。 */
  readonly admitResult: (value: unknown) => Readonly<Result>;
}

/**
 * 一个登记好的工具：合同加 `run`。`Host` 是组合根交给每次调用的宿主运行时；`run` 写成方法，参数按方法
 * 双变检查，目录才能把各工具（带各自的执行扩展）收进同一张表。
 */
export interface WakeflowToolRegistration<
  Host,
  Name extends WakeflowToolName,
  Request,
  Result,
  Execution extends CommandExecution = CommandExecution,
> extends WakeflowToolContract<Name, Request, Result> {
  run(
    host: Readonly<Host>,
    value: unknown,
    execution?: Readonly<Execution>,
  ): Promise<Readonly<Result>>;
}

/**
 * 建一份工具合同：两个校验器各从生成的 Schema 常量编一次（首次使用时才编译），请求与结果的类型从常量推出，
 * 不带类型实参。`idempotent` 缺省为真；只有维护（每次 apply 都是一次新事务）声明 `false`。
 */
export function wakeflowToolContract<const Name extends WakeflowToolName, Request, Result>(
  fields: Readonly<{
    name: Name;
    title: string;
    description: string;
    shape: WakeflowToolShape;
    destructive: boolean;
    idempotent?: false;
    requestSchema: RuntimeJsonSchema<Request>;
    resultSchema: RuntimeJsonSchema<Result>;
  }>,
): Readonly<WakeflowToolContract<Name, Request, Result>> {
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
    parseRequest: (value: JsonValue): Readonly<Request> => {
      const result = validateRequest(value);
      if (!result.ok)
        fail("invalid-request", "schema", `$request${result.path.slice(1)}`, {
          details: { schema: result.detail },
        });
      return result.value;
    },
    admitResult: (value: unknown): Readonly<Result> => {
      const result = validateResult(parseJsonValue(value, "$result"));
      if (!result.ok) fail("output-boundary", "result-schema", `$result${result.path.slice(1)}`);
      return result.value;
    },
  });
}

/**
 * 合同推出的 MCP 注解：读工具只读、不破坏、幂等；其余照合同的破坏性与幂等，从不只读。封闭世界。
 * 推出的矩阵与此前 21 个手写的注解逐个相同（`tools/list` 的摘要钉住它）。
 */
export function annotationsOf(
  tool: Readonly<
    Pick<
      WakeflowToolContract<WakeflowToolName, unknown, unknown>,
      "shape" | "destructive" | "idempotent"
    >
  >,
): Readonly<WakeflowToolAnnotations> {
  return Object.freeze({
    readOnlyHint: tool.shape === "read",
    destructiveHint: tool.destructive,
    idempotentHint: tool.idempotent,
    openWorldHint: false as const,
  });
}

/** `tools/list` 里公开的一条定义；结果 Schema 有意不在其中。 */
export interface WakeflowPublicToolDefinition {
  readonly name: WakeflowToolName;
  readonly title: string;
  readonly description: string;
  readonly inputSchema: Readonly<Record<string, unknown>>;
  readonly annotations: WakeflowToolAnnotations;
}

/**
 * 请求 Schema 的公开形状：根上的 `description`、`$comment` 与代码生成用的导出标记不随目录发布。
 *
 * 一个工具原来有三层说明——工具描述、请求 Schema 的根描述、`$comment`——说的是同一件事，改一处漏两处
 * （gate-log §13.263 的余项 ⑧）。对 Agent 说话的只留工具描述一层；Schema 里各成员自己的 `description` 不动。
 * 这三个成员不参与校验，去掉之后公开的 Schema 接受与拒绝的请求和原来完全一样。
 */
function publicInputSchema(
  schema: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  const {
    description: _description,
    $comment: _comment,
    "x-wakeflow-runtime-export": _runtimeExport,
    ...published
  } = schema;
  return Object.freeze(published);
}

/**
 * 公开投影：只带请求 Schema，注解由合同推出；结果 Schema 由服务端校验，不进 `tools/list`。键的次序与字节
 * 和此前从旧登记表投影出的一样（目录摘要钉住它）。
 */
export function publicToolDefinition(
  tool: Readonly<
    Pick<
      WakeflowToolContract<WakeflowToolName, unknown, unknown>,
      "name" | "title" | "description" | "requestSchema" | "shape" | "destructive" | "idempotent"
    >
  >,
): Readonly<WakeflowPublicToolDefinition> {
  return Object.freeze({
    name: tool.name,
    title: tool.title,
    description: tool.description,
    inputSchema: publicInputSchema(tool.requestSchema),
    annotations: annotationsOf(tool),
  });
}
