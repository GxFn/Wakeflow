/**
 * Wakeflow Governance / Observation：一条 Demand 的判断（1.4.8 设计第 4 节）。
 *
 * 输入是从记录里取出的小数据（`DemandJudgmentRecords`，由 `demand-judgment-records.ts` 从审计出的历史构造），
 * 输出按验收单元（实现任务包的验收锚点、测试合同的步骤）给出三列——结论、依据、凭什么接受——再按验收条目取
 * 最弱的那个单元，最后列出"需要你看的"那几处矛盾。函数是全的：每个查找都有退路，什么都不抛；它不参与任何
 * 决定，只给评审决定的返回、完成的返回与归档页读。这里没有 I/O。
 *
 * 规则表：
 * - U1 单元自己的记录：锚点取目标报的状态（没跑算"没有"依据），步骤取本次尝试的判定或沿用的 approved 基线；
 * - U2 Controller 的检查：只算审的是当前结果的决定，取最近一份有检查点名这个单元的决定；其中有 failed 即不成立，
 *   否则有 inconclusive 即不知道，否则成立；依据取得出这个结论的那几条检查里最强的 `establishedBy`；
 * - U3 合并：有检查时结论取检查的，与单元自己的结论相同时依据取两者里强的；没有检查时取单元自己的，只是当前
 *   结果上最近的决定写于 1.4.8 之前时，锚点的依据是"未记录"；
 * - U4 更早一轮结果上的检查只作注记（`earlierCheck`），从不给结论或依据；
 * - U5 凭什么接受：接受决定点名的交出去的条目、搁置后带回的使用者回答、已回答的升级（旧记录里也有）；
 * - C1 哪些单元替一条验收说话：有被计入的测试目标的步骤指向它时是这些步骤，否则是被计入的实现目标的锚点；
 * - C2 一条验收取最弱的单元：结论、依据强弱、有没有写凭什么接受、目标序号、单元在任务包里的位置，依次比。
 *
 * "需要你看的"有七种，两份清单：评审决定的返回对被接受结果的每个单元都提第一、二种（`TargetJudgment.attention`，
 * 是给 Controller 的、关于它自己这次接受的反馈）；完成的返回与页面只对替自己那条验收说话的单元提
 * （`DemandJudgment.attention`）。一份接受点名了任何一项依据，整个目标的第一、二种都不提。第六种只在任务包要求
 * 提交时提。清单只带标识与计数，从不带 Agent 写的文字。
 */
// ---- 词汇的次序 ----------------------------------------------------------------
const BASIS_STRENGTH = Object.freeze({
    none: 0,
    "not-recorded": 1,
    "target-word": 2,
    "controller-unstated": 3,
    "controller-reading": 4,
    "controller-reported-runs": 5,
    "controller-own-run": 6,
    "test-step": 7,
});
const CONCLUSION_RANK = Object.freeze({
    "not-met": 0,
    unknown: 1,
    met: 2,
});
const ATTENTION_KIND_RANK = Object.freeze({
    "accepted-not-met": 1,
    "accepted-unchecked": 2,
    "bound-commit-unreported": 3,
    "outside-prompts-undeclared": 4,
    "commits-unobserved": 5,
    "left-uncommitted": 6,
    "changed-paths-truncated": 7,
});
/** 导入时只自动记前这么多个提交（结果评审切片的导入）。 */
const COMMITS_RECORDED_AT_IMPORT = 8;
function stronger(left, right) {
    return BASIS_STRENGTH[right] > BASIS_STRENGTH[left] ? right : left;
}
// ---- U1：单元自己的记录 ---------------------------------------------------------
const ANCHOR_OWN = Object.freeze({
    passed: Object.freeze({ conclusion: "met", basis: "target-word" }),
    failed: Object.freeze({ conclusion: "not-met", basis: "target-word" }),
    blocked: Object.freeze({ conclusion: "unknown", basis: "target-word" }),
    // 目标自己说没人看过：那不是"目标说的"依据。
    "not-run": Object.freeze({ conclusion: "unknown", basis: "none" }),
});
const STEP_OWN = Object.freeze({
    pass: Object.freeze({ conclusion: "met", basis: "test-step" }),
    fail: Object.freeze({ conclusion: "not-met", basis: "test-step" }),
    blocked: Object.freeze({ conclusion: "unknown", basis: "test-step" }),
    "cannot-conclude": Object.freeze({ conclusion: "unknown", basis: "test-step" }),
});
const NOTHING = Object.freeze({ conclusion: "unknown", basis: "none" });
const CARRIED = Object.freeze({ conclusion: "met", basis: "test-step" });
function ownVerdict(unit) {
    if (unit.kind === "anchor") {
        return unit.anchorStatus === null ? NOTHING : ANCHOR_OWN[unit.anchorStatus];
    }
    if (unit.stepVerdict !== null)
        return STEP_OWN[unit.stepVerdict];
    return unit.carried === null ? NOTHING : CARRIED;
}
// ---- U2：Controller 的检查 -------------------------------------------------------
const ESTABLISHED_BY_BASIS = Object.freeze({
    "own-run": "controller-own-run",
    "reported-runs": "controller-reported-runs",
    reading: "controller-reading",
});
const OUTCOME_CONCLUSION = Object.freeze({ passed: "met", failed: "not-met", inconclusive: "unknown" });
/** 同一份决定里点名一个单元的几条检查：最坏的结论，得出它的那几条里最强的依据。 */
function reduceChecks(checks) {
    const outcome = checks.some((check) => check.outcome === "failed")
        ? "failed"
        : checks.some((check) => check.outcome === "inconclusive")
            ? "inconclusive"
            : "passed";
    let establishedBy = null;
    let basis = "controller-unstated";
    for (const check of checks) {
        if (check.outcome !== outcome || check.establishedBy === null)
            continue;
        const candidate = ESTABLISHED_BY_BASIS[check.establishedBy];
        if (BASIS_STRENGTH[candidate] > BASIS_STRENGTH[basis]) {
            basis = candidate;
            establishedBy = check.establishedBy;
        }
    }
    return { outcome, establishedBy, basis };
}
/** 一串决定里最近一份有检查点名这个单元的：它点名这个单元的那几条检查。 */
function latestChecksNaming(decisions, unitId) {
    for (let index = decisions.length - 1; index >= 0; index -= 1) {
        const decision = decisions[index];
        if (decision === undefined)
            continue;
        const checks = decision.checks.filter((check) => check.unitIds.includes(unitId));
        if (checks.length > 0)
            return { decision, checks };
    }
    return null;
}
function combinedVerdict(context, unit, own) {
    const named = latestChecksNaming(context.onCurrent, unit.unitId);
    if (named !== null) {
        const reduced = reduceChecks(named.checks);
        const conclusion = OUTCOME_CONCLUSION[reduced.outcome];
        // 两个来源说的一样时互为佐证，取强的那个依据（步骤因此仍是"测试步骤"）。
        const basis = own.conclusion === conclusion ? stronger(own.basis, reduced.basis) : reduced.basis;
        return { conclusion, basis };
    }
    const latest = context.onCurrent.at(-1);
    // 1.4.8 之前写的决定没有检查点名锚点的成员：锚点的依据印"未记录"，不印"只有目标自己说的"——那会让旧归档
    // 说假话。步骤的证据无论决定知道什么都记下了，照旧是"测试步骤"。
    if (unit.kind === "anchor" && latest !== undefined && !latest.knowsJudgmentFacts) {
        return { conclusion: own.conclusion, basis: "not-recorded" };
    }
    return own;
}
function earlierCheckOf(context, unitId) {
    const named = latestChecksNaming(context.onEarlier, unitId);
    if (named === null)
        return null;
    const reduced = reduceChecks(named.checks);
    return Object.freeze({
        resultNumber: context.resultNumberById.get(named.decision.reviewedResultId) ?? 0,
        outcome: reduced.outcome,
        establishedBy: reduced.establishedBy,
    });
}
function boundKindsOf(context, unit) {
    const counts = new Map();
    for (const evidenceId of unit.boundEvidenceIds) {
        const evidence = context.evidenceById.get(evidenceId);
        if (evidence === undefined)
            continue;
        counts.set(evidence.kind, (counts.get(evidence.kind) ?? 0) + 1);
    }
    return Object.freeze([...counts.entries()]
        .sort(([left], [right]) => compareText(left, right))
        .map(([kind, count]) => Object.freeze({ kind, count })));
}
function judgeUnit(context, unit) {
    const own = ownVerdict(unit);
    const verdict = combinedVerdict(context, unit, own);
    return {
        kind: unit.kind,
        unitId: unit.unitId,
        criterion: unit.criterion,
        conclusion: verdict.conclusion,
        basis: verdict.basis,
        grounds: context.grounds,
        groundsRecorded: context.groundsRecorded,
        own: Object.freeze({ conclusion: own.conclusion, basis: own.basis }),
        earlierCheck: earlierCheckOf(context, unit.unitId),
        carried: unit.carried,
        boundKinds: boundKindsOf(context, unit),
    };
}
// ---- U5：凭什么接受 -----------------------------------------------------------
function groundsOf(decision, answeredEscalations) {
    const grounds = decision.delegatedItems.map((itemId) => Object.freeze({ kind: "delegated-item", itemId }));
    const resumption = decision.resumption;
    if (resumption?.kind === "condition-cleared" && resumption.userAnswer !== null) {
        grounds.push(Object.freeze({ kind: "user-answer", path: "park" }));
    }
    if (resumption?.kind === "decision-recorded" &&
        answeredEscalations.has(resumption.escalationEventId)) {
        grounds.push(Object.freeze({ kind: "user-answer", path: "escalation" }));
    }
    return Object.freeze(grounds);
}
function acceptingDecisionOf(target, onCurrent) {
    const latest = onCurrent.at(-1);
    return target.accepted && latest !== undefined && latest.decision === "accept" ? latest : null;
}
function draftTarget(target, answeredEscalations, evidenceById) {
    const current = target.currentResultId;
    const onCurrent = target.decisions.filter((entry) => entry.reviewedResultId === current);
    const onEarlier = target.decisions.filter((entry) => entry.reviewedResultId !== current);
    const accepting = acceptingDecisionOf(target, onCurrent);
    const context = {
        onCurrent,
        onEarlier,
        resultNumberById: new Map(target.results.map((entry) => [entry.targetResultId, entry.number])),
        grounds: accepting === null ? Object.freeze([]) : groundsOf(accepting, answeredEscalations),
        groundsRecorded: accepting === null ? true : accepting.knowsJudgmentFacts,
        evidenceById,
    };
    return { record: target, accepting, units: target.units.map((unit) => judgeUnit(context, unit)) };
}
// ---- 第一、二种：一个被接受、没说凭什么的单元 ---------------------------------------
function attentionByOf(basis) {
    if (basis === "target-word")
        return "target";
    return basis === "test-step" ? "test-step" : "controller";
}
function unitAttention(draft, unit, record) {
    const accepting = draft.accepting;
    if (accepting === null || !accepting.knowsJudgmentFacts || unit.grounds.length > 0)
        return null;
    if (unit.conclusion === "met")
        return null;
    const shared = {
        ordinal: draft.record.ordinal,
        criterion: unit.criterion,
        unit: unit.kind,
        unitId: unit.unitId,
    };
    if (unit.basis === "none") {
        return Object.freeze({
            kind: "accepted-unchecked",
            ...shared,
            own: record?.anchorStatus === "not-run" ? "not-run" : "no-result",
        });
    }
    if (unit.basis === "not-recorded")
        return null;
    return Object.freeze({
        kind: "accepted-not-met",
        ...shared,
        conclusion: unit.conclusion,
        by: attentionByOf(unit.basis),
    });
}
function commitKey(repositoryId, commitOid) {
    return `${repositoryId ?? ""}\u0000${commitOid}`;
}
function currentResultOf(target) {
    return target.results.find((entry) => entry.targetResultId === target.currentResultId) ?? null;
}
/** 一个锚点绑着的提交记录里，没有被这个目标的任何一份结果报告过的提交（或在别的仓库）。 */
function unreportedBoundCommits(unit, evidence, reported) {
    return unit.boundEvidenceIds.flatMap((evidenceId) => {
        const commit = evidence.byId.get(evidenceId)?.commit ?? null;
        return commit === null || reported.has(commitKey(commit.repositoryId, commit.commitOid))
            ? []
            : [commit.commitOid];
    });
}
/** 第三种：绑着的提交记录指向的提交，这个目标没有任何一份结果报告过（或在别的仓库）；每个提交一行。 */
function boundCommitAttention(target, evidence) {
    const reported = new Set(target.results.flatMap((result) => result.commits.map((commit) => commitKey(result.repositoryId, commit))));
    const unitsByCommit = new Map();
    for (const unit of target.units) {
        if (unit.kind !== "anchor")
            continue;
        for (const commitOid of unreportedBoundCommits(unit, evidence, reported)) {
            const units = unitsByCommit.get(commitOid) ?? [];
            if (!units.includes(unit.unitId))
                units.push(unit.unitId);
            unitsByCommit.set(commitOid, units);
        }
    }
    return [...unitsByCommit.entries()].map(([commitOid, unitIds]) => Object.freeze({
        kind: "bound-commit-unreported",
        ordinal: target.ordinal,
        commitOid,
        unitIds: Object.freeze(unitIds),
    }));
}
/** 第四种：Wakeflow 数到了投递之外的 prompt，报告一条也没申报（每一份导入的结果）。 */
function outsidePromptAttention(target) {
    return target.results.flatMap((result) => result.outsidePrompts !== null &&
        result.outsidePrompts > 0 &&
        (result.declaredOutside === null || result.declaredOutside === 0)
        ? [
            Object.freeze({
                kind: "outside-prompts-undeclared",
                ordinal: target.ordinal,
                resultNumber: result.number,
                results: target.results.length,
                prompts: result.outsidePrompts,
            }),
        ]
        : []);
}
/** 第五种：报告的提交里有的没有带观察的提交记录（这条 Demand 有提交记录，或提交多于导入时自动记的个数）。 */
function unobservedCommitAttention(target, result, evidence) {
    const reported = result.commits.length;
    if (reported === 0)
        return [];
    const observed = new Set(evidence.commits
        .filter((commit) => commit.observed)
        .map((commit) => commitKey(commit.repositoryId, commit.commitOid)));
    const unobserved = result.commits.filter((commit) => !observed.has(commitKey(result.repositoryId, commit))).length;
    if (unobserved === 0)
        return [];
    if (evidence.commits.length === 0 && reported <= COMMITS_RECORDED_AT_IMPORT)
        return [];
    return [
        Object.freeze({
            kind: "commits-unobserved",
            ordinal: target.ordinal,
            unobserved,
            reported,
        }),
    ];
}
/** 第七种：报告的提交的提交记录把改动路径截断了。 */
function truncatedPathAttention(target, result, evidence) {
    const items = [];
    for (const commitOid of result.commits) {
        const record = evidence.commits.find((commit) => commit.commitOid === commitOid &&
            commit.repositoryId === result.repositoryId &&
            commit.truncated);
        if (record === undefined)
            continue;
        items.push(Object.freeze({
            kind: "changed-paths-truncated",
            ordinal: target.ordinal,
            commitOid,
            total: record.changedPathCount ?? 0,
            kept: record.keptPaths ?? 0,
        }));
    }
    return items;
}
/** 第三、五、六、七种只对被接受的实现目标提，看的是当前结果。 */
function acceptedImplementationAttention(draft, evidence) {
    const target = draft.record;
    const result = currentResultOf(target);
    if (!target.accepted || target.workType !== "implementation" || result === null)
        return [];
    const leftUncommitted = target.commitExpected && result.disposition === "left-uncommitted"
        ? [Object.freeze({ kind: "left-uncommitted", ordinal: target.ordinal })]
        : [];
    return [
        ...boundCommitAttention(target, evidence),
        ...unobservedCommitAttention(target, result, evidence),
        ...leftUncommitted,
        ...truncatedPathAttention(target, result, evidence),
    ];
}
function byKind(left, right) {
    return ATTENTION_KIND_RANK[left.kind] - ATTENTION_KIND_RANK[right.kind];
}
/** 一个目标的清单：`onlySpeaking` 为假时每个单元都提第一、二种（评审决定那一份），为真时只提替自己那条验收说话的。 */
function targetAttention(draft, units, evidence, onlySpeaking) {
    const unitItems = units.flatMap((unit, index) => {
        if (onlySpeaking && !unit.speaks)
            return [];
        const item = unitAttention(draft, unit, draft.record.units[index]);
        return item === null ? [] : [item];
    });
    // 稳定排序：同一种里保持单元与结果的次序。
    return [
        ...unitItems,
        ...outsidePromptAttention(draft.record),
        ...acceptedImplementationAttention(draft, evidence),
    ].sort(byKind);
}
function unitKey(targetTaskId, unitId) {
    return `${targetTaskId}\u0000${unitId}`;
}
/** C1：被计入的测试目标的步骤指向这条验收时由这些步骤说话，否则由被计入的实现目标的锚点。 */
function speakersOf(drafts, criterion) {
    const candidates = (workType) => drafts.flatMap((draft) => draft.record.counted && draft.record.workType === workType
        ? draft.units.flatMap((unit, position) => unit.criterion === criterion ? [{ draft, unit, position }] : [])
        : []);
    const steps = candidates("test");
    return steps.length > 0 ? steps : candidates("implementation");
}
function ordinalKey(ordinal) {
    return ordinal === null ? -1 : ordinal;
}
/** C2 的全序，由弱到强：结论、依据强弱、有没有写依据、目标序号（没有的在前）、单元的位置。 */
function weakestFirst(left, right) {
    return (CONCLUSION_RANK[left.unit.conclusion] - CONCLUSION_RANK[right.unit.conclusion] ||
        BASIS_STRENGTH[left.unit.basis] - BASIS_STRENGTH[right.unit.basis] ||
        Math.sign(left.unit.grounds.length) - Math.sign(right.unit.grounds.length) ||
        ordinalKey(left.draft.record.ordinal) - ordinalKey(right.draft.record.ordinal) ||
        left.position - right.position ||
        compareText(left.draft.record.targetTaskId, right.draft.record.targetTaskId));
}
function referencesOf(candidates) {
    const count = (conclusion) => candidates.filter((entry) => entry.unit.conclusion === conclusion).length;
    return Object.freeze({
        total: candidates.length,
        met: count("met"),
        notMet: count("not-met"),
        unknown: count("unknown"),
    });
}
function judgeCriterion(criterion, candidates) {
    const weakest = [...candidates].sort(weakestFirst)[0];
    if (weakest === undefined) {
        return Object.freeze({
            criterion,
            conclusion: "unknown",
            basis: "none",
            grounds: Object.freeze([]),
            groundsRecorded: true,
            decidedBy: null,
            references: referencesOf(candidates),
        });
    }
    return Object.freeze({
        criterion,
        conclusion: weakest.unit.conclusion,
        basis: weakest.unit.basis,
        grounds: weakest.unit.grounds,
        groundsRecorded: weakest.unit.groundsRecorded,
        decidedBy: Object.freeze({
            ordinal: weakest.draft.record.ordinal,
            targetTaskId: weakest.draft.record.targetTaskId,
            unitId: weakest.unit.unitId,
            accepted: weakest.draft.record.accepted,
        }),
        references: referencesOf(candidates),
    });
}
const CRITERION_LABEL = /^(?:(.+)\/)?ac-(\d+)$/u;
/** 一个条目标签的排序键：源需求的条目（没有前缀）在前，并入的按需求标识，各自按条目号；认不出的在最后。 */
function criterionKey(label) {
    const match = CRITERION_LABEL.exec(label);
    if (match === null)
        return ["\uffff", Number.MAX_SAFE_INTEGER];
    return [match[1] ?? "", Number(match[2])];
}
function compareText(left, right) {
    return left < right ? -1 : left > right ? 1 : 0;
}
function criterionOrder(left, right) {
    const [leftPrefix, leftNumber] = criterionKey(left);
    const [rightPrefix, rightNumber] = criterionKey(right);
    return (compareText(leftPrefix, rightPrefix) || leftNumber - rightNumber || compareText(left, right));
}
/**
 * 验收条目的行：读了需求原文时按文档次序；没读时由单元指向的条目按标签排。单元指向而清单里没有的条目接在
 * 后面，所以每个单元都有它的行（C1 才问得出它替不替那一条说话）。
 */
function criteriaOf(records, drafts) {
    const listed = records.criteria ?? [];
    const known = new Set(listed);
    const referenced = new Set(drafts.flatMap((draft) => draft.units.map((unit) => unit.criterion)));
    return [...listed, ...[...referenced].filter((label) => !known.has(label)).sort(criterionOrder)];
}
// ---- 入口 --------------------------------------------------------------------
function answersRecordedOf(records) {
    const parkAnswers = records.targets
        .flatMap((target) => target.decisions)
        .filter((decision) => decision.resumption?.kind === "condition-cleared" &&
        decision.resumption.userAnswer !== null).length;
    return records.answeredEscalationEventIds.length + parkAnswers;
}
function finishTarget(draft, speaking, evidence) {
    const target = draft.record;
    const units = Object.freeze(draft.units.map((unit) => Object.freeze({ ...unit, speaks: speaking.has(unitKey(target.targetTaskId, unit.unitId)) })));
    const judgment = Object.freeze({
        targetTaskId: target.targetTaskId,
        ordinal: target.ordinal,
        workType: target.workType,
        accepted: target.accepted,
        acceptedKnowingFacts: draft.accepting === null ? null : draft.accepting.knowsJudgmentFacts,
        commitExpected: target.commitExpected,
        leftUncommitted: currentResultOf(target)?.disposition === "left-uncommitted",
        units,
        attention: Object.freeze(targetAttention(draft, units, evidence, false)),
    });
    return { judgment, demandAttention: targetAttention(draft, units, evidence, true) };
}
/** 一条 Demand 的判断：按单元、按验收条目，与"需要你看的"两份清单。全函数，不抛。 */
export function judgeDemand(records) {
    const evidenceById = new Map(records.evidence.map((entry) => [entry.evidenceId, entry]));
    const evidence = {
        byId: evidenceById,
        commits: records.evidence.flatMap((entry) => (entry.commit === null ? [] : [entry.commit])),
    };
    const answered = new Set(records.answeredEscalationEventIds);
    const drafts = records.targets.map((target) => draftTarget(target, answered, evidenceById));
    const criteria = criteriaOf(records, drafts).map((criterion) => {
        const speakers = speakersOf(drafts, criterion);
        return { judgment: judgeCriterion(criterion, speakers), speakers };
    });
    const speaking = new Set(criteria.flatMap((entry) => entry.speakers.map((speaker) => unitKey(speaker.draft.record.targetTaskId, speaker.unit.unitId))));
    const finished = drafts.map((draft) => finishTarget(draft, speaking, evidence));
    const attention = finished
        .flatMap((entry) => entry.demandAttention)
        .sort((left, right) => byKind(left, right) || ordinalKey(left.ordinal) - ordinalKey(right.ordinal));
    return Object.freeze({
        targets: Object.freeze(finished.map((entry) => entry.judgment)),
        criteria: Object.freeze(criteria.map((entry) => entry.judgment)),
        attention: Object.freeze(attention),
        acceptsBeforeJudgmentFacts: drafts.filter((draft) => draft.accepting !== null && !draft.accepting.knowsJudgmentFacts).length,
        answersRecorded: answersRecordedOf(records),
    });
}
