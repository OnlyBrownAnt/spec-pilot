# Design

## Context

见 `proposal.md` 的 Why。包已经可以单独运行测试和本地 tarball 安装，但生成配置仍直接引用 `src/hooks.mjs`，README 仍使用源码仓库路径，且缺少自己的 CI 与 OpenSpec 配置。

## Goals / Non-Goals

**Goals:**

- 消费者 Hook 配置只引用已安装包的稳定 CLI 入口。
- 独立项目具备本地测试、打包、临时消费者安装与 OpenSpec 校验闭环。
- 保持零运行时依赖，不引入额外状态机或长期备份。

**Non-Goals:**

- 不执行 npm registry 发布，不确定最终 registry scope 或远程仓库地址。
- 不新增任务清单、审批历史、业务项目测试触发或第二套规格系统。

## Decisions

1. **CLI 暴露 `hook` 子命令，`src/hooks.mjs` 只导出函数。**  
   CLI 读取标准输入并输出协议 JSON；Hook 配置生成的命令为 `node_modules/.bin/spec-pilot hook <agent> <event>`。这样包内部文件可调整，消费者配置只依赖公开 bin 名称。测试同时验证生成的命令不包含 `src/hooks.mjs`。

2. **安装器只识别消费者本地依赖。**  
   删除 `packages/spec-pilot` 源码路径判断；安装前要求目标项目的 `node_modules/spec-pilot/package.json` 与 `node_modules/.bin/spec-pilot` 存在。卸载时按精确托管命令识别并移除，保留用户 Hook 和其他配置。

3. **使用独立打包集成脚本验证真实消费者。**  
   `scripts/verify-package.sh` 执行 `npm pack`，在全新临时项目安装 tarball、运行安装器、通过生成的 Hook 命令验证只读输出，再卸载并检查用户配置保留。CI 运行该脚本和 OpenSpec 严格校验。

4. **暂不接入 registry 发布。**  
   移除 `private` 让包具备发布条件，但本变更只验证本地 tarball。远程仓库、最终包名/scope 和发布凭据需要后续明确，不伪造发布流程。

## Risks / Trade-offs

- **`.bin` 依赖平台可执行文件** → 消费者通过 npm/pnpm 安装时会生成 bin 入口；CI 和临时消费者测试覆盖 POSIX 安装路径。若未来支持 Windows 原生 shell，需要单独验证 `.cmd` 入口。
- **旧源码模式 Hook 配置** → 该版本尚未发布，本次不做旧格式迁移；卸载器只清理新版本精确托管命令。
- **未指定远程仓库** → 本地 Git 初始化与提交形成基线；远程和发布决策保持未声明。
