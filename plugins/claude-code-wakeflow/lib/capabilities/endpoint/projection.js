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
 * 端点切片对 `next` 的贡献：先登记本窗口，再恢复工作声明，最后登记 pod 内其余窗口。声明恢复只在判断的动作以释放
 * 认领开头、或认领是会被放行的孤儿时点名；别的情形照判断给的步骤做（找回会话、回到原来的对话、请使用者……），不指向
 * 一个判断没有要的释放——释放一个还能找回来的会话的认领，会让已落地的投递再也导入不了。开窗与登记都是 Controller
 * （首跑时是引导会话）自己用宿主手段做的步骤，owner 与 status 的 `pod-window-registration` 一致（现场 L22：同一局面下
 * 这里报 user、status 报 controller）。
 */
export function deriveEndpointNext(input) {
    if (!input.registered)
        return nextAt("window-registration");
    if (input.claimHeld && (input.claimOrphan || input.judgmentReleasesClaim)) {
        return nextAt("work-claim-recovery");
    }
    if (input.unregisteredWindowIds.length > 0) {
        return nextAt("window-registration", { blockers: input.unregisteredWindowIds, cap: 32 });
    }
    return NO_NEXT;
}
