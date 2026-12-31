# Proposal

## Why

Spec Pilot 仍依赖消费项目安装本地 npm 包并在 Hook 中引用 `node_modules/.bin/spec-pilot`，导致项目工作区、包管理器布局和全局 PATH 影响运行。项目级固定运行时方案可以去掉 `node_modules` 依赖，同时保持运行时副本提交仓库、可识别更新和冲突安全。

## What Changes

- 仅支持项目级作用域：全局安装的 `spec-pilot` 命令负责 `install`、`update`、`uninstall`，不写入用户级配置。
- 安装时将运行时脚本复制到 `.spec-pilot/runtime/`，写入 `.spec-pilot/manifest.json` 记录版本、文件摘要和托管配置信息；Hook 调用项目内固定入口 `node .spec-pilot/runtime/bin/cli.mjs hook <agent> <event>`。
- 安装与更新共用识别逻辑：按清单摘要和托管区块判断未修改的托管内容，保留用户配置，遇到人工修改或冲突时中止并报告。
- `.spec-pilot/runtime/` 与 `.spec-pilot/manifest.json` 提交到项目仓库；`.spec-pilot/local/` 保持忽略。
- 更新 README、测试和消费者验证脚本，覆盖无 `node_modules` 的全局 CLI 安装、idempotent 更新、冲突保护和卸载。

## Capabilities

### Modified Capabilities

- `openspec-edit-gate`: 项目集成与稳定 Hook 入口改为项目级固定运行时、清单识别更新和安全卸载。

## Impact

- `bin/cli.mjs`、`src/install.mjs`
- `test/pilot.test.mjs`、`scripts/verify-package.sh`
- `README.md`、安装生成的 `.spec-pilot/runtime/` 与 `.spec-pilot/manifest.json`
