import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import type { WakeflowManagedTextEnvelopeIdentity } from "../managed-integration/wakeflow-managed-text-envelope.js";

/**
 * Wakeflow Workspace / Maintenance：退出路径三个共享步的目标权威（ADR-0024）。
 *
 * 预览与执行各自从 Config 与 profile 重算同一摘要：`remove-managed-block` 的权威是"该文件里没有
 * 这个 component/owner 的托管块"，`retire-window-projections` 的权威是"这组窗口没有投影文件"，
 * `retire-config` 的权威是"带这个摘要的配置文件已改名为退役文件"。权威不含文件正文，所以执行时
 * 文件已被删或块已不在都算 current，而不是目标漂移。
 */

/** detach-workspace 的窗口投影退役步与宿主步共用的 targetKey。 */
export const WAKEFLOW_DETACH_WORKSPACE_TARGET_KEY = "workspace" as const;

export function wakeflowManagedBlockRemovalAuthorityDigest(
  identity: Readonly<WakeflowManagedTextEnvelopeIdentity>,
  instructionFileName: string,
): Sha256Digest {
  return computeCanonicalJsonSha256Digest({
    kind: "WakeflowManagedBlockRemovalAuthority",
    schemaVersion: 1,
    component: identity.component,
    owner: identity.owner,
    instructionFileName,
  });
}

export function wakeflowWindowProjectionRetirementAuthorityDigest(
  windowIds: readonly string[],
): Sha256Digest {
  return computeCanonicalJsonSha256Digest({
    kind: "WakeflowWindowProjectionRetirementAuthority",
    schemaVersion: 1,
    windowIds: [...windowIds].sort(),
  });
}

/**
 * 对账清掉残留登记文件的权威（1.4.11）："这组 `<hostId>/<windowId>` 的登记文件不在"；执行时盘面上的残留与它
 * 不同即计划过期。
 */
export function wakeflowStrayWindowBindingRetirementAuthorityDigest(
  entries: readonly string[],
): Sha256Digest {
  return computeCanonicalJsonSha256Digest({
    kind: "WakeflowStrayWindowBindingRetirementAuthority",
    schemaVersion: 1,
    entries: [...entries].sort(),
  });
}

export function wakeflowConfigRetirementAuthorityDigest(configDigest: Sha256Digest): Sha256Digest {
  return computeCanonicalJsonSha256Digest({
    kind: "WakeflowConfigAuthorityRetirementAuthority",
    schemaVersion: 1,
    configDigest,
  });
}
