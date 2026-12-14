import { deepEqual, equal, ok } from "node:assert/strict";
import { test } from "node:test";
import { createClaudeCodeWakeflowMcpServer } from "../../src/entrypoints/claude-code-wakeflow-mcp.js";
import { createCodexWakeflowMcpServer } from "../../src/entrypoints/codex-wakeflow-mcp.js";
import { WAKEFLOW_PUBLIC_TOOLS } from "../../src/entrypoints/wakeflow-public-mcp-catalog.js";
import { computeSha256Digest } from "../../src/foundation/crypto/sha256.js";
import { encodeCanonicalJson } from "../../src/foundation/data/canonical-json.js";
import { parseJsonValue } from "../../src/foundation/data/json-value.js";
import { publicToolDefinition } from "../../src/kernel/tool-registry.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import {
  connectWakeflowMcpServerForTest,
  connectWakeflowMcpTestClient,
} from "./wakeflow-public-mcp-server.fixture.js";

useDisposableDurability();

/**
 * 级别 3（公共工具，经 MCP 客户端）。Public MCP catalog是组合根的横切合同，不承载任何领域成功样例。
 *
 * 真实调用、恢复、错误信封与业务状态转换留在各owner测试；本文件只证明目录的结构事实（名字、Schema 身份、
 * 标题、次序）、工具Schema/annotations和Codex/Claude集合一致，避免新增工具时运行全部生命周期纵切。
 */

interface ExpectedPublicTool {
  readonly name: string;
  readonly inputId: string;
  readonly outputId: string;
  readonly annotations: Readonly<{
    readonly readOnlyHint: boolean;
    readonly destructiveHint: boolean;
    readonly idempotentHint: boolean;
    readonly openWorldHint: false;
  }>;
  readonly descriptionFragments?: readonly string[];
}

const CLOSED_WORLD = false as const;

function expectedTool(
  name: string,
  schemaStem: string,
  annotations: Omit<ExpectedPublicTool["annotations"], "openWorldHint">,
  descriptionFragments?: readonly string[],
): Readonly<ExpectedPublicTool> {
  return Object.freeze({
    name,
    inputId: `urn:wakeflow:entrypoints:${schemaStem}-request:v1`,
    outputId: `urn:wakeflow:entrypoints:${schemaStem}-result:v1`,
    annotations: Object.freeze({
      ...annotations,
      openWorldHint: CLOSED_WORLD,
    }),
    ...(descriptionFragments === undefined
      ? {}
      : { descriptionFragments: Object.freeze([...descriptionFragments]) }),
  });
}

const READ_ONLY = Object.freeze({
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
});
const ADDITIVE = Object.freeze({
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
});
const DESTRUCTIVE = Object.freeze({
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
});

const PUBLIC_TOOL_CATALOG = Object.freeze([
  expectedTool("wakeflow_prepare_delivery", "prepare-delivery", ADDITIVE, [
    "takes the window work claim",
    "Sending is the Agent host effect",
    // 1.4.13 批 N（使用者裁决 2）：换绑之后换新信封的例外。
    "If the window binding changed after issue, you can also prepare a new envelope",
  ]),
  expectedTool("wakeflow_complete_demand", "demand-completion", DESTRUCTIVE, [
    "seals the archive package",
    "deletes the active root",
  ]),
  expectedTool("wakeflow_create_demand", "demand-publication", DESTRUCTIVE, [
    "Only one active Demand per pod (podId defaults to the calling Controller's pod, else the primary pod)",
  ]),
  // 快速 Demand（ADR-0029 决定 9）：入口层的组合，四条现有命令按顺序走。
  expectedTool("wakeflow_quick_demand", "quick-demand", DESTRUCTIVE, [
    "preview writes nothing",
    "publishes the package, claims it, plans one implementation target and prepares its delivery",
    "Limits are structural",
  ]),
  expectedTool("wakeflow_cancel_demand", "demand-cancellation", DESTRUCTIVE, [
    "withdraws the requirement package",
  ]),
  expectedTool("wakeflow_continue_demand", "demand-continuation", DESTRUCTIVE, [
    "re-opens a completed Demand from its archive",
    "record-decision answers an escalation",
  ]),
  expectedTool("wakeflow_publish_requirement", "requirement-publication", DESTRUCTIVE, [
    "confirmation point 1",
    "never creates a Demand",
  ]),
  expectedTool("wakeflow_inspect_board", "board-inspection", READ_ONLY, [
    "sorted by priority",
    "never claims",
  ]),
  expectedTool("wakeflow_import_target_result", "target-result-import", ADDITIVE, [
    "managed evidence records",
    "wake-controller callback permit",
    "never acceptance",
  ]),
  expectedTool("wakeflow_status", "status", READ_ONLY),
  expectedTool("wakeflow_verify", "verify", READ_ONLY),
  expectedTool(
    "wakeflow_inspect_target_result_review",
    "target-result-review-inspection",
    READ_ONLY,
    ["decisions the rules allow", "records nothing"],
  ),
  expectedTool("wakeflow_maintain_workspace", "maintenance-public", {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: false,
  }),
  expectedTool("wakeflow_plan_target_task", "target-task-planning", ADDITIVE, [
    "full ledger memberRefs like requirements/<requirementId>/landing.md",
  ]),
  expectedTool("wakeflow_rearm_delivery", "rearm-delivery", ADDITIVE, [
    "at most three rearms per envelope",
    "Never performs the host effect",
  ]),
  expectedTool(
    "wakeflow_record_implementation_review_decision",
    "implementation-review-decision",
    ADDITIVE,
    ["completion record", "carries resumption"],
  ),
  expectedTool("wakeflow_record_test_review_decision", "test-review-decision", ADDITIVE, [
    "step failure classifications gate the decision",
    "remediation authorization",
    // 1.4.13 批 N（使用者裁决 3）：全过而完成没确认时的再做一遍，照 allowedDecisions。
    "redo the attempt within budget only when allowedDecisions includes request-another-attempt",
  ]),
  expectedTool("wakeflow_record_evidence", "record-evidence", ADDITIVE, [
    "closed vocabulary",
    "managed-path takes test-output, diff or document",
    "observation takes hook-observation or transcript",
    "already-recorded",
    "recordedBy is the recording authority",
    "Credential findings always block",
  ]),
  expectedTool("wakeflow_pod", "pod", DESTRUCTIVE, [
    "one config transaction",
    "close is two-phase",
  ]),
  expectedTool("wakeflow_record_delivery_outcome", "record-delivery-outcome", DESTRUCTIVE, [
    "user-prompt-submit hook record",
    "everything else stays indeterminate",
  ]),
  expectedTool(
    "wakeflow_register_window_binding",
    "window-host-binding-registration",
    DESTRUCTIVE,
    [
      "never creates, inspects, or closes host windows",
      // 1.4.10：句柄与 tmux 坐标留在私有文件里；桌面的 inspect 带 app 工具要的桌面会话 id。
      "session handles and host coordinates stay in private files",
      "a desktop inspection carries the desktop session id",
    ],
  ),
] satisfies readonly Readonly<ExpectedPublicTool>[]);

/** Q12（2026-10-18）：tools/list 预算按实测 94,146 B 加一成定为 102 KiB；按宿主/角色的子集预算归 K4。 */
// ADR-0025（K1）：桌面登记合同（desktop 定位子与 desktop-sessions 观察）让目录增加约 1.4 KB，预算按最小改法
// 从 102 KiB 提到 104 KiB（约 1.1 KiB 余量）；K3 的描述减肥仍是把它压回去的路径。
// 1.3.0 批 2（open-items K2）：登记请求里每一处宿主观察都可以改给助手落盘的文件引用，绑定握手多带宿主版本，
// 压缩说明文字之后目录仍增加约 0.8 KB——换来的是 Agent 不再逐字转抄观察（关一个窗口约一万输出 token）。
// 预算从 104 KiB 提到 105 KiB（约 0.9 KiB 余量），实测 106,597 B。
// 1.4.8 批 1（2026-11-30）：五个判断事实成为两个评审决定请求里的可选成员——检查上的 anchorIds / stepIds 与
// establishedBy、waitingOn、续接依据里的 userAnswer、delegatedItems；只有名字装不下规则的三处带说明。
// 改动前实测 106,494 B（上一行的 106,597 是 1.3.0 时的数），改动后 108,200 B，增加 1,706 B；预算按已接受的
// 一步从 105 KiB 提到 106 KiB（108,544 B，余量 344 B）。为了守在这一步之内，请求里的 waitingOn 是平的
// （问题可选，"等使用者必带问题"由记录把关），userAnswer 的字符串规则是内联的（`$ref` 旁边再写 maxLength
// 过不了严格模式）。再加成员说明或把规则写进请求 Schema，要先谈第二步。
// 1.4.10 批 2（2026-12-01）：登记工具的 inspect 多一个可选的 `liveness`（与别的操作同形：内联观察或助手的观察文件
// 引用），tmux 窗格行多两个可选事实 `pid` 与 `screen`，桌面会话清单多一个可选的 `source`——都不带说明。改动前实测
// 108,200 B，改动后 108,465 B，增加 265 B，仍在 106 KiB 之内（余量 79 B）；已接受的那一步（到 107 KiB）没有用。
// 1.4.10 批 3：tmux 窗格清单的观察多两个可选成员——`truncated`（清单超过上限被截断）与 `windowId`（清单是为哪个
// 窗口取的，引用请求里同一个窗口标识的定义），都不带说明。改动后 108,535 B，增加 70 B，仍在 106 KiB 之内（余量
// 9 B）；到 107 KiB 的那一步仍没有用，下一次增加大概就要用它。
// 1.4.10 批 4：桌面会话观察多一个可选的 `windowId`（为哪个窗口按桌面 id 查的），不带说明。改动后 108,574 B，增加
// 39 B，超过 106 KiB 30 B：用上设计批过的那一步，预算 107 KiB（109,568 B）。登记工具的描述随后改成如今成立的话
// （句柄与宿主坐标留在私有文件里，桌面的 inspect 带桌面会话 id；不点名传输，宿主知识清单不增），再增加 90 B：
// 实测 108,664 B，余量 904 B。
// 1.4.11 批 B4（2026-12-02）：测试评审决定请求的升级多一种分类 `harness-defect` 与一个可选的 `stepIds`（点名写错
// 的步骤），升级内容的 `options` 不再必填（合同替换的两个选项由 Wakeflow 填，"需要决策必带、步骤写错不许带"由切片
// 把关，与 waitingOn 同一个先例），都不带说明；工具描述补上步骤写错的那一条升级。改动后 108,923 B，增加 259 B，
// 仍在 107 KiB 之内（余量 645 B）。
// 1.4.11 批 B7b（2026-12-06）：规划工具的描述点名合同替换之后的复测，发布工具的描述说第一次预览之后还要带
// confirmation.confirmedAt 再预览一次、只有那一次返回 apply 要的 planDigest，`confirmation` 多一句说明；测试评审
// 决定请求根上的注释不进目录。改动后 109,301 B，增加 378 B，仍在 107 KiB 之内（余量 267 B）。
// 1.4.12 批 E1c（2026-12-08）：测试评审决定请求 `stepIds` 的说明补上再做一遍这次尝试的范围（每一步都通过而完成记录
// 没确认时是 attemptScope 的每一步）。改动后 109,384 B，增加 83 B，仍在 107 KiB 之内（余量 184 B）。
// 1.4.12 批 E3a（2026-12-08）：建 Demand 的描述与请求 `podId` 的说明、快速 Demand 的描述改说缺省是调用的 Controller
// 自己的 pod、认不出时是主 pod。改动后 109,480 B，增加 96 B，仍在 107 KiB 之内（余量 88 B）。
// 1.4.12 批 E3c（2026-12-11）：登记请求的桌面会话行多一个可选的 `state`（`get_session` 报的原样，只读
// `needs_input`）。改动后 109,705 B，增加 225 B，超过 107 KiB：预算按说明了的一步提到 108 KiB（110,592 B，
// 余量 887 B）。E3a、E3c、E3d 三批各让目录变长，放不进 107 KiB；预算按一步放宽，不靠压缩措辞
// （使用者 2026-11-18 的裁定；这一步使用者 2026-12-11 同意）。
// 1.4.12 批 E3d（决定 9，L11 D2）：pod 请求 `idempotencyKey` 的说明多一句，提醒每次创建用新键。
// 改动后 109,784 B，增加 79 B，仍在 108 KiB 之内（余量 808 B）。
// 1.4.13 批 N（使用者裁决 2、3）：准备投递的描述多一句换绑之后可以为哪些投递换新信封，测试评审决定的描述把
// "rerun only for" 改成 "rerun for" 并多一句全过而完成没确认时的再做一遍（请求根的说明不进目录）。改动后 110,112 B，
// 增加 328 B，仍在 108 KiB 之内（余量 480 B）。
// 1.4.13 批 T（使用者裁决 1、4）：初始化请求支持目录的 `path` 与 `instructionManagement` 两句说明改说配置真正收的
// 范围，导入请求共用的报告文字定义多一句说明（首尾无空白、除行内换行外无控制字符）。改动后 110,267 B，增加 155 B，
// 仍在 108 KiB 之内（余量 325 B）。
const WAKEFLOW_PUBLIC_TOOL_LIST_BUDGET_BYTES = 108 * 1024;

// L22：预算只挡住变大，挡不住变了。公开目录规范 JSON 的确切摘要钉在这里：本意不碰 tools/list 的改动（生成器
// 给类型加品牌）在这里证明它没碰；本意要改它的改动（描述、Schema）同一批把这个摘要一起改掉，并在门日志里写明。
const WAKEFLOW_PUBLIC_TOOL_LIST_CANONICAL_DIGEST =
  "sha256:85639ff2c3af0bf642ee07b2b61899fca76650869985cfb075c2c4eb7a9d71cb";

test("官方MCP server只发布二十一个闭合Schema工具", async (t) => {
  const client = await connectWakeflowMcpTestClient(t);
  const instructions = client.getInstructions();
  equal(typeof instructions, "string");
  equal(Buffer.byteLength(instructions ?? "", "utf8") <= 1_024, true);
  equal(instructions?.includes("never performs Agent host effects"), true);
  equal(instructions?.includes("Call wakeflow_status (with demandId"), true);
  const listed = await client.listTools();
  const actualByName = new Map(listed.tools.map((tool) => [tool.name, tool] as const));
  deepEqual([...actualByName.keys()].sort(), PUBLIC_TOOL_CATALOG.map((tool) => tool.name).sort());

  for (const expected of PUBLIC_TOOL_CATALOG) {
    const actual = actualByName.get(expected.name);
    equal(actual?.inputSchema.$id, expected.inputId);
    // 对 Agent 说话的只留工具描述一层：请求 Schema 根上的说明与代码生成用的导出标记不随目录发布；
    // 各成员自己的说明照旧在。
    for (const member of ["description", "$comment", "x-wakeflow-runtime-export"]) {
      equal(Object.hasOwn(actual?.inputSchema ?? {}, member), false, `${expected.name}: ${member}`);
    }
    // ADR-0004 选项 A：结果 Schema 只在服务端校验，不进 tools/list。
    equal(actual?.outputSchema, undefined);
    equal(
      WAKEFLOW_PUBLIC_TOOLS.find((tool) => tool.name === expected.name)?.resultSchema.$id,
      expected.outputId,
    );
    deepEqual(actual?.annotations, expected.annotations);
    equal(JSON.stringify(actual?.inputSchema).includes('"$ref":"urn:'), false);
    for (const fragment of expected.descriptionFragments ?? []) {
      equal(actual?.description?.includes(fragment), true, `${expected.name}: ${fragment}`);
    }
  }
  // 体积预算（Q12）：ADR-0004 的 60 KB 目标改为按实测重定基线并锁住不回退。
  const listBytes = Buffer.byteLength(JSON.stringify(listed.tools), "utf8");
  equal(listBytes <= WAKEFLOW_PUBLIC_TOOL_LIST_BUDGET_BYTES, true);
  // 同一预算也量公开目录的规范 JSON 字节。
  const catalog = encodeCanonicalJson(
    parseJsonValue(WAKEFLOW_PUBLIC_TOOLS.map(publicToolDefinition), "$catalog"),
    "$catalog",
  );
  equal(catalog.byteLength <= WAKEFLOW_PUBLIC_TOOL_LIST_BUDGET_BYTES, true);
  equal(computeSha256Digest(catalog), WAKEFLOW_PUBLIC_TOOL_LIST_CANONICAL_DIGEST);
});

test("Codex与Claude Code composition root发布同一二十一工具集合", async () => {
  const listedNames: string[][] = [];
  for (const createServer of [createCodexWakeflowMcpServer, createClaudeCodeWakeflowMcpServer]) {
    const server = createServer("1.0.0-test");
    const { client, close } = await connectWakeflowMcpServerForTest(server);
    try {
      listedNames.push((await client.listTools()).tools.map((entry) => entry.name).sort());
    } finally {
      await close();
    }
  }
  deepEqual(listedNames[0], listedNames[1]);
  deepEqual(listedNames[0], PUBLIC_TOOL_CATALOG.map((tool) => tool.name).sort());
});

const TOOL_NAME_PATTERN = /^wakeflow_[a-z][a-z0-9_]{2,62}$/u;
const SCHEMA_ID_PATTERN = /^urn:wakeflow:entrypoints:([a-z0-9-]+)-(request|result):v1$/u;
const TITLE_MAXIMUM_LENGTH = 80;

/** 请求或结果 Schema 的词干；`$id` 不合 `urn:wakeflow:entrypoints:<stem>-<kind>:v1` 或根没有类型即 null。 */
function schemaStem(schema: Readonly<Record<string, unknown>>, kind: "request" | "result") {
  const id = schema.$id;
  const match = typeof id === "string" ? SCHEMA_ID_PATTERN.exec(id) : null;
  return match === null || match[2] !== kind || typeof schema.type !== "string"
    ? null
    : (match[1] ?? null);
}

// 目录不再在运行时准入登记表（主题 C 批 R）：映射类型保证名字恰好是闭合清单里的二十一个，其余结构事实在这里断言。
test("目录的结构事实：名字合规且唯一，请求与结果 Schema 的词干成对且唯一，标题有界，次序即 tools/list 的次序", async (t) => {
  const names = WAKEFLOW_PUBLIC_TOOLS.map((tool) => tool.name);
  equal(new Set(names).size, names.length);
  const stems = new Set<string>();
  for (const tool of WAKEFLOW_PUBLIC_TOOLS) {
    ok(TOOL_NAME_PATTERN.test(tool.name), tool.name);
    ok(tool.title.length > 0 && tool.title.length <= TITLE_MAXIMUM_LENGTH, tool.name);
    ok(tool.description.length > 0, tool.name);
    const request = schemaStem(tool.requestSchema, "request");
    ok(request !== null, `${tool.name}: request Schema id`);
    equal(schemaStem(tool.resultSchema, "result"), request, `${tool.name}: result Schema id`);
    ok(!stems.has(request), `${tool.name}: Schema stem ${request} is taken`);
    stems.add(request);
  }
  const client = await connectWakeflowMcpTestClient(t);
  deepEqual(
    (await client.listTools()).tools.map((tool) => tool.name),
    names,
  );
});

// 主题 C 批 R 第 0 步：上面的摘要量的是目录投影；这里再钉两个宿主的服务实际列出的 tools/list（规范 JSON 的
// 摘要）与三种收窄角色列出的工具名单（按列出的次序）。批 R 把登记搬进切片、两个根合成一个服务体，本意不碰
// tools/list，这些值在开工前量出，证明它没碰。
// 1.4.10 批 2 至批 4 改了登记工具的请求 Schema（见上面的预算说明），两个宿主列出的目录与目录投影仍是同一个摘要；
// 1.4.11 批 B4 改了测试评审决定的请求 Schema 与描述，批 B7b 改了规划与发布两个工具的描述与发布请求的一处
// 说明，1.4.12 批 E1c 改了测试评审决定请求 `stepIds` 的说明，批 E3a 改了建 Demand 与快速 Demand 的描述和建 Demand
// 请求 `podId` 的说明，批 E3c 给桌面会话行加了 `state`，批 E3d 补了 pod 请求的键的说明，1.4.13 批 N 改了准备投递
// 与测试评审决定的描述，批 T 改了初始化请求的两句说明与导入请求的报告文字定义，同样如此。
const LISTED_TOOLS_CANONICAL_DIGEST_BY_HOST = Object.freeze({
  codex: "sha256:85639ff2c3af0bf642ee07b2b61899fca76650869985cfb075c2c4eb7a9d71cb",
  "claude-code": "sha256:85639ff2c3af0bf642ee07b2b61899fca76650869985cfb075c2c4eb7a9d71cb",
});
const LISTED_TOOL_NAMES_BY_ROLE = Object.freeze({
  design: ["wakeflow_publish_requirement", "wakeflow_inspect_board", "wakeflow_status"],
  product: ["wakeflow_import_target_result", "wakeflow_status"],
  test: ["wakeflow_record_evidence", "wakeflow_import_target_result", "wakeflow_status"],
});

test("两个宿主的服务列出的 tools/list 与按角色收窄的工具名单不变（批 R 第 0 步）", async () => {
  const hosts = [
    ["codex", createCodexWakeflowMcpServer],
    ["claude-code", createClaudeCodeWakeflowMcpServer],
  ] as const;
  for (const [hostId, createServer] of hosts) {
    for (const role of [null, "design", "product", "test"] as const) {
      const { client, close } = await connectWakeflowMcpServerForTest(
        createServer("1.0.0-test", role),
      );
      try {
        const { tools } = await client.listTools();
        if (role === null) {
          // 内存传输交来的对象带着值为 undefined 的成员（例如 icons）；线上的字节是 JSON 文本，先按它还原。
          const wire: unknown = JSON.parse(JSON.stringify(tools));
          const listed = encodeCanonicalJson(parseJsonValue(wire, "$tools"), "$tools");
          equal(computeSha256Digest(listed), LISTED_TOOLS_CANONICAL_DIGEST_BY_HOST[hostId], hostId);
        } else {
          deepEqual(
            tools.map((tool) => tool.name),
            LISTED_TOOL_NAMES_BY_ROLE[role],
            `${hostId}: ${role}`,
          );
        }
      } finally {
        await close();
      }
    }
  }
});

/** 持久化级别是注入值：它不属于线格式，任何公共工具的请求 Schema 都不得出现它（§13.99 同批确认）。 */
test("公共工具的请求 Schema 里没有持久化级别字段", () => {
  for (const tool of WAKEFLOW_PUBLIC_TOOLS) {
    equal(
      JSON.stringify(tool.requestSchema).includes("durability"),
      false,
      `${tool.name} 的请求 Schema 泄露了持久化级别`,
    );
  }
});
