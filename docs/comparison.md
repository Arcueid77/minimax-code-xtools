# 桌面能力对照 / Desktop feature comparison

本页记录技术取舍。只比较公开功能说明和本机可阅读的架构，相关仓库没有作为依赖打包。许可证适用于各自项目，XTools 的实现独立编写。

| 参考项目 | 对应的 v0.3.0 能力 | 尚未覆盖或有意保留的边界 |
| --- | --- | --- |
| [Kimi Code XTools](https://github.com/Arcueid77/kimi-code-xtools) · MIT | 独立启动、左侧工作区、本机待处理筛选、请求与缓存趋势、消息书签、24 种会话来源和跨会话摘录 | 受限于可见会话。没有远程主机、远程审批、终端、开机启动、完整回退或原生历史重建。支持合并 Markdown，尚无分会话 ZIP 重试。 |
| [Agy PowerTools](https://github.com/WhiteBr1ck/agy-powertools) · MIT | 本机用量热力图、时间和模型筛选、主题密度、局部查找、上下文数值、草稿辅助 | 不读取账号凭据，不更换网络设置，不注入自定义脚本，不自动翻译。未做远端汇总、额度预测和自定义主题包。 |
| [CodexPlusPlus](https://github.com/BigPizzaV3/CodexPlusPlus) · AGPL-3.0 | 左栏工作区、本地用量和请求分析、导出摘录、功能开关 | 仅参考公开功能说明。没有供应商聚合、路由重写、桌面控制转发、多开或缓存清理。 |

## 来源对照

原有 Claude Code、Codex CLI、Kimi Code、Gemini CLI、OpenCode 和 Cursor。增加 WorkBuddy、CodeBuddy CLI、GitHub Copilot CLI、OpenClaw、Antigravity、Grok Build、DeepSeek Harness、Qoder CLI、Oh My Pi、Claude Desktop Cowork、Qwen Code、Pi、Factory Droid、Cline、Mistral Vibe、ZCode、Hermes Agent 和 Goose。

来源数量相同不代表格式集合完全一致。Cursor 仅限文本记录。MiniMax 本机历史由诊断页单独处理。交接会生成可审阅的摘录，并保留原始文件。

## English

The comparison is based on documented behavior and available local architecture. The implementation is independent. Priorities include left navigation, portable launch, on-demand local analysis, session handoff and draft preservation. Account changes, provider routing, remote administration, persistent background services and destructive history changes are outside this build. No external project code is bundled.
