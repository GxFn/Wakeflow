import { createWakeflowGitignoreBodyAuthority } from "./wakeflow-gitignore-body-authority.js";
import { createWakeflowProgramInstructionBodyAuthority } from "./wakeflow-program-instruction-body-authority.js";
/**
 * 从一份正文里撤回某一行行尾加上的文字：恰好一行以 `linePrefix` 开头、以 `suffix` 结尾时去掉 `suffix`，
 * 否则（找不到或不止一行）返回 null，历史渲染于是被跳过而不是准入一份从未存在过的正文。
 */
function withoutLineSuffix(body, linePrefix, suffix) {
    const lines = body.split("\n");
    const matches = lines.flatMap((line, index) => line.startsWith(linePrefix) && line.endsWith(suffix) ? [index] : []);
    if (matches.length !== 1)
        return null;
    const index = matches[0];
    lines[index] = lines[index].slice(0, -suffix.length);
    return lines.join("\n");
}
/**
 * 1.4.13 之前的程序指令块：Controller 窗口标识那一行没有"只是主 pod 的"那句（open-items H57 ①）。
 * 用相同输入算出当前正文，再撤回这一句。
 */
function programInstructionBodyBeforePrimaryPodNote(configValue, profileValue) {
    const current = createWakeflowProgramInstructionBodyAuthority(configValue, profileValue).body;
    return (withoutLineSuffix(current, "- Controller window ID: ", " (primary pod only). In another pod, use that pod's Controller window ID from full status.") ??
        withoutLineSuffix(current, "- Controller 窗口 ID：", "（只是主 pod 的）。在别的 pod 里，用完整的 status 里那个 pod 的 Controller 窗口 ID。"));
}
/** 程序指令块（工作区根的 CLAUDE.md / AGENTS.md）：输入同 `createWakeflowProgramInstructionBodyAuthority`。 */
export const WAKEFLOW_PROGRAM_INSTRUCTION_BODY_HISTORY = Object.freeze([{ retiredIn: "1.4.13", render: programInstructionBodyBeforePrimaryPodNote }]);
/** 外部指令块（managed-block 仓库与外部支撑面的指令文件）：输入同 `createWakeflowExternalInstructionBodyAuthority`。 */
export const WAKEFLOW_EXTERNAL_INSTRUCTION_BODY_HISTORY = Object.freeze([]);
/**
 * 1.4.4 之前的仓库 `.gitignore` 托管块：工作区根上有四个锁文件——配置的、重组 `.gitignore` 的、每个宿主
 * 一个的重组程序指令的——托管块逐一忽略它们。ADR-0033 把锁搬进私有的锁目录，这四条规则随之消失。
 */
function gitignoreBodyWithRootLockRules(profiles) {
    const current = createWakeflowGitignoreBodyAuthority(profiles);
    const rules = new Set([
        ...current.rules,
        "/.wakeflow-config-authority.lock",
        "/.wakeflow-gitignore-recomposition.lock",
        ...current.hostIds.map((hostId) => `/.wakeflow-program-instruction-${hostId}.lock`),
    ]);
    return `${[...rules].sort().join("\n")}\n`;
}
/** 仓库 `.gitignore` 托管块：输入同 `createWakeflowGitignoreBodyAuthority`。 */
export const WAKEFLOW_GITIGNORE_BODY_HISTORY = Object.freeze([{ retiredIn: "1.4.4", render: gitignoreBodyWithRootLockRules }]);
/** 支撑面 `.gitignore` 托管块：输入同 `createWakeflowSupportGitignoreBodyAuthority`。 */
export const WAKEFLOW_SUPPORT_GITIGNORE_BODY_HISTORY = Object.freeze([]);
/**
 * 1.4.13 之前的支撑面记忆：窗口标识那一行没有"只是主 pod 的"那句（open-items H57 ①）。从同一组输入算出的
 * 当前正文撤回这一句。
 */
function supportMemoryBodyBeforePrimaryPodNote(_configValue, _profileValue, _surfaceIdValue, currentBody) {
    return (withoutLineSuffix(currentBody, "- Window ID: ", " (primary pod only). In another pod, use the window ID in your delivery or find your pod and role in full status.") ??
        withoutLineSuffix(currentBody, "- 窗口 ID：", "（只是主 pod 的）。在别的 pod 里，以投递里的窗口 ID 为准，或在完整的 status 里按 pod 与角色找。"));
}
/**
 * 支撑面整文件记忆：输入同 `createWakeflowSupportMemoryAuthority`，另加由它们算出的当前正文（见
 * `WakeflowSupportMemoryHistoryInputs`）。
 */
export const WAKEFLOW_SUPPORT_MEMORY_BODY_HISTORY = Object.freeze([{ retiredIn: "1.4.13", render: supportMemoryBodyBeforePrimaryPodNote }]);
/**
 * 用相同输入重算历史正文：算不出的（抛错或 null）、与当前渲染相同的、彼此重复的都去掉，按表序返回。
 */
export function historicalWakeflowManagedTextBodies(history, currentBody, ...inputs) {
    const bodies = [];
    for (const entry of history) {
        let body;
        try {
            body = entry.render(...inputs);
        }
        catch {
            body = null;
        }
        if (body === null || body === currentBody || bodies.includes(body))
            continue;
        bodies.push(body);
    }
    return Object.freeze(bodies);
}
/**
 * 历史正文套上当前目标的 component 与 owner 作为额外 current 目标：转换层要求每个 current 目标与
 * desired 同 component、同 owner，历史正文只在正文上不同。
 */
export function historicalWakeflowManagedTextTargets(history, current, ...inputs) {
    return Object.freeze(historicalWakeflowManagedTextBodies(history, current.body, ...inputs).map((body) => Object.freeze({ component: current.component, owner: current.owner, body })));
}
