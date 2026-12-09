import { realEnvironmentCriteriaBlockers } from "../../contracts/vocabulary/test-step-vocabulary.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { JsonValueError, parseJsonValue } from "../../foundation/data/json-value.js";
import { hasDurableAtomicFileStagePrefix } from "../../foundation/filesystem/durable-atomic-file-stage-address.js";
import { truncateToCodePoints } from "../../foundation/text/bounded-text.js";
import { isTestContractDecisionOption } from "../../governance/demand/model/demand-aggregate-state-lifecycle.js";
import { TASK_PACKAGE_PROJECTIONS_ROOT_REF } from "../../governance/tasking/task-package-projection-paths.js";
import { deriveDurableId } from "../../kernel/ids.js";
import { scanPrivacy } from "../../kernel/privacy-scan.js";
import { DEMAND_CANCELLED_REASON_PREFIX, } from "../../governance/ledger/requirement-board.js";
/** 认领即创建：同一需求包与同一认领状态派生同一个 Demand 身份，重试不会造出第二个。 */
export function deriveDemandCreationIds(requirementId, claimStateDigest) {
    const demandId = deriveDurableId("demand", "requirement-claim", requirementId, claimStateDigest);
    return Object.freeze({
        demandId,
        eventId: deriveDurableId("demand-event", "demand-publication", demandId),
        commitId: deriveDurableId("demand-event-commit", "demand-publication", demandId),
    });
}
/** Demand 根内可重建的检查点与未成为事实的候选，不进归档负载。 */
export const ARCHIVE_EXCLUDED_PREFIXES = Object.freeze([
    "event-sourcing/snapshots",
    "event-sourcing/index",
    "event-sourcing/append-candidates",
]);
/**
 * `artifacts/task-packages/` 里死掉的写者留下的原子暂存文件（1.4.1 段 1b）：根的清点容忍它们，但它们不是
 * 任务包。不排除的话，带着这种残留完成的 Demand 会把暂存文件封进不可变的归档，续接再把它放回来。另外
 * 两个容忍残留的目录（`snapshots`、`index`）本来就整个不进负载。
 */
function isTaskPackageStageResidue(path) {
    return (path.startsWith(`${TASK_PACKAGE_PROJECTIONS_ROOT_REF}/`) &&
        hasDurableAtomicFileStagePrefix(path.slice(path.lastIndexOf("/") + 1)));
}
export function isArchivePayloadPath(path) {
    if (isTaskPackageStageResidue(path))
        return false;
    return !ARCHIVE_EXCLUDED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}
/** 负载树摘要：路径与内容摘要的规范 JSON；与文件权限位、时间无关。 */
export function computePayloadTreeDigest(files) {
    return computeCanonicalJsonSha256Digest(parseJsonValue([...files]
        .sort((left, right) => left.resourcePath < right.resourcePath
        ? -1
        : left.resourcePath > right.resourcePath
            ? 1
            : 0)
        .map((file) => ({ path: file.resourcePath, bytes: file.byteCount, digest: file.digest })), "$payload"));
}
const PAYLOAD_PRIVACY_BLOCKER_MAXIMUM = 16;
/** 归档进 tracked 的 Ledger，只拒绝凭证类命中（能力卡 8）；路径与标识由归档负载自带。 */
export function payloadPrivacyBlockers(files) {
    const blockers = [];
    for (const file of files) {
        for (const finding of scanPrivacy(file.text)) {
            blockers.push(`payload-privacy:${file.resourcePath}:${finding.line}:${finding.kind}`);
            if (blockers.length >= PAYLOAD_PRIVACY_BLOCKER_MAXIMUM)
                return Object.freeze(blockers);
        }
    }
    return Object.freeze(blockers);
}
/**
 * 用户或 Controller 写进事件流的自由文本（取消理由、决定正文、续接摘要）只拒凭证类命中（复审 G3）：
 * 事件只追加不可改，而终态预览会扫全部负载——不在入口拦住，一段凭据就能让 Demand 永远到不了终态。
 */
export function textPrivacyBlockers(label, text) {
    const blockers = [];
    for (const finding of scanPrivacy(text)) {
        blockers.push(`privacy:${label}:${finding.line}:${finding.kind}`);
        if (blockers.length >= PAYLOAD_PRIVACY_BLOCKER_MAXIMUM)
            break;
    }
    return Object.freeze(blockers);
}
/**
 * 取消时需求包的撤回理由（复审 G2）：前缀 `demand-cancelled:<demandId>` 供观察侧识别（前缀匹配），后面带用户的
 * 取消理由，整体不超过看板理由上限。上限按码点截断（open-items W20）：看板 `withdrawal.reason` 的 `maxLength`
 * 按码点计，而按 UTF-16 码元切会把边界上的 emoji 切成 lone surrogate，让看板状态在终态事件提交、归档封好之后
 * 才写不进去，recover 重放同一截断永远失败。
 */
const WITHDRAWAL_REASON_MAXIMUM = 4096;
export function deriveCancellationWithdrawalReason(demandId, reason) {
    const prefix = `${DEMAND_CANCELLED_REASON_PREFIX}${demandId}`;
    const text = reason?.trim() ?? "";
    if (text.length === 0)
        return prefix;
    return truncateToCodePoints(`${prefix}: ${text}`, WITHDRAWAL_REASON_MAXIMUM, {
        ellipsis: "",
    }).trimEnd();
}
/**
 * 派生撤回理由在 cancel 的 preview 就按 JSON 值准入校验（看板状态落盘前的同一道门）：不合法记为
 * `withdrawal-reason:<原因>`，阻塞出现在 preview 而不是终态提交之后。
 */
export function cancellationReasonBlockers(demandId, reason) {
    try {
        parseJsonValue(deriveCancellationWithdrawalReason(demandId, reason), "$withdrawal.reason");
    }
    catch (error) {
        if (error instanceof JsonValueError)
            return Object.freeze([`withdrawal-reason:${error.reason}`]);
        throw error;
    }
    return Object.freeze([]);
}
/** 等待 Controller 评审的结果：取消必须先把它们评掉（F5.5）。 */
export function pendingReviewTargets(state) {
    return Object.freeze(state.targetTasks
        .filter((target) => target.phase === "result-reported" || target.phase === "test-result-reported")
        .map((target) => target.targetTaskId));
}
const BLOCKERS_MAXIMUM = 64;
function lifecycleBlockers(input) {
    const blockers = [];
    if (input.lifecycle !== "active")
        blockers.push(`lifecycle:${input.lifecycle}`);
    if (input.action === "complete") {
        if (input.awaitingDecision)
            blockers.push("awaiting-decision");
        // 路由此刻点名的是实现任务的规划（`demand-controller-route.ts` 读同一个标志）：阻塞项照它写。
        if (input.planningRequired === true) {
            blockers.push("route:implementation-task-planning");
        }
        else if (input.postAcceptanceStage !== "completion-preflight") {
            blockers.push(`route:${input.postAcceptanceStage}`);
        }
    }
    else {
        for (const targetTaskId of input.pendingReviews)
            blockers.push(`pending-review:${targetTaskId}`);
    }
    return blockers;
}
function packageBlockers(input) {
    if (input.claim === null)
        return ["package-unknown"];
    if (input.claim.status !== "claimed" || input.claim.claim?.demandId !== input.demandId) {
        return [`package-claim:${input.claim.status}`];
    }
    // 并入的 supplement 包与源需求包一起结算：终态之前它们都必须仍由本 Demand 认领。
    return (input.supplementClaims ?? []).flatMap(({ requirementId, claim }) => {
        if (claim === null)
            return [`supplement-package-unknown:${requirementId}`];
        return claim.status === "claimed" && claim.claim?.demandId === input.demandId
            ? []
            : [`supplement-package-claim:${requirementId}:${claim.status}`];
    });
}
function gateBlockers(input) {
    const blockers = [];
    for (const gate of input.gates) {
        if (gate.status === "pass")
            continue;
        // 取消释放工作声明，也不要求成功完成的验收覆盖或研究成果。
        if (input.action === "cancel" &&
            (gate.gate === "work-claims-released" ||
                gate.gate === "requirement-coverage" ||
                gate.gate === "research-evidence" ||
                gate.gate === "required-evidence"))
            continue;
        blockers.push(`verify:${gate.gate}:${gate.status}`);
    }
    return blockers;
}
/** 完成与取消的阻塞项；空即 ready。verify 门失败逐条列出，`unavailable` 也阻塞。 */
export function deriveTerminalBlockers(input) {
    const blockers = [
        ...lifecycleBlockers(input),
        ...packageBlockers(input),
        ...gateBlockers(input),
        ...input.payloadBlockers,
        ...(input.textBlockers ?? []),
        ...(input.archiveConflict ? ["archive-conflict"] : []),
    ];
    return Object.freeze([...new Set(blockers)].slice(0, BLOCKERS_MAXIMUM));
}
/**
 * requirement-supplement 续接必须引用一个 supplement 包，别的谱系不能带（Q7 裁决）：新的验收标准只从冻结的包
 * 进入 Demand。包必须还在 pending、记录与看板一致、属于本程序，并且声明补充的正是本 Demand 的源需求。
 */
export function deriveSupplementAttachBlockers(input) {
    if (input.requirementId === null) {
        return input.kind === "requirement-supplement" ? ["supplement-package-required"] : [];
    }
    if (input.kind !== "requirement-supplement")
        return [`supplement-package-kind:${input.kind}`];
    if (input.claim === null || input.record === null)
        return ["supplement-package-unknown"];
    const blockers = [];
    if (input.claim.status !== "pending") {
        blockers.push(`supplement-package-claim:${input.claim.status}`);
    }
    if (!input.record.programMatches)
        blockers.push("supplement-package-program");
    if (input.record.recordDigest !== input.claim.recordDigest) {
        blockers.push("supplement-package-record-drift");
    }
    if (input.record.demandType !== "supplement") {
        blockers.push(`supplement-package-type:${input.record.demandType}`);
    }
    else if (input.record.supplements !== input.sourceRequirementId) {
        blockers.push(`supplement-package-parent:${input.record.supplements ?? "none"}`);
    }
    // 测试合同每条标准恰好一步、至多 20 步，并入的标准也算：超了的并入之后永远规划不出测试合同（与发布预览同一个阻塞项）。
    if (input.realEnvironmentCriteria !== undefined) {
        blockers.push(...realEnvironmentCriteriaBlockers(input.realEnvironmentCriteria));
    }
    return blockers;
}
/** 此前并入的 supplement 包必须仍由本 Demand 归档：续接把它们与源需求包一起带回 claimed。 */
function attachedSupplementBlockers(demandId, attached) {
    return attached.flatMap(({ requirementId, claim }) => {
        if (claim === null)
            return [`supplement-package-unknown:${requirementId}`];
        return claim.status === "archived" && claim.archive?.demandId === demandId
            ? []
            : [`supplement-package-claim:${requirementId}:${claim.status}`];
    });
}
/**
 * continue 只对已归档的完成 Demand 开放，且需求包仍由它归档、所在 pod 仍存在、未在关闭且没有别的活动 Demand。
 * research Demand 不可继续：继续后的路线要求规划实现任务包，而 research 没有实现目标。
 */
export function deriveContinueBlockers(input) {
    const blockers = [];
    if (input.rootPresent)
        blockers.push("demand-root-present");
    if (input.archiveOutcome === null)
        blockers.push("archive-absent");
    else if (input.archiveOutcome !== "completed")
        blockers.push(`archive-outcome:${input.archiveOutcome}`);
    if (input.claim === null)
        blockers.push("package-unknown");
    else if (input.claim.status !== "archived" || input.claim.archive?.demandId !== input.demandId) {
        blockers.push(`package-claim:${input.claim.status}`);
    }
    if (input.claim?.demandType === "research")
        blockers.push("demand-type:research");
    if (typeof input.archivedPodId === "string" && input.pod === null)
        blockers.push(`pod-unknown:${input.archivedPodId}`);
    else if (input.pod != null && input.pod.lifecycle !== "open")
        blockers.push(`pod-closing:${input.pod.podId}`);
    if (input.otherActiveDemandId !== null)
        blockers.push(`pod-busy:${input.otherActiveDemandId}`);
    if (input.supplement !== undefined) {
        blockers.push(...deriveSupplementAttachBlockers(input.supplement));
    }
    blockers.push(...attachedSupplementBlockers(input.demandId, input.attachedSupplements ?? []));
    blockers.push(...(input.textBlockers ?? []));
    return Object.freeze(blockers);
}
/**
 * 记录回答的阻塞项。合同替换的一问只认 Wakeflow 给的两个记号：没选（`decision-option-missing`）或选了别的
 * （`decision-option-unknown`）都不记，等待照旧——null 不当作"照旧"，只有记号授权。
 */
export function deriveDecisionBlockers(input) {
    const blockers = [];
    if (!input.rootPresent)
        blockers.push("demand-root-absent");
    if (input.lifecycle !== null && input.lifecycle !== "active")
        blockers.push(`lifecycle:${input.lifecycle}`);
    if (input.rootPresent && !input.awaitingDecision)
        blockers.push("no-escalation-pending");
    const choice = input.testContractChoice;
    if (choice !== undefined && !isTestContractDecisionOption(choice.chosenOption)) {
        blockers.push(choice.chosenOption === null ? "decision-option-missing" : "decision-option-unknown");
    }
    blockers.push(...(input.textBlockers ?? []));
    return Object.freeze(blockers);
}
/**
 * 认领前置：包 pending、记录属于本程序且与看板绑定同一记录、目标 pod 存在且未在关闭、
 * 该 pod 没有别的活动 Demand（ADR-0010 D3：一 pod 一 Demand）。声明了父需求的 supplement 包不单独认领
 * （Q7 裁决）：它由 requirement-supplement 续接并入完成了父需求的 Demand，阻塞项带上父需求的标识。
 */
export function deriveCreationBlockers(input) {
    const blockers = [];
    if (input.claim === null)
        blockers.push("package-unknown");
    else if (input.claim.status !== "pending")
        blockers.push(`package-claim:${input.claim.status}`);
    if (input.claim !== null && !input.programMatches)
        blockers.push("package-program");
    if (input.claim !== null && !input.recordMatches)
        blockers.push("package-record-drift");
    if (typeof input.supplements === "string")
        blockers.push(`supplement-of:${input.supplements}`);
    if (input.pod === null)
        blockers.push(`pod-unknown:${input.requestedPodId}`);
    else {
        if (input.pod.lifecycle !== "open")
            blockers.push(`pod-closing:${input.pod.podId}`);
        if (input.pod.activeDemandId !== null)
            blockers.push(`pod-busy:${input.pod.activeDemandId}`);
    }
    return Object.freeze(blockers);
}
