import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import { throwIfAborted } from "../../foundation/node/abort-signal.js";
import {
  deriveWakeflowExternalInstructionAuthorities,
  WAKEFLOW_EXTERNAL_INSTRUCTION_FILE_MODE,
  type WakeflowExternalInstructionInspection,
  type WakeflowExternalInstructionInspectionRequest,
  wakeflowExternalInstructionInspectionOf,
  wakeflowExternalInstructionManagedBlockFileRequest,
  wakeflowExternalInstructionRequestModel,
} from "./wakeflow-external-instruction-inspection.js";
import {
  recomposeWakeflowManagedBlockFile,
  type WakeflowManagedBlockFileEffect,
} from "./wakeflow-managed-block-file.js";

/**
 * Wakeflow Workspace / Managed Integration：外部根托管块的 CAS owner。
 *
 * 本模块在调用方已经持有的维护事务内推导两份正文权威，然后把机械部分交给通用托管块
 * 文件 owner（§13.114 D1）：目标不存在时以 0644 原子创建只含托管块的文件，存在时以完整
 * StableFileSource 做 CAS 替换并保留所有者原有的权限位，提交后读回闭合。外部根不属于
 * Wakeflow 静态矩阵，所以这里没有宿主专属短锁与恢复 owner；并发写入由 CAS 拒绝
 * （`conflict`），未知暂存残留按 `recovery-required` 报告。
 */

export type WakeflowExternalInstructionRecompositionRequest = Omit<
  WakeflowExternalInstructionInspectionRequest,
  "signal"
>;

export interface WakeflowExternalInstructionRecompositionOptions {
  readonly signal?: AbortSignal;
}

export type WakeflowExternalInstructionRecompositionEffect = WakeflowManagedBlockFileEffect;

export interface WakeflowExternalInstructionRecompositionReceipt {
  readonly disposition: "current" | "created" | "replaced";
  readonly effect: Readonly<WakeflowExternalInstructionRecompositionEffect> | null;
  readonly inspection: Readonly<WakeflowExternalInstructionInspection>;
}

/**
 * 在调用方持有的维护事务内重推导并幂等创建或 CAS 替换外部根里的 Wakeflow 托管块。请求、正文权威与
 * 通用托管块文件 owner 的失败原样穿出：执行它的维护步骤把任何模块失败当作这一步失败。
 */
export async function recomposeWakeflowExternalInstruction(
  root: RootedDirectory,
  requestValue: WakeflowExternalInstructionRecompositionRequest,
  { signal }: WakeflowExternalInstructionRecompositionOptions = {},
): Promise<Readonly<WakeflowExternalInstructionRecompositionReceipt>> {
  throwIfAborted(signal);
  const request = wakeflowExternalInstructionRequestModel(requestValue, signal);
  const authorities = deriveWakeflowExternalInstructionAuthorities(request);
  const receipt = await recomposeWakeflowManagedBlockFile(
    root,
    wakeflowExternalInstructionManagedBlockFileRequest(request, authorities, signal),
    { createMode: WAKEFLOW_EXTERNAL_INSTRUCTION_FILE_MODE },
  );
  return Object.freeze({
    disposition: receipt.disposition,
    effect: receipt.effect,
    inspection: wakeflowExternalInstructionInspectionOf(request, authorities, receipt.inspection),
  });
}
