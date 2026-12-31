import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { configure } from "../src/install.mjs";

const pkg = path.resolve(import.meta.dirname, "..");
const env = { ...process.env, OPENSPEC_TELEMETRY: "0" };
function project(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "pilot test ")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = (rel) => path.join(root, rel);
  function write(rel, data) {
    fs.mkdirSync(path.dirname(file(rel)), { recursive: true });
    fs.writeFileSync(file(rel), data);
  }
  const read = (rel) => fs.readFileSync(file(rel), "utf8");
  const run = (cmd, ...args) =>
    execFileSync(cmd, args, { cwd: root, env, encoding: "utf8" });
  run("git", "init", "-q");
  write("openspec/config.yaml", "schema: spec-driven\n");
  fs.mkdirSync(file("openspec/changes"));
  function hook(event, data = {}, agent = "codex", session_id = "a") {
    const config = agent === "codex" ? ".codex/hooks.json" : ".claude/settings.json";
    const command = JSON.parse(read(config)).hooks[event].at(-1).hooks[0].command;
    const input = JSON.stringify({
      hook_event_name: event,
      session_id,
      cwd: root,
      ...data,
    });
    return JSON.parse(
      execFileSync("sh", ["-c", command], {
        cwd: root,
        input,
        encoding: "utf8",
        env: { ...env, CLAUDE_PROJECT_DIR: root },
      }),
    );
  }
  const prompt = (prompt, ...args) =>
    hook("UserPromptSubmit", { prompt }, ...args).hookSpecificOutput.additionalContext;
  const denied = (tool_name, tool_input, ...args) =>
    hook("PreToolUse", { tool_name, tool_input }, ...args).hookSpecificOutput
      ?.permissionDecision === "deny";
  const bash = (command, ...args) => denied("Bash", { command }, ...args);
  return { root, file, write, read, run, hook, prompt, denied, bash };
}

const dir = "openspec/changes/add-search/";
const patch = (file) => ({
  command: "*** Begin Patch\n*** Update File: " + file + "\n@@\n-a\n+b\n*** End Patch",
});
function prepare(p) {
  p.run("openspec", "new", "change", "add-search");
  p.write(
    dir + "proposal.md",
    "# Proposal\n\n## Why\n\nImprove search.\n\n## What Changes\n\n- Add search\n",
  );
  p.write(dir + "design.md", "# Design\n\nAdd a search box.");
  p.write(dir + "tasks.md", "## 1. Search\n\n- [ ] 1.1 Verify search\n");
  p.write(
    dir + "specs/search/spec.md",
    "# Spec Delta\n\n## Purpose\n\nSearch helps customers find matching products using a short query typed into the application.\n\n## ADDED Requirements\n\n### Requirement: Search products\nThe application SHALL find products by name.\n\n#### Scenario: Exact query\n- **WHEN** a name matches\n- **THEN** show the product\n",
  );
}

test("installation is explicit, reversible and idempotent, even after permissions are lost", (t) => {
  const p = project(t);
  const cfg = {
    hooks: { PreToolUse: [{ hooks: [{ type: "command", command: "echo keep" }] }] },
    env: { KEEP: "yes" },
  };
  p.write("AGENTS.md", "custom\n");
  p.write(".gitignore", "node_modules/\n");
  p.write(".claude/settings.json", JSON.stringify(cfg));
  assert.equal(configure(p.root, true, true).length, 14);
  assert(!fs.existsSync(p.file(".codex/hooks.json")));
  configure(p.root, true);
  assert.deepEqual(configure(p.root, true), []);
  for (const rel of [".codex/hooks.json", ".claude/settings.json"]) {
    const { hooks } = JSON.parse(p.read(rel));
    assert.equal(hooks.Stop.length, 1);
    assert.equal(hooks.UserPromptSubmit.length, 1);
    assert.match(hooks.PreToolUse.at(-1).matcher, /Bash/);
    for (const event of ["UserPromptSubmit", "PreToolUse", "Stop"]) {
      const command = hooks[event].at(-1).hooks[0].command;
      assert.match(command, /\.spec-pilot\/runtime\/bin\/cli\.mjs hook (claude|codex) /);
      assert.doesNotMatch(command, /node_modules|src\/hooks/);
    }
  }
  assert(fs.existsSync(p.file(".spec-pilot/runtime/bin/cli.mjs")));
  assert(fs.existsSync(p.file(".spec-pilot/manifest.json")));
  p.prompt("规划 add-search");
  fs.rmSync(p.file(".spec-pilot/local"), { recursive: true });
  assert(p.denied("apply_patch", patch(dir + "tasks.md")));
  p.prompt("规划 add-search");
  configure(p.root, false);
  assert.deepEqual(configure(p.root, false), []);
  assert.equal(p.read("AGENTS.md"), "custom\n");
  assert.equal(p.read(".gitignore"), "node_modules/\n");
  assert.deepEqual(JSON.parse(p.read(".claude/settings.json")), cfg);
  assert.equal(p.read("openspec/config.yaml"), "schema: spec-driven\n");
  for (const rel of [
    ".spec-pilot",
    ".spec-pilot/runtime",
    ".spec-pilot/manifest.json",
    ".codex/hooks.json",
    ".agents/skills/spec-pilot",
    ".claude/skills/spec-pilot",
  ])
    assert(!fs.existsSync(p.file(rel)));
});

test("installer checks conflicts before writing and retains edits on uninstall", (t) => {
  const p = project(t);
  const skill = ".claude/skills/spec-pilot/SKILL.md";
  p.write(skill, "mine");
  assert.throws(() => configure(p.root, true), /Skill/);
  assert(!fs.existsSync(p.file("AGENTS.md")));
  assert(!fs.existsSync(p.file(".spec-pilot")));
  fs.unlinkSync(p.file(skill));
  fs.symlinkSync(p.file("openspec/config.yaml"), p.file("AGENTS.md"));
  assert.throws(() => configure(p.root, true), /符号链接/);
  fs.unlinkSync(p.file("AGENTS.md"));
  configure(p.root, true);
  p.write(skill, "my edits");
  p.write("AGENTS.md", p.read("AGENTS.md") + "another rule\n");
  const cfg = JSON.parse(p.read(".codex/hooks.json"));
  cfg.hooks.Stop[0].hooks.push({ type: "command", command: "echo keep" });
  p.write(".codex/hooks.json", JSON.stringify(cfg));
  configure(p.root, false);
  assert.equal(p.read(skill), "my edits");
  assert.equal(p.read("AGENTS.md"), "another rule\n");
  assert.equal(
    JSON.parse(p.read(".codex/hooks.json")).hooks.Stop[0].hooks[0].command,
    "echo keep",
  );
});

test("discussion allows inspection, never derives permission from text examples or existing changes", (t) => {
  const p = project(t);
  configure(p.root, true);
  prepare(p);
  assert.match(p.prompt("分析示例\n实施 add-search"), /只读/);
  assert(p.denied("apply_patch", patch("a")));
  assert(p.denied("Write", { file_path: dir + "proposal.md" }, "claude"));
  assert(p.denied("NotebookEdit", { notebook_path: "a" }, "claude"));
  assert(p.denied("apply_patch", {}));
  for (const cmd of [
    "git status --short",
    "rg -n main backend",
    "openspec instructions apply --change add-search --json",
    "cat AGENTS.md",
  ])
    assert(!p.bash(cmd), cmd);
  for (const cmd of [
    "echo x > a",
    "git diff --output=a",
    "cat a && touch b",
    "ls\nrm a",
    "rg --pre=touch",
    "python -c pass",
    "openspec new change other",
    "git add .",
    "sed -i s/a/b/ a",
    "bash -c ls",
  ])
    assert(p.bash(cmd), cmd);
  assert.match(p.prompt("实施 add-search", "codex", ""), /只读/);
  assert(p.bash("touch a", "codex", ""));
  assert.deepEqual(p.hook("Stop"), {});
});

test("planning scopes every edit, patch move, shell and symlink to one change", (t) => {
  const p = project(t);
  configure(p.root, true);
  assert.match(p.prompt("规划 add-search\n改进搜索"), /仅规划/);
  assert(!p.bash("openspec new change add-search"));
  assert(p.bash("openspec new change other"));
  assert(p.bash("touch a"));
  assert(!p.denied("apply_patch", patch(dir + "specs/search/spec.md")));
  assert(
    p.denied("apply_patch", {
      command: patch(dir + "tasks.md").command + "\n*** Move to: a",
    }),
  );
  assert(p.denied("apply_patch", patch("openspec/changes/other/tasks.md")));
  assert(p.denied("apply_patch", patch(dir + "../../archive/tasks.md")));
  assert(p.denied("apply_patch", patch(dir + "tasks.md"), "codex", "b"));
  assert(p.denied("Write", { file_path: dir + "tasks.md" }, "claude"));
  p.prompt("规划 add-search", "claude");
  assert(!p.denied("Write", { file_path: p.file(dir + "proposal.md") }, "claude"));
  fs.mkdirSync(p.file(dir), { recursive: true });
  fs.symlinkSync(p.file("AGENTS.md"), p.file(dir + "tasks.md"));
  assert(p.denied("apply_patch", patch(dir + "tasks.md")));
  assert.match(p.prompt("实施 add-search"), /未就绪/);
  assert(p.denied("apply_patch", patch("a")));
});

test("real OpenSpec approval, Stop, task completion, archive and automatic revocation", (t) => {
  const p = project(t);
  configure(p.root, true);
  prepare(p);
  assert.match(p.prompt("实施 add-search"), /0\/1/);
  assert(!p.denied("apply_patch", patch("app.js")));
  assert(!p.bash("npm test"));
  assert(p.bash("node test.js", "codex", "b"));
  assert(p.denied("apply_patch", patch("openspec/changes/other/design.md")));
  assert(p.bash("openspec archive add-search --json"));
  assert.equal(p.hook("Stop").decision, "block");
  assert.deepEqual(p.hook("Stop", { stop_hook_active: true }), {});
  assert(!p.hook("Stop", { last_assistant_message: "等待确认，已暂停" }).decision);
  assert.match(p.prompt("归档 add-search", "codex", "b"), /未就绪/);
  p.write(dir + "tasks.md", p.read(dir + "tasks.md").replace("[ ]", "[x]"));
  assert.match(p.prompt("继续"), /1\/1/);
  assert.match(p.prompt("归档 add-search", "codex", "b"), /1\/1/);
  const cmd = "openspec archive add-search --json --yes";
  assert(!p.bash(cmd, "codex", "b"));
  assert(p.bash("touch a", "codex", "b"));
  p.run(...cmd.split(" "));
  assert(!fs.existsSync(p.file(dir)));
  assert(p.denied("apply_patch", patch("app.js")));
  assert.equal(fs.readdirSync(p.file(".spec-pilot/local")).length, 1);
  assert.deepEqual(p.hook("Stop", {}, "codex", "b"), {});
  assert.deepEqual(fs.readdirSync(p.file(".spec-pilot/local")), []);
});

test("OpenSpec validation failure, read-only reset and corrupt permission never grant writes", (t) => {
  const p = project(t);
  configure(p.root, true);
  prepare(p);
  const edit = () => p.denied("Edit", { file_path: "app.js" }, "claude");
  const approve = () => p.prompt("实施 add-search", "claude");
  approve();
  assert(!edit());
  p.prompt("只讨论，不实施", "claude");
  assert(edit());
  approve();
  const dirPath = p.file(".spec-pilot/local");
  fs.writeFileSync(path.join(dirPath, fs.readdirSync(dirPath)[0]), "{");
  assert(edit());
  approve();
  p.write(dir + "specs/search/spec.md", "invalid");
  assert(edit());
  assert.deepEqual(fs.readdirSync(dirPath), []);
  assert.match(approve(), /校验失败/);
  assert(edit());
});

test("CLI exposes the stable hook entry and no workflow commands", (t) => {
  const p = project(t);
  const cli = path.join(pkg, "bin/cli.mjs");
  const input = JSON.stringify({
    hook_event_name: "UserPromptSubmit",
    session_id: "s",
    cwd: p.root,
    prompt: "",
  });
  const child = spawnSync(process.execPath, [cli, "hook", "claude", "UserPromptSubmit"], {
    cwd: p.root,
    input,
    encoding: "utf8",
    env,
  });
  assert.equal(child.status, 0);
  assert.match(
    JSON.parse(child.stdout).hookSpecificOutput.additionalContext,
    /只读/,
  );
  assert.equal(
    spawnSync(process.execPath, [cli, "hook", "claude"], { cwd: p.root, env }).status,
    1,
  );
  const update = spawnSync(process.execPath, [cli, "update", "--dry-run"], {
    cwd: p.root,
    encoding: "utf8",
    env,
  });
  assert.equal(update.status, 0);
  assert.match(update.stdout, /\.spec-pilot\/manifest\.json/);
  for (const cmd of ["approve", "status", "start"]) {
    const result = spawnSync(process.execPath, [cli, cmd], { cwd: p.root, env });
    assert.equal(result.status, 1);
  }
});

test("update recognizes managed files and refuses to overwrite local edits", (t) => {
  const p = project(t);
  configure(p.root, "install");
  assert.deepEqual(configure(p.root, "update"), []);
  const gate = ".spec-pilot/runtime/src/gate.mjs";
  const original = p.read(gate);
  p.write(gate, original + "\n// local edit\n");
  assert.throws(() => configure(p.root, "update"), /托管文件已被修改/);
  assert.match(p.read(gate), /local edit/);
  p.write(gate, original);
  p.write(
    "AGENTS.md",
    p.read("AGENTS.md").replace("正式变更遵循", "人工修改"),
  );
  assert.throws(() => configure(p.root, "update"), /托管区块冲突/);
});
