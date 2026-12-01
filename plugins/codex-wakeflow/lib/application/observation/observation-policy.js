import { HOST_HOOK_RETENTION_MILLISECONDS } from "../../kernel/hook-observations.js";
import { MAXIMUM_WORK_CLAIM_GENERATION, WORK_CLAIM_RECOVERY_WINDOW_MILLISECONDS, } from "../../governance/delivery/work-claims.js";
import { DELIVERY_LANDING_SILENCE_MILLISECONDS } from "../../governance/delivery/delivery-outcome.js";
import { DELIVERY_REARM_LIMIT } from "../../governance/delivery/delivery-rearm.js";
import { DEMAND_REWORK_ESCALATION_THRESHOLD } from "../../governance/demand/event-sourcing/demand-event-sourcing-decider.js";
export const WAKEFLOW_OBSERVATION_POLICY = Object.freeze({
    deliveryLandingSilenceMilliseconds: DELIVERY_LANDING_SILENCE_MILLISECONDS,
    deliveryRearmLimit: DELIVERY_REARM_LIMIT,
    workClaimGenerationLimit: MAXIMUM_WORK_CLAIM_GENERATION,
    workClaimRecoveryWindowMilliseconds: WORK_CLAIM_RECOVERY_WINDOW_MILLISECONDS,
    // 回调复用投递的两个值（S5）：落地静默与声明代际上限，各只写在拥有它的模块一处；wire 上仍分开报。
    targetResultCallbackSilenceMilliseconds: DELIVERY_LANDING_SILENCE_MILLISECONDS,
    targetResultCallbackGenerationLimit: MAXIMUM_WORK_CLAIM_GENERATION,
    demandReworkEscalationThreshold: DEMAND_REWORK_ESCALATION_THRESHOLD,
    hostHookRetentionMilliseconds: HOST_HOOK_RETENTION_MILLISECONDS,
});
