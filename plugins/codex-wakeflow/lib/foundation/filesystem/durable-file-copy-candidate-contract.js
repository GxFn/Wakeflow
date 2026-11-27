import { failWith, ModuleError } from "../error/module-error.js";
import { createFileNodeSnapshot } from "./file-node-snapshot.js";
import { PortableResourcePathError, parsePortableResourcePath, } from "./portable-resource-path.js";
/** 跨根流式文件候选失败的稳定、脱敏错误。 */
export class DurableFileCopyCandidateError extends ModuleError {
    static code = "wakeflow-durable-file-copy-candidate";
}
export const failDurableFileCopyCandidate = failWith(DurableFileCopyCandidateError);
/** 本层自己的资源路径词法复验（1.4.5 层次计划 A，R6：foundation/filesystem 内保留）。 */
export function parseDurableFileCopyPath(value, path) {
    try {
        return parsePortableResourcePath(value, path);
    }
    catch (error) {
        if (error instanceof PortableResourcePathError) {
            failDurableFileCopyCandidate("input", path, error);
        }
        throw error;
    }
}
export function snapshotDurableFileCopyNode(value, reason, path) {
    try {
        return createFileNodeSnapshot(value, path);
    }
    catch (cause) {
        failDurableFileCopyCandidate(reason, path, cause);
    }
}
