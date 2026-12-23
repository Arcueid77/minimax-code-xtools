# MiniMax Code XTools

[Website](https://arcueid77.github.io/minimax-code-xtools/?lang=en) · [简体中文](README.md) · [Installation](docs/installation.md) · [Privacy and support](docs/support.md) · [Verification](docs/acceptance.md)

Independent open-source tools for local chats in MiniMax Code Desktop. Follow expensive turns, diagnose repeated failures and inspect concurrent agents without leaving the composer. Use the Mini App to keep project decisions or bring selected messages from another coding CLI into a draft.

**v0.2.0 · MIT · Desktop 3.1.25 or newer.** Local only. No telemetry, administrator privileges, debugging port, paid calls or extra services. Nothing is sent automatically. Tasks are never interrupted.

## Install from Git

Open Plugins in Desktop, choose **Create → Mini App → Import from Git repository**, then paste this exact directory URL.

```text
https://github.com/Arcueid77/minimax-code-xtools/tree/main/plugins/arcueid77/minimax-code-xtools
```

Review the author Arcueid77, plugin ID `minimax-code-xtools`, version and session read permission. Import and enable. Look above the composer in a local chat or type `/xtools`. This project distributes its own package. No official marketplace submission has been made.

You can also use **Download raw file** for the [ZIP](packages/minimax-code-xtools-0.2.0.zip) and its [SHA-256 checksum](packages/minimax-code-xtools-0.2.0.zip.sha256). Verify, exit Desktop and extract into `~/.minimax/plugins/` with the hidden manifest intact. For an existing installation, [back it up first](docs/installation.md). To remove, disable, exit Desktop and move this folder out of plugins. Standalone CLI 0.7.9 does not list this Desktop package with its modern permission declaration.

## Try it

| Goal | Entry |
|---|---|
| Track slow tools or token spikes | **XTools → Diagnostics** above the composer. Expand a turn or enable **Across sessions** to filter by project, model, time and alerts. |
| Reduce noise | Set each threshold and cooldown under **Alerts**. Mute for 15 minutes or locate a turn. [Eight rules](docs/feature-management.md) |
| Inspect concurrent work | `/xtools agents` shows observed hierarchy, usage, tools, failures and possible concurrent edits. |
| Reuse prompts | In `/xtools snippets`, create “Check {{folder}} for race conditions”. Fill the variable and append to a draft. |
| Find earlier requests | Enable **Save my prompt text** in native Settings. Search future prompts under **Diagnostics → Across sessions → My prompts**. |
| Follow a conversation | Open **MiniMax Code XTools** in the Mini App picker. In **Diagnostics → Load sessions**, bookmark the last reply or choose **Observe and review**. Recording is explicit and stops when you leave the view. |
| Import history | Use **Diagnostics → Local history → Import records**. Paste one page exported from the native pane or use JSON, text or Markdown. Preview, select records and confirm text separately. [Format and limits](docs/architecture.md) |
| Hand off CLI work | In **Handoff**, pick a source and project, preview messages and review redactions. Over 6,000 characters creates a local Markdown file. Confirm before appending. |
| Save a decision | In **Project memory**, bookmark visible messages or create tagged notes. Track abandoned approaches, superseded decisions and open questions. Return to the original chat when linked. |

## Copy this to an installation agent

```text
Install MiniMax Code XTools v0.2.0 for the current user. Resolve main at https://github.com/Arcueid77/minimax-code-xtools to one commit and download packages/minimax-code-xtools-0.2.0.zip and its .sha256 from that commit. Verify the SHA-256, extract into a temporary directory and reject links or escaping paths. Check the hidden manifest ID, version, author Arcueid77, hook and Mini App entries, and session read as the sole grant. Copy only minimax-code-xtools into the user's Desktop data directory under plugins, normally ~/.minimax/plugins. Stop if that plugin already exists. Preserve client files, settings, conversations, other plugins and system permissions. Do not call models or send messages. Report the checks, installation path and removal steps.
```

## Privacy and limits

XTools avoids internal MiniMax databases, chat files and account credentials. Host APIs provide up to 50 recent chats and the latest available reply. Missed events cannot be replayed. Tool counts can be partial. Turn elapsed time includes tools. Unavailable values display as a dash. There is no per-request TTFT, TPS or complete compaction history.

Native Diagnostics keeps bounded numeric and tool summaries by default. Saving prompts and recording assistant text are separate opt-ins, both initially off. Each surface has its own settings, safe mode, history and erase controls. Transfer between them is manual. Notes and exports are separate. Stored data has no extra encryption.

Read-only sources include Claude Code, Codex CLI, Kimi Code, Gemini CLI, OpenCode and experimental Cursor text transcripts. Review redactions before sharing. See [paths and retention](docs/support.md).

## Development

Use Node.js 24 with `npm ci`, `npm run verify` and `npm run package:check`. With local Desktop declarations, run `npm run check:sdk`. See [contributing](CONTRIBUTING.md), [architecture](docs/architecture.md), [roadmap](docs/roadmap.md), [changes](CHANGELOG.md) and [security](SECURITY.md).
