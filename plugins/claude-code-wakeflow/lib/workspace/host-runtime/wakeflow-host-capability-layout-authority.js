import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { createWakeflowWorkspaceHostResourceCatalog, hostProfileHasOperationSurface, } from "../workspace-host-resource-catalog.js";
/** Host capability layout authority 编译失败的稳定、脱敏错误。 */
export class WakeflowHostCapabilityLayoutAuthorityError extends ModuleError {
    static code = "wakeflow-host-capability-layout-authority";
}
const fail = failWith(WakeflowHostCapabilityLayoutAuthorityError);
/** 仅按 Profile capability 编译父目录声明；不按 hostId 分支。 */
export function compileWakeflowHostCapabilityLayoutAuthority(profile) {
    const prefix = `host-runtime.${profile.hostId}`;
    const declarationIds = [];
    if (profile.surfaces.podReceipts) {
        declarationIds.push(`${prefix}.pod-receipts-root`);
    }
    if (hostProfileHasOperationSurface(profile)) {
        declarationIds.push(`${prefix}.operations-root`);
    }
    // 定位器目录 `identity/window-locators` 不进 capability 布局：它在 identity 下（窗口运行时发布对 identity
    // 的子项有精确断言），由 locator store 在第一次登记时创建；目录声明只作资源清单（复审 J5）。
    if (profile.surfaces.statuslineAsset !== null || profile.surfaces.helperAsset !== null) {
        declarationIds.push(`${prefix}.statusline-assets-root`);
    }
    const catalog = createWakeflowWorkspaceHostResourceCatalog(profile);
    const declarations = Object.freeze(declarationIds.map((declarationId) => {
        const declaration = catalog.find((entry) => entry.declarationId === declarationId);
        if (declaration === undefined ||
            declaration.nodePolicy.kind !== "directory" ||
            declaration.processing.kind !== "directory-container") {
            fail("catalog", "$declarations");
        }
        return declaration;
    }));
    const basis = {
        kind: "WakeflowHostCapabilityLayoutAuthority",
        schemaVersion: 1,
        hostId: profile.hostId,
        declarations,
    };
    return Object.freeze({
        ...basis,
        authorityDigest: computeCanonicalJsonSha256Digest(basis),
    });
}
