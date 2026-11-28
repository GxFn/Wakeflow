import nodePath from "node:path";
import { failWith, ModuleError } from "../error/module-error.js";
import { AbsoluteDirectoryPlacementError, inspectAbsoluteDirectoryPlacement, } from "./absolute-directory-placement.js";
import { DurableDirectoryMaterializationError, materializeDirectoryPath, } from "./durable-directory-materialization.js";
import { sameFileNodeIdentity } from "./file-node-snapshot.js";
import { PortableResourcePathError, parsePortableResourcePath } from "./portable-resource-path.js";
import { RootedDirectory, RootedDirectoryError } from "./rooted-directory.js";
import { throwIfAborted } from "../node/abort-signal.js";
/** 绝对目录位置物化失败的稳定、脱敏错误。 */
export class AbsoluteDirectoryMaterializationError extends ModuleError {
    static code = "wakeflow-absolute-directory-materialization";
}
const fail = failWith(AbsoluteDirectoryMaterializationError);
async function inspect(value, path) {
    try {
        return await inspectAbsoluteDirectoryPlacement(value, path);
    }
    catch (error) {
        if (error instanceof AbsoluteDirectoryPlacementError) {
            if (error.reason === "input")
                fail("input", path, error);
            if (error.reason === "symlink")
                fail("symlink", path, error);
            if (error.reason === "not-directory")
                fail("not-directory", path, error);
            fail("path-changed", path, error);
        }
        throw error;
    }
}
function relativeResourcePath(ancestor, target) {
    const relative = nodePath.relative(ancestor, target);
    if (relative.length === 0 ||
        relative === ".." ||
        relative.startsWith(`..${nodePath.sep}`) ||
        nodePath.isAbsolute(relative)) {
        fail("scope", "$absolutePath");
    }
    try {
        return parsePortableResourcePath(relative.split(nodePath.sep).join("/"), "$absolutePath");
    }
    catch (error) {
        if (error instanceof PortableResourcePathError) {
            fail("input", "$absolutePath", error);
        }
        throw error;
    }
}
function mapMaterializationError(error) {
    if (error.reason === "input")
        fail("input", error.path, error);
    if (error.reason === "target-symlink" || error.reason === "parent-symlink") {
        fail("symlink", "$absolutePath", error);
    }
    if (error.reason === "target-not-directory" || error.reason === "parent-not-directory") {
        fail("not-directory", "$absolutePath", error);
    }
    if (error.reason === "close-failure")
        fail("close-failure", "$root", error);
    if (error.reason === "root-scope" ||
        error.reason === "parent-changed" ||
        error.reason === "path-changed") {
        fail("path-changed", "$absolutePath", error);
    }
    fail("materialization", "$absolutePath", error);
}
/**
 * 在最近的已有祖先下把目录路径建出来：打开祖先的句柄、物化、关闭句柄。物化的错误先于关闭的错误报告；
 * 物化成功而句柄关不上是 close-failure。
 */
async function materializeUnderAncestor(ancestor, resourcePath, options) {
    let root;
    try {
        root = await RootedDirectory.open(ancestor, "$ancestor");
    }
    catch (error) {
        if (error instanceof RootedDirectoryError)
            fail("root-open", "$ancestor", error);
        throw error;
    }
    let materialized;
    let primaryError;
    try {
        materialized = await materializeDirectoryPath(root, resourcePath, {
            mode: options.mode,
            ...(options.signal === undefined ? {} : { signal: options.signal }),
        });
    }
    catch (error) {
        primaryError = error;
    }
    let closeError;
    try {
        await root.close();
    }
    catch (error) {
        closeError = error;
    }
    if (primaryError !== undefined) {
        if (primaryError instanceof DurableDirectoryMaterializationError) {
            mapMaterializationError(primaryError);
        }
        throw primaryError;
    }
    if (closeError !== undefined)
        fail("close-failure", "$root", closeError);
    if (materialized === undefined)
        fail("materialization", "$absolutePath");
    return materialized;
}
/** 从最近安全祖先开始，持久且幂等地物化一个规范绝对目录位置。 */
export async function materializeAbsoluteDirectoryPlacement(value, options) {
    throwIfAborted(options.signal);
    const initial = await inspect(value, "$absolutePath");
    const absolutePath = initial.absolutePath;
    if (initial.state === "present") {
        if (initial.spellingIsCanonical !== true || initial.node === null) {
            fail("alias", "$absolutePath");
        }
        return Object.freeze({
            absolutePath,
            node: initial.node,
            segments: Object.freeze([
                Object.freeze({
                    absolutePath,
                    disposition: "existing",
                    node: initial.node,
                }),
            ]),
        });
    }
    const nearestAncestor = initial.nearestExistingAncestor;
    if (nearestAncestor === null)
        fail("scope", "$absolutePath");
    if (nearestAncestor.spellingIsCanonical !== true) {
        fail("alias", "$ancestor");
    }
    const ancestor = nearestAncestor.absolutePath;
    // 先证明相对路径可移植，再打开句柄，避免 input 失败泄漏 root。
    const resourcePath = relativeResourcePath(ancestor, absolutePath);
    throwIfAborted(options.signal);
    const materialized = await materializeUnderAncestor(ancestor, resourcePath, options);
    const final = await inspect(absolutePath, "$absolutePath");
    if (final.state !== "present" ||
        final.spellingIsCanonical !== true ||
        final.node === null ||
        !sameFileNodeIdentity(materialized.node, final.node)) {
        fail("path-changed", "$absolutePath");
    }
    const segments = Object.freeze(materialized.segments.map((entry) => Object.freeze({
        absolutePath: nodePath.join(ancestor, ...entry.resourcePath.split("/")),
        disposition: entry.disposition,
        node: entry.node,
    })));
    return Object.freeze({ absolutePath, node: final.node, segments });
}
