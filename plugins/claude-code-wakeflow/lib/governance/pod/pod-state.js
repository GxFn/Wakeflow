import { NO_NEXT, nextAt } from "../../kernel/next-projection.js";
function worktreeReady(input) {
    return input.pod.worktrees.every((worktree) => {
        const receipt = input.receipts.find((entry) => entry.repositoryId === worktree.repositoryId);
        return (receipt?.checkout === "present" &&
            receipt.bindingId === input.bindingIdByWindowId.get(worktree.windowId));
    });
}
/**
 * 状态不落盘：open 且全部窗口已绑定、每个 worktree 回执与当前绑定同代且检出仍在即 ready，
 * 否则 creating；closing 且没有绑定、没有仍在的检出即 closed，否则 closing。
 */
export function derivePodState(input) {
    const bound = input.windowIds.filter((windowId) => input.bindingIdByWindowId.has(windowId));
    if (input.pod.lifecycle === "closing") {
        const checkouts = input.receipts.some((receipt) => receipt.checkout !== "absent");
        return bound.length === 0 && !checkouts ? "closed" : "closing";
    }
    return bound.length === input.windowIds.length && worktreeReady(input) ? "ready" : "creating";
}
/** pod 结果 Schema 里 `next.blockers` 的上限。 */
export const POD_NEXT_BLOCKERS_MAXIMUM = 32;
/** 变更后的 next：创建后登记窗口，closing 先退役窗口再处置检出，都清了回到 close。 */
export function podMutationNext(input) {
    // "closed" 时 pod 仍在配置里，等待第二段 close apply；已移除的 pod 以 null 到达。
    if (input.state === null || input.state === "ready")
        return NO_NEXT;
    if (input.state === "creating") {
        return nextAt("pod-window-registration", {
            blockers: [
                ...input.unboundWindowIds.map((id) => `window-unbound:${id}`),
                ...input.missingReceiptRepositoryIds.map((id) => `worktree-receipt-missing:${id}`),
            ],
            cap: POD_NEXT_BLOCKERS_MAXIMUM,
        });
    }
    if (input.boundWindowIds.length > 0) {
        return nextAt("pod-window-decommission", {
            blockers: input.boundWindowIds.map((id) => `window-bound:${id}`),
            cap: POD_NEXT_BLOCKERS_MAXIMUM,
        });
    }
    if (input.presentCheckoutRepositoryIds.length > 0) {
        return nextAt("pod-worktree-disposal", {
            blockers: input.presentCheckoutRepositoryIds.map((id) => `worktree-present:${id}`),
            cap: POD_NEXT_BLOCKERS_MAXIMUM,
        });
    }
    const unknown = input.unknownCheckoutRepositoryIds ?? [];
    if (unknown.length > 0) {
        // 无法观察的检出（G7）：用户先让它可读（权限、挂载、TCC），Controller 才能继续关闭。
        return nextAt("pod-worktree-disposal", {
            owner: "user",
            blockers: unknown.map((id) => `worktree-checkout-unknown:${id}`),
            cap: POD_NEXT_BLOCKERS_MAXIMUM,
        });
    }
    return nextAt("pod-close-apply");
}
/** 一个 pod 的下一步：pod 工具变更之后的 `next`，也是 status 给创建或关闭到一半的 pod 的那一步。 */
export function podNext(facts) {
    const checkouts = (checkout) => facts.receipts
        .filter((entry) => entry.checkout === checkout)
        .map((entry) => entry.receipt.repositoryId);
    return podMutationNext({
        state: facts.state,
        unboundWindowIds: facts.windowIds.filter((id) => !facts.boundWindowIds.includes(id)),
        boundWindowIds: facts.boundWindowIds,
        missingReceiptRepositoryIds: facts.pod.worktrees
            .filter((worktree) => !facts.receipts.some((entry) => entry.receipt.repositoryId === worktree.repositoryId))
            .map((worktree) => worktree.repositoryId),
        presentCheckoutRepositoryIds: checkouts("present"),
        unknownCheckoutRepositoryIds: checkouts("unknown"),
    });
}
