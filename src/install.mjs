import fs from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { activeChanges } from "./openspec.mjs";

const packageRoot = path.resolve(import.meta.dirname, "..");
const runtimeRoot = ".spec-pilot/runtime";
const manifestRel = ".spec-pilot/manifest.json";
const cliEntry = runtimeRoot + "/bin/cli.mjs";
const instruction =
  "\n<!-- spec-pilot:start -->\n正式变更遵循 spec-pilot Skill。讨论只读，实施前由用户明确授权指定的 OpenSpec 变更，交付前核对任务与验证结果。\n<!-- spec-pilot:end -->\n";
const ignore =
  "\n# spec-pilot:start\n/.spec-pilot/local/\n# spec-pilot:end\n";
const events = ["UserPromptSubmit", "PreToolUse", "Stop"];
const hash = (content) => createHash("sha256").update(content).digest("hex");

function packageVersion() {
  const data = JSON.parse(
    fs.readFileSync(path.join(packageRoot, "package.json"), "utf8"),
  );
  if (typeof data.version !== "string" || !data.version)
    throw new Error("包版本无效");
  return data.version;
}

function collectFiles(relativeDir, out) {
  const full = path.join(packageRoot, relativeDir);
  if (!fs.existsSync(full)) return;
  for (const entry of fs
    .readdirSync(full, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))) {
    const rel = relativeDir + "/" + entry.name;
    if (entry.isDirectory()) collectFiles(rel, out);
    else if (entry.isFile()) out[rel] = fs.readFileSync(path.join(packageRoot, rel));
    else throw new Error("不支持的运行时文件 " + rel);
  }
}

function desiredRuntime() {
  const version = packageVersion();
  const files = {};
  for (const dir of ["bin", "src", "skills"]) collectFiles(dir, files);
  files["package.json"] = Buffer.from(
    JSON.stringify(
      {
        name: "spec-pilot-runtime",
        version,
        private: true,
        type: "module",
      },
      null,
      2,
    ) + "\n",
  );
  return Object.fromEntries(
    Object.keys(files)
      .sort()
      .map((key) => [key, files[key]]),
  );
}

function hookCommands(agent) {
  const cd =
    agent === "claude"
      ? 'cd "${CLAUDE_PROJECT_DIR:-.}"'
      : 'cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)"';
  const commands = {};
  for (const event of events) {
    const cmd = cd + " && node " + cliEntry + " hook " + agent + " " + event;
    commands[event] =
      event === "PreToolUse"
        ? cmd + " || { echo 'Spec Pilot unavailable' >&2; exit 2; }"
        : cmd;
  }
  return commands;
}

const skillContent = () =>
  "---\nname: spec-pilot\ndescription: 对需求、规划、实施和交付执行项目的 OpenSpec 工作约定。\n---\n\n读取仓库根目录下的 `" +
  runtimeRoot +
  "/skills/spec-pilot/SKILL.md` 并遵循其中的要求。\n";

function managedConfig() {
  return {
    agents: hash(instruction),
    gitignore: hash(ignore),
    skill: hash(skillContent()),
    hooks: {
      claude: hookCommands("claude"),
      codex: hookCommands("codex"),
    },
  };
}

function safePath(root, rel) {
  const file = path.resolve(root, rel);
  if (file !== root && !file.startsWith(root + path.sep))
    throw new Error("路径异常 " + rel);
  for (let current = file; current !== root; current = path.dirname(current)) {
    if (fs.lstatSync(current, { throwIfNoEntry: false })?.isSymbolicLink())
      throw new Error("拒绝修改符号链接 " + rel);
  }
  return { file, rel };
}

function readManifest(root) {
  const { file } = safePath(root, manifestRel);
  if (!fs.existsSync(file)) return null;
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    throw new Error("Manifest 格式无效");
  }
  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data) ||
    typeof data.version !== "string" ||
    !data.files ||
    typeof data.files !== "object" ||
    Array.isArray(data.files) ||
    !data.managed ||
    typeof data.managed !== "object" ||
    Array.isArray(data.managed)
  )
    throw new Error("Manifest 格式无效");
  for (const [rel, digest] of Object.entries(data.files)) {
    if (typeof rel !== "string" || typeof digest !== "string")
      throw new Error("Manifest 格式无效");
  }
  const managed = data.managed;
  if (
    typeof managed.agents !== "string" ||
    typeof managed.gitignore !== "string" ||
    typeof managed.skill !== "string" ||
    !managed.hooks ||
    typeof managed.hooks !== "object" ||
    Array.isArray(managed.hooks)
  )
    throw new Error("Manifest 格式无效");
  for (const agent of ["claude", "codex"]) {
    const hooks = managed.hooks[agent];
    if (!hooks || typeof hooks !== "object" || Array.isArray(hooks))
      throw new Error("Manifest 格式无效");
    for (const event of events) {
      if (typeof hooks[event] !== "string") throw new Error("Manifest 格式无效");
    }
  }
  return data;
}

function change(rel, file, before, after) {
  if (before === null && after === null) return null;
  if (before !== null && after !== null) {
    if (Buffer.isBuffer(before) || Buffer.isBuffer(after)) {
      if (Buffer.from(before).equals(Buffer.from(after))) return null;
    } else if (before === after) return null;
  }
  return { rel, file, before, after };
}

function planRuntime(root, oldManifest, files) {
  const changes = [];
  const oldFiles = oldManifest?.files ?? {};
  const desiredNames = new Set(Object.keys(files));
  for (const [rel, after] of Object.entries(files)) {
    const projectRel = runtimeRoot + "/" + rel;
    const { file } = safePath(root, projectRel);
    const before = fs.existsSync(file) ? fs.readFileSync(file) : null;
    const desiredHash = hash(after);
    if (before !== null) {
      const currentHash = hash(before);
      if (currentHash === desiredHash) continue;
      if (!oldFiles[rel] || currentHash !== oldFiles[rel])
        throw new Error("托管文件已被修改，无法更新：" + projectRel);
    }
    const item = change(projectRel, file, before, after);
    if (item) changes.push(item);
  }
  for (const [rel, oldHash] of Object.entries(oldFiles)) {
    if (desiredNames.has(rel)) continue;
    const projectRel = runtimeRoot + "/" + rel;
    const { file } = safePath(root, projectRel);
    if (!fs.existsSync(file)) continue;
    const before = fs.readFileSync(file);
    if (hash(before) !== oldHash)
      throw new Error("托管文件已被修改，无法更新：" + projectRel);
    changes.push({ rel: projectRel, file, before, after: null });
  }
  return changes;
}

function planSessions(root) {
  const changes = [];
  const sessions = ".spec-pilot/local";
  const dir = path.join(root, sessions);
  if (!fs.existsSync(dir) || fs.realpathSync(dir) !== dir) return changes;
  for (const name of fs.readdirSync(dir).sort()) {
    if (!/^[0-9a-f]{64}\.json$/.test(name)) continue;
    const rel = sessions + "/" + name;
    const { file } = safePath(root, rel);
    const before = fs.readFileSync(file);
    changes.push({ rel, file, before, after: null });
  }
  return changes;
}

function planRuntimeUninstall(root, manifest) {
  const changes = [];
  if (!manifest) {
    const runtimeDir = path.join(root, runtimeRoot);
    if (fs.existsSync(runtimeDir))
      throw new Error("缺少 Manifest，无法安全卸载运行时");
    return changes;
  }
  for (const [rel, oldHash] of Object.entries(manifest.files)) {
    const projectRel = runtimeRoot + "/" + rel;
    const { file } = safePath(root, projectRel);
    if (!fs.existsSync(file)) continue;
    const before = fs.readFileSync(file);
    if (hash(before) !== oldHash)
      throw new Error("托管文件已被修改，无法卸载：" + projectRel);
    changes.push({ rel: projectRel, file, before, after: null });
  }
  return changes;
}

function blockMatches(text, pattern) {
  return [...text.matchAll(pattern)].map((match) => ({
    text: match[0],
    index: match.index,
  }));
}

function reconcileBlock(
  root,
  rel,
  block,
  oldHash,
  install,
  pattern,
  startMarker,
  conflict,
) {
  const { file } = safePath(root, rel);
  const before = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  if (install) {
    if (before === null) return change(rel, file, null, block);
    const matches = blockMatches(before, pattern);
    if (matches.length > 1) throw new Error(conflict);
    if (matches.length === 1) {
      const current = matches[0];
      if (current.text === block || hash(current.text) === hash(block)) return null;
      if (!oldHash || hash(current.text) !== oldHash) throw new Error(conflict);
      return change(
        rel,
        file,
        before,
        before.slice(0, current.index) +
          block +
          before.slice(current.index + current.text.length),
      );
    }
    if (before.includes(startMarker)) throw new Error(conflict);
    return change(rel, file, before, before + block);
  }
  if (before === null) return null;
  const matches = blockMatches(before, pattern);
  if (matches.length !== 1) return null;
  const current = matches[0];
  if (current.text !== block && (!oldHash || hash(current.text) !== oldHash))
    return null;
  const after =
    before.slice(0, current.index) +
    before.slice(current.index + current.text.length);
  return change(rel, file, before, after || null);
}

function reconcileSkill(root, rel, oldHash, install) {
  const { file } = safePath(root, rel);
  const before = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  const desired = skillContent();
  if (install) {
    if (before === null) return change(rel, file, null, desired);
    if (before === desired) return null;
    if (!oldHash || hash(before) !== oldHash)
      throw new Error("保留已有 Skill，请检查 " + rel);
    return change(rel, file, before, desired);
  }
  if (before === null) return null;
  if (before !== desired && (!oldHash || hash(before) !== oldHash)) return null;
  return change(rel, file, before, null);
}

function validHookConfig(config, hooks) {
  for (const obj of [config, hooks]) {
    if (!obj || typeof obj !== "object" || Array.isArray(obj))
      throw new Error("Hook 配置格式无效");
  }
}

function reconcileHooks(root, rel, agent, oldCommands, install) {
  const { file } = safePath(root, rel);
  const before = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  if (!install && before === null) return null;
  const config = before === null ? {} : JSON.parse(before);
  const hooks = config.hooks ?? {};
  validHookConfig(config, hooks);
  const oldSet = new Set(Object.values(oldCommands ?? {}));
  const desired = hookCommands(agent);
  const desiredSet = new Set(Object.values(desired));
  const marker = cliEntry + " hook " + agent;
  for (const groups of Object.values(hooks)) {
    if (!Array.isArray(groups)) throw new Error("Hook 配置格式无效");
    for (const group of groups) {
      if (!group || typeof group !== "object" || !Array.isArray(group.hooks))
        throw new Error("Hook 配置格式无效");
      for (const hook of group.hooks) {
        const command = hook?.command;
        if (typeof command !== "string") continue;
        if (oldSet.has(command) || desiredSet.has(command)) continue;
        if (command.includes(marker)) throw new Error("Hook 配置冲突 " + rel);
      }
    }
  }
  const removeManaged = (target) => {
    for (const event of Object.keys(target)) {
      const groups = target[event];
      if (!Array.isArray(groups)) continue;
      const kept = [];
      for (const group of groups) {
        const remaining = group.hooks.filter(
          (hook) => !oldSet.has(hook?.command) && !desiredSet.has(hook?.command),
        );
        if (remaining.length === group.hooks.length) kept.push(group);
        else if (remaining.length) kept.push({ ...group, hooks: remaining });
      }
      if (kept.length) target[event] = kept;
      else delete target[event];
    }
  };
  if (install) {
    removeManaged(hooks);
    for (const event of events) {
      const group = {
        hooks: [{ type: "command", command: desired[event], timeout: 15 }],
      };
      if (event === "PreToolUse")
        group.matcher =
          agent === "claude"
            ? "^(Edit|MultiEdit|Write|NotebookEdit|Bash)$"
            : "^(apply_patch|Bash)$";
      (hooks[event] ??= []).push(group);
    }
  } else {
    removeManaged(hooks);
  }
  if (Object.keys(hooks).length) config.hooks = hooks;
  else delete config.hooks;
  const after = Object.keys(config).length
    ? JSON.stringify(config, null, 2) + "\n"
    : null;
  return change(rel, file, before, after);
}

function planManifest(root, content, install) {
  const { file } = safePath(root, manifestRel);
  const before = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  if (!install) {
    if (before === null) return null;
    return { rel: manifestRel, file, before, after: null };
  }
  return change(manifestRel, file, before, JSON.stringify(content, null, 2) + "\n");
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

export function configure(root, action, dryRun = false) {
  root = fs.realpathSync(root);
  const install =
    action === true || action === "install" || action === "update";
  const uninstall = action === false || action === "uninstall";
  if (!install && !uninstall) throw new Error("未知操作");
  if (install) activeChanges(root);
  const oldManifest = readManifest(root);
  const managed = managedConfig();
  const changes = [];
  if (install) {
    const files = desiredRuntime();
    changes.push(...planRuntime(root, oldManifest, files));
    changes.push(
      reconcileBlock(
        root,
        "AGENTS.md",
        instruction,
        oldManifest?.managed?.agents,
        true,
        /\r?\n?<!-- spec-pilot:start -->[\s\S]*?<!-- spec-pilot:end -->\r?\n?/g,
        "<!-- spec-pilot:start",
        "托管区块冲突 AGENTS.md",
      ),
    );
    changes.push(
      reconcileBlock(
        root,
        ".gitignore",
        ignore,
        oldManifest?.managed?.gitignore,
        true,
        /\r?\n?# spec-pilot:start[\s\S]*?# spec-pilot:end\r?\n?/g,
        "# spec-pilot:start",
        "托管区块冲突 .gitignore",
      ),
    );
    for (const rel of [
      ".agents/skills/spec-pilot/SKILL.md",
      ".claude/skills/spec-pilot/SKILL.md",
    ])
      changes.push(reconcileSkill(root, rel, oldManifest?.managed?.skill, true));
    for (const [agent, rel] of [
      ["claude", ".claude/settings.json"],
      ["codex", ".codex/hooks.json"],
    ])
      changes.push(
        reconcileHooks(
          root,
          rel,
          agent,
          oldManifest?.managed?.hooks?.[agent],
          true,
        ),
      );
    const manifest = {
      version: packageVersion(),
      files: Object.fromEntries(
        Object.keys(files)
          .sort()
          .map((rel) => [rel, hash(files[rel])]),
      ),
      managed,
    };
    changes.push(planManifest(root, manifest, true));
  } else {
    changes.push(...planRuntimeUninstall(root, oldManifest));
    changes.push(
      reconcileBlock(
        root,
        "AGENTS.md",
        instruction,
        oldManifest?.managed?.agents,
        false,
        /\r?\n?<!-- spec-pilot:start -->[\s\S]*?<!-- spec-pilot:end -->\r?\n?/g,
        "<!-- spec-pilot:start",
        "托管区块冲突 AGENTS.md",
      ),
    );
    changes.push(
      reconcileBlock(
        root,
        ".gitignore",
        ignore,
        oldManifest?.managed?.gitignore,
        false,
        /\r?\n?# spec-pilot:start[\s\S]*?# spec-pilot:end\r?\n?/g,
        "# spec-pilot:start",
        "托管区块冲突 .gitignore",
      ),
    );
    for (const rel of [
      ".agents/skills/spec-pilot/SKILL.md",
      ".claude/skills/spec-pilot/SKILL.md",
    ])
      changes.push(
        reconcileSkill(root, rel, oldManifest?.managed?.skill, false),
      );
    for (const [agent, rel] of [
      ["claude", ".claude/settings.json"],
      ["codex", ".codex/hooks.json"],
    ])
      changes.push(
        reconcileHooks(
          root,
          rel,
          agent,
          oldManifest?.managed?.hooks?.[agent],
          false,
        ),
      );
    changes.push(...planSessions(root));
    changes.push(planManifest(root, null, false));
  }
  const pending = changes.filter(Boolean);
  if (!dryRun) {
    const done = [];
    try {
      for (const item of pending) {
        update(item.file, item.after);
        done.push(item);
      }
    } catch (err) {
      for (const item of done.reverse()) update(item.file, item.before);
      throw err;
    }
    if (!install)
      for (const { file } of pending) {
        for (let dir = path.dirname(file); dir !== root; dir = path.dirname(dir)) {
          if (!fs.existsSync(dir) || fs.readdirSync(dir).length) break;
          fs.rmdirSync(dir);
        }
      }
  }
  return pending.map((item) => item.rel);
}
