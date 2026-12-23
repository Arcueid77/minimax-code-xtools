# 架构 / Architecture

## 一个包，两个入口 / One package, two surfaces

| 组件 | 职责 |
|---|---|
| `plugin/` | 清单、双语目录和包内说明。Manifest templates, catalog and package READMEs. |
| `src/hooks/` | 静态注册原生事件、状态栏、面板与命令。Native extension adapter, prompt strip, pane and commands. |
| `src/core/` | 预警、指标、功能开关、记录、片段和脱敏。Policies, measurements, storage partitions, snippets and redaction. |
| `src/node/` | 按需回环服务、官方会话订阅、插件索引、导入与笔记。On-demand service, scoped observation, private index, local readers and notes. |
| `src/client/` | 键盘可用的轻应用页面。Keyboard-accessible Mini App using DOM text nodes for untrusted content. |
| `plugins/arcueid77/minimax-code-xtools/` | 自动生成并核对的可安装目录。Reproducible self-contained Git import folder. |

原生层使用 [Extension API](https://code.minimax.cn/docs/extension/api) 和[官方事件](https://code.minimax.cn/docs/extension/events)。`above-prompt` 和 `pane` 提供入口，`next()` 保留其他插件，`ctx.prompt.fill` 仅追加。轮次通过 turnId 与 agentId 关联，工具另按 toolCallId 配对。空闲时释放定时器。重复调用、长时间无进展、并发写同一文件均属于提示，不能识别所有 shell 写入或路径别名。

The extension uses `ctx.state` for the active session and `ctx.store` for configuration, snippets and bounded history. It combines `turn.start/complete`, `tool.call/result`, `session.measure`, `ctx.session.usage()` and `ctx.agent.list()`. Missing child models are not inferred. Overlap detection compares normalized identifiers for concurrent write-like calls. Idle timers stop when no turn is active.

## 两套记录 / Independent histories

- 原生面板按会话短标识分入 12 组，一次事件只更新一组。每组最多 100 条用量摘要和 100 条需求，分别受 56,000 和 48,000 个序列化字符限制，可能提前淘汰。每条摘要最多包含最近 8 个工具及错误分类。并发写同组可能丢失更新。主会话需求正文需独立开启，截取脱敏后的前 4,096 字，不保存附件。缺失的事件无法补录。
- 轻应用只有 [session 读取权限](https://code.minimax.cn/docs/miniapp/reference/agent-api)。按需列出最近最多 50 个可见用户会话，`session.get` 核对目标和最新回复。点击记录后仅订阅这个会话的 `session.observe`，连接断开或离开页面时取消。同一会话最多一个订阅，所有窗口共用最多四个。每个完整轮次按勾选项写入状态、模型、已观察到的工具次数或最终回复。工具进度可能被宿主合并或丢弃。错过开始事件时不建立伪造记录。
- 轻应用读取已观察的记录前再次核对会话权限。用户主动导入的独立记录无需会话授权。两者均在 `context.dataDir/history-v1.sqlite` 内，受 10,000 条总上限及 SQLite 页数限制。按写入顺序淘汰旧记录，按时间分页展示，每页 12 条。旧会话不在官方列表时，可能无法从界面回看其订阅记录。可以在设置清除。
- 原生扩展与轻应用没有共享私有文件。复制导出页是用户操作。导出的本地交换数据含项目和模型名，导出需求时含脱敏正文。轻应用的「导出本页脱敏统计」输出另一个格式，只包含数值、分类和短标识。短标识不保证匿名。

Native history has 12 partitions per category, up to 100 entries each within character budgets. Concurrent writes in one partition can lose updates. The native pane keeps at most 36 live turns, 20 recent tools per turn and eight in each archived summary. Prompt capture is explicitly opt-in and limited to 4,096 redacted characters. No attachment content is saved.

The Mini App rechecks the selected conversation before showing its observed history. Only turns seen from start through finish are recorded. A per-view stream ends on disconnect, loss of access or navigation. No polling or missed-event replay. The latest 50 chats are discoverable, so older observed records may no longer be reachable through the list. Imported entries remain separately searchable offline. The shared 10,000-entry database keeps the newest insertions subject to its storage limit. The exchange format can include project names and text. Numeric exports exclude message bodies and use pseudonymous identifiers.

## 导入示例 / Import format

轻应用的「本地历史」接受原生面板生成的 `xtools/1` JSON、单段文本或以下 JSON。手动导入请填项目名，`at` 可省略，单位为毫秒。只接受 user 和 assistant。文件每次最多 120 KB、100 条记录，单段正文最多 32,000 个字符。预览脱敏后勾选条目，保存正文需再勾选一次。每个预览五分钟内可确认一次。导入不写入宿主会话。

```json
{
  "messages": [
    { "role": "user", "text": "检查新建工作区中的只读权限" },
    { "role": "assistant", "text": "Add a test for a read-only workspace." }
  ]
}
```

Use the project field for manual imports. Accepts one plain text or Markdown excerpt, the JSON above, or one native `xtools/1` page. Optional `at` uses Unix milliseconds, defaulting to import time. Review up to 100 rows and 120 KB per file, with 32,000 characters per message. Confirm selected text separately. An opaque preview expires after five minutes. Imports never add a conversation to Desktop.

## 计量与边界 / Measurements and trust

Token 合计为输入、输出、缓存读和写之和。命中率为缓存读除以全部输入（含缓存读写）。任何必需项缺失时返回不可用。耗时含工具与等待。只读官方事件没有可靠的解码时长和压缩标记，无法提供逐请求 TPS、TTFT 或压缩年表，不通过上下文下降推断压缩。

The sum requires input, output, cache read and cache write. The cache share uses all input including cache reads and writes. Missing counters remain unknown. Elapsed time includes tools and waiting. Host events do not supply per-request decode timing or a reliable compaction log. No TTFT or TPS is inferred from a complete turn.

[宿主](https://code.minimax.cn/docs/miniapp/authors/node-runtime)为按需 Node 服务分配回环地址并鉴权。服务使用固定路由、参数化查询、独占创建的导出文件和只读外部来源。笔记写入 `memory-v1.json`，使用串行队列、版本检查和临时文件替换。所有用户数据仅保存在本机。详见[兼容性](support.md)。

Desktop authenticates the on-demand loopback listener. Static files and API routes are allowlisted. Imports use fixed read-only roots. Notes use revision checks, serialized writes and same-directory replacement. No external servers or paid models are involved.
