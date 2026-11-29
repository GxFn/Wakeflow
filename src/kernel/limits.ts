import { encodeCanonicalJson } from "../foundation/data/canonical-json.js";
import type { JsonValue } from "../foundation/data/json-value.js";
import { fail } from "./error.js";

/**
 * Wakeflow Kernel / Limits：公共请求与结果的上限表（ADR-0013 决定 C 与节点评估 C3）。
 *
 * 每个上限以用途命名而不是以工具命名。hook 观察记录、活动投影与 hook 目录等存储上限
 * 由各自的所有者模块定义，不在此表中。
 * 字节上限按规范 JSON 编码后的字节数度量。
 */

export const WAKEFLOW_LIMITS = Object.freeze({
  /** 公共工具请求的规范 JSON 字节数。 */
  publicRequestBytes: 2 * 1024 * 1024,
  /**
   * 公共工具结果的规范 JSON 字节数。planRef 已以"原请求即引用"的形式落地（publication-transaction），
   * 现场最大的结果约 32 KiB，4 MiB 是对投影回归有意义的上限（§13.165 K7）；按工具的预算归 Q12。
   */
  publicResultBytes: 4 * 1024 * 1024,
} as const);

/**
 * Demand 根与归档负载共用的树容量（复审 G12）：归档"超出即拒绝、不做部分归档"，所以能记录进 Demand 根的
 * 证据成员必须先受同一上限约束——证据的单文件上限由这里推导，不能大于归档能收的单文件。
 */
export const WAKEFLOW_DEMAND_TREE_CAPACITY = Object.freeze({
  maximumEntries: 8192,
  maximumDepth: 24,
  maximumFiles: 4096,
  maximumFileBytes: 16 * 1024 * 1024,
  maximumTotalBytes: 256 * 1024 * 1024,
} as const);

export type WakeflowLimitName = keyof typeof WAKEFLOW_LIMITS;

type WakeflowByteLimitName = Extract<WakeflowLimitName, "publicRequestBytes" | "publicResultBytes">;

/**
 * 字节上限名到失败的映射是显式的，码与原因写成字面量元组（拒绝参考只看得见字面量，批 6a）：请求与工具
 * 结果超限是 `capacity-exceeded`，公共边界上已编码的文本超限是 `output-boundary`。
 */
const BYTE_LIMIT_REFUSALS: Readonly<
  Record<WakeflowByteLimitName, readonly ["capacity-exceeded", string]>
> = Object.freeze({
  publicRequestBytes: ["capacity-exceeded", "public-request-bytes"],
  publicResultBytes: ["capacity-exceeded", "public-result-bytes"],
});
const BYTE_LIMIT_BOUNDARY_FAILURES: Readonly<
  Record<WakeflowByteLimitName, readonly ["output-boundary", string]>
> = Object.freeze({
  publicRequestBytes: ["output-boundary", "public-request-bytes"],
  publicResultBytes: ["output-boundary", "public-result-bytes"],
});

/** 度量一个已准入 JSON 值的规范编码字节数。 */
export function measureCanonicalBytes(value: JsonValue, path = "$"): number {
  return encodeCanonicalJson(value, path).byteLength;
}

/** 规范 JSON 字节数超过命名上限即以 `capacity-exceeded` 失败。 */
export function assertWithinByteLimit(
  value: JsonValue,
  limit: WakeflowByteLimitName,
  path = "$",
): void {
  if (measureCanonicalBytes(value, path) > WAKEFLOW_LIMITS[limit]) {
    fail(...BYTE_LIMIT_REFUSALS[limit], path);
  }
}

/** 已编码的规范 JSON 文本超过字节上限即以 `output-boundary` 失败；用于公共边界。 */
export function assertCanonicalTextWithinLimit(
  text: string,
  limit: WakeflowByteLimitName,
  path = "$",
): void {
  if (Buffer.byteLength(text, "utf8") > WAKEFLOW_LIMITS[limit]) {
    fail(...BYTE_LIMIT_BOUNDARY_FAILURES[limit], path);
  }
}
