# Tasks

## 1. 元数据与许可证

- [x] 1.1 在 `package.json` 补充 repository、homepage、bugs、license、author、keywords，并将版本提升为 `0.1.1`；验证：`npm pack --dry-run` 显示版本、元数据和 LICENSE 正确进入包。
- [x] 1.2 增加 MIT `LICENSE` 文件并更新 README 的 tarball 文件名与许可证说明；验证：README 不再引用旧版本 tarball。

## 2. 验证与发布

- [x] 2.1 运行 `npm test`、`npm run test:consumer`、`openspec validate --all --strict`；验证：全部通过。
- [x] 2.2 发布 `@brownant/spec-pilot@0.1.1` 并推送 GitHub；验证：registry 可查询到 `0.1.1`，远端 `main` 包含提交。
