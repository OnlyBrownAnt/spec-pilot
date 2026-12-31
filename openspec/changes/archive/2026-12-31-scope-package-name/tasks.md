# Tasks

## 1. 包名与文档

- [x] 1.1 将 `package.json` 名称改为 `@brownant/spec-pilot` 并设置公开 `publishConfig`；验证：`npm pack --dry-run` 显示 scoped 包名且文件清单不变。
- [x] 1.2 更新 README 的全局安装命令与本地 tarball 文件名；验证：文档不再要求全局安装无作用域 `spec-pilot`。

## 2. 验证与发布准备

- [x] 2.1 更新 `scripts/verify-package.sh` 以匹配 scoped tarball 文件名；验证：`npm run test:consumer` 通过。
- [x] 2.2 运行 `npm test`、`npm run test:consumer`、`npm pack --dry-run` 与 `openspec validate --all --strict`；验证：全部通过。
