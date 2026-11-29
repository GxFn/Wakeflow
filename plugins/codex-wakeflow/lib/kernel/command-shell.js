import { computeCanonicalJsonSha256Digest } from "../foundation/crypto/canonical-json-sha256.js";
import { parseJsonValue } from "../foundation/data/json-value.js";
import { RootedDirectory, RootedDirectoryError, } from "../foundation/filesystem/rooted-directory.js";
import { currentUserHomeDirectory } from "../foundation/node/user-home-directory.js";
import { fail, toWakeflowError } from "./error.js";
import { withWorkspaceOperationScope } from "./workspace-operation-scope.js";
import { assertWithinByteLimit } from "./limits.js";
import { parsePublicRequestJson } from "./public-request.js";
import { assertPublicJson, assertRequestFreeOfPrivateText, createRedactionBoundary, } from "./redaction.js";
function rootOpenOptions(options) {
    return options.durability === undefined ? undefined : { durability: options.durability };
}
/**
 * 打开工作区根失败的公开回答，逐个写成字面量（拒绝参考只看得见字面量，批 6a）；表按
 * `RootedDirectoryOpenErrorReason` 穷尽，`open` 多一个分类编译器就要这里表态。路径本身不对（不在、是符号
 * 链接、不是目录、不是规范路径、打开时被换了）是 `root-invalid`，分类原样作为原因；路径没错、目录却打不开
 * 或查不了（`EACCES` 一类，`causeCode` 说是哪个），或平台没有安全的目录打开，是 `io-failure/root-open`：
 * 换一个路径不解决它（L24）。
 */
const ROOT_OPEN_REFUSALS = Object.freeze({
    "root-input": ["root-invalid", "root-input"],
    "unsupported-platform": ["io-failure", "root-open"],
    "root-not-found": ["root-invalid", "root-not-found"],
    "root-symlink": ["root-invalid", "root-symlink"],
    "root-type": ["root-invalid", "root-type"],
    "root-alias": ["root-invalid", "root-alias"],
    "root-open-failure": ["io-failure", "root-open"],
    "root-changed": ["root-invalid", "root-changed"],
    "inspection-failure": ["io-failure", "root-open"],
});
function isRootOpenErrorReason(reason) {
    return Object.hasOwn(ROOT_OPEN_REFUSALS, reason);
}
function payloadWithoutRoot(json) {
    if (json === null || typeof json !== "object" || Array.isArray(json)) {
        fail("invalid-request", "not-object", "$request");
    }
    return Object.freeze(Object.fromEntries(Object.entries(json).filter(([key]) => key !== "root")));
}
/**
 * 执行一个公共命令：`admit` 在打开上下文之前做形状特有的纯校验，`body` 在上下文里
 * 执行并返回组装好的公共结果。任何异常都收敛为 `WakeflowError`。
 *
 * "这次调用会不会写"只在这里判断一次（裁定 X1）：请求准入之后，`scope` 不是 `read` 就先过
 * `execution.beforeMutation`，然后才打开工作区根。
 */
export async function runCommandShell(spec, value, admit, body, execution = {}) {
    const json = parsePublicRequestJson(value);
    assertWithinByteLimit(json, "publicRequestBytes", "$request");
    const { envelope, input } = spec.parseRequest(json);
    const payload = payloadWithoutRoot(json);
    const requestDigest = computeCanonicalJsonSha256Digest(payload);
    const mode = spec.scope({ envelope, input });
    if (mode !== "read")
        execution.beforeMutation?.();
    let workspaceRoot;
    try {
        workspaceRoot = await RootedDirectory.open(envelope.root, "$request.root", rootOpenOptions(execution));
    }
    catch (error) {
        if (error instanceof RootedDirectoryError && isRootOpenErrorReason(error.reason)) {
            const [code, reason] = ROOT_OPEN_REFUSALS[error.reason];
            fail(code, reason, "$request.root", { cause: error });
        }
        throw error;
    }
    const binding = Object.freeze({
        envelope,
        input,
        payload,
        requestDigest,
        workspaceRoot,
    });
    let boundary = createRedactionBoundary([
        envelope.root,
        workspaceRoot.absolutePath,
        currentUserHomeDirectory(),
    ]);
    let context;
    let result;
    let failure;
    try {
        admit(binding);
        assertRequestFreeOfPrivateText(withoutExemptPaths(payload, spec.requestPrivacyExemptPaths ?? []), boundary, "$request");
        const execute = async () => {
            let bodyFailure;
            try {
                context = await spec.open(workspaceRoot, envelope);
                if (spec.privateValues !== undefined) {
                    boundary = createRedactionBoundary([
                        ...boundary.privateValues,
                        ...spec.privateValues(context),
                    ]);
                }
                const assembled = await body(context, binding, boundary);
                // 这道结果检查只有外壳做得了：边界里的工作区实路径、ledger 根与宿主句柄只在上下文里；快速
                // Demand 与续接一步的内部调用、测试里直接调用的工具也都不经 MCP 入口。入口那道进程边界
                // 另管不经外壳的组合结果，两道互不替代。`Result` 是切片的类型，扫描与度量要 JSON 值，所以先解析。
                const assembledJson = parseJsonValue(assembled, "$result");
                assertPublicJson(assembledJson, boundary, "$result");
                assertWithinByteLimit(assembledJson, "publicResultBytes", "$result");
                result = assembled;
            }
            catch (error) {
                bodyFailure = error;
            }
            const opened = context;
            context = undefined;
            if (opened !== undefined) {
                try {
                    await spec.close(opened);
                }
                catch (error) {
                    bodyFailure ??= error;
                }
            }
            if (bodyFailure !== undefined)
                throw bodyFailure;
        };
        if (mode === "read" || mode === "maintenance")
            await execute();
        else
            await withWorkspaceOperationScope(workspaceRoot, mode, execute, execution.signal === undefined ? {} : { signal: execution.signal });
    }
    catch (error) {
        failure = toWakeflowError(error, "$request");
    }
    failure = await releaseCommandShell(spec, context, workspaceRoot, failure);
    if (failure !== undefined)
        throw failure;
    if (result === undefined)
        fail("unexpected", "no-result", "$result");
    return result;
}
/** 去掉请求里豁免扫描的字段（只走对象路径；路径不存在即原样；从不原地修改输入）。 */
function withoutExemptPaths(payload, paths) {
    let current = payload;
    for (const dotted of paths)
        current = withoutPath(current, dotted.split("."));
    return current;
}
function withoutPath(value, segments) {
    const [head, ...rest] = segments;
    if (head === undefined || typeof value !== "object" || value === null || Array.isArray(value)) {
        return value;
    }
    if (!Object.hasOwn(value, head))
        return value;
    const copy = {};
    for (const [key, entry] of Object.entries(value)) {
        if (key !== head) {
            copy[key] = entry;
        }
        else if (rest.length > 0) {
            copy[key] = withoutPath(entry, rest);
        }
    }
    return copy;
}
/** 关闭上下文与根；主体失败优先，关闭失败只在主体成功时成为结局。 */
async function releaseCommandShell(spec, context, workspaceRoot, failure) {
    let outcome = failure;
    if (context !== undefined) {
        try {
            await spec.close(context);
        }
        catch (error) {
            outcome ??= toWakeflowError(error, "$context");
        }
    }
    try {
        await workspaceRoot.close();
    }
    catch (error) {
        outcome ??= toWakeflowError(error, "$request.root");
    }
    return outcome;
}
