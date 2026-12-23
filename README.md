# MiniMax Code XTools

[官网](https://arcueid77.github.io/minimax-code-xtools/?lang=zh) · [English](README.en.md) · [安装与卸载](docs/installation.md) · [验收记录](docs/acceptance.md) · [MIT](LICENSE)

从 MiniMax Code Desktop **左侧的 XTools** 打开本地工具箱。展开时显示名称，折叠时显示图标。点一次就能查看会话、找回之前的需求，或把另一款 CLI 的进度接进当前草稿。

**v0.3.0 · Windows 便携版**　[下载 ZIP](https://raw.githubusercontent.com/Arcueid77/minimax-code-xtools/a37a14dee72970257ef29d977f8009e27e7e71bc/packages/minimax-code-xtools-desktop-0.3.0.zip) · [核对 SHA-256](https://github.com/Arcueid77/minimax-code-xtools/blob/a37a14dee72970257ef29d977f8009e27e7e71bc/packages/minimax-code-xtools-desktop-0.3.0.zip.sha256)

![XTools 左栏入口和运行诊断，使用模拟客户端与示例数据](docs/assets/history-zh.webp)

## 三步启动

1. 使用默认用户目录安装的 Windows 版 MiniMax Code，准备 [Node.js 24 LTS](https://nodejs.org/)。下载 ZIP 并完整解压到新目录。
2. 保存工作，从系统托盘完全退出 MiniMax Code。双击解压目录里的 **Launch.cmd**，保持启动窗口打开。
3. 在聊天页单击左侧 **XTools** 或按 **Ctrl + Alt + X**。按 Esc 返回聊天。以后想使用工具箱时从同一入口启动。

仅供可信电脑使用。启动器给自己启动的客户端开启随机本机调试端口，其他本机进程也可能访问。完全退出客户端才会关闭端口。无需管理员权限，不写入官方安装目录，不改原快捷方式。直接使用原快捷方式可正常启动原版。旧插件仍可独立停用。Windows 3.1.29.262 已核对资源，真实客户端交互待验收。

## 可以做什么

| 入口 | 用法 |
| --- | --- |
| 概览 | 筛选已加载的会话、标星、找待处理项、检查草稿中的常见敏感格式。 |
| 运行诊断 | 点击读取会话列表，再按项目、会话、模型和时间看用量。53 周热力图、缓存变化、异常定位和脱敏 JSON。查看单轮消息时显示可用的 TTFT、TPS 和上下文。 |
| Agent 监控 | 查看父子会话、用量排行、文件工具状态和时间重叠的潜在写入冲突。 |
| 预警 | 手动开启最长 30 分钟的监测。7 条可调规则在输入框上方提醒，只提示。 |
| 会话导入 | 24 种来源，包括 Claude Code、Codex CLI、Kimi Code、Gemini CLI、OpenCode 与 Cursor 文本记录。按需只读，勾选消息，预览脱敏，生成草稿或长篇 Markdown 交接文件。 |
| 项目记忆 | 在诊断中查询正文或代码、筛选自己的需求、收藏消息并跨会话多选导出。手动记录决策、尝试、遗留问题和替代关系。 |
| 提示词 | 用 {{变量}} 复用片段，支持标签、收藏、搜索、JSON 导入导出。只向唯一可识别的编辑器追加内容，不自动发送。 |
| 设置 | 独立开关、浅深主题、中英文、紧凑间距、安全模式和恢复默认配置。 |

不上传会话，不采集遥测，不自动调用模型。快照最多覆盖当前与已加载的 100 个本机会话，可能延迟。脱敏后仍需复核。缺失指标显示为 —，估算值标 ≈。详见[支持范围](docs/support.md)和[安全说明](SECURITY.md)。

## 交给 Agent 安装

```text
请在 Windows 本机安装 MiniMax Code XTools v0.3.0 便携版。先检查 Node.js 24 和默认用户目录的 MiniMax Code。
从 https://raw.githubusercontent.com/Arcueid77/minimax-code-xtools/a37a14dee72970257ef29d977f8009e27e7e71bc/packages/minimax-code-xtools-desktop-0.3.0.zip
下载 ZIP，核对 SHA-256 为 4b5174f094ac0740f9214f452a9300d780ad57b18130964671207c03456f03b5，不符时停止。
完整解压到新的用户目录，核对 Launch.cmd、launcher.mjs、START.txt 和 LICENSE。不要覆盖已有文件或修改客户端、插件、快捷方式和系统设置。不要关闭现有进程。
给出 Launch.cmd 的完整路径，说明需先从托盘退出客户端，并提醒我临时回环调试端口的风险。不要代发消息。
```

## 从源码运行

在仓库根目录使用 Node.js 24，依次运行 `npm ci`、`npm run verify`、`npm run package:check`。双击根目录的 `Launch.cmd`。运行时仅依赖 Node.js，便携包无需安装 npm 依赖。

[架构](docs/architecture.md) · [功能管理](docs/feature-management.md) · [路线图](docs/roadmap.md) · [贡献](CONTRIBUTING.md)

本项目由社区独立开发，与 MiniMax 官方没有隶属关系。
