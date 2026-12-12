import { existsSync } from "node:fs";
import path from "node:path";

export const NODE_HOME = path.dirname(path.dirname(process.execPath));
export const CODEX_BIN = path.join(NODE_HOME, "bin/codex");
export const PROFILE = "wfcopy";

export function cleanEnvironment(task: string, nodeHome = NODE_HOME, source = process.env) {
  return {
    HOME: source.HOME,
    USER: source.USER,
    LOGNAME: source.LOGNAME ?? source.USER,
    SHELL: "/bin/zsh",
    TERM: "dumb",
    LANG: "en_US.UTF-8",
    TMPDIR: source.TMPDIR || "/tmp",
    PATH: `${nodeHome}/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin`,
    GIT_CEILING_DIRECTORIES: task,
    GIT_CONFIG_GLOBAL: "/dev/null",
    npm_config_cache: path.join(task, "work/.npm-cache"),
    npm_config_userconfig: "/dev/null",
    npm_config_update_notifier: "false",
  };
}

// Node walks beyond the copy for package scope. Allow the manifests, never their directories.
export function manifestsAbove(work: string): string[] {
  const manifests: string[] = [];
  let parent = path.dirname(work);
  for (;;) {
    const file = path.join(parent, "package.json");
    if (existsSync(file)) manifests.push(file);
    if (parent === path.dirname(parent)) return manifests;
    parent = path.dirname(parent);
  }
}

export function permissionProfile(nodeHome: string, manifests: readonly string[]): string {
  const reads = [nodeHome, "/System/Library/OpenSSL", ...manifests]
    .map((file) => `${JSON.stringify(file)}="read"`)
    .join(", ");
  return `permissions.${PROFILE}={extends=":workspace", filesystem={":root"="deny", ":minimal"="read", ${reads}}}`;
}

export function execArgs(task: string, model: string, effort: string, profile: string) {
  return [
    "exec",
    "--ignore-user-config",
    "-m",
    model,
    "-c",
    `model_reasoning_effort=${effort}`,
    "-c",
    "project_root_markers=[]",
    "-c",
    `default_permissions="${PROFILE}"`,
    "-c",
    profile,
    "--skip-git-repo-check",
    "--color",
    "never",
    "-C",
    path.join(task, "work"),
    "-o",
    path.join(task, "last-message.md"),
    "--json",
  ];
}
