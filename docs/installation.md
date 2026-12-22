# 安装与卸载 / Installation

## 用户安装 / Packaged installation

1. 在 [packages](../packages) 取同一提交的 ZIP 与 `.sha256`，校验后解压。使用有私有仓库读取权限的账号。核对下载内容和来源，校验值只能检查文件一致性。
2. 按 [官方目录约定](https://code.minimax.cn/docs/extension/quickstart) 将 `minimax-code-xtools` 放在 `<dataDir>/plugins/` 下。保留隐藏目录 `.minimax-plugin`。标准 Windows 安装使用 `%USERPROFILE%\.minimax`。自定义数据目录请按实际路径手动放置。
3. 启动或重新打开桌面端，在插件页检查开关。输入框上方应出现 XTools。运行 `/xtools` 或选择本地聊天中的轻应用入口。权限弹窗由客户端处理，只在需要时批准。
4. 无需运行任何常驻 HTTP 服务。原生面板与轻应用由 Desktop 加载。只打开独立轻应用时可能无法操作草稿，请从目标聊天打开。

Download and verify the ZIP and checksum from one commit. Keep the hidden manifest folder and copy the extracted directory under `<dataDir>/plugins/`. Reopen Desktop and check the plugin switch. Look for XTools above the composer, run `/xtools`, or pick the Mini App in a local conversation. Desktop manages the server and permissions. A detached page may have no writable composer.

```powershell
Get-FileHash -Algorithm SHA256 .\minimax-code-xtools-0.1.0.zip
Get-Content .\minimax-code-xtools-0.1.0.zip.sha256
```

## 源码安装 / From source

Node.js 24，以下命令在仓库根目录执行。只支持标准数据目录。Use these commands at the repository root with the default data directory.

```sh
npm ci
npm run verify
npm run package:check
npm run plugin -- install
npm run plugin -- verify
```

构建物位于 `dist/minimax-code-xtools`。扩展保留 TSX 交给官方 SDK 编译，Mini App 的前端和 Node 入口已经打包。无需在插件目录运行 npm。

The build keeps extension TSX for the host compiler and bundles the Mini App browser and Node entries. No dependency installation inside the plugin is needed.

## 升级与移除 / Upgrade and removal

- 先退出 Desktop。在项目根目录用 `npm run plugin -- upgrade` 安装已验证的新构建，或用 `npm run plugin -- uninstall` 将现有插件移至 `~/.minimax-code-xtools-backups/`。安装工具只处理名称、作者和文件清单都匹配的独立目录。遇到未知文件、本地编辑或链接时停止。
- 手动更新时先将旧目录完整移出 `plugins` 并备份，再复制新包。手动卸载时移出该目录即可。回退时还原原目录，避免同时加载两个副本。
- 备份目录不包含宿主管理的设置、记忆或交接文件。需要保留的数据请事先单独备份。卸载脚本不会删除宿主数据或修改配置。客户端自带卸载的数据保留策略由客户端决定。

Quit Desktop before changing files. Run `npm run plugin -- upgrade` after verifying a new build, or `npm run plugin -- uninstall`. The previous package is moved to `~/.minimax-code-xtools-backups/`. Unknown files, changed inventories and links stop the operation. For manual removal move the plugin folder out of `plugins`. For rollback restore a single previous folder. The script leaves configuration and host-owned data alone. Back up any notes, exports and handoffs separately before using Desktop's own uninstall command.
