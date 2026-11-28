import { WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA } from "../../../contracts/generated/foundation/portable-resource-path.generated.js";
import { WAKEFLOW_SHA256_DIGEST_SCHEMA } from "../../../contracts/generated/foundation/sha256-digest.generated.js";
import { WAKEFLOW_DEMAND_AUTHORITY_SCHEMA } from "../../../contracts/generated/governance/demand/demand-authority.generated.js";
import { WAKEFLOW_LEDGER_AUTHORITY_MEMBER_REFERENCE_SCHEMA } from "../../../contracts/generated/governance/ledger/ledger-authority-member-reference.generated.js";
import { parseWakeflowDurableIdOfKind, } from "../../../contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../../foundation/crypto/canonical-json-sha256.js";
import { parseSha256Digest } from "../../../foundation/crypto/sha256.js";
import { parseDeterministicJsonDocument, renderDeterministicJsonDocument, } from "../../../foundation/data/deterministic-json-document.js";
import { parseJsonValue } from "../../../foundation/data/json-value.js";
import { failWith, ModuleError } from "../../../foundation/error/module-error.js";
import { parsePortableResourcePath, } from "../../../foundation/filesystem/portable-resource-path.js";
import { throwIfAborted } from "../../../foundation/node/abort-signal.js";
import { createRuntimeJsonSchemaValidator } from "../../../foundation/schema/runtime-json-schema.js";
import { parseLedgerAuthorityMemberReference, } from "../../ledger/ledger-authority-store.js";
import { computeDemandIdentityDigest, } from "./demand-identity.js";
/**
 * Wakeflow Governance / Demand Model：事件溯源聚合发布所需的必需权威关系验证。
 *
 * 权威关系记录只保存可解析的需求包成员引用、身份语义摘要和测试决定。四类
 * Demand 都要求 `requirement` 与 `landing` 各恰好一个成员（ADR-0011 D3）；测试环境不再
 * 由 Ledger 成员证明，`environmentMemberRef` 恒为 `null`。本模块不写入 Ledger 或
 * Demand 文件，也不追加事件流。
 */
const DEMAND_AUTHORITY_ARTIFACT_KIND = "wakeflow-demand-authority";
const DEMAND_AUTHORITY_SCHEMA_VERSION = 1;
export class DemandAuthorityError extends ModuleError {
    static code = "wakeflow-demand-authority";
}
const fail = failWith(DemandAuthorityError);
const PACKAGE_ROLES = Object.freeze(["requirement", "landing"]);
/**
 * 真实环境Test执行的环境权威成员角色。Confirmation family 退役后，需求包的
 * `landing.md`（落地方案与测试决策）充当环境权威，`requirement.md` 充当Test Basis；
 * Pod 切片按 ADR-0010 接管专用环境权威前，二者由同一需求包记录冻结。
 */
export const TEST_ENVIRONMENT_AUTHORITY_ROLE = "landing";
const REQUIRED_ROLES = Object.freeze({
    requirement: PACKAGE_ROLES,
    bug: PACKAGE_ROLES,
    supplement: PACKAGE_ROLES,
    research: PACKAGE_ROLES,
});
// biome-ignore lint/suspicious/noControlCharactersInRegex: the pattern exists to reject control characters in record text
const CONTROL_EXCEPT_LF_PATTERN = /\r|[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/u;
const validateWire = createRuntimeJsonSchemaValidator(WAKEFLOW_DEMAND_AUTHORITY_SCHEMA, [
    WAKEFLOW_LEDGER_AUTHORITY_MEMBER_REFERENCE_SCHEMA,
    WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA,
    WAKEFLOW_SHA256_DIGEST_SCHEMA,
]);
function referenceLocationKey(reference) {
    return [
        reference.family,
        reference.recordId,
        reference.recordRef,
        reference.memberPath,
        reference.memberRef,
    ].join("\u0000");
}
function parseReferences(values, base) {
    const parsed = values.map((value) => parseLedgerAuthorityMemberReference(value));
    const first = parsed[0];
    if (first === undefined)
        fail("schema", `${base}/authorityRefs`);
    const mutableReferences = [first];
    mutableReferences.push(...parsed.slice(1));
    const references = Object.freeze(mutableReferences);
    for (let index = 1; index < references.length; index += 1) {
        const previous = references[index - 1];
        const current = references[index];
        if (previous === undefined ||
            current === undefined ||
            referenceLocationKey(previous) >= referenceLocationKey(current)) {
            fail("ordering", `${base}/authorityRefs/${index}`);
        }
    }
    return references;
}
function parseCanonicalText(value, path) {
    if (!value.isWellFormed() ||
        value.normalize("NFC") !== value ||
        CONTROL_EXCEPT_LF_PATTERN.test(value)) {
        fail("text", path);
    }
    return value;
}
function parseTestingDecision(value, base) {
    const path = `${base}/testingDecision`;
    const environmentMemberRef = value.environmentMemberRef === null
        ? null
        : parsePortableResourcePath(value.environmentMemberRef, `${path}/environmentMemberRef`);
    return Object.freeze({
        mode: value.mode,
        summary: parseCanonicalText(value.summary, `${path}/summary`),
        environmentMemberRef,
    });
}
function assertIdentityRelations(authority, identity, base, root) {
    if (authority.demandId !== identity.demandId ||
        authority.identityDigest !== computeDemandIdentityDigest(identity)) {
        fail("identity", root);
    }
    // 每个成员都必须来自身份所记录的同一个需求包记录。
    if (authority.authorityRefs.some((entry) => entry.recordId !== identity.source.requirementId ||
        entry.recordRef !== identity.source.recordRef ||
        entry.recordDigest !== identity.source.recordDigest)) {
        fail("identity", `${base}/authorityRefs`);
    }
    // 每个必需角色恰好一个成员：下游按角色 `.find` 环境权威，不允许两个成员争同一角色。
    const roleCounts = new Map();
    for (const entry of authority.authorityRefs) {
        roleCounts.set(entry.role, (roleCounts.get(entry.role) ?? 0) + 1);
    }
    for (const role of REQUIRED_ROLES[identity.demandType]) {
        if (roleCounts.get(role) !== 1)
            fail("role", `${base}/authorityRefs`);
    }
    if (identity.demandType === "research"
        ? authority.testingDecision.mode !== "not-applicable"
        : authority.testingDecision.mode === "not-applicable") {
        fail("testing", `${base}/testingDecision/mode`);
    }
    if (authority.testingDecision.environmentMemberRef !== null) {
        fail("testing", `${base}/testingDecision/environmentMemberRef`);
    }
}
/**
 * 解析 Demand Authority；提供 Identity 时，同时验证摘要、角色、测试和位置关系。`errorPath` 是这份
 * Authority 在外层记录里的位置（命令或发布事务里的 `$/authority`）：拒绝的位置接在它后面；单独解析时
 * 不给，位置相对 Authority 本身（JSON 准入的根是 `$authority`）。字段的值错误由各自的解析器说出。
 */
export function parseDemandAuthority(value, identity, errorPath) {
    const root = errorPath ?? "$authority";
    const base = errorPath ?? "$";
    const json = parseJsonValue(value, root);
    const result = validateWire(json);
    if (!result.ok)
        fail("schema", `${base}${result.path.slice(1)}`);
    const authority = Object.freeze({
        artifactKind: DEMAND_AUTHORITY_ARTIFACT_KIND,
        schemaVersion: DEMAND_AUTHORITY_SCHEMA_VERSION,
        demandId: parseWakeflowDurableIdOfKind(result.value.demandId, "demand", `${base}/demandId`),
        identityDigest: parseSha256Digest(result.value.identityDigest, `${base}/identityDigest`),
        authorityRefs: parseReferences(result.value.authorityRefs, base),
        testingDecision: parseTestingDecision(result.value.testingDecision, base),
    });
    if (identity !== undefined)
        assertIdentityRelations(authority, identity, base, root);
    return authority;
}
/** 从 Identity 和草稿创建强制 Authority，并规范化引用顺序。 */
export function createDemandAuthority(identity, draft) {
    const sortedRefs = [...draft.authorityRefs].sort((left, right) => {
        const leftKey = referenceLocationKey(left);
        const rightKey = referenceLocationKey(right);
        return leftKey < rightKey ? -1 : leftKey > rightKey ? 1 : 0;
    });
    return parseDemandAuthority({
        artifactKind: DEMAND_AUTHORITY_ARTIFACT_KIND,
        schemaVersion: DEMAND_AUTHORITY_SCHEMA_VERSION,
        demandId: identity.demandId,
        identityDigest: computeDemandIdentityDigest(identity),
        authorityRefs: sortedRefs,
        testingDecision: draft.testingDecision,
    }, identity);
}
/**
 * 通过 `LedgerAuthorityStore` 解析每个成员，并证明每个成员都属于同一 Program；
 * 成员与身份需求包记录的绑定由解析时的身份关系检查保证。
 */
export async function admitDemandAuthority(identity, authority, ledgerStore, options = {}) {
    const { signal } = options;
    throwIfAborted(signal);
    const resolved = [];
    // 账本自己的失败由账本说出；中止原样上抛。
    const ledgerResolutions = await ledgerStore.resolveMemberReferences(authority.authorityRefs, signal === undefined ? undefined : { signal });
    for (const [index, resolution] of ledgerResolutions.entries()) {
        const record = resolution.loaded;
        if (record.record.programId !== identity.programId) {
            fail("resolution", `$/authorityRefs/${index}`);
        }
        resolved.push(Object.freeze({
            reference: resolution.reference,
            record,
        }));
    }
    return Object.freeze({
        identity,
        authority,
        resolvedAuthority: Object.freeze(resolved),
    });
}
export function renderDemandAuthority(authority) {
    return renderDeterministicJsonDocument(authority, "$authority");
}
export function parseDemandAuthorityDocument(text, identity) {
    const json = parseDeterministicJsonDocument(text, "$authority");
    const authority = parseDemandAuthority(json, identity);
    if (renderDemandAuthority(authority) !== text) {
        fail("representation", "$authority");
    }
    return authority;
}
export function computeDemandAuthorityDigest(authority) {
    return computeCanonicalJsonSha256Digest(authority);
}
