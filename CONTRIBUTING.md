# 参与开发 / Contributing

使用虚构记录和无效凭据。提交前检查差异，避免包含本机路径、真实会话和调试端点。请阅读 [SECURITY.md](SECURITY.md)。

Use Node.js 24, synthetic records and invalid credentials. Keep personal data and debugging endpoints out of commits and bug reports.

```sh
npm ci
npm run verify
npm run package:check
```

修改运行时代码后，核对改动再运行 `npm run package:stage` 刷新便携包与校验文件。更新 README 的下载地址及摘要时引用已经提交的产物。不要把旧插件目录当作新版的分发入口。

For runtime changes, review the diff before refreshing the ZIP with `npm run package:stage`. Point download links and checksums at a committed build. To exercise the hidden synthetic window, set XTOOLS_ELECTRON to a trusted Electron executable and run `npm run test:electron` after building. This fixture uses its own temporary profile. It never launches MiniMax Code.
