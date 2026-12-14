#!/usr/bin/env node
// Wakeflow Tooling / Codegen: the generated head of the register, `docs/references/open-items.md`
// (1.4.12 batch D0). Usage: `npm run register:build` rewrites the block, `... check` only compares.
//
// Every entry line `- **<id>** [...]` carries exactly one marker right after its bracket (or after
// the id when there is none): `〔开放｜<去处>｜<层>〕`, `〔部分｜<去处>｜<层>〕`, `〔已关闭｜<依据>〕` or
// `〔宿主约束〕`. A 去处 is the current version with one of its batch words, a later version alone,
// `1.5.0 之后`, `等真实发生` or `搁置`. The block between the two comment lines is rendered from the
// markers alone: the counts, the open and partial entries grouped by 去处 in version order, and the
// layer share per version. `tests/tooling/codegen/open-items-register.test.ts` runs `checkRegister`
// and compares the block. Plain JavaScript like `tooling/build-lock.mjs`, so it needs no compile step.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const REGISTER_RELATIVE = "docs/references/open-items.md";
const START = "<!-- open-items:generated:start -->";
const END = "<!-- open-items:generated:end -->";
const VERSIONS = ["1.4.12", "1.4.13", "1.4.14", "1.5.0", "1.5.1"];
/** The batch words a slot of the current version names; one list per version, ruled with its plan. */
const BATCHES = {
  "1.4.12": ["D0", "T0a", "T0b", "N1", "N2", "R", "T0c", "E1", "E2", "E3", "W", "K30", "工具"],
  // The batch table of docs/reviews/2026-12-13-1.4.13-plan.md section 3, plus 讨论 for the one entry
  // that is a discussion beside the batches (D27). S1 and S2 became one batch S by the ruling of
  // 2026-12-14 (section 9 of that plan); no entry names the two old words any more.
  "1.4.13": ["V1", "V2", "N", "S", "J", "T", "W", "工具", "讨论"],
};
const AFTER = "1.5.0 之后";
const SLOTS = [...VERSIONS, AFTER, "等真实发生", "搁置"];
const LAYERS = ["核心", "执行组", "宿主会话层", "层外", "混合", "—"];
const ENTRY = /^- \*\*([A-Z]+)(\d+)(?: \/ [^*]+)?\*\*(?: \[([^\]]*)\])?(.*)$/;
const ENTRY_LIKE = /^\s*(?:[-*+]|\d+\.)\s*\*\*\s*[A-Za-z]+\s*\d/;
const MARKER = /^ 〔(?:(开放|部分)｜([^｜〕]+)｜([^｜〕]+)|(已关闭)｜([^｜〕]+)|(宿主约束))〕(.*)$/;
const ANY_MARKER = /〔(?:开放|部分|已关闭|宿主约束)[｜〕]/g;
const BASIS = /^(?:§13\.\d+|[0-9a-f]{7,40}|ADR-\d{4}|并入 [A-Z]+\d+)$/;

/** Splits the register into entries and the lines that look like entries but do not parse. */
function scan(text) {
  const entries = [];
  const strays = [];
  let section = "";
  let generated = false;
  for (const [index, line] of text.split("\n").entries()) {
    if (line === START || line === END) generated = line === START;
    if (generated) continue;
    if (line.startsWith("## ")) section = line.slice(3);
    const entry = ENTRY.exec(line);
    if (entry === null) {
      if (ENTRY_LIKE.test(line)) strays.push(index + 1);
      continue;
    }
    const [, prefix, number, bracket, rest] = entry;
    const marker = MARKER.exec(rest);
    entries.push({
      id: `${prefix}${number}`,
      prefix,
      number: Number(number),
      section,
      line: index + 1,
      markers: line.match(ANY_MARKER)?.length ?? 0,
      status: marker === null ? null : (marker[1] ?? marker[4] ?? marker[6]),
      slot: marker?.[2] ?? null,
      layer: marker?.[3] ?? null,
      basis: marker?.[5] ?? null,
      title: shortTitle(marker === null ? rest : marker[7], bracket ?? ""),
    });
  }
  return { entries, strays };
}

export function parseRegister(text) {
  return scan(text).entries;
}

/**
 * The entry's first clause without bold or parentheses, taken from the text before ①; an entry that
 * starts with ① takes its bracket after the first comma. A lead-in shorter than 8 takes the next clause.
 */
function shortTitle(rest, bracket) {
  let text = rest.split("①")[0].replaceAll("**", "").trim();
  for (let before = ""; before !== text; ) {
    before = text;
    text = text.replace(/（[^（）]*）/gu, "");
  }
  if (text.trim() === "") {
    const parts = bracket.split("，").filter((part) => !/^§13\.\d+$/u.test(part.trim()));
    text = (parts.length > 1 ? parts.slice(1) : parts).join("，");
  }
  const parts = text.split(/：|。|；| - |——|（/u);
  let title = [...parts[0]].length < 8 && parts.length > 1 ? `${parts[0]}：${parts[1]}` : parts[0];
  if ([...title].length > 36) title = `${[...title].slice(0, 36).join("")}…`;
  if ((title.match(/`/g)?.length ?? 0) % 2 === 1) title = title.replace("…", "`…");
  return title.trim().replaceAll("|", "\\|");
}

function slotRank(slot) {
  const exact = SLOTS.indexOf(slot);
  if (exact !== -1) return exact;
  const version = VERSIONS.indexOf(slot.split(" ")[0]);
  return version === -1 ? SLOTS.length : version;
}

function earlier(a, b) {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  const i = x.findIndex((n, k) => n !== y[k]);
  return i !== -1 && x[i] < y[i];
}

/** What is wrong with a 去处, or null. */
function slotProblem(slot, version) {
  if (slot === AFTER || slot === "等真实发生" || slot === "搁置") return null;
  const [head, ...rest] = slot.split(" ");
  const word = rest.join(" ");
  if (!/^\d+\.\d+\.\d+$/u.test(head)) return `slot ${slot} is not one of ${SLOTS.join(", ")}`;
  if (earlier(head, version)) return `slot ${slot} is earlier than the current version ${version}`;
  if (!VERSIONS.includes(head))
    return `slot ${slot} names a version outside ${VERSIONS.join(", ")}`;
  if (head !== version) {
    return word === ""
      ? null
      : `slot ${slot}: only the current version ${version} takes a batch word, and only 1.5.0 takes 之后`;
  }
  const batches = BATCHES[version] ?? [];
  return batches.includes(word)
    ? null
    : `slot ${slot}: the current version names one of its batches (${batches.join(" ")})`;
}

/** Every problem of the markers, ids and order, one line each; empty when the register is sound. */
export function checkRegister(text, version) {
  const { entries, strays } = scan(text);
  const problems = strays.map((line) => `line ${line}: looks like an entry but does not parse`);
  const ids = new Set(entries.map((e) => e.id));
  const seen = new Set();
  let previous = null;
  for (const e of entries) {
    const at = `${e.id} (line ${e.line})`;
    if (seen.has(e.id)) problems.push(`${at}: id defined twice`);
    seen.add(e.id);
    if (
      previous?.section === e.section &&
      previous.prefix === e.prefix &&
      e.number <= previous.number
    )
      problems.push(`${at}: out of order after ${previous.id} in section "${e.section}"`);
    previous = e;
    if (e.status === null || e.markers !== 1) {
      problems.push(`${at}: needs exactly one well-formed marker after its bracket (${e.markers})`);
      continue;
    }
    if (e.status === "已关闭" && !BASIS.test(e.basis))
      problems.push(`${at}: closed without a citation`);
    if (e.basis?.startsWith("并入 ") && !ids.has(e.basis.slice(3)))
      problems.push(`${at}: folded into ${e.basis.slice(3)}, which is not in the register`);
    if (e.slot === null) continue;
    const slot = slotProblem(e.slot, version);
    if (slot !== null) problems.push(`${at}: ${slot}`);
    if (!LAYERS.includes(e.layer))
      problems.push(`${at}: layer ${e.layer} is not one of ${LAYERS.join(" ")}`);
  }
  return problems;
}

const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function renderBlock(entries) {
  const count = (status) => entries.filter((e) => e.status === status).length;
  const open = entries
    .map((e, order) => ({ ...e, order, rank: slotRank(e.slot ?? "") }))
    .filter((e) => e.status === "开放" || e.status === "部分")
    .sort((a, b) => a.rank - b.rank || compare(a.slot, b.slot) || a.order - b.order);
  const rows = open.map((e) => `| ${e.slot} | ${e.id} | ${e.status} | ${e.layer} | ${e.title} |`);
  const share = [...new Set(open.map((e) => SLOTS[e.rank] ?? "其他"))].map((slot) => {
    const group = open.filter((e) => (SLOTS[e.rank] ?? "其他") === slot);
    const layered = group.filter((e) => e.layer !== "—").length;
    const cells = LAYERS.map((layer) => {
      const n = group.filter((e) => e.layer === layer).length;
      return layer === "—" || n === 0 ? `${n}` : `${n}（${Math.round((100 * n) / layered)}%）`;
    });
    return `| ${slot} | ${cells.join(" | ")} | ${group.length} |`;
  });
  return [
    START,
    "本块由 `npm run register:build` 按各条目的标记生成，不要手改；`tests/tooling/codegen/open-items-register.test.ts` 核对它与生成结果一致。",
    "",
    `按标记计数：开放 ${count("开放")}，部分 ${count("部分")}，已关闭 ${count("已关闭")}，宿主约束 ${count("宿主约束")}，共 ${entries.length} 条。`,
    "",
    "| 去处 | 条目 | 状态 | 层 | 标题 |",
    "| --- | --- | --- | --- | --- |",
    ...rows,
    "",
    "各去处的层级占比（开放与部分的条目数；百分比不计没有层的“—”）：",
    "",
    `| 去处 | ${LAYERS.join(" | ")} | 合计 |`,
    `| --- | ${LAYERS.map(() => "---:").join(" | ")} | ---: |`,
    ...share,
    END,
  ].join("\n");
}

/** The register with its generated block replaced by what the markers give now. */
export function renderRegister(text) {
  const start = text.indexOf(START);
  const end = text.indexOf(END);
  if (start === -1 || end < start)
    throw new Error(`${REGISTER_RELATIVE}: generated block not found`);
  return text.slice(0, start) + renderBlock(parseRegister(text)) + text.slice(end + END.length);
}

function main() {
  const [command, flag, repoRoot] = process.argv.slice(2);
  if ((command !== "build" && command !== "check") || flag !== "--repo-root" || !repoRoot) {
    process.stderr.write("usage: open-items-register <build|check> --repo-root <path>\n");
    process.exitCode = 2;
    return;
  }
  const file = path.join(repoRoot, REGISTER_RELATIVE);
  const text = readFileSync(file, "utf8");
  const version = JSON.parse(
    readFileSync(path.join(repoRoot, "assets/release/version.json"), "utf8"),
  ).version;
  const problems = checkRegister(text, version);
  const rendered = renderRegister(text);
  if (command === "build" && rendered !== text) writeFileSync(file, rendered);
  if (command === "check" && rendered !== text)
    problems.push("the generated block is stale: run npm run register:build");
  for (const problem of problems) process.stderr.write(`${problem}\n`);
  process.exitCode = problems.length === 0 ? 0 : 1;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href)
  main();
