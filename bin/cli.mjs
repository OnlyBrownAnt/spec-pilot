#!/usr/bin/env node
import fs from "node:fs";
import { configure } from "../src/install.mjs";
import { runHook } from "../src/hooks.mjs";

const [command, ...args] = process.argv.slice(2);
const dry = args.includes("--dry-run");
try {
  if (command === "hook") {
    if (args.length !== 2)
      throw new Error(
        "用法：spec-pilot hook <claude|codex> <UserPromptSubmit|PreToolUse|Stop>",
      );
    process.stdout.write(runHook(args[0], args[1], fs.readFileSync(0, "utf8")));
  } else {
    if (
      !["install", "update", "uninstall"].includes(command) ||
      args.some((x) => x !== "--dry-run")
    )
      throw new Error(
        "用法：spec-pilot install|update|uninstall [--dry-run] 或 spec-pilot hook <agent> <event>",
      );
    const changes = configure(process.cwd(), command, dry);
    console.log(dry ? "预览" : "完成", changes.length ? changes.join("\n") : "无需变更");
  }
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
