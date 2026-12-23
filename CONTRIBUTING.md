# 参与开发 / Contributing

欢迎提交可复现的问题或小范围的改进。请先阅读 [SECURITY.md](SECURITY.md)。使用虚构对话、示例工作目录和无效凭据。提交前检查 diff，避免包含个人路径、会话正文和客户端数据。

Use synthetic transcripts and invalid credentials. Report the Desktop version, operating system, steps and observed behavior. Check your diff for private data before opening a pull request.

## 本地开发 / Local development

Use Node.js 24 from the repository root. The npm package is marked private to prevent accidental npm publication. This repository distributes a Desktop plugin under MIT.

```sh
npm ci
npm run verify
npm run package:check
```

- 修改 `src/`、`plugin/`、测试和对应文档。原生扩展还需 `npm run check:sdk`，可用环境变量 `XTOOLS_SDK` 提供本机 SDK 类型文件。不要提交厂商声明或二进制。
- Edit sources under `src/` and `plugin/`. The native SDK check uses the author's installed declarations or a declaration file specified by `XTOOLS_SDK`. Do not commit vendor declarations or binaries.
- `npm run verify` checks TypeScript, runs tests, builds the package and tests ZIP extraction and reversible installation. The SDK check is separate. For a focused run use `node --import tsx --test test/history.test.ts`.
- 构建内容变化后，检查改动，再运行 `npm run package:stage` 和 `npm run package:check`。提交对应的目录包、ZIP 和校验文件。不要手改生成目录。
- Regenerate the Git import folder, ZIP and checksum together after reviewing source changes. The canonical sources live outside `plugins/`. The committed ready-to-run folder and the ZIP must match the build. Before a new submitted version, update the plugin, npm and lockfile versions and links.

## 社区校验 / Community checks

Use a trusted copy of [MiniMax-Code-MiniApps](https://github.com/MiniMax-AI/MiniMax-Code-MiniApps) and run `npm run check:community -- <path-to-that-copy>`. CI also puts the folder in a clean copy of the pinned upstream snapshot and runs its full `npm run check` on Linux. The checker runs only during development. Windows needs permission to create symbolic links for two upstream fixtures.

独立仓库使用 `plugins/arcueid77/minimax-code-xtools/` 作为可直接导入的分发目录。准备社区投稿时只复制这个目录，保留隐藏清单和双语 catalog。按[官方投稿说明](https://github.com/MiniMax-AI/MiniMax-Code-MiniApps/blob/main/CONTRIBUTING.zh-CN.md)重新核对最新规则和实际 Desktop 窗口行为。CI 通过不会自动投稿或上架。

The package includes a bilingual catalog and its own build instructions. Review the [upstream contribution guide](https://github.com/MiniMax-AI/MiniMax-Code-MiniApps/blob/main/CONTRIBUTING.md) again before a submission. Record an interactive Desktop run and explicitly note what remains unverified. Our CI never publishes, opens PRs or changes upstream files.
