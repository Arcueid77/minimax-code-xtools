# Changelog / 变更记录

## 0.2.0 · 2026-12-23 · 社区版 / Community build

- 移除宿主内部数据库和会话文件访问。改用官方会话读取、按需观察和自有本地历史。Replaced the internal Host reader with official session APIs and a plugin-owned history index.
- 原生用量和需求正文分开控制，正文默认关闭。新增手动交换 JSON、历史文件预览、勾选保存、去重和分类清除。Added opt-in prompt history, reviewed imports, deduplication and selective erasure.
- 移除无可靠来源的逐请求计时和旧会话回溯。Previous turns are not replayed. Request-level TTFT and TPS remain unavailable.
- 包内附完整源码、双语说明和 catalog，支持按目录从公开 Git 安装。CI 核对源码、ZIP、Git 目录和官方社区规则。Self-contained Git import, reviewed ZIP and upstream community validation in CI.
- 采用 Desktop 的分组权限，只声明读取会话。Standalone CLI 0.7.9 omits this Desktop package.

## 0.1.0 · 2026-12-22 · 私有验收 / Private acceptance build

- 原生状态栏、侧栏与 `/xtools`。Native prompt strip, pane and slash command.
- 八类独立预警、观测轮次历史、工具诊断与子任务用量排行。Eight configurable warnings, recorded turn history, tool diagnostics and child-agent rankings.
- 按需轻应用，提供请求计时、缓存趋势、消息定位和脱敏导出。On-demand Mini App for request timing, cache trends, source navigation and redacted reports.
- 六种本地 CLI 来源、勾选式交接和 Markdown 文件。Six local CLI readers, selective drafts and Markdown handoffs.
- 项目记忆、历史需求与变量片段。Project memory, past prompts and variable snippets.
- 双语界面、安全模式、安装清单、备份式升级和跨平台构建校验。Bilingual UI, safe mode, file inventories, reversible upgrades and cross-platform build checks.

未创建公开发布或 Git 标签。No GitHub Release or version tag.
