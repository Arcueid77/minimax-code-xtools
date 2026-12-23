# 后续版本 / Roadmap

v0.2.0 完成本地历史索引和主动导入。下版优先评估草稿检查和已选记录的 Markdown 批量导出。只有公开接口能提供的内容才计入统计。Version 0.2.0 adds an independent index and explicit imports. Prioritize draft checks and batch export of selected entries next.

| # | 方向 / Area | 建议与边界 / Decision and boundary |
|---|---|---|
| 1 | 多设备任务中心 / Device overview | [远程控制](https://code.minimax.cn/docs/code/automation/remote-control) 已支持手机跟进桌面任务。先等受支持的跨设备目录，避免重复任务控制。Wait for an authorized device catalog. |
| 2 | 跨会话全文检索 / Full-text search | [官方历史页](https://code.minimax.cn/docs/code/workflows/tasks) 已提供任务搜索。仅补足代码块和终端输出覆盖，须先解决输出中的凭据及删除传播。Evaluate gaps in code and terminal indexing after privacy controls. |
| 3 | M Plan 趋势 / Quota forecasts | [官方用量页](https://code.minimax.cn/docs/code/account/usage) 已展示套餐与余量。当前 session 计数不能代表套餐扣减，等明确的配额事件。No conversion from token counts to plan charges. |
| 4 | 批量 Markdown / Batch Markdown | 可从显式选择、按会话预览、小批次和撤销记录起步。只处理用户获准读取的会话。Require per-session selection, previews and an export manifest. |
| 5 | 草稿检查 / Draft checks | 下版候选。用 `ctx.prompt.read` 在手动操作时检查文本，不保存内容、不发送。附件内容仍不可见。Explicit text-only checks with no persistence. |
| 6 | WebDAV | 暂缓。将来仅允许非敏感设置白名单，单独授权和密钥保管，不同步内容。Defer until isolated credentials and an opt-in allowlist exist. |
| 7 | 通知与 Webhook / Notifications | 优先用[宿主通知权限](https://code.minimax.cn/docs/miniapp/reference/manifest)。外发另行授权，仅允许汇总字段。Prefer host notifications. Never send webhooks by default. |
| 8 | 多项目写入冲突 / Cross-project writes | 先验证工作树与路径别名，再做跨会话相关性分析。禁止锁文件或干预任务。Validate worktree identity first. No file locking or task control. |
| 9 | 本地索引 / Local index | 已完成。原生扩展分组记录轮次，轻应用增量写入自有 SQLite，正文和统计独立清除。Shipped with separate native storage and an incremental Mini App database. |
| 10 | 跨设备统计 / Aggregate metrics | 暂缓。需要明确设备授权、去重、保留期和删除协议。Ship only after opt-in, deduplication, retention and deletion policies are defined. |

所有版本都不通过修改客户端、抓取账号凭据或替用户授权来获取能力。No client patching, credential scraping or implicit authorization.
