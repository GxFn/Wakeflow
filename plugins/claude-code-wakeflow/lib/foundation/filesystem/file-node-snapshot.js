import { constants as fileSystemConstants } from "node:fs";
import { PassiveOwnDataError, pickOwnDataProperties } from "../data/passive-own-data.js";
import { failWith, ModuleError } from "../error/module-error.js";
import { ByteCountError, byteCountFromBigInt } from "../numeric/byte-count.js";
/**
 * 节点 Stats 准入失败的稳定错误。
 *
 * 错误不回显设备号、inode、所有者、权限位、大小或时间值。
 */
export class FileNodeSnapshotError extends ModuleError {
    static code = "wakeflow-file-node-snapshot";
}
const STAT_FIELDS = Object.freeze([
    "dev",
    "ino",
    "mode",
    "nlink",
    "uid",
    "gid",
    "rdev",
    "size",
    "mtimeNs",
    "ctimeNs",
]);
const FILE_TYPE_MASK = BigInt(fileSystemConstants.S_IFMT);
const PERMISSION_MASK = 511n;
const FILE_NODE_KIND_BY_MODE = new Map([
    [BigInt(fileSystemConstants.S_IFREG), "file"],
    [BigInt(fileSystemConstants.S_IFDIR), "directory"],
    [BigInt(fileSystemConstants.S_IFLNK), "symbolic-link"],
    [BigInt(fileSystemConstants.S_IFIFO), "fifo"],
    [BigInt(fileSystemConstants.S_IFSOCK), "socket"],
    [BigInt(fileSystemConstants.S_IFCHR), "character-device"],
    [BigInt(fileSystemConstants.S_IFBLK), "block-device"],
]);
function normalizeErrorPath(path) {
    return typeof path === "string" && path.length > 0 ? path : "$stat";
}
function fieldPath(basePath, field) {
    return `${basePath}.${field}`;
}
const fail = failWith(FileNodeSnapshotError);
function readBigIntField(record, field, basePath, nonNegative = false) {
    const value = record[field];
    if (typeof value !== "bigint" || (nonNegative && value < 0n)) {
        fail("stat-field", fieldPath(basePath, field));
    }
    return value;
}
function fileNodeKind(rawMode) {
    return FILE_NODE_KIND_BY_MODE.get(rawMode & FILE_TYPE_MASK) ?? "unknown";
}
function permissionBits(rawMode) {
    return Number(rawMode & PERMISSION_MASK);
}
/**
 * 从一次 bigint Stats 观察创建冻结节点快照。
 *
 * 只通过自有 data descriptor 读取必需字段，不调用 Stats 原型方法。额外 Stats
 * 字段会被忽略；来源真实性仍由执行 lstat/fstat 的上层能力负责。
 */
export function createFileNodeSnapshot(value, errorPath) {
    const path = normalizeErrorPath(errorPath);
    let record;
    try {
        record = pickOwnDataProperties(value, STAT_FIELDS, path);
    }
    catch (error) {
        if (error instanceof PassiveOwnDataError)
            fail("stat-shape", path, error);
        throw error;
    }
    const deviceId = readBigIntField(record, "dev", path, true);
    const inodeId = readBigIntField(record, "ino", path, true);
    const rawMode = readBigIntField(record, "mode", path, true);
    const linkCount = readBigIntField(record, "nlink", path, true);
    const userId = readBigIntField(record, "uid", path);
    const groupId = readBigIntField(record, "gid", path);
    const specialDeviceId = readBigIntField(record, "rdev", path, true);
    const size = readBigIntField(record, "size", path, true);
    const modifiedAtNanoseconds = readBigIntField(record, "mtimeNs", path);
    const changedAtNanoseconds = readBigIntField(record, "ctimeNs", path);
    let byteCount;
    try {
        byteCount = byteCountFromBigInt(size, fieldPath(path, "size"));
    }
    catch (error) {
        if (error instanceof ByteCountError) {
            fail("stat-size", fieldPath(path, "size"), error);
        }
        throw error;
    }
    return Object.freeze({
        kind: fileNodeKind(rawMode),
        deviceId,
        inodeId,
        rawMode,
        permissionBits: permissionBits(rawMode),
        linkCount,
        userId,
        groupId,
        specialDeviceId,
        byteCount,
        modifiedAtNanoseconds,
        changedAtNanoseconds,
    });
}
/**
 * 判断两个快照是否仍指向同一物理节点，仅比较 `deviceId` 与 `inodeId`。
 *
 * 相同结果不证明内容、权限位或时间未变化，也无法排除节点删除后的 inode 复用。
 */
export function sameFileNodeIdentity(left, right) {
    return left.deviceId === right.deviceId && left.inodeId === right.inodeId;
}
/** 判断两个节点快照的全部稳定物理事实是否逐项相同。 */
export function sameFileNodeSnapshot(left, right) {
    return (left.kind === right.kind &&
        left.deviceId === right.deviceId &&
        left.inodeId === right.inodeId &&
        left.rawMode === right.rawMode &&
        left.permissionBits === right.permissionBits &&
        left.linkCount === right.linkCount &&
        left.userId === right.userId &&
        left.groupId === right.groupId &&
        left.specialDeviceId === right.specialDeviceId &&
        left.byteCount === right.byteCount &&
        left.modifiedAtNanoseconds === right.modifiedAtNanoseconds &&
        left.changedAtNanoseconds === right.changedAtNanoseconds);
}
/**
 * 跨一次硬链接变化（多链接一个名字或删掉一个名字）仍是同一个普通文件：身份、权限、属主、大小与
 * 修改时间都未变，链接数变成 `linkCount`。状态变更时间随链接数变化，不比较。
 */
export function sameFileAfterLinkChange(before, after, linkCount) {
    return (sameFileNodeIdentity(before, after) &&
        before.kind === "file" &&
        after.kind === "file" &&
        before.rawMode === after.rawMode &&
        before.permissionBits === after.permissionBits &&
        after.linkCount === linkCount &&
        before.userId === after.userId &&
        before.groupId === after.groupId &&
        before.specialDeviceId === after.specialDeviceId &&
        before.byteCount === after.byteCount &&
        before.modifiedAtNanoseconds === after.modifiedAtNanoseconds);
}
