# MiniMax Code XTools

[简体中文](README.zh-CN.md) · [Development repository](https://github.com/Arcueid77/minimax-code-xtools) · MIT

See where a coding turn spent time, catch repeated failures and keep project decisions with their source. This independent community package combines a Desktop extension with an on-demand Mini App.

## Install and use

Import this plugin directory from Git in Desktop or copy the whole folder, including `.minimax-plugin`, into `<dataDir>/plugins/minimax-code-xtools/` with Desktop closed. Reopen Desktop and check the plugin is enabled. No external accounts, dependencies or configuration required. Back up the old folder outside plugins before upgrading. To remove, disable the plugin and move its folder out with Desktop closed. Saved data may remain.

- In a local chat click **XTools** above the composer, or enter `/xtools diagnostics`, `/xtools agents` or `/xtools snippets`. Review cache trends, tool durations, observed child tasks and possible concurrent edits. Alerts do not stop work.
- Open **MiniMax Code XTools** from the Mini App picker in a local chat. In **Diagnostics**, load sessions and click **Observe and review**. Choose what to record and start explicitly. Leaving the view stops observation. The Host lists at most 50 recent user chats and can provide the latest reply, with no prior event replay.
- In the native pane choose **Across sessions → Export page to Mini App**. Copy the JSON into **Diagnostics → Local history → Import records**, preview and select rows. This manual step keeps the two stores independent. You can also import text or JSON with a `messages` array of `{role, text}` objects. Only the native extension receives token usage. Elapsed time includes tools. Request-level TTFT and generation speed are unavailable.
- **Handoff** previews selected external messages. Review redactions before adding to a draft. Long handoffs become local Markdown. **Project memory** keeps notes, tags and bookmarks. You decide what to send.

## Tested environment

Requires MiniMax Code Desktop 3.1.25 or later. Windows, MiniMax Code 3.1.29, Node.js 24. Offline Desktop package reader, extension compiler and Worker tests with simulated events, isolated host runner and DOM tests. No signed-in window, live model, macOS or DPI testing. Cursor text support is experimental. The standalone CLI 0.7.9 may reject Desktop's modern permissions field. Use Desktop.

## Data & access

- The Mini App requests only session read access. This allows reading user conversations. It lists titles, status, timestamps and project summaries on request and reads the latest reply for a selected chat. It observes only a selected chat after explicit start. Tool counts are best effort. Saving reply text is separately opt-in. Denying access stops observation. Imported history and notes remain available.
- The native extension receives turn, tool and usage events including prompt text and tool inputs and outputs. It retains bounded usage summaries by default and saves redacted user prompts only if enabled. Settings, snippets and recent history use the extension store. Settings on each surface can disable features or clear its history. Browser storage holds view preferences only.
- On a source search, read-only access under the home directory covers Claude Code `.claude/projects`, Codex `.codex/sessions` and `.codex/archived_sessions`, Kimi `.kimi/sessions` and `.kimi-code/sessions`, Gemini `.gemini/tmp`, Cursor `.cursor/projects/*/agent-transcripts` and OpenCode `.local/share/opencode/opencode.db`. OpenCode's immutable snapshot can lag. The local history importer only receives pasted or user-selected content.
- The Host runs the on-demand Node entry on authenticated loopback. The Mini App writes history (`history-v1.sqlite`, up to 10,000 rows), notes (`memory-v1.json`), Markdown under `handoffs/` and requested numeric diagnostic exports in `context.dataDir`. No direct access to Host databases or chat files. Storage is local, without extra encryption. Pattern-based redaction can miss secrets. Clear notes, exports and copies separately.
- No outbound network hosts, telemetry, additional processes, Agent runs, MCP calls, Connectors, microphone, camera, notifications, file handlers or navigation reading. Opening an original chat and appending a draft require user actions.

## Build

Ready to run. The editable extension is in `hooks/` and `core/`. To rebuild the Mini App from the included sources, run these commands in a development copy of this directory with Node.js 24. The checked-in inventory is for the original package. Use the development repository's `npm run package:stage` to refresh it when distributing changes.

```sh
npx --yes esbuild@0.28.2 node/server.ts --bundle --platform=node --format=esm --target=node22 --outfile=miniapp/node/server.mjs
npx --yes esbuild@0.28.2 client/app.ts --bundle --platform=browser --format=esm --target=es2022 --outfile=miniapp/client/client.js
```

Copy `client/index.html` and `client/style.css` into `miniapp/client/`. Keep the supplied icon, license and manifests.
