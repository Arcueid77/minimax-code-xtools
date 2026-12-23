# 支持范围 / Support

## 找不到入口

- 确认通过 **Launch.cmd** 打开，并留着启动窗口。若提示已有实例，保存工作并从托盘退出后重试。旧插件页没有桌面版入口。
- 进入聊天主窗口，展开左栏或查找 X 图标。Ctrl + Alt + X 仅在识别到导航区域后生效。登录页、外部网页、迷你聊天窗口不挂载。
- 若新版客户端结构改变，退出后用原快捷方式启动。反馈版本号、系统、复现步骤和模拟数据即可。请勿附调试端点、真实路径、源码或对话。

## 数据范围

- 快照读取本机 runtime-state.sqlite 当前主文件，跳过 WAL。只接受已加载的会话。诊断一次最多 100 个，明细限最近 1,000 条请求，每页 20 条，消息每页 12 条。程序不会扫描其他账号目录。快照变化、缺少字段或版本不匹配可能导致请求失败。
- Token 总数为未缓存输入、缓存读取、缓存写入与输出的合计。命中率按缓存读取占总输入计算。TPS 仅基于实际解码耗时。没有直接 TTFT 时，只有请求和解码时间均可靠才显示差值估算。整轮时间是接收到完成的间隔。没有用整轮时间估算生成速度。
- Agent 树上限 150 个会话，读取最近 300 条文件工具日志、500 条请求和 200 条轮次记录。仅在不同会话对相同文件的有效写入时间重叠时提醒。尚无完整工具事件、可靠命令失败关联或停止重试权限。
- 消息搜索针对本机 user 与 assistant 的可读正文和代码。不会重建历史或扫描全部终端日志。跨会话多选导出为一份脱敏 Markdown，最多 100 条且受桥接大小限制，过大时分批。脱敏 JSON 仅包括请求页指标和替代标识。
- 交接支持 24 个来源，名单见 [sourceNames](../src/core/sources.ts)。Cursor 仅支持本机文本记录。各来源格式均以合成样本测试，实际安装路径、版本与数据可用性会影响结果。短摘录追加到草稿，超过 6,000 字符写入本地 Markdown 并给出路径。追加失败请核对原草稿后再复制。
- 个人提示词 JSON 最多 100 项，合计不超过 9,600 字符。标签与备注可搜索。本地路径不应出现在公开报告中。

## English

Use Launch.cmd after quitting all existing Desktop instances. Look for XTools or its X icon inside the main chat sidebar. If the host changes, use the original shortcut. Report versions and synthetic reproduction steps only.

Diagnostics covers up to 100 current and loaded local sessions, with the latest 1,000 requests, 20 per page and 12 messages per page. Snapshots exclude WAL data. Missing values show a dash. Cache hits use cache reads divided by total input. TPS uses decode duration only. An estimated TTFT uses request duration minus decode duration where both are reliable. Turn time measures acceptance to completion.

Agent trees cover up to 150 sessions, 300 file tool records, 500 recent requests and 200 turn records. Overlap alerts compare intervals for the same file across different sessions. Terminal-wide search, command failure pairing and task controls are unavailable. Search targets readable user and assistant text including code. Export at most 100 selected messages per batch within the bridge size limit. Long handoffs become Markdown files above 6,000 characters. The 24 adapters use synthetic test data. Real client formats may differ.
