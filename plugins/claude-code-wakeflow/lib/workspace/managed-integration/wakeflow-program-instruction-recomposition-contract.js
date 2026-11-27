import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { RootedDirectoryError, } from "../../foundation/filesystem/rooted-directory.js";
import { requireCurrentUserId } from "../../foundation/node/current-user.js";
import { WakeflowProgramInstructionInspectionError, wakeflowProgramInstructionRequestModel, } from "./wakeflow-program-instruction-inspection.js";
/**
 * Program Instruction 锁内重组和显式恢复共享的机械合同。
 *
 * 本模块只准入 current/desired Config 请求、根目录、短锁 recipe 与有界选项；不读取
 * 指令文件、不生成正文、不取得锁，也不发布或恢复任何资源。
 */
const WAKEFLOW_PROGRAM_INSTRUCTION_RECOMPOSITION_LOCK_TIMEOUT_MILLISECONDS = 10_000;
/** Program Instruction 重组与恢复失败的稳定、脱敏错误。 */
export class WakeflowProgramInstructionRecompositionError extends ModuleError {
    static code = "wakeflow-program-instruction-recomposition";
}
export const failWakeflowProgramInstructionRecomposition = failWith(WakeflowProgramInstructionRecompositionError);
/** 已类型化的重组请求换成执行用的形状；program 一致性检查失败归为本模块的 `input`。 */
export function wakeflowProgramInstructionRecompositionRequestModel(value) {
    try {
        return wakeflowProgramInstructionRequestModel(value, undefined);
    }
    catch (error) {
        if (error instanceof WakeflowProgramInstructionInspectionError) {
            failWakeflowProgramInstructionRecomposition("input", error.path, error);
        }
        throw error;
    }
}
export function currentWakeflowProgramInstructionRecompositionUserId() {
    return requireCurrentUserId(() => failWakeflowProgramInstructionRecomposition("unsupported-platform", "$root"));
}
export async function assertCurrentUserWakeflowProgramInstructionRoot(root, expectedUserId) {
    try {
        const node = await root.assertCurrent("$root");
        if (node.userId !== expectedUserId) {
            failWakeflowProgramInstructionRecomposition("root-policy", "$root");
        }
    }
    catch (error) {
        if (error instanceof WakeflowProgramInstructionRecompositionError) {
            throw error;
        }
        if (error instanceof RootedDirectoryError) {
            failWakeflowProgramInstructionRecomposition("root-scope", "$root", error);
        }
        throw error;
    }
}
export function wakeflowProgramInstructionInspectionRequest(request, signal) {
    return Object.freeze({
        matrix: request.matrix,
        expectedMatrixDigest: request.expectedMatrixDigest,
        profile: request.profile,
        currentConfig: request.currentConfig,
        expectedCurrentConfigDigest: request.currentConfigDigest,
        desiredConfig: request.desiredConfig,
        expectedDesiredConfigDigest: request.desiredConfigDigest,
        ...(signal === undefined ? {} : { signal }),
    });
}
export function wakeflowProgramInstructionTargetRef(request) {
    return request.profile.instructionFileName;
}
export function wakeflowProgramInstructionLockOptions({ acquireTimeoutMilliseconds = WAKEFLOW_PROGRAM_INSTRUCTION_RECOMPOSITION_LOCK_TIMEOUT_MILLISECONDS, retryDelayMilliseconds, signal, }) {
    return {
        acquireTimeoutMilliseconds,
        ...(retryDelayMilliseconds === undefined ? {} : { retryDelayMilliseconds }),
        ...(signal === undefined ? {} : { signal }),
    };
}
/** 程序指令重组锁（ADR-0033）的失败：已经提交之后的任何失败都是提交结果不确定。 */
export function mapWakeflowProgramInstructionLockError(error, committed) {
    if (committed) {
        failWakeflowProgramInstructionRecomposition("commit-uncertain", "$resourcePath");
    }
    if (error.reason === "input") {
        failWakeflowProgramInstructionRecomposition("input", error.path);
    }
    if (error.reason === "timeout") {
        failWakeflowProgramInstructionRecomposition("lock-timeout", "$lock");
    }
    failWakeflowProgramInstructionRecomposition("lock-unsafe", "$lock");
}
