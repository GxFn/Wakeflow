import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { wakeflowSupportMemoryRequestModel, } from "./wakeflow-support-memory-inspection.js";
/** Support memory 发布与恢复失败的稳定、脱敏错误。 */
export class WakeflowSupportMemoryPublicationError extends ModuleError {
    static code = "wakeflow-support-memory-publication";
}
export const failWakeflowSupportMemoryPublication = failWith(WakeflowSupportMemoryPublicationError);
/** 已类型化的发布请求换成执行用的形状；program 一致性与 surface 检查的失败原样穿出。 */
export function wakeflowSupportMemoryPublicationRequestModel(value) {
    return wakeflowSupportMemoryRequestModel(value, undefined);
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
