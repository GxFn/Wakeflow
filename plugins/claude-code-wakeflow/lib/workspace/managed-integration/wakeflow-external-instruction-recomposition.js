import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { throwIfAborted } from "../../foundation/node/abort-signal.js";
import { deriveWakeflowExternalInstructionAuthorities, WAKEFLOW_EXTERNAL_INSTRUCTION_FILE_MODE, WakeflowExternalInstructionInspectionError, wakeflowExternalInstructionInspectionOf, wakeflowExternalInstructionManagedBlockFileRequest, wakeflowExternalInstructionRequestModel, } from "./wakeflow-external-instruction-inspection.js";
import { recomposeWakeflowManagedBlockFile, WakeflowManagedBlockFileError, } from "./wakeflow-managed-block-file.js";
/** 外部指令重组失败的稳定、脱敏错误。 */
export class WakeflowExternalInstructionRecompositionError extends ModuleError {
    static code = "wakeflow-external-instruction-recomposition";
}
const fail = failWith(WakeflowExternalInstructionRecompositionError);
function requestModel(value, signal) {
    try {
        return wakeflowExternalInstructionRequestModel(value, signal);
    }
    catch (error) {
        if (error instanceof WakeflowExternalInstructionInspectionError) {
            fail("input", error.path, error);
        }
        throw error;
    }
}
function deriveAuthorities(request) {
    try {
        return deriveWakeflowExternalInstructionAuthorities(request);
    }
    catch (error) {
        if (error instanceof WakeflowExternalInstructionInspectionError) {
            fail("input", error.path, error);
        }
        throw error;
    }
}
/** 通用 owner 的失败映射回外部指令重组的词汇：读取类问题统一为 source-invalid，容量统一为 capacity。 */
function mapManagedBlockFileError(error) {
    switch (error.reason) {
        case "input":
            return fail("input", error.path);
        case "unsupported-platform":
        case "root-scope":
        case "root-policy":
        case "conflict":
        case "recovery-required":
        case "effect-failure":
        case "commit-uncertain":
            return fail(error.reason, error.path);
        case "source-capacity":
            return fail("capacity", "$source");
        case "target-capacity":
            return fail("capacity", "$target");
        default:
            return fail("source-invalid", "$source");
    }
}
/**
 * 在调用方持有的维护事务内重推导并幂等创建或 CAS 替换外部根里的 Wakeflow 托管块。
 */
export async function recomposeWakeflowExternalInstruction(root, requestValue, { signal } = {}) {
    throwIfAborted(signal);
    const request = requestModel(requestValue, signal);
    const authorities = deriveAuthorities(request);
    let receipt;
    try {
        receipt = await recomposeWakeflowManagedBlockFile(root, wakeflowExternalInstructionManagedBlockFileRequest(request, authorities, signal), { createMode: WAKEFLOW_EXTERNAL_INSTRUCTION_FILE_MODE });
    }
    catch (error) {
        if (error instanceof WakeflowManagedBlockFileError)
            mapManagedBlockFileError(error);
        throw error;
    }
    return Object.freeze({
        disposition: receipt.disposition,
        effect: receipt.effect,
        inspection: wakeflowExternalInstructionInspectionOf(request, authorities, receipt.inspection),
    });
}
