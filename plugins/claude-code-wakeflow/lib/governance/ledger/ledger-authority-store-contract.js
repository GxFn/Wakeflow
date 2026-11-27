import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { LEDGER_DURABLE_DIRECTORY_MODE, LEDGER_DURABLE_FILE_MODE, } from "./ledger-authority-storage-policy.js";
/** Ledger Store 操作失败时返回的稳定、脱敏错误。 */
export class LedgerAuthorityStoreError extends ModuleError {
    static code = "wakeflow-ledger-authority-store";
}
export const throwLedgerAuthorityStoreError = failWith(LedgerAuthorityStoreError);
export function assertLedgerAuthorityNode(node, kind, path) {
    if (node.kind !== kind ||
        node.permissionBits !==
            (kind === "file" ? LEDGER_DURABLE_FILE_MODE : LEDGER_DURABLE_DIRECTORY_MODE) ||
        (kind === "file" && node.linkCount !== 1n)) {
        throwLedgerAuthorityStoreError("node-policy", path);
    }
}
