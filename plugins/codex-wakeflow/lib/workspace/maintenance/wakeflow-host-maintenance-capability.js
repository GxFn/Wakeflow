import { failWith, ModuleError } from "../../foundation/error/module-error.js";
/** 当前宿主 capability 准入失败的稳定、脱敏错误。 */
export class WakeflowHostMaintenanceCapabilityError extends ModuleError {
    static code = "wakeflow-host-maintenance-capability";
}
const fail = failWith(WakeflowHostMaintenanceCapabilityError);
/** 验证 contribution 确由当前 capability 的公开身份命名。 */
export function assertWakeflowHostMaintenanceContributionCapability(capability, contribution) {
    if (contribution.hostId !== capability.hostId ||
        contribution.capabilityId !== capability.capabilityId) {
        fail("contribution", "$contribution");
    }
}
