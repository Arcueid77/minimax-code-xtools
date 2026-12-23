# 安全反馈 / Security

请勿在公开 Issue 中粘贴实际对话、令牌、密钥、数据库、完整日志、账号配置或个人目录。请使用合成数据说明影响、系统和宿主版本、插件版本、复现步骤及预期行为。如果 GitHub 的 Security 页提供私密报告入口，敏感问题请走该入口。否则请先公开询问维护者如何私下联系，仅说明问题大类，不披露细节。

Keep real transcripts, credentials, databases, account settings, raw logs and personal paths out of public issues. Use synthetic data and include versions, expected behavior and a minimal reproducer. Use GitHub private reporting from the Security tab when available. Otherwise ask for a private contact first, mentioning only the general category.

## 信任边界 / Trust boundaries

仅在可信 Windows 电脑使用核对过的包。启动器会给新启动的 Desktop 开启随机回环调试端口，核对监听 PID，并把本地接口限制在聊天主框架的隔离环境。调试端口本身有很高权限，其他本机程序仍可能连接。不要转发、共享或在多人共用环境启用。关闭终端不能保证关闭端口，需完全退出 Desktop。

Use reviewed builds on trusted Windows machines only. The launcher verifies the loopback listener against its child PID and restricts its data bridge to the isolated main chat frame. Other local processes could still connect to the privileged debugging port. Do not forward or share it. Quit Desktop completely to close the port, including after startup errors.

诊断使用只读快照。数据库、工具日志、来源记录和交接文本都可能包含敏感数据或误导指令。规则脱敏无法覆盖全部格式。本地设置、笔记和文件没有额外加密，发送或分享前请检查内容。

Treat snapshots, tool records and excerpts as sensitive, untrusted data. Redaction is best effort. Preferences, notes and saved files have no additional encryption. Review content before sending or sharing it. No telemetry, background inference, account changes or automatic sending.
