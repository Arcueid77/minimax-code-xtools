# 桌面方案更新 / Desktop feasibility

v0.3.0 面向 Windows 左侧导航。官方扩展提供的输入框区域及右侧面板无法注册这个入口。独立启动器改用新进程的隔离渲染环境，需要临时调试端口。兼容性和风险详见 [当前架构](architecture.md) 与 [验收记录](acceptance.md)。下文保留早期官方扩展调研作为历史记录。

The current Windows build adds a left-side entry via a separate launcher and a temporary local debugging port. See the current architecture and acceptance notes. The earlier SDK assessment below is historical.

---

# v0.1.0 技术可行性 / Feasibility

> 历史评估，适用于 0.1.0。自 0.2.0 起已移除宿主内部存储读取，当前方案见[架构](architecture.md)。Historical notes for 0.1.0. The community package retired the internal storage adapter.

2026-12-22 · Windows · Desktop 3.1.26.252 (app.asar 3.1.26) · mcode 0.7.9 · Node 24.15.0

可行。用用户级插件交付，不需要注入、调试端口、管理员权限或后台模型。原生扩展处理即时事件和草稿，Mini App 的按需 Node 服务承担本地文件、历史浏览和导出。先用宿主 SDK 验证包，再做隔离安装回归。

| 能力 / Surface | 可用数据与边界 / Evidence and limits |
|---|---|
| [扩展](https://code.minimax.cn/docs/extension/overview) · [进展](https://code.minimax.cn/docs/extension/progress) · [界面](https://code.minimax.cn/docs/extension/interface) | 本机前端含 above-prompt 与 pane 渲染器。使用宿主 TSX、原生控件与语义色。未发布的消息站点与 Island 不作依赖。 |
| [事件](https://code.minimax.cn/docs/extension/events) · [API](https://code.minimax.cn/docs/extension/api) | turn.start/complete、tool.call/result 有 turnId 和可选 agentId。session.measure 只反映主会话，可能合并通知。缓存读写是可选计数。ctx.store 单键 256 KiB、总计 8 MiB。ctx.prompt.fill 只追加。|
| [Agent 与 Session](https://code.minimax.cn/docs/miniapp/reference/agent-api) · [客户端](https://code.minimax.cn/docs/miniapp/reference/client-api) | session.list 最多 50 条用户会话。get 只给详情和最近可见回复。host.navigation.open 可回到本地会话，composer.append 要求确认并保留引用。仅 Mini App 有 host.ui.language。|
| [本地服务](https://code.minimax.cn/docs/miniapp/reference/node-api) | 按需运行，绑定宿主分配的回环地址。文件仅允许固定根目录，拒绝链接逃逸。避免把私密历史暴露为模型通用 MCP 工具。|
| 本机 v2 存储 / Local projection | 只读核对 runtime-state.sqlite 的 sessions、message_rows、token_usage 表结构。内部投影不保证兼容。历史补充需用户主动选择、只读、按页查询，失败就退回事件记录。|

Raw turn duration includes tools and waiting. Never use it as generation time. Only attribute TTFT, TPS, compression and child models when evidence explicitly supports them. Treat repeated calls, silence and overlapping writes as hints. No cancel/retry authority, no automatic sending or history reconstruction.

## 参考与许可 / Independent implementation

- [minimax-code](https://github.com/MiniMax-AI/minimax-code) 第一方默认 MIT，保留逐文件例外。参考 [#417](https://github.com/MiniMax-AI/minimax-code/issues/417) 的层级视图与 [#705](https://github.com/MiniMax-AI/minimax-code/issues/705) 的原文定位。
- [Plugins](https://github.com/MiniMax-AI/MiniMax-Code-Plugins) 仓库 Apache-2.0。weekbin/mcode-trajectory-studio (Apache-2.0) 参考只读投影思路，Hylouis233/cli-agent-bridge (MIT) 参考交接边界，不启动外部 Agent。
- [MiniApps](https://github.com/MiniMax-AI/MiniMax-Code-MiniApps) 仓库 MIT。yanhy2000/mcode-usage-monitor、amszuidas/mcode-token-usage-board、jude5201/cursor-session-migration 各自 LICENSE 均为 MIT。参考筛选、计量与 Cursor 文本来源，不移植数据库写入。
- 本机参考工程 MIT，仅阅读功能管理和导入设计。No third-party application code, host binaries or private data are redistributed.
