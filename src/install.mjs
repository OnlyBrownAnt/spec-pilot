import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { activeChanges } from "./openspec.mjs";

const instruction =
  "\n<!-- spec-pilot:start -->\n正式变更遵循 spec-pilot Skill。讨论只读，实施前由用户明确授权指定的 OpenSpec 变更，交付前核对任务与验证结果。\n<!-- spec-pilot:end -->\n";
const ignore = "\n# Spec Pilot\n/.spec-pilot/local/\n";
const events = ["UserPromptSubmit", "PreToolUse", "Stop"];
const packageDir = "node_modules/spec-pilot";
const cli = "node_modules/.bin/spec-pilot";

function settings(before, agent, install) {
  const config = before === null ? {} : JSON.parse(before);
  const hooks = config.hooks ?? {};
  for (const obj of [config, hooks]) {
    if (!obj || typeof obj !== "object" || Array.isArray(obj))
      throw new Error("Hook 配置格式无效");
  }
  const cd =
    agent === "claude"
      ? 'cd "${CLAUDE_PROJECT_DIR:-.}"'
      : 'cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)"';
  for (const event of events) {
    const cmd = cd + " && " + cli + " hook " + agent + " " + event;
    const command =
      event === "PreToolUse"
        ? cmd + " || { echo 'Spec Pilot unavailable' >&2; exit 2; }"
        : cmd;
    const groups = (hooks[event] ?? []).flatMap((group) => {
      const keep = group.hooks.filter((h) => h.command !== command);
      if (keep.length === group.hooks.length) return [group];
      return keep.length ? [{ ...group, hooks: keep }] : [];
    });
    if (install) {
      const group = { hooks: [{ type: "command", command, timeout: 15 }] };
      if (event === "PreToolUse")
        group.matcher =
          agent === "claude"
            ? "^(Edit|MultiEdit|Write|NotebookEdit|Bash)$"
            : "^(apply_patch|Bash)$";
      groups.push(group);
    }
    if (groups.length) hooks[event] = groups;
    else delete hooks[event];
  }
  if (Object.keys(hooks).length) config.hooks = hooks;
  else delete config.hooks;
  if (!Object.keys(config).length) return null;
  return JSON.stringify(config, null, 2) + "\n";
}

function update(file, content) {
  if (content === null) {
    fs.unlinkSync(file);
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + "." + randomUUID();
  try {
    fs.writeFileSync(tmp, content, {
      flag: "wx",
      mode: fs.statSync(file, { throwIfNoEntry: false })?.mode ?? 0o644,
    });
    fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

export function configure(root, install, dryRun = false) {
  root = fs.realpathSync(root);
  if (install) {
    activeChanges(root);
    if (
      !fs.existsSync(path.join(root, packageDir, "package.json")) ||
      !fs.existsSync(path.join(root, cli))
    )
      throw new Error("请先在目标项目安装本地 spec-pilot 依赖");
  }
  const changes = [];
  function plan(rel, transform) {
    const file = path.join(root, rel);
    for (let p = file; p !== root; p = path.dirname(p)) {
      if (fs.lstatSync(p, { throwIfNoEntry: false })?.isSymbolicLink())
        throw new Error("拒绝修改符号链接 " + rel);
    }
    const before = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
    const after = transform(before);
    if (before !== after) changes.push({ rel, file, before, after });
  }
  function block(rel, part, marker) {
    plan(rel, (before) => {
      const text = before ?? "";
      if (text.includes(part)) return install ? before : text.replace(part, "") || null;
      if (!install) return before;
      if (text.includes(marker)) throw new Error("托管区块冲突 " + rel);
      return text + part;
    });
  }
  block("AGENTS.md", instruction, "<!-- spec-pilot:");
  block(".gitignore", ignore, "# Spec Pilot");
  const skill =
    "---\nname: spec-pilot\ndescription: 对需求、规划、实施和交付执行项目的 OpenSpec 工作约定。\n---\n\n读取仓库根目录下的 `" +
    packageDir +
    "/skills/spec-pilot/SKILL.md` 并遵循其中的要求。\n";
  for (const dir of [".agents", ".claude"]) {
    const rel = dir + "/skills/spec-pilot/SKILL.md";
    plan(rel, (before) => {
      if (before !== null && before !== skill) {
        if (install) throw new Error("保留已有 Skill，请检查 " + rel);
        return before;
      }
      return install ? skill : null;
    });
  }
  for (const [agent, rel] of [
    ["claude", ".claude/settings.json"],
    ["codex", ".codex/hooks.json"],
  ]) {
    plan(rel, (before) => {
      if (!install && !before?.includes(cli + " hook " + agent)) return before;
      return settings(before, agent, install);
    });
  }
  if (!install) {
    const sessions = ".spec-pilot/local";
    const dir = path.join(root, sessions);
    if (fs.existsSync(dir) && fs.realpathSync(dir) === dir) {
      for (const name of fs.readdirSync(dir)) {
        if (/^[0-9a-f]{64}\.json$/.test(name)) plan(sessions + "/" + name, () => null);
      }
    }
  }
  if (!dryRun) {
    const done = [];
    try {
      for (const change of changes) {
        update(change.file, change.after);
        done.push(change);
      }
    } catch (err) {
      for (const change of done.reverse()) update(change.file, change.before);
      throw err;
    }
    if (!install)
      for (const { file } of changes) {
        for (let dir = path.dirname(file); dir !== root; dir = path.dirname(dir)) {
          if (!fs.existsSync(dir) || fs.readdirSync(dir).length) break;
          fs.rmdirSync(dir);
        }
      }
  }
  return changes.map((c) => c.rel);
}
