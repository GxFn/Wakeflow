import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import {
  blockedNext,
  deriveNextProjection,
  NEXT_FRONTIER_TABLE,
  NO_NEXT,
  nextAt,
  suggestNext,
} from "../../src/kernel/next-projection.js";

/**
 * 级别 0（纯逻辑）：`next` 从一张前沿表来（ADR-0012 决定 D2，主题 C 批 N）。路由的前沿按表派生责任方与
 * 工具；手写的 `next` 经 `nextAt`、`blockedNext`、`suggestNext`、`NO_NEXT` 取同一张表，调用处只写偏离，
 * 阻塞项按结果 Schema 的上限截断。
 */

test("next projection 按路由第一前沿派生责任方与建议工具", () => {
  deepEqual(
    deriveNextProjection({
      disposition: "advancing",
      frontiers: [{ kind: "implementation-delivery-planning" }, { kind: "test-task-planning" }],
      blockers: [],
    }),
    {
      frontier: "implementation-delivery-planning",
      owner: "controller",
      suggestedTool: "wakeflow_prepare_delivery",
      blockers: [],
    },
  );
  deepEqual(
    deriveNextProjection({
      disposition: "advancing",
      frontiers: [{ kind: "implementation-target-result-import" }],
      blockers: [],
    }),
    {
      frontier: "implementation-target-result-import",
      owner: "target",
      suggestedTool: "wakeflow_import_target_result",
      blockers: [],
    },
  );
  // 阻塞时保留前沿与责任方，但不建议工具；阻塞原因原样列出。
  deepEqual(
    deriveNextProjection({
      disposition: "blocked",
      frontiers: [{ kind: "implementation-result-review" }],
      blockers: [{ kind: "review-blocked" }, { kind: "config-drift" }],
    }),
    {
      frontier: "implementation-result-review",
      owner: "controller",
      suggestedTool: null,
      blockers: ["review-blocked", "config-drift"],
    },
  );
  // 未登记的前沿归 Controller 且不建议工具；阻塞时归用户。
  equal(
    deriveNextProjection({
      disposition: "advancing",
      frontiers: [{ kind: "unknown-kind" }],
      blockers: [],
    }).owner,
    "controller",
  );
  equal(
    deriveNextProjection({
      disposition: "blocked",
      frontiers: [{ kind: "unknown-kind" }],
      blockers: [],
    }).owner,
    "user",
  );
  // 表只认自己的键：原型上的名字不是前沿。
  deepEqual(
    deriveNextProjection({
      disposition: "advancing",
      frontiers: [{ kind: "toString" }],
      blockers: [],
    }),
    { frontier: "toString", owner: "controller", suggestedTool: null, blockers: [] },
  );
  // 终态或没有前沿：无前沿、无责任方。
  deepEqual(
    deriveNextProjection({
      disposition: "terminal",
      frontiers: [{ kind: "demand-completion-preflight" }],
      blockers: [],
    }),
    { frontier: null, owner: "none", suggestedTool: null, blockers: [] },
  );
  deepEqual(deriveNextProjection({ disposition: "advancing", frontiers: [], blockers: [] }), {
    frontier: null,
    owner: "none",
    suggestedTool: null,
    blockers: [],
  });
  equal(
    Object.isFrozen(
      deriveNextProjection({ disposition: "advancing", frontiers: [], blockers: [] }),
    ),
    true,
  );
});

test("搁置着等使用者回答、别的都动不了时下一步是使用者的；等条件、没写、或还有前沿能动时照旧（1.4.8）", () => {
  const parked = (waitingOn: readonly (string | undefined)[], disposition = "blocked") =>
    deriveNextProjection({
      disposition,
      frontiers: [
        {
          kind: "implementation-review-blocked",
          target: { targetTaskId: "target-task_a" },
        },
        { kind: "test-review-blocked", target: { targetTaskId: "target-task_b" } },
      ],
      blockers: waitingOn.map((party) => ({
        kind: "external-condition",
        ...(party === undefined ? {} : { waitingOn: party }),
      })),
      demandId: "demand_a",
      observedEventStream: { streamRevision: 7 },
    });
  // 责任方变成使用者；前沿、工具（没有）、阻塞项的种类与标识都照旧。
  deepEqual(parked(["user"]), {
    frontier: "implementation-review-blocked",
    owner: "user",
    suggestedTool: null,
    blockers: ["external-condition"],
    subject: { demandId: "demand_a", streamRevision: 7, targetTaskId: "target-task_a" },
  });
  // 两个搁置里只要有一个在等使用者。
  equal(parked(["condition", "user"]).owner, "user");
  // 等别的条件、没写 waitingOn（1.4.8 之前的决定）：与此前相同，责任方是 Controller。
  for (const waitingOn of [["condition"], [undefined], ["condition", undefined], []]) {
    deepEqual(parked(waitingOn), {
      frontier: "implementation-review-blocked",
      owner: "controller",
      suggestedTool: null,
      blockers: waitingOn.map(() => "external-condition"),
      subject: { demandId: "demand_a", streamRevision: 7, targetTaskId: "target-task_a" },
    });
  }
  // 还有别的前沿能动：路由是 work-available，这条规则不生效，工具照给。
  deepEqual(parked(["user"], "work-available"), {
    frontier: "implementation-review-blocked",
    owner: "controller",
    suggestedTool: "wakeflow_record_implementation_review_decision",
    blockers: ["external-condition"],
    subject: { demandId: "demand_a", streamRevision: 7, targetTaskId: "target-task_a" },
  });
});

test("work-available 时 next 取第一个目标没有被阻塞项点名的前沿（open-items H15）：搁置的目标排在前面也指向能动的那个，subject 跟着它；顺序反过来、每个都被点名、blocked 与等使用者的规则都照旧", () => {
  const blocked = {
    kind: "implementation-review-blocked",
    target: { targetTaskId: "target-task_a" },
  };
  const movable = {
    kind: "implementation-host-effect-rearm",
    target: { targetTaskId: "target-task_b" },
    deliveryId: "target-delivery_b",
  };
  const route = (
    frontiers: readonly (typeof blocked | typeof movable)[],
    blockedTargets: readonly string[],
    disposition = "work-available",
    waitingOn?: string,
  ) =>
    deriveNextProjection({
      disposition,
      frontiers,
      blockers: blockedTargets.map((targetTaskId) => ({
        kind: "external-condition",
        targetTaskId,
        ...(waitingOn === undefined ? {} : { waitingOn }),
      })),
      demandId: "demand_a",
      observedEventStream: { streamRevision: 9 },
    });
  const toMovable = {
    frontier: "implementation-host-effect-rearm",
    owner: "controller",
    suggestedTool: "wakeflow_rearm_delivery",
    blockers: ["external-condition"],
    subject: {
      demandId: "demand_a",
      streamRevision: 9,
      targetTaskId: "target-task_b",
      deliveryId: "target-delivery_b",
    },
  };
  // 搁置的目标排在前面：指向能动的第二个，subject 带它的目标与投递。
  deepEqual(route([blocked, movable], ["target-task_a"]), toMovable);
  // 顺序反过来：第一个本来就能动，与此前相同。
  deepEqual(route([movable, blocked], ["target-task_a"]), toMovable);
  // 每个前沿都被点名（路由在这种情形下是 blocked，这里只验投影的退路）：照旧取第一个。
  deepEqual(route([blocked, movable], ["target-task_a", "target-task_b"]), {
    frontier: "implementation-review-blocked",
    owner: "controller",
    suggestedTool: "wakeflow_record_implementation_review_decision",
    blockers: ["external-condition", "external-condition"],
    subject: { demandId: "demand_a", streamRevision: 9, targetTaskId: "target-task_a" },
  });
  // blocked 不变：前沿是第一个，不建议工具；其中一份在等使用者时责任方是使用者（1.4.8）。
  const allBlocked = route([blocked], ["target-task_a"], "blocked");
  deepEqual(allBlocked, {
    frontier: "implementation-review-blocked",
    owner: "controller",
    suggestedTool: null,
    blockers: ["external-condition"],
    subject: { demandId: "demand_a", streamRevision: 9, targetTaskId: "target-task_a" },
  });
  equal(route([blocked], ["target-task_a"], "blocked", "user").owner, "user");
  // awaiting-decision 不变：第一个前沿，责任方是使用者。
  equal(route([blocked, movable], ["target-task_a"], "awaiting-decision").frontier, blocked.kind);
  // Demand 一级的前沿没有目标，不会被点名。
  equal(
    deriveNextProjection({
      disposition: "work-available",
      frontiers: [{ kind: "implementation-task-planning" }],
      blockers: [{ kind: "external-condition", targetTaskId: "target-task_a" }],
    }).frontier,
    "implementation-task-planning",
  );
});

test("next frontier 表只指向登记的公共工具名或 null", () => {
  for (const [kind, route] of Object.entries(NEXT_FRONTIER_TABLE)) {
    equal(/^[a-z][a-z0-9-]+$/u.test(kind), true, kind);
    equal(route.tool === null || /^wakeflow_[a-z0-9_]+$/u.test(route.tool), true, kind);
    equal(["controller", "target", "test", "user", "none"].includes(route.owner), true, kind);
  }
  // 工具自己的 `next` 点名的前沿也在表里：每一行的责任方与工具只写在这里。
  deepEqual(NEXT_FRONTIER_TABLE["requirement-publication-apply"], {
    owner: "user",
    tool: "wakeflow_publish_requirement",
  });
  deepEqual(NEXT_FRONTIER_TABLE["workspace-maintenance-apply"], {
    owner: "user",
    tool: "wakeflow_maintain_workspace",
  });
  deepEqual(NEXT_FRONTIER_TABLE["window-launch"], {
    owner: "controller",
    tool: "wakeflow_register_window_binding",
  });
  deepEqual(NEXT_FRONTIER_TABLE["workspace-detached"], { owner: "none", tool: null });
  deepEqual(NEXT_FRONTIER_TABLE["demand-recovery"], { owner: "controller", tool: null });
});

test("nextAt 取表里那一行，调用处只写偏离；blockedNext、suggestNext 与 NO_NEXT 是另外三种形状；cap 按 Schema 上限截断阻塞项", () => {
  const ready = nextAt("evidence-record-apply");
  deepEqual(ready, {
    frontier: "evidence-record-apply",
    owner: "controller",
    suggestedTool: "wakeflow_record_evidence",
    blockers: [],
  });
  equal(Object.isFrozen(ready), true);
  equal(Object.isFrozen(ready.blockers), true);
  equal("subject" in ready, false);
  // 偏离：责任方、工具（显式的 null 也算偏离）、阻塞项与 subject。
  deepEqual(
    nextAt("requirement-confirmation", { owner: "controller", tool: null, blockers: ["a"] }),
    {
      frontier: "requirement-confirmation",
      owner: "controller",
      suggestedTool: null,
      blockers: ["a"],
    },
  );
  deepEqual(
    nextAt("demand-recovery", {
      tool: "wakeflow_complete_demand",
      blockers: ["demand-lifecycle-pending"],
      subject: { demandId: "demand_11111111-1111-4111-8111-111111111111", streamRevision: 4 },
    }),
    {
      frontier: "demand-recovery",
      owner: "controller",
      suggestedTool: "wakeflow_complete_demand",
      blockers: ["demand-lifecycle-pending"],
      subject: { demandId: "demand_11111111-1111-4111-8111-111111111111", streamRevision: 4 },
    },
  );
  // 阻塞项是拷贝：调用方之后改自己的数组不影响结果。
  const blockers = ["window-unbound:a", "window-unbound:b", "window-unbound:c"];
  const capped = nextAt("pod-window-registration", { blockers, cap: 2 });
  blockers.push("window-unbound:d");
  deepEqual(capped.blockers, ["window-unbound:a", "window-unbound:b"]);
  deepEqual(nextAt("pod-window-registration", { blockers }).blockers, blockers);

  deepEqual(blockedNext(["x", "y"]), {
    frontier: null,
    owner: "controller",
    suggestedTool: null,
    blockers: ["x", "y"],
  });
  deepEqual(blockedNext(["x", "y", "z"], "user", 1), {
    frontier: null,
    owner: "user",
    suggestedTool: null,
    blockers: ["x"],
  });
  deepEqual(suggestNext("wakeflow_inspect_board"), {
    frontier: null,
    owner: "none",
    suggestedTool: "wakeflow_inspect_board",
    blockers: [],
  });
  deepEqual(NO_NEXT, { frontier: null, owner: "none", suggestedTool: null, blockers: [] });
  equal(Object.isFrozen(NO_NEXT), true);
});

test("next 带上后续调用要用的标识（ADR-0029 决定 6）：Demand 路由给出 demandId 与流修订，目标前沿加上目标与投递；终态与非 Demand 路由没有", () => {
  const route = {
    demandId: "demand_11111111-1111-4111-8111-111111111111",
    observedEventStream: { streamRevision: 7 },
    blockers: [],
  };
  deepEqual(
    deriveNextProjection({
      ...route,
      disposition: "work-available",
      frontiers: [
        {
          kind: "implementation-host-effect-rearm",
          target: { targetTaskId: "target-task_22222222-2222-4222-8222-222222222222" },
          deliveryId: "target-delivery_33333333-3333-4333-8333-333333333333",
        },
      ],
    }).subject,
    {
      demandId: route.demandId,
      streamRevision: 7,
      targetTaskId: "target-task_22222222-2222-4222-8222-222222222222",
      deliveryId: "target-delivery_33333333-3333-4333-8333-333333333333",
    },
  );
  // Demand 级前沿只有 Demand 与流修订；阻塞与等待用户时标识仍在。
  for (const disposition of ["work-available", "blocked", "awaiting-decision"]) {
    deepEqual(
      deriveNextProjection({
        ...route,
        disposition,
        frontiers: [{ kind: "demand-completion-preflight" }],
      }).subject,
      { demandId: route.demandId, streamRevision: 7 },
      disposition,
    );
  }
  equal(
    "subject" in
      deriveNextProjection({
        ...route,
        disposition: "terminal",
        frontiers: [{ kind: "demand-completion-preflight" }],
      }),
    false,
  );
  equal(
    "subject" in
      deriveNextProjection({
        disposition: "work-available",
        frontiers: [{ kind: "pod-window-registration" }],
        blockers: [],
      }),
    false,
  );
});
