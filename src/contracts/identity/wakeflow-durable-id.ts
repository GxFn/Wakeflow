import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import {
  createUuidV4,
  type PrefixedUuidV4,
  parseUuidV4,
  prefixUuidV4,
  type UuidV4,
  UuidV4Error,
} from "../../foundation/identity/uuid-v4.js";
// biome-ignore-start lint/style/noExportedImports: 手写 src 里唯一的转出口——生成的标识种类表只经本模块对外（没有别的模块读那份生成文件，foundation 也不得读 contracts/generated/identity），本模块不另存第二份清单。
import {
  WAKEFLOW_DURABLE_ID_KINDS,
  type WakeflowDurableIdKind,
} from "../generated/identity/wakeflow-durable-id-kind.generated.js";
// biome-ignore-end lint/style/noExportedImports: 转出口的范围到此。

/**
 * Wakeflow Contracts / Identity：应用级持久类型化身份。
 *
 * 本模块使用 Wakeflow 应用合同 Schema 单向生成的活动持久标识类别词汇，并负责
 * 生成、解析 `<kind>_<lowercase UUIDv4>` 以及授予 TypeScript 品牌类型。它只返回
 * 词法事实，不查找实体、状态或文件，也不判断引用权限或集合范围内的标识唯一性。
 *
 * Binding、Lease、Locator、Pod 操作、Workspace 变更和临时身份具有不同生命周期
 * 和职责所有者，不会仅因字符串外形相似而并入活动持久标识词汇。未来业务 kind
 * 只有在拥有真实 producer、consumer 和持久字段时才进入本合同。
 */

/** 对外转交 Schema 派生词汇（理由在上面的导入处）。 */
export type { WakeflowDurableIdKind };
export { WAKEFLOW_DURABLE_ID_KINDS };

const WAKEFLOW_DURABLE_ID_KIND_SET: ReadonlySet<string> = new Set(WAKEFLOW_DURABLE_ID_KINDS);

/**
 * 已生成或严格解析的 Wakeflow 持久身份。
 *
 * 泛型参数保留标识类别；例如 Program ID 不能赋给 Window ID。它是 foundation 前缀 UUID 品牌族的别名
 * （open-items L22）：生成代码从 Schema 的 `^<kind>_<uuid v4>$` 推出同一个类型，所以入口 Schema 校验
 * 过的请求字段不经解析、也不经强转就是这个类型。
 */
export type WakeflowDurableId<K extends WakeflowDurableIdKind = WakeflowDurableIdKind> =
  PrefixedUuidV4<K>;

/**
 * 一个持久身份的冻结词法事实。
 *
 * 条件类型把类别联合分配为判别联合；检查 `kind` 后，`value` 会同步收窄为
 * 对应的 WakeflowDurableId，而 uuid 始终保留底层 UuidV4 品牌。
 */
export type ParsedWakeflowDurableId<K extends WakeflowDurableIdKind = WakeflowDurableIdKind> =
  K extends WakeflowDurableIdKind
    ? Readonly<{
        kind: K;
        uuid: UuidV4;
        value: WakeflowDurableId<K>;
      }>
    : never;

/** Wakeflow 持久身份失败的稳定分类。 */
export type WakeflowDurableIdErrorReason =
  | "format"
  | "kind-unknown"
  | "uuid-format"
  | "kind-mismatch";

/**
 * Wakeflow 持久身份词法失败的稳定错误。
 *
 * 错误不回显 ID、UUID 或未知类别。底层随机源失败仍保持 `UuidV4Error`，不会被
 * 伪装成本层的格式错误。
 */
export class WakeflowDurableIdError extends ModuleError<WakeflowDurableIdErrorReason> {
  static override readonly code = "wakeflow-durable-id";
}

const fail: Fail<WakeflowDurableIdErrorReason> = failWith(WakeflowDurableIdError);

function normalizeErrorPath(path: unknown): string {
  return typeof path === "string" && path.length > 0 ? path : "$";
}

function isWakeflowDurableIdKind(value: unknown): value is WakeflowDurableIdKind {
  return typeof value === "string" && WAKEFLOW_DURABLE_ID_KIND_SET.has(value);
}

function parseWakeflowDurableIdKind(value: unknown, path: string): WakeflowDurableIdKind {
  if (!isWakeflowDurableIdKind(value)) fail("kind-unknown", path);
  return value;
}

function parseUuidComponent(value: unknown, path: string): UuidV4 {
  try {
    return parseUuidV4(value, path);
  } catch (error: unknown) {
    if (error instanceof UuidV4Error) fail("uuid-format", path, error);
    throw error;
  }
}

function parseDurableId(value: unknown, path: string): ParsedWakeflowDurableId {
  if (typeof value !== "string") fail("format", path);

  const separatorIndex = value.indexOf("_");
  if (separatorIndex <= 0 || separatorIndex !== value.lastIndexOf("_")) {
    fail("format", path);
  }

  const kind = parseWakeflowDurableIdKind(value.slice(0, separatorIndex), path);
  const uuid = parseUuidComponent(value.slice(separatorIndex + 1), path);

  // 记录只携带已验证的字符串事实；冻结后调用方无法改写 kind 与 value 的关联。
  return Object.freeze({
    kind,
    uuid,
    value: prefixUuidV4(kind, uuid),
  }) as ParsedWakeflowDurableId;
}

/**
 * 创建指定类别的 Wakeflow 持久标识。
 *
 * 函数在生成随机数前复验标识类别。省略 `uuid` 时使用 `uuid-v4` 的 Node.js 随机源；
 * 确定性调用应显式传入已经由 `createUuidV4` 或 `parseUuidV4` 授予品牌类型的
 * `UuidV4`，本层不重复暴露 UUID 工厂。
 */
export function createWakeflowDurableId<K extends WakeflowDurableIdKind>(
  kind: K,
  uuid?: UuidV4,
): WakeflowDurableId<K> {
  parseWakeflowDurableIdKind(kind, "$kind");
  const admittedUuid = uuid === undefined ? createUuidV4() : parseUuidComponent(uuid, "$uuid");

  return prefixUuidV4(kind, admittedUuid);
}

/**
 * 解析任意已知类别的 Wakeflow 持久标识，返回冻结的判别词法事实。
 *
 * 本函数不执行字符串强制转换，也不会把绑定、租约或操作 ID 当作
 * 未知持久标识类别的兼容别名。
 */
export function parseWakeflowDurableId(
  value: unknown,
  errorPath?: string,
): ParsedWakeflowDurableId {
  return parseDurableId(value, normalizeErrorPath(errorPath));
}

/**
 * 解析并收窄为调用方要求的唯一类别，直接返回对应的品牌字符串。
 *
 * 这是记录解析器最常用的入口；`kind` 不一致时不会返回宽泛 ID，也不查找
 * 目标实体是否存在。
 */
export function parseWakeflowDurableIdOfKind<K extends WakeflowDurableIdKind>(
  value: unknown,
  expectedKind: K,
  errorPath?: string,
): WakeflowDurableId<K> {
  const path = normalizeErrorPath(errorPath);
  const admittedExpectedKind = parseWakeflowDurableIdKind(expectedKind, "$expectedKind");
  const parsed = parseDurableId(value, path);
  if (parsed.kind !== admittedExpectedKind) fail("kind-mismatch", path);

  return prefixUuidV4(expectedKind, parsed.uuid);
}

/**
 * 同 `parseWakeflowDurableIdOfKind`，词法不合时返回 null 而不是抛出。给没有 Schema 证明、杂项本应跳过的
 * 来源：目录名、文件名、逐项手读的清单字段。品牌在这一次解析处取得，之后的路径与比较都收带品牌的值（L22）。
 */
export function parseWakeflowDurableIdOfKindOrNull<K extends WakeflowDurableIdKind>(
  value: unknown,
  expectedKind: K,
): WakeflowDurableId<K> | null {
  try {
    return parseWakeflowDurableIdOfKind(value, expectedKind);
  } catch (error: unknown) {
    if (error instanceof WakeflowDurableIdError) return null;
    throw error;
  }
}
