import { deepEqual, doesNotThrow, equal, throws } from "node:assert/strict";
import { test } from "node:test";

import { parseWakeflowDurableIdOfKind } from "../../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseSha256Digest } from "../../../../src/foundation/crypto/sha256.js";
import { ModuleError } from "../../../../src/foundation/error/module-error.js";
import { parseUtcInstant } from "../../../../src/foundation/time/utc-instant.js";
import {
  computeDemandEventSourcingCommandDigest,
  type DemandEventSourcingCommand,
  decideDemandEventSourcingCommand,
  evolveDemandEventSourcingState,
} from "../../../../src/governance/demand/event-sourcing/demand-event-sourcing-decider.js";
import {
  admitDemandEscalation,
  assertDemandEventRelations,
  type DemandUncommittedEvent,
} from "../../../../src/governance/demand/event-sourcing/demand-event-sourcing-event.js";
import { prepareDemandEventStreamCommit } from "../../../../src/governance/demand/event-sourcing/demand-event-stream-commit.js";
import {
  createTaskPackageFixture,
  TARGET_TASK_ID,
  TASKING_AUTHORITY_DIGEST,
  TASKING_DEMAND_ID,
} from "../../tasking/task-package.fixture.js";

/**
 * Demand 事件自己的关系与文本规则，0 级（纯逻辑；open-items L27）。
 *
 * 事件在内存里是带类型的值，关系写在 `assertDemandEventRelations` 一处，三处调用：读盘解码之后（字节钉子的
 * 解码结果表逐种事件钉住）、决策器建出事件时（决策器的测试用一份越级观察对不上的结果核对）、事件写成持久化
 * 封装之前。这里核对函数本身与写入边界：类型合法、关系不成立的事件进不了提交。评审升级的内容按事件 Schema
 * 准入。
 */

const OTHER_INSTANT = parseUtcInstant("2026-11-30T00:00:00.000Z");
const COMMIT_ID = parseWakeflowDurableIdOfKind(
  "demand-event-commit_abababab-abab-4bab-8bab-abababababab",
  "demand-event-commit",
);

function eventError(reason: string) {
  return (error: unknown) =>
    error instanceof ModuleError &&
    error.code === "wakeflow-demand-event-sourcing-event" &&
    error.reason === reason;
}

function eventId(digit: string) {
  return parseWakeflowDurableIdOfKind(
    `demand-event_${digit.repeat(8)}-${digit.repeat(4)}-4${digit.repeat(3)}-8${digit.repeat(3)}-${digit.repeat(12)}`,
    "demand-event",
  );
}

/** 一个已发布、规划了一个实现目标的 Demand：状态与那条规划事件。 */
function plannedDemand() {
  const publish: DemandEventSourcingCommand = {
    commandType: "publication.publish-demand",
    commandVersion: 1,
    demandId: TASKING_DEMAND_ID,
    eventId: eventId("1"),
    recordedAt: parseUtcInstant("2026-08-29T09:00:00.000Z"),
    identityDigest: parseSha256Digest(`sha256:${"9".repeat(64)}`),
    authorityDigest: TASKING_AUTHORITY_DIGEST,
  };
  const published = prepareDemandEventStreamCommit(null, {
    commitId: COMMIT_ID,
    commandDigest: computeDemandEventSourcingCommandDigest(publish),
    events: decideDemandEventSourcingCommand(null, publish),
  }).aggregate;
  const [planned] = decideDemandEventSourcingCommand(published.state, {
    commandType: "tasking.plan-target-task",
    commandVersion: 1,
    eventId: eventId("2"),
    taskPackage: createTaskPackageFixture(),
  });
  if (planned.eventType !== "tasking.target-task-planned") throw new Error("planned event missing");
  return { published, planned };
}

test("事件的关系：数据里的 Demand 与时刻必须与事件头相同，取消原因必须是规范文本", () => {
  const { planned } = plannedDemand();
  doesNotThrow(() => assertDemandEventRelations(planned));
  throws(
    () => assertDemandEventRelations({ ...planned, recordedAt: OTHER_INSTANT }),
    eventError("relation"),
  );
  throws(
    () =>
      assertDemandEventRelations({
        ...planned,
        demandId: parseWakeflowDurableIdOfKind(
          "demand_99999999-9999-4999-8999-999999999999",
          "demand",
        ),
      }),
    eventError("relation"),
  );

  const cancelled: DemandUncommittedEvent = {
    eventId: eventId("3"),
    demandId: TASKING_DEMAND_ID,
    recordedAt: OTHER_INSTANT,
    eventType: "lifecycle.demand-cancelled",
    data: { reason: "用户终止该 Demand" },
  };
  doesNotThrow(() => assertDemandEventRelations(cancelled));
  // 分解形式的 e + 重音不是 NFC；控制字符不是规范文本。Schema 说不出这两条。
  for (const reason of ["e\u0301", "a\u0007b", ""]) {
    throws(
      () => assertDemandEventRelations({ ...cancelled, data: { reason } }),
      eventError("text"),
    );
  }
});

test("取消原因不是规范文本的命令在决策时就被拒：命令自己的规则先于事件的规则", () => {
  const { published } = plannedDemand();
  throws(
    () =>
      decideDemandEventSourcingCommand(published.state, {
        commandType: "lifecycle.cancel-demand",
        commandVersion: 1,
        demandId: TASKING_DEMAND_ID,
        eventId: eventId("3"),
        recordedAt: OTHER_INSTANT,
        reason: "e\u0301",
      }),
    (error: unknown) =>
      error instanceof ModuleError &&
      error.code === "wakeflow-demand-event-sourcing-decision" &&
      error.reason === "text",
  );
});

test("写入边界再查一次：别处建出的带类型的事件关系不成立，进不了提交", () => {
  const { published, planned } = plannedDemand();
  // 归约器不看事件头的时刻：这条事件演进得过去，拦住它的是写成持久化封装之前的关系检查。
  const elsewhere = { ...planned, recordedAt: OTHER_INSTANT };
  equal(
    evolveDemandEventSourcingState(published.state, elsewhere).targetTasks[0]?.targetTaskId,
    TARGET_TASK_ID,
  );
  throws(
    () =>
      prepareDemandEventStreamCommit(published, {
        commitId: parseWakeflowDurableIdOfKind(
          "demand-event-commit_cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd",
          "demand-event-commit",
        ),
        commandDigest: parseSha256Digest(`sha256:${"8".repeat(64)}`),
        events: [elsewhere],
      }),
    eventError("relation"),
  );
});

test("评审升级的内容按事件 Schema 准入：通过的是独立、冻结的值，超过上限的条数被拒", () => {
  const escalation = {
    issue: "需求包对回退策略的表述与产品现状冲突。",
    requirementRefs: [
      {
        recordDigest: parseSha256Digest(`sha256:${"b".repeat(64)}`),
        sectionAnchor: "acceptance-criteria",
      },
    ],
    evidence: [],
    options: [{ option: "按当前实现接受。", impact: "需要补充需求说明。" }],
    recommendation: "先与需求作者确认。",
    source: { kind: "rework-brake", targetTaskId: TARGET_TASK_ID, reworkCount: 3 },
  };
  const admitted = admitDemandEscalation(escalation);
  deepEqual(JSON.parse(JSON.stringify(admitted)), JSON.parse(JSON.stringify(escalation)));
  equal(Object.isFrozen(admitted), true);
  equal(Object.isFrozen(admitted.requirementRefs), true);
  throws(
    () =>
      admitDemandEscalation({
        ...escalation,
        requirementRefs: Array.from({ length: 17 }, () => escalation.requirementRefs[0]),
      }),
    eventError("lifecycle-data"),
  );
});
