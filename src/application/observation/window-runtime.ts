import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import { compareWakeflowArtifactVersions } from "../../kernel/wakeflow-artifact-identity.js";

/**
 * Wakeflow Application / Observation：绑定窗口的运行身份（ADR-0017 D3，§13.161；版本轴 1.2 计划 §3.6 C6）。
 *
 * 1.4.10 起它在这里：status 与登记工具的 inspect 都要知道一个窗口是不是"版本旧了"（窗口判断第 7 行），两个能力
 * 切片互不引用，规则只能放在两边都引得到的这一层。规则本身没有变。
 */

export interface WindowRuntimeView {
  readonly status: "unregistered" | "unverified" | "stale";
  readonly reason:
    | "host-runtime-association-unavailable"
    | "binding-unavailable"
    | "session-started-under-older-artifact"
    | null;
}

export interface WindowRuntimeInput {
  readonly bound: boolean;
  readonly bindingsObserved: boolean;
  /** 宿主画像声明的过期判定方式（`surfaces.runtimeStaleness`）。 */
  readonly staleness: "session-start-observer-digest" | "unverified";
  /** 本进程制品的 `version`：绑定会话的启动版本低于它即 stale，可跨宿主比；null 时不比版本。 */
  readonly serverVersion: string | null;
  /**
   * 绑定宿主的制品现在磁盘上的 manifest 摘要——窗口重启后会加载的那份。只有本宿主自己的进程读得到，
   * 对端宿主的条目为 null（R-ROOT-04）：对端制品是另一份构建，摘要天然不同，不是过期。
   */
  readonly installedManifestDigest: Sha256Digest | null;
  /** 绑定会话最近一条 session-start 记录的观察器摘要。 */
  readonly sessionStartObserverManifestDigest: Sha256Digest | null;
  /** 同一条 session-start 记录的制品版本；早于版本轴的记录为 null。 */
  readonly sessionStartArtifactVersion: string | null;
}

/**
 * hook 记录只标识观察器，不证明窗口的 MCP 或指令已重载，所以绑定窗口缺省是 unverified。宿主声明可按启动记录
 * 判定时，先比版本：会话最近一次启动记录的版本低于本进程 ⇒ 那个会话没有在更新之后重启过，报 stale；高于本进程
 * ⇒ 过期的是服务进程（`superseded`），窗口不标 stale。版本相等或记录没有版本时再比摘要，而且只在绑定宿主的制品
 * 摘要读得到时比（本宿主）；对端宿主一律 unverified。反方向（启动记录新 ⇒ 已重载）仍不成立，所以 current 从不
 * 被断言。
 */
export function deriveWindowRuntime(
  input: Readonly<WindowRuntimeInput>,
): Readonly<WindowRuntimeView> {
  if (!input.bound) {
    return input.bindingsObserved
      ? Object.freeze({ status: "unregistered", reason: null })
      : Object.freeze({ status: "unverified", reason: "binding-unavailable" });
  }
  const unverified = Object.freeze({
    status: "unverified" as const,
    reason: "host-runtime-association-unavailable" as const,
  });
  if (input.staleness !== "session-start-observer-digest") return unverified;
  const stale = Object.freeze({
    status: "stale" as const,
    reason: "session-started-under-older-artifact" as const,
  });
  if (input.serverVersion !== null && input.sessionStartArtifactVersion !== null) {
    const order = compareWakeflowArtifactVersions(
      input.sessionStartArtifactVersion,
      input.serverVersion,
    );
    if (order < 0) return stale;
    if (order > 0) return unverified;
  }
  if (
    input.installedManifestDigest !== null &&
    input.sessionStartObserverManifestDigest !== null &&
    input.sessionStartObserverManifestDigest !== input.installedManifestDigest
  ) {
    return stale;
  }
  return unverified;
}
