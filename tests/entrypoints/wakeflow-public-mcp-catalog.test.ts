import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";
import {
  WAKEFLOW_PREPARE_DELIVERY_PUBLIC_TOOL_NAME,
  WAKEFLOW_REARM_DELIVERY_PUBLIC_TOOL_NAME,
  WAKEFLOW_RECORD_DELIVERY_OUTCOME_PUBLIC_TOOL_NAME,
} from "../../src/capabilities/delivery/contract.js";
import {
  WAKEFLOW_DEMAND_CANCELLATION_PUBLIC_TOOL_NAME,
  WAKEFLOW_DEMAND_COMPLETION_PUBLIC_TOOL_NAME,
  WAKEFLOW_DEMAND_CONTINUATION_PUBLIC_TOOL_NAME,
  WAKEFLOW_DEMAND_CREATION_PUBLIC_TOOL_NAME,
} from "../../src/capabilities/demand/contract.js";
import { WAKEFLOW_WINDOW_HOST_BINDING_PUBLIC_TOOL_NAME } from "../../src/capabilities/endpoint/contract.js";
import { WAKEFLOW_RECORD_EVIDENCE_PUBLIC_TOOL_NAME } from "../../src/capabilities/evidence/contract.js";
import {
  WAKEFLOW_STATUS_PUBLIC_TOOL_NAME,
  WAKEFLOW_VERIFY_PUBLIC_TOOL_NAME,
} from "../../src/capabilities/observation/contract.js";
import { WAKEFLOW_POD_PUBLIC_TOOL_NAME } from "../../src/capabilities/pod/contract.js";
import {
  WAKEFLOW_BOARD_INSPECTION_PUBLIC_TOOL_NAME,
  WAKEFLOW_REQUIREMENT_PUBLICATION_PUBLIC_TOOL_NAME,
} from "../../src/capabilities/requirement/contract.js";
import {
  WAKEFLOW_IMPLEMENTATION_REVIEW_DECISION_PUBLIC_TOOL_NAME,
  WAKEFLOW_TARGET_RESULT_IMPORT_PUBLIC_TOOL_NAME,
  WAKEFLOW_TARGET_RESULT_REVIEW_INSPECTION_PUBLIC_TOOL_NAME,
  WAKEFLOW_TEST_REVIEW_DECISION_PUBLIC_TOOL_NAME,
} from "../../src/capabilities/result-review/contract.js";
import { WAKEFLOW_TARGET_TASK_PLANNING_PUBLIC_TOOL_NAME } from "../../src/capabilities/tasking/contract.js";
import { WAKEFLOW_MAINTENANCE_PUBLIC_TOOL_NAME } from "../../src/capabilities/workspace/maintain-workspace.js";
import { createClaudeCodeWakeflowMcpServer } from "../../src/entrypoints/claude-code-wakeflow-mcp.js";
import { createCodexWakeflowMcpServer } from "../../src/entrypoints/codex-wakeflow-mcp.js";
import { WAKEFLOW_PUBLIC_TOOL_CATALOG } from "../../src/entrypoints/wakeflow-public-mcp-catalog.js";
import { computeSha256Digest } from "../../src/foundation/crypto/sha256.js";
import { encodeCanonicalJson } from "../../src/foundation/data/canonical-json.js";
import { parseJsonValue } from "../../src/foundation/data/json-value.js";
import { publicToolDefinition } from "../../src/kernel/tool-registry.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import {
  connectWakeflowMcpServerForTest,
  connectWakeflowMcpTestClient,
} from "./wakeflow-public-mcp-server.fixture.js";
import { WAKEFLOW_QUICK_DEMAND_PUBLIC_TOOL_NAME } from "../../src/entrypoints/wakeflow-public-mcp-quick-demand-contract.js";

useDisposableDurability();

/**
 * Public MCP catalog是组合根的横切合同，不承载任何领域成功样例。
 *
 * 真实调用、恢复、错误信封与业务状态转换留在各owner测试；本文件只证明固定executor
 * 配置、工具Schema/annotations和Codex/Claude集合一致，避免新增工具时运行全部生命周期纵切。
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
  expectedTool(WAKEFLOW_PREPARE_DELIVERY_PUBLIC_TOOL_NAME, "prepare-delivery", ADDITIVE, [
    "takes the window work claim",
    "Sending is the Agent host effect",
  ]),
  expectedTool(WAKEFLOW_DEMAND_COMPLETION_PUBLIC_TOOL_NAME, "demand-completion", DESTRUCTIVE, [
    "seals the archive package",
    "deletes the active root",
  ]),
  expectedTool(WAKEFLOW_DEMAND_CREATION_PUBLIC_TOOL_NAME, "demand-publication", DESTRUCTIVE, [
    "Only one active Demand per pod (podId defaults to the primary pod)",
  ]),
  // 快速 Demand（ADR-0029 决定 9）：入口层的组合，四条现有命令按顺序走。
  expectedTool(WAKEFLOW_QUICK_DEMAND_PUBLIC_TOOL_NAME, "quick-demand", DESTRUCTIVE, [
    "preview writes nothing",
    "publishes the package, claims it, plans one implementation target and prepares its delivery",
    "Limits are structural",
  ]),
  expectedTool(WAKEFLOW_DEMAND_CANCELLATION_PUBLIC_TOOL_NAME, "demand-cancellation", DESTRUCTIVE, [
    "withdraws the requirement package",
  ]),
  expectedTool(WAKEFLOW_DEMAND_CONTINUATION_PUBLIC_TOOL_NAME, "demand-continuation", DESTRUCTIVE, [
    "re-opens a completed Demand from its archive",
    "record-decision answers an escalation",
  ]),
  expectedTool(
    WAKEFLOW_REQUIREMENT_PUBLICATION_PUBLIC_TOOL_NAME,
    "requirement-publication",
    DESTRUCTIVE,
    ["confirmation point 1", "never creates a Demand"],
  ),
  expectedTool(WAKEFLOW_BOARD_INSPECTION_PUBLIC_TOOL_NAME, "board-inspection", READ_ONLY, [
    "sorted by priority",
    "never claims",
  ]),
  expectedTool(WAKEFLOW_TARGET_RESULT_IMPORT_PUBLIC_TOOL_NAME, "target-result-import", ADDITIVE, [
    "managed evidence records",
    "wake-controller callback permit",
    "never acceptance",
  ]),
  expectedTool(WAKEFLOW_STATUS_PUBLIC_TOOL_NAME, "status", READ_ONLY),
  expectedTool(WAKEFLOW_VERIFY_PUBLIC_TOOL_NAME, "verify", READ_ONLY),
  expectedTool(
    WAKEFLOW_TARGET_RESULT_REVIEW_INSPECTION_PUBLIC_TOOL_NAME,
    "target-result-review-inspection",
    READ_ONLY,
    ["decisions the rules allow", "records nothing"],
  ),
  expectedTool(WAKEFLOW_MAINTENANCE_PUBLIC_TOOL_NAME, "maintenance-public", {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: false,
  }),
  expectedTool(WAKEFLOW_TARGET_TASK_PLANNING_PUBLIC_TOOL_NAME, "target-task-planning", ADDITIVE, [
    "full ledger memberRefs like requirements/<requirementId>/landing.md",
  ]),
  expectedTool(WAKEFLOW_REARM_DELIVERY_PUBLIC_TOOL_NAME, "rearm-delivery", ADDITIVE, [
    "at most three rearms per envelope",
    "Never performs the host effect",
  ]),
  expectedTool(
    WAKEFLOW_IMPLEMENTATION_REVIEW_DECISION_PUBLIC_TOOL_NAME,
    "implementation-review-decision",
    ADDITIVE,
    ["completion record", "carries resumption"],
  ),
  expectedTool(WAKEFLOW_TEST_REVIEW_DECISION_PUBLIC_TOOL_NAME, "test-review-decision", ADDITIVE, [
    "step failure classifications gate the decision",
    "remediation authorization",
  ]),
  expectedTool(WAKEFLOW_RECORD_EVIDENCE_PUBLIC_TOOL_NAME, "record-evidence", ADDITIVE, [
    "closed vocabulary",
    "managed-path takes test-output, diff or document",
    "observation takes hook-observation or transcript",
    "already-recorded",
    "recordedBy is the recording authority",
    "Credential findings always block",
  ]),
  expectedTool(WAKEFLOW_POD_PUBLIC_TOOL_NAME, "pod", DESTRUCTIVE, [
    "one config transaction",
    "close is two-phase",
  ]),
  expectedTool(
    WAKEFLOW_RECORD_DELIVERY_OUTCOME_PUBLIC_TOOL_NAME,
    "record-delivery-outcome",
    DESTRUCTIVE,
    ["user-prompt-submit hook record", "everything else stays indeterminate"],
  ),
  expectedTool(
    WAKEFLOW_WINDOW_HOST_BINDING_PUBLIC_TOOL_NAME,
    "window-host-binding-registration",
    DESTRUCTIVE,
    ["never creates, inspects, or closes host windows", "raw handles never leave"],
  ),
] satisfies readonly Readonly<ExpectedPublicTool>[]);

/** Q12（2026-10-18）：tools/list 预算按实测 94,146 B 加一成定为 102 KiB；按宿主/角色的子集预算归 K4。 */
// ADR-0025（K1）：桌面登记合同（desktop 定位子与 desktop-sessions 观察）让目录增加约 1.4 KB，预算按最小改法
// 从 102 KiB 提到 104 KiB（约 1.1 KiB 余量）；K3 的描述减肥仍是把它压回去的路径。
// 1.3.0 批 2（open-items K2）：登记请求里每一处宿主观察都可以改给助手落盘的文件引用，绑定握手多带宿主版本，
// 压缩说明文字之后目录仍增加约 0.8 KB——换来的是 Agent 不再逐字转抄观察（关一个窗口约一万输出 token）。
// 预算从 104 KiB 提到 105 KiB（约 0.9 KiB 余量），实测 106,597 B。
const WAKEFLOW_PUBLIC_TOOL_LIST_BUDGET_BYTES = 105 * 1024;

// L22：预算只挡住变大，挡不住变了。公开目录规范 JSON 的确切摘要钉在这里：本意不碰 tools/list 的改动（生成器
// 给类型加品牌）在这里证明它没碰；本意要改它的改动（描述、Schema）同一批把这个摘要一起改掉，并在门日志里写明。
const WAKEFLOW_PUBLIC_TOOL_LIST_CANONICAL_DIGEST =
  "sha256:87314625f68f9b3653f4b266124df1c20c261e0a4afc4f232479a0d5d5f925e8";

test("官方MCP server只发布二十一个闭合Schema工具", async (t) => {
  const client = await connectWakeflowMcpTestClient(t);
  const instructions = client.getInstructions();
  equal(typeof instructions, "string");
  equal(Buffer.byteLength(instructions ?? "", "utf8") <= 1_024, true);
  equal(instructions?.includes("never performs Agent host effects"), true);
  equal(instructions?.includes(WAKEFLOW_STATUS_PUBLIC_TOOL_NAME), true);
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
      WAKEFLOW_PUBLIC_TOOL_CATALOG.tools.find((tool) => tool.name === expected.name)?.resultSchema
        .$id,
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
    parseJsonValue(WAKEFLOW_PUBLIC_TOOL_CATALOG.tools.map(publicToolDefinition), "$catalog"),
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

// 主题 C 批 R 第 0 步：上面的摘要量的是目录投影；这里再钉两个宿主的服务实际列出的 tools/list（规范 JSON 的
// 摘要）与三种收窄角色列出的工具名单（按列出的次序）。批 R 把登记搬进切片、两个根合成一个服务体，本意不碰
// tools/list，这些值在开工前量出，证明它没碰。
const LISTED_TOOLS_CANONICAL_DIGEST_BY_HOST = Object.freeze({
  codex: "sha256:87314625f68f9b3653f4b266124df1c20c261e0a4afc4f232479a0d5d5f925e8",
  "claude-code": "sha256:87314625f68f9b3653f4b266124df1c20c261e0a4afc4f232479a0d5d5f925e8",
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
  for (const tool of WAKEFLOW_PUBLIC_TOOL_CATALOG.tools) {
    equal(
      JSON.stringify(tool.requestSchema).includes("durability"),
      false,
      `${tool.name} 的请求 Schema 泄露了持久化级别`,
    );
  }
});
