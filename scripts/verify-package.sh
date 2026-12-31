#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

(cd "$root" && npm pack --silent --pack-destination "$tmp" >/dev/null)
tarball="$(find "$tmp" -maxdepth 1 -name 'spec-pilot-*.tgz' | head -n 1)"
test -n "$tarball"

consumer="$tmp/consumer"
mkdir -p "$consumer/openspec/changes" "$consumer/.claude"
cd "$consumer"
git init -q
printf 'schema: spec-driven\n' > openspec/config.yaml
printf '{"env":{"KEEP":"yes"}}\n' > .claude/settings.json
printf 'custom\n' > AGENTS.md
npm init -y >/dev/null
npm install --no-audit --no-fund --ignore-scripts -D "$tarball" >/dev/null

npx --no-install spec-pilot install >/dev/null
test -f .codex/hooks.json
test -f .agents/skills/spec-pilot/SKILL.md
test -f .claude/skills/spec-pilot/SKILL.md
node - <<'NODE'
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const cfg = JSON.parse(fs.readFileSync(".codex/hooks.json", "utf8"));
const cmd = cfg.hooks.UserPromptSubmit.at(-1).hooks[0].command;
if (!cmd.includes("node_modules/.bin/spec-pilot hook codex UserPromptSubmit"))
  throw new Error(cmd);
if (cmd.includes("src/hooks.mjs")) throw new Error(cmd);
const result = spawnSync("sh", ["-c", cmd], {
  cwd: process.cwd(),
  input: JSON.stringify({
    hook_event_name: "UserPromptSubmit",
    session_id: "s",
    cwd: process.cwd(),
    prompt: "",
  }),
  encoding: "utf8",
  env: { ...process.env, OPENSPEC_TELEMETRY: "0" },
});
if (result.status !== 0) throw new Error(result.stderr || result.stdout);
if (!/只读/.test(JSON.parse(result.stdout).hookSpecificOutput.additionalContext))
  throw new Error(result.stdout);
NODE

npx --no-install spec-pilot uninstall >/dev/null
test ! -e .codex/hooks.json
test ! -e .spec-pilot
test "$(cat AGENTS.md)" = "custom"
node -e 'const c=JSON.parse(require("fs").readFileSync(".claude/settings.json","utf8")); if(c.env?.KEEP!=="yes"||c.hooks) process.exit(1)'
