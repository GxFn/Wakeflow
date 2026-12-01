import { NO_NEXT, nextAt } from "../../kernel/next-projection.js";
import { publishWakeflowWindowRuntimeProjectionDocument } from "../../workspace/window-runtime/wakeflow-window-runtime-projection-document.js";
/** 让磁盘上的投影文档等于目标文档；已相等则不写。 */
export async function publishProjectionDocument(root, target, signal) {
    const receipt = await publishWakeflowWindowRuntimeProjectionDocument(root, target, signal);
    return Object.freeze({
        resourceRef: receipt.resourceRef,
        projectionDigest: receipt.projectionDigest,
        documentDigest: receipt.documentDigest,
    });
}
/**
 * 端点切片对 `next` 的贡献：先登记本窗口，再恢复工作声明，最后登记 pod 内其余窗口。声明是孤儿、已过期、或持有
 * 会话以清空以外的方式结束时指向恢复——release-claim 可能放行的三种情形；过期的那一种还要释放时没有观察到窗口
 * 活着，存活由释放请求带来的观察决定（使用者裁决 2026-12-01 第 4 条）。开窗与登记都是 Controller（首跑时是
 * 引导会话）自己用宿主手段做的步骤，owner 与 status 的 `pod-window-registration` 一致（现场 L22：同一局面下
 * 这里报 user、status 报 controller）。
 */
export function deriveEndpointNext(input) {
    if (!input.registered)
        return nextAt("window-registration");
    if (input.claimHeld && (input.claimOrphan || input.claimExpired || input.claimHolderEnded)) {
        return nextAt("work-claim-recovery");
    }
    if (input.unregisteredWindowIds.length > 0) {
        return nextAt("window-registration", { blockers: input.unregisteredWindowIds, cap: 32 });
    }
    return NO_NEXT;
}
