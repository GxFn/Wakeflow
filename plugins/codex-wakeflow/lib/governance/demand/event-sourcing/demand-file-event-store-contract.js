import { failWith, ModuleError } from "../../../foundation/error/module-error.js";
import { isPrivateDirectory, isPrivateFile, } from "../../../foundation/filesystem/private-node-policy.js";
import { parseByteCount } from "../../../foundation/numeric/byte-count.js";
import { renderDemandEventStreamCommit, } from "./demand-event-stream-commit.js";
/** Demand 文件事件存储的容量、回执和稳定错误合同。 */
export const DEMAND_FILE_EVENT_STORE_DIRECTORY_MODE = 0o700;
export const DEMAND_FILE_EVENT_STORE_FILE_MODE = 0o600;
export const DEMAND_FILE_EVENT_STORE_MAXIMUM_COMMITS = 10_000;
export const DEMAND_FILE_EVENT_STORE_MAXIMUM_COMMIT_BYTES = parseByteCount(16 * 1024 * 1024, "$demandFileEventStore.maximumCommitBytes");
export const DEMAND_FILE_EVENT_STORE_MAXIMUM_TOTAL_BYTES = parseByteCount(64 * 1024 * 1024, "$demandFileEventStore.maximumTotalBytes");
export class DemandFileEventStoreError extends ModuleError {
    static code = "wakeflow-demand-file-event-store";
}
export const failDemandFileEventStore = failWith(DemandFileEventStoreError);
export function assertDemandFileEventStoreDirectory(node, path) {
    if (!isPrivateDirectory(node))
        failDemandFileEventStore("node-policy", path);
}
export function assertDemandFileEventStoreFile(node, path, admittedLinkCounts = [1n]) {
    if (!isPrivateFile(node, admittedLinkCounts))
        failDemandFileEventStore("node-policy", path);
}
export function sameDemandEventStreamCommit(left, right) {
    return renderDemandEventStreamCommit(left) === renderDemandEventStreamCommit(right);
}
