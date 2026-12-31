# openspec-edit-gate Specification

## Purpose

在团队使用 Claude Code 与 Codex 时，保护仓库免受未获授权的编辑，让 Agent 通过 OpenSpec 推进指定变更并在交付前检查遗漏。

## Requirements

### Requirement: 会话写入范围
工具 SHALL 根据当前会话的用户指令和实际 OpenSpec 变更限制编辑，默认允许只读检查。

#### Scenario: 讨论和规划
- **WHEN** 会话没有实施授权
- **THEN** 文件编辑和可能写入的 Shell 命令受限，规划时只可创建和编辑指定变更的规划资料

#### Scenario: 实施与失效
- **WHEN** 用户明确授权实施某变更
- **THEN** 仅在该变更通过 OpenSpec 就绪检查与严格校验时允许业务写入，其他会话不能借用权限，变更失效或归档后禁止继续写入

### Requirement: OpenSpec 进度
工具 SHALL 从 OpenSpec 获取正式变更进度，提示遗漏并避免重复阻塞。

#### Scenario: 结束前检查
- **WHEN** 实施会话试图在仍有任务未完成时结束
- **THEN** 提示剩余任务及验证要求，允许说明阻塞或暂停，避免无限循环

### Requirement: 项目集成
工具 SHALL 仅支持项目级作用域，显式安装、更新与卸载到项目内固定运行目录，两种 Agent 的共享入口可纳入版本控制。

#### Scenario: 安装固定运行时
- **WHEN** 用户在已初始化 OpenSpec 的项目执行 `spec-pilot install`
- **THEN** 工具将运行脚本与清单一并写入 `.spec-pilot/runtime/` 与 `.spec-pilot/manifest.json`，不依赖项目 `node_modules`，且 Hook 只调用项目内固定入口

#### Scenario: 更新识别与冲突
- **WHEN** 用户执行 `spec-pilot update` 且存在新旧版本或本地修改
- **THEN** 工具识别清单摘要与托管配置区块，只更新未被人工修改的托管内容并保留用户配置；发现人工修改时中止并报告冲突

#### Scenario: 卸载
- **WHEN** 用户执行 `spec-pilot uninstall`
- **THEN** 保留用户指令、无关 Hook、其他 Skill 和 OpenSpec 资料，移除工具托管内容与会话状态，不遗留长期备份

#### Scenario: 重复安装与卸载
- **WHEN** 项目已有用户配置且重复安装再卸载
- **THEN** 保留用户指令、无关 Hook、其他 Skill 和 OpenSpec 资料，移除工具托管内容和会话状态，不遗留长期备份

### Requirement: 稳定 Hook 入口
已安装 Spec Pilot 的项目 SHALL 通过项目内固定运行时的 CLI 子命令 `hook <agent> <event>` 执行 Hook，消费者配置 MUST NOT 引用 `node_modules` 或包内部源码路径。

#### Scenario: 安装后的 Hook 执行
- **WHEN** 安装器在目标项目写入 Claude Code 或 Codex Hook 配置
- **THEN** Hook 命令调用 `.spec-pilot/runtime/bin/cli.mjs hook <agent> <event>`，并通过标准输入输出完成 Hook 协议

#### Scenario: 独立打包与消费者安装
- **WHEN** 包被 `npm pack` 并通过全局命令在全新临时项目安装、启用、执行 Hook 后卸载
- **THEN** 安装、Hook 执行和卸载全部成功，项目不创建 `node_modules`，卸载保留用户原有配置
