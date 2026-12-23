# v0.3.0 桌面验收记录 / Desktop acceptance

[构建提交 a37a14d](https://github.com/Arcueid77/minimax-code-xtools/commit/a37a14dee72970257ef29d977f8009e27e7e71bc) · [Windows / Ubuntu CI](https://github.com/Arcueid77/minimax-code-xtools/actions/runs/51325706560) · [便携包](../packages/minimax-code-xtools-desktop-0.3.0.zip) · [SHA-256](../packages/minimax-code-xtools-desktop-0.3.0.zip.sha256)

## 已核对的范围

| 环节 | 证据 |
| --- | --- |
| 本机 Desktop | 核对 Windows 3.1.29.262 的生产地址、展开及折叠导航、编辑器标记和本地数据表结构。客户端正在运行时启动器拒绝接管，原进程保留。 |
| 单元与集成测试 | Node.js 24，TypeScript 检查，47 个测试含旧接口回归，以及 2 个便携包检查。合成数据覆盖 24 个来源、路径与链接防护、脱敏、部分指标、取消、并发、误报和分页。 |
| 隔离 Electron | Electron 45.5.0 隐藏测试窗口，临时用户目录，模拟聊天页面。核对随机回环端口与 PID、隔离绑定、左侧点击、诊断查询、热力图、Agent、预警开关、插入时保留模拟引用、125% 窄屏、深浅主题、中英文、设置保存和重载。 |
| 发布物 | GitHub 取回 ZIP 并逐文件比对安装副本，含 Launch.cmd、launcher.mjs、LICENSE 与 START.txt。未创建 GitHub Release。 |
| 官网 | 桌面版和移动版共 38 种布局检查，8 组自动无障碍检查。预览图使用真实工具箱渲染器与虚构宿主和数据。 |

## 仍需真实客户端确认

完整退出系统托盘中的 Desktop，再用 Launch.cmd 打开本机聊天。检查左栏位置、折叠状态、真实编辑器撤销与附件、不同会话的可见范围、快照时效、升级后重挂载以及重新从原快捷方式启动。未操作用户窗口，未发送消息或启动付费模型。不能用隔离结果替代这些验收。24 个来源尚未逐一连接真实客户端。

## English

The installed Windows 3.1.29.262 resources, schema and running-instance refusal were checked. Both CI platforms passed the source and package checks. An isolated hidden Electron 45.5.0 fixture exercised the bridge, navigation, local data views, alert controls, synthetic draft and attachment, language, themes, narrow layout and reload. The downloaded ZIP and extracted files matched the build.

Live MiniMax Code UI acceptance is pending. Verify an actual launch, sidebar, native editor undo and file references, local data freshness, version changes and normal launch after exit. No user window actions, messages or paid inference were performed. Real histories from every adapter were not tested.
