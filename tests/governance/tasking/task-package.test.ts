import { deepEqual, equal, throws } from "node:assert/strict";
import { test } from "node:test";

import { ModuleError } from "../../../src/foundation/error/module-error.js";
import {
  computeTaskPackageDigest,
  createTaskPackage,
  parseTaskPackage,
  parseTaskPackageDocument,
  renderTaskPackage,
  type TaskPackageErrorReason,
} from "../../../src/governance/tasking/task-package.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { fixtureMember } from "../../support/fixture-member.js";
import {
  createTaskPackageFixture,
  SELECTED_AUTHORITY_REF,
  TARGET_TASK_ID,
  TASK_PACKAGE_ID,
  TASKING_CONFIG_DIGEST,
  TASKING_CREATED_AT,
  TASKING_REPOSITORY_ID,
  TASKING_WINDOW_ID,
  taskPackageDraft,
} from "./task-package.fixture.js";

useDisposableDurability();

function expectTaskPackageError(
  action: () => unknown,
  reason: TaskPackageErrorReason,
  path: string,
): ModuleError<TaskPackageErrorReason> {
  let caught: unknown;
  try {
    action();
  } catch (error: unknown) {
    caught = error;
  }
  if (!(caught instanceof ModuleError)) {
    throw new Error("Expected TaskPackageError.");
  }
  equal(caught.code, "wakeflow-task-package");
  equal(caught.reason, reason);
  equal(caught.path, path);
  return caught;
}

/** 任务包下层模块自己的错误原样上抛（一次翻译）：按 code、原因与位置断言。 */
function expectModuleError(
  action: () => unknown,
  code: string,
  reason: string,
  path: string,
): ModuleError<string> {
  let caught: unknown;
  try {
    action();
  } catch (error: unknown) {
    caught = error;
  }
  if (!(caught instanceof ModuleError)) {
    throw new Error("Expected a module error.");
  }
  equal(caught.code, code);
  equal(caught.reason, reason);
  equal(caught.path, path);
  return caught;
}

test("implementation TaskPackage freezes one exact target assignment and authority selection", () => {
  const taskPackage = createTaskPackageFixture();

  equal(taskPackage.artifactKind, "wakeflow-task-package");
  equal(taskPackage.schemaVersion, 1);
  equal(taskPackage.createdAt, TASKING_CREATED_AT);
  equal(taskPackage.configDigest, TASKING_CONFIG_DIGEST);
  equal(taskPackage.taskPackageId, TASK_PACKAGE_ID);
  equal(taskPackage.targetTaskId, TARGET_TASK_ID);
  deepEqual(taskPackage.assignment, {
    repositoryId: TASKING_REPOSITORY_ID,
    windowId: TASKING_WINDOW_ID,
  });
  deepEqual(taskPackage.selectedAuthorityRefs, [SELECTED_AUTHORITY_REF]);
  equal(Object.isFrozen(taskPackage), true);
  equal(Object.isFrozen(taskPackage.assignment), true);
  equal(Object.isFrozen(taskPackage.confirmedContext), true);
  equal(Object.isFrozen(taskPackage.selectedAuthorityRefs), true);
  equal(Object.isFrozen(taskPackage.boundaries), true);
  equal(Object.isFrozen(taskPackage.acceptanceAnchors[0]), true);
  equal(Object.hasOwn(taskPackage, "delivery"), false);
  equal(Object.hasOwn(taskPackage, "lease"), false);
  equal(Object.hasOwn(taskPackage, "continuation"), false);
});

test("TaskPackage has one deterministic document representation and digest", () => {
  const taskPackage = createTaskPackageFixture();
  const document = renderTaskPackage(taskPackage);

  equal(document.endsWith("\n"), true);
  deepEqual(parseTaskPackageDocument(document), taskPackage);
  equal(
    computeTaskPackageDigest(parseTaskPackage(JSON.parse(document))),
    computeTaskPackageDigest(taskPackage),
  );
  // 不是确定性表示的文档由文档解析自己拒绝，任务包不再另起一层名字。
  expectModuleError(
    () => parseTaskPackageDocument(JSON.stringify(taskPackage, null, 2)),
    "wakeflow-deterministic-json-document",
    "non-deterministic",
    "$taskPackage",
  );
});

test("TaskPackage rejects future workflow branches and duplicate local facts", () => {
  const taskPackage = createTaskPackageFixture();

  for (const extension of [
    { delivery: {} },
    { dependsOnTargetTaskIds: [] },
    { continuation: null },
    { replacesTargetTask: null },
  ]) {
    expectTaskPackageError(() => parseTaskPackage({ ...taskPackage, ...extension }), "schema", "$");
  }
  expectTaskPackageError(
    () => parseTaskPackage({ ...taskPackage, testContract: null }),
    "schema",
    "$/testContract",
  );
  expectTaskPackageError(
    () =>
      parseTaskPackage({
        ...taskPackage,
        workType: "test",
      }),
    "schema",
    "$",
  );
  expectTaskPackageError(
    () =>
      parseTaskPackage({
        ...taskPackage,
        confirmedContext: [taskPackage.confirmedContext[0], taskPackage.confirmedContext[0]],
      }),
    "relation",
    "$/confirmedContext/1",
  );
  expectTaskPackageError(
    () =>
      parseTaskPackage({
        ...taskPackage,
        selectedAuthorityRefs: [SELECTED_AUTHORITY_REF, SELECTED_AUTHORITY_REF],
      }),
    "relation",
    "$/selectedAuthorityRefs/1",
  );
  expectTaskPackageError(
    () =>
      parseTaskPackage({
        ...taskPackage,
        acceptanceAnchors: [taskPackage.acceptanceAnchors[0], taskPackage.acceptanceAnchors[0]],
      }),
    "relation",
    "$/acceptanceAnchors/1/anchorId",
  );
});

test("test TaskPackage is a closed discriminated variant without repository mutation", () => {
  const implementation = createTaskPackageFixture();
  if (implementation.workType !== "implementation") {
    throw new Error("Expected implementation fixture.");
  }
  const {
    assignment: _assignment,
    commitExpectation: _commitExpectation,
    acceptanceAnchors: _acceptanceAnchors,
    lineage: _lineage,
    planReview: _planReview,
    sectionAnchors: _sectionAnchors,
    ...common
  } = implementation;
  const testPackage = parseTaskPackage({
    ...common,
    assignment: { windowId: TASKING_WINDOW_ID },
    workType: "test",
    acceptanceAnchors: [],
    testContract: {
      question: "已接受实现能否在真实环境保持目标行为？",
      objectBoundary: "只观察当前 Demand 的产品入口",
      steps: [
        {
          stepId: "ts-1",
          given: "已确认的真实环境",
          when: "执行冷启动",
          // biome-ignore lint/suspicious/noThenProperty: Given/When/Then 合同步骤字段（§13.85 D1）
          then: "入口按需求响应",
          requirementRef: fixtureMember(implementation.acceptanceAnchors, 0).requirementRef,
        },
      ],
      environment: SELECTED_AUTHORITY_REF,
      allowedSkills: ["skills/real-environment-test/SKILL.md"],
      setupPolicy: "reuse-existing",
      maxAttempts: 2,
      stopConditions: ["需要未批准操作时停止"],
    },
    implementationBaselines: [
      {
        targetTaskId: "target-task_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        taskPackageId: "task-package_cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        taskPackageDigest: `sha256:${"d".repeat(64)}`,
        repositoryId: TASKING_REPOSITORY_ID,
        windowId: TASKING_WINDOW_ID,
        targetResultId: "target-result_eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
        resultDigest: `sha256:${"e".repeat(64)}`,
        targetReviewDecisionId: "target-review-decision_ffffffff-ffff-4fff-8fff-ffffffffffff",
        decisionDigest: `sha256:${"f".repeat(64)}`,
      },
    ],
    lineage: null,
  });

  equal(testPackage.workType, "test");
  if (testPackage.workType !== "test") throw new Error("Expected Test variant.");
  deepEqual(testPackage.assignment, { windowId: TASKING_WINDOW_ID });
  deepEqual(testPackage.acceptanceAnchors, []);
  equal(Object.hasOwn(testPackage, "commitExpectation"), false);
  equal(Object.hasOwn(testPackage.assignment, "repositoryId"), false);
  equal(testPackage.testContract.steps[0]?.stepId, "ts-1");
  equal(testPackage.testContract.environment.role, SELECTED_AUTHORITY_REF.role);
  equal(testPackage.implementationBaselines.length, 1);
  equal(testPackage.lineage, null);
  expectTaskPackageError(
    () =>
      parseTaskPackage({
        ...testPackage,
        testContract: {
          ...testPackage.testContract,
          steps: [{ ...testPackage.testContract.steps[0], stepId: "ts-2" }],
        },
      }),
    "relation",
    "$/testContract/steps/0/stepId",
  );
  // 一条验收标准只对应一步；条目在各自的需求包里编号（Q7：并入 supplement 包的 Demand 里两个包各有 ac-1），
  // 所以同一个包的同一条重复才拒绝，另一份记录里的同名条目是另一步。
  const firstStep = testPackage.testContract.steps[0];
  if (firstStep === undefined) throw new Error("fixture test contract has no step");
  const secondStep = (recordDigest: string) => ({
    ...firstStep,
    stepId: "ts-2",
    requirementRef: { ...firstStep.requirementRef, recordDigest },
  });
  expectTaskPackageError(
    () =>
      parseTaskPackage({
        ...testPackage,
        testContract: {
          ...testPackage.testContract,
          steps: [firstStep, secondStep(firstStep.requirementRef.recordDigest)],
        },
      }),
    "relation",
    "$/testContract/steps/1/requirementRef/itemId",
  );
  const twoPackages = parseTaskPackage({
    ...testPackage,
    testContract: {
      ...testPackage.testContract,
      steps: [firstStep, secondStep(`sha256:${"9".repeat(64)}`)],
    },
  });
  equal(twoPackages.workType === "test" && twoPackages.testContract.steps.length, 2);

  expectTaskPackageError(
    () =>
      parseTaskPackage({
        ...testPackage,
        commitExpectation: "leave-uncommitted",
      }),
    "schema",
    "$/commitExpectation",
  );
});

test("TaskPackage requires canonical text and validates the closed draft before reading time", () => {
  const decomposed = "e\u0301";
  expectTaskPackageError(
    () =>
      createTaskPackage(
        {
          ...taskPackageDraft(),
          objective: decomposed,
        },
        { clock: () => TASKING_CREATED_AT },
      ),
    "text",
    "$/objective",
  );

  let clockCalls = 0;
  expectTaskPackageError(
    () =>
      createTaskPackage(
        {
          ...taskPackageDraft(),
          deliveryId: "future-placeholder",
        },
        {
          clock: () => {
            clockCalls += 1;
            return TASKING_CREATED_AT;
          },
        },
      ),
    "input",
    "$draft",
  );
  equal(clockCalls, 0);

  // 注入的时钟抛出的东西不进错误：墙上时钟只说读时间失败，不留 cause。
  const privateFailure = new Error("private clock failure");
  const timeError = expectModuleError(
    () =>
      createTaskPackage(taskPackageDraft(), {
        clock: () => {
          throw privateFailure;
        },
      }),
    "wakeflow-utc-wall-clock",
    "clock-failure",
    "$clock",
  );
  equal(timeError.message.includes(privateFailure.message), false);
  equal("cause" in timeError, false);
});

test("TaskPackage keeps repository and window inside the explicit assignment relation", () => {
  const taskPackage = createTaskPackageFixture();

  throws(
    () =>
      parseTaskPackage({
        ...taskPackage,
        repositoryId: TASKING_REPOSITORY_ID,
      }),
    (error: unknown) => error instanceof ModuleError && error.code === "wakeflow-task-package",
  );
  expectTaskPackageError(
    () =>
      parseTaskPackage({
        ...taskPackage,
        assignment: {
          ...taskPackage.assignment,
          windowId: TASKING_REPOSITORY_ID,
        },
      }),
    "schema",
    "$/assignment/windowId",
  );
});

test("R4（§13.210）：实现包可带 dependsOn 与 requiredEvidenceKinds，进摘要与文档；test 包只可带后者；旧名与重复仍拒", () => {
  const other = "target-task_0d0d0d0d-0d0d-40d0-80d0-0d0d0d0d0d0d";
  const withDependencies = createTaskPackage(
    { ...taskPackageDraft(), dependsOn: [other], requiredEvidenceKinds: ["commit", "diff"] },
    { clock: () => TASKING_CREATED_AT },
  );
  deepEqual(withDependencies.workType === "implementation" ? withDependencies.dependsOn : null, [
    other,
  ]);
  deepEqual(withDependencies.requiredEvidenceKinds, ["commit", "diff"]);
  // 可选字段参与摘要与确定性文档。
  equal(
    computeTaskPackageDigest(withDependencies) ===
      computeTaskPackageDigest(createTaskPackageFixture()),
    false,
  );
  deepEqual(parseTaskPackageDocument(renderTaskPackage(withDependencies)), withDependencies);
  // 缺席的可选字段不出现在包里，也不改变没有它们的包的摘要。
  equal("dependsOn" in createTaskPackageFixture(), false);
  equal("requiredEvidenceKinds" in createTaskPackageFixture(), false);
  expectTaskPackageError(
    () => parseTaskPackage({ ...withDependencies, dependsOn: [other, other] }),
    "schema",
    "$/dependsOn",
  );
  expectTaskPackageError(
    () => parseTaskPackage({ ...withDependencies, requiredEvidenceKinds: ["screenshot"] }),
    "schema",
    "$/requiredEvidenceKinds/0",
  );
  expectTaskPackageError(
    () => parseTaskPackage({ ...createTaskPackageFixture(), dependsOnTargetTaskIds: [] }),
    "schema",
    "$",
  );
});
