# v0.2.0 验收记录 / Acceptance record

2026-12-23 · Windows · MiniMax Code Desktop 3.1.29.262 · Node.js 24 · standalone mcode 0.7.9

[构建提交 dcd81f5](https://github.com/Arcueid77/minimax-code-xtools/commit/dcd81f5) · [持续集成](https://github.com/Arcueid77/minimax-code-xtools/actions/workflows/ci.yml) · [ZIP](../packages/minimax-code-xtools-0.2.0.zip) · [SHA-256](../packages/minimax-code-xtools-0.2.0.zip.sha256)

| 验证层次 / Scope | 结果 / Evidence |
|---|---|
| 工程 / Project | 37 项自动化测试及 3 项打包测试通过。TypeScript and Desktop declaration checks passed. Source tests include stream disconnect, permission loss, reviewed import, selective deletion, a 10,022-row input and six CLI formats with synthetic data. |
| 社区 / Community | 固定 [官方快照](https://github.com/MiniMax-AI/MiniMax-Code-MiniApps/tree/be2b02ee98e2e41827b3174e62f548a853fd74e4)。单包和仓库校验均为 OK。Windows 的上游测试有两项无法创建符号链接，未提升权限。完整上游测试在 [Ubuntu CI](https://github.com/Arcueid77/minimax-code-xtools/actions/runs/51302901739) 通过 117 项。No upstream tests patched or disabled. See the workflow for subsequent revisions. |
| 安装 / Installation | 核对旧包后只升级用户插件目录内的 XTools，保留 0.1.0 备份。43 个文件与构建清单逐一匹配。Backup, upgrade and inventory verified. Install and removal were also exercised in a temporary home. |
| Desktop 扩展 / Extension | 使用本机 Desktop 包读取器检查安装副本。原生扩展和轻应用均可识别，清单只申请 session.read。主机编译器和静态检查通过，4 个测试 Worker 用例通过。The genuine SDK harness exercised simulated state, menus, insertion, observed agents and history controls. |
| 轻应用 / Mini App | Desktop 的 Node 运行器在隔离数据目录加载安装副本。无鉴权请求 401，带测试鉴权的页面和静态文件 200。禁用会话权限后本地导入、脱敏、笔记、索引清除正常。已确认进程退出。Real host runner with synthetic content and denied session access. |
| 界面 / UI | 模拟 DOM 覆盖 320 宽度、双语、深浅主题、导入确认、收藏、原草稿保留和安全模式。No signed-in window or real-message test. |
| 旧 CLI / Older CLI | 隔离数据目录中 0.7.9 未列出新版分组权限，临时对照样本可列出旧写法。Desktop 读取新版成功。仅 Desktop 在支持范围内。The CLI list is not an acceptance test for this Desktop plugin. |

## 投稿前手动检查 / Before submitting

本轮遵循非 UI 验收范围。未执行客户端 Git 导入点击、已登录的真实会话订阅、附件保留、真实模型请求、125% DPI 或 macOS UI 验收。没有调用收费模型或代替用户提交社区 PR。社区目录校验无法替代客户端操作。

1. 在测试用 Desktop 配置中从 Git 子目录导入，检查清单权限和 XTools 入口。打开浅色与深色界面，在窄屏和 125% 缩放下检查焦点和换行。
2. 在带附件的草稿中插入变量片段。检查附件及原文仍在且未发送。打开多个本地聊天，观察实际工具、用量和子任务的可见性。
3. 打开轻应用，选择测试会话，分别观察仅统计、保存正文、撤权和停止。确认离开页面后不再记录。检查书签跳回、导入选中记录和分类清除。
4. 用虚构输入或彻底脱敏的内容制作展示资料，人工审阅 PR 开头和权限披露，再决定是否投稿。

Check the actual Git installation, Desktop window, keyboard, DPI, signed-in session stream and permission changes, draft attachments, real tools and bookmarks before submitting. Use only synthetic or thoroughly sanitized screenshots. These checks remain open. No official submission or approval is implied.
