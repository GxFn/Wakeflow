import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import { parseWakeflowConfig } from "../../../src/configuration/wakeflow-config.js";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { computeSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { encodeUtf8 } from "../../../src/foundation/text/utf8.js";
import { claudeCodeWorkspaceHostResourceProfile } from "../../../src/hosts/claude-code/wakeflow-workspace-host-resource-profile.js";
import { codexWorkspaceHostResourceProfile } from "../../../src/hosts/codex/wakeflow-workspace-host-resource-profile.js";
import { createWakeflowExternalInstructionBodyAuthority } from "../../../src/workspace/managed-integration/wakeflow-external-instruction-body-authority.js";
import { createWakeflowGitignoreBodyAuthority } from "../../../src/workspace/managed-integration/wakeflow-gitignore-body-authority.js";
import {
  historicalWakeflowManagedTextBodies,
  historicalWakeflowManagedTextTargets,
  WAKEFLOW_EXTERNAL_INSTRUCTION_BODY_HISTORY,
  WAKEFLOW_GITIGNORE_BODY_HISTORY,
  WAKEFLOW_PROGRAM_INSTRUCTION_BODY_HISTORY,
  WAKEFLOW_SUPPORT_GITIGNORE_BODY_HISTORY,
  WAKEFLOW_SUPPORT_MEMORY_BODY_HISTORY,
  type WakeflowManagedTextHistoricalRender,
} from "../../../src/workspace/managed-integration/wakeflow-managed-text-history.js";
import { createWakeflowProgramInstructionBodyAuthority } from "../../../src/workspace/managed-integration/wakeflow-program-instruction-body-authority.js";
import { createWakeflowSupportGitignoreBodyAuthority } from "../../../src/workspace/managed-integration/wakeflow-support-gitignore-body-authority.js";
import { createWakeflowSupportMemoryAuthority } from "../../../src/workspace/support/wakeflow-support-memory-authority.js";
import { createMinimalWakeflowConfig } from "../../configuration/wakeflow-config.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import {
  createManagedBlockWakeflowConfig,
  EXTERNAL_DESIGN_SURFACE_TARGET,
  MANAGED_BLOCK_REPOSITORY_TARGET,
} from "./wakeflow-external-instruction.fixture.js";

useDisposableDurability();

/**
 * 级别 0（纯逻辑，目录缺省是 2）：只用夹具输入渲染与重算正文、比摘要，不读写文件。
 *
 * 托管正文的历史准入（open-items C5，§13.167）。
 *
 * 黄金摘要钉住五种托管正文的当前渲染在固定夹具下的 sha256：改任何一个渲染器这里就红。修法只有一种——
 * 把被替换的渲染登记进 `wakeflow-managed-text-history.ts` 对应组件的表（退役版本加一个用相同输入重算
 * 旧正文的函数），再把这里的摘要换成新渲染的。不登记旧渲染就改摘要，等于让每个已有工作区的 reconcile
 * 以 unknown-managed-body 阻塞。
 */

const PROFILES = Object.freeze([
  codexWorkspaceHostResourceProfile,
  claudeCodeWorkspaceHostResourceProfile,
]);
const DESIGN_SURFACE_ID = parseWakeflowDurableIdOfKind(
  "surface_33333333-3333-4333-8333-333333333333",
  "surface",
);
const TEST_SURFACE_ID = parseWakeflowDurableIdOfKind(
  "surface_44444444-4444-4444-8444-444444444444",
  "surface",
);
const LANGUAGES = ["en", "zh-Hans"] as const;

const PINNED_DIGESTS: Readonly<Record<string, string>> = Object.freeze({
  "program-instruction/en/codex":
    "sha256:f6e533caea4035ac53f0b7b70486e16060d1fd3d27439972be99e60bb7943581",
  "program-instruction/en/claude-code":
    "sha256:b0b4b3e450eb952838868d5fa4d933d1c96303715e65ae7e9b3eecff4dbd5dab",
  "program-instruction/zh-Hans/codex":
    "sha256:0dcb6333634942b9d360ad3587acb5b8d034da79b98bb474ad47f244d060f79b",
  "program-instruction/zh-Hans/claude-code":
    "sha256:54f7ffd6c0e0d73d08642d4982d34b0ee757b0eb83e7520c0d8728b6f7a66cb9",
  "external-instruction/repository/en/codex":
    "sha256:62b93a50b444e8b40c7bab24d6b4ea3eae7fb90d858f60a8157f3fcbb76129e7",
  "external-instruction/repository/en/claude-code":
    "sha256:01e617f4aa79abf4508a1e08b68f09f1fec69050ec6acbb702c3ea1c4264bb01",
  "external-instruction/repository/zh-Hans/codex":
    "sha256:91a414d6f4393497f01ab2dfe5f5826377c2ee872e9af3d0c968d300df2c7a54",
  "external-instruction/repository/zh-Hans/claude-code":
    "sha256:01e46801be21a76f5bb700edebff00e190111c69b22002d704ef8e32225f2dc1",
  "external-instruction/support-surface/en/codex":
    "sha256:c7c5e81455757c034d568b667a305a07743fc50f19cadab843f8f56c8e5f7136",
  "external-instruction/support-surface/en/claude-code":
    "sha256:293c57bd5c1538b6889e4a722e2e624b8c010c34aff3e1413a9d060b3668293e",
  "external-instruction/support-surface/zh-Hans/codex":
    "sha256:46f5440e25b022501ec79a1fadb413c3d4d1d39e5aebf312bc51ed34dd94cc99",
  "external-instruction/support-surface/zh-Hans/claude-code":
    "sha256:e17af637feef227a4b28240631b409379816131943007df4485b1ff31dbfd289",
  "support-memory/design/en/codex":
    "sha256:dfd9595ee35c04eff1d89b2a5e3370398715b1e4729b78abf7af7146d2a38ed3",
  "support-memory/design/en/claude-code":
    "sha256:3ee952026f2874971df61fedc50e323009883d74942142298cdaa3b9e46a8544",
  "support-memory/design/zh-Hans/codex":
    "sha256:34d8f269e0e3e7738b752550b597e3335e005fb0f9c4f610c4d9a0d3af53cc9e",
  "support-memory/design/zh-Hans/claude-code":
    "sha256:1ce29f2b7f3640f0023be9df49856fbc347a8d5aa689c8ceccf1cc23b00f5d66",
  "support-memory/test/en/codex":
    "sha256:cfdf75fec85819a96bb1774643851581acab5c377362d7e3c6583e006a739c6a",
  "support-memory/test/en/claude-code":
    "sha256:5408ef765c9ca2b0096a6943e04d50a6f509a0df05aad1a1d70018bf5203a5c7",
  "support-memory/test/zh-Hans/codex":
    "sha256:4654b8579cd27ff56aa9cda5d739c0ab43a3ff54ce143d2dc7e391655d2e2fa7",
  "support-memory/test/zh-Hans/claude-code":
    "sha256:de1e0191aea9365dd09bbe0dd4e2c91a1c764712a33ce8bc2ac398c40c3b7419",
  gitignore: "sha256:ebe394d50278f361c689d9c5a16a94cd1d0a74a1c060be8831e66a5533e9c908",
  "support-gitignore": "sha256:760b753ea63415fb9e286c097644f32682c0543f7178c03c27381577baf255e9",
});

/**
 * 1.4.12 的渲染在同一组夹具下的摘要（1.4.13 批 T 换掉之前钉在 PINNED_DIGESTS 里的值）。1.4.13 的历史项
 * 必须从当前输入重算出与它们逐字节相同的旧正文，已有工作区才会被准入并换成新的。
 */
const RETIRED_IN_1_4_13_DIGESTS: Readonly<Record<string, string>> = Object.freeze({
  "program-instruction/en/codex":
    "sha256:bf09492bee0e45ab07d14f41f363ca7e6f62ff8ac981b8c92acc68b15d77be3c",
  "program-instruction/en/claude-code":
    "sha256:59edc7220893c68dcf19f82e0768850402fa43482a4994a6d85549b3372ef406",
  "program-instruction/zh-Hans/codex":
    "sha256:ea0b53c39aed4323c673bc3426bb66f5938bb2428716e41d4a05d8481428de14",
  "program-instruction/zh-Hans/claude-code":
    "sha256:4e5f1cd263d0632c1f0a6718541856de6f1230972393b44c362c67ac38d592c5",
  "support-memory/design/en/codex":
    "sha256:65a413dad3a24c3817babadaae517ba7a53707b3a7013be9e2fffc9266fa82b0",
  "support-memory/design/en/claude-code":
    "sha256:dad3e3e08f141d34bb3884e6076b221c8212bf8b4980f2326a113ce621f7e8b7",
  "support-memory/design/zh-Hans/codex":
    "sha256:15f7cf35848c31c4d844256e2f841df8df925152e0494fc38da5e7820a4f7b9a",
  "support-memory/design/zh-Hans/claude-code":
    "sha256:f8b43937b21ad18c14e3d46a2b8e6ad203f2547dba1a3775585dc117c8b1148a",
  "support-memory/test/en/codex":
    "sha256:43d187eaf83d0b55ec5757b2c4af439debb7d5dcb96715770a3dca12a9ff2fe1",
  "support-memory/test/en/claude-code":
    "sha256:2c566fc91fc533fb7d9b0fcb3f33bb43ea606d88284b1a7b951a12cc6cf0b99d",
  "support-memory/test/zh-Hans/codex":
    "sha256:d153191f9c93ff2cc3a3d2e8c197f9784e83d7ff760d47754df210286a447428",
  "support-memory/test/zh-Hans/claude-code":
    "sha256:1257d13a11275e4af5226fc02b2221af54cd9301c365f7e33ad910295f87761b",
});

function digest(body: string): string {
  return computeSha256Digest(encodeUtf8(body, "$body"), "$body");
}

function minimalConfig(language: (typeof LANGUAGES)[number]) {
  const config = createMinimalWakeflowConfig();
  (config.presentation as Record<string, unknown>).language = language;
  return parseWakeflowConfig(config);
}

/** 当前渲染：每种托管正文按宿主画像（与语言）各算一份。 */
function currentRenders(): Readonly<Record<string, string>> {
  const renders: Record<string, string> = {};
  for (const language of LANGUAGES) {
    const minimal = minimalConfig(language);
    const managed = parseWakeflowConfig(createManagedBlockWakeflowConfig(language));
    for (const profile of PROFILES) {
      const key = `${language}/${profile.hostId}`;
      renders[`program-instruction/${key}`] = createWakeflowProgramInstructionBodyAuthority(
        minimal,
        profile,
      ).body;
      renders[`external-instruction/repository/${key}`] =
        createWakeflowExternalInstructionBodyAuthority(
          managed,
          profile,
          MANAGED_BLOCK_REPOSITORY_TARGET,
        ).body;
      renders[`external-instruction/support-surface/${key}`] =
        createWakeflowExternalInstructionBodyAuthority(
          managed,
          profile,
          EXTERNAL_DESIGN_SURFACE_TARGET,
        ).body;
      renders[`support-memory/design/${key}`] = createWakeflowSupportMemoryAuthority(
        minimal,
        profile,
        DESIGN_SURFACE_ID,
      ).body;
      renders[`support-memory/test/${key}`] = createWakeflowSupportMemoryAuthority(
        minimal,
        profile,
        TEST_SURFACE_ID,
      ).body;
    }
  }
  renders.gitignore = createWakeflowGitignoreBodyAuthority(PROFILES).body;
  const supportGitignore = createWakeflowSupportGitignoreBodyAuthority(PROFILES);
  if (supportGitignore === null)
    throw new Error("the support gitignore authority is expected for both hosts");
  renders["support-gitignore"] = supportGitignore.body;
  return Object.freeze(renders);
}

test("黄金摘要：五种托管正文的当前渲染与钉住的摘要逐项相同；改渲染器必须先登记旧渲染再换摘要（C5，§13.167）", () => {
  const actual = Object.fromEntries(
    Object.entries(currentRenders()).map(([key, body]) => [key, digest(body)]),
  );
  deepEqual(
    actual,
    PINNED_DIGESTS,
    `a managed-text render changed: register the previous render in wakeflow-managed-text-history.ts (retiredIn + render), then update PINNED_DIGESTS to:\n${JSON.stringify(actual, null, 2)}`,
  );
});

test("仓库 `.gitignore` 的 1.4.4 历史渲染重算出带四条根锁规则的旧正文，摘要与 1.4.3 钉住的相同（ADR-0033）", () => {
  const current = createWakeflowGitignoreBodyAuthority(PROFILES).body;
  const bodies = historicalWakeflowManagedTextBodies(
    WAKEFLOW_GITIGNORE_BODY_HISTORY,
    current,
    PROFILES,
  );
  deepEqual(bodies.map(digest), [
    "sha256:cf9f0c3223e9f7bec4fe13192859c7188d564ba3cbfde4dcdfa31527283773a0",
  ]);
  deepEqual(
    (bodies[0] ?? "").split("\n").filter((rule) => !current.split("\n").includes(rule)),
    [
      "/.wakeflow-config-authority.lock",
      "/.wakeflow-gitignore-recomposition.lock",
      "/.wakeflow-program-instruction-claude-code.lock",
      "/.wakeflow-program-instruction-codex.lock",
    ],
  );
});

test("历史表冻结且每张不超过 7 项，退役版本是 semver；没有登记历史的组件用夹具输入算历史正文得到空集", () => {
  const tables: readonly (readonly Pick<WakeflowManagedTextHistoricalRender<[]>, "retiredIn">[])[] =
    [
      WAKEFLOW_PROGRAM_INSTRUCTION_BODY_HISTORY,
      WAKEFLOW_EXTERNAL_INSTRUCTION_BODY_HISTORY,
      WAKEFLOW_GITIGNORE_BODY_HISTORY,
      WAKEFLOW_SUPPORT_GITIGNORE_BODY_HISTORY,
      WAKEFLOW_SUPPORT_MEMORY_BODY_HISTORY,
    ];
  // 转换层最多收 8 个 current 目标，其中一个是当前渲染。
  const historyMaximum = 7;
  for (const table of tables) {
    equal(Object.isFrozen(table), true);
    equal(table.length <= historyMaximum, true);
    for (const entry of table) {
      equal(
        /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/u.test(entry.retiredIn),
        true,
      );
    }
  }
  const managed = parseWakeflowConfig(createManagedBlockWakeflowConfig("en"));
  const external = createWakeflowExternalInstructionBodyAuthority(
    managed,
    codexWorkspaceHostResourceProfile,
    MANAGED_BLOCK_REPOSITORY_TARGET,
  );
  deepEqual(
    historicalWakeflowManagedTextBodies(
      WAKEFLOW_EXTERNAL_INSTRUCTION_BODY_HISTORY,
      external.body,
      managed,
      codexWorkspaceHostResourceProfile,
      MANAGED_BLOCK_REPOSITORY_TARGET,
    ),
    [],
  );
  const supportGitignore = createWakeflowSupportGitignoreBodyAuthority(PROFILES);
  deepEqual(
    historicalWakeflowManagedTextBodies(
      WAKEFLOW_SUPPORT_GITIGNORE_BODY_HISTORY,
      supportGitignore?.body ?? "",
      PROFILES,
    ),
    [],
  );
});

test("程序指令块与支撑面记忆的 1.4.13 历史渲染从当前输入重算出 1.4.12 的旧正文：摘要与当时钉住的相同，只差窗口标识那一行的补句（H57 ①）", () => {
  const actual: Record<string, string> = {};
  for (const language of LANGUAGES) {
    const minimal = minimalConfig(language);
    for (const profile of PROFILES) {
      const key = `${language}/${profile.hostId}`;
      const program = createWakeflowProgramInstructionBodyAuthority(minimal, profile);
      const programTargets = historicalWakeflowManagedTextTargets(
        WAKEFLOW_PROGRAM_INSTRUCTION_BODY_HISTORY,
        program.envelopeTarget,
        minimal,
        profile,
      );
      equal(programTargets.length, 1, `program-instruction/${key}`);
      equal(programTargets[0]?.component, program.envelopeTarget.component);
      equal(programTargets[0]?.owner, program.envelopeTarget.owner);
      actual[`program-instruction/${key}`] = digest(programTargets[0]?.body ?? "");
      for (const [role, surfaceId] of [
        ["design", DESIGN_SURFACE_ID],
        ["test", TEST_SURFACE_ID],
      ] as const) {
        const memory = createWakeflowSupportMemoryAuthority(minimal, profile, surfaceId);
        const bodies = historicalWakeflowManagedTextBodies(
          WAKEFLOW_SUPPORT_MEMORY_BODY_HISTORY,
          memory.body,
          minimal,
          profile,
          surfaceId,
          memory.body,
        );
        equal(bodies.length, 1, `support-memory/${role}/${key}`);
        const changed = memory.body
          .split("\n")
          .filter((line) => !(bodies[0] ?? "").split("\n").includes(line));
        equal(changed.length, 1, `support-memory/${role}/${key}`);
        equal(
          changed[0]?.includes(language === "en" ? "(primary pod only)" : "（只是主 pod 的）"),
          true,
        );
        actual[`support-memory/${role}/${key}`] = digest(bodies[0] ?? "");
      }
    }
  }
  deepEqual(actual, RETIRED_IN_1_4_13_DIGESTS);
});

test("历史正文重算：算不出的跳过、与当前渲染相同的与重复的去掉、保持表序，并套上当前目标的 component 与 owner", () => {
  const history: readonly WakeflowManagedTextHistoricalRender<readonly [prefix: string]>[] = [
    { retiredIn: "1.0.0", render: (prefix) => `${prefix} first\n` },
    { retiredIn: "1.0.1", render: () => null },
    {
      retiredIn: "1.0.2",
      render: () => {
        throw new TypeError("input shape changed");
      },
    },
    { retiredIn: "1.0.3", render: (prefix) => `${prefix} current\n` },
    { retiredIn: "1.0.4", render: (prefix) => `${prefix} first\n` },
    { retiredIn: "1.0.5", render: (prefix) => `${prefix} second\n` },
  ];
  deepEqual(historicalWakeflowManagedTextBodies(history, "# current\n", "#"), [
    "# first\n",
    "# second\n",
  ]);
  const targets = historicalWakeflowManagedTextTargets(
    history,
    { component: "wakeflow-test", owner: "wakeflow", body: "# current\n" },
    "#",
  );
  deepEqual(targets, [
    { component: "wakeflow-test", owner: "wakeflow", body: "# first\n" },
    { component: "wakeflow-test", owner: "wakeflow", body: "# second\n" },
  ]);
  equal(Object.isFrozen(targets), true);
  equal(
    targets.every((target) => Object.isFrozen(target)),
    true,
  );
});
