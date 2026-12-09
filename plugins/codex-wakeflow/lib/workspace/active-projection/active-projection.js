import { parseWakeflowDurableIdOfKindOrNull, } from "../../contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { computeSha256Digest } from "../../foundation/crypto/sha256.js";
import { createFileAtomically, replaceFileAtomically, } from "../../foundation/filesystem/durable-atomic-file-write.js";
import { DurableAtomicFileWriteError } from "../../foundation/filesystem/durable-atomic-file-write-contract.js";
import { DurableDirectoryMaterializationError, materializeDirectoryPath, } from "../../foundation/filesystem/durable-directory-materialization.js";
import { removeEmptyDirectoryExactly } from "../../foundation/filesystem/durable-directory-tree-candidate-retirement.js";
import { ExactRegularFileUnlinkError, unlinkRegularFileExactly, } from "../../foundation/filesystem/exact-regular-file-unlink.js";
import { parsePortableResourcePath, } from "../../foundation/filesystem/portable-resource-path.js";
import { classifyPrivateNode } from "../../foundation/filesystem/private-mode-convergence.js";
import { RootedDirectoryError, } from "../../foundation/filesystem/rooted-directory.js";
import { readStableResourceDirectory, readStableResourceDirectoryOrNull, StableDirectoryReadError, } from "../../foundation/filesystem/stable-directory-read.js";
import { StableFileReadError, } from "../../foundation/filesystem/stable-file-read.js";
import { readStrictTextFile, readStrictTextFileOrNull, StrictTextFileError, } from "../../foundation/filesystem/strict-text-file.js";
import { OperationAbortedError, signalOptions, throwIfAborted, } from "../../foundation/node/abort-signal.js";
import { currentUserIdOrNull } from "../../foundation/node/current-user.js";
import { parseByteCount } from "../../foundation/numeric/byte-count.js";
import { truncateToCodePoints } from "../../foundation/text/bounded-text.js";
import { isControlCodePoint } from "../../foundation/text/canonical-text.js";
import { encodeUtf8 } from "../../foundation/text/utf8.js";
import { ACTIVE_PROJECTION_DIRECTORY_MODE } from "../../kernel/active-layout.js";
import { fail, failIo, failLockUnavailable } from "../../kernel/error.js";
import { settleStagesOfDeadWritersStrictly, withWorkspaceLockOrRefuse, } from "../../kernel/workspace-locks.js";
import { demandProjectionIndexRef, demandProjectionProgressRef, demandProjectionRootRef, WAKEFLOW_ACTIVE_PROJECTIONS_ROOT_REF, WAKEFLOW_ACTIVE_ROOT_REF, WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF, WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF, } from "../../kernel/layout.js";
/**
 * Wakeflow Workspace / Active Projection：`.wakeflow-active` 的人读投影（能力卡 9 §9.4，
 * gate-log §13.94 D5）。
 *
 * 容器：`.wakeflow-active` 与 `current` 两个 0700 目录由维护事务独占创建，检查与物化在
 * `kernel/active-layout.ts`。投影：工作区索引、工作区当前状态、每个活动 Demand 的索引与进度页，全部由一份
 * 纯数据事实渲染，文件带 `<!-- wakeflow:…-projection:v1:sha256:<指纹> -->` 标记，0600，
 * 单文件上限 8 MiB。目标分四类：current、missing、stale（带标记但字节不同）、unsafe
 * （符号链接、非普通文件、硬链接数不为 1、不可读、超限或没有标记即手写）；任一目标 unsafe
 * 整轮零写。重写在投影短锁内逐文件 CAS；已不活动的 Demand 页面只在调用方交来"这一轮确实
 * 把活动 Demand 看全了"的证据、且该 id 不在证据里时退休，退休本身再要求每个成员都带标记。
 * 投影只是导航，机器记录才是权威；本模块不读配置、不读事件流，事实由调用方提供。
 */
const ACTIVE_PROJECTION_VERSION = 1;
const ACTIVE_PROJECTION_FILE_MODE = 0o600;
const ACTIVE_PROJECTION_MAXIMUM_BYTES = parseByteCount(8 * 1024 * 1024, "$activeProjection.maximumBytes");
const LOCK_TIMEOUT_MILLISECONDS = 10_000;
const DIRECTORY_MAXIMUM_ENTRIES = 4096;
const MARKER_PATTERN = /<!-- wakeflow:(active|demand)-projection:v1:(sha256:[0-9a-f]{64}) -->/u;
const INLINE_MAXIMUM_LENGTH = 200;
const TEXT = Object.freeze({
    en: Object.freeze({
        indexTitle: "Wakeflow Active Workspace",
        statusTitle: "Workspace Current Status",
        notice: "Generated projection only. Config, requirement packages, and Demand event streams remain authoritative; do not edit by hand.",
        program: "Program",
        programId: "Program ID",
        status: "Current status",
        board: "Requirement board",
        demands: "Active demands",
        waiting: "Waiting on the user",
        waitingNote: "What this workspace cannot move past without you; everything else is the Controller's or a target's turn.",
        waitingDecision: "your decision",
        waitingRoute: "your step",
        waitingAnswer: "your answer",
        waitingQuestions: (count) => ` (${count} questions)`,
        waitingMore: (count) => `… ${count} more`,
        waitingBranches: (count) => `${count} accepted branch${count === 1 ? "" : "es"} recorded as not merged yet: merge or discard`,
        noDemands: "No active Demand.",
        coverageIncomplete: "Demand coverage is incomplete this round: at least one active Demand could not be read, so this list may be missing Demands; wakeflow_status names the unreadable ones.",
        source: "Projection source",
        pods: "Pods",
        podHeader: "| Pod | Placement | Lifecycle | Active demand | Worktrees |",
        demandHeader: "| Demand | Title | Type | Pod | Disposition | Frontier | Owner |",
        unmerged: "Accepted implementation results with a recorded branch",
        unmergedNote: "Branch and commit are what the accepted result recorded. The projection cannot read repository pointers, so a branch listed here may already be merged or deleted; wakeflow_status reports the merge state.",
        unmergedHeader: "| Demand | Target | Repository | Branch | Commit |",
        none: "none",
        back: "Active workspace index",
        demandIndex: "Demand",
        progress: "Developer progress",
        route: "Route",
        frontier: "Frontier",
        owner: "Owner",
        tool: "Suggested tool",
        blockers: "Blockers",
        targets: "Targets",
        targetHeader: "| Target | Work type | Phase | Repository | Window |",
        counts: "Progress counts",
        implementationTargets: "Implementation targets",
        implementationAccepted: "Implementation accepted",
        deliveriesInFlight: "Deliveries in flight",
        resultsAwaitingReview: "Results awaiting review",
        testTargets: "Test targets",
        testAccepted: "Test accepted",
        lastEvent: "Last event",
        streamRevision: "Stream revision",
        awaitingDecision: "Awaiting user decision",
        evidence: "Managed evidence records",
        lifecycle: "Lifecycle",
        requirement: "Requirement package",
        testing: "Testing decision",
        goal: "Goal",
        completion: "Completion definition",
    }),
    "zh-Hans": Object.freeze({
        indexTitle: "Wakeflow 活动工作区",
        statusTitle: "工作区当前状态",
        notice: "仅为生成式投影。Config、需求包与 Demand 事件流仍是权威；请勿手改。",
        program: "程序",
        programId: "程序 ID",
        status: "当前状态",
        board: "需求看板",
        demands: "活动 Demand",
        waiting: "正在等使用者的事项",
        waitingNote: "这个工作区没有你就过不去的事；其余的都轮到 Controller 或目标窗口。",
        waitingDecision: "等你决定",
        waitingRoute: "等你处理",
        waitingAnswer: "等你回答",
        waitingQuestions: (count) => `（${count} 个问题）`,
        waitingMore: (count) => `…… 另有 ${count} 个`,
        waitingBranches: (count) => `有 ${count} 个已接受的分支记录为尚未合并：合并或放弃`,
        noDemands: "当前没有活动 Demand。",
        coverageIncomplete: "本轮活动 Demand 未看全：至少一个活动 Demand 读不出，此列表可能缺项；读不出的由 wakeflow_status 报告。",
        source: "投影来源",
        pods: "Pod",
        podHeader: "| Pod | 位置 | 生命周期 | 活动 Demand | Worktree |",
        demandHeader: "| Demand | 标题 | 类型 | Pod | 处置 | 前沿 | 责任方 |",
        unmerged: "已接受且记录了分支的实现结果",
        unmergedNote: "分支与提交是被接受的结果当时记下的。投影读不到仓库指针，这里列出的分支可能已经合并或删除；合并状态由 wakeflow_status 报告。",
        unmergedHeader: "| Demand | 目标 | 仓库 | 分支 | 提交 |",
        none: "无",
        back: "活动工作区索引",
        demandIndex: "Demand",
        progress: "开发进度",
        route: "路由",
        frontier: "前沿",
        owner: "责任方",
        tool: "建议工具",
        blockers: "阻塞",
        targets: "目标",
        targetHeader: "| 目标 | 工作类型 | 阶段 | 仓库 | 窗口 |",
        counts: "进度计数",
        implementationTargets: "实现目标",
        implementationAccepted: "实现已接受",
        deliveriesInFlight: "投递进行中",
        resultsAwaitingReview: "待评审结果",
        testTargets: "测试目标",
        testAccepted: "测试已接受",
        lastEvent: "最近事件",
        streamRevision: "事件流修订",
        awaitingDecision: "等待用户决定",
        evidence: "受管证据记录",
        lifecycle: "生命周期",
        requirement: "需求包",
        testing: "测试决定",
        goal: "目标",
        completion: "完成定义",
    }),
});
/** 单行文本：去掉控制字符与表格分隔符，压缩空白，有界。 */
function inline(value) {
    let stripped = "";
    for (const character of value) {
        stripped += isControlCodePoint(character.codePointAt(0) ?? 0) ? " " : character;
    }
    const cleaned = stripped.replace(/\|/gu, "\\|").replace(/\s+/gu, " ").trim();
    // 按码点截断（Codex 审阅 R-ROOT-05）：标题在上限处是 emoji 时不能留下 lone surrogate。
    return truncateToCodePoints(cleaned, INLINE_MAXIMUM_LENGTH);
}
function code(value) {
    return `\`${inline(value).replace(/`/gu, "'")}\``;
}
function marker(kind, fingerprint) {
    return `<!-- wakeflow:${kind}-projection:v${ACTIVE_PROJECTION_VERSION}:${fingerprint} -->`;
}
function fingerprintOf(basis) {
    return computeCanonicalJsonSha256Digest({
        kind: "WakeflowActiveProjectionFingerprint",
        version: ACTIVE_PROJECTION_VERSION,
        basis,
    });
}
/** 覆盖不全时在 Demand 列表前加一条提示；complete 与 unobserved 都不加，字节因此相同。 */
function coverageNotice(facts, text) {
    return facts.demandCoverage === "incomplete" ? [`> ${text.coverageIncomplete}`, ""] : [];
}
function workspaceFingerprint(facts) {
    return fingerprintOf({
        language: facts.language,
        configDigest: facts.configDigest,
        demandCoverageIncomplete: facts.demandCoverage === "incomplete",
        pods: facts.pods.map((pod) => ({
            podId: pod.podId,
            name: pod.name,
            placement: pod.placement,
            lifecycle: pod.lifecycle,
            activeDemandId: pod.activeDemandId,
            worktrees: pod.worktrees.map((worktree) => ({ ...worktree })),
        })),
        unmergedAccepted: facts.unmergedAccepted.map((entry) => ({ ...entry })),
        demands: facts.demands.map((demand) => ({
            demandId: demand.demandId,
            title: demand.title,
            demandType: demand.demandType,
            podId: demand.podId,
            streamRevision: demand.streamRevision,
            stateDigest: demand.stateDigest,
            reviewSnapshotDigest: demand.reviewSnapshotDigest,
            route: { ...demand.route, blockers: [...demand.route.blockers] },
        })),
    });
}
function demandFingerprint(language, demand) {
    return fingerprintOf({
        language,
        demandId: demand.demandId,
        streamRevision: demand.streamRevision,
        stateDigest: demand.stateDigest,
        reviewSnapshotDigest: demand.reviewSnapshotDigest,
        podName: demand.podName,
        route: { ...demand.route, blockers: [...demand.route.blockers] },
        awaitingDecision: demand.awaitingDecision,
        evidenceCount: demand.evidenceCount,
        windowTitles: demand.targets.map((target) => target.windowTitle),
    });
}
function relativeFromActive(resourcePath) {
    return resourcePath.slice(`${WAKEFLOW_ACTIVE_ROOT_REF}/`.length);
}
/**
 * 一个活动 Demand 是否停在使用者这里：路由的责任方是使用者，有一个升级给使用者的决定还没有回答，或有一个结果
 * 搁置着等使用者回答（1.4.8：搁置只卡那一个结果，路由的下一步可能仍归 Controller）。
 */
function waitsOnUser(demand) {
    return (demand.route.owner === "user" ||
        demand.awaitingDecision !== null ||
        demand.parkedQuestions.length > 0);
}
/** 搁置的问题多于一个时，每个问题一行缩进的条目，至多这么多个。 */
const PARKED_QUESTIONS_SHOWN = 8;
/**
 * 等的是什么：没有回答的升级优先（1.4.12 批 N2 起它只停被升级的目标，路由的下一步可能仍归 Controller，但使用者欠的
 * 回答排在最前）；其次是搁置着等回答的问题——一个时接在后面，几个时
 * 写个数、每个一行缩进；都没有就给前沿与阻塞原因。头一行之后的缩进行在数组的其余位置。
 */
function waitingSubject(demand, text) {
    if (demand.awaitingDecision !== null) {
        return [`${text.waitingDecision}: ${inline(demand.awaitingDecision)}`];
    }
    const parked = demand.parkedQuestions;
    const [only] = parked;
    if (parked.length === 1 && only !== undefined)
        return [`${text.waitingAnswer}: ${inline(only)}`];
    if (parked.length > 1) {
        const hidden = parked.length - PARKED_QUESTIONS_SHOWN;
        return [
            `${text.waitingAnswer}${text.waitingQuestions(parked.length)}`,
            ...parked.slice(0, PARKED_QUESTIONS_SHOWN).map((question) => `  - ${inline(question)}`),
            ...(hidden > 0 ? [`  - ${text.waitingMore(hidden)}`] : []),
        ];
    }
    const blockers = demand.route.blockers.length === 0 ? "" : ` (${demand.route.blockers.map(inline).join(", ")})`;
    return [`${text.waitingRoute}: ${demand.route.frontier ?? demand.route.disposition}${blockers}`];
}
/**
 * "正在等使用者的事项"（1.4 第 3 段）：停在使用者这里的活动 Demand，加上记录为尚未合并的已接受分支。
 * 只用投影作用域已有的事实，所以不改指纹；看板上等确认的需求包不在其中（它们在看板页上）。
 */
function waitingLines(facts) {
    const text = TEXT[facts.language];
    const lines = facts.demands.filter(waitsOnUser).flatMap((demand) => {
        const [subject, ...questions] = waitingSubject(demand, text);
        return [
            `- [${inline(demand.title)}](${relativeFromActive(demandProjectionIndexRef(demand.demandId))}) · ${code(demand.demandId)} · ${subject}`,
            ...questions,
        ];
    });
    if (facts.unmergedAccepted.length > 0) {
        lines.push(`- [${text.waitingBranches(facts.unmergedAccepted.length)}](${relativeFromActive(WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF)})`);
    }
    return [
        `## ${text.waiting}`,
        "",
        `> ${text.waitingNote}`,
        "",
        ...(lines.length === 0 ? [text.none] : lines),
        "",
    ];
}
function renderIndex(facts, fingerprint) {
    const text = TEXT[facts.language];
    const demands = facts.demands.length === 0
        ? [text.noDemands]
        : facts.demands.map((demand) => `- [${inline(demand.title)}](${relativeFromActive(demandProjectionIndexRef(demand.demandId))}) · ${code(demand.demandId)} · ${inline(demand.route.disposition)}`);
    return `${[
        `# ${text.indexTitle}`,
        "",
        marker("active", fingerprint),
        "",
        `> ${text.notice}`,
        "",
        `- ${text.program}: ${inline(facts.program.displayName)}`,
        `- ${text.programId}: ${code(facts.program.programId)}`,
        `- [${text.status}](${relativeFromActive(WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF)})`,
        `- [${text.board}](current/board/index.md)`,
        "",
        ...waitingLines(facts),
        `## ${text.demands}`,
        "",
        ...coverageNotice(facts, text),
        ...demands,
    ].join("\n")}\n`;
}
function renderStatus(facts, fingerprint) {
    const text = TEXT[facts.language];
    const pods = facts.pods.map((pod) => `| ${inline(pod.name)} ${code(pod.podId)} | ${pod.placement} | ${pod.lifecycle} | ${pod.activeDemandId === null ? text.none : code(pod.activeDemandId)} | ${pod.worktrees.length === 0
        ? text.none
        : pod.worktrees
            .map((worktree) => `${inline(worktree.repositoryName)}: ${worktree.receipt}`)
            .join(", ")} |`);
    const demands = facts.demands.map((demand) => `| [${code(demand.demandId)}](../${relativeFromActive(demandProjectionIndexRef(demand.demandId))}) | ${inline(demand.title)} | ${demand.demandType} | ${inline(demand.podName)} | ${demand.route.disposition} | ${demand.route.frontier ?? "—"} | ${demand.route.owner} |`);
    const unmerged = facts.unmergedAccepted.map((entry) => `| ${code(entry.demandId)} | ${code(entry.targetTaskId)} | ${code(entry.repositoryId)} | ${code(entry.branch)} | ${code(entry.commit)} |`);
    return `${[
        `# ${text.statusTitle}`,
        "",
        marker("active", fingerprint),
        "",
        `> ${text.notice}`,
        "",
        `- ${text.programId}: ${code(facts.program.programId)}`,
        `- ${text.source}: ${code(facts.configDigest)}`,
        "",
        `## ${text.pods}`,
        "",
        text.podHeader,
        "| --- | --- | --- | --- | --- |",
        ...pods,
        "",
        `## ${text.demands}`,
        "",
        ...coverageNotice(facts, text),
        ...(demands.length === 0
            ? [text.noDemands]
            : [text.demandHeader, "| --- | --- | --- | --- | --- | --- | --- |", ...demands]),
        "",
        // 投影按 projection 作用域派生，仓库域被有意置空（§13.94 D5），这一段因此只能说出它
        // 真正有的东西：接受时记下的分支；分支还在不在、合没合并由 wakeflow_status 核对仓库指针。
        `## ${text.unmerged}`,
        "",
        `> ${text.unmergedNote}`,
        "",
        ...(unmerged.length === 0
            ? [text.none]
            : [text.unmergedHeader, "| --- | --- | --- | --- | --- |", ...unmerged]),
        "",
        `[${text.back}](../index.md)`,
    ].join("\n")}\n`;
}
function renderDemandIndex(language, demand, fingerprint) {
    const text = TEXT[language];
    const targets = demand.targets.map((target) => `| ${code(target.targetTaskId)} | ${target.workType} | ${target.phase} | ${target.repositoryId === null ? "—" : code(target.repositoryId)} | ${target.windowTitle === null ? "" : `${inline(target.windowTitle)} `}${code(target.windowId)} |`);
    return `${[
        `# ${text.demandIndex}: ${inline(demand.title)}`,
        "",
        marker("demand", fingerprint),
        "",
        `> ${text.notice}`,
        "",
        `- Demand: ${code(demand.demandId)} (${demand.demandType})`,
        `- ${text.pods}: ${inline(demand.podName)} ${code(demand.podId)}`,
        `- ${text.lifecycle}: ${demand.lifecycle}`,
        `- ${text.streamRevision}: ${demand.streamRevision}`,
        `- [${text.progress}](developer-progress.md)`,
        "",
        `## ${text.route}`,
        "",
        `- ${text.status}: ${demand.route.disposition}`,
        `- ${text.frontier}: ${demand.route.frontier ?? "—"}`,
        `- ${text.owner}: ${demand.route.owner}`,
        `- ${text.tool}: ${demand.route.suggestedTool === null ? "—" : code(demand.route.suggestedTool)}`,
        `- ${text.blockers}: ${demand.route.blockers.length === 0 ? text.none : demand.route.blockers.map(inline).join(", ")}`,
        "",
        `## ${text.targets}`,
        "",
        ...(targets.length === 0
            ? [text.none]
            : [text.targetHeader, "| --- | --- | --- | --- | --- |", ...targets]),
        "",
        `[${text.back}](../../index.md)`,
    ].join("\n")}\n`;
}
function renderDemandProgress(language, demand, fingerprint) {
    const text = TEXT[language];
    const progress = demand.progress;
    return `${[
        `# ${text.progress}: ${inline(demand.title)}`,
        "",
        marker("demand", fingerprint),
        "",
        `> ${text.notice}`,
        "",
        `- Demand: ${code(demand.demandId)}`,
        `- ${text.status}: ${demand.route.disposition} · ${demand.route.frontier ?? "—"} · ${demand.route.owner}`,
        `- ${text.awaitingDecision}: ${demand.awaitingDecision === null ? text.none : inline(demand.awaitingDecision)}`,
        `- ${text.requirement}: ${code(demand.requirementId)}`,
        `- ${text.testing}: ${inline(demand.testingDecision.mode)} · ${inline(demand.testingDecision.summary)}`,
        "",
        `## ${text.goal}`,
        "",
        inline(demand.goal),
        "",
        `## ${text.completion}`,
        "",
        inline(demand.completionDefinition),
        "",
        `## ${text.counts}`,
        "",
        `- ${text.implementationTargets}: ${progress.implementationTargets}`,
        `- ${text.implementationAccepted}: ${progress.implementationAccepted}`,
        `- ${text.deliveriesInFlight}: ${progress.deliveriesInFlight}`,
        `- ${text.resultsAwaitingReview}: ${progress.resultsAwaitingReview}`,
        `- ${text.testTargets}: ${progress.testTargets}`,
        `- ${text.testAccepted}: ${progress.testAccepted}`,
        "",
        `- ${text.evidence}: ${demand.evidenceCount}`,
        `- ${text.lastEvent}: ${demand.lastEventId === null ? text.none : code(demand.lastEventId)} · ${text.streamRevision} ${demand.streamRevision}`,
        "",
        `[${text.demandIndex}](index.md)`,
    ].join("\n")}\n`;
}
function file(resourcePath, kind, demandId, fingerprint, content) {
    const bytes = encodeUtf8(content, `$projection/${resourcePath}`);
    if (bytes.byteLength > ACTIVE_PROJECTION_MAXIMUM_BYTES) {
        fail("capacity-exceeded", "projection-bytes", `$projection/${resourcePath}`);
    }
    return Object.freeze({
        resourcePath,
        kind,
        demandId,
        fingerprint,
        content,
        bytes,
        digest: computeSha256Digest(bytes, `$projection/${resourcePath}`),
    });
}
/** 从事实渲染全部投影文件：两份工作区页面加每个活动 Demand 的两份页面。 */
export function renderActiveProjectionFiles(facts) {
    const fingerprint = workspaceFingerprint(facts);
    const files = [
        file(WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF, "workspace", null, fingerprint, renderIndex(facts, fingerprint)),
        file(WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF, "workspace", null, fingerprint, renderStatus(facts, fingerprint)),
    ];
    for (const demand of facts.demands) {
        const demandPrint = demandFingerprint(facts.language, demand);
        files.push(file(demandProjectionIndexRef(demand.demandId), "demand", demand.demandId, demandPrint, renderDemandIndex(facts.language, demand, demandPrint)), file(demandProjectionProgressRef(demand.demandId), "demand", demand.demandId, demandPrint, renderDemandProgress(facts.language, demand, demandPrint)));
    }
    return Object.freeze(files);
}
/** 一组投影文件的确定性摘要：维护计划用它做步骤目标。 */
export function computeActiveProjectionSetDigest(files) {
    return computeCanonicalJsonSha256Digest({
        kind: "WakeflowActiveProjectionSet",
        version: ACTIVE_PROJECTION_VERSION,
        files: files.map((entry) => ({ resourcePath: entry.resourcePath, digest: entry.digest })),
    });
}
/** 空工作区（fresh 初始化）的事实：只有配置里的 pod，没有 Demand。 */
export function freshActiveProjectionFacts(input) {
    return Object.freeze({
        language: input.language,
        program: input.program,
        configDigest: input.configDigest,
        pods: Object.freeze(input.pods.map((pod) => Object.freeze({
            podId: pod.podId,
            name: pod.name,
            placement: pod.placement,
            lifecycle: pod.lifecycle,
            activeDemandId: null,
            worktrees: Object.freeze(pod.worktrees.map((worktree) => Object.freeze({ ...worktree, receipt: "absent" }))),
        }))),
        unmergedAccepted: Object.freeze([]),
        demands: Object.freeze([]),
        // fresh 初始化只读 Config，没有观察过活动 Demand：不加覆盖提示，也没有证据退休任何页面目录。
        demandCoverage: "unobserved",
        activeDemands: Object.freeze({ observed: false, activeDemandIds: Object.freeze([]) }),
    });
}
function unsafe(resourcePath, targetDigest, reason, source = null) {
    return Object.freeze({
        resourcePath,
        status: "unsafe",
        reason,
        source,
        currentDigest: source?.digest ?? null,
        targetDigest,
    });
}
/** 读失败的分类：中止与根作用域上抛，其余都是 unsafe 的原因（缺失不是失败，读取返回 `null`）。 */
function classifyReadFailure(error) {
    if (error instanceof StableFileReadError) {
        if (error.reason === "root-scope") {
            fail("io-failure", "projection-root-scope", "$root", { cause: error });
        }
        return error.reason === "symlink" || error.reason === "not-file" || error.reason === "too-large"
            ? error.reason
            : "io";
    }
    if (error instanceof StrictTextFileError)
        return "encoding";
    throw error;
}
/**
 * 私有模式收敛修得了的模式（`classifyPrivateNode` 的安全漂移，例如编辑器另存留下的 0644）：页面照样 unsafe、整轮零写，
 * 但 reconcile 先收回模式再重写它，所以 status 与 verify 不把它交给使用者（1.4.12 批 E2a）。
 */
export const ACTIVE_PROJECTION_MODE_DRIFT = "mode-drift";
/** 节点策略：单链接、当前用户所有、私有模式（分类取私有模式普查的同一函数）；违反即 unsafe 的原因。 */
function nodePolicyViolation(node) {
    if (node.linkCount !== 1n)
        return "links";
    const user = currentUserIdOrNull();
    if (user !== null && node.userId !== user)
        return "owner";
    const mode = classifyPrivateNode(node);
    if (mode === "current")
        return null;
    return mode === "safe-drift" ? ACTIVE_PROJECTION_MODE_DRIFT : "mode";
}
async function inspectTarget(root, resourcePath, targetDigest, signal) {
    let read;
    try {
        read = await readStrictTextFileOrNull(root, resourcePath, {
            maximumBytes: ACTIVE_PROJECTION_MAXIMUM_BYTES,
            ...signalOptions(signal),
        });
    }
    catch (error) {
        return unsafe(resourcePath, targetDigest, classifyReadFailure(error));
    }
    if (read === null) {
        return Object.freeze({
            resourcePath,
            status: "missing",
            reason: null,
            source: null,
            currentDigest: null,
            targetDigest,
        });
    }
    const source = Object.freeze({
        resourcePath: read.resourcePath,
        node: read.node,
        byteCount: read.byteCount,
        digest: read.digest,
    });
    const violation = nodePolicyViolation(read.node);
    if (violation !== null)
        return unsafe(resourcePath, targetDigest, violation, source);
    if (read.digest !== targetDigest && !MARKER_PATTERN.test(read.text)) {
        return unsafe(resourcePath, targetDigest, "handwritten", source);
    }
    return Object.freeze({
        resourcePath,
        status: read.digest === targetDigest ? "current" : "stale",
        reason: null,
        source,
        currentDigest: read.digest,
        targetDigest,
    });
}
/** 零写检查每个目标文件的分类。 */
export async function inspectActiveProjectionTargets(root, files, options = {}) {
    const targets = [];
    for (const entry of files) {
        targets.push(await inspectTarget(root, entry.resourcePath, entry.digest, options.signal));
    }
    return Object.freeze(targets);
}
function mapWriteError(error) {
    if (error.reason === "target-exists" ||
        error.reason === "expectation-changed" ||
        error.reason === "expectation-read-failure") {
        fail("concurrency-conflict", "projection-contended", "$projection", {
            cause: error,
            retryable: true,
        });
    }
    failIo("projection-write", "$projection", error);
}
async function ensureProjectionDirectories(root, files, signal) {
    const directories = new Set();
    for (const entry of files) {
        if (entry.demandId !== null)
            directories.add(demandProjectionRootRef(entry.demandId));
    }
    for (const directory of directories) {
        try {
            await materializeDirectoryPath(root, directory, {
                mode: ACTIVE_PROJECTION_DIRECTORY_MODE,
                ...signalOptions(signal),
            });
        }
        catch (error) {
            if (error instanceof DurableDirectoryMaterializationError)
                failIo("projection-directory", `$projection/${directory}`, error);
            throw error;
        }
    }
}
async function writeTarget(root, entry, target, signal) {
    if (target.status === "current")
        return null;
    try {
        if (target.status === "missing") {
            await createFileAtomically(root, entry.resourcePath, entry.bytes, {
                mode: ACTIVE_PROJECTION_FILE_MODE,
                ...signalOptions(signal),
            });
            return "created";
        }
        if (target.source === null)
            fail("unexpected", "projection-source", "$projection");
        await replaceFileAtomically(root, entry.resourcePath, entry.bytes, {
            mode: ACTIVE_PROJECTION_FILE_MODE,
            expected: target.source,
            ...signalOptions(signal),
        });
        return "replaced";
    }
    catch (error) {
        if (error instanceof DurableAtomicFileWriteError)
            mapWriteError(error);
        throw error;
    }
}
async function listDemandProjectionDirectories(root, signal) {
    try {
        const listing = await readStableResourceDirectoryOrNull(root, WAKEFLOW_ACTIVE_PROJECTIONS_ROOT_REF, { maximumEntries: DIRECTORY_MAXIMUM_ENTRIES, ...signalOptions(signal) });
        if (listing === null)
            return Object.freeze([]);
        return Object.freeze(listing.entries
            .flatMap((entry) => {
            // 目录名没有 Schema 证明：这是它唯一的一次解析，别的名字不是 Demand 页面目录。
            const demandId = entry.node.kind === "directory"
                ? parseWakeflowDurableIdOfKindOrNull(entry.name, "demand")
                : null;
            return demandId === null ? [] : [demandId];
        })
            .sort());
    }
    catch (error) {
        if (error instanceof StableDirectoryReadError)
            failIo("projection-listing", "$projection", error);
        throw error;
    }
}
/** 一个带标记的普通单链接文件才是可退休成员；任何别的都让整个目录留下（`null`）。 */
async function retirableMember(root, entry, signal) {
    if (entry.node.kind !== "file" || entry.node.linkCount !== 1n)
        return null;
    try {
        const read = await readStrictTextFile(root, entry.resourcePath, {
            maximumBytes: ACTIVE_PROJECTION_MAXIMUM_BYTES,
            ...signalOptions(signal),
        });
        return MARKER_PATTERN.test(read.text)
            ? { resourcePath: entry.resourcePath, node: read.node }
            : null;
    }
    catch (error) {
        if (error instanceof OperationAbortedError)
            throw error;
        return null;
    }
}
async function retirableMembers(root, directory, signal) {
    let listing;
    try {
        listing = await readStableResourceDirectory(root, directory, {
            maximumEntries: DIRECTORY_MAXIMUM_ENTRIES,
            ...signalOptions(signal),
        });
    }
    catch (error) {
        if (error instanceof OperationAbortedError)
            throw error;
        return null;
    }
    const members = [];
    for (const entry of listing.entries) {
        const member = await retirableMember(root, entry, signal);
        if (member === null)
            return null;
        members.push(member);
    }
    return members;
}
async function unlinkMember(root, member, directory, signal) {
    try {
        await unlinkRegularFileExactly(root, member.resourcePath, {
            expectedNode: member.node,
            ...signalOptions(signal),
        });
    }
    catch (error) {
        if (error instanceof ExactRegularFileUnlinkError)
            failIo("projection-retire", `$projection/${directory}`, error);
        throw error;
    }
}
/** 退休一个已不活动的 Demand 页面目录：每个成员都必须是带标记的普通文件，否则整个目录留下。 */
async function retireDemandProjection(root, demandId, signal) {
    const directory = demandProjectionRootRef(demandId);
    const members = await retirableMembers(root, directory, signal);
    if (members === null)
        return Object.freeze({ demandId, disposition: "unsafe" });
    for (const member of members)
        await unlinkMember(root, member, directory, signal);
    try {
        // 成员退完后目录应当为空：按身份与模式精确删除，不同步父目录（可重建的派生页面，§13.166）。
        const snapshot = await root.inspectExistingResource(directory, `$projection/${directory}`);
        await removeEmptyDirectoryExactly(root, directory, snapshot.node, snapshot.node.permissionBits, signal, "none");
    }
    catch (error) {
        fail("io-failure", "projection-retire-directory", `$projection/${directory}`, {
            cause: error,
        });
    }
    return Object.freeze({ demandId, disposition: "retired" });
}
/** 目标的父目录尚不存在（首次发布前的 Demand 页面目录）：那里不可能有暂存文件，无需退休。 */
async function stageParentPresent(root, resourcePath) {
    const errorPath = `$projection/${resourcePath}`;
    const parent = parsePortableResourcePath(resourcePath.slice(0, resourcePath.lastIndexOf("/")), errorPath);
    try {
        return (await root.inspectResourceOrNull(parent, errorPath)) !== null;
    }
    catch (error) {
        if (error instanceof RootedDirectoryError) {
            fail("io-failure", "projection-stage", errorPath, { cause: error });
        }
        throw error;
    }
}
/** 这一轮渲染的页面按所在目录分组，组内保持渲染的顺序。 */
function pagesByDirectory(files) {
    const groups = new Map();
    for (const entry of files) {
        const directory = entry.resourcePath.slice(0, entry.resourcePath.lastIndexOf("/"));
        groups.set(directory, [...(groups.get(directory) ?? []), entry.resourcePath]);
    }
    return [...groups.values()];
}
/** 结算一个目录里这一组页面的暂存；属主还活着或说不清的暂存让这一轮失败。 */
async function settleDirectoryStages(root, pages, signal) {
    const first = pages[0];
    if (first === undefined || !(await stageParentPresent(root, first)))
        return;
    await settleStagesOfDeadWritersStrictly(root, pages, "closed", signal, (cause) => cause === undefined
        ? fail("io-failure", "projection-stage-active", `$projection/${first}`)
        : fail("io-failure", "projection-stage", `$projection/${first}`, { cause }));
}
/**
 * 一个目录结算一次，目标是这一轮渲染在该目录里的全部页面。恢复只认闭合的目标集合：逐页结算时，同目录
 * 里另一页的死暂存会被当成"集合之外的暂存"，把排在它前面的页挡住（L10）。
 */
async function settleStages(root, files, signal) {
    for (const pages of pagesByDirectory(files))
        await settleDirectoryStages(root, pages, signal);
}
/** 投影锁拿不到：只有等到超时是另一轮发布在进行（可重试的争用），别的由内核的锁出口分类（L24）。 */
function mapLockError(error) {
    if (error.reason === "timeout") {
        fail("concurrency-conflict", "projection-contended", "$projection", {
            cause: error,
            retryable: true,
        });
    }
    failLockUnavailable("projection-lock", "$projection", error);
}
function receiptOf(disposition, targets, retired) {
    return Object.freeze({
        disposition,
        targets,
        retired,
        observationDigest: computeCanonicalJsonSha256Digest({
            kind: "WakeflowActiveProjectionPublication",
            disposition,
            targets: targets.map((target) => ({
                resourcePath: target.resourcePath,
                status: target.status,
                reason: target.reason,
                currentDigest: target.currentDigest,
                targetDigest: target.targetDigest,
            })),
            retired: retired.map((entry) => ({ ...entry })),
        }),
    });
}
/**
 * 在投影锁内让磁盘等于渲染结果：任一目标 unsafe 整轮零写；否则缺失创建、过期 CAS 替换、
 * 当前不动；`files` 之外的 Demand 页面目录只在 `activeDemands` 证明这一轮看全了活动
 * Demand、且全部成员带标记时退休。
 *
 * `render` 是闭包时先取锁再渲染：观察与落盘之间没有第二个发布方插队的窗口。上一个发布方死在写到一半
 * 时留下的暂存，由下一次发布在锁内先结算——它读的是同一批目标所在的目录，锁内读才不会撞上另一个发布方
 * 正在写的活动 stage。锁是内核咨询锁（ADR-0033）：持有者死掉不留下锁，所以每一次发布都先结算，不再
 * 取决于"发现了一把死锁"。
 */
export async function publishActiveProjection(root, render, options = {}) {
    const signal = options.signal;
    throwIfAborted(signal);
    return withWorkspaceLockOrRefuse(root, "active-projection", () => renderAndPublishLocked(root, render, options), mapLockError, {
        acquireTimeoutMilliseconds: options.acquireTimeoutMilliseconds ?? LOCK_TIMEOUT_MILLISECONDS,
        ...signalOptions(signal),
    });
}
/** 锁内的一轮：渲染（或接过已渲染的文件）、结算上一个发布方留下的暂存、再发布。 */
async function renderAndPublishLocked(root, render, options) {
    const signal = options.signal;
    const rendering = typeof render === "function" ? await render() : { files: render };
    const evidence = rendering.activeDemands ?? options.activeDemands;
    await settleStages(root, rendering.files, signal);
    return publishLocked(root, rendering.files, evidence, signal);
}
async function writeTargets(root, files, before, signal) {
    let disposition = "current";
    for (const [index, entry] of files.entries()) {
        const target = before[index];
        if (target === undefined)
            fail("unexpected", "projection-target", "$projection");
        const outcome = await writeTarget(root, entry, target, signal);
        if (outcome === "replaced")
            disposition = "updated";
        else if (outcome === "created" && disposition === "current")
            disposition = "created";
    }
    return disposition;
}
/**
 * 退休遍历需要"不活动"的正面证据：没有证据、或这一轮没把活动 Demand 看全（域读不出、
 * 或其中某个 Demand 读不出）就一个目录都不删——`files` 里缺一个 Demand 既可能是它真的
 * 不活动，也可能只是这一轮没读出来，两者在 `files` 上无法区分。
 */
async function retireInactiveDemandProjections(root, files, evidence, signal) {
    if (evidence === undefined || !evidence.observed)
        return Object.freeze([]);
    const active = new Set(evidence.activeDemandIds);
    for (const entry of files) {
        if (entry.demandId !== null)
            active.add(entry.demandId);
    }
    const retired = [];
    for (const demandId of await listDemandProjectionDirectories(root, signal)) {
        if (active.has(demandId))
            continue;
        retired.push(await retireDemandProjection(root, demandId, signal));
    }
    return Object.freeze(retired);
}
async function publishLocked(root, files, evidence, signal) {
    const before = await inspectActiveProjectionTargets(root, files, signalOptions(signal));
    if (before.some((target) => target.status === "unsafe")) {
        return receiptOf("unsafe", before, Object.freeze([]));
    }
    await ensureProjectionDirectories(root, files, signal);
    const disposition = await writeTargets(root, files, before, signal);
    const retired = await retireInactiveDemandProjections(root, files, evidence, signal);
    const after = await inspectActiveProjectionTargets(root, files, signalOptions(signal));
    if (after.some((target) => target.status !== "current")) {
        fail("io-failure", "projection-commit-uncertain", "$projection");
    }
    return receiptOf(disposition, after, retired);
}
