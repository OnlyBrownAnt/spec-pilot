import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// Never resolve a default store or an ancestor's change on behalf of this checkout.
function query(root, ...args) {
  const result = JSON.parse(
    execFileSync("openspec", [...args, "--json"], {
      cwd: root,
      encoding: "utf8",
      timeout: 3000,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, OPENSPEC_TELEMETRY: "0" },
    }),
  );
  if (result.root?.path !== root) throw new Error("需要当前项目的本地 OpenSpec 根目录");
  return result;
}

export function activeChanges(root) {
  return query(root, "list").changes;
}

export function progress(root, name) {
  const dir = path.join(root, "openspec/changes", name);
  if (fs.realpathSync(dir) !== dir) throw new Error("变更路径异常");
  const status = query(root, "status", "--change", name);
  if (
    status.changeRoot !== dir ||
    status.changeName !== name ||
    !status.isPlanningComplete
  )
    throw new Error("规划尚未完成");
  const report = query(root, "validate", name, "--type", "change", "--strict");
  if (!report.items?.some((i) => i.id === name && i.type === "change" && i.valid))
    throw new Error("严格校验失败");
  const apply = query(root, "instructions", "apply", "--change", name);
  if (
    apply.changeDir !== dir ||
    apply.changeName !== name ||
    apply.lifecycleError ||
    !["ready", "all_done"].includes(apply.state) ||
    !apply.progress?.total
  )
    throw new Error("OpenSpec 暂不允许实施");
  return apply.progress;
}
