# Design

## Context

见 `proposal.md` 的 Why。npm 包名 `@brownant/spec-pilot` 已发布 `0.1.0`；GitHub 仓库为 `https://github.com/OnlyBrownAnt/spec-pilot`。

## Goals / Non-Goals

**Goals:**

- 提供完整的 npm 包元数据和 MIT 许可证文本。
- 发布 `0.1.1` 补丁版本并同步 GitHub。

**Non-Goals:**

- 不修改安装/更新逻辑、CLI 参数、Hook 协议或运行时文件布局。
- 不增加发布 CI 或变更包名。

## Decisions

- 使用 MIT 许可证并声明 `license: "MIT"`，`LICENSE` 随 npm 包自动包含。
- 仓库地址使用 GitHub HTTPS 克隆地址，问题跟踪和主页指向该仓库。
- 版本按 patch 递增至 `0.1.1`，避免覆盖已发布的 `0.1.0`。

## Risks / Trade-offs

- 元数据中的作者与仓库归属需与现有 npm/GitHub 账号一致；后续若迁移账户需同步更新。
