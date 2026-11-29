import { lstat, readdir, readFile, realpath, stat } from "node:fs/promises";
import nodePath from "node:path";
import { ModuleError } from "../error/module-error.js";
import { readNodeSystemErrorCode } from "../node/node-system-error.js";
import { CONTROL_PATTERN } from "../text/canonical-text.js";
import { createFileNodeSnapshot, FileNodeSnapshotError, } from "./file-node-snapshot.js";
/** 绝对路径节点观察失败时返回的稳定、脱敏错误；原始异常只留在 `cause` 上。 */
export class AbsoluteNodeObservationError extends ModuleError {
    static code = "wakeflow-absolute-node-observation";
    constructor(reason, path, cause) {
        super(reason, path, cause === undefined ? undefined : { cause });
    }
}
function fail(reason, path, cause) {
    throw new AbsoluteNodeObservationError(reason, path, cause);
}
function normalizeErrorPath(value, fallback) {
    return typeof value === "string" && value.length > 0 ? value : fallback;
}
/** 规范绝对路径的规则（路径来自持久回执、环境或拼接，类型表达不了）。 */
function parseAbsolutePath(value, path) {
    if (value.length === 0 ||
        value !== value.trim() ||
        !value.isWellFormed() ||
        CONTROL_PATTERN.test(value) ||
        !nodePath.isAbsolute(value) ||
        nodePath.resolve(value) !== value) {
        fail("input", path);
    }
    return value;
}
function isAbsence(error) {
    const code = readNodeSystemErrorCode(error);
    return code === "ENOENT" || code === "ENOTDIR";
}
function snapshot(stats, path) {
    try {
        return createFileNodeSnapshot(stats, path);
    }
    catch (error) {
        if (error instanceof FileNodeSnapshotError)
            fail("inspection-failure", path, error);
        throw error;
    }
}
/**
 * 观察一个绝对路径：节点快照加 `realpath`。路径不存在（含中途不是目录）为 `missing`；其余
 * 观察失败为 `inspection-failure`。缺省按链接本身观察（`lstat`，`kind` 为 `symbolic-link`），
 * `follow: true` 跟随链接观察目标（`stat`）；`realPath` 两种情况下都是规范路径。
 */
export async function observeAbsoluteNode(value, options = {}) {
    const { follow = false, errorPath } = options;
    const path = normalizeErrorPath(errorPath, "$node");
    const absolutePath = parseAbsolutePath(value, path);
    let stats;
    try {
        stats = follow
            ? await stat(absolutePath, { bigint: true })
            : await lstat(absolutePath, { bigint: true });
    }
    catch (error) {
        if (isAbsence(error))
            return Object.freeze({ state: "missing" });
        fail("inspection-failure", path, error);
    }
    const node = snapshot(stats, path);
    let realPath;
    try {
        realPath = await realpath(absolutePath);
    }
    catch (error) {
        if (isAbsence(error))
            return Object.freeze({ state: "missing" });
        fail("inspection-failure", path, error);
    }
    return Object.freeze({ state: "present", node, realPath });
}
/**
 * 一个路径（先按当前目录解析）跟随链接后的规范路径；不在、不是规范的绝对路径或没能检查都是 null。
 * 这是调用方自己的读法——把"没能检查"当成没有（窗口根与 worktree 检出的身份比对）；需要分开这两种
 * 情况的调用方直接用 `observeAbsoluteNode`。
 */
export async function observeRealPathOrNull(candidate) {
    try {
        const observed = await observeAbsoluteNode(nodePath.resolve(candidate), { follow: true });
        return observed.state === "present" ? observed.realPath : null;
    }
    catch {
        return null;
    }
}
/**
 * 读一个绝对路径上的小普通文件（UTF-8，跟随符号链接）。不存在、不是普通文件或超过
 * `maximumBytes` 返回 null；其余失败为 `read-failure`。
 */
export async function readAbsoluteRegularFileText(value, maximumBytes, errorPath) {
    const path = normalizeErrorPath(errorPath, "$file");
    const absolutePath = parseAbsolutePath(value, path);
    if (!Number.isSafeInteger(maximumBytes) || maximumBytes < 0)
        fail("input", path);
    const observed = await observeAbsoluteNode(absolutePath, { follow: true, errorPath: path });
    if (observed.state === "missing" || observed.node.kind !== "file")
        return null;
    if (observed.node.byteCount > maximumBytes)
        return null;
    try {
        return await readFile(absolutePath, "utf8");
    }
    catch (error) {
        if (isAbsence(error))
            return null;
        fail("read-failure", path, error);
    }
}
/**
 * 列出一个绝对路径目录的条目名（不跟随链接、不读节点），按名字排序，至多 `maximumEntries` 个；超出的
 * 不返回、以 `truncated` 计数。目录不存在（含中途不是目录）为 null；其余失败为 `inspection-failure`。
 */
export async function listAbsoluteDirectoryEntryNames(value, maximumEntries, errorPath) {
    const path = normalizeErrorPath(errorPath, "$directory");
    const absolutePath = parseAbsolutePath(value, path);
    if (!Number.isSafeInteger(maximumEntries) || maximumEntries < 1)
        fail("input", path);
    let names;
    try {
        names = await readdir(absolutePath);
    }
    catch (error) {
        if (isAbsence(error))
            return null;
        fail("inspection-failure", path, error);
    }
    names.sort();
    return Object.freeze({
        names: Object.freeze(names.slice(0, maximumEntries)),
        truncated: Math.max(0, names.length - maximumEntries),
    });
}
