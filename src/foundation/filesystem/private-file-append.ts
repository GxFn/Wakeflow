import { constants as fileSystemConstants } from "node:fs";
import type { FileHandle } from "node:fs/promises";
import { join as joinPath } from "node:path";

import { readNodeSystemErrorCode } from "../node/node-system-error.js";
import { filesystemMutation } from "./filesystem-mutation.js";
import { type PortableResourcePath, splitPortableResourcePath } from "./portable-resource-path.js";
import type { RootedDirectory } from "./rooted-directory.js";

/**
 * Wakeflow Foundation / Filesystem：往根内一份私有文件的末尾追加一条记录（ADR-0034）。
 *
 * 一次调用是一次不跟随符号链接的追加打开（文件不在就以 0600 建出来）、一次 `fstat`、一次 `write`、一次
 * 关闭。打开带 `O_APPEND`：定位到末尾与写入由内核一步完成，所以几个进程往同一份文件各写一整条记录时
 * 彼此不交错；这只在本地文件系统上成立，而工作区本来就不允许放在别的卷上。
 *
 * 它只给"丢了只少一条统计"的记录用，所以不同步、不取锁、不暂存也不核对父目录：记录写到一半进程被杀会
 * 留下半行，读的一方自己跳过。不写的情形恰好四种，都作为结果返回而不是抛出——目标是符号链接、目标不是
 * 普通文件、追加之后会超过上限、打开或写入失败；父目录不在单列一种，由调用方决定要不要建。本层不判断
 * 属主、硬链接数与权限位，也不创建任何目录。
 */

/** 一次追加的结果：`appended` 之外都没有写下任何字节。 */
export type PrivateFileAppendOutcome =
  | "appended"
  | "parent-missing"
  | "symbolic-link"
  | "not-regular-file"
  | "over-limit"
  | "write-failed";

export interface PrivateFileAppendOptions {
  /** 追加之后文件不得超过的字节数。 */
  readonly maximumBytes: number;
}

const FILE_MODE = 0o600;

/** 不是普通文件的目标在打开时就报出来的几种错误：目录、没有读端的管道、套接字。 */
const NOT_REGULAR_FILE_CODES: ReadonlySet<string> = new Set(["EISDIR", "ENXIO", "EOPNOTSUPP"]);

function openRefusal(error: unknown): PrivateFileAppendOutcome {
  const code = readNodeSystemErrorCode(error) ?? "";
  if (code === "ENOENT") return "parent-missing";
  if (code === "ELOOP") return "symbolic-link";
  return NOT_REGULAR_FILE_CODES.has(code) ? "not-regular-file" : "write-failed";
}

async function appendThroughHandle(
  handle: FileHandle,
  bytes: Uint8Array,
  maximumBytes: number,
): Promise<PrivateFileAppendOutcome> {
  const node = await handle.stat();
  if (!node.isFile()) return "not-regular-file";
  if (node.size + bytes.byteLength > maximumBytes) return "over-limit";
  // 不给位置：带 `O_APPEND` 的描述符上，一次不带位置的写就是"到末尾再写"的那一步。
  const { bytesWritten } = await handle.write(bytes);
  return bytesWritten === bytes.byteLength ? "appended" : "write-failed";
}

/**
 * 把 `bytes` 作为一次写入追加到 `resourcePath`。从不因文件系统的状况抛出：结果说明写了没有、没写是哪一种。
 * `O_NONBLOCK` 只为一件事：路径上是一条没有读端的管道时，打开立刻失败而不是一直等下去。
 */
export async function appendToPrivateFile(
  root: RootedDirectory,
  resourcePath: PortableResourcePath,
  bytes: Uint8Array,
  options: Readonly<PrivateFileAppendOptions>,
): Promise<PrivateFileAppendOutcome> {
  const target = joinPath(root.absolutePath, ...splitPortableResourcePath(resourcePath));
  const flags =
    fileSystemConstants.O_WRONLY |
    fileSystemConstants.O_APPEND |
    fileSystemConstants.O_CREAT |
    fileSystemConstants.O_NOFOLLOW |
    fileSystemConstants.O_NONBLOCK;
  let handle: FileHandle;
  try {
    handle = await filesystemMutation.openAppend(target, flags, FILE_MODE);
  } catch (error: unknown) {
    return openRefusal(error);
  }
  try {
    return await appendThroughHandle(handle, bytes, options.maximumBytes);
  } catch {
    return "write-failed";
  } finally {
    try {
      await handle.close();
    } catch {
      // 关闭失败不改变已经得到的结果：字节要么已经交给内核，要么没有写。
    }
  }
}
