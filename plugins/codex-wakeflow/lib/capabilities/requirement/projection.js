import { compareRequirementClaimStates, computeRequirementClaimStateDigest, } from "../../governance/ledger/requirement-board.js";
import { WAKEFLOW_BOARD_INSPECTION_PUBLIC_TOOL_NAME, WAKEFLOW_REQUIREMENT_PUBLICATION_PUBLIC_TOOL_NAME, } from "./contract.js";
export function boardCounts(states) {
    const counts = { pending: 0, parked: 0, claimed: 0, withdrawn: 0, archived: 0 };
    for (const state of states)
        counts[state.status] += 1;
    return Object.freeze(counts);
}
export function toBoardEntry(state, digest) {
    return Object.freeze({
        requirementId: state.requirementId,
        title: state.title,
        demandType: state.demandType,
        priority: state.priority,
        status: state.status,
        publishedAt: state.publishedAt,
        updatedAt: state.updatedAt,
        revision: state.revision,
        stateDigest: digest ?? computeRequirementClaimStateDigest(state),
        recordDigest: state.recordDigest,
        supersedes: state.supersedes,
        ...(state.supplements === undefined ? {} : { supplements: state.supplements }),
        claim: state.claim === null ? null : Object.freeze({ demandId: state.claim.demandId }),
        parked: state.parked === null ? null : Object.freeze({ trigger: state.parked.trigger }),
        withdrawal: state.withdrawal === null
            ? null
            : Object.freeze({
                reason: state.withdrawal.reason,
                withdrawnAt: state.withdrawal.withdrawnAt,
            }),
    });
}
/** 过滤并按优先级、发布时间、标识排序；`limit` 之外的条目只计数。 */
export function selectBoardEntries(states, filter, limit) {
    const matched = states
        .filter((state) => filter.statuses === undefined || filter.statuses.includes(state.status))
        .filter((state) => filter.priorities === undefined || filter.priorities.includes(state.priority))
        .filter((state) => filter.demandTypes === undefined || filter.demandTypes.includes(state.demandType))
        .sort(compareRequirementClaimStates);
    return Object.freeze({
        entries: Object.freeze(matched.slice(0, limit).map((state) => toBoardEntry(state))),
        totalMatched: matched.length,
    });
}
/**
 * 本切片对 `next` 的贡献：确认、应用、认领，以及 supplement 包的续接。supplement 包不认领
 * （`supplement-of:<id>`），它并入完成了父需求的 Demand——与 `wakeflow_status` 给的是同一条路（1.3.0 终验：
 * 发布 supplement 包之后这里曾指向 `wakeflow_create_demand`）。
 */
export function deriveRequirementNext(input) {
    if (input.confirmationMissing) {
        return Object.freeze({
            frontier: "requirement-confirmation",
            owner: "user",
            suggestedTool: WAKEFLOW_REQUIREMENT_PUBLICATION_PUBLIC_TOOL_NAME,
            blockers: Object.freeze(["user-confirmation-missing"]),
        });
    }
    if (input.awaitingApply) {
        return Object.freeze({
            frontier: "requirement-publication-apply",
            owner: "user",
            suggestedTool: WAKEFLOW_REQUIREMENT_PUBLICATION_PUBLIC_TOOL_NAME,
            blockers: Object.freeze([]),
        });
    }
    if (input.pending.claimable > 0) {
        return Object.freeze({
            frontier: "requirement-claim",
            owner: "controller",
            suggestedTool: "wakeflow_create_demand",
            blockers: Object.freeze([]),
        });
    }
    if (input.pending.attachable > 0) {
        return Object.freeze({
            frontier: "supplement-attach",
            owner: "controller",
            suggestedTool: "wakeflow_continue_demand",
            blockers: Object.freeze([]),
        });
    }
    return Object.freeze({
        frontier: null,
        owner: "none",
        suggestedTool: WAKEFLOW_BOARD_INSPECTION_PUBLIC_TOOL_NAME,
        blockers: Object.freeze([]),
    });
}
