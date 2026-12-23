# MiniMax Code XTools

[项目官网](https://arcueid77.github.io/minimax-code-xtools/?lang=zh) · [English](README.en.md) · [安装与卸载](docs/installation.md) · [隐私与兼容性](docs/support.md) · [验收记录](docs/acceptance.md)

一套给 MiniMax Code Desktop 本地聊天使用的独立开源工具。输入框上方的 XTools 会提醒你注意异常消耗、重复失败和可能的文件冲突。右侧面板可以追查慢工具、查看子任务和插入提示词。轻应用负责回看已保存的轮次、整理项目记忆和接力其他 CLI 会话。

**v0.2.0 · MIT · Desktop 3.1.25 及以上。** 默认本地运行。无需管理员权限、调试端口、模型调用或额外服务。没有遥测，不自动发送或停止任务。

## 从 Git 安装

在 Desktop 插件页选择 **创建 → 轻应用 → 从 Git 仓库导入**，粘贴下面的完整目录网址。

```text
https://github.com/Arcueid77/minimax-code-xtools/tree/main/plugins/arcueid77/minimax-code-xtools
```

预览时核对作者 Arcueid77、插件 ID `minimax-code-xtools` 和版本。轻应用只申请读取用户会话。确认导入并启用后，在本地聊天查看 XTools 或输入 `/xtools`。这是独立项目提供的 Git 安装入口，尚未向官方社区提交。

也可以下载 [插件 ZIP](packages/minimax-code-xtools-0.2.0.zip) 和 [SHA-256 校验文件](packages/minimax-code-xtools-0.2.0.zip.sha256)，选择 GitHub 的 **Download raw file**。校验后退出 Desktop，解压到 `~/.minimax/plugins/`，保留隐藏目录。已有同名插件时先[备份升级](docs/installation.md)。卸载时停用插件，退出 Desktop，把该插件目录移出 plugins。独立 CLI 0.7.9 无法列出这个使用新版权限字段的 Desktop 包。

## 第一次使用

| 你想做什么 | 操作 |
|---|---|
| 找到慢工具或用量突增的轮次 | 点击输入框上方 **XTools → 运行诊断**，展开「工具与轮次」。用「跨会话历史」按项目、模型、时间或异常筛选。 |
| 降低提醒频率 | 在 **预警** 中单独改阈值和冷却时间。提醒出现时可以定位轮次或忽略 15 分钟。[八条规则](docs/feature-management.md) |
| 查看并发任务 | 输入 `/xtools agents`。可查看宿主提供的层级、已观测用量、当前工具和可能同时写入的文件标识。 |
| 用自己的提示词 | 输入 `/xtools snippets`，新建片段「检查 {{目录}} 的并发风险」。填写变量后追加到已有草稿。 |
| 回看自己的需求 | 在原生面板的 **功能与设置** 开启「保存我的需求正文」，之后在 **运行诊断 → 跨会话历史 → 我的需求** 检索和复用。 |
| 收藏最近回复或记录新轮次 | 在本地聊天打开 **MiniMax Code XTools 轻应用 → 运行诊断 → 读取会话**。选择「最近回复」或「观察与回看」。只有主动开启才订阅所选会话，离开观察页就停止。 |
| 整理历史 | 在轻应用的 **运行诊断 → 本地历史 → 导入记录** 粘贴原生面板导出的单页 JSON，或选择自己的 JSON、TXT、Markdown。预览后勾选，存正文需再次确认。[格式与限制](docs/architecture.md) |
| 从其他 CLI 接力 | 选择 **会话导入**，筛项目、预览、勾选消息、检查脱敏结果。超过 6,000 字符时生成本地 Markdown。仅在确认后追加到草稿。 |
| 维护项目记忆 | 收藏可见消息，或手工新建需求、决策、已尝试或放弃的方案。可添加备注、标签、标记已替代和待解决，引用了会话的条目支持回到原会话。 |

## 复制给 Agent 安装

```text
请为当前用户安装 MiniMax Code XTools v0.2.0。从 https://github.com/Arcueid77/minimax-code-xtools 的 main 分支确定提交 SHA，在同一提交的 packages 目录下载 minimax-code-xtools-0.2.0.zip 和同名 .sha256，检查 SHA-256。安全解压到临时目录，拒绝路径越界和链接。核对隐藏清单中的 ID、版本、作者 Arcueid77、hooks 和 miniapp 入口，以及只有 session 读取权限。只把 minimax-code-xtools 目录放到当前 Desktop 用户数据目录的 plugins 下，默认 ~/.minimax/plugins。遇到同名插件先停下，保留用户编辑。不要更改官方安装文件、配置、会话、其他插件或系统权限，不启动模型、不发送消息。报告校验结果、安装位置和卸载方法。
```

## 你的数据

- 不读取 MiniMax 内部数据库、会话文件或账号凭据。轻应用通过官方接口列出最近最多 50 个用户会话，按需读取最近回复。订阅无法补录。工具事件可能缺失。
- 原生面板在诊断开启时默认保留有限的用量和工具摘要。记录需求正文和轻应用保存回复正文各自默认关闭。原生与轻应用独立存储，导入须手动确认。两边的「功能与设置」均可暂停采集或清除历史。
- 按次选择 Claude Code、Codex CLI、Kimi Code、Gemini CLI、OpenCode 或 Cursor 文本记录，仅只读访问相应来源。脱敏可能遗漏敏感内容，请检查后再分享。[来源路径与保留范围](docs/support.md)
- 本地记录没有额外加密。诊断时长包含工具时间，`—` 表示没有可靠数据。没有逐请求 TTFT、TPS 或完整压缩记录。已保存的笔记和导出文件单独保留。

## 参与开发

使用 Node.js 24。运行 `npm ci`、`npm run verify`、`npm run package:check`。本机有 Desktop SDK 时可运行 `npm run check:sdk`。见[贡献说明](CONTRIBUTING.md)、[架构](docs/architecture.md)、[路线图](docs/roadmap.md)、[变更记录](CHANGELOG.md)与[安全反馈](SECURITY.md)。
