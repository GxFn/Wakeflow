/**
 * Wakeflow Governance / Observation："需要你看的"那几行的措辞（1.4.8），英文与中文。
 *
 * 两种范围：完成的返回（与之后的归档页）说"目标 N"（规划的先后），评审决定的返回只有一个目标，说"这份结果"，
 * 第一、二种去掉"目标 N，"的前缀。每一行只带标识与计数，从不带 Agent 写的文字：结果在提交之后按账本根与
 * 宿主句柄扫一遍，这里的一行不能在那里失败。至多给出 `ATTENTION_LINES_MAXIMUM` 行，其余记在 `omitted`。
 * 这里没有 I/O。
 */
const ATTENTION_LINES_MAXIMUM = 24;
const UNIT_ID_LIST_MAXIMUM = 4;
function code(value) {
    return `\`${value}\``;
}
function shortOid(commitOid) {
    return commitOid.slice(0, 12);
}
/** 至多四个标识，其余写 `+k`。 */
function unitIdList(unitIds, separator) {
    const shown = unitIds.slice(0, UNIT_ID_LIST_MAXIMUM).map(code).join(separator);
    const rest = unitIds.length - UNIT_ID_LIST_MAXIMUM;
    return rest > 0 ? `${shown} +${rest}` : shown;
}
function plural(count, one, many) {
    return count === 1 ? one : many;
}
/** 第一、二种的主语：完成的返回里是"目标 N，ac-1（锚点 `a`）"，一次接受的返回里没有目标的前缀。 */
function unitSubject(words, criterion, unitId) {
    const unit = `${criterion}${words.open}${words.unit} ${code(unitId)}${words.close}`;
    return words.target === "" ? unit : `${words.target}${words.separator}${unit}`;
}
const ENGLISH = {
    target: (scope, ordinal) => scope === "decision" ? "This result" : ordinal === null ? "A target" : `Target ${ordinal}`,
    result: (scope, ordinal, item) => {
        if (item.results <= 1)
            return ENGLISH.target(scope, ordinal);
        return scope === "decision"
            ? `Result ${item.resultNumber} of this target`
            : `${ENGLISH.target(scope, ordinal)}, result ${item.resultNumber}`;
    },
    acceptedNotMet: (subject, item) => `${subject}: accepted, but the record says ${item.conclusion === "not-met" ? "not met" : "unknown"} (${item.by === "target"
        ? "the target's own report"
        : item.by === "controller"
            ? "the Controller's own check"
            : "the test step"}), and the decision names no delegated item and no answer of yours.`,
    acceptedUnchecked: (subject, item) => `${subject}: counted as covered, but nothing checked it: ${item.own === "not-run"
        ? "the target reported it as not run"
        : "the report holds no result for it"}, and no check of the Controller names it.`,
    boundCommit: (subject, item) => `${subject}: ${plural(item.unitIds.length, "anchor", "anchors")} ${unitIdList(item.unitIds, ", ")} ${plural(item.unitIds.length, "is", "are")} bound to commit record ${code(shortOid(item.commitOid))}, a commit that no result of this target reported.`,
    outsidePrompts: (subject, item) => `${subject}: Wakeflow counted ${item.prompts} ${plural(item.prompts, "prompt", "prompts")} from outside the delivery in the target's session; the report declares none.`,
    commitsUnobserved: (subject, item) => `${subject}: ${item.unobserved} of ${item.reported} reported commits ${plural(item.unobserved, "has no commit record with an observation; what it changed is", "have no commit record with an observation; what they changed is")} not in the record.${item.reported > 8 ? " Only the first 8 are recorded at import." : ""}`,
    leftUncommitted: (subject) => `${subject}: accepted with the change left uncommitted although the task package asked for a commit; nothing of the change was observed.`,
    truncated: (subject, item) => `${subject}: commit ${code(shortOid(item.commitOid))} changed ${item.total} paths; the record keeps the first ${item.kept}.`,
    summary: {
        demandNone: "Nothing in this Demand's record needs your attention.",
        demandListed: (count) => `${count} ${plural(count, "thing in this Demand's record needs", "things in this Demand's record need")} your attention:`,
        decisionNone: "This accept leaves nothing in the record that needs the user's attention.",
        decisionListed: (count) => `This accept leaves ${count} ${plural(count, "thing", "things")} in the record that ${plural(count, "needs", "need")} the user's attention; completion lists those the Demand's outcome rests on:`,
        unavailable: "The archive could not be read back, so this list was not computed; the page lists it at the first refresh that can read the archive.",
        acceptsBefore: (count) => ` ${count} ${plural(count, "accept was", "accepts were")} written before 1.4.8 and ${plural(count, "does", "do")} not record what ${plural(count, "it", "they")} rested on.`,
    },
};
const CHINESE = {
    target: (scope, ordinal) => scope === "decision" ? "这份结果" : ordinal === null ? "一个目标" : `目标 ${ordinal}`,
    result: (scope, ordinal, item) => {
        if (item.results <= 1)
            return CHINESE.target(scope, ordinal);
        return scope === "decision"
            ? `这个目标的第 ${item.resultNumber} 份结果`
            : `${CHINESE.target(scope, ordinal)}，第 ${item.resultNumber} 份结果`;
    },
    acceptedNotMet: (subject, item) => `${subject}：已被接受，而记录里的结论是${item.conclusion === "not-met" ? "不成立" : "不知道"}（${item.by === "target"
        ? "目标自己的报告"
        : item.by === "controller"
            ? "Controller 自己的检查"
            : "测试步骤"}），决定里没有写凭哪一项，也没有你的回答。`,
    acceptedUnchecked: (subject, item) => `${subject}：算作已覆盖，但没有任何核对：${item.own === "not-run" ? "目标报告没跑" : "报告里没有它的结论"}，Controller 的检查也没有点名它。`,
    boundCommit: (subject, item) => `${subject}：锚点 ${unitIdList(item.unitIds, "、")} 绑定的提交记录 ${code(shortOid(item.commitOid))} 不在这个目标任何一份结果报告的提交里。`,
    outsidePrompts: (subject, item) => `${subject}：Wakeflow 在目标会话里数到 ${item.prompts} 条投递之外的 prompt，报告一条也没有申报。`,
    commitsUnobserved: (subject, item) => `${subject}：报告的 ${item.reported} 个提交里有 ${item.unobserved} 个没有带观察的提交记录，它们改了什么不在记录里。${item.reported > 8 ? "导入时只自动记前 8 个。" : ""}`,
    leftUncommitted: (subject) => `${subject}：任务包要求提交，被接受的结果却把改动留着没提交；改了什么没有任何观察。`,
    truncated: (subject, item) => `${subject}：提交 ${code(shortOid(item.commitOid))} 改了 ${item.total} 条路径，记录里只保留前 ${item.kept} 条。`,
    summary: {
        demandNone: "这条 Demand 的记录里没有需要你看的。",
        demandListed: (count) => `这条 Demand 的记录里有 ${count} 处需要你看：`,
        decisionNone: "这次接受没有在记录里留下需要使用者看的事。",
        decisionListed: (count) => `这次接受在记录里留下 ${count} 处需要使用者看的事；完成时列出的是 Demand 的结果所依的那些：`,
        unavailable: "归档没能读回，这份清单没有算出来；页面在第一次读得出归档的刷新时列出它。",
        acceptsBefore: (count) => `有 ${count} 个接受决定写于 1.4.8 之前，没有记录凭什么接受。`,
    },
};
function wordsOf(language) {
    return language === "zh-Hans" ? CHINESE : ENGLISH;
}
function unitWords(language, scope, item) {
    const words = wordsOf(language);
    const target = scope === "decision" ? "" : words.target(scope, item.ordinal);
    return language === "zh-Hans"
        ? {
            target,
            unit: item.unit === "step" ? "步骤" : "锚点",
            separator: "，",
            open: "（",
            close: "）",
        }
        : { target, unit: item.unit, separator: ", ", open: " (", close: ")" };
}
/** 一行，按种类与范围。 */
function attentionLine(item, language, scope) {
    const words = wordsOf(language);
    const subject = words.target(scope, item.ordinal);
    switch (item.kind) {
        case "accepted-not-met":
            return words.acceptedNotMet(unitSubject(unitWords(language, scope, item), item.criterion, item.unitId), item);
        case "accepted-unchecked":
            return words.acceptedUnchecked(unitSubject(unitWords(language, scope, item), item.criterion, item.unitId), item);
        case "bound-commit-unreported":
            return words.boundCommit(subject, item);
        case "outside-prompts-undeclared":
            return words.outsidePrompts(words.result(scope, item.ordinal, item), item);
        case "commits-unobserved":
            return words.commitsUnobserved(subject, item);
        case "left-uncommitted":
            return words.leftUncommitted(subject);
        case "changed-paths-truncated":
            return words.truncated(subject, item);
    }
}
/**
 * 一份清单的摘要与各行：完成的返回在有写于 1.4.8 之前的接受时，摘要末尾多一句——否则"没有"会对一条续接下来
 * 的旧 Demand 说得太满。`maximumLines` 缺省是结果里的上限；归档页按自己的详略两档给。
 */
export function renderDemandAttention(input) {
    const words = wordsOf(input.language).summary;
    const count = input.items.length;
    const maximum = input.maximumLines ?? ATTENTION_LINES_MAXIMUM;
    const head = input.scope === "decision"
        ? count === 0
            ? words.decisionNone
            : words.decisionListed(count)
        : count === 0
            ? words.demandNone
            : words.demandListed(count);
    const tail = input.acceptsBeforeJudgmentFacts > 0
        ? words.acceptsBefore(input.acceptsBeforeJudgmentFacts)
        : "";
    return Object.freeze({
        state: count === 0 ? "none" : "listed",
        summary: `${head}${tail}`,
        lines: Object.freeze(input.items.slice(0, maximum).map((item) => attentionLine(item, input.language, input.scope))),
        omitted: Math.max(0, count - maximum),
    });
}
/** 归档读不回时的那一份：没有行，摘要说清单没算出来。 */
export function renderUnavailableDemandAttention(language) {
    return Object.freeze({
        state: "unavailable",
        summary: wordsOf(language).summary.unavailable,
        lines: Object.freeze([]),
        omitted: 0,
    });
}
