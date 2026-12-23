# 安装和卸载 / Installation and removal

## Windows 便携启动

1. 检查 `node --version`。推荐 Node.js 24 LTS。需要当前用户的默认安装路径 `%LOCALAPPDATA%\Programs\MiniMax Code\MiniMax Code.exe` 和对应的官方资源。
2. 从 [README](../README.md) 下载便携 ZIP。用 PowerShell 运行 `Get-FileHash .\minimax-code-xtools-desktop-0.3.0.zip -Algorithm SHA256`，对照同一提交的 .sha256 文件。完整解压到新的用户目录。
3. 保存工作，从托盘完全退出 Desktop。双击 **Launch.cmd** 并保留启动窗口。登录后打开聊天页，点击左侧 **XTools** 或按 **Ctrl + Alt + X**。侧栏折叠时显示一个 X 图标。Esc 返回聊天。
4. 若只需要原版，完全退出客户端后用原快捷方式启动。首次运行如提示缺少 Node，请先安装 Node.js 24，再重新打开启动器。

启动器拒绝连接已经运行的客户端。不会自动关闭任务、更换账号、改写快捷方式或注册自启动。临时调试端口只应在可信电脑使用，其他本机程序可能访问。若连接失败也请完全退出新启动的客户端以关闭端口。仅关闭终端不足以关闭端口。

## 更新、回退与卸载

退出后将新版本解压到另一空目录。保留旧目录即可回退。卸载只需移除解压目录。个人设置、笔记和摘录位于 `~/.minimax-code-xtools/desktop`，如要清除请单独备份和处理。关闭功能或恢复默认配置不会删除笔记。

v0.2.0 插件和桌面版相互独立。若看到两处入口，可在插件页停用旧版。由本仓库脚本安装的旧版，可以在源码根目录执行 `node scripts/manage.mjs verify`，确认目标后使用 `npm run legacy:uninstall`。该命令核对清单并移到 `~/.minimax-code-xtools-backups`。不要移动整个插件目录。新版不会自动迁移旧数据。

## Portable Windows setup

Use Node.js 24 LTS and the default per-user Desktop installation shown above. Download the archive from the [English README](../README.en.md), compare its SHA-256 with the receipt from the same commit and extract all four files into a new folder. Save your work and fully quit Desktop from the system tray. Run **Launch.cmd** and leave the terminal open. Select **XTools** on the left in a chat or press **Ctrl + Alt + X**. Press Esc to return.

The launcher refuses existing instances. Other local processes may access its temporary debugging port. Use only on trusted computers. Fully quit Desktop to close the port, including after startup errors. Closing the terminal alone is insufficient.

For updates, extract into a new folder and keep the previous one for rollback. Quit Desktop and remove the extracted folder to uninstall. Back up any data in `~/.minimax-code-xtools/desktop` separately. The previous v0.2 plugin can be disabled independently. For script-managed copies only, verify with `node scripts/manage.mjs verify` before using `npm run legacy:uninstall` to move the verified package to the backup directory.
