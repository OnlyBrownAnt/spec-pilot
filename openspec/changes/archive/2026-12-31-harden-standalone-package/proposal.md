# Proposal

## Why

Spec Pilot 目前已从 FX Deal Agent 的源码目录拆出，但仍保留源码模式安装路径、旧 README 命令和缺少独立工程配置的问题。独立项目需要稳定的包入口、可复现的打包安装验证、自己的 CI 与 OpenSpec 配置。

## What Changes

- 增加公开 CLI 子命令 `spec-pilot hook <agent> <event>`，承载 Claude Code 与 Codex 的 Hook 协议。
- 安装器只从目标项目已安装的本地包运行，生成的 Hook 调用 `node_modules/.bin/spec-pilot hook ...`，不再引用 `src/hooks.mjs`。
- 移除安装器对 `packages/spec-pilot` 源码目录的特殊判断。
- 更新 README 为独立包安装、卸载、开发和验证说明。
- 移除 npm 包的 `private` 标记，保留本地 `npm pack` 分发流程；本变更不执行 registry 发布。
- 增加独立 CI、OpenSpec 配置和真实 tarball 消费者安装验证脚本。

## Capabilities

### Modified Capabilities

- `openspec-edit-gate`: 增加稳定 Hook 入口与独立打包安装的行为要求。

## Impact

- `bin/cli.mjs`、`src/hooks.mjs`、`src/install.mjs`
- `test/pilot.test.mjs`、`scripts/verify-package.sh`
- `README.md`、`package.json`、`.github/workflows/ci.yml`、`openspec/config.yaml`
