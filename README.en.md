# MiniMax Code XTools

[简体中文](README.md) · [Installation](docs/installation.md) · [Feature controls](docs/feature-management.md) · [Support and privacy](docs/support.md)

An independent community toolbox for MiniMax Code Desktop. Catch unusual usage, inspect failing tools and follow parallel tasks while you work. Review individual requests afterwards, save project decisions and bring selected messages from another CLI into your draft.

**v0.1.0 · MIT · Local only.** Target Desktop 3.1.25 or newer. No administrator access, debug port, telemetry or model calls. XTools never submits a draft or interrupts a task.

## Install

1. Download the [plugin ZIP](packages/minimax-code-xtools-0.1.0.zip) and [SHA-256 checksum](packages/minimax-code-xtools-0.1.0.zip.sha256) using **Download raw file** on GitHub.
2. Extract the archive. Copy its `minimax-code-xtools` folder into the Desktop data directory under `plugins`, usually `%USERPROFILE%\.minimax\plugins\` on Windows. Follow the [upgrade instructions](docs/installation.md) if it already exists.
3. Check for `plugins\minimax-code-xtools\.minimax-plugin\plugin.json`. Reopen Desktop, check the plugin is enabled and open a local chat. Grant read access to sessions if you want the history view.

Use the packaged folder. The repository root is a development project. To uninstall, disable XTools, quit Desktop and move just that folder outside `plugins`.

## Try it

| Task | Entry point |
|---|---|
| Investigate a slowdown | Select **XTools → Diagnostics** above the composer. Expand a turn to inspect tool durations and failure categories. Enable cross-session history for project, model and time filters. |
| Tune alerts | In **Alerts**, set a threshold and cooldown per rule. Locate the affected turn or mute a warning for 15 minutes. |
| Follow subtasks | Use `/xtools agents` for reported parentage, status, observed usage, active tools and possible overlapping writes. |
| Reuse a prompt | Run `/xtools snippets` and save “Review {{folder}} for concurrency risks”. Fill the variable and append. Existing text and references stay in place. |
| Review requests | Open **MiniMax Code XTools** from the Mini App picker in a local chat. Select **Diagnostics → Load sessions → Requests → Inspect turn**. `—` means unavailable. `≈` indicates an estimate. |
| Hand off work | In **Handoff**, select a CLI, filter projects, preview and select messages. Check the redactions. Excerpts over 6,000 characters go to a local Markdown file. Only the proposed reference is appended after confirmation. |
| Record decisions | Bookmark a message, find your own prompts or write a note in **Memory**. Add tags, mark alternatives as tried, abandoned or superseded, track open issues, revisit the source chat or append to the current draft. |

The native pane and Mini App have independent feature controls, language overrides, safe modes and resets. The Mini App follows Desktop appearance and language. The extension uses the runtime locale when available because its SDK does not expose the client language.

## Copy this prompt to an installation agent

```text
Install MiniMax Code XTools v0.1.0 for the current user. With authorized GitHub access, download packages/minimax-code-xtools-0.1.0.zip and its .sha256 from the same main commit of Arcueid77/minimax-code-xtools. Verify SHA-256 and inspect the extracted inventory. Install only the minimax-code-xtools directory under the Desktop data directory's plugins folder, normally ~/.minimax/plugins. Reject links, escaping paths and existing destinations. Check the plugin name and version in .minimax-plugin/plugin.json and verify the hooks and miniapp entries. Report the location and removal steps. Leave the application, configuration, databases and other plugins untouched. Never send messages or invoke a model. Report missing access or an existing install before proceeding.
```

## Data and limits

- The extension observes turns, tools, measurements and panel events. The on-demand Mini App requests only `session:read` and uses an authenticated host-assigned loopback port.
- The official session list returns up to 50 visible user chats. Opening requests or messages uses the selected session’s local projection. Compression records, child models and first response timing may be missing. See [architecture](docs/architecture.md).
- Claude Code, Codex CLI, Kimi Code, Gemini CLI, OpenCode and Cursor transcripts use fixed, read-only locations. See [format coverage](docs/support.md).
- Review redactions before appending. Notes, snippets, handoffs and exported diagnostics stay on the machine. Keep credentials out of snippets.

## Development

With Node.js 24, run `npm ci`, `npm run verify` and `npm run package:check`. Use `npm run check:sdk` with the host declarations. Read the [feasibility assessment](docs/feasibility.md), [acceptance record](docs/acceptance.md), [roadmap](docs/roadmap.md) and [changelog](CHANGELOG.md).
