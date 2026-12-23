# 兼容性、隐私与问题排查 / Support

面向 MiniMax Code Desktop 本地聊天。首版验证平台是 Windows。宿主内置 Node 需要 `node:sqlite` 才能访问 OpenCode 与本地索引。源码开发使用 Node.js 24。远程会话、云端聊天、自定义 CLI 路径和其他操作系统的桌面界面未验收。

The supported surface is a local Desktop chat. Windows was used for host checks. OpenCode and the local index require `node:sqlite` in the host runtime. Development uses Node 24. Remote chats, cloud sessions, custom CLI locations and other Desktop operating systems remain unverified.

独立 CLI 0.7.9 不会列出采用 `permissions.session` 的插件。本项目面向 Desktop。Standalone CLI 0.7.9 omits packages using this modern grant. Use Desktop.

## 来源 / Sources

| CLI | 固定相对目录及格式 / Paths relative to home | 边界 / Limits |
|---|---|---|
| Claude Code | `.claude/projects/*/*.jsonl` | 用户和助手文本，忽略旁支、工具结果和思考块。Visible user and assistant text only. |
| Codex CLI | `.codex/sessions/YYYY/MM/DD/rollout-*.jsonl`、`.codex/archived_sessions/` | `response_item.message`，避免事件镜像重复。No duplicate event stream. |
| Kimi Code | `.kimi-code/sessions/*/*/agents/main/wire.jsonl`、`.kimi/sessions/*/*/context.jsonl` | 支持追加消息。检测到切支时拒绝混合历史。Switched branches are rejected. |
| Gemini CLI | `.gemini/tmp/*/chats/session-*.json`、同名 JSONL | 支持 messages 数组和简单消息行。回退或补丁日志不导入。No patched or rewound logs. |
| OpenCode | `.local/share/opencode/opencode.db` | 只读 SQLite，兼容 session_message/session_part 和 message/part。无旧版散文件支持。Database only. |
| Cursor | `.cursor/projects/*/agent-transcripts/` 下的 JSONL 或 TXT | 兼容一级子目录。仅处理可读文本，实验性。No private editor database access. |

- 只有主动选择来源才建立索引。每来源最多 3,000 个候选，目录遍历设预算，列表每页 20 项。重新读取时复用未变文件的项目摘要。项目字段来自受限文件头或本地目录标识。部分来源只提供项目哈希。列表按标题、ID 或项目查找，选择会话后再搜索正文。
- 预览保留最近 2,500 条或约 150 万字符以内的正文，最多缓存 3 个会话。单行或单对象超过 200 万字符会跳过。单条预览超过 32,000 字符会截断。每次最多选择 250 条。文件变化后应刷新并重新选择。不同 CLI 的隐藏指令、二进制附件、工具状态和思考过程不会原样迁移。
- 索引拒绝符号链接、目录联接和多硬链接文件。来源使用只读句柄并检查文件身份。凭据、私钥、Bearer、部分家庭目录等通过模式处理。无法识别所有密钥、跨消息分割的凭据或业务机密。交接前务必人工复核。导出的 JSON 和 Markdown 不会自动删除。
- On-demand catalogs keep up to 3,000 candidates per source with bounded traversal and 20 results per page. Search titles or project identifiers first, then search the selected transcript. Preview keeps at most 2,500 messages or roughly 1.5 million characters, with three cached sessions. Very large records may be dropped or clipped. A handoff accepts up to 250 selections. Refresh after changes. Links and multi-linked files are rejected. Pattern redaction cannot guarantee that all secrets are removed. Review the result before sharing. Generated files persist locally.

## 排查 / Troubleshooting

| 现象 / Symptom | 检查 / Check |
|---|---|
| 没有入口 / Missing controls | 检查目录是否多套一层、隐藏清单是否在、客户端版本与插件开关。重新进入本地聊天。Check nesting, hidden manifest, Desktop version and enabled state. Reopen the chat. |
| 读不到历史 / History unavailable | 检查插件的会话读取开关，试「最近回复」。只有观察期间完成的轮次才会保存。Check session permission, try Last reply and start recording for future turns. |
| 统计有空值 / Missing measurements | 轻应用的会话订阅没有 Token 和解码时长。可手动导入原生面板的用量摘要。Session observation has no token or decode counters. Import native turn summaries for usage. |
| 追加失败 / Append unconfirmed | 先检查输入框，再决定是否重试。确认处于本地可写聊天。Check the actual composer before retrying in a writable local chat. |
| 片段无法保存 / Snippet limit | 单条正文最多 6,000 字符，库最多 100 条且 JSON 不超过 9,600 个 UTF-16 码元。JSON 在面板复制或粘贴，重复 ID 整批拒绝。Up to 100 items within 9,600 serialized units, 6,000 per body. Duplicate IDs reject the import. |
| 停止采集 / Disable | 分别打开两处安全模式，或直接停用插件。Enable safe mode on both surfaces or disable the plugin. |

反馈问题请只附版本、来源、失败步骤和先行检查过的诊断数据。不要上传原始对话、数据库、账号配置、私人路径或令牌。Report versions, source, reproduction steps and reviewed diagnostics. Never post transcripts, databases, credentials or private paths.
