import { ModuleError } from "../../../foundation/error/module-error.js";
/** Demand 事件溯源发布流程的稳定公共合同和错误词汇。 */
export const DEMAND_EVENT_SOURCING_PUBLICATION_DIRECTORY_MODE = 0o700;
export const DEMAND_EVENT_SOURCING_PUBLICATION_FILE_MODE = 0o600;
export const DEMAND_EVENT_SOURCING_PUBLICATION_LOCK_TIMEOUT_MILLISECONDS = 10_000;
export class DemandEventSourcingPublicationServiceError extends ModuleError {
    static code = "wakeflow-demand-event-sourcing-publication-service";
    publicationAuthority;
    constructor(reason, path, publicationAuthority = "unknown", options) {
        super(reason, path, options);
        this.publicationAuthority = publicationAuthority;
    }
}
export function failDemandEventSourcingPublication(reason, path, publicationAuthority = "unknown", cause) {
    throw new DemandEventSourcingPublicationServiceError(reason, path, publicationAuthority, cause === undefined ? undefined : { cause });
}
