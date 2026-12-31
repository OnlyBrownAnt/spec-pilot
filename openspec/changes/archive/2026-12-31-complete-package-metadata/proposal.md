# Proposal

## Why

npm 包已公开且 GitHub 仓库已建立，但 `package.json` 缺少仓库、许可证、主页、问题跟踪和作者等发布元数据，也没有 LICENSE 文件。补齐元数据并发布 `0.1.1` 补丁版本。

## What Changes

- 在 `package.json` 补充 `repository`、`homepage`、`bugs`、`license`、`author`、`keywords`，版本提升到 `0.1.1`。
- 增加 MIT `LICENSE` 文件，并在 README 增加许可证入口。
- 更新 README 本地 tarball 文件名示例。
- 保持运行时、CLI、Hook 和 OpenSpec 行为不变。

## Capabilities

纯发布元数据与文档变更，不改变行为规格，使用 `skip_specs: true`。

## Impact

- `package.json`、`LICENSE`、`README.md`
