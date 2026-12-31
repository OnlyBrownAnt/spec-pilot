import path from "node:path";
import fs from "node:fs";

// Deliberately small read-only subset. Unknown interpreters and compound commands
// cannot be classified reliably without running a shell.
function readOnly(command) {
  if (!/^[\p{L}\p{N}_.@%:,=+\/ \t-]+$/u.test(command)) return false;
  const [tool, ...args] = command.split(/[ \t]+/);
  if (
    [
      "pwd",
      "ls",
      "cat",
      "head",
      "tail",
      "wc",
      "stat",
      "grep",
      "which",
      "nl",
      "du",
    ].includes(tool)
  )
    return true;
  if (tool === "rg")
    return args.every((s) => !s.startsWith("--pre") && !s.startsWith("--hostname-bin"));
  if (tool === "git")
    return (
      /^(status|diff|log|show|ls-files|rev-parse|grep)$/.test(args[0]) &&
      args.every(
        (s) =>
          !s.startsWith("--") ||
          /^(--stat|--short|--branch|--oneline|--name-only|--cached|--staged|--no-color|--show-toplevel|--porcelain|--)$/.test(
            s,
          ),
      )
    );
  return (
    tool === "openspec" &&
    /^(list|show|status|instructions|validate|context|--version)$/.test(args[0]) &&
    args.every(
      (s) =>
        !s.startsWith("--") ||
        /^(--json|--change|--type|--specs|--changes|--strict|--all|--no-scenarios)$/.test(
          s,
        ),
    )
  );
}

function edits(tool, input) {
  if (tool === "apply_patch") {
    const patch = input.command ?? input.patch ?? input.input;
    if (typeof patch !== "string") return [];
    return [
      ...patch.matchAll(
        /^\*\*\* (?:Update File|Add File|Delete File|Move to): (.+)$/gm,
      ),
    ].map((m) => m[1].trim());
  }
  if (tool === "NotebookEdit") return [input.notebook_path];
  if (["Write", "Edit", "MultiEdit"].includes(tool)) return [input.file_path];
  return [];
}

function allowedTarget(root, cwd, target, gate) {
  if (typeof target !== "string" || !target.trim()) return false;
  const file = path.resolve(root, cwd, target);
  const rel = path.relative(root, file);
  if (
    !rel ||
    rel.startsWith("..") ||
    path.isAbsolute(rel) ||
    rel.startsWith(".spec-pilot/")
  )
    return false;
  for (let p = file; p !== root; p = path.dirname(p)) {
    if (fs.lstatSync(p, { throwIfNoEntry: false })?.isSymbolicLink()) return false;
  }
  const prefix = "openspec/changes/" + gate.change + "/";
  if (rel.startsWith(prefix)) {
    return /^(?:\.openspec\.yaml|(?:proposal|design|tasks)\.md|specs\/(?:[\w-]+\/)+spec\.md)$/.test(
      rel.slice(prefix.length),
    );
  }
  return gate.mode === "实施" && !rel.startsWith("openspec/changes/");
}

export function check(root, payload, gate, verify) {
  const { tool_name: tool, tool_input: input = {}, cwd = root } = payload;
  const shell = tool === "Bash";
  const cmd = shell ? input.command?.trim() : "";
  if (shell && cmd && readOnly(cmd)) return;
  if (!gate)
    throw new Error(
      "讨论阶段仅可读取。请由用户指定「规划 <变更名>」或「实施 <变更名>」。",
    );
  if (
    gate.mode === "规划" &&
    shell &&
    path.resolve(root, cwd) === root &&
    cmd === "openspec new change " + gate.change
  )
    return;
  if (gate.mode !== "规划") {
    const info = verify();
    if (shell && /^openspec\s+archive\b/.test(cmd)) {
      if (
        gate.mode === "归档" &&
        info.remaining === 0 &&
        path.resolve(root, cwd) === root &&
        cmd.startsWith("openspec archive " + gate.change) &&
        cmd
          .slice(("openspec archive " + gate.change).length)
          .trim()
          .split(/\s+/)
          .filter(Boolean)
          .every((flag) => ["-y", "--yes", "--json"].includes(flag))
      )
        return;
      throw new Error("完成任务并由用户指定「归档 <变更名>」后才能归档该变更。");
    }
    if (gate.mode === "归档")
      throw new Error("归档仅允许执行当前变更的 openspec archive。");
    if (shell && cmd) return;
  }
  const files = edits(tool, input);
  if (!files.length || !files.every((file) => allowedTarget(root, cwd, file, gate)))
    throw new Error(
      "当前仅允许授权范围内的文件编辑。规划请用编辑工具，读取请用单条只读命令。",
    );
}
