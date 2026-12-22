# v0.1.0 验收记录 / Acceptance record

2026-12-22 · Windows · Desktop 3.1.26.252 · extension SDK 0.1.0 · mcode 0.7.9 · Node 24.15.0

[构建提交 c213395](https://github.com/Arcueid77/minimax-code-xtools/commit/c213395fd84a792df086a3681ec81ab4bcbe0fc3) · [Windows 与 Linux 回归](https://github.com/Arcueid77/minimax-code-xtools/actions/runs/51017447300) · [安装包](../packages/minimax-code-xtools-0.1.0.zip) · [校验文件](../packages/minimax-code-xtools-0.1.0.zip.sha256)

| 层次 / Layer | 已验证 / Verified |
|---|---|
| 源码 / Source | TypeScript、宿主 SDK 类型检查、30 项自动化测试、2 项打包测试通过。Type checks, 30 automated cases and 2 package checks passed. |
| 持续集成 / CI | Windows 与 Linux 从锁文件安装，重新构建并逐字节验证仓库内的 ZIP。两端均通过。Both runners reproduced the checked-in ZIP. |
| 安装 / Installation | 使用用户插件目录，升级前备份了本次早期构建。新包 21 个载荷文件与清单一致。Desktop 的本地扫描器解析了扩展与轻应用，零诊断，仅有 `session.read`。`mcode plugin list --json` 列出插件。The user installation matched the inventory. Both readers recognized it. |
| 官方扩展测试 / SDK harness | 在隔离目录使用已安装 Desktop 的编译器、静态检查和测试 Worker。3 个用例通过，覆盖状态栏、命令、面板、片段追加、模拟轮次与子任务。Three host-runner tests passed with simulated events and composer. |
| 轻应用进程 / Mini App process | 使用本机 Desktop 的 Node 适配器加载安装副本，复核包摘要，隔离数据目录并关闭 Agent 和会话授权。未授权请求返回 401，授权的 HTML、JS、CSS 均返回 200。测试书签写入和读取成功，拒绝会话时安全返回，进程退出已确认。The official adapter started and stopped the installed payload with isolated data and denied session grants. |
| 本地样本 / Local formats | Claude、Codex、Kimi 在本机只读抽查获取到可预览文本。OpenCode 本机库为空，非空数据用合成库。Gemini、Cursor 仅合成样本。No conversation text is included here. |
| 模拟与性能 / Simulation | 包括正常、错误、取消、中断、并发、缓存缺失、预警、草稿、路径防护、超大行、4,800 条消息、600 个文件、模拟窄屏 DOM、双语和深浅主题。Simulated DOM and synthetic workloads exercise behavior, without visual acceptance. |

## 仍需窗口验收 / Interactive checks still open

按本次范围没有使用 Computer Use、打开客户端窗口、发送真实消息或运行付费模型。没有在已登录的 Desktop 窗口内授予会话权限，没有验证真实草稿附件、125% DPI 或高分屏的像素布局。宿主运行器测试不能覆盖当前账号、实际界面和真实模型事件的所有差异。

No UI automation, live messages or paid model calls were used. Signed-in session grants, real attachment preservation, live agent traffic, scaling at 125% and high-DPI layouts still need manual verification.

1. 打开本地聊天，确认 XTools 状态栏、`/xtools` 和窄侧栏。切换深浅主题和语言。
2. 在已有文字和引用的草稿里插入一个变量片段，检查原有内容仍在且没有发送。
3. 打开轻应用，按需授权，检查历史请求和「我的需求」。收藏后从项目记忆打开原会话。
4. 在「会话导入」选择一个来源，勾选脱敏消息，检查生成内容。取消宿主追加确认，检查草稿未变。

For acceptance, verify the strip, command and responsive pane. Insert a variable snippet into a draft with a reference. Review session access and bookmark navigation. Finally, cancel a proposed CLI handoff in the composer confirmation.

## 已知环境差异 / Environment notes

- 独立 CLI 0.7.9 忽略新版 `permissions` 清单。隔离对照显示 `agentAccess: ["session.read"]` 能被识别。两端读取兼容写法，Desktop 只授予申请读取会话的能力。CLI 发现插件不代表支持桌面 UI。
- 独立 CLI 的官方插件列表命令刷新了共享的内置技能缓存。SDK 检查优先从本机 Desktop 只读取得作者声明，避免依赖该缓存。The standalone CLI refreshed the built-in skills cache. The type check can read the Desktop declarations independently.
- 早期 CI 的 artifact 上传遇到账号存储上限。改为受版本控制的私有 ZIP 加双平台一致性验证。没有清理其他仓库产物、创建标签或发布 Release。No GitHub Release, tag or artifact deletion was used.
