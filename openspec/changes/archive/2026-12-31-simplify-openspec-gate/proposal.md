# Proposal

## Why

现有 SOP 重复存储研发进度，编辑检查只看文件名，Shell 写入也可能跳过 OpenSpec。团队需要在不同 Agent 上执行同一套变更约束。

## What Changes

- **BREAKING** 移除自定义流程命令、运行副本、长期备份及旧工作流包。
- 用项目内 Spec Pilot 包安装 Claude Code 和 Codex 的 Skill 与三类 Hook，按会话限定编辑权限。
- 通过 OpenSpec CLI 获取变更状态、任务进度和校验结果，更新公共配置、文档和 CI。

## Capabilities

### New Capabilities
- `openspec-edit-gate` 管理 Agent 对正式变更的写入权限与结束检查。

### Modified Capabilities

无。

## Impact

仅影响研发工具、项目配置及相关验证。业务 API、数据和现有 OpenSpec 归档不变。
