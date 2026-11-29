import type { KernelFileLockError } from "../../foundation/filesystem/kernel-file-lock.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import { throwIfAborted } from "../../foundation/node/abort-signal.js";
import { fail, failLockUnavailable } from "../../kernel/error.js";
import { withWorkspaceLockOrRefuse } from "../../kernel/workspace-locks.js";

/**
 * 只有等到超时值得重试；锁文件不安全、卷不支持或重入，重试也不会变好（§13.161 F6），由内核的锁出口分类
 * （L24）。只翻译取锁时的失败：临界区里别的锁的同类错误原样穿过。
 */
function mapLockError(error: KernelFileLockError): never {
  if (error.reason === "timeout") {
    fail("concurrency-conflict", "pod-lock", "$pod", { cause: error, retryable: true });
  }
  failLockUnavailable("pod-lock", "$pod", error);
}

/**
 * pod 占用与关闭的短临界区；不持有宿主/Agent 等待，不保存业务权威。全部 pod 共用一把锁（ADR-0033
 * 决定 3）：两个 pod 的占用变化先后进行，所以这里不收 pod 标识（它以前只用来复核一次词法，调用方手里的
 * 标识都已带品牌，L22）。
 */
export async function withPodMutation<Result>(
  root: RootedDirectory,
  operation: () => Promise<Result>,
  signal?: AbortSignal,
): Promise<Result> {
  throwIfAborted(signal);
  return withWorkspaceLockOrRefuse(root, "pod-mutation", operation, mapLockError, {
    acquireTimeoutMilliseconds: 10_000,
    ...(signal === undefined ? {} : { signal }),
  });
}
