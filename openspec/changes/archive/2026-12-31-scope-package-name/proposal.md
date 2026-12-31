# Proposal

## Why

npm 拒绝发布无作用域包名 `spec-pilot`，因为 registry 中已有名称归一化后相似的 `specpilot`。使用账号对应的 scoped 包名可以隔离公共命名空间并完成首次发布。

## What Changes

- 将 npm 包名改为 `@brownant/spec-pilot`，`publishConfig.access` 设为 `public`。
- 保持 CLI bin 名 `spec-pilot`、项目内运行时路径和 Hook 协议不变。
- 同步更新 README 安装命令与 tarball 文件名、消费者安装验证脚本的打包匹配规则。
- 不改变运行时行为、权限门禁或 OpenSpec 能力。

## Capabilities

纯发布元数据调整，不涉及行为规格变化，使用 `skip_specs: true`。

## Impact

- `package.json`、`README.md`、`scripts/verify-package.sh`
