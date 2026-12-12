import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import type { PortableResourcePath } from "../../foundation/filesystem/portable-resource-path.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import {
  type EarlierBindingDelivery,
  earlierBindingPrepareNext,
} from "../../application/observation/window-delivery-facts.js";
import { NO_NEXT, nextAt, type NextProjection } from "../../kernel/next-projection.js";
import { publishWakeflowWindowRuntimeProjectionDocument } from "../../workspace/window-runtime/wakeflow-window-runtime-projection-document.js";

/**
 * Wakeflow Capabilities / Endpoint：窗口运行投影的写入与 `next` 派生。
 *
 * 投影是派生数据：登记、替换、退役都用当前权威重算一份文档并整体替换；
 * 文档由投影模块编译，落盘由 workspace 的投影文档 owner 完成（对账重建复用同一 owner），
 * 本模块只负责端点的回执形状与下一步。
 */

export interface ProjectionDocument {
  readonly resourceRef: PortableResourcePath;
  readonly document: string;
  readonly documentDigest: Sha256Digest;
  readonly projectionDigest: Sha256Digest;
}

export interface ProjectionReceipt {
  readonly resourceRef: PortableResourcePath;
  readonly projectionDigest: Sha256Digest;
  readonly documentDigest: Sha256Digest;
}

/** 让磁盘上的投影文档等于目标文档；已相等则不写。 */
export async function publishProjectionDocument(
  root: RootedDirectory,
  target: Readonly<ProjectionDocument>,
  signal: AbortSignal | undefined,
): Promise<Readonly<ProjectionReceipt>> {
  const receipt = await publishWakeflowWindowRuntimeProjectionDocument(root, target, signal);
  return Object.freeze({
    resourceRef: receipt.resourceRef,
    projectionDigest: receipt.projectionDigest,
    documentDigest: receipt.documentDigest,
  });
}

export interface EndpointNextInput {
  readonly registered: boolean;
  readonly claimHeld: boolean;
  /** 认领是 release-claim 会放行的孤儿：持有者不是活动 Demand，或窗口当前绑定不是它记下的那一代。 */
  readonly claimOrphan: boolean;
  /** 这一次 inspect 的判断以释放认领开头（`release-claim-and-launch`）；不判断的结果（登记的变更）为假。 */
  readonly judgmentReleasesClaim: boolean;
  /**
   * 判断是 `prepare-delivery` 时要重新准备的那个目标（1.4.12 E3c，H40）：它的 Demand、当前流修订与工作类型；别的
   * 判断与登记的变更为 null。
   */
  readonly prepare?: Readonly<EarlierBindingDelivery> | null;
  /** 本宿主下仍未登记的其他窗口。 */
  readonly unregisteredWindowIds: readonly string[];
}

/**
 * 端点切片对 `next` 的贡献：先登记本窗口，再恢复工作声明，再重新准备，最后登记 pod 内其余窗口。声明恢复只在判断
 * 的动作以释放认领开头、或认领是会被放行的孤儿时点名；重新准备只在判断是 `prepare-delivery` 时，是那个目标的准备
 * 前沿，带着准备要的标识（与 Demand 路由给的 `next` 同一种形状）；别的情形照判断给的步骤做（找回会话、回到原来的
 * 对话、请使用者……），不指向一个判断没有要的释放——释放一个还能找回来的会话的认领，会让已落地的投递再也导入
 * 不了。开窗与登记都是 Controller（首跑时是引导会话）自己用宿主手段做的步骤，owner 与 status 的
 * `pod-window-registration` 一致（现场 L22：同一局面下这里报 user、status 报 controller）。
 */
export function deriveEndpointNext(input: Readonly<EndpointNextInput>): Readonly<NextProjection> {
  if (!input.registered) return nextAt("window-registration");
  if (input.claimHeld && (input.claimOrphan || input.judgmentReleasesClaim)) {
    return nextAt("work-claim-recovery");
  }
  if (input.prepare != null) return earlierBindingPrepareNext(input.prepare);
  if (input.unregisteredWindowIds.length > 0) {
    return nextAt("window-registration", { blockers: input.unregisteredWindowIds, cap: 32 });
  }
  return NO_NEXT;
}
