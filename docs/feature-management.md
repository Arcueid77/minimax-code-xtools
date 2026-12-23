# 功能管理 / Feature management

输入框上方的 **XTools → 功能与设置** 控制原生预警、诊断、Agent 监控和提示词。轻应用的 **功能与设置** 单独控制历史诊断、导入和项目记忆。两处都有安全模式。重置恢复默认开关和阈值，保留已保存的内容。只想完全停用时使用 Desktop 的插件开关。

The native pane controls alerts, diagnostics, agents and snippets. Mini App settings control history, handoff and memory. Each surface has safe mode and a reset that preserves user content. Disable the plugin in Desktop to stop both surfaces together.

| 规则 / Rule | 默认值 / Default | 触发条件 / Evidence |
|---|---:|---|
| 缓存骤降 / Cache | 30 pp | 同一主模型 5 分钟内相邻成功轮次，两个样本各至少 1,000 输入。Adjacent successful main turns on one model within five minutes, at least 1,000 input tokens each. |
| 单轮 / Turn | 80,000 | 主轮次总用量。Main turn token sum. |
| 重复调用 / Repeat | 4 | 同轮连续相同工具与参数指纹。Consecutive identical tool and argument fingerprints. |
| 连续失败 / Failure | 3 | 同一命令或调用连续报错，授权拒绝和成功都重置。Identical invocations ending in errors. Success and permission denial reset the streak. |
| 无进展 / Idle | 180 s | 运行中无工具且未收到进展事件。No progress event while running with no open tool. |
| 慢工具 / Slow tool | 90 s | 未结束工具的观测时长或结果报告的耗时。Observed open duration or reported tool duration. |
| 子任务 / Child | 50,000 | 子 Agent 单轮可见用量。Reported usage in one child turn. |
| 上下文 / Context | 90% | 主会话的测量值。Measured main-session percentage. |

每条规则可独立关闭，阈值和冷却时间使用正整数，百分比上限 100。默认冷却 60 秒。选择「忽略」在本会话中静音该规则 15 分钟。没有自动中断、重试或收费总结。工具参数摘要只用于当前会话的匹配。

Each rule accepts a positive integer threshold and cooldown, with percentages capped at 100. Default cooldown is 60 seconds. Mute suppresses one rule for 15 minutes in the current session. Alerts never invoke stop, retry or paid summarization.

## 记录与删除 / Recording and erasure

原生「功能与设置」可以分别启停用量摘要和需求正文，后者默认关闭。暂停和恢复默认不会删除已保存数据，清除分两次点击确认。轻应用需选择一个会话后主动点击开始记录，保存正文另行勾选，离开或隐藏页面会停止。轻应用设置里可以清除本地统计、正文或全部记录。清除会停止该轻应用所有窗口的观察，保留项目记忆、片段和导出。

Native summary and prompt retention are independent. Prompt text is off by default. Pausing or resetting preserves saved rows. In the Mini App select a chat, choose whether to save replies and start recording. Leaving or hiding the page stops it. Clearing the local index stops all active observers. Project memory, snippets and exported files are independent.

## 兼容与清理 / Lifecycle

`FeatureManager` 按依赖顺序启用轻应用模块，检查页面请求能力并隔离初始化失败，缺少会话权限时仍支持本地导入，停用时逆序清理。原生 Hook 必须静态登记，执行时读取同一套功能配置规则。打开面板不启动外部进程。关闭面板丢弃编辑态，已有片段仍保留。运行中只设一个 10 秒检查定时器，空闲后自行释放。宿主回收激活时释放订阅。轻应用离开页面时取消请求并注销主题订阅，进程结束时关闭监听和数据库连接并清空临时缓存。

The manager starts Mini App features in dependency order, isolates failed probes and cleans up in reverse. Native hooks have static registration and use runtime gates. Draft edits in the pane are transient. The active-turn timer checks every ten seconds and releases itself after work stops. The host owns activation subscriptions. Page teardown cancels requests and the preference listener. Service disposal closes sockets and the database and drops transient caches.
