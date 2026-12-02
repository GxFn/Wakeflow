import { compareWakeflowArtifactVersions } from "../../kernel/wakeflow-artifact-identity.js";
/**
 * hook 记录只标识观察器，不证明窗口的 MCP 或指令已重载，所以绑定窗口缺省是 unverified。宿主声明可按启动记录
 * 判定时，先比版本：会话最近一次启动记录的版本低于本进程 ⇒ 那个会话没有在更新之后重启过，报 stale；高于本进程
 * ⇒ 过期的是服务进程（`superseded`），窗口不标 stale。版本相等或记录没有版本时再比摘要，而且只在绑定宿主的制品
 * 摘要读得到时比（本宿主）；对端宿主一律 unverified。反方向（启动记录新 ⇒ 已重载）仍不成立，所以 current 从不
 * 被断言。
 */
export function deriveWindowRuntime(input) {
    if (!input.bound) {
        return input.bindingsObserved
            ? Object.freeze({ status: "unregistered", reason: null })
            : Object.freeze({ status: "unverified", reason: "binding-unavailable" });
    }
    const unverified = Object.freeze({
        status: "unverified",
        reason: "host-runtime-association-unavailable",
    });
    if (input.staleness !== "session-start-observer-digest")
        return unverified;
    const stale = Object.freeze({
        status: "stale",
        reason: "session-started-under-older-artifact",
    });
    if (input.serverVersion !== null && input.sessionStartArtifactVersion !== null) {
        const order = compareWakeflowArtifactVersions(input.sessionStartArtifactVersion, input.serverVersion);
        if (order < 0)
            return stale;
        if (order > 0)
            return unverified;
    }
    if (input.installedManifestDigest !== null &&
        input.sessionStartObserverManifestDigest !== null &&
        input.sessionStartObserverManifestDigest !== input.installedManifestDigest) {
        return stale;
    }
    return unverified;
}
