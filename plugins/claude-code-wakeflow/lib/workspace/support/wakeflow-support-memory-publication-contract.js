import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { WakeflowSupportMemoryInspectionError, wakeflowSupportMemoryRequestModel, } from "./wakeflow-support-memory-inspection.js";
/** Support memory 发布与恢复失败的稳定、脱敏错误。 */
export class WakeflowSupportMemoryPublicationError extends ModuleError {
    static code = "wakeflow-support-memory-publication";
}
export const failWakeflowSupportMemoryPublication = failWith(WakeflowSupportMemoryPublicationError);
/** 已类型化的发布请求换成执行用的形状；program 一致性与 surface 检查失败归为本模块的 `input`。 */
export function wakeflowSupportMemoryPublicationRequestModel(value) {
    try {
        return wakeflowSupportMemoryRequestModel(value, undefined);
    }
    catch (error) {
        if (error instanceof WakeflowSupportMemoryInspectionError) {
            failWakeflowSupportMemoryPublication("input", error.path, error);
        }
        throw error;
    }
}
export function wakeflowSupportMemoryInspectionRequest(request, signal) {
    return Object.freeze({
        currentConfig: request.currentConfig,
        expectedCurrentConfigDigest: request.currentConfigDigest,
        desiredConfig: request.desiredConfig,
        expectedDesiredConfigDigest: request.desiredConfigDigest,
        profile: request.profile,
        expectedCatalogDigest: request.catalog.catalogDigest,
        surfaceId: request.surfaceId,
        ...(signal === undefined ? {} : { signal }),
    });
}
