import { deepEqual, equal } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, realpathSync, rmSync } from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";

import {
  definePublicationTool,
  type PublicationToolSpec,
} from "../../../src/application/command/publication-tool.js";
import {
  RECORD_EVIDENCE_CONTRACT,
  type RecordEvidenceRequest,
} from "../../../src/capabilities/evidence/contract.js";
import { MAINTAIN_WORKSPACE_TOOL } from "../../../src/capabilities/workspace/tool.js";
import { computeCanonicalJsonSha256Digest } from "../../../src/foundation/crypto/canonical-json-sha256.js";
import type { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import type { CommandExecution } from "../../../src/kernel/command-shell.js";
import { deriveDurableId } from "../../../src/kernel/ids.js";
import { WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF } from "../../../src/kernel/layout.js";
import { NO_NEXT } from "../../../src/kernel/next-projection.js";
import { createMinimalWakeflowFreshConfigSelection } from "../../configuration/wakeflow-fresh-config-selection.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { createPreparedWorkspaceStore } from "../../support/prepared-workspace.js";

useDisposableDurability();

/**
 * 2 级（能力）：效果型工具的绑定（主题 C 批 P，ADR-0013 决定 C）。在一个已初始化的预备工作区上用假规格
 * （借 `wakeflow_record_evidence` 的合同：它的 Schema 允许不带摘要的 apply）验证：apply 与 recover 交回之后
 * 刷新一次活动投影，preview 与阻塞的一次调用即应用不刷新；宿主与执行选项（连同工具自己的执行扩展）原样交给
 * 规格的 `open`。投影是否刷新看工作区导航页：每次调用之前删掉它，刷新会把它写回来。
 */

const workspaceStore = createPreparedWorkspaceStore<undefined, null>({
  prefix: "wakeflow-publication-tool-",
  keyOf: () => "fresh",
  build: async (root) => {
    const initialized = spawnSync("git", ["init", "--quiet"], { cwd: root, shell: false });
    if (initialized.status !== 0) throw new Error("Cannot initialize fixture Git.");
    const selection = createMinimalWakeflowFreshConfigSelection();
    (selection.storage as Record<string, unknown>).ledgerRoot = "Ledger";
    const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      action: "fresh-initialize",
      mode: "preview",
      request: { selection },
    });
    if (preview.mode !== "preview" || preview.planDigest === null) {
      throw new Error("Expected a ready Fresh plan.");
    }
    await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      action: "fresh-initialize",
      mode: "apply",
      request: { selection },
      planDigest: preview.planDigest,
    });
    return null;
  },
});

async function workspace(t: TestContext): Promise<string> {
  const prepared = await workspaceStore.materialize(undefined);
  t.after(() => rmSync(prepared.fixtureRoot, { recursive: true, force: true }));
  return realpathSync(prepared.fixtureRoot);
}

interface ProbeExecution extends CommandExecution {
  readonly probe?: string;
}

interface Context {
  readonly root: RootedDirectory;
}

type Plan = Readonly<{ name: string }>;
type Outcome = Readonly<{ disposition: "recorded" | "healthy" }>;

const PLAN: Plan = Object.freeze({ name: "probe" });
const PLAN_DIGEST = computeCanonicalJsonSha256Digest(PLAN);
const DEMAND_ID = deriveDurableId("demand", "publication-tool-test", "probe");

function probeSpec(
  trace: string[],
  index: string,
  status: "ready" | "blocked",
): PublicationToolSpec<
  RecordEvidenceRequest,
  "demandId",
  Context,
  Plan,
  null,
  Outcome,
  ProbeExecution
> {
  return {
    scope: "shared",
    directApply: true,
    operationIdField: "demandId",
    open: async (root, _request, host, execution) => {
      trace.push(`open:${host === CODEX_TEST_HOST_RUNTIME}:${execution.probe ?? "-"}`);
      return { root };
    },
    plan: async () =>
      status === "ready"
        ? { status, blockers: [], plan: PLAN, digest: PLAN_DIGEST, facts: null }
        : { status, blockers: ["not-ready"], plan: null, digest: null, facts: null },
    // 刷新在变更交回之后：执行的那一刻导航页还不在。
    apply: async () => {
      trace.push(`apply:index-present=${existsSync(index)}`);
      return { disposition: "recorded" };
    },
    recover: async (_context, demandId) => {
      trace.push(`recover:index-present=${existsSync(index)}:${demandId === DEMAND_ID}`);
      return { disposition: "healthy" };
    },
    previewNext: { ready: "evidence-record-apply" },
    result: {
      previewKind: "WakeflowRecordEvidencePreview",
      mutationKind: "WakeflowRecordEvidenceMutation",
      schemaVersion: 1,
      previewBody: () => ({ demandId: DEMAND_ID, plan: null }),
      mutation: async (_context, { outcome }) => ({
        body: { disposition: outcome.disposition, demandId: DEMAND_ID, publication: null },
        next: NO_NEXT,
      }),
    },
  };
}

test("apply 与 recover 交回之后刷新活动投影；preview 与阻塞的一次调用即应用不刷新；宿主与执行扩展原样交给 open", {
  timeout: 60_000,
}, async (t) => {
  const root = await workspace(t);
  const index = path.join(root, WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF);
  equal(existsSync(index), true, "初始化之后导航页在");
  const trace: string[] = [];
  const effect = {
    demandId: DEMAND_ID,
    selection: {
      kind: "link",
      source: { kind: "link", url: "https://example.invalid/probe" },
      contentReview: "reject",
    },
  } as const;
  const run = async (status: "ready" | "blocked", request: Record<string, unknown>) => {
    rmSync(index, { force: true });
    const tool = definePublicationTool(RECORD_EVIDENCE_CONTRACT, probeSpec(trace, index, status));
    const result = await tool.run(CODEX_TEST_HOST_RUNTIME, { root, ...request }, { probe: "p" });
    return { kind: result.kind, refreshed: existsSync(index) };
  };

  deepEqual(await run("ready", { mode: "preview", ...effect }), {
    kind: "WakeflowRecordEvidencePreview",
    refreshed: false,
  });
  deepEqual(await run("blocked", { mode: "apply", ...effect }), {
    kind: "WakeflowRecordEvidencePreview",
    refreshed: false,
  });
  deepEqual(await run("ready", { mode: "apply", ...effect, planDigest: PLAN_DIGEST }), {
    kind: "WakeflowRecordEvidenceMutation",
    refreshed: true,
  });
  deepEqual(await run("ready", { mode: "recover", demandId: DEMAND_ID }), {
    kind: "WakeflowRecordEvidenceMutation",
    refreshed: true,
  });
  deepEqual(trace, [
    "open:true:p",
    "open:true:p",
    "open:true:p",
    "apply:index-present=false",
    "open:true:p",
    "recover:index-present=false:true",
  ]);
});
