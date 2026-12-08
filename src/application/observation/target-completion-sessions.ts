import type { ClearedChainBack } from "./cleared-session-chain-read.js";

/**
 * Wakeflow Application / Observation：完成证据读哪些会话、窗口算不算已经换掉（1.4.12 E1a 改正轮第三步，评审 B 的
 * B3）。结果审查的服务只读事实（落地的会话、窗口现在的绑定、清空链的答案），由这里一处决定；纯数据，没有 I/O。
 *
 * - 没有落地记录（回退）：窗口没有绑定时不读、不算换掉（说不出的不当成换掉）；绑定还是投递时那一个（绑定标识相同）
 *   读它的会话；绑定换成了别的标识时不读、算换掉。
 * - 有落地记录：窗口没有绑定或仍绑着落地的会话时读落地的会话；绑着别的会话时看清空链——在链上读链上的会话（从现在
 *   绑定的会话到落地的会话），不在链上读落地的会话、算换掉，链说不出或没读时读落地的会话、不算换掉。
 */
export interface TargetCompletionFacts {
  /** 投递落地的会话；没有落地记录为 null。 */
  readonly landingSessionId: string | null;
  /** 窗口现在的绑定；没有绑定为 null。 */
  readonly window: Readonly<{ sessionId: string; bindingId: string }> | null;
  /** 投递准备时的绑定标识。 */
  readonly deliveryBindingId: string;
  /** 从现在绑定的会话往回到落地的会话的清空链答案；没读为 null（`completionChainEnds` 说什么时候要读）。 */
  readonly chain: ClearedChainBack | null;
}

export interface TargetCompletionSessions {
  readonly sessions: readonly string[];
  readonly sessionReplaced: boolean;
}

/** 什么时候要读清空链：有落地记录、窗口绑着另一个会话时，从那个会话往回读到落地的会话；否则 null。 */
export function completionChainEnds(
  landingSessionId: string | null,
  window: TargetCompletionFacts["window"],
): Readonly<{ from: string; to: string }> | null {
  if (landingSessionId === null || window === null || window.sessionId === landingSessionId) {
    return null;
  }
  return Object.freeze({ from: window.sessionId, to: landingSessionId });
}

export function targetCompletionSessions(
  facts: Readonly<TargetCompletionFacts>,
): Readonly<TargetCompletionSessions> {
  const { landingSessionId, window } = facts;
  if (landingSessionId === null) {
    if (window === null) return answer([], false);
    return window.bindingId === facts.deliveryBindingId
      ? answer([window.sessionId], false)
      : answer([], true);
  }
  if (completionChainEnds(landingSessionId, window) === null) {
    return answer([landingSessionId], false);
  }
  switch (facts.chain?.kind) {
    case "chain":
      return answer(facts.chain.sessions, false);
    case "off-chain":
      return answer([landingSessionId], true);
    default:
      return answer([landingSessionId], false);
  }
}

function answer(sessions: readonly string[], sessionReplaced: boolean): TargetCompletionSessions {
  return Object.freeze({ sessions: Object.freeze([...sessions]), sessionReplaced });
}
