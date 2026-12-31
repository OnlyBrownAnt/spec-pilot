# Design

## Context

本仓库使用本地 OpenSpec 项目及 pnpm workspace，Claude Code 和 Codex 都可传递用户提示、会话 ID 与工具输入。

## Goals / Non-Goals

保留独立判断和写入门禁，消除研发进度的第二份记录。无需独立仓库、历史兼容或业务改造。

## Decisions

- 用明确的用户提示绑定变更，缺少会话、变更不匹配、CLI 异常均不得授予实施权限。只保留本地会话权限，进度由 OpenSpec 查询。
- 使用 UserPromptSubmit 提醒、PreToolUse 检查编辑及 Shell、Stop 检查收尾。只读阶段对 Shell 采用保守的命令白名单。
- 共享 Skill 从一个来源生成，安装器按精确范围管理两种客户端配置。仓库使用包内 Hook，外部项目使用本地 npm 依赖。
- 通过实际 OpenSpec 临时项目和 Hook 标准输入检验变更生命周期。

## Risks / Trade-offs

- 保守的 Shell 检查会拒绝复杂只读脚本，提示用户拆分操作。Hook 不能取代操作系统权限隔离。
- 会话切换需要明确重新关联，避免同一工作区的并行任务串用授权。
