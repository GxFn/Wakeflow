import { randomUUID } from "node:crypto";

import { UUID_V4_PATTERN_SOURCE } from "../../contracts/generated/foundation/uuid-v4.generated.js";
import { computeSha256Hex } from "../crypto/sha256.js";
import { type Fail, failWith, ModuleError } from "../error/module-error.js";
import { encodeUtf8 } from "../text/utf8.js";

/**
 * Wakeflow Foundation / Identity：规范化 UUIDv4 词法与生成。
 *
 * 本模块只负责 RFC 9562 UUID 版本 4 的基础标识能力：接受唯一的小写文本表示、
 * 授予 TypeScript 品牌类型，并通过 Node.js 密码学随机源创建新值。
 * 它不添加 Wakeflow 类型前缀、不判断集合唯一性，也不决定实体生命周期、引用
 * 存在性或业务权限。
 *
 * RFC 允许解析器接受大小写差异；Wakeflow 在持久化协议中主动收窄为小写形式，
 * 避免同一 UUID 出现多个文本别名。词法规则只有一份：`uuid-v4.schema.json`，本模块用它生成的正则源，
 * Schema 生成器凭同一条规则给 `^<uuid v4>$` 与 `^<prefix>_<uuid v4>$` 节点品牌类型（open-items L22）。
 */

const UUID_V4_TEXT_LENGTH = 36;
const UUID_V4_PATTERN = new RegExp(UUID_V4_PATTERN_SOURCE, "u");

/** 去掉两端锚点；片段里没有 `|`，所以拼在前后缀之间时匹配的还是同一个集合。 */
function unanchoredPatternBody(source: string): string {
  if (!source.startsWith("^") || !source.endsWith("$") || source.includes("|")) {
    throw new TypeError("the generated UUID v4 pattern source is not an anchored sequence");
  }
  return source.slice(1, -1);
}

/**
 * 不带锚点的 UUIDv4 词法片段：文件名与行文法把它拼进自己的正则（`^requirement_${…}\.json$`），规则仍只有
 * Schema 那一份（open-items L22 裁定 2）。裸标识不拼正则，用标识自己的解析器。
 */
export const UUID_V4_PATTERN_BODY = unanchoredPatternBody(UUID_V4_PATTERN_SOURCE);

declare const UUID_V4_BRAND: unique symbol;
declare const PREFIXED_UUID_V4_BRAND: unique symbol;

/** 已生成或严格解析的规范化小写 UUIDv4。 */
export type UuidV4 = string & {
  readonly [UUID_V4_BRAND]: "UuidV4";
};

/**
 * `<prefix>_<规范小写 UUIDv4>`：一条词法规则，前缀就是品牌参数。持久身份、窗口绑定 id、维护操作 id
 * 都是它的别名，生成代码从 Schema 的 pattern 推出它，所以 Schema 校验过的字段直接就是这个类型。
 */
export type PrefixedUuidV4<Prefix extends string> = `${Prefix}_${string}` & {
  readonly [PREFIXED_UUID_V4_BRAND]: Prefix;
};

/** 由前缀与一个已准入的 UUIDv4 组成带前缀的身份；前缀的词汇与所有者由调用方负责。 */
export function prefixUuidV4<Prefix extends string>(
  prefix: Prefix,
  uuid: UuidV4,
): PrefixedUuidV4<Prefix> {
  return `${prefix}_${uuid}` as PrefixedUuidV4<Prefix>;
}

/**
 * UUIDv4 的可注入生成源。
 *
 * 注入只用于确定性测试或明确替换随机源；返回类型仍会在运行时重新验证，不能
 * 依靠 TypeScript 声明绕过词法合同。
 */
export type UuidV4Factory = () => string;

/** UUIDv4 基础能力失败的稳定分类。 */
export type UuidV4ErrorReason =
  | "format"
  | "factory-failure"
  | "factory-result"
  | "derivation-input";

/**
 * UUIDv4 词法与生成失败的稳定错误。
 *
 * 错误只暴露能力代码、失败分类和调用方结构路径；不会回显候选 UUID、生成源
 * 异常、调用栈或原因链。
 */
export class UuidV4Error extends ModuleError<UuidV4ErrorReason> {
  static override readonly code = "wakeflow-uuid-v4";
}

function normalizeErrorPath(path: unknown): string {
  return typeof path === "string" && path.length > 0 ? path : "$";
}

const fail: Fail<UuidV4ErrorReason> = failWith(UuidV4Error);

function isCanonicalUuidV4(value: unknown): value is string {
  return (
    typeof value === "string" && value.length === UUID_V4_TEXT_LENGTH && UUID_V4_PATTERN.test(value)
  );
}

/**
 * 严格解析规范化小写 UUIDv4，不执行字符串强制转换。
 *
 * 版本半字节必须为 `4`，变体高位必须为 RFC `10xx`。大写、空白、URN、花括号、
 * 其他 UUID 版本、NIL 和 MAX 都不会作为等价别名被接受。
 */
export function parseUuidV4(value: unknown, errorPath?: string): UuidV4 {
  const path = normalizeErrorPath(errorPath);
  if (!isCanonicalUuidV4(value)) fail("format", path);

  // 字符串已经通过完整词法、版本与变体校验；此处只恢复该事实的类型品牌。
  return value as UuidV4;
}

/**
 * 创建一个新的规范化 UUIDv4。
 *
 * 默认生成源是 Node.js `crypto.randomUUID()`。可注入生成源是明确的依赖注入点：
 * 函数恰好调用一次，异常统一映射，返回值仍须重新满足完整 UUIDv4 合同。
 */
export function createUuidV4(uuidFactory: UuidV4Factory = randomUUID): UuidV4 {
  let value: unknown;
  try {
    value = uuidFactory();
  } catch {
    fail("factory-failure", "$uuidFactory");
  }

  if (!isCanonicalUuidV4(value)) {
    fail("factory-result", "$uuidFactory");
  }
  return value as UuidV4;
}

function isDerivationText(value: unknown): value is string {
  return typeof value === "string" && !value.includes("\u0000") && value.isWellFormed();
}

/**
 * 由命名空间与若干片段确定性派生一个 UUID v4 形状的值。
 *
 * 同一命名空间与同一输入永远得到同一个 UUID，因此重试与重算不会造出第二个身份；
 * 输出仍满足版本位与变体位，与随机分配的 UUID 共用同一词法合同。
 */
export function deriveUuidV4(namespace: string, ...parts: readonly string[]): UuidV4 {
  if (!isDerivationText(namespace) || namespace.length === 0) {
    fail("derivation-input", "$namespace");
  }
  for (const [index, part] of parts.entries()) {
    if (!isDerivationText(part)) fail("derivation-input", `$parts/${index}`);
  }
  const hex = computeSha256Hex(encodeUtf8([namespace, ...parts].join("\u0000")));
  const digits = hex.slice(0, 32).split("");
  digits[12] = "4";
  const variant = Number.parseInt(digits[16] ?? "0", 16);
  digits[16] = ((variant & 0x3) | 0x8).toString(16);
  const flat = digits.join("");
  return parseUuidV4(
    [
      flat.slice(0, 8),
      flat.slice(8, 12),
      flat.slice(12, 16),
      flat.slice(16, 20),
      flat.slice(20, 32),
    ].join("-"),
    "$derived",
  );
}
