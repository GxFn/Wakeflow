import { WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA } from "../../contracts/generated/foundation/portable-resource-path.generated.js";
import { WAKEFLOW_SHA256_DIGEST_SCHEMA } from "../../contracts/generated/foundation/sha256-digest.generated.js";
import { WAKEFLOW_UTC_INSTANT_SCHEMA } from "../../contracts/generated/foundation/utc-instant.generated.js";
import { WAKEFLOW_TEST_TARGET_RESULT_REPORT_SCHEMA } from "../../contracts/generated/governance/result/test-target-result-report.generated.js";
import { WAKEFLOW_TEST_TARGET_RESULT_REPORT_V2_SCHEMA } from "../../contracts/generated/governance/result/test-target-result-report-v2.generated.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { parseJsonValue } from "../../foundation/data/json-value.js";
import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { parsePortableResourcePath, } from "../../foundation/filesystem/portable-resource-path.js";
import { createRuntimeJsonSchemaValidator } from "../../foundation/schema/runtime-json-schema.js";
import { parseUtcInstant } from "../../foundation/time/utc-instant.js";
import { readUtcWallClock } from "../../foundation/time/wall-clock.js";
import { admitTargetResultOutsideInstructions, } from "./target-result-outside-instructions.js";
/**
 * Wakeflow Governance / Result：Test Agent提交的逐步执行结果陈述。
 *
 * Report按测试合同逐步记录 observed、证据、verdict 与失败分类（ADR-0012 D4）；整体
 * verdict 由步骤派生。它不解释Evidence真假，不声明product repository change、测试通过、
 * Controller acceptance或Demand completion。TaskPackage（含测试合同）、attempt、Claim和
 * Observation的闭合由TargetResult owner负责。
 */
const REPORT_KIND = "WakeflowTestTargetResultReport";
/**
 * 记录版本（ADR-0030）。版本 2 多了任务包之外收到的指示；测试报告已有逐步的 verdict，不加逐条锚点的结论。
 * 版本 1 的记录原样读入、原样参与摘要，没有那一项就是"未记录"。新报告一律写版本 2。
 */
const LEGACY_REPORT_SCHEMA_VERSION = 1;
const REPORT_SCHEMA_VERSION = 2;
/** Test Report输入或关系失败时的稳定错误。 */
export class TestTargetResultReportError extends ModuleError {
    static code = "wakeflow-test-target-result-report";
}
const fail = failWith(TestTargetResultReportError);
const REPORT_SCHEMA_DEPENDENCIES = [
    WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA,
    WAKEFLOW_SHA256_DIGEST_SCHEMA,
    WAKEFLOW_UTC_INSTANT_SCHEMA,
];
const validateLegacyWire = createRuntimeJsonSchemaValidator(WAKEFLOW_TEST_TARGET_RESULT_REPORT_SCHEMA, REPORT_SCHEMA_DEPENDENCIES);
const validateWire = createRuntimeJsonSchemaValidator(WAKEFLOW_TEST_TARGET_RESULT_REPORT_V2_SCHEMA, REPORT_SCHEMA_DEPENDENCIES);
/**
 * 报告内容在到这里之前已经过一次 Schema：新报告是导入请求的（`report.content`），读回的是它记录版本的。
 * 字段集、词汇、长度、首尾空白与控制字符、步骤号的词法、pass 与失败分类互斥、completed 至少一步、各列表
 * 不重复、摘要的词法都已由它证明（生成类型带品牌，L22）；孤立代理项在 JSON 值的准入就被拒。这里只查 Schema
 * 说不出的，按原来的先后：资源路径（NFC 与唯一结构，路径解析器）、定位符的资源路径不重复、步骤的证据在
 * 定位符里、文本是 NFC、步骤号不重复、blocked 不含 fail（导入请求的 Schema 不查这一条，记录版本的查）。
 * 先后决定先报哪一处，不要调换。
 */
function humanText(value, path) {
    if (value.normalize("NFC") !== value)
        fail("text", path);
    return value;
}
function textList(value, path) {
    return Object.freeze(value.map((entry, index) => humanText(entry, `${path}/${index}`)));
}
function evidenceLocators(value) {
    const locators = value.map((entry, index) => Object.freeze({
        kind: entry.kind,
        ref: parsePortableResourcePath(entry.ref, `$/evidenceLocators/${index}/ref`),
        digest: entry.digest,
    }));
    const refs = locators.map((entry) => entry.ref);
    if (new Set(refs).size !== refs.length) {
        fail("relation", "$/evidenceLocators");
    }
    return Object.freeze(locators);
}
/** 整体判定只从步骤派生；调用方不能自行宣称。 */
export function deriveTestVerdict(steps) {
    if (steps.length === 0)
        return "cannot-conclude";
    if (steps.some((step) => step.verdict === "fail"))
        return "fail";
    if (steps.some((step) => step.verdict === "blocked"))
        return "blocked";
    if (steps.some((step) => step.verdict === "cannot-conclude"))
        return "cannot-conclude";
    return "pass";
}
function stepFailure(value, path) {
    return Object.freeze({
        classification: value.classification,
        likelyOwner: value.likelyOwner,
        recommendedAction: humanText(value.recommendedAction, `${path}/recommendedAction`),
    });
}
function parseSteps(value, locators) {
    const locatorTuples = new Set(locators.map((entry) => `${entry.ref}\0${entry.digest}`));
    const steps = value.map((entry, index) => {
        const path = `$/steps/${index}`;
        const admittedEvidence = Object.freeze({
            ref: parsePortableResourcePath(entry.evidence.ref, `${path}/evidence/ref`),
            digest: entry.evidence.digest,
        });
        if (!locatorTuples.has(`${admittedEvidence.ref}\0${admittedEvidence.digest}`)) {
            fail("relation", `${path}/evidence`);
        }
        return Object.freeze({
            stepId: entry.stepId,
            observed: humanText(entry.observed, `${path}/observed`),
            evidence: admittedEvidence,
            verdict: entry.verdict,
            ...(entry.failure === undefined
                ? {}
                : { failure: stepFailure(entry.failure, `${path}/failure`) }),
        });
    });
    if (new Set(steps.map((entry) => entry.stepId)).size !== steps.length) {
        fail("relation", "$/steps");
    }
    return Object.freeze(steps);
}
/** 准入不含时钟和摘要的Test Agent业务陈述（记录版本 2：共有的六项加任务包之外收到的指示）。 */
export function parseTestTargetResultReportContent(value) {
    const { outsideInstructions, ...common } = value;
    return Object.freeze({
        ...parseCommonContent(common),
        outsideInstructions: admitTargetResultOutsideInstructions(outsideInstructions, "$/outsideInstructions", humanText),
    });
}
function parseCommonContent(value) {
    const locators = evidenceLocators(value.evidenceLocators);
    const steps = parseSteps(value.steps, locators);
    // blocked 不能同时含 fail（失败不是阻断）；completed 至少一步由 Schema 查。覆盖范围由 TargetResult owner
    // 对照合同核对。
    if (value.outcome === "blocked" && steps.some((step) => step.verdict === "fail")) {
        fail("relation", "$/steps");
    }
    return Object.freeze({
        outcome: value.outcome,
        summary: humanText(value.summary, "$/summary"),
        evidenceLocators: locators,
        verification: textList(value.verification, "$/verification"),
        risks: textList(value.risks, "$/risks"),
        steps,
    });
}
/** 摘要的基：每个记录版本恰好是它自己的成员，版本 1 的摘要因此一个字节不变。 */
function reportBasis(value) {
    const common = {
        kind: REPORT_KIND,
        outcome: value.outcome,
        summary: value.summary,
        evidenceLocators: value.evidenceLocators,
        verification: value.verification,
        risks: value.risks,
        steps: value.steps,
        verdict: value.verdict,
        reportedAt: value.reportedAt,
    };
    if (value.schemaVersion === LEGACY_REPORT_SCHEMA_VERSION) {
        return { ...common, schemaVersion: LEGACY_REPORT_SCHEMA_VERSION };
    }
    if (value.outsideInstructions === undefined)
        fail("relation", "$/schemaVersion");
    return {
        ...common,
        schemaVersion: REPORT_SCHEMA_VERSION,
        outsideInstructions: value.outsideInstructions,
    };
}
/** 严格解析并复验self-excluding digest的Test Report。 */
export function parseTestTargetResultReport(value) {
    const json = parseJsonValue(value, "$report");
    const legacy = json !== null &&
        typeof json === "object" &&
        !Array.isArray(json) &&
        json.schemaVersion === LEGACY_REPORT_SCHEMA_VERSION;
    const validated = legacy ? validateLegacyWire(json) : validateWire(json);
    if (!validated.ok)
        fail("schema", validated.path);
    const wire = validated.value;
    const common = {
        outcome: wire.outcome,
        summary: wire.summary,
        evidenceLocators: wire.evidenceLocators,
        verification: wire.verification,
        risks: wire.risks,
        steps: wire.steps,
    };
    const content = wire.schemaVersion === LEGACY_REPORT_SCHEMA_VERSION
        ? { schemaVersion: LEGACY_REPORT_SCHEMA_VERSION, ...parseCommonContent(common) }
        : {
            schemaVersion: REPORT_SCHEMA_VERSION,
            ...parseTestTargetResultReportContent({
                ...common,
                outsideInstructions: wire.outsideInstructions,
            }),
        };
    if (wire.verdict !== deriveTestVerdict(content.steps))
        fail("relation", "$/verdict");
    const basis = reportBasis({
        kind: REPORT_KIND,
        ...content,
        verdict: wire.verdict,
        reportedAt: parseUtcInstant(wire.reportedAt, "$/reportedAt"),
    });
    const reportDigest = wire.reportDigest;
    if (computeCanonicalJsonSha256Digest(basis) !== reportDigest) {
        fail("digest", "$/reportDigest");
    }
    return Object.freeze({ ...basis, reportDigest });
}
/** 使用当前时钟创建一份Test Agent执行结果陈述。 */
export function createTestTargetResultReport(contentValue, options = {}) {
    const content = parseTestTargetResultReportContent(contentValue);
    const reportedAt = readUtcWallClock(options.clock);
    const basis = reportBasis({
        kind: REPORT_KIND,
        schemaVersion: REPORT_SCHEMA_VERSION,
        ...content,
        verdict: deriveTestVerdict(content.steps),
        reportedAt,
    });
    return parseTestTargetResultReport({
        ...basis,
        reportDigest: computeCanonicalJsonSha256Digest(basis),
    });
}
