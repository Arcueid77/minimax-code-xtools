# MiniMax Code XTools

[English](README.en.md) · [安装与卸载](docs/installation.md) · [功能开关](docs/feature-management.md) · [兼容性与隐私](docs/support.md)

MiniMax Code XTools 是为 MiniMax Code Desktop 设计的独立社区工具箱。聊天时，它会提醒你关注异常消耗、工具失败和子任务冲突。任务结束后，你可以回看每次请求、整理项目决策，或把其他 CLI 中选定的几条消息交给当前会话。

**v0.1.0 · MIT · 本地运行。** 建议使用 Desktop 3.1.25 或更高版本。无需管理员权限、调试端口或额外模型。插件不会自动发送草稿、停止任务或上传会话。

## 安装

1. 下载 [插件 ZIP](packages/minimax-code-xtools-0.1.0.zip) 和 [SHA-256 校验文件](packages/minimax-code-xtools-0.1.0.zip.sha256)。打开 GitHub 文件页面后点 **Download raw file**。
2. 解压，将整个 `minimax-code-xtools` 文件夹放到用户数据目录的 `plugins` 下。Windows 默认位置是 `%USERPROFILE%\.minimax\plugins\`。如果已有同名文件夹，请按[升级说明](docs/installation.md)处理。
3. 确认 `plugins\minimax-code-xtools\.minimax-plugin\plugin.json` 存在。重新打开 Desktop，在插件页确认启用，进入本地聊天。打开轻应用时按需决定是否允许读取会话。

仓库根目录是开发工程。安装时使用 ZIP 内的插件目录。需要卸载时，在 Desktop 中停用，退出后把这个目录移出 `plugins` 即可。

## 第一次使用

| 你想做什么 | 从哪里开始 |
|---|---|
| 排查本轮为什么变慢 | 点击输入框上方 **XTools** → **运行诊断**，展开轮次查看工具耗时与失败分类。打开「跨会话历史」筛选项目、模型和时间。 |
| 调整提醒 | 在 **预警** 中单独改阈值和冷却时间。出现提醒时可定位轮次或忽略 15 分钟。 |
| 查看子任务 | 输入 `/xtools agents`。可查看宿主提供的层级、状态、可见用量、当前工具及可能同时写入的文件标识。 |
| 复用提示词 | 输入 `/xtools snippets`，新建「评审」片段，正文填「检查 {{目录}} 的并发风险」。插入前填变量，保留原草稿和引用。 |
| 回看具体请求 | 在本地聊天的轻应用入口打开 **MiniMax Code XTools**，选择 **运行诊断 → 读取会话 → 请求分析 → 定位轮次**。`—` 表示不可用，`≈` 表示估算。 |
| 从其他 CLI 接力 | 在轻应用的 **会话导入** 中选择来源、筛项目、预览并勾选消息。检查脱敏结果后再点「生成交接」。超过 6,000 字符生成本地 Markdown，确认后仅追加文件路径说明。 |
| 整理项目记忆 | 在历史消息或「我的需求」中收藏原文，也可手工新建。添加备注、标签，标记已尝试、放弃、已替代或待解决。可以回到原会话，或将内容追加至当前聊天。 |

原生面板与轻应用分别提供语言、开关、安全模式和重置。轻应用跟随客户端主题和语言。扩展 SDK 没有客户端语言字段，原生面板优先使用运行环境语言，可独立选择中文或 English。

## 复制给 Agent 安装

```text
请为当前用户安装 MiniMax Code XTools v0.1.0。使用已授权的 GitHub 身份，从 Arcueid77/minimax-code-xtools 的 main 分支 packages 目录下载 minimax-code-xtools-0.1.0.zip 和同名 .sha256，固定到同一提交。校验 SHA-256，安全解压并检查清单。只把 minimax-code-xtools 目录安装到当前 MiniMax Code Desktop 数据目录的 plugins 下，默认 ~/.minimax/plugins。拒绝链接、越界条目及覆盖已有目录。核对 .minimax-plugin/plugin.json 的名称和版本、hooks 与 miniapp 入口，并报告安装位置和卸载方式。不要改安装文件、配置、数据库和其他插件，不发送消息，不启动模型。若无仓库访问权或需要覆盖已有版本，请先说明。
```

## 数据与边界

- 扩展订阅轮次、工具、用量和面板事件。按需启动的轻应用只申请 `session:read`。本地服务使用宿主分配和鉴权的回环端口。
- 历史列表使用官方接口，最多 50 个可见用户会话。选择请求或消息后才读取对应本机投影。压缩、子任务模型和首响应时间可能缺失。详细口径见[架构](docs/architecture.md)。
- 支持 Claude Code、Codex CLI、Kimi Code、Gemini CLI、OpenCode 和 Cursor 文本记录。只读扫描固定目录。不同版本的记录格式会影响覆盖范围，见[来源表](docs/support.md)。
- 脱敏有遗漏风险。交接前请检查预览。项目记忆、片段、交接文件和诊断导出均保存在本机，没有云端同步。不要把凭据当作片段保存。

## 开发

使用 Node.js 24。`npm ci` 后运行 `npm run verify` 和 `npm run package:check`。有宿主 SDK 时可运行 `npm run check:sdk`。参阅[技术评估](docs/feasibility.md)、[验收记录](docs/acceptance.md)、[路线图](docs/roadmap.md)和[变更记录](CHANGELOG.md)。
