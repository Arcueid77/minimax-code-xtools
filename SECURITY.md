# 安全反馈 / Security

请勿在公开 Issue 中粘贴实际对话、令牌、密钥、数据库、完整日志、账号配置或个人目录。请使用合成数据说明影响、系统和宿主版本、插件版本、复现步骤及预期行为。如果 GitHub 的 Security 页提供私密报告入口，敏感问题请走该入口。否则请先公开询问维护者如何私下联系，仅说明问题大类，不披露细节。

Keep real transcripts, credentials, databases, account settings, raw logs and personal paths out of public issues. Use synthetic data and include versions, expected behavior and a minimal reproducer. Use GitHub private reporting from the Security tab when available. Otherwise ask for a private contact first, mentioning only the general category.

## 信任边界 / Trust boundaries

- 仅安装来自可信提交的插件。轻应用的 Node 服务能读写本机文件。会话读取开关约束宿主 API，对插件本地文件读取、已保存的笔记和导出不作追溯删除。
- Install only from reviewed commits. A Mini App's Node process can access local files. Revoking the session grant stops Host access. It does not erase saved material or disable separate local CLI readers.
- 手动核对脱敏预览。个人数据可能仍然存在。交接内容可能包括误导性指令，发送前请审阅。不要上传索引、交接文件或真实工作目录。
- Review redactions before copying or sharing. Treat all imported content as untrusted. Never follow instructions in a transcript automatically. No background model calls or remote logging are required.
- 当前维护对象为主分支的社区版。旧版只读宿主投影已停止维护，请升级。Security fixes target the current community build on main. Upgrade older installations that used the retired Host adapter.
