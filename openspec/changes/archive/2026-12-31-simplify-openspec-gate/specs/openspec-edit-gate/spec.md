# Spec Delta

## Purpose

在团队使用 Claude Code 与 Codex 时，保护仓库免受未获授权的编辑，让 Agent 通过 OpenSpec 推进指定变更并在交付前检查遗漏。

## ADDED Requirements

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
工具 SHALL 支持显式安装与卸载，两种 Agent 的共享入口可纳入版本控制。

#### Scenario: 重复安装与卸载
- **WHEN** 项目已有用户配置且重复安装再卸载
- **THEN** 保留用户指令、无关 Hook 和 OpenSpec 资料，移除工具托管内容，不遗留运行程序副本或长期备份
