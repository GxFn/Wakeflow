import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import type { JsonValue } from "../../foundation/data/json-value.js";
import type { PortableResourcePath } from "../../foundation/filesystem/portable-resource-path.js";

/**
 * Wakeflow Workspace / Host Runtime：一个宿主已发布资产的期望（F1；ADR-0020，ADR-0025 D6）。
 *
 * 宿主在 `src/hosts/<host>/` 里按自己的每一种窗口传输各给一份（随宿主值的传输条目），维护按选出的 profile
 * 发布的就是这一组；verify 的 `host-settings-assets` 与投递许可前的核对读同一份期望。放在宿主运行时这一层，
 * 宿主值才能携带它（宿主不取得 application）。
 */

/** 状态栏资产的期望字节摘要与本地设置里的期望条目（§13.94 D6）。 */
export interface WakeflowHostStatuslineAsset {
  readonly fileName: string;
  readonly digest: Sha256Digest;
  readonly settings: Readonly<{
    /** 本地设置文件（忽略的私有文件，0600）。 */
    readonly path: PortableResourcePath;
    readonly key: string;
    /** 期望条目由工作区绝对根派生：命令行带 base64url 的根（§13.94 D6）。 */
    readonly expectedEntry: (workspaceRoot: string) => JsonValue;
    /** 条目是否是 Wakeflow 自己写的（复审 T31）：不是的就是用户自己的状态行，报 `custom`、不比较。 */
    readonly ownsEntry: (entry: JsonValue) => boolean;
  }>;
}

/**
 * 状态栏资产及其设置条目（没有状态栏的传输为 null），加同一资产目录里必须在场且字节精确的伴随资产（窗口
 * 传输助手）。
 */
export interface WakeflowHostAssets {
  readonly statusline: Readonly<WakeflowHostStatuslineAsset> | null;
  readonly companions: readonly Readonly<{
    readonly fileName: string;
    readonly digest: Sha256Digest;
  }>[];
}
