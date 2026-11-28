import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { RootedDirectoryError, } from "../../foundation/filesystem/rooted-directory.js";
import { requireCurrentUserId } from "../../foundation/node/current-user.js";
/**
 * Gitignore 重组与显式恢复共享的输入、错误和机械操作准入合同。
 *
 * 本模块只执行被动数据快照、规范矩阵绑定、完整 Host Profile 集合准入、POSIX 根策略
 * 和锁 recipe 准入；不读取 `.gitignore`、不取得锁、不发布字节或退休恢复残留。
 */
export const WAKEFLOW_GITIGNORE_FILE_MODE = 0o644;
const WAKEFLOW_GITIGNORE_RECOMPOSITION_LOCK_TIMEOUT_MILLISECONDS = 10_000;
/** Gitignore 重组与恢复失败的稳定、脱敏错误。 */
export class WakeflowGitignoreRecompositionError extends ModuleError {
    static code = "wakeflow-gitignore-recomposition";
}
export const failWakeflowGitignoreRecomposition = failWith(WakeflowGitignoreRecompositionError);
export function currentWakeflowGitignoreRecompositionUserId() {
    return requireCurrentUserId(() => failWakeflowGitignoreRecomposition("unsupported-platform", "$root"));
}
export async function assertCurrentUserWakeflowGitignoreRecompositionRoot(root, expectedUserId) {
    try {
        const node = await root.assertCurrent("$root");
        if (node.userId !== expectedUserId) {
            failWakeflowGitignoreRecomposition("root-policy", "$root");
        }
    }
    catch (error) {
        if (error instanceof WakeflowGitignoreRecompositionError)
            throw error;
        if (error instanceof RootedDirectoryError) {
            failWakeflowGitignoreRecomposition("root-scope", "$root", error);
        }
        throw error;
    }
}
export function wakeflowGitignoreInspectionRequest(request, signal) {
    return Object.freeze({
        matrix: request.matrix,
        expectedMatrixDigest: request.expectedMatrixDigest,
        hostProfiles: request.hostProfiles,
        ...(signal === undefined ? {} : { signal }),
    });
}
export function wakeflowGitignoreRecompositionLockOptions({ acquireTimeoutMilliseconds = WAKEFLOW_GITIGNORE_RECOMPOSITION_LOCK_TIMEOUT_MILLISECONDS, retryDelayMilliseconds, signal, }) {
    return {
        acquireTimeoutMilliseconds,
        ...(retryDelayMilliseconds === undefined ? {} : { retryDelayMilliseconds }),
        ...(signal === undefined ? {} : { signal }),
    };
}
/** `.gitignore` 重组锁（ADR-0033）的失败：已经提交之后的任何失败都是提交结果不确定。 */
export function mapWakeflowGitignoreRecompositionLockError(error, committed) {
    if (committed) {
        failWakeflowGitignoreRecomposition("commit-uncertain", "$resourcePath", error);
    }
    if (error.reason === "input") {
        failWakeflowGitignoreRecomposition("input", error.path, error);
    }
    if (error.reason === "timeout") {
        failWakeflowGitignoreRecomposition("lock-timeout", "$lock", error);
    }
    failWakeflowGitignoreRecomposition("lock-unsafe", "$lock", error);
}
