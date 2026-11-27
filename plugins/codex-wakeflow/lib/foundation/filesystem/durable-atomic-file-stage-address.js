import { threadId } from "node:worker_threads";
import { computeSha256Digest, parseSha256Digest, Sha256Error, } from "../crypto/sha256.js";
import { failWith, ModuleError } from "../error/module-error.js";
import { createUuidV4, parseUuidV4, UuidV4Error } from "../identity/uuid-v4.js";
import { observePidOwnerSync } from "../node/process-instance.js";
import { encodeUtf8 } from "../text/utf8.js";
import { splitPortableResourcePath } from "./portable-resource-path.js";
export class DurableAtomicFileStageAddressError extends ModuleError {
    static code = "wakeflow-durable-atomic-file-stage-address";
}
const STAGE_PREFIX = ".wakeflow-atomic-";
const STAGE_FORMAT_VERSION = "v1";
const MAXIMUM_STAGE_FILE_NAME_LENGTH = 238;
const STAGE_PATTERN = /^(?:\.wakeflow-atomic-v1-)(?<operation>create|replace)-(?<target>[0-9a-f]{64})-(?<input>[0-9a-f]{64})-m(?<mode>[0-7]{3})__(?<pid>[1-9][0-9]*)-(?<threadId>0|[1-9][0-9]*)-(?<attempt>[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.tmp$/u;
const ACTIVE_STAGE_TOKENS = new Set();
const ISSUED_STAGE_ADDRESSES = new WeakSet();
const fail = failWith(DurableAtomicFileStageAddressError);
function parseOperation(value) {
    if (value !== "create" && value !== "replace") {
        fail("input", "$operation");
    }
    return value;
}
function parseMode(value) {
    if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 0o777) {
        fail("input", "$mode");
    }
    return value;
}
function parseDigestHex(value, path) {
    if (typeof value !== "string")
        fail("digest", path);
    try {
        return parseSha256Digest(`sha256:${value}`, path);
    }
    catch (error) {
        if (error instanceof Sha256Error)
            fail("digest", path, error);
        throw error;
    }
}
function digestHex(value) {
    return value.slice("sha256:".length);
}
function parseOwnerInteger(value, allowZero, path) {
    if (value === undefined)
        fail("identifier", path);
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < (allowZero ? 0 : 1)) {
        fail("identifier", path);
    }
    return parsed;
}
/**
 * 计算目标可移植引用的脱敏、稳定暂存路由摘要。路径是类型化的；保留前缀的名字不能是目标
 * （领域规则，留下）。
 */
export function computeDurableAtomicFileStageTargetDigest(resourcePath) {
    const resourceName = splitPortableResourcePath(resourcePath).at(-1);
    if (resourceName === undefined || hasDurableAtomicFileStagePrefix(resourceName)) {
        fail("input", "$resourcePath");
    }
    return computeSha256Digest(encodeUtf8(resourcePath, "$resourcePath"));
}
/** 判断名称是否占用 Wakeflow 原子暂存文件保留前缀；该结果不代表格式已经有效。 */
export function hasDurableAtomicFileStagePrefix(value) {
    return value.startsWith(STAGE_PREFIX);
}
/** 解析自描述原子暂存文件名；不授予清理权限。 */
export function parseDurableAtomicFileStageFileName(value) {
    if (typeof value !== "string" || value.length > MAXIMUM_STAGE_FILE_NAME_LENGTH) {
        fail("input", "$fileName");
    }
    const groups = STAGE_PATTERN.exec(value)?.groups;
    if (groups === undefined)
        fail("input", "$fileName");
    const operation = parseOperation(groups.operation);
    const pid = parseOwnerInteger(groups.pid, false, "$/pid");
    const candidateThreadId = parseOwnerInteger(groups.threadId, true, "$/threadId");
    const attempt = groups.attempt;
    if (attempt === undefined)
        fail("identifier", "$/attempt");
    try {
        parseUuidV4(attempt, "$/attempt");
    }
    catch (error) {
        if (error instanceof UuidV4Error)
            fail("identifier", "$/attempt", error);
        throw error;
    }
    const token = `${pid}-${candidateThreadId}-${attempt}`;
    return Object.freeze({
        operation,
        targetResourcePathDigest: parseDigestHex(groups.target, "$/target"),
        inputDigest: parseDigestHex(groups.input, "$/input"),
        mode: parseMode(Number.parseInt(groups.mode ?? "", 8)),
        pid,
        threadId: candidateThreadId,
        token,
        fileName: value,
    });
}
/**
 * 为一次原子写入签发并登记进程内活动暂存地址。参数是类型化的；拼出的文件名再按文件名文法解析
 * 一次，权限位越界在那里失败。
 */
export function issueDurableAtomicFileStageAddress(operation, resourcePath, inputDigest, mode) {
    const targetResourcePathDigest = computeDurableAtomicFileStageTargetDigest(resourcePath);
    let attempt;
    try {
        attempt = createUuidV4();
    }
    catch (error) {
        if (error instanceof UuidV4Error)
            fail("identifier", "$/attempt", error);
        throw error;
    }
    const token = `${process.pid}-${threadId}-${attempt}`;
    const fileName = `${STAGE_PREFIX}${STAGE_FORMAT_VERSION}-${operation}-${digestHex(targetResourcePathDigest)}-${digestHex(inputDigest)}-m${mode.toString(8).padStart(3, "0")}__${token}.tmp`;
    const address = parseDurableAtomicFileStageFileName(fileName);
    ACTIVE_STAGE_TOKENS.add(address.token);
    ISSUED_STAGE_ADDRESSES.add(address);
    return address;
}
/**
 * 结束本进程签发的暂存地址所有者生命周期；不会操作任何文件。只认签发登记里的那个对象：
 * 形状相同的副本不是签发的地址（签发标记是运行时证明，保留）。
 */
export function releaseDurableAtomicFileStageAddress(value) {
    if (!ISSUED_STAGE_ADDRESSES.has(value)) {
        fail("not-issued", "$address");
    }
    ACTIVE_STAGE_TOKENS.delete(value.token);
    ISSUED_STAGE_ADDRESSES.delete(value);
}
/**
 * 保守判断暂存资源所有者状态；未知或仍在活动时，恢复流程都不得删除资源。别的进程留下的暂存只在名字里
 * 记着 pid：调用方把暂存节点自己的事实（属主、最后修改时刻）交进来时，pid 被重用或属于别的用户也判得出
 * 所有者已经不在（open-items B7，规则见 `observePidOwnerSync`）；不给节点时就是 `kill(pid, 0)`。
 * 地址是本模块解析或签发的类型化值，不再从文件名复验一遍。
 */
export function readDurableAtomicFileStageOwnerState(address, node) {
    if (address.pid === process.pid) {
        if (address.threadId !== threadId)
            return "unknown";
        return ACTIVE_STAGE_TOKENS.has(address.token) ? "active" : "inactive";
    }
    return observePidOwnerSync(address.pid, node);
}
