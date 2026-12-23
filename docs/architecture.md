# 桌面架构 / Desktop architecture

## 启动和退出

- `Launch.cmd` 运行本地 Node.js 打包文件。`process.ts` 校验默认安装目录，检测已有进程。仅启动自有子进程，使用回环地址以及端口 0。端点来自子进程标准错误，额外核对端口和 PID。无需管理员、全局环境变量或安装包改写。
- `transport.ts` 和 `connect.ts` 仅为生产地址 `app://./archon` 的顶层 page 创建隔离环境。绑定按窗口和执行上下文校验，导航、关闭和重载清理旧请求。绝不输出端点、页面正文或原始异常。
- `sidebar.ts` 在侧栏内部定位展开或折叠的导航。缺少已知锚点时不往其他页面放置入口。组件使用封闭的 Shadow DOM。合并 DOM 变化并忽略无关聊天更新。页面销毁后释放监听器、观察器和定时任务。
- CDP 自身能控制整个客户端。回环与 PID 校验限制了启动器的连接目标，无法阻止其他本机进程访问端口。完整退出客户端才会撤销该端口。

## 数据流

- `service.ts` 仅接受已列出的业务操作，校验功能开关。桥接消息上限 250,000 字符，响应上限 3,000,000 字符。没有通用文件路径、命令执行或 URL 请求接口。
- `history.ts` 和 `activity.ts` 只在用户请求时，通过 `src/node/files.ts` 打开固定的只读不可变 SQLite 快照。不读 WAL，不写数据库。会话 ID 限当前窗口已加载的候选项，Agent 可沿关联关系读子会话。与桌面内部表结构耦合，客户端升级可能导致数据暂缺。
- `src/node/catalog.ts` 和各来源适配器按来源查找可信路径、检查链接、按需流式读取，返回短期句柄。摘录先脱敏，再由用户勾选。笔记和提示词使用独立本地文件。
- `src/core/features.ts` 管理兼容性、开关、依赖和清理。桌面版不注册官方扩展、Mini App 或 MCP 服务，不依赖旧版插件。旧接口和测试保留作历史回归。
- `scripts/desktop.mjs` 将渲染器和 Node 入口打包，固定 ZIP 顺序和时间。Windows 与 Linux CI 均从源码重建并比较摘要。Linux 任务验证构建，用户启动器仅支持 Windows。

## English

The portable entry runs a bundled Node.js process. It rejects existing Desktop instances, checks the child PID against the ephemeral loopback listener and only attaches to the production main chat page. The UI runs in an isolated world with a closed shadow root. Reattachment follows reloads. Sidebar, editor and navigation adapters require specific structural markers.

The bridge exposes bounded application operations. Local snapshots are immutable, read-only and may omit recent WAL writes. Local handoff readers validate roots and links, stream records and redact text before selection. Personal data resides in the XTools user directory. The official plugin SDK, Mini App host and MCP are independent of this build.

CDP itself grants broad access to local processes. Only use this on a trusted machine and quit Desktop to close the port. The application is coupled to private Desktop markup and schema and may need updates when the host changes.
