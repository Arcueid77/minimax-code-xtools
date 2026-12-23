# 功能与预警 / Features and alerts

在 **XTools → 设置** 切换运行诊断、Agent 监控、预警、会话导入、项目记忆和提示词。概览的草稿检查跟随提示词开关。安全模式仅保留设置入口。保存后立即生效。恢复默认会保留星标、提示词、笔记与文件。语言、主题可跟随客户端或手动切换。

在 **预警** 中保存规则后手动开启。监测仅在当前聊天、工具箱关闭且页面可见时读取。每 15 秒检查一次，最长 30 分钟。切换会话、达到时限、连续三次失败或点击结束会停止。每条规则可调整阈值和朗读冷却时间，默认冷却 60 秒，可忽略 15 分钟。提示不会取消任务。

| 信号 / Signal | 默认 / Default | 条件 / Evidence |
| --- | --- | --- |
| 缓存骤降 / Cache drop | 30 pp | 同会话同模型，5 分钟内两次请求总输入各不少于 1,000 |
| 单轮用量 / Turn usage | 80,000 | 有完整输入、输出和缓存字段的当前轮次 |
| 重复工具 / Repeated file operation | 4 | 同轮连续同工具和同路径，仅限有路径的文件日志 |
| 无可观察进展 / Inactivity | 180 s | 状态仍在执行，快照中未看到更新 |
| 长工具 / Slow file tool | 90 s | 有可靠起止时间或明确运行状态的文件工具 |
| 子会话 / Child session | 50,000 | 有父级的会话累计用量 |
| 上下文 / Context | 90% | 有可读的上下文用量与窗口大小 |

没有稳定的命令内容与失败配对，桌面版暂不提示同命令连续失败。时间滞后或工具日志不完整可能影响判断，请先检查原会话。

## English

Open Settings to toggle features, safe mode, compact spacing, language and theme. Resetting defaults preserves personal data. Draft checks follow the snippet switch. Start observation explicitly in Alerts after saving rules. It checks the current visible chat every 15 seconds while the toolkit is closed, for up to 30 minutes. A chat change or three failed checks ends observation. Each rule has its own threshold and announcement cooldown, initially 60 seconds. Mute a rule for 15 minutes. Tasks remain under your control.

A cache drop compares two requests within five minutes in one chat and model, each with at least 1,000 input tokens. Repetition requires the same recorded file tool and path in one turn. Snapshot delays can mask progress. Reliable command and failure pairing is unavailable.
