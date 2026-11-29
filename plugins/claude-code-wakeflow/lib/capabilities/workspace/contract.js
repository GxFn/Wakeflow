import { WAKEFLOW_MAINTENANCE_PUBLIC_REQUEST_SCHEMA } from "../../contracts/generated/entrypoints/wakeflow-maintenance-public-request.generated.js";
import { WAKEFLOW_MAINTENANCE_PUBLIC_RESULT_SCHEMA } from "../../contracts/generated/entrypoints/wakeflow-maintenance-public-result.generated.js";
import { wakeflowToolContract } from "../../kernel/tool-registry.js";
/**
 * Wakeflow Capabilities / Workspace：维护工具的公共合同（ADR-0004、ADR-0013 决定 B）。每次 apply 是一次新事务，
 * 不幂等。
 */
export const MAINTAIN_WORKSPACE_CONTRACT = wakeflowToolContract({
    name: "wakeflow_maintain_workspace",
    title: "Maintain Wakeflow Workspace",
    description: "Preview, apply, or recover one workspace Maintenance transaction (fresh-initialize, reconfigure, reconcile, detach-repository, detach-workspace): preview is read-only; apply resends the same action and request with planDigest and rejects drift; recover finishes an interrupted operationId. Only the current workspace format is supported; no local-format migration is performed. Follow next; window launch intents require explicit Agent host actions.",
    shape: "effect",
    destructive: true,
    idempotent: false,
    requestSchema: WAKEFLOW_MAINTENANCE_PUBLIC_REQUEST_SCHEMA,
    resultSchema: WAKEFLOW_MAINTENANCE_PUBLIC_RESULT_SCHEMA,
});
