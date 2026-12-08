import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseWakeflowConfig } from "../../../src/configuration/wakeflow-config.js";
import {
  parseWakeflowDurableIdOfKind,
  type WakeflowDurableId,
} from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import type { TargetTaskPlanningWorkspaceFixture } from "../tasking/target-task-planning-service.fixture.js";
import { PLANNING_POD_ID } from "../tasking/target-task-planning-service.fixture.js";
import {
  type DeliveryWindowRoute,
  registerFixtureWindowRoute,
} from "./delivery-workspace.fixture.js";

/**
 * 同一个 pod 里再加一个产品仓库与它的窗口（1.4.12 批 N2 的路由测试用）：改写工作区配置，规划只读配置；要给这个
 * 仓库的目标准备投递时，再按改写后的配置登记窗口的绑定（`registerFixtureRepositoryWindow`）。
 */

const REPOSITORIES = Object.freeze({
  B: {
    repositoryId: "repository_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    windowId: "window_dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    sessionUuid: "bdbdbdbd-bdbd-4bdb-8bdb-bdbdbdbdbdbd",
  },
  C: {
    repositoryId: "repository_cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    windowId: "window_eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
    sessionUuid: "cececece-cece-4cec-8cec-cececececece",
  },
} as const);

export type FixtureRepositoryName = keyof typeof REPOSITORIES;

type Workspace = Pick<TargetTaskPlanningWorkspaceFixture, "fixtureRoot" | "workspacePath">;

function configPathOf(fixture: Readonly<Workspace>): string {
  return path.join(fixture.workspacePath, "wakeflow.config.json");
}

/** 加上仓库与窗口，返回目标任务包的 `assignment`。 */
export function addFixtureRepository(
  fixture: Readonly<Workspace>,
  name: FixtureRepositoryName,
): Readonly<{
  repositoryId: WakeflowDurableId<"repository">;
  windowId: WakeflowDurableId<"window">;
}> {
  const { repositoryId, windowId } = REPOSITORIES[name];
  const config = JSON.parse(readFileSync(configPathOf(fixture), "utf8"));
  mkdirSync(path.join(fixture.fixtureRoot, `Product${name}`), { recursive: true, mode: 0o755 });
  config.topology.repositories.push({
    repositoryId,
    path: `../Product${name}`,
    displayName: `Product ${name}`,
    instructionManagement: "owner-managed",
  });
  config.topology.windows.push({
    windowId,
    podId: PLANNING_POD_ID,
    role: "product",
    displayName: `Product ${name}`,
    root: { kind: "repository", repositoryId },
  });
  writeFileSync(configPathOf(fixture), `${JSON.stringify(config, null, 2)}\n`, { mode: 0o644 });
  return Object.freeze({
    repositoryId: parseWakeflowDurableIdOfKind(repositoryId, "repository"),
    windowId: parseWakeflowDurableIdOfKind(windowId, "window"),
  });
}

/** 按改写后的配置登记这个仓库窗口的绑定（会话的 session-start 记录经真实的观察器写下）。 */
export async function registerFixtureRepositoryWindow(
  fixture: Readonly<Workspace & Pick<TargetTaskPlanningWorkspaceFixture, "workspaceRoot">>,
  name: FixtureRepositoryName,
): Promise<Readonly<DeliveryWindowRoute>> {
  const { windowId, sessionUuid } = REPOSITORIES[name];
  return registerFixtureWindowRoute(
    fixture,
    windowId,
    {
      value: `codex-host-thread:product-${name.toLowerCase()}-fixture`,
      uuid: sessionUuid,
      observedAt: parseUtcInstant("2026-08-29T12:03:30.000Z"),
      registeredAt: parseUtcInstant("2026-08-29T12:02:30.000Z"),
    },
    parseWakeflowConfig(JSON.parse(readFileSync(configPathOf(fixture), "utf8"))),
  );
}
