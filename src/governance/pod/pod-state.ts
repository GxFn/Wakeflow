import type { WakeflowConfigPod } from "../../configuration/wakeflow-config.js";
import { type NextProjection, NO_NEXT, nextAt } from "../../kernel/next-projection.js";

/**
 * Wakeflow Governance / Pod：pod 状态与它的下一步的纯派生（ADR-0010 D6，gate-log §13.91 D3）。
 *
 * 状态不落盘：由配置里的 lifecycle 加窗口绑定与 worktree 回执派生。pod 切片与观察切片共用
 * 这一份，切片之间不互相引用：pod 工具变更之后的 `next` 与 status 给创建或关闭到一半的 pod 的那一步是同一个函数
 * （`podNext`，1.4.12 批 E3d，L11 G1）。
 */

export type PodState = "creating" | "ready" | "closing" | "closed";

export interface PodReceiptFact {
  readonly repositoryId: string;
  readonly bindingId: string;
  /** 检出观察（G7）：unknown 不是缺席，关闭中按"可能还在"处理。 */
  readonly checkout: "present" | "absent" | "unknown";
}

export interface PodStateInput {
  readonly pod: Readonly<Pick<WakeflowConfigPod, "lifecycle" | "worktrees">>;
  readonly windowIds: readonly string[];
  /** 已登记窗口 → 当前绑定标识。 */
  readonly bindingIdByWindowId: ReadonlyMap<string, string>;
  readonly receipts: readonly PodReceiptFact[];
}

function worktreeReady(input: Readonly<PodStateInput>): boolean {
  return input.pod.worktrees.every((worktree) => {
    const receipt = input.receipts.find((entry) => entry.repositoryId === worktree.repositoryId);
    return (
      receipt?.checkout === "present" &&
      receipt.bindingId === input.bindingIdByWindowId.get(worktree.windowId)
    );
  });
}

/**
 * 状态不落盘：open 且全部窗口已绑定、每个 worktree 回执与当前绑定同代且检出仍在即 ready，
 * 否则 creating；closing 且没有绑定、没有仍在的检出即 closed，否则 closing。
 */
export function derivePodState(input: Readonly<PodStateInput>): PodState {
  const bound = input.windowIds.filter((windowId) => input.bindingIdByWindowId.has(windowId));
  if (input.pod.lifecycle === "closing") {
    const checkouts = input.receipts.some((receipt) => receipt.checkout !== "absent");
    return bound.length === 0 && !checkouts ? "closed" : "closing";
  }
  return bound.length === input.windowIds.length && worktreeReady(input) ? "ready" : "creating";
}

/** pod 结果 Schema 里 `next.blockers` 的上限。 */
export const POD_NEXT_BLOCKERS_MAXIMUM = 32;

export interface PodNextInput {
  readonly state: PodState | null;
  readonly unboundWindowIds: readonly string[];
  readonly boundWindowIds: readonly string[];
  readonly missingReceiptRepositoryIds: readonly string[];
  readonly presentCheckoutRepositoryIds: readonly string[];
  /** 无法观察的检出（G7）：关闭在用户让它可读之前不能继续。 */
  readonly unknownCheckoutRepositoryIds?: readonly string[];
}

/** 变更后的 next：创建后登记窗口，closing 先退役窗口再处置检出，都清了回到 close。 */
export function podMutationNext(input: Readonly<PodNextInput>): Readonly<NextProjection> {
  // "closed" 时 pod 仍在配置里，等待第二段 close apply；已移除的 pod 以 null 到达。
  if (input.state === null || input.state === "ready") return NO_NEXT;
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

/** 一个 pod 的 `next` 读的事实：pod 切片与观察切片各自读到的同一组（观察到的 pod 就是这个形状）。 */
export interface PodNextFacts {
  readonly pod: Readonly<Pick<WakeflowConfigPod, "worktrees">>;
  readonly state: PodState | null;
  readonly windowIds: readonly string[];
  readonly boundWindowIds: readonly string[];
  readonly receipts: readonly Readonly<{
    readonly receipt: Readonly<{ readonly repositoryId: string }>;
    readonly checkout: PodReceiptFact["checkout"];
  }>[];
}

/** 一个 pod 的下一步：pod 工具变更之后的 `next`，也是 status 给创建或关闭到一半的 pod 的那一步。 */
export function podNext(facts: Readonly<PodNextFacts>): Readonly<NextProjection> {
  const checkouts = (checkout: PodReceiptFact["checkout"]) =>
    facts.receipts
      .filter((entry) => entry.checkout === checkout)
      .map((entry) => entry.receipt.repositoryId);
  return podMutationNext({
    state: facts.state,
    unboundWindowIds: facts.windowIds.filter((id) => !facts.boundWindowIds.includes(id)),
    boundWindowIds: facts.boundWindowIds,
    missingReceiptRepositoryIds: facts.pod.worktrees
      .filter(
        (worktree) =>
          !facts.receipts.some((entry) => entry.receipt.repositoryId === worktree.repositoryId),
      )
      .map((worktree) => worktree.repositoryId),
    presentCheckoutRepositoryIds: checkouts("present"),
    unknownCheckoutRepositoryIds: checkouts("unknown"),
  });
}
