# Tasks

## 1. 稳定入口与安装

- [x] 1.1 在 CLI 增加 `spec-pilot hook <agent> <event>`，让 `src/hooks.mjs` 只导出 Hook 处理函数；验证：`npm test` 中真实 Hook 与新增 CLI 入口测试通过。
- [x] 1.2 更新安装器只从消费者本地已安装包生成 `node_modules/.bin/spec-pilot hook ...` 命令并移除源码目录特殊判断；验证：安装测试断言 Hook 配置不包含 `src/hooks.mjs`，且卸载保留用户配置。

## 2. 独立工程配置与文档

- [x] 2.1 更新 README 为独立包的安装、卸载、开发和验证命令；验证：文档不再出现 `packages/spec-pilot`、`make spec-pilot` 或旧的源码 CLI 路径。
- [x] 2.2 增加 `openspec/config.yaml`、独立 CI 工作流和 `scripts/verify-package.sh`；验证：`npm run test:consumer` 通过，且工作流包含测试、OpenSpec 校验和 tarball 消费者验证。

## 3. 最终验证

- [x] 3.1 移除 `package.json` 的 `private` 标记并执行 `npm pack --dry-run`；验证：打包清单只包含公开运行文件且包元数据有效。
- [x] 3.2 运行 `npm test`、`npm run test:consumer` 和 `openspec validate --all --strict`；验证：全部通过。
