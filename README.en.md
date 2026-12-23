# MiniMax Code XTools

[Website](https://arcueid77.github.io/minimax-code-xtools/?lang=en) · [中文](README.md) · [Installation and removal](docs/installation.md) · [Test evidence](docs/acceptance.md) · [MIT](LICENSE)

Open **XTools in the left sidebar** of MiniMax Code Desktop. Find a previous request, inspect an expensive turn or continue work from a different CLI in your current draft. The collapsed rail shows an icon.

**v0.3.0 · Windows portable**　[Download ZIP](https://raw.githubusercontent.com/Arcueid77/minimax-code-xtools/a37a14dee72970257ef29d977f8009e27e7e71bc/packages/minimax-code-xtools-desktop-0.3.0.zip) · [SHA-256](https://github.com/Arcueid77/minimax-code-xtools/blob/a37a14dee72970257ef29d977f8009e27e7e71bc/packages/minimax-code-xtools-desktop-0.3.0.zip.sha256)

![XTools sidebar and diagnostics with a simulated client and sample data](docs/assets/history-en.webp)

## Start in three steps

1. Use the default per-user installation of MiniMax Code on Windows and [Node.js 24 LTS](https://nodejs.org/). Download the ZIP and extract all files into a new folder.
2. Save your work and quit MiniMax Code from the system tray. Double-click **Launch.cmd** and keep the launcher open.
3. In a chat, click **XTools** on the left or press **Ctrl + Alt + X**. Press Esc to return to chat. Use this launcher each time you want XTools.

Use a trusted computer. The launcher enables an ephemeral loopback debugging port on its own child process. Other local programs could access it. Fully quit Desktop to close the port. No administrator privileges, application file changes or shortcut replacement are needed. Start normally to skip XTools. Disable any previous plugin separately. Desktop 3.1.29.262 resources were checked. Live client interaction is pending.

## Features

| View | Actions |
| --- | --- |
| Overview | Find loaded sessions, star favorites, filter for attention and check the current draft for common secret patterns. |
| Diagnostics | Read local snapshots on demand, filter usage by project, session, model and time, and inspect a 53-week heatmap. Locate cache drops, export redacted JSON and view available TTFT, TPS and context data. |
| Agents | Browse the parent and child hierarchy, rank usage, inspect recorded file tools and flag overlapping writes. |
| Alerts | Start up to 30 minutes of observation. Seven adjustable rules show advisory notices above the composer. |
| Handoff | Preview excerpts from 24 sources including Claude Code, Codex CLI, Kimi Code, Gemini CLI, OpenCode and Cursor transcripts. Review redactions before appending a draft or preparing a long Markdown handoff. |
| Memory | Search text or code in Diagnostics, filter for your own requests, bookmark messages and export selections across chats. Record decisions, experiments, open issues and superseded choices. |
| Snippets | Use {{variables}}, tags, favorites, search and JSON exchange. Append to one identifiable native editor. Nothing is sent automatically. |
| Settings | Feature switches, theme, language, compact spacing, safe mode and defaults. |

No uploads, telemetry or automated model calls. Snapshots cover up to 100 current and loaded local sessions. Recent writes can lag. Review redactions manually. A dash means unavailable. Estimates carry ≈. See [support](docs/support.md) and [security](SECURITY.md).

## Installation prompt for an agent

```text
Install the portable Windows build of MiniMax Code XTools v0.3.0. Check for Node.js 24 and the default per-user installation of MiniMax Code.
Download https://raw.githubusercontent.com/Arcueid77/minimax-code-xtools/a37a14dee72970257ef29d977f8009e27e7e71bc/packages/minimax-code-xtools-desktop-0.3.0.zip
Verify SHA-256 4b5174f094ac0740f9214f452a9300d780ad57b18130964671207c03456f03b5 and stop on mismatch.
Extract all files into a new user-owned folder. Check Launch.cmd, launcher.mjs, START.txt and LICENSE. Preserve existing files, processes, plugins, shortcuts and system settings.
Give me the path to Launch.cmd. Explain how to quit from the tray first and the risks of the temporary loopback debugging port. Do not send messages.
```

## Build locally

Run `npm ci`, `npm run verify` and `npm run package:check` from the repository root with Node.js 24. Open `Launch.cmd` in that directory. The portable build needs Node.js only.

[Architecture](docs/architecture.md) · [Feature management](docs/feature-management.md) · [Roadmap](docs/roadmap.md) · [Contribute](CONTRIBUTING.md)

An independent community project with no official affiliation with MiniMax.
