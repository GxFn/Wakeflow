import { ModuleError } from "../../foundation/error/module-error.js";
export class DemandEventStreamPositionError extends ModuleError {
    static code = "wakeflow-demand-event-stream-position";
}
function parsePositivePosition(value, reason, path) {
    if (!Number.isSafeInteger(value) || value < 1) {
        throw new DemandEventStreamPositionError(reason, path);
    }
    return value;
}
export function parseDemandEventStreamRevision(value, path = "$streamRevision") {
    return parsePositivePosition(value, "stream-revision", path);
}
export function parseDemandEventCommitSequence(value, path = "$commitSequence") {
    return parsePositivePosition(value, "commit-sequence", path);
}
