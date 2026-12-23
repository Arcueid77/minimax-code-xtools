# 安装与卸载 / Installation

## 桌面端导入 / Desktop Git import

在 MiniMax Code Desktop 3.1.25 或以上版本，选择 **插件 → 创建 → 轻应用 → 从 Git 仓库导入**。根据[官方分享文档](https://code.minimax.cn/docs/miniapp/authors/share)，公开 Git 仓库需要指向完整插件目录。请粘贴下面的网址。

```text
https://github.com/Arcueid77/minimax-code-xtools/tree/main/plugins/arcueid77/minimax-code-xtools
```

核对提交、版本、来源、ID 和权限。导入后在本地聊天打开轻应用或使用 `/xtools`。客户端锁定预览的提交，需要更新时重新核对新版本。手动安装过同一 ID 时，先退出客户端并把旧目录备份到插件目录之外，避免重复加载。

Use **Plugins → Create → Mini App → Import from Git repository** and paste the complete subdirectory URL. Review the selected commit and session grant. Open the Mini App in a local chat or use `/xtools`. A Git import uses the selected revision. Check the new version before upgrading. Avoid installing two copies.

## ZIP 安装 / Manual ZIP

下载同一提交的 [ZIP](../packages/minimax-code-xtools-0.2.0.zip) 与 [校验文件](../packages/minimax-code-xtools-0.2.0.zip.sha256)，核对来源及 SHA-256。校验值只能检查一致性。退出 Desktop 后解压到用户数据目录的 plugins 下。默认目标是 `%USERPROFILE%\.minimax\plugins\minimax-code-xtools\`。自定义目录按实际路径处理。保留隐藏文件，检查 `.minimax-plugin/plugin.json`，只套一层插件目录。

```powershell
Get-FileHash -Algorithm SHA256 .\minimax-code-xtools-0.2.0.zip
Get-Content .\minimax-code-xtools-0.2.0.zip.sha256
```

Review the source and compare the ZIP digest with the checksum from the same commit. With Desktop closed, extract to `<dataDir>/plugins/`. Check that `minimax-code-xtools/.minimax-plugin/plugin.json` exists under it. Reopen Desktop. Use a writable local chat for draft actions. The plugin starts its own Node entry on demand. No separate server installation is required.

## 源码安装 / From source

使用 Node.js 24，在开发仓库根目录运行。此工具仅处理默认用户目录。Use Node.js 24 from the project root. The helper targets the default user data location only.

```sh
npm ci
npm run verify
npm run package:check
npm run plugin -- install
npm run plugin -- verify
```

## 更新和移除 / Upgrade and removal

建议退出 Desktop 后操作。手工安装且清单匹配时可从已验证的源码构建运行 `npm run plugin -- upgrade`。卸载使用 `npm run plugin -- uninstall`。这两条命令都会将旧插件移至 `~/.minimax-code-xtools-backups/`，发现未知文件、链接或修改会停止。恢复时只放回一个目录。通过 Desktop 导入的插件建议在客户端管理。

For a verified manual installation, quit Desktop first. Use `npm run plugin -- upgrade` after building or `npm run plugin -- uninstall` to move the old package to the backup directory. The helper refuses unexpected inventory changes or links. Restore one copy at a time. Manage Desktop imports from Desktop.

备份不含宿主管理的插件数据。需要删除历史时，先在两个入口的设置里分别清除。书签、提示词、导出和交接文件需单独处理。卸载工具不修改官方配置或数据库。独立 CLI 0.7.9 不会在列表里显示使用现代权限分组的本插件，请在 Desktop 核验。

Package backups exclude Host-managed data. Erase histories on both surfaces before uninstalling if needed. Manage bookmarks, snippets, exports and handoffs separately. The helper leaves client settings and databases untouched. Standalone CLI 0.7.9 does not list this Desktop manifest. Verify using Desktop.
