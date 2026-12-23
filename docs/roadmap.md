# 后续工作 / Roadmap

## 优先验收

- 真实 Windows Desktop 验收展开和折叠左栏、系统托盘、编辑器撤销与文件引用、升级重载及权限变化。
- 用经授权的脱敏样本逐项确认来源格式、缓存字段含义、子任务状态和工具日志覆盖率。
- 改善快照时效、命令失败关联与上下文分类。只有确认可观测数据后再开放新指标。

## 已评估的增强

| 能力 | 当前取舍 |
| --- | --- |
| 多设备任务中心、远程审批 | 需要受信设备身份、权限与撤销，保留官方流程 |
| 正文、代码和终端检索 | 已支持已加载会话的可读正文和代码，终端日志待独立授权 |
| M Plan 额度预测 | 缺可靠额度来源，不能从 Token 反推 |
| 跨项目 Markdown | 支持勾选多会话合并导出，后续评估拆分文件 |
| 草稿敏感检查 | 提供本地手动检查，不自动拦截发送 |
| WebDAV 配置、通知与 Webhook | 需独立授权、目的地校验和敏感内容隔离 |
| 并行文件冲突 | 有路径和时间的本机变更日志已支持，不做修改或合并 |
| 历史索引、跨设备数值汇总 | 先验证快照性能。持久索引、去重、删除与跨机传输需要独立设计 |

## English

First validate the live Windows sidebar, tray behavior, draft undo, attachments and upgrades. Check real source formats with approved redacted examples. Improve snapshot freshness, context detail and command attribution when evidence is reliable. Remote control, account routing, WebDAV, webhooks and cross-device aggregation require additional privacy and permission work. Plan balances cannot be inferred from token usage.
