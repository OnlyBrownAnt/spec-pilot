# Tasks

## 1. 固定运行时与清单

- [x] 1.1 安装器将运行时复制到 `.spec-pilot/runtime/` 并生成 `.spec-pilot/manifest.json`；验证：安装测试断言运行时与清单存在，生成的 Hook 只调用 `.spec-pilot/runtime/bin/cli.mjs`，不含 `node_modules`。
- [x] 1.2 安装器移除项目本地 npm 依赖要求并支持 `install`/`update` 共用幂等识别；验证：重复执行 `update` 返回无变更，修改托管运行时文件时更新抛错并保留修改。

## 2. 托管配置与卸载

- [x] 2.1 对 `AGENTS.md`、`.gitignore`、Skill 入口和两种 Agent Hook 配置采用清单/标记识别，保留用户配置并在人工修改时报告冲突；验证：安装冲突测试在写入前中止，更新测试能识别人工修改的 AGENTS 区块。
- [x] 2.2 卸载移除匹配清单的运行时与托管配置并清理会话状态，保留用户修改的 Skill、AGENTS 外部内容和其他 Hook；验证：真实 OpenSpec 归档、权限撤销及卸载测试通过。

## 3. 文档与消费者验证

- [x] 3.1 更新 README 为项目级固定运行时、提交运行时副本和 `install`/`update`/`uninstall` 用法；验证：README 不再指导项目安装本地依赖或引用 `node_modules`。
- [x] 3.2 更新 `scripts/verify-package.sh` 为全局 CLI 安装 tarball 后在无 `node_modules` 的临时项目中安装、执行 Hook、dry-run 更新并卸载；验证：`npm run test:consumer` 通过。
- [x] 3.3 运行 `npm test`、`npm run test:consumer`、`npm pack --dry-run` 与 `openspec validate --all --strict`；验证：全部通过。
