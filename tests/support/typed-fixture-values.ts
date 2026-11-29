import { type JsonValue, parseJsonValue } from "../../src/foundation/data/json-value.js";
import {
  type PrefixedUuidV4,
  parseUuidV4,
  prefixUuidV4,
} from "../../src/foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../src/foundation/schema/runtime-json-schema.js";

/**
 * 测试支撑：合法的品牌值与合法的请求从哪里来（open-items L22，裁定 9）。
 *
 * 生成类型里的标识与摘要带品牌。夹具里一个合法的值来自系统返回的结果、领域构造器
 * （`parseWakeflowDurableIdOfKind`、`parseSha256Digest`），或这里的两个小构造器；不用更宽的类型，
 * 也不强转。非法的值不经过这里：它们留在 `unknown` / `JsonValue`，喂给工具的
 * `X_TOOL.run(host, value, execution)`（`value: unknown`）。
 */

/**
 * 没有领域解析器的前缀 UUID（宿主文本，例如 Claude 桌面会话 id `local_<uuid v4>`）：核对前缀，UUID 部分
 * 走 foundation 的唯一规则，再由品牌族的构造器组成。
 */
export function fixturePrefixedId<Prefix extends string>(
  prefix: Prefix,
  text: string,
): PrefixedUuidV4<Prefix> {
  const head = `${prefix}_`;
  if (!text.startsWith(head)) throw new Error(`Expected a ${prefix}_<uuid v4> fixture value.`);
  return prefixUuidV4(prefix, parseUuidV4(text.slice(head.length), "$fixture"));
}

/**
 * 测试里临时写的 Schema（或从生成 Schema 摘出的一支）不对应生成类型：Ajv 接受的值至少是 JSON 值，所以
 * 把它配成 `JsonValue` 总是对的。生产代码里的 Schema 只由生成器与类型配对（品牌强转守卫只管 `src`）。
 */
export function jsonValueSchema(
  schema: Readonly<Record<string, unknown>>,
): RuntimeJsonSchema<JsonValue> {
  return schema as RuntimeJsonSchema<JsonValue>;
}

/** 一份合法请求经工具自己的解析器得到：与生产同一次 Schema 运行，结果就是带品牌的请求类型。 */
export function fixtureRequest<Request>(
  parse: (value: JsonValue) => Request,
  value: unknown,
): Request {
  return parse(parseJsonValue(value, "$fixture"));
}
