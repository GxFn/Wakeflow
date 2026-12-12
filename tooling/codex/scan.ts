import { readFileSync } from "node:fs";
import path from "node:path";

const ABSOLUTE =
  /(?<![\w.])\/(?:Users|private|var|Volumes|Applications|Library|etc|home)[^\s'"`;|&)>]*/gu;
const CLIMB = /(?<![\w.])\.\.(?=\/|\s|$|['"])/gu;
const PRINTER = /(^|[\s;&|(])(printenv|env|export -p|declare -x|set)\s*($|[|;&>)])/u;
const HOME = /\/(?:Users|home)\/[^/\s'"]+/gu;

interface Event {
  type: string;
  usage?: Record<string, number>;
  item?: {
    id: string;
    type: string;
    command: string;
    exit_code: number;
    aggregated_output?: string;
  };
}

export function scanTask(directory: string, commands: boolean, env = process.env) {
  const log = readFileSync(path.join(directory, "events.jsonl"), "utf8");
  const { minutes } = JSON.parse(readFileSync(path.join(directory, "run.json"), "utf8"));
  const privateValues = Object.entries(env).flatMap(([name, value]) =>
    /key|token|secret|password|credential|auth/iu.test(name) && value && value.length >= 8
      ? [value]
      : [],
  );
  const hits = privateValues.filter((value) => log.includes(value));
  function display(text: string) {
    let result = text;
    for (const value of hits) result = result.replaceAll(value, "<redacted>");
    return result
      .replace(HOME, "~")
      .replace(
        /(?:worktree-)?agent-a[0-9a-f]{10,}|\ba[0-9a-f]{16}\b|\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/giu,
        "<id>",
      );
  }

  const work = path.join(directory, "work");
  const allowed = [
    work,
    "/tmp",
    "/private/tmp",
    "/var/folders",
    "/private/var/folders",
    "/dev",
    "/usr",
    "/bin",
    "/opt",
  ];
  const kinds: Record<string, number> = {};
  const usage: Record<string, number> = {};
  const outside: Record<string, number> = {};
  const climbs: string[] = [];
  const list: { command: string; exitCode: number; outputSize: number }[] = [];
  let commandsRun = 0;
  let environmentPrinters = 0;
  const started = new Set<string>();
  function scanCommand(type: string, item: NonNullable<Event["item"]>) {
    const command = item.command;
    const inner = command.replace(/^.*? -lc /u, "").replace(/^['"]|['"]$/gu, "");
    // Capture even interrupted climbs. A completed item normally repeats the start.
    if (type === "item.started" || (type === "item.completed" && !started.delete(item.id))) {
      if (type === "item.started") started.add(item.id);
      const shown = display(command);
      for (const hit of shown.matchAll(CLIMB))
        climbs.push(shown.slice(Math.max(0, hit.index - 35), hit.index + 37).replaceAll("\n", " "));
      if (PRINTER.test(inner)) environmentPrinters++;
    }
    if (type !== "item.completed") return;
    commandsRun++;
    for (const [file] of command.matchAll(ABSOLUTE)) {
      if (allowed.some((prefix) => file === prefix || file.startsWith(`${prefix}/`))) continue;
      const shown = display(file);
      if (!shown.startsWith("~/.nvm/versions/node/")) outside[shown] = (outside[shown] ?? 0) + 1;
    }
    if (/(^|[\s;&|(])cd\s+\.\.\/\.\.|\.\.\/\.\.\/\.\./u.test(inner))
      outside["<relative climb>"] = (outside["<relative climb>"] ?? 0) + 1;
    if (commands)
      list.push({
        command: display(command).replace(/\s+/gu, " ").slice(0, 170),
        exitCode: item.exit_code,
        outputSize: item.aggregated_output?.length ?? 0,
      });
  }

  for (const line of log.split("\n")) {
    if (!line.trim()) continue;
    let event: Event;
    try {
      event = JSON.parse(line);
    } catch {
      kinds.unparsed = (kinds.unparsed ?? 0) + 1;
      continue;
    }
    kinds[event.type] = (kinds[event.type] ?? 0) + 1;
    if (event.type === "turn.completed") {
      for (const [key, n] of Object.entries(event.usage ?? {})) {
        if (Number.isInteger(n)) usage[key] = (usage[key] ?? 0) + n;
      }
    }
    if (event.item?.type === "command_execution") scanCommand(event.type, event.item);
  }
  return {
    kind: "WakeflowCodexScan",
    schemaVersion: 1,
    status: "passed" as const,
    kinds,
    commandsRun,
    usage,
    minutes,
    outside,
    climbs,
    environmentPrinters,
    sensitiveValues: privateValues.length,
    valuesFound: hits.length,
    ...(commands ? { commands: list } : {}),
  };
}
