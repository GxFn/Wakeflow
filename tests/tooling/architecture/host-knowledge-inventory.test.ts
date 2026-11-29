import { deepEqual, ok } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

/**
 * 级别 4（维护者工具）：宿主专属知识在宿主层之外的清点（open-items L6，gate-log §13.245）。
 *
 * 依赖方向的检查只看 import：切片不引用 `src/hosts`，架构门就是绿的。可宿主的知识不靠 import 也渗得
 * 进来——tmux 的坐标与 pane、Codex 的线程、桌面会话、以宿主命名的配置键。这里把它们在 `src/hosts` 与
 * `src/contracts`（公共合同的词汇本来就点名观察种类）之外的每一处出现数出来，钉成一张清单：清单之外的
 * 文件出现这些词即失败；清单之内的文件多了要说明为什么、少了要把数字降下来。它保证的是这类知识不再
 * 悄悄扩散，并且写明每一处为什么在那里。注释不计，只数代码。
 *
 * 1.3.1（gate-log §13.254）：endpoint 切片按观察种类与传输名分派的四个文件出了清单——定位的取出与解析、
 * 存活的分类、能否 relocate 都由宿主层实现的窗口传输端口给出，切片只调用。清单从 14 个文件降到 10 个。
 *
 * 1.4 第 3 段（gate-log §13.265）：投递 prompt 的渲染器出了清单——它唯一的一处是渲染 Controller 桌面会话号
 * 时的拒绝原因；prompt 不再带会话号（X15），渲染器里已没有任何宿主专属的词。清单降到 9 个文件。
 *
 * 1.4.5 theme C 批 H：一个宿主是一个值（`src/hosts/<host>/<host>-host-data.ts` 与 `<host>-host.ts`）。四个组合根
 * （两个 MCP 根、两个维护入口）不再自己拼门面、资产期望表与桌面会话读取端，只引用宿主值，出了清单；宿主资源
 * 画像合同里由启动模板推导定位子提供者的函数删掉了（端口与 profile 来自同一个传输条目，不会不一致），12 处
 * 降到 8 处。清单降到 5 个文件、36 处（此前 64 处）。
 *
 * 1.4.5 theme C 批 K2：钩子观察器里最后一处按宿主的分支搬进宿主层——Claude Code 的 prompt 外壳与 tmux 窗口状态
 * 投影在 `src/hosts/claude-code/claude-code-hook-observation.ts`，Codex 的一份在 `src/hosts/codex/`，制品的 hook
 * launcher 把本宿主的 profile 交给共用的观察器（它的闭包仍只到 foundation、contracts 与 kernel，外加那一个模块）。
 * 观察器出了清单：4 个文件、25 处。
 *
 * 1.4.5 主题 D 批 4：词表此前不认 Codex 的传输名 `project-thread`，画像合同里的五处一直没被数到。加上之后
 * 仍是 4 个文件，画像合同 8 → 13 处，合计 30 处。
 */

const VOCABULARY =
  /tmux|\bpanes?\b|codex-thread|project-thread|desktop-session|create_thread|"claude-code"|"codex"/giu;

const INVENTORY: Readonly<Record<string, readonly [count: number, why: string]>> = Object.freeze({
  // 公共合同的文字说明里点名了坐标与会话 id 不进结果：合同词汇。endpoint 切片的其余四处（决定、服务、定位
  // 存储、pane 分类，合计 120 处）在 1.3.1 搬到了窗口传输端口之后（gate-log §13.254）：切片不再点名传输。
  "src/capabilities/endpoint/contract.ts": [3, "wire observation kinds"],
  // 配置文档的 hosts 段以宿主标识为键：配置合同。
  "src/configuration/wakeflow-config-document.ts": [13, "config keys under hosts"],
  "src/workspace/wakeflow-legacy-residue-scan.ts": [1, "0.9.x residue kinds"],
  // 启动模板的三种 kind 是公共词汇（三份结果 Schema 的 `hostAction.transport`），画像合同按它们解析启动模板，
  // 并守住"`project-thread` 之外的启动模板必须带窗口定位子与助手资产"的不变式。
  "src/workspace/workspace-host-resource-profile.ts": [
    13,
    "the launch-template kinds and their surface invariants: the host profile contract itself",
  ],
});

function sourceFiles(directory: string, out: string[] = []): string[] {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "generated") sourceFiles(absolute, out);
    } else if (entry.name.endsWith(".ts")) out.push(absolute);
  }
  return out;
}

/** 去掉块注释与行注释：清点的是代码里的词，不是解释它的文字。 */
function codeOnly(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//gu, "").replace(/(^|[^:"'`])\/\/[^\n]*/gu, "$1");
}

test("宿主专属词汇在宿主层与合同层之外只出现在清单点名的文件里，次数与清单一致（open-items L6）", () => {
  const root = path.join(process.cwd(), "src");
  const actual: Record<string, number> = {};
  for (const file of sourceFiles(root).sort()) {
    const relative = path.relative(process.cwd(), file).split(path.sep).join("/");
    if (relative.startsWith("src/hosts/") || relative.startsWith("src/contracts/")) continue;
    const count = codeOnly(readFileSync(file, "utf8")).match(VOCABULARY)?.length ?? 0;
    if (count > 0) actual[relative] = count;
  }
  ok(Object.keys(actual).length > 0, "the scan found the known sites");
  deepEqual(
    actual,
    Object.fromEntries(Object.entries(INVENTORY).map(([file, [count]]) => [file, count])),
    "host-specific vocabulary moved: update the inventory with the reason, or move the knowledge into src/hosts",
  );
});
