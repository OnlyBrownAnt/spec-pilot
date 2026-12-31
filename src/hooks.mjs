import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { check } from "./gate.mjs";
import { activeChanges, progress } from "./openspec.mjs";

const guidance =
  "先独立判断问题是否值得解决。讨论只读。由用户在首行指定「规划 <变更名>」「实施 <变更名>」或「归档 <变更名>」。按 OpenSpec 任务推进，验证后再交付。";
const retry = "请检查剩余 OpenSpec 任务并完成验证，遇到阻塞或需要暂停时如实说明。";

export function runHook(agent, event, rawInput) {
  const root = process.cwd();
  let output;
  try {
    if (!["claude", "codex"].includes(agent)) throw new Error("不支持的客户端");
    if (!["UserPromptSubmit", "PreToolUse", "Stop"].includes(event))
      throw new Error("不支持的 Hook");
    const payload = JSON.parse(rawInput);
    if (payload.hook_event_name !== event) throw new Error("Hook 事件不匹配");
    output = handle(root, agent, event, payload);
  } catch (error) {
    const reason = error.message.split("\n")[0];
    if (event === "PreToolUse")
      output = {
        hookSpecificOutput: {
          hookEventName: event,
          permissionDecision: "deny",
          permissionDecisionReason: reason,
        },
      };
    else if (event === "UserPromptSubmit") output = context("无法启用写入。" + reason);
    else output = { systemMessage: reason };
  }
  return JSON.stringify(output) + "\n";
}

function handle(root, agent, event, input) {
  const id = input.session_id;
  const key =
    typeof id === "string" && id.trim()
      ? createHash("sha256")
          .update(agent + ":" + id)
          .digest("hex")
      : null;
  const dir = path.join(root, ".spec-pilot/local");
  const file = key && path.join(dir, key + ".json");
  for (const p of [path.dirname(dir), dir, file]) {
    if (p && fs.lstatSync(p, { throwIfNoEntry: false })?.isSymbolicLink())
      throw new Error("会话路径异常");
  }
  const clear = () => {
    if (file) fs.rmSync(file, { force: true });
  };
  let gate;
  if (file && fs.existsSync(file)) {
    try {
      gate = JSON.parse(fs.readFileSync(file, "utf8"));
      if (!["规划", "实施", "归档"].includes(gate.mode) || !validName(gate.change))
        throw new Error();
    } catch {
      clear();
      gate = null;
    }
  }
  function verify() {
    try {
      const info = progress(root, gate.change);
      if (gate.mode === "归档" && info.remaining) throw new Error();
      return info;
    } catch {
      clear();
      throw new Error(
        "变更 " +
          gate.change +
          " 不可用、未就绪或校验失败。已关闭写入，请检查 openspec status 与 validate。",
      );
    }
  }

  if (event === "PreToolUse") {
    check(root, input, gate, verify);
    return {};
  }
  if (event === "Stop") {
    if (!gate || gate.mode === "规划" || input.stop_hook_active) return {};
    if (
      gate.mode === "归档" &&
      !fs.existsSync(path.join(root, "openspec/changes", gate.change))
    ) {
      clear();
      return {};
    }
    const info = verify();
    if (
      info.remaining &&
      !/(暂停|阻塞|等待确认|等候授权|blocked|paused)/i.test(
        input.last_assistant_message ?? "",
      )
    )
      return { decision: "block", reason: retry + " 剩余 " + info.remaining + " 项。" };
    if (!info.remaining) clear();
    return {
      systemMessage: info.remaining
        ? "已暂停，进度以 OpenSpec 为准。"
        : "任务已勾选，核对实际验证结果和归档状态。",
    };
  }
  const prompt = input.prompt?.trim() ?? "";
  const match = /^(规划|实施|归档) +([a-z0-9-]+)$/.exec(prompt.split(/\r?\n/)[0]);
  const resume =
    /^(继续|继续实施)$/.test(prompt) ||
    (input.stop_hook_active && prompt.startsWith(retry));
  if (!resume) {
    clear();
    gate = match && validName(match[2]) ? { mode: match[1], change: match[2] } : null;
  }
  let note = "当前只读。";
  if (gate && file) {
    if (gate.mode === "规划") {
      activeChanges(root);
      note = "仅规划 " + gate.change + "。";
    } else {
      const p = verify();
      note =
        gate.mode +
        " " +
        gate.change +
        "，OpenSpec 任务 " +
        p.complete +
        "/" +
        p.total +
        "。";
    }
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(file, JSON.stringify(gate), { mode: 0o600 });
  } else {
    const names = activeChanges(root).map((c) => c.name);
    if (names.length) note += "活跃变更 " + names.join("、") + "。";
  }
  return context(note);
}

function validName(name) {
  return (
    typeof name === "string" &&
    name !== "archive" &&
    /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name)
  );
}

function context(note) {
  return {
    hookSpecificOutput: {
      hookEventName: "UserPromptSubmit",
      additionalContext: guidance + " " + note,
    },
  };
}
