import { parseWakeflowDurableIdOfKindOrNull } from "../contracts/identity/wakeflow-durable-id.js";
import { isSha256Digest } from "../foundation/crypto/sha256.js";
import { parseJsonValue } from "../foundation/data/json-value.js";
import { parsePortableResourcePath, } from "../foundation/filesystem/portable-resource-path.js";
import { readStableResourceDirectory, StableDirectoryReadError, } from "../foundation/filesystem/stable-directory-read.js";
import { readStableFile, StableFileReadError } from "../foundation/filesystem/stable-file-read.js";
import { OperationAbortedError } from "../foundation/node/abort-signal.js";
import { parseByteCount } from "../foundation/numeric/byte-count.js";
import { decodeUtf8 } from "../foundation/text/utf8.js";
import { fail, failIo } from "./error.js";
import { hostHelperObservationsRootRef } from "./layout.js";
/** 助手一次观察的上限：16 个 pane 的两份清单加 git worktree 原文远小于它。 */
const OBSERVATION_FILE_MAXIMUM_BYTES = parseByteCount(256 * 1024, "$observationFile.maximumBytes");
/** 观察文件直接放在那个目录下，名字是助手起的：不认子目录，也不认别的扩展名。 */
const OBSERVATION_FILE_NAME_PATTERN = /^[0-9A-Za-z][0-9A-Za-z._-]{0,127}\.json$/u;
export function isHelperObservationFileReference(value) {
    return (typeof value === "object" &&
        value !== null &&
        typeof value.file === "string" &&
        typeof value.digest === "string");
}
/** 名字下不是助手写的那种文件：符号链接、不是普通文件，或超过一次观察的上限。 */
const FOREIGN_FILE_REASONS = new Set(["symlink", "not-file", "too-large"]);
/**
 * 按调用方的下一步分开（L24）：文件不在是 `not-found`（照助手打印的引用原样传）；不是助手写的那种文件是
 * `precondition-failed`（重跑助手）；读不了是 `io-failure`，读的时候一直在变是可重试的 `read-changed`
 * （两者经 `failIo`）。原因都是 `observation-file`，读取的原因在 `causeReason`。
 */
function failObservationFileRead(error, path) {
    if (error.reason === "not-found") {
        fail("not-found", "observation-file", path, { cause: error });
    }
    if (FOREIGN_FILE_REASONS.has(error.reason)) {
        fail("precondition-failed", "observation-file", path, { cause: error });
    }
    failIo("observation-file", path, error);
}
/** 读回一份观察文件的 JSON 内容；`path` 是请求里那个引用成员的路径，拒绝时点名它。 */
export async function readHelperObservationFile(root, hostId, reference, path, signal) {
    const directory = `${hostHelperObservationsRootRef(hostId)}/`;
    if (!reference.file.startsWith(directory) ||
        !OBSERVATION_FILE_NAME_PATTERN.test(reference.file.slice(directory.length))) {
        fail("invalid-request", "observation-file-host", `${path}.file`);
    }
    let read;
    try {
        read = await readStableFile(root, parsePortableResourcePath(reference.file, `${path}.file`), {
            maximumBytes: OBSERVATION_FILE_MAXIMUM_BYTES,
            ...(signal === undefined ? {} : { signal }),
        });
    }
    catch (error) {
        if (error instanceof StableFileReadError)
            failObservationFileRead(error, `${path}.file`);
        throw error;
    }
    if (read.digest !== reference.digest) {
        fail("precondition-failed", "observation-file-digest", `${path}.digest`);
    }
    try {
        return parseJsonValue(JSON.parse(decodeUtf8(read.bytes, path)), path);
    }
    catch (error) {
        fail("precondition-failed", "observation-file-content", `${path}.file`, { cause: error });
    }
}
const NUDGE_FILE_NAME_PATTERN = /^[0-9A-Za-z]{1,32}-nudge-[0-9a-f-]{36}\.json$/u;
const NUDGE_FILE_MAXIMUM_BYTES = parseByteCount(4 * 1024, "$nudgeFile.maximumBytes");
const NUDGE_DIRECTORY_MAXIMUM_ENTRIES = 4096;
const NUDGE_RECORDS_MAXIMUM = 256;
function nudgeRecordOf(value) {
    if (typeof value !== "object" || value === null || Array.isArray(value))
        return null;
    const record = value;
    const { textDigest, sentAt } = record;
    if (record.kind !== "WakeflowWindowNudge")
        return null;
    const windowId = parseWakeflowDurableIdOfKindOrNull(record.windowId, "window");
    if (windowId === null || !isSha256Digest(textDigest))
        return null;
    if (typeof sentAt !== "string" || Number.isNaN(Date.parse(sentAt)))
        return null;
    return Object.freeze({ windowId, textDigest, sentAt });
}
/** 目录里名字是续跑记录的文件，新的在前；目录不在或读不出即没有。 */
async function nudgeFileNames(root, directory, signal) {
    try {
        const listing = await readStableResourceDirectory(root, directory, {
            maximumEntries: NUDGE_DIRECTORY_MAXIMUM_ENTRIES,
            ...(signal === undefined ? {} : { signal }),
        });
        return listing.entries
            .filter((entry) => entry.node.kind === "file" && NUDGE_FILE_NAME_PATTERN.test(entry.name))
            .map((entry) => entry.name)
            .sort()
            .reverse()
            .slice(0, NUDGE_RECORDS_MAXIMUM);
    }
    catch (error) {
        if (!(error instanceof StableDirectoryReadError))
            throw error;
        return Object.freeze([]);
    }
}
/** 一个续跑记录文件；读不出、不是 JSON 或形状不对都当作没有这一条。 */
async function readNudgeRecord(root, file, signal) {
    try {
        const read = await readStableFile(root, file, {
            maximumBytes: NUDGE_FILE_MAXIMUM_BYTES,
            ...(signal === undefined ? {} : { signal }),
        });
        return nudgeRecordOf(JSON.parse(decodeUtf8(read.bytes, "$nudgeFile")));
    }
    catch (error) {
        if (error instanceof OperationAbortedError)
            throw error;
        return null;
    }
}
/**
 * 本宿主的助手留下的续跑短句记录，新的在前、至多 256 条。它只用来归类目标会话里的 prompt：目录不在、
 * 某个文件读不出或形状不对都当作没有那一条——少认一条的后果是那条 prompt 被算成任务包之外来的，
 * 评审者看得见并且可以追问，不会漏报。中止照常上抛。
 */
export async function listHelperNudgeRecords(root, hostId, signal) {
    const directory = hostHelperObservationsRootRef(hostId);
    const records = [];
    for (const name of await nudgeFileNames(root, directory, signal)) {
        const record = await readNudgeRecord(root, parsePortableResourcePath(`${directory}/${name}`, "$nudgeFile"), signal);
        if (record !== null)
            records.push(record);
    }
    return Object.freeze(records);
}
