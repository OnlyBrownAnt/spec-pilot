# Design

## Context

见 `proposal.md` 的 Why。包已支持 `spec-pilot hook` CLI，但安装器仍要求项目本地 npm 依赖并把 Hook 指向 `node_modules/.bin/spec-pilot`。本次改为项目内固定运行时副本，并且运行时文件作为项目配置提交到 Git。

## Goals / Non-Goals

**Goals:**

- 项目不添加 Spec Pilot 依赖，不创建 `node_modules`。
- 运行时脚本位于固定相对路径，更新可以识别托管文件与人工修改。
- 安装、更新、卸载和配置识别共用一套可重复、可回退的实现。

**Non-Goals:**

- 不实现用户级作用域，不把 `$HOME` 作为 OpenSpec 根目录。
- 不引入旧版 `node_modules` 安装迁移；尚未发布，不保留兼容路径。
- 不增加长期备份、审批历史、任务状态机或第二套规格系统。

## Decisions

1. **运行时与清单纳入项目版本控制。**  
   `.spec-pilot/runtime/` 保存副本，`.spec-pilot/manifest.json` 记录 `version`、运行时文件摘要 `files` 和托管配置信息 `managed`。`.spec-pilot/local/` 仍是本地会话权限状态，不提交。

2. **全局 CLI 只作为安装/更新/卸载入口。**  
   安装器从自身包根读取 `bin`、`src`、`skills`，生成简单运行时 `package.json` 后写入项目固定目录。Hook 命令固定为 `node .spec-pilot/runtime/bin/cli.mjs hook <agent> <event>`；运行时目录不依赖 `node_modules`、PATH 或包管理器布局。

3. **更新与重新安装使用同一套预检和幂等写入。**  
   运行时文件比较“旧清单摘要 / 新版本期望摘要 / 当前内容”：匹配旧摘要则替换，匹配期望则跳过，其他情况视为人工修改并抛错，且所有检查在任何写入前完成。旧版本新增、删除文件按同样规则处理，清单最后写入，重跑可以继续识别已完成的文件。

4. **托管配置同样识别，不只覆盖运行时。**  
   `AGENTS.md` 与 `.gitignore` 通过开始/结束标记提取区块，Skill 入口按内容摘要，Hook 配置按清单中记录的旧命令与当前期望命令精确匹配；仅更新托管部分，保留用户内容。人工修改托管区块或 Hook 标记时报告冲突，不静默覆盖。

5. **卸载保留用户修改，清理空目录。**  
   卸载只删除与清单摘要匹配的运行时文件、托管区块/入口/命令、会话权限文件与清单；修改过的 Skill、AGENTS 外部内容和用户 Hook 保留。事务失败时按内存快照回滚已写文件。

## Risks / Trade-offs

- **运行时副本会在项目中重复保存** → 通过清单和更新命令显式管理，每个项目可审查版本差异。
- **更新不是后台自动同步** → 需要用户在项目根目录执行 `spec-pilot update`；这是固定副本的预期取舍。
- **脚本路径依赖 Node** → 仍然需要 Node 运行时和可用的 OpenSpec CLI；去掉的是 `node_modules` 依赖。
