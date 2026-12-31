# Spec Pilot

Spec Pilot 为已初始化 OpenSpec 的项目提供 Claude Code 和 Codex 的 Hook、写入约束与显式安装/更新/卸载 CLI。运行需要 Node.js 22.20+、可从 PATH 调用的 OpenSpec 2.4.1，以及目标项目的本地 OpenSpec 根目录。

## 日常使用

普通消息只读。需要写入时，用户把下表中的指令单独放在消息首行，用后续行说明需求。变更名用小写字母开头的短横线名称。不要在示例中把授权指令放在首行。

| 消息首行 | 权限 |
| --- | --- |
| `规划 improve-search` | 在根目录用 `openspec new change improve-search` 创建变更，或继续已有变更。用编辑工具编写该变更的资料 |
| `实施 improve-search` | 变更规划完成、严格校验通过且有可跟踪任务时，按 OpenSpec 的任务实施和验证 |
| `归档 improve-search` | 仅在任务完成后运行 `openspec archive improve-search --json`，不开放业务编辑 |

单独发送 `继续` 可沿用当前会话已有的权限。其他消息恢复只读。换会话后从 OpenSpec 重新选择变更并授权。任务完成后核对实际测试结果，归档和 Git 提交分别遵循用户授权。

UserPromptSubmit 注入规则并绑定变更。PreToolUse 在编辑和执行 Shell 前检查权限。讨论和规划阶段请拆成单条只读命令，例如 `git status --short`、`rg -n search frontend`、`openspec status --change improve-search --json`。重定向、解释器、自定义脚本和无法确认的命令会被拒绝。Stop 在实施任务遗漏时提醒一次，可以说明阻塞或暂停。进度只从 OpenSpec 获取。

本地 `.spec-pilot/local/` 仅保存按客户端和会话隔离的权限，删除会撤销授权。CLI 故障、变更失效或缺少会话 ID 时不给予实施权限。Hook 只约束已启用且客户端支持的工具，无法限制外部编辑器、所有 MCP 工具或已授权实施时任意 Shell 脚本的副作用。不要把它当作操作系统沙箱或人工审批凭证。

## 安装、更新与卸载

Spec Pilot 只支持项目级作用域：全局安装的 `spec-pilot` 命令负责安装、更新和卸载；项目本身不添加 `package.json` 依赖，也不需要 `node_modules`。

先全局安装 CLI：

```sh
npm install -g @brownant/spec-pilot
# 或从本地包安装
npm pack .
npm install -g ./brownant-spec-pilot-0.1.1.tgz
```

在已初始化 OpenSpec 的项目根目录执行：

```sh
spec-pilot install --dry-run   # 预览变更
spec-pilot install             # 首次安装
spec-pilot update              # 更新已提交的运行时与托管配置
spec-pilot uninstall           # 移除集成
```

安装/更新会把运行时脚本复制到项目内固定的 `.spec-pilot/runtime/`，并写入 `.spec-pilot/manifest.json`。**`.spec-pilot/runtime/` 和 `.spec-pilot/manifest.json` 应提交到项目 Git 仓库**，作为该项目固定的工具快照；`.spec-pilot/local/` 保持忽略。

Hook 只调用项目内的固定入口：

```text
node .spec-pilot/runtime/bin/cli.mjs hook <agent> <event>
```

安装器显式管理 `AGENTS.md`、`.gitignore`、Skill 入口和 Hook 配置，均支持 `--dry-run`；不会通过 `postinstall` 自动修改项目，也不修改 OpenSpec 资料。更新与重新安装使用同一套识别逻辑：只更新清单中且未被人工修改的托管文件与托管配置区块，保留用户自己的 Hook、指令、Skill 和其他配置；发现人工修改或冲突时先中止并报告，不静默覆盖；重复执行是幂等的。

## 开发与验证

```sh
npm test
npm run test:consumer
npm pack --dry-run
```

`npm test` 在临时项目中验证安装、更新、卸载、会话隔离、权限、冲突识别与 OpenSpec 校验；`npm run test:consumer` 从 `npm pack` 产物在全新临时消费者项目中模拟全局 CLI 安装、执行 Hook 并卸载，确认全程不需要项目 `node_modules`。独立 CI 同时运行测试、打包验证和 OpenSpec 严格校验。

## 许可证

[MIT](LICENSE)
