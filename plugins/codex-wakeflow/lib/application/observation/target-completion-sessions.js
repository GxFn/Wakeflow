/** 什么时候要读清空链：有落地记录、窗口绑着另一个会话时，从那个会话往回读到落地的会话；否则 null。 */
export function completionChainEnds(landingSessionId, window) {
    if (landingSessionId === null || window === null || window.sessionId === landingSessionId) {
        return null;
    }
    return Object.freeze({ from: window.sessionId, to: landingSessionId });
}
export function targetCompletionSessions(facts) {
    const { landingSessionId, window } = facts;
    if (landingSessionId === null) {
        if (window === null)
            return answer([], false);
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
function answer(sessions, sessionReplaced) {
    return Object.freeze({ sessions: Object.freeze([...sessions]), sessionReplaced });
}
