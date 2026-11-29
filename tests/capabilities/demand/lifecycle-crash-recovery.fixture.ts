import { existsSync, readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

/**
 * 生命周期强杀扫测的真实 MCP 进程（open-items B21，裁决 R9）：`tests/support/sync-crash-process.ts` 的
 * 屏障，另外把每一次计入的父目录同步按顺序记进一个文件。
 *
 * 计入的是资源路径里含 `scope`（工作区副本的目录名）的同步，记下的是 `scope` 之后的那一段路径。
 * `occurrence` 为 0 时从不停住：那一遍只记下一个事务完整的落盘顺序，扫测按它挑出要杀的点。第
 * `occurrence` 次同步之后进程写下标记并停住，测试随即 SIGKILL 它。
 */
export async function startRecordingCrashProcess(
  marker: string,
  scope: string,
  occurrence: number,
  syncLog: string,
) {
  const parentModule = new URL(
    "../../../src/foundation/filesystem/rooted-resource-parent-handle.js",
    import.meta.url,
  );
  const entrypoint = new URL("../../../src/entrypoints/codex-wakeflow-mcp.js", import.meta.url);
  const program = `
    import { appendFileSync, writeFileSync } from "node:fs";
    import { RootedResourceParentHandle } from ${JSON.stringify(parentModule.href)};
    import { runCodexWakeflowMcpStdio } from ${JSON.stringify(entrypoint.href)};
    const [marker, scope, occurrence, syncLog] = [
      process.argv[1], process.argv[2], Number(process.argv[3]), process.argv[4],
    ];
    let seen = 0;
    const sync = RootedResourceParentHandle.prototype.sync;
    RootedResourceParentHandle.prototype.sync = async function() {
      const result = await sync.call(this);
      const at = this.resourceAbsolutePath.indexOf(scope);
      if (at >= 0) {
        seen += 1;
        appendFileSync(syncLog, this.resourceAbsolutePath.slice(at + scope.length) + "\\n");
        if (seen === occurrence) {
          writeFileSync(marker, String(seen));
          await new Promise(() => setInterval(() => {}, 1000));
        }
      }
      return result;
    };
    runCodexWakeflowMcpStdio("1.0.0-test");
  `;
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["--input-type=module", "-e", program, marker, scope, String(occurrence), syncLog],
    stderr: "pipe",
  });
  const client = new Client({ name: "lifecycle-crash-test", version: "1" });
  await client.connect(transport);
  let crashed = false;
  return Object.freeze({
    client,
    /** 等屏障；操作在到达第 `occurrence` 次落盘之前就结束了（`settled` 先完成）时返回 false。 */
    async paused(settled: Promise<unknown>): Promise<boolean> {
      let done = false;
      void settled.then(
        () => {
          done = true;
        },
        () => {
          done = true;
        },
      );
      for (let i = 0; i < 2000 && !existsSync(marker) && !done; i += 1) await delay(10);
      return existsSync(marker);
    },
    /** 到此为止计入的同步（`scope` 之后的路径），按发生的先后。 */
    syncs(): readonly string[] {
      return existsSync(syncLog)
        ? readFileSync(syncLog, "utf8")
            .split("\n")
            .filter((line) => line.length > 0)
        : [];
    },
    crash() {
      if (transport.pid === null) throw new Error("Expected owned server PID.");
      process.kill(transport.pid, "SIGKILL");
      crashed = true;
    },
    async close() {
      if (!crashed && transport.pid !== null) process.kill(transport.pid, "SIGKILL");
      await client.close().catch(() => undefined);
    },
  });
}
