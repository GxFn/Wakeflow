import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseSync } from "@swc/core";

/**
 * Wakeflow Tooling / Codegen：业务拒绝 reason 的参考表（open-items G5）。
 *
 * 公共工具的拒绝由 `code` 与 `reason` 两个记号说明。`code` 是封闭的十个，技能文本按它讲了处理办法；
 * `reason` 有一百多个，散在各切片的 `fail(...)`、判定函数的 `reject(...)` 与映射表里，登记时其中 128 个没有
 * 出现在任何随制品发布的文字里——Agent 第一次遇到时只能猜。这里把它们从源码里扫出来，按 `code` 与切片列成
 * 一份参考，随 Controller 技能发布；`check` 进门，源码里多一个或少一个 reason，参考就必须重新生成。
 *
 * 扫描用 swc 解析 `src/` 的每个模块（批 6a；此前是一条文本正则，漏掉的原因不出声）。原因出现在两处：
 * - 失败调用：内核的 `fail`（含改名导入）、`new WakeflowError`，以及第一个参数声明为 `WakeflowErrorCode`
 *   的本地函数（`decide.ts` 的 `reject`）；第一个参数是码，第二个是原因。展开调用（`fail(...TABLE[k], …)`）
 *   不看，它的表由下一条看见。
 * - 表里的元组：两到三个元素、第一个是错误码字面量的数组（`[code, reason]`、`[code, reason, path]`）。
 * 原因是字符串字面量、两支都是字面量的条件表达式，或模板（插值写成 `<…>`）。按处理办法写的说明与个别
 * reason 的注记是这里手写的；注记点名的 reason 不在扫描结果里时生成失败，所以注记不会比代码活得久。
 *
 * 三道检查，对每个码的原因都做（参考只列九个拒绝码，但内核的原因文法对每个码都成立，`io-failure` 与
 * `invalid-request` 的原因也进公共信封）；任何一道不过，`refusals:build` 与 `refusals:check` 都失败并给出
 * 文件与行：
 * 1. `nonliteral`：原因不是字面量、也不是扫描写得出来的模板——从内层错误原样转来的（`error.reason`、
 *    `table[k]`、`reason ?? error.reason`、表里的 `null`），或模板里插的是内层失败的记号（插值的名字是
 *    `reason` 或 `issue`："标签加内层原因"，参考只能写成 `<reason>`）。码本身是变量时，与它同一行表里取出的
 *    裸名字原因（`const [code, reason] = TABLE[k]`）与同一个对象的 `x.code` / `x.reason` 转交不算。
 * 2. `grammar`：字面量原因、或模板的静态部分，有内核原因文法（`kernel/error.ts` 的 `REASON_PATTERN`：小写
 *    字母、数字与单个连字符，字母开头，至多 64 个字符）不收的字符——冒号、大写、下划线……这样的原因在
 *    构造错误时就抛出，调用方收到的是 `unexpected/unhandled`；此前参考把它当真的列出来。这一道不进允许表。
 * 3. `leading-interpolation`：模板以插值开头，参考写不出它（此前静默丢掉）。
 * 第 1、3 道的例外列在 `REASON_ALLOWLIST`，每条一句理由与拆掉它的登记项；键是文件与原因的源码（不含行号），
 * 次数必须与扫描完全相同，所以一条不再匹配任何调用点的登记也让生成失败。
 *
 * 不在这里的：维护与 pod 预览的 `blockerCodes`（它们是数据里的字符串，不是拒绝的 reason，各自在参考文档里
 * 讲；pod 预览的阻塞码里关闭步骤没有讲的几个，照印在 `POD_BLOCKER_NOTES`，1.4.12 批 E3d）；
 * `invalid-request` 的 reason（路径点名字段，`details.schema` 或 `causeReason` 说明错在哪）；
 * `io-failure` 与 `unexpected`（那是故障，不是拒绝）。这三类只受上面的检查，不进参考。
 */

export const REFUSAL_REFERENCE_OUTPUT =
  "assets/agent-text/skills/wakeflow-controller/references/refusals.md";
const SOURCE_ROOT = "src";
const KERNEL_ERROR_MODULE = "src/kernel/error.ts";

/** 封闭错误码表（`contracts/vocabulary/wakeflow-error-code.ts`，测试核对两份相同）。 */
export const WAKEFLOW_ERROR_CODE_VALUES = Object.freeze([
  "invalid-request",
  "capacity-exceeded",
  "privacy-violation",
  "output-boundary",
  "root-invalid",
  "not-found",
  "precondition-failed",
  "concurrency-conflict",
  "idempotency-mismatch",
  "io-failure",
  "recovery-required",
  "unexpected",
] as const);
const ERROR_CODES: ReadonlySet<string> = new Set(WAKEFLOW_ERROR_CODE_VALUES);

/** 内核的原因文法（`kernel/error.ts` 的 `REASON_PATTERN` 与 64 个字符的上限）。 */
const REASON_TOKEN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;
const REASON_MAXIMUM_LENGTH = 64;

export function isKernelReasonToken(reason: string): boolean {
  return reason.length <= REASON_MAXIMUM_LENGTH && REASON_TOKEN.test(reason);
}

/**
 * 第 1、3 道检查的例外。`reason` 是原因参数的源码（空白压成一个空格），`count` 缺省为 1，`why` 一句理由：
 * 长期保留的写"长期"，其余写拆掉它的登记项。L24（1.4.5 层次计划第 17 节）把"标签加内层原因"改成了固定原因、
 * 内层原因只进 `causeReason`，它名下的条目已经删掉；一条不再匹配任何调用点的登记让生成以 `allowlist-stale`
 * 失败。
 */
interface AllowedReason {
  readonly file: string;
  readonly reason: string;
  readonly count?: number;
  readonly why: string;
}

const REASON_ALLOWLIST: readonly AllowedReason[] = Object.freeze([
  // ---- 长期保留 ----
  {
    file: "src/kernel/error.ts",
    reason: 'first.split(":")[0] ?? first',
    why: "长期：failWithBlockers 以第一个预览阻塞码为原因；阻塞码在各自工具的参考文档里讲，不进这份参考",
  },
  {
    file: "src/kernel/error.ts",
    reason:
      'reason.length > 0 && reason.length <= REASON_MAXIMUM_LENGTH && REASON_PATTERN.test(reason) ? reason : "legacy"',
    why: "长期：translateLegacyError 是边界给没人翻译的模块错误兜底；每一次漏到这里都是在出处修的缺陷",
  },
  {
    file: "src/capabilities/endpoint/decide.ts",
    reason: "observation.locatorRefusal.reason",
    why: "长期：invalid-request 不进参考（path 点名字段）；定位子的原因由窗口传输端口按传输给出",
  },
  {
    file: "src/kernel/error.ts",
    reason: "label",
    count: 3,
    why: "长期：failIo 与 failLockUnavailable 以出口写下的固定标签为原因（L24），码是 io-failure 或 unexpected，不进这份参考；内层原因经 causeReason 公开",
  },
]);

/** 拒绝（不是故障）的九个 `code`，按参考里的顺序。 */
const REFUSAL_CODES = [
  "concurrency-conflict",
  "idempotency-mismatch",
  "precondition-failed",
  "root-invalid",
  "not-found",
  "capacity-exceeded",
  "recovery-required",
  "privacy-violation",
  "output-boundary",
] as const;
type RefusalCode = (typeof REFUSAL_CODES)[number];

const CODE_GUIDANCE: Readonly<Record<RefusalCode, readonly [string, string]>> = Object.freeze({
  "concurrency-conflict": [
    "something changed between your read and this call",
    "A revision, a claim, a binding or a lock is no longer what the request assumed. Do not resend the same call. Read again - `wakeflow_status` (with the Demand id), or the tool's own inspect or preview - take the new revision, digest or generation from that result, and decide whether the call is still wanted. `retryable: true` marks the transient ones (a writer or a lock was busy): after reading status once, the same call may be repeated.",
  ],
  "idempotency-mismatch": [
    "this idempotency key already belongs to a different request",
    "If you are retrying a call whose response was lost, resend the original request unchanged with the same key - it replays the stored outcome and writes nothing. If you rebuilt the request from memory and a field differs, do not repair it with a new key: a new key is a second write. Read the stored outcome first (status, or the tool's inspect) and use a new key only for an operation that is new.",
  ],
  "precondition-failed": [
    "the workspace state does not allow this now",
    "The reason names the condition; `path` names the request field or the state it concerns, and `details.blocker`, `details.blocker2`... carry every blocker of a refused preview. Resolve the condition with the tool that owns it, then preview or call again. A stale digest or snapshot means read again, not retry; a refusal about a claim or a window in use means wait or read status - never release a live claim and never edit state by hand to make a refusal pass.",
  ],
  "root-invalid": [
    "a directory Wakeflow must hold is not where or what it should be",
    "With `path` `$request.root` the workspace root you passed is not a canonical real directory - the reason says why (`root-not-found`, `root-symlink`, `root-type`, `root-alias`, `root-changed`; `root-scope` from a maintenance preview). Pass the workspace's canonical absolute path, not a symlink or a subdirectory. `demand-root` (the Demand's own directory) and `claim-layout` (the work-claim store) are not fixed by retrying or by hand: run `wakeflow_verify` and tell the user what it reports.",
  ],
  "not-found": [
    "the identifier names nothing here",
    "Take identifiers only from a previous result. Read `wakeflow_status` or the board again; an archived Demand is addressed through its archive receipt.",
  ],
  "capacity-exceeded": [
    "a bounded size or count is full",
    "Reduce what the request carries, or tell the user which bound was reached; do not split one record into several to get around it.",
  ],
  "recovery-required": [
    "an earlier write was interrupted",
    'Finish that operation\'s recovery before anything else. When `details.tool` is present it names the call that finishes it, even if you called a different tool: call it with `mode: recover` and the id the refusal gives (`operationId` = `details.operationId`; for `wakeflow_record_evidence`, `demandId` = `details.demandId`); `wakeflow_maintain_workspace` without an `operationId` means preview and apply `reconcile`. Then repeat the refused call or read status again - the next refusal or `next` names the step after. Without `details.tool`: for maintenance, `details.operationId` goes to maintenance recover and, without one, preview reconcile; a requirement publish or a Demand create that was cut short is finished by sending the same request again (once the package shows as claimed, by `mode: recover` with the id of that Demand instead); the other Demand tools and the evidence and pod tools take `mode: recover` themselves, with the operation the refusal names. See "Interrupted writes and cancellation" in `workspace-maintenance.md`.',
  ],
  "privacy-violation": [
    "the request carries a private value",
    "With `private-value` a request field holds this machine's home directory or the workspace root - an absolute local path; `path` names the field, never the value. Nothing ran and nothing was written or published. Write that field without the absolute path (a repository-relative path, or a name) and send the call again. A credential in a requirement draft is not this refusal: the publication preview reports it as a `privacy-violation:` blocker, and the draft is what you change.",
  ],
  "output-boundary": [
    "Wakeflow withheld a result it may not publish",
    "With `private-value` the result would have carried this machine's home directory or the workspace or ledger root; `path` points at that place in the result, never at the value. From a preview nothing was written or published: in a requirement publication preview the place is a section the summary shows, so replace the absolute path in that draft section with a repository-relative one and preview again (the same path in a section the summary does not show is recorded as written). From an apply or a recover the write may have landed: read status or the board before anything else. `public-request-bytes` means the request itself is over the boundary's size: send less. `result-schema` and `public-result-bytes` are Wakeflow's own bounds: tell the user the tool and the reason.",
  ],
});

/** 个别 reason 的注记：本能的处理办法是错的、或要点名下一步的那些。 */
const REASON_NOTES: Readonly<Record<string, string>> = Object.freeze({
  "request-digest":
    'the key was used with a different request body. Replay the original unchanged, or read the stored outcome; never "fix" it with a fresh key.',
  "stream-advanced":
    "the Demand's event stream moved while you worked. Read status with the Demand id and continue from what it names.",
  "review-unit-stale":
    "the review unit changed after your inspection (a parked or escalated decision recorded on it); a corrected result refuses the old id as `result-unknown`, a decided unit as `target-phase`: then inspect again; the decision must cite the current `reviewUnitDigest`. Recording evidence or another target moving does not cause this.",
  "fence-mismatch":
    "the report carries a claim digest that no recorded outcome of this delivery has: it was written for another delivery. The target imports with the digest from its own delivery prompt - never edit the digest to make it pass.",
  "window-claimed":
    "the window already works on another delivery. Wait for that result or read status; do not release its claim.",
  "binding-changed":
    "the window was replaced after this permit was issued, so its envelope can no longer be recorded against, re-armed or replayed. Unless its result was imported, prepare the target again with a new idempotency key: the replaced window gets a new envelope at once, without using up the re-arms, and the new prompt names the current binding. Only when the window was replaced other than by the steps an inspection gave (`release-claim-and-launch`, `withdraw-delivery-and-launch`) and its delivery landed or stayed indeterminate, ask the user first whether the earlier conversation is gone (it may still exist, for example archived), because after the new prepare it can no longer import its result.",
  "window-session-switched":
    "the session start and end records show the target window (`details.windowId`) running a conversation Wakeflow did not bind - someone resumed another one there - so a prompt sent now would land in that conversation and its landing could never be shown; when any of those records cannot be read nothing is refused. The next step is the user's (`details.nextOwner`); `details.route` is the route status gives such a window. Tell the user which window it is and that the choice of conversation is theirs (`references/windows-and-pods.md`), and prepare or re-arm again once they have answered and that window runs its bound conversation again. If they say the other conversation is over or the window was closed, inspect that window with a fresh observation and follow the judgment: a window that is gone is judged absent and its steps bring it back. Do not restart, resume or relaunch the window on your own to get past it.",
  "claim-held":
    "the window still holds a work claim, so its binding cannot be retired. Let the delivery finish or cancel the Demand first; never release a live claim to get past it.",
  "claim-active":
    "the claim still protects work, so it is not force-released. `details` says what was seen: `orphan`, `expired`, `sessionEnded`, `endedByClear`, and `presence` from your liveness observation. A claim older than two hours is kept while its window is observed alive, and a session ended by `/clear` leaves the window running - bring that session back instead. So does a session the user left with `/resume` while the conversation resumed in its place still runs: that window is theirs to decide (`window-session-switched`), and the end counts once that conversation ends. Under desktop sessions and Codex a session end alone never releases the claim, because it does not close the window; a window observed absent does, and so does a claim older than two hours whose window is not observed alive. An orphan claim is released on every transport. `presence: unknown` with a window you believe gone means the observation did not cover it (a list cut short, or one taken for another window): take it again for this window and inspect, whose steps release the claim when that is the action. Otherwise wait for the result; there is nothing to work around.",
  "pod-busy":
    "the pod already carries an active Demand, or an interrupted Demand publication still reserves it. One Demand per pod: complete, cancel or recover that one, or claim an unrelated package into another pod. A package that corrects the running Demand's requirement is claimed after that Demand is completed or cancelled, never beside it.",
  "pod-unknown":
    "the pod in `details.podId`, or after `pod-unknown:` in a preview's `blockers` or in `details.blocker`, is not in the configuration: it was closed, or never was one (check the `podId` you sent). With no pod named, the Demand's own pod could not be read: read `wakeflow_status` with its `demandId`, and without one, which lists an unfinished creation as a recovery. An active Demand is only left in a closed pod by a change made outside Wakeflow - tell the user. A Demand archived there cannot be continued, so a supplement to it is never attached: status names that package with the action `pod-unknown`, owned by the user. The way out is Design's: withdraw the supplement and publish its content as a package of its own, which a pod can then claim. Never edit the configuration to bring the pod back.",
  "worktree-occupied":
    "the checkout in the observation is still held by the receipt of another pod (`details.podId`). If status lists that pod in `pods`, it works there: give this window its own checkout, or close that pod first. Otherwise, a close of it was cut short after the pod left the configuration: call `wakeflow_pod` with `mode: recover` and `podId` = `details.podId`, which retires the leftover receipt, then register again. Never delete a receipt yourself.",
  "hook-evidence-missing":
    "no hook record proves the session named in the observation started in that window. Launch or resume the window with the host procedure, then register again - never register a handle the host did not report.",
  "lifecycle-journal-pending":
    "a complete, cancel or continue of this Demand was cut short. `details.tool` names which one - it may not be the tool you called; recover with it before anything else on this Demand.",
  "lifecycle-journal-unusable":
    "a complete, cancel or continue of this Demand was cut short and its step journal is damaged, belongs to another plan, or is missing, so it cannot be replayed. `details.tool` names the recover that finishes the operation from the workspace state instead - call it with `mode: recover` and `operationId` = `details.operationId`. A continue whose event had not been written is undone: the Demand is back in its archive and can be continued again. Afterwards tell the user the journal could not be used and what the result shows; never edit or delete the journal yourself.",
  "demand-archived":
    "this Demand is already archived as `details.outcome`, so it takes no more imports, decisions, deliveries or evidence, and nothing was written. A recovery that `wakeflow_status` names for it comes first. A `completed` Demand that is not research can be continued with `wakeflow_continue_demand`, and only when the user asks for more work on it; a `cancelled` one cannot - nothing is left to do on it. Tell the user, and do not retry.",
  "archive-outcome":
    "the recover you called finishes the other outcome: this Demand is already archived as `details.outcome`. Nothing is left to recover with this tool; read `wakeflow_status` with the Demand id instead of retrying.",
  "lifecycle-state-undecided":
    "the workspace state of this Demand does not say how its interrupted complete, cancel or continue ends (`details` names the Demand root, the latest archive, the package claim and the journal as observed), so Wakeflow changed nothing. This only follows a change made outside Wakeflow: stop work on this Demand and tell the user those facts; do not retry, and never edit Wakeflow's files.",
  "pod-lifecycle-residue":
    "the lifecycle directory holds a step journal of a Demand this workspace has neither an active root nor an archive of (`details.demandId`), or an entry that is not a journal; it reserves every pod. Preview `reconcile`: its `WakeflowLifecycleJournalResiduePlan` lists it - show the user the plan and apply it once they confirm. If the plan only counts the entry as `kept` (a directory, a link, or a stage file whose writer may still be running), or no such plan appears, Wakeflow does not remove it: tell the user.",
  "append-candidates-pending":
    "an event append on this Demand was cut short. Preview and apply `reconcile`, then repeat the call - it may then name a second step.",
  "evidence-publication-pending":
    "an evidence recording on this Demand was cut short. Call `wakeflow_record_evidence` with `mode: recover` and `demandId` = `details.demandId` (this tool's recover takes no `operationId`), then repeat the call.",
  "demand-publication":
    "the creation of this Demand was cut short. With `details.tool`, recover with `wakeflow_create_demand` and the Demand id. Without it the create tool itself refused (apply or `mode: recover`): a writer of that creation may still be running - wait, then send the same request again.",
  "creation-abandoned":
    "this unfinished creation could never claim its requirement package (`details.packageStatus`: withdrawn, or claimed by another Demand), so its recover removed the unclaimed Demand root and the pod is free. Nothing is left to recover: do not retry - create from a package that is pending.",
  "demand-authority":
    "the Demand's stored authority could not be loaded for this call, so it may be stopped on an interrupted write: read `wakeflow_status` with its `demandId` before retrying - a `demand-recovery` route there names the recover call.",
  "authority-reference-unknown":
    "the task package cites a ledger member that the Demand's requirement packages do not contain. Use the member references the inspection of the requirement returned.",
  "package-claim":
    "a requirement package this complete or cancel must settle is in a state the step cannot move (`details.status`), so nothing more was written. Only a change made outside Wakeflow does this: stop work on this Demand and tell the user the status; never edit the board by hand.",
  "public-result-bytes":
    "the call ran, but its result is larger than the public bound and was withheld, so a write may already be done. Read `wakeflow_status` (or the tool's inspect) before repeating anything, and tell the user which call it was.",
  capability:
    "the maintenance plan was previewed with another host's maintenance capability (for example in the other host's window). Preview again in this window and apply that plan.",
  "read-changed":
    "the file or directory at `path` kept changing while Wakeflow read it, even after reading it again (`causeReason` says how): another writer is active. It is retryable - read status once and repeat the call; never edit the file to make it hold still.",
  "observation-file":
    "the helper observation the request points at cannot be used: it is missing (`not-found`), or it is not the plain file the helper wrote, or it is too large (`precondition-failed`); `causeReason` says which. Run the helper step again and pass the observation file it prints unchanged - never write or edit the file yourself.",
  "demand-unavailable":
    "Wakeflow could not load this Demand, so status has no route for it; `causeReason` names what failed. It is not an interrupted write (status would name the recover): run `wakeflow_verify` and tell the user what it reports - do not edit the Demand's files.",
});

/** 几个原因共用的一条注记（批 6a 新列出的原因）；与上表一样，点名的原因不在扫描结果里时生成失败。 */
const REASON_GROUP_NOTES: readonly Readonly<{ reasons: readonly string[]; note: string }>[] =
  Object.freeze([
    {
      reasons: [
        "evidence-locator-invalid",
        "evidence-unknown",
        "evidence-member-missing",
        "evidence-digest-mismatch",
        "evidence-kind-mismatch",
        "evidence-unreadable",
      ],
      note: "the report cites evidence that does not resolve to a managed evidence record of this Demand; `path` points at the first such citation and `details.unresolvedCitations` counts them. Fix the locator in the report and import again - never edit a digest to make it match.",
    },
    {
      reasons: ["shared-preview", "contribution"],
      note: "the maintenance preview could not be put together: the host's profile, the recorded request or the host's own contribution does not fit (`causeReason` says which). Previewing again does not change it: run `wakeflow_verify` and tell the user what it reports.",
    },
  ]);

/**
 * `wakeflow_pod` 预览的阻塞码里，`windows-and-pods.md` 的关闭步骤没有讲的那几个（1.4.12 批 E3d，L11 G7）。被阻塞的
 * 预览不带下一步（前沿与工具都是 null），`demand-active`、`window-bound` 与 `worktree-present` 由关闭步骤讲。这些码
 * 不是拒绝的 reason，不进上面的扫描，也不与 `src/` 核对：一张照印的表，改了码的人一并改这里。
 */
const POD_BLOCKER_NOTES: readonly Readonly<{ codes: readonly string[]; note: string }>[] =
  Object.freeze([
    {
      codes: ["name-reserved:main", "name-taken"],
      note: "`main` is the primary pod's name, or a pod in the configuration already has this one. Ask the user for another name.",
    },
    {
      codes: ["name-mismatch"],
      note: "this idempotency key already created a pod under another name. A new pod takes a new key; the original name with that key only replays the creation.",
    },
    {
      codes: ["repository-unavailable"],
      note: "the configuration has no product repository, so the pod would have no checkout. Add one with `wakeflow_maintain_workspace` (`reconfigure`) first.",
    },
    {
      codes: ["pod-primary"],
      note: "the primary pod is never closed; only worktree pods are.",
    },
    {
      codes: [
        "branch-disposition-missing",
        "branch-disposition-duplicate",
        "branch-disposition-unknown",
      ],
      note: "the first close gives exactly one disposition for each repository the pod registered a checkout for, and names only configured repositories (the repository id follows the colon). Record `merged` only for a branch you saw merged; otherwise ask the user.",
    },
    {
      codes: ["worktree-checkout-unknown"],
      note: "Wakeflow could not read that repository's checkout path (permissions, a broken link), so it neither counts the checkout removed nor retires its receipt; status shows it `checkout-unknown` in `pods[].worktrees`, and the close waits for the user. Once they have made the path readable or removed it, preview the close again.",
    },
  ]);

export class RefusalReferenceCodegenError extends Error {
  override readonly name = "RefusalReferenceCodegenError";
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

function fail(code: string, message: string): never {
  throw new RefusalReferenceCodegenError(code, message);
}

function sourceFiles(directory: string, out: string[] = []): string[] {
  for (const name of readdirSync(directory).sort()) {
    const absolute = path.join(directory, name);
    if (statSync(absolute).isDirectory()) {
      if (name !== "generated" && name !== "assets") sourceFiles(absolute, out);
    } else if (name.endsWith(".ts")) out.push(absolute);
  }
  return out;
}

/** 一个源文件归到哪个切片：能力目录的名字，其余按层。 */
export function refusalSliceOf(relativeFile: string): string {
  const segments = relativeFile.split("/");
  if (segments[1] === "capabilities" && segments.length > 3) return segments[2] ?? "capabilities";
  return segments[1] ?? "src";
}

// ---- swc 语法树 ------------------------------------------------------------------------------

type AstNode = Readonly<Record<string, unknown>> & { readonly type: string };

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNode(value: unknown): value is AstNode {
  return isRecord(value) && typeof value.type === "string";
}

function nodeAt(value: unknown, key: string): AstNode | null {
  if (!isRecord(value)) return null;
  const inner = value[key];
  return isNode(inner) ? inner : null;
}

function listAt(value: unknown, key: string): readonly unknown[] {
  if (!isRecord(value)) return [];
  const inner = value[key];
  return Array.isArray(inner) ? inner : [];
}

function stringAt(value: unknown, key: string): string | null {
  if (!isRecord(value)) return null;
  const inner = value[key];
  return typeof inner === "string" ? inner : null;
}

/** 全部后代节点（含自身），不进 `span`。 */
function descendants(root: AstNode): AstNode[] {
  const found: AstNode[] = [];
  const pending: unknown[] = [root];
  while (pending.length > 0) {
    const value = pending.pop();
    if (Array.isArray(value)) {
      pending.push(...value);
      continue;
    }
    if (!isRecord(value)) continue;
    if (isNode(value)) found.push(value);
    for (const [key, inner] of Object.entries(value)) {
      if (key !== "span" && typeof inner === "object" && inner !== null) pending.push(inner);
    }
  }
  return found;
}

const TRANSPARENT_WRAPPERS = new Set([
  "ParenthesisExpression",
  "TsAsExpression",
  "TsSatisfiesExpression",
  "TsConstAssertion",
  "TsNonNullExpression",
  "TsTypeAssertion",
]);

function unwrap(node: AstNode): AstNode {
  let current = node;
  while (TRANSPARENT_WRAPPERS.has(current.type)) {
    const inner = nodeAt(current, "expression");
    if (inner === null) break;
    current = inner;
  }
  return current;
}

interface ParsedSource {
  readonly file: string;
  readonly ast: AstNode;
  readonly text: (node: AstNode) => string;
  readonly line: (node: AstNode) => number;
}

function spanOf(node: AstNode): Readonly<{ start: number; end: number }> {
  const span = node.span;
  return isRecord(span) && typeof span.start === "number" && typeof span.end === "number"
    ? { start: span.start, end: span.end }
    : { start: 0, end: 0 };
}

function parseSource(file: string, text: string): ParsedSource {
  // 句首放一个哨兵语句：swc 的位置在多次解析之间累加，哨兵的起点就是这个文件的第 0 个字节（与
  // `tests/tooling/architecture/` 的几道守卫同一个做法）。
  const source = `0;\n${text}`;
  let parsed: unknown;
  try {
    parsed = parseSync(source, { syntax: "typescript", target: "es2024" });
  } catch {
    fail("wakeflow-refusal-reference-parse", `${file} does not parse`);
  }
  if (!isNode(parsed)) fail("wakeflow-refusal-reference-parse", `${file} does not parse`);
  const sentinel = listAt(parsed, "body")[0];
  const base = isNode(sentinel) ? spanOf(sentinel).start : 0;
  const bytes = Buffer.from(source, "utf8");
  const newlines: number[] = [];
  for (let index = 0; index < bytes.length; index += 1)
    if (bytes[index] === 10) newlines.push(index);
  return {
    file,
    ast: parsed,
    text: (node) => {
      const { start, end } = spanOf(node);
      return bytes.subarray(start - base, end - base).toString("utf8");
    },
    // 哨兵占了第一行，所以"偏移之前有几个换行"正好是原文件里从 1 起数的行号。
    line: (node) => {
      const target = spanOf(node).start - base;
      let low = 0;
      let high = newlines.length;
      while (low < high) {
        const middle = (low + high) >> 1;
        if ((newlines[middle] ?? 0) < target) low = middle + 1;
        else high = middle;
      }
      return low;
    },
  };
}

// ---- 失败调用与表 ------------------------------------------------------------------------------

/** 一个参数（或箭头函数的形参）的类型注解是不是 `WakeflowErrorCode`。 */
function typedAsErrorCode(parameter: unknown): boolean {
  if (!isNode(parameter)) return false;
  const pattern =
    parameter.type === "Parameter"
      ? nodeAt(parameter, "pat")
      : parameter.type === "TsParameterProperty"
        ? nodeAt(parameter, "param")
        : parameter;
  const annotation = nodeAt(nodeAt(pattern, "typeAnnotation"), "typeAnnotation");
  return (
    annotation?.type === "TsTypeReference" &&
    stringAt(nodeAt(annotation, "typeName"), "value") === "WakeflowErrorCode"
  );
}

function identifierName(node: AstNode | null): string | null {
  return node?.type === "Identifier" ? stringAt(node, "value") : null;
}

function resolvesToKernelError(file: string, specifier: string): boolean {
  if (!specifier.startsWith(".")) return false;
  const resolved = path.posix.join(path.posix.dirname(file), specifier).replace(/\.js$/u, ".ts");
  return resolved === KERNEL_ERROR_MODULE;
}

/**
 * 这个模块里哪些名字是失败调用：内核 `fail` 的（改名）导入、内核 `WakeflowError` 的导入（只算 `new`），
 * 以及第一个参数声明为 `WakeflowErrorCode` 的函数与类（内核自己的 `fail` 与 `WakeflowError`、`reject`）。
 */
type FailureCallee = Readonly<{ name: string; form: "call" | "new" }>;

/** 从内核错误模块导入的 `fail` 与 `WakeflowError`（含改名），类型导入不算。 */
function importedFailureCallees(file: string, node: AstNode): readonly FailureCallee[] {
  if (node.typeOnly === true) return [];
  const specifier = stringAt(nodeAt(node, "source"), "value");
  if (specifier === null || !resolvesToKernelError(file, specifier)) return [];
  return listAt(node, "specifiers").flatMap((entry): FailureCallee[] => {
    if (!isNode(entry) || entry.type !== "ImportSpecifier" || entry.isTypeOnly === true) return [];
    const local = identifierName(nodeAt(entry, "local"));
    const imported = identifierName(nodeAt(entry, "imported")) ?? local;
    if (local === null) return [];
    if (imported === "fail") return [{ name: local, form: "call" }];
    return imported === "WakeflowError" ? [{ name: local, form: "new" }] : [];
  });
}

/** 本模块声明的、第一个参数是 `WakeflowErrorCode` 的函数（声明或赋给变量的函数表达式）与类。 */
function declaredFailureCallee(node: AstNode): FailureCallee | null {
  if (node.type === "FunctionDeclaration") {
    const name = identifierName(nodeAt(node, "identifier"));
    return name !== null && typedAsErrorCode(listAt(node, "params")[0])
      ? { name, form: "call" }
      : null;
  }
  if (node.type === "VariableDeclarator") {
    const name = identifierName(nodeAt(node, "id"));
    const init = nodeAt(node, "init");
    const functional =
      init?.type === "ArrowFunctionExpression" || init?.type === "FunctionExpression";
    return name !== null && functional && typedAsErrorCode(listAt(init, "params")[0])
      ? { name, form: "call" }
      : null;
  }
  if (node.type === "ClassDeclaration") {
    const name = identifierName(nodeAt(node, "identifier"));
    const initializer = listAt(node, "body").find(
      (member) => isNode(member) && member.type === "Constructor",
    );
    return name !== null && typedAsErrorCode(listAt(initializer, "params")[0])
      ? { name, form: "new" }
      : null;
  }
  return null;
}

function failureCallees(source: ParsedSource): Readonly<{
  calls: ReadonlySet<string>;
  constructors: ReadonlySet<string>;
}> {
  const calls = new Set<string>();
  const constructors = new Set<string>();
  for (const node of descendants(source.ast)) {
    const found =
      node.type === "ImportDeclaration"
        ? importedFailureCallees(source.file, node)
        : [declaredFailureCallee(node)].filter((entry) => entry !== null);
    for (const callee of found) (callee.form === "call" ? calls : constructors).add(callee.name);
  }
  return { calls, constructors };
}

/** 一处原因：失败调用的第二个实参，或表里元组的第二个元素。 */
interface ReasonSite {
  readonly line: number;
  /** 码的字面量；码不是字面量时为 null。 */
  readonly code: string | null;
  readonly codeNode: AstNode;
  readonly reason: AstNode;
}

function argumentExpression(argument: unknown): AstNode | null {
  if (!isRecord(argument) || argument.spread !== null) return null;
  const expression = nodeAt(argument, "expression");
  return expression === null ? null : unwrap(expression);
}

function errorCodeLiteral(node: AstNode): string | null {
  const value = node.type === "StringLiteral" ? stringAt(node, "value") : null;
  return value !== null && ERROR_CODES.has(value) ? value : null;
}

function reasonSites(source: ParsedSource): readonly ReasonSite[] {
  const { calls, constructors } = failureCallees(source);
  const sites: ReasonSite[] = [];
  for (const node of descendants(source.ast)) {
    let pair: readonly unknown[] | null = null;
    if (node.type === "CallExpression" || node.type === "NewExpression") {
      const callee = identifierName(nodeAt(node, "callee"));
      const family = node.type === "CallExpression" ? calls : constructors;
      if (callee !== null && family.has(callee)) pair = listAt(node, "arguments");
    } else if (node.type === "ArrayExpression") {
      const elements = listAt(node, "elements");
      const first =
        elements.length >= 2 && elements.length <= 3 ? argumentExpression(elements[0]) : null;
      if (first !== null && errorCodeLiteral(first) !== null) pair = elements;
    }
    if (pair === null) continue;
    const codeNode = argumentExpression(pair[0]);
    const reason = argumentExpression(pair[1]);
    if (codeNode === null || reason === null) continue;
    sites.push({ line: source.line(node), code: errorCodeLiteral(codeNode), codeNode, reason });
  }
  return sites;
}

// ---- 原因的形状与三道检查 ----------------------------------------------------------------------

type ReasonShape =
  | Readonly<{ kind: "values"; values: readonly string[] }>
  | Readonly<{
      kind: "template";
      display: string;
      quasis: readonly string[];
      leading: boolean;
      inner: boolean;
    }>
  | Readonly<{ kind: "accepted" }>
  | Readonly<{ kind: "opaque" }>;

/** 模板插值的占位名：表达式（去掉 `?? …`）末尾的标识符，`record-${error.reason}` 是 `record-<reason>`。 */
function placeholderName(expression: string): string {
  return /([A-Za-z]+)\s*$/u.exec(expression.replace(/\?\?.*$/u, "").trim())?.[1] ?? "value";
}

/** 内层失败的记号叫 `reason`（错误类）或 `issue`（观察的域）：插它的模板是"标签加内层原因"。 */
const INNER_TOKEN_NAMES = new Set(["reason", "issue"]);

function memberProperty(node: AstNode): string | null {
  return node.type === "MemberExpression" ? identifierName(nodeAt(node, "property")) : null;
}

function reasonShape(source: ParsedSource, site: ReasonSite, node: AstNode): ReasonShape {
  if (node.type === "StringLiteral")
    return { kind: "values", values: [stringAt(node, "value") ?? ""] };
  if (node.type === "ConditionalExpression") {
    const branches = [nodeAt(node, "consequent"), nodeAt(node, "alternate")].map((branch) =>
      branch === null ? ({ kind: "opaque" } as const) : reasonShape(source, site, unwrap(branch)),
    );
    const values = branches.flatMap((branch) => (branch.kind === "values" ? branch.values : []));
    return branches.every((branch) => branch.kind === "values")
      ? { kind: "values", values }
      : { kind: "opaque" };
  }
  if (node.type === "TemplateLiteral") {
    const quasis = listAt(node, "quasis").map((quasi) => stringAt(quasi, "raw") ?? "");
    const names = listAt(node, "expressions").map((expression) =>
      isNode(expression) ? placeholderName(source.text(expression)) : "value",
    );
    if (names.length === 0) return { kind: "values", values: [quasis.join("")] };
    return {
      kind: "template",
      display: quasis
        .map((quasi, index) => (index < names.length ? `${quasi}<${names[index]}>` : quasi))
        .join(""),
      quasis,
      leading: quasis[0] === "",
      inner: names.some((name) => INNER_TOKEN_NAMES.has(name)),
    };
  }
  if (site.code === null) {
    // 码是变量：与它同一行表里解构出来的裸名字，或同一个对象的 `x.code` 与 `x.reason`（转交一个已经判定的
    // 拒绝或错误，它们的原因在出处已经被扫到）。
    if (node.type === "Identifier") return { kind: "accepted" };
    const object = nodeAt(node, "object");
    const codeObject = nodeAt(site.codeNode, "object");
    if (
      memberProperty(node) === "reason" &&
      memberProperty(site.codeNode) === "code" &&
      object !== null &&
      codeObject !== null &&
      source.text(object) === source.text(codeObject)
    ) {
      return { kind: "accepted" };
    }
  }
  return { kind: "opaque" };
}

export type RefusalReasonCheck = "nonliteral" | "grammar" | "leading-interpolation";

export interface RefusalReasonViolation {
  readonly check: RefusalReasonCheck;
  readonly file: string;
  readonly line: number;
  /** 原因参数的源码，空白压成一个空格。 */
  readonly reason: string;
}

export interface ScannedRefusals {
  /** code -> slice -> 排好序的 reason。 */
  readonly byCode: ReadonlyMap<RefusalCode, ReadonlyMap<string, readonly string[]>>;
  readonly reasons: ReadonlySet<string>;
  /** 三道检查的全部违例（允许表在 `assertRefusalReasonsVisible` 里才用）。 */
  readonly violations: readonly RefusalReasonViolation[];
}

function isRefusalCode(code: string | null): code is RefusalCode {
  return code !== null && (REFUSAL_CODES as readonly string[]).includes(code);
}

/** 模板的静态部分能不能拼出一个合文法的原因：只有小写字母、数字与连字符，第一段以字母开头。 */
function templateStaticTextAdmitted(quasis: readonly string[], leading: boolean): boolean {
  return (
    quasis.every((quasi) => /^[a-z0-9-]*$/u.test(quasi)) &&
    (leading || /^[a-z]/u.test(quasis[0] ?? ""))
  );
}

/** 一处原因的结论：它违反的检查，与参考要列出的写法（文法不过的不列）。 */
function judgeReason(shape: ReasonShape): Readonly<{
  checks: readonly RefusalReasonCheck[];
  listed: readonly string[];
}> {
  if (shape.kind === "opaque") return { checks: ["nonliteral"], listed: [] };
  if (shape.kind === "accepted") return { checks: [], listed: [] };
  if (shape.kind === "values") {
    const admitted = shape.values.filter((value) => isKernelReasonToken(value));
    return {
      checks: admitted.length === shape.values.length ? [] : ["grammar"],
      listed: admitted,
    };
  }
  const admitted = templateStaticTextAdmitted(shape.quasis, shape.leading);
  const checks: RefusalReasonCheck[] = admitted ? [] : ["grammar"];
  if (shape.leading) checks.push("leading-interpolation");
  else if (shape.inner) checks.push("nonliteral");
  // 标签加内层原因的模板仍然列出（`evidence-lock-<reason>` 至少说出了是哪把锁），同时留在允许表上。
  return { checks, listed: admitted && !shape.leading ? [shape.display] : [] };
}

export function scanRefusalReasons(
  files: readonly Readonly<{ file: string; text: string }>[],
): Readonly<ScannedRefusals> {
  const byCode = new Map<RefusalCode, Map<string, Set<string>>>();
  const reasons = new Set<string>();
  const violations: RefusalReasonViolation[] = [];
  const list = (code: RefusalCode, file: string, reason: string): void => {
    const slices = byCode.get(code) ?? new Map<string, Set<string>>();
    byCode.set(code, slices);
    const slice = refusalSliceOf(file);
    const set = slices.get(slice) ?? new Set<string>();
    slices.set(slice, set);
    set.add(reason);
    reasons.add(reason);
  };
  for (const { file, text } of files) {
    const source = parseSource(file, text);
    for (const site of reasonSites(source)) {
      const reason = source.text(site.reason).replace(/\s+/gu, " ").trim();
      const { checks, listed } = judgeReason(reasonShape(source, site, site.reason));
      for (const check of checks) violations.push({ check, file, line: site.line, reason });
      const code = site.code;
      if (isRefusalCode(code)) for (const entry of listed) list(code, file, entry);
    }
  }
  return Object.freeze({
    byCode: new Map(
      REFUSAL_CODES.flatMap((code) => {
        const slices = byCode.get(code);
        if (slices === undefined) return [];
        return [
          [
            code,
            new Map(
              [...slices]
                .sort(([left], [right]) => left.localeCompare(right))
                .map(([slice, set]) => [slice, Object.freeze([...set].sort())]),
            ),
          ] as const,
        ];
      }),
    ),
    reasons,
    violations: Object.freeze(
      violations.sort(
        (left, right) => left.file.localeCompare(right.file) || left.line - right.line,
      ),
    ),
  });
}

const CHECK_GUIDANCE: Readonly<Record<RefusalReasonCheck, string>> = Object.freeze({
  nonliteral:
    "is not a literal the reference can list (it passes an inner reason through); write the reason as a literal or a table of [code, reason] tuples, or add it to REASON_ALLOWLIST with the register item that removes it",
  grammar:
    "breaks the kernel's reason grammar (lowercase letters, digits and single hyphens, starting with a letter, at most 64 characters): the error throws when it is built and the caller gets unexpected/unhandled",
  "leading-interpolation":
    "begins with an interpolation, so the reference cannot list it; spell the reasons as literals, or add it to REASON_ALLOWLIST with the register item that removes it",
});

/**
 * 三道检查的结论：语法违例一律失败；第 1、3 道的违例按文件与原因源码分组，每组要有一条次数相同的允许
 * 登记，每条登记也要恰好匹配一组。失败时列出全部违例与过期的登记，码取第一条的检查名。
 */
export function assertRefusalReasonsVisible(
  scanned: Readonly<ScannedRefusals>,
  allowlist: readonly AllowedReason[] = REASON_ALLOWLIST,
): void {
  const problems: Readonly<{ check: string; message: string }>[] = [];
  const groups = new Map<string, RefusalReasonViolation[]>();
  for (const violation of scanned.violations) {
    if (violation.check === "grammar") {
      problems.push({
        check: violation.check,
        message: `${violation.file}:${violation.line}: reason ${violation.reason} ${CHECK_GUIDANCE.grammar}`,
      });
      continue;
    }
    const key = `${violation.file}\u0000${violation.reason}`;
    groups.set(key, [...(groups.get(key) ?? []), violation]);
  }
  const allowed = new Map(allowlist.map((entry) => [`${entry.file}\u0000${entry.reason}`, entry]));
  for (const [key, group] of groups) {
    const entry = allowed.get(key);
    if (entry !== undefined && (entry.count ?? 1) === group.length) continue;
    for (const violation of group) {
      problems.push({
        check: violation.check,
        message: `${violation.file}:${violation.line}: reason ${violation.reason} ${CHECK_GUIDANCE[violation.check]}`,
      });
    }
  }
  for (const [key, entry] of allowed) {
    const matched = groups.get(key)?.length ?? 0;
    if (matched === (entry.count ?? 1)) continue;
    problems.push({
      check: "allowlist-stale",
      message: `REASON_ALLOWLIST entry ${entry.file} ${entry.reason} expects ${entry.count ?? 1} call site(s) and the scan finds ${matched}; correct or remove the entry`,
    });
  }
  const first = problems[0];
  if (first !== undefined) {
    fail(
      `wakeflow-refusal-reference-${first.check}`,
      problems.map((problem) => problem.message).join("\n"),
    );
  }
}

export function renderRefusalReference(scanned: Readonly<ScannedRefusals>): string {
  const noted = [
    ...Object.keys(REASON_NOTES),
    ...REASON_GROUP_NOTES.flatMap((group) => group.reasons),
  ];
  for (const reason of noted) {
    if (!scanned.reasons.has(reason)) {
      fail(
        "wakeflow-refusal-reference-note",
        `the note for ${reason} names a reason the source no longer raises; remove or rename the note`,
      );
    }
  }
  const lines: string[] = [
    "# Refusals by code and reason",
    "",
    "<!-- Generated from the source by `npm run refusals:build`. Do not edit: change the code or the generator's notes, then rebuild. -->",
    "",
    "A refusal is the tool telling you why it did nothing. Act on its `code` first; the",
    "`reason` narrows it and `path` names the field or the state concerned. `invalid-request`",
    "is not listed: its `path` names the field to fix, and `details.schema` (the request schema) or",
    "`causeReason` (a rule of the record) says what is wrong. `io-failure`",
    "and `unexpected` are failures, not refusals - the skill's rule for them applies. Preview",
    "`blockerCodes` are explained where their tool is (`workspace-maintenance.md`, `windows-and-pods.md`,",
    "`planning-and-delivery.md`, `review-and-completion.md`). A reason written `<like-this>` carries a value in that place.",
    "",
  ];
  for (const code of REFUSAL_CODES) {
    const [summary, guidance] = CODE_GUIDANCE[code];
    lines.push(`## \`${code}\` - ${summary}`, "", guidance, "");
    const slices = scanned.byCode.get(code);
    if (slices === undefined) continue;
    for (const [slice, reasons] of slices) {
      lines.push(`- **${slice}**: ${reasons.map((reason) => `\`${reason}\``).join(", ")}`);
    }
    lines.push("");
  }
  lines.push("## Reasons where the first instinct is wrong", "");
  for (const [reason, note] of Object.entries(REASON_NOTES)) {
    lines.push(`- \`${reason}\` - ${note}`);
  }
  for (const group of REASON_GROUP_NOTES) {
    lines.push(`- ${group.reasons.map((reason) => `\`${reason}\``).join(", ")} - ${group.note}`);
  }
  lines.push(
    "",
    "## Pod preview blockers",
    "",
    "A blocked `wakeflow_pod` preview lists these in `blockers`, some with a value after the colon. The close steps in",
    "`windows-and-pods.md` cover `demand-active`, `window-bound` and `worktree-present`; `pod-unknown` is noted above.",
    "",
  );
  for (const group of POD_BLOCKER_NOTES) {
    lines.push(`- ${group.codes.map((code) => `\`${code}\``).join(", ")} - ${group.note}`);
  }
  return `${lines.join("\n")}\n`;
}

function readSources(repoRoot: string): readonly Readonly<{ file: string; text: string }>[] {
  return sourceFiles(path.join(repoRoot, SOURCE_ROOT)).map((absolute) => ({
    file: path.relative(repoRoot, absolute).split(path.sep).join("/"),
    text: readFileSync(absolute, "utf8"),
  }));
}

export interface RefusalReferenceResult {
  readonly output: string;
  readonly reasons: number;
  readonly lines: number;
}

function generate(repoRoot: string): Readonly<{ text: string; result: RefusalReferenceResult }> {
  const scanned = scanRefusalReasons(readSources(repoRoot));
  assertRefusalReasonsVisible(scanned);
  const text = renderRefusalReference(scanned);
  return {
    text,
    result: Object.freeze({
      output: REFUSAL_REFERENCE_OUTPUT,
      reasons: scanned.reasons.size,
      lines: text.split("\n").length - 1,
    }),
  };
}

export function buildRefusalReference(repoRoot: string): Readonly<RefusalReferenceResult> {
  const { text, result } = generate(repoRoot);
  writeFileSync(path.join(repoRoot, REFUSAL_REFERENCE_OUTPUT), text);
  return result;
}

export function checkRefusalReference(repoRoot: string): Readonly<RefusalReferenceResult> {
  const { text, result } = generate(repoRoot);
  let committed: string;
  try {
    committed = readFileSync(path.join(repoRoot, REFUSAL_REFERENCE_OUTPUT), "utf8");
  } catch {
    fail(
      "wakeflow-refusal-reference-missing",
      `${REFUSAL_REFERENCE_OUTPUT} is missing; run npm run refusals:build`,
    );
  }
  if (committed !== text) {
    fail(
      "wakeflow-refusal-reference-drift",
      `${REFUSAL_REFERENCE_OUTPUT} does not match the reasons the source raises; run npm run refusals:build`,
    );
  }
  return result;
}

function main(): void {
  try {
    const [command, flag, repoRoot, ...rest] = process.argv.slice(2);
    if (
      (command !== "build" && command !== "check") ||
      flag !== "--repo-root" ||
      repoRoot === undefined ||
      rest.length > 0
    ) {
      fail(
        "wakeflow-refusal-reference-argv",
        "usage: refusal-reference <build|check> --repo-root <path>",
      );
    }
    const root = path.resolve(repoRoot);
    const result = command === "build" ? buildRefusalReference(root) : checkRefusalReference(root);
    console.log(JSON.stringify({ ok: true, ...result }, null, 2));
  } catch (error: unknown) {
    const known = error instanceof RefusalReferenceCodegenError;
    console.error(
      JSON.stringify(
        {
          ok: false,
          code: known ? error.code : "wakeflow-refusal-reference-unexpected",
          message: known ? error.message : "unexpected failure",
        },
        null,
        2,
      ),
    );
    process.exitCode = 1;
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
