import { WAKEFLOW_WINDOW_HOST_BINDING_ID_PREFIX } from "./wakeflow-typed-id-prefixes.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import {
  createUuidV4,
  type PrefixedUuidV4,
  parseUuidV4,
  prefixUuidV4,
  UuidV4Error,
  type UuidV4Factory,
} from "../../foundation/identity/uuid-v4.js";

/**
 * Wakeflow Contracts / Identity：Window Host Binding 的代际身份。
 *
 * Binding 是可替换的运行时路由事实，不是持久业务实体，因此不进入 durable ID kind
 * 词汇。每次新建或未来替换都会获得新的随机 UUIDv4；相同 Agent observation 的幂等
 * 重放继续返回已经提交的 bindingId，不重新分配。
 */

/** `window_binding_<uuid v4>`：foundation 前缀 UUID 品牌族的成员，Schema 的同一条 pattern 推出同一个类型。 */
export type WakeflowWindowHostBindingId = PrefixedUuidV4<
  typeof WAKEFLOW_WINDOW_HOST_BINDING_ID_PREFIX
>;

const BINDING_ID_HEAD = `${WAKEFLOW_WINDOW_HOST_BINDING_ID_PREFIX}_`;

type WakeflowWindowHostBindingIdErrorReason = "format" | "factory";

/** Binding ID 解析或创建失败的稳定、脱敏错误。 */
export class WakeflowWindowHostBindingIdError extends ModuleError<WakeflowWindowHostBindingIdErrorReason> {
  static override readonly code = "wakeflow-window-host-binding-id";
}

const fail: Fail<WakeflowWindowHostBindingIdErrorReason> = failWith(
  WakeflowWindowHostBindingIdError,
);

/** 严格解析一个 Window Host Binding 代际 ID。 */
export function parseWakeflowWindowHostBindingId(
  value: unknown,
  path = "$bindingId",
): WakeflowWindowHostBindingId {
  if (typeof value !== "string" || !value.startsWith(BINDING_ID_HEAD)) {
    fail("format", path);
  }
  try {
    return prefixUuidV4(
      WAKEFLOW_WINDOW_HOST_BINDING_ID_PREFIX,
      parseUuidV4(value.slice(BINDING_ID_HEAD.length), path),
    );
  } catch (error: unknown) {
    if (error instanceof UuidV4Error) fail("format", path, error);
    throw error;
  }
}

/** 同 `parseWakeflowWindowHostBindingId`，词法不合时返回 null 而不是抛出：给用自己的原因拒绝的调用方。 */
export function parseWakeflowWindowHostBindingIdOrNull(
  value: unknown,
): WakeflowWindowHostBindingId | null {
  try {
    return parseWakeflowWindowHostBindingId(value);
  } catch (error: unknown) {
    if (error instanceof WakeflowWindowHostBindingIdError) return null;
    throw error;
  }
}

/** 使用密码学 UUIDv4 源创建新的 Binding 代际 ID。 */
export function createWakeflowWindowHostBindingId(
  uuidFactory?: UuidV4Factory,
): WakeflowWindowHostBindingId {
  try {
    const uuid = uuidFactory === undefined ? createUuidV4() : createUuidV4(uuidFactory);
    return parseWakeflowWindowHostBindingId(`${BINDING_ID_HEAD}${uuid}`);
  } catch (error: unknown) {
    if (error instanceof UuidV4Error || error instanceof WakeflowWindowHostBindingIdError) {
      fail("factory", "$uuidFactory", error);
    }
    throw error;
  }
}
