import { throwIfAborted } from "../../foundation/node/abort-signal.js";
import { deriveWakeflowExternalInstructionAuthorities, WAKEFLOW_EXTERNAL_INSTRUCTION_FILE_MODE, wakeflowExternalInstructionInspectionOf, wakeflowExternalInstructionManagedBlockFileRequest, wakeflowExternalInstructionRequestModel, } from "./wakeflow-external-instruction-inspection.js";
import { recomposeWakeflowManagedBlockFile, } from "./wakeflow-managed-block-file.js";
/**
 * 在调用方持有的维护事务内重推导并幂等创建或 CAS 替换外部根里的 Wakeflow 托管块。请求、正文权威与
 * 通用托管块文件 owner 的失败原样穿出：执行它的维护步骤把任何模块失败当作这一步失败。
 */
export async function recomposeWakeflowExternalInstruction(root, requestValue, { signal } = {}) {
    throwIfAborted(signal);
    const request = wakeflowExternalInstructionRequestModel(requestValue, signal);
    const authorities = deriveWakeflowExternalInstructionAuthorities(request);
    const receipt = await recomposeWakeflowManagedBlockFile(root, wakeflowExternalInstructionManagedBlockFileRequest(request, authorities, signal), { createMode: WAKEFLOW_EXTERNAL_INSTRUCTION_FILE_MODE });
    return Object.freeze({
        disposition: receipt.disposition,
        effect: receipt.effect,
        inspection: wakeflowExternalInstructionInspectionOf(request, authorities, receipt.inspection),
    });
}
