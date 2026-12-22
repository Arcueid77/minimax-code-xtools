# 架构 / Architecture

## 两个入口，一个插件 / One package with two entry points

| 组件 / Component | 职责 / Responsibility |
|---|---|
| `plugin/` | 宿主清单。`hooks/hooks.json` 指向唯一的 `register.tsx`，`package.json#mcode` 声明 Mini App。Host manifests link one TSX module and an on-demand Mini App. |
| `src/hooks/` | 扩展适配器、语义色、原生控件和双语面板。Static SDK calls, semantic tokens, responsive controls and localized views. |
| `src/core/` | 功能生命周期、计量、事件归并、预警、历史摘要、片段与脱敏。Pure lifecycle, measurement, alerting, archive, snippets and redaction logic. |
| `src/node/` | 按需 Node 服务、授权会话投影、本地记忆与来源适配器。Authenticated service, scoped history, local notes and source adapters. |
| `src/client/` | 轻应用界面。外来文本以 DOM 文本节点呈现。The Mini App uses text nodes for untrusted content. |
| `scripts/` | 构建、SDK 类型检查、校验、可逆安装。Build, optional host types, inventory checking and reversible deployment. |

原生扩展受宿主静态扫描约束。`on` 在注册函数顶层声明，`ctx` 调用写在 Hook 或其回调中。`above-prompt` 提供轻量入口，`pane` 调用 `next()` 保留渲染链。`session.start` 注册 `/xtools` 并探测 `ctx.session.usage()`。`turn.start/complete` 以轮次和 Agent 关联，`tool.call/result` 再按调用 ID 配对，`session.measure` 更新主会话上下文与累计值。`ctx.agent.list()` 补充宿主提供的名字、父级和状态。日志中不保存工具输入和输出。面板用 `ctx.prompt.fill({mode:"append", …})` 追加片段。

The extension keeps literal hook registrations and host calls in the SDK adapter. The native pane preserves subsequent renderers. Session, turn, agent and tool identities isolate streams. A new turn for the same agent closes an unfinished predecessor as interrupted. No child model is inferred from the parent. A file warning requires concurrent write-like calls to matching normalized file identifiers. It cannot detect shell writes, aliases or every path spelling.

## 计量 / Measurement

- 扩展的总用量按输入、输出、缓存读与缓存写之和计算。命中率为缓存读除以输入加缓存读写，分母为零或分项缺失时显示不可用。不同提供方口径可能不同，这里不推算费用。阶段内的任务排行只覆盖观测到的轮次。
- `durationMs` 是整轮或工具实测时长。历史 TPS 用同一助手消息的 `output_tokens × 1000 / decode_duration_ms`。首响应优先用明确的 `ttft_ms`，否则只在请求耗时与解码时长同时存在且一致时显示二者差值，并标 `≈`。不拿整轮时长代替解码时长。解码为零或计时明显冲突时拒绝计算。
- 上下文下降不推断为压缩。只显示带显式标记的压缩开始、完成或失败。每页脱敏 JSON 只含请求时间、模型与轮次的短标识、数值和预警分类。短标识用于关联，不能保证匿名。
- Input, output, cache read and cache write are separate counters. The hit-rate denominator is input plus both cache fields. Missing parts remain unknown. Turn and tool elapsed times are measured independently. TPS uses the same assistant message's output and decode duration. A measured TTFT takes precedence over an estimated request-minus-decode difference. Inconsistent timing and missing samples stay unavailable. Explicit compression markers are required. Diagnostic exports contain no chat text. Review even pseudonymous identifiers before sharing.

## 权限与持久化 / Authority and storage

原生层使用 `ctx.state` 隔离会话，`ctx.store` 保留配置、片段和最近 100 条以内的轮次摘要，达到序列化上限时提前淘汰。每条历史摘要最多保留最后 8 个工具。主会话内存最多保留 36 个轮次、每轮最近 20 个工具，空间紧张时优先裁剪旧工具。多个会话同时写入同一摘要键时可能丢失最近一次更新。

The Mini App uses the [compatible session.read spelling](https://code.minimax.cn/docs/miniapp/reference/manifest) for Desktop and standalone CLI readers. The host maps this to `session:read`. No agent execution, tool, connector or navigation-read grant is requested. `context.session.list/get` guard access. The history adapter checks the selected session ID and workspace before querying fixed tables in the local SQLite projection. The snapshot uses a read-only immutable URI, query-only mode and bound values. Uncheckpointed WAL records may be absent. A missing or incompatible projection does not enable broader access.

轻应用服务只绑定 `context.listen`，鉴权由 [Mini App 宿主](https://code.minimax.cn/docs/miniapp/authors/node-runtime) 提供。浏览器使用同源 API，静态文件采用白名单。功能设置在本地页面存储，记忆写入 `context.dataDir/memory-v1.json`，Markdown 在 `handoffs/`，诊断文件以 `diagnostic-` 开头。无额外 MCP 进程。页面使用 `host.ui.subscribe`、`host.composer.append` 和 `host.navigation.open`。发送仍需用户操作。

The Node entry relies on the host loopback guard. Run it only through Desktop. Notes use serialized writes with revision checks and same-directory replacement. The page sends no requests outside its origin. Previously reviewed CLI messages are referenced by opaque handles and a snapshot revision. Session IDs and message text never supply filesystem paths. Long handoffs use exclusive creation in the plugin data directory.

## 构建与测试 / Build and test

`npm run verify` 执行共享代码、服务、轻应用和测试的类型检查，运行回放、DOM 与服务测试，构建插件并验证 ZIP 和安装流程。CI 通过 `npm run package:check` 比较归档和仓库内 ZIP。审核源码变更后，维护者用 `npm run package:stage` 更新交付包和校验文件。CI 的适配器模拟测试不替代真实 SDK 检查。

`npm run check:sdk` separately type-checks native hooks against locally installed authoring declarations. Supply `XTOOLS_SDK` or use the default Windows Desktop installation. The build reads only the type declaration from the archive and stores a temporary copy in ignored `.local/`. Host declarations are excluded from the distributed plugin. To repeat SDK interactions, copy `sdk-tests/native.test.tsx` into `hooks/` of an isolated package copy, then use the host's [extension test tool](https://code.minimax.cn/docs/extension/testing).
