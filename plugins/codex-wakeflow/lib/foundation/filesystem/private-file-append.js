import { constants as fileSystemConstants } from "node:fs";
import { join as joinPath } from "node:path";
import { readNodeSystemErrorCode } from "../node/node-system-error.js";
import { filesystemMutation } from "./filesystem-mutation.js";
import { splitPortableResourcePath } from "./portable-resource-path.js";
const FILE_MODE = 0o600;
/** 不是普通文件的目标在打开时就报出来的几种错误：目录、没有读端的管道、套接字。 */
const NOT_REGULAR_FILE_CODES = new Set(["EISDIR", "ENXIO", "EOPNOTSUPP"]);
function openRefusal(error) {
    const code = readNodeSystemErrorCode(error) ?? "";
    if (code === "ENOENT")
        return "parent-missing";
    if (code === "ELOOP")
        return "symbolic-link";
    return NOT_REGULAR_FILE_CODES.has(code) ? "not-regular-file" : "write-failed";
}
async function appendThroughHandle(handle, bytes, maximumBytes) {
    const node = await handle.stat();
    if (!node.isFile())
        return "not-regular-file";
    if (node.size + bytes.byteLength > maximumBytes)
        return "over-limit";
    // 不给位置：带 `O_APPEND` 的描述符上，一次不带位置的写就是"到末尾再写"的那一步。
    const { bytesWritten } = await handle.write(bytes);
    return bytesWritten === bytes.byteLength ? "appended" : "write-failed";
}
/**
 * 把 `bytes` 作为一次写入追加到 `resourcePath`。从不因文件系统的状况抛出：结果说明写了没有、没写是哪一种。
 * `O_NONBLOCK` 只为一件事：路径上是一条没有读端的管道时，打开立刻失败而不是一直等下去。
 */
export async function appendToPrivateFile(root, resourcePath, bytes, options) {
    const target = joinPath(root.absolutePath, ...splitPortableResourcePath(resourcePath));
    const flags = fileSystemConstants.O_WRONLY |
        fileSystemConstants.O_APPEND |
        fileSystemConstants.O_CREAT |
        fileSystemConstants.O_NOFOLLOW |
        fileSystemConstants.O_NONBLOCK;
    let handle;
    try {
        handle = await filesystemMutation.openAppend(target, flags, FILE_MODE);
    }
    catch (error) {
        return openRefusal(error);
    }
    try {
        return await appendThroughHandle(handle, bytes, options.maximumBytes);
    }
    catch {
        return "write-failed";
    }
    finally {
        try {
            await handle.close();
        }
        catch {
            // 关闭失败不改变已经得到的结果：字节要么已经交给内核，要么没有写。
        }
    }
}
