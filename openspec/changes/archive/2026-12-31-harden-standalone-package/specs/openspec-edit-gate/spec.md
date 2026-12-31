# Spec Delta

## ADDED Requirements

### Requirement: 稳定 Hook 入口
已安装的 Spec Pilot 包 SHALL 通过公开 CLI 子命令 `spec-pilot hook <agent> <event>` 执行 Hook，消费者配置 MUST NOT 引用包内部源码路径。

#### Scenario: 安装后的 Hook 执行
- **WHEN** 安装器在目标项目写入 Claude Code 或 Codex Hook 配置
- **THEN** Hook 命令调用目标项目本地已安装包的稳定入口，并通过标准输入输出完成 Hook 协议

#### Scenario: 独立打包与消费者安装
- **WHEN** 包被 `npm pack` 并在全新临时项目安装、启用、执行 Hook 后卸载
- **THEN** 安装、Hook 执行和卸载全部成功，卸载保留用户原有配置，且流程不依赖其它业务仓库
