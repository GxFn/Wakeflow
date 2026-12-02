/**
 * Wakeflow Host / Claude Code：tmux pane 观察的分类器（能力卡 2.3，ADR-0009；open-items L6 起住在宿主层）。
 *
 * 输入是 Agent 交回的 `tmux list-panes -a` 行与写在窗口选项里的五个 Wakeflow 标识，
 * 输出是封闭的状态词汇。判定顺序与旧实现一致；只有 `live` 可派发。本模块是纯函数，
 * 不读文件、不执行 tmux。
 */
const TMUX_PANE_STATUSES = Object.freeze([
    "binding-mismatch",
    "host-context-drift",
    "list-for-other-window",
    "missing",
    "missing-from-truncated-list",
    "duplicate",
    "coordinate-mismatch",
    "pane-window-mismatch",
    "pane-dead",
    "process-mismatch",
    "metadata-mismatch",
    "live",
]);
const CLAUDE_COMMAND_PATTERN = /(^|[\s/])claude(\s|$)/u;
function sameCoordinates(left, right) {
    return (left.socketName === right.socketName &&
        left.sessionName === right.sessionName &&
        left.windowId === right.windowId &&
        left.paneId === right.paneId);
}
function relatesToLocator(pane, locator) {
    return (pane.options.locatorId === locator.identity.locatorId ||
        pane.options.bindingId === locator.identity.bindingId ||
        sameCoordinates(pane, locator));
}
/** 与定位相关的那一个 pane（按定位标识、绑定标识或坐标）；没有或不止一个时为 null。 */
export function relatedTmuxPane(locator, panes) {
    const related = panes.filter((pane) => relatesToLocator(pane, locator));
    return related.length === 1 ? related[0] : null;
}
/**
 * 清单里没有这个窗口的窗格时，这句话有多大分量（1.4.10）：为这个窗口取的清单里它的窗格排在最前，没有就是没有，
 * 不论截没截过；没写为谁取、也没截过的清单照旧是没有；没写为谁取而截过的清单，没有这一行什么也证明不了——它可能
 * 只是被截掉了。为别的窗口取的清单在分类更早的一步就不算数了。
 */
function missingStatus(listing) {
    return listing.windowId === undefined && listing.truncated === true
        ? "missing-from-truncated-list"
        : "missing";
}
/**
 * 按固定顺序分类；`live` 之外的每个状态都说明了为什么不能把它当作活着的端点。清单是为哪个窗口取的、截没截过，
 * 只在这里读（存活结论与窗口判断的在场都经这一个分类）：为别的窗口取的清单不覆盖这个窗口（list-for-other-window），
 * 截过的清单缺了这一行见 `missingStatus`。
 */
export function classifyTmuxPanes(locator, expectation, listing) {
    if (locator.identity.bindingId !== expectation.bindingId)
        return "binding-mismatch";
    if (locator.socketName !== expectation.socketName)
        return "host-context-drift";
    if (listing.windowId !== undefined && listing.windowId !== expectation.windowId) {
        return "list-for-other-window";
    }
    const related = listing.panes.filter((pane) => relatesToLocator(pane, locator));
    if (related.length === 0)
        return missingStatus(listing);
    if (related.length > 1)
        return "duplicate";
    const observed = related[0];
    if (!sameCoordinates(observed, locator))
        return "coordinate-mismatch";
    if (observed.paneWindowId !== locator.windowId)
        return "pane-window-mismatch";
    if (observed.paneDead)
        return "pane-dead";
    if (!CLAUDE_COMMAND_PATTERN.test(observed.currentCommand))
        return "process-mismatch";
    const identity = locator.identity;
    if (observed.options.programId !== identity.programId ||
        observed.options.hostId !== identity.hostId ||
        observed.options.windowId !== identity.windowId ||
        observed.options.bindingId !== identity.bindingId ||
        observed.options.locatorId !== identity.locatorId) {
        return "metadata-mismatch";
    }
    return "live";
}
