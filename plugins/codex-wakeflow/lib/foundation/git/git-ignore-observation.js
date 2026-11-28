import { Buffer } from "node:buffer";
import { failWith, ModuleError } from "../error/module-error.js";
import { RootedDirectoryError } from "../filesystem/rooted-directory.js";
import { decodeUtf8, Utf8Error } from "../text/utf8.js";
import { throwIfAborted } from "../node/abort-signal.js";
import { GitReadOnlyProcessError, runGitReadOnly } from "./git-read-only-process.js";
/**
 * Wakeflow Foundation / Git：根作用域 Git ignore 语义观察。
 *
 * 本模块把一组 `PortableResourcePath` 交给 Git 自身的 `check-ignore` 机器协议，
 * 返回最终命中模式及 Git 判定。它限制路径数量与输入；固定的只读参数、清除 `GIT_*`
 * 环境变量、输出与执行时间的上限在共享的 `git-read-only-process.ts` 里（ADR-0028：
 * 提交观察成为第二个进程协议消费者之后提取的封闭 runner，不接受任意 argv）。
 *
 * 本能力不解释哪个 ignore 来源属于业务权威，也不生成 Wakeflow 规则、读取 managed
 * envelope、修改 `.gitignore` 或执行任意 Git 命令。
 */
const GIT_IGNORE_OBSERVATION_LIMITS = Object.freeze({
    maximumProbePaths: 512,
    maximumInputBytes: 256 * 1024,
});
/** Git ignore 观察失败的稳定、脱敏错误。 */
export class GitIgnoreObservationError extends ModuleError {
    static code = "wakeflow-git-ignore-observation";
}
const fail = failWith(GitIgnoreObservationError);
/**
 * 路径条数与送进 Git 标准输入的总字节数有上限（容量，不是类型检查）；路径本身是类型化的资源路径，
 * 不再逐个复验。
 */
function assertProbeCapacity(probePaths) {
    if (probePaths.length > GIT_IGNORE_OBSERVATION_LIMITS.maximumProbePaths) {
        fail("input", "$probePaths");
    }
    let inputBytes = 0;
    for (const path of probePaths) {
        inputBytes += Buffer.byteLength(path, "utf8") + 1;
        if (inputBytes > GIT_IGNORE_OBSERVATION_LIMITS.maximumInputBytes) {
            fail("input", "$probePaths");
        }
    }
}
async function assertRootCurrent(root, path) {
    try {
        await root.assertCurrent(path);
    }
    catch (error) {
        if (error instanceof RootedDirectoryError)
            fail("root-scope", path, error);
        throw error;
    }
}
async function runGitCheckIgnore(repositoryRoot, workTreeRoot, probePaths, signal) {
    let input;
    try {
        input = Buffer.from(`${probePaths.join("\u0000")}\u0000`, "utf8");
    }
    catch (error) {
        throw new GitIgnoreObservationError("query-failure", "$git", { cause: error });
    }
    try {
        const result = await runGitReadOnly({
            kind: "check-ignore",
            repositoryRoot: repositoryRoot.absolutePath,
            workTreeRoot: workTreeRoot.absolutePath,
            input,
        }, signal);
        if (result.stdout === null)
            fail("output-limit", "$git.stdout");
        return Object.freeze({ exitCode: result.exitCode === 0 ? 0 : 1, stdout: result.stdout });
    }
    catch (error) {
        if (error instanceof GitReadOnlyProcessError)
            fail(error.reason, error.path, error);
        throw error;
    }
}
function parseOutput(result, probePaths) {
    let output;
    try {
        output = decodeUtf8(result.stdout, "$git.stdout");
    }
    catch (error) {
        if (error instanceof Utf8Error)
            fail("protocol", "$git.stdout", error);
        throw error;
    }
    const fields = output.split("\u0000");
    if (fields.length !== probePaths.length * 4 + 1 || fields.at(-1) !== "") {
        fail("protocol", "$git.stdout");
    }
    const paths = [];
    for (const [index, expectedPath] of probePaths.entries()) {
        const offset = index * 4;
        const source = fields[offset];
        const line = fields[offset + 1];
        const pattern = fields[offset + 2];
        const pathname = fields[offset + 3];
        if (source === undefined ||
            line === undefined ||
            pattern === undefined ||
            pathname !== expectedPath) {
            fail("protocol", "$git.stdout");
        }
        if (source === "" && line === "" && pattern === "") {
            paths.push(Object.freeze({
                path: expectedPath,
                ignored: false,
                decision: null,
            }));
            continue;
        }
        if (source.length === 0 || pattern.length === 0 || !/^[1-9][0-9]*$/u.test(line)) {
            fail("protocol", "$git.stdout");
        }
        const lineNumber = Number(line);
        if (!Number.isSafeInteger(lineNumber))
            fail("protocol", "$git.stdout");
        const negated = pattern.startsWith("!");
        paths.push(Object.freeze({
            path: expectedPath,
            ignored: !negated,
            decision: Object.freeze({
                source,
                lineNumber,
                pattern,
                negated,
            }),
        }));
    }
    // `--verbose` 下 Git 把否定的最后匹配模式也计为匹配并以 0 退出。
    const anyMatched = paths.some((entry) => entry.decision !== null);
    if ((result.exitCode === 0) !== anyMatched) {
        fail("protocol", "$git.stdout");
    }
    return Object.freeze({
        paths: Object.freeze(paths),
    });
}
/**
 * 以一次批量、只读 Git 调用观察全部路径，并返回与输入顺序一一对应的最终模式判定。
 */
export async function observeGitIgnorePaths(rootValue, probePaths, options = {}) {
    return observeGitIgnorePathsInWorkTreeInternal(rootValue, rootValue, probePaths, options, "$root", "$root");
}
async function observeGitIgnorePathsInWorkTreeInternal(repositoryRootValue, workTreeRootValue, probePaths, options, repositoryRootPath, workTreeRootPath) {
    throwIfAborted(options.signal);
    assertProbeCapacity(probePaths);
    await assertRootCurrent(repositoryRootValue, repositoryRootPath);
    if (workTreeRootValue !== repositoryRootValue) {
        await assertRootCurrent(workTreeRootValue, workTreeRootPath);
    }
    throwIfAborted(options.signal);
    const result = await runGitCheckIgnore(repositoryRootValue, workTreeRootValue, probePaths, options.signal);
    await assertRootCurrent(repositoryRootValue, repositoryRootPath);
    if (workTreeRootValue !== repositoryRootValue) {
        await assertRootCurrent(workTreeRootValue, workTreeRootPath);
    }
    throwIfAborted(options.signal);
    return parseOutput(result, probePaths);
}
/**
 * 使用 repositoryRoot 发现 Git 元数据，但在独立 workTreeRoot 中解释 ignore 文件。
 *
 * 该入口仍只执行 `check-ignore --no-index`。它用于验证尚未发布的 worktree 候选，
 * 不会把 workTreeRoot 注册为 Git worktree，也不读取或修改 index。
 */
export async function observeGitIgnorePathsInWorkTree(repositoryRootValue, workTreeRootValue, probePaths, options = {}) {
    return observeGitIgnorePathsInWorkTreeInternal(repositoryRootValue, workTreeRootValue, probePaths, options, "$repositoryRoot", "$workTreeRoot");
}
