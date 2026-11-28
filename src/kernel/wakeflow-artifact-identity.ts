import { computeSha256Digest, type Sha256Digest } from "../foundation/crypto/sha256.js";
import { decodeUtf8 } from "../foundation/text/utf8.js";

/**
 * Wakeflow Kernel / 制品身份的两条轴（§13.127；1.2 计划 §3.6 C6；open-items V6、W14）。
 *
 * 一份制品由根下 `artifact-manifest.json` 标识。摘要轴是 manifest 的字节摘要：同路径覆盖
 * （Claude Code 的就地更新）由它发现，但只能在同一宿主的进程里比——对端宿主的制品是另一份
 * 构建，摘要天然不同（R-ROOT-04）。版本轴是 manifest 的 `version`（`assets/release/version.json`
 * 的发布版本，两宿主制品同值）：按版本目录并存的安装（Codex 缓存）只有它能发现，而且可以跨宿主比。
 * 版本只按主、次、补丁的数值序排序；预发布或构建后缀被接受但不参与排序，同主次补丁的两份制品
 * 再比摘要。读不出或形状不对一律 null——"不知道"从不冒充"一致"。
 */

export const WAKEFLOW_ARTIFACT_MANIFEST_FILE_NAME = "artifact-manifest.json" as const;

/** `主.次.补丁`，各段至多十位、不带前导零；可选的 `-预发布` 或 `+构建` 后缀至多 48 个字符。 */
const ARTIFACT_VERSION_PATTERN =
  /^(0|[1-9]\d{0,9})\.(0|[1-9]\d{0,9})\.(0|[1-9]\d{0,9})(?:[-+][0-9A-Za-z][0-9A-Za-z.+-]{0,47})?$/u;

export function isWakeflowArtifactVersion(value: unknown): value is string {
  return typeof value === "string" && ARTIFACT_VERSION_PATTERN.test(value);
}

function versionNumbers(version: string): readonly [number, number, number] {
  const match = ARTIFACT_VERSION_PATTERN.exec(version);
  if (match === null) throw new TypeError("artifact-version");
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/**
 * 主、次、补丁的数值序：左小于右为 -1，相等为 0，左大于右为 1。后缀不参与。
 * 两个参数都必须是 `isWakeflowArtifactVersion` 接受的文本；调用方在边界先判定。
 */
export function compareWakeflowArtifactVersions(left: string, right: string): -1 | 0 | 1 {
  const a = versionNumbers(left);
  const b = versionNumbers(right);
  for (let index = 0; index < 3; index += 1) {
    const l = a[index] as number;
    const r = b[index] as number;
    if (l < r) return -1;
    if (l > r) return 1;
  }
  return 0;
}

/** 一组可能缺席的版本里最高的一个（按数值序，首个达到最高者胜出）；没有可比的版本为 null。 */
export function newestWakeflowArtifactVersion(versions: Iterable<string | null>): string | null {
  let newest: string | null = null;
  for (const version of versions) {
    if (version === null || !isWakeflowArtifactVersion(version)) continue;
    if (newest === null || compareWakeflowArtifactVersions(version, newest) > 0) newest = version;
  }
  return newest;
}

/**
 * 写者戳（C11，计划 §3.6）：写出一条持久记录的构建在制品清单里的发布版本与清单字节摘要。组合根从本进程的
 * 制品身份映射一次，随每次调用的执行选项交给持久写入；Demand 提交、维护意图与日志都盖同一种戳，读回各自
 * 准入（读不出的记录按没有戳处理）。它不是签名，也不授权任何执行。
 */
export interface WakeflowArtifactWriterStamp {
  readonly version: string;
  readonly manifestDigest: Sha256Digest;
}

export interface WakeflowArtifactManifestIdentity {
  /** manifest 的 `version`；缺席、不是文本或形状不对为 null。 */
  readonly version: string | null;
  /** manifest 字节的摘要。 */
  readonly manifestDigest: Sha256Digest;
}

/**
 * 从 manifest 字节解析身份：摘要总是有的；`version` 要是合法版本文本，否则为 null。
 * manifest 不是 JSON 对象时只剩摘要——旧制品或被改坏的 manifest 不让读它的进程失败。
 */
export function parseWakeflowArtifactManifestIdentity(
  bytes: Uint8Array,
): Readonly<WakeflowArtifactManifestIdentity> {
  const manifestDigest = computeSha256Digest(bytes, "$artifactManifest");
  let version: string | null = null;
  try {
    const parsed: unknown = JSON.parse(decodeUtf8(bytes, "$artifactManifest"));
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      const candidate = (parsed as { readonly version?: unknown }).version;
      if (isWakeflowArtifactVersion(candidate)) version = candidate;
    }
  } catch {
    version = null;
  }
  return Object.freeze({ version, manifestDigest });
}
