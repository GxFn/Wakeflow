import { WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA } from "../../contracts/generated/foundation/portable-resource-path.generated.js";
import { WAKEFLOW_SHA256_DIGEST_SCHEMA } from "../../contracts/generated/foundation/sha256-digest.generated.js";
import { WAKEFLOW_UTC_INSTANT_SCHEMA } from "../../contracts/generated/foundation/utc-instant.generated.js";
import {
  type WakeflowDeliveryRearm as DeliveryRearmWire,
  WAKEFLOW_DELIVERY_REARM_SCHEMA,
} from "../../contracts/generated/governance/delivery/delivery-rearm.generated.js";
import { WAKEFLOW_LEDGER_AUTHORITY_MEMBER_REFERENCE_SCHEMA } from "../../contracts/generated/governance/ledger/ledger-authority-member-reference.generated.js";
import { WAKEFLOW_TASK_PACKAGE_SCHEMA } from "../../contracts/generated/governance/tasking/task-package.generated.js";
import {
  parseWakeflowDurableIdOfKind,
  type WakeflowDurableId,
} from "../../contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { parseSha256Digest, type Sha256Digest } from "../../foundation/crypto/sha256.js";
import { parseJsonValue } from "../../foundation/data/json-value.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import { createRuntimeJsonSchemaValidator } from "../../foundation/schema/runtime-json-schema.js";
import { parseUtcInstant, type UtcInstant } from "../../foundation/time/utc-instant.js";
import { MAXIMUM_WORK_CLAIM_GENERATION } from "./work-claims.js";
import type { DeliveryFence, DeliveryFenceReference } from "./delivery-envelope.js";

/**
 * Wakeflow Governance / Delivery：同一信封在 rejected-before-send 之后的新代际。
 *
 * rearm 不执行宿主效果、不改 prompt；它取得全新的工作声明与围栏，把投递放回
 * `delivery-prepared`。同一信封最多 `DELIVERY_REARM_LIMIT` 次（能力卡 6 Q4）。
 */

const REARM_KIND = "WakeflowDeliveryRearm" as const;
const REARM_SCHEMA_VERSION = 1 as const;

/** 同一信封允许的最多 rearm 次数；超过必须重新准备新信封。由内核的声明代际上限派生：代际 1 加三次 rearm。 */
export const DELIVERY_REARM_LIMIT = MAXIMUM_WORK_CLAIM_GENERATION - 1;

export interface DeliveryRearm {
  readonly kind: typeof REARM_KIND;
  readonly schemaVersion: typeof REARM_SCHEMA_VERSION;
  readonly deliveryId: WakeflowDurableId<"target-delivery">;
  readonly previousGeneration: number;
  readonly generation: number;
  readonly previousFence: Readonly<DeliveryFenceReference>;
  readonly rejectedOutcomeDigest: Sha256Digest;
  readonly fence: Readonly<DeliveryFence>;
  readonly rearmedAt: UtcInstant;
  readonly rearmDigest: Sha256Digest;
}

export type DeliveryRearmDraft = Omit<DeliveryRearm, "kind" | "schemaVersion" | "rearmDigest">;

export type DeliveryRearmErrorReason =
  | "json"
  | "schema"
  | "identifier"
  | "digest"
  | "time"
  | "relation";

class DeliveryRearmError extends ModuleError<DeliveryRearmErrorReason> {
  static override readonly code = "wakeflow-delivery-rearm";
}

const fail: Fail<DeliveryRearmErrorReason> = failWith(DeliveryRearmError);

const validateWire = createRuntimeJsonSchemaValidator<DeliveryRearmWire>(
  WAKEFLOW_DELIVERY_REARM_SCHEMA,
  [
    WAKEFLOW_LEDGER_AUTHORITY_MEMBER_REFERENCE_SCHEMA,
    WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA,
    WAKEFLOW_SHA256_DIGEST_SCHEMA,
    WAKEFLOW_TASK_PACKAGE_SCHEMA,
    WAKEFLOW_UTC_INSTANT_SCHEMA,
  ],
);

function id<Kind extends "target-delivery" | "work-claim">(
  value: unknown,
  kind: Kind,
  path: string,
): WakeflowDurableId<Kind> {
  return parseWakeflowDurableIdOfKind(value, kind, path);
}

function digest(value: unknown, path: string): Sha256Digest {
  return parseSha256Digest(value, path);
}

function rearmBasis(value: Omit<DeliveryRearm, "rearmDigest">): Omit<DeliveryRearm, "rearmDigest"> {
  return Object.freeze({
    kind: REARM_KIND,
    schemaVersion: REARM_SCHEMA_VERSION,
    deliveryId: value.deliveryId,
    previousGeneration: value.previousGeneration,
    generation: value.generation,
    previousFence: Object.freeze({
      claimId: value.previousFence.claimId,
      claimDigest: value.previousFence.claimDigest,
    }),
    rejectedOutcomeDigest: value.rejectedOutcomeDigest,
    fence: Object.freeze({
      claimId: value.fence.claimId,
      claimDigest: value.fence.claimDigest,
      expectedStreamRevision: value.fence.expectedStreamRevision,
    }),
    rearmedAt: value.rearmedAt,
  });
}

export function parseDeliveryRearm(value: unknown): Readonly<DeliveryRearm> {
  const validated = validateWire(parseJsonValue(value, "$rearm"));
  if (!validated.ok) fail("schema", validated.path);
  const wire = validated.value;
  const rearmedAt = parseUtcInstant(wire.rearmedAt, "$/rearmedAt");
  const basis = rearmBasis({
    kind: REARM_KIND,
    schemaVersion: REARM_SCHEMA_VERSION,
    deliveryId: id(wire.deliveryId, "target-delivery", "$/deliveryId"),
    previousGeneration: wire.previousGeneration,
    generation: wire.generation,
    previousFence: {
      claimId: id(wire.previousFence.claimId, "work-claim", "$/previousFence/claimId"),
      claimDigest: digest(wire.previousFence.claimDigest, "$/previousFence/claimDigest"),
    },
    rejectedOutcomeDigest: digest(wire.rejectedOutcomeDigest, "$/rejectedOutcomeDigest"),
    fence: {
      claimId: id(wire.fence.claimId, "work-claim", "$/fence/claimId"),
      claimDigest: digest(wire.fence.claimDigest, "$/fence/claimDigest"),
      expectedStreamRevision: wire.fence.expectedStreamRevision,
    },
    rearmedAt,
  });
  if (
    basis.generation !== basis.previousGeneration + 1 ||
    basis.generation > DELIVERY_REARM_LIMIT + 1
  ) {
    fail("relation", "$/generation");
  }
  if (basis.fence.claimId === basis.previousFence.claimId) fail("relation", "$/fence/claimId");
  const rearmDigest = digest(wire.rearmDigest, "$/rearmDigest");
  if (computeCanonicalJsonSha256Digest(basis) !== rearmDigest) fail("digest", "$/rearmDigest");
  return Object.freeze({ ...basis, rearmDigest });
}

export function createDeliveryRearm(draft: Readonly<DeliveryRearmDraft>): Readonly<DeliveryRearm> {
  const basis = rearmBasis({ ...draft, kind: REARM_KIND, schemaVersion: REARM_SCHEMA_VERSION });
  return parseDeliveryRearm({ ...basis, rearmDigest: computeCanonicalJsonSha256Digest(basis) });
}
