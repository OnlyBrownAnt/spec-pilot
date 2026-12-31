# Design

## Context

见 `proposal.md` 的 Why。npm 账号为 `brownant`，registry 中 `specpilot@2.22.0` 已存在，`spec-pilot` 无作用域名称被相似性检查拒绝。

## Goals / Non-Goals

**Goals:**

- 使用可发布的 scoped 包名并保持消费侧 CLI 命令与运行时入口完全兼容。
- 更新文档与验证脚本，使本地 tarball 与全局安装验证继续可用。

**Non-Goals:**

- 不修改 CLI 名称、Hook 命令、运行时目录、manifest 格式或 OpenSpec 行为。
- 不改变其他包元数据（repository、license）。

## Decisions

- 包名使用 `@brownant/spec-pilot`，与 npm 登录账号一致；保留 `bin.spec-pilot`，因此安装后命令仍为 `spec-pilot install|update|uninstall|hook`。
- `publishConfig.access` 设为 `public`，scoped 包公开可安装；发布命令仍使用 `npm publish --access public`。
- npm pack 的 scoped tarball 文件名变为 `brownant-spec-pilot-0.1.0.tgz`，README 与验证脚本按该文件名/通配符更新。

## Risks / Trade-offs

- 用户需要安装 scoped 包名 `@brownant/spec-pilot`；CLI 命令不变，迁移只影响安装来源。
- 首次发布仍可能需要 OTP 或可用发布凭据。
