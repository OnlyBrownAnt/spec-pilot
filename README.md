# Spec Pilot

Spec Pilot 为已初始化 OpenSpec 的项目提供 Claude Code 和 Codex 的 Hook、写入约束与显式安装/卸载 CLI。运行需要 Node.js 22.20+、可从 PATH 调用的 OpenSpec 2.4.1，以及目标项目的本地 OpenSpec 根目录。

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

## 安装和卸载

先构建本地安装包：

```sh
npm pack .
```

在已初始化本地 OpenSpec 根目录的目标项目中安装并启用：

```sh
npm install -D <tarball路径>
npx spec-pilot install
npx spec-pilot install --dry-run   # 预览变更
```

移除时先卸载集成，再移除依赖：

```sh
npx spec-pilot uninstall
npm uninstall spec-pilot
```

安装器显式写入或移除 `AGENTS.md`、`.gitignore`、Skill 入口和 Hook 配置，均支持 `--dry-run`；不会通过 `postinstall` 自动修改项目，也不修改 OpenSpec 资料。生成的 Hook 只调用已安装包提供的稳定入口 `node_modules/.bin/spec-pilot hook <agent> <event>`，不引用包内部源码路径。配置冲突时保留人工修改并检查差异。

## 开发与验证

```sh
npm test
npm run test:consumer
npm pack --dry-run
```

`npm test` 在临时项目中验证安装、卸载、会话隔离、权限与 OpenSpec 校验；`npm run test:consumer` 从 `npm pack` 产物在全新临时消费者项目中安装、执行 Hook 并卸载。独立 CI 同时运行测试、打包验证和 OpenSpec 严格校验。
