import { opendir } from "node:fs/promises";
import path from "node:path";
import { checked, openSource } from "./files";
import type { Source } from "../core/sources";
export type Location = [string, RegExp, number];
const projects = (...roots: string[]): Location[] =>
  roots.map((dir) => [dir, /^[^/]+\/(?!agent-)[^/]+\.jsonl$/, 2]);
const appData = [
  "AppData/Roaming",
  "AppData/Local/Packages/Claude_pzs8sxrjxfjjc/LocalCache/Roaming",
  "Library/Application Support",
  ".config",
];
export const locations: Partial<Record<Source, Location[]>> = {
  workbuddy: projects(".workbuddy/projects", ".workbuddy-ai/projects"),
  codebuddy: projects(".codebuddy/projects"),
  qoder: projects(".qoder/projects", ".qoder-cn/projects"),
  pi: projects(".pi/agent/sessions"),
  omp: [
    ...projects(".omp/agent/sessions", ".local/share/omp/sessions"),
    [
      ".omp/profiles",
      /^[^/]+\/agent\/sessions\/[^/]+\/(?!agent-)[^/]+\.jsonl$/,
      5,
    ],
  ],
  openclaw: [
    [".openclaw/agents", /^[^/]+\/sessions\/(?!agent-)[^/]+\.jsonl$/, 3],
  ],
  droid: projects(".factory/sessions"),
  vibe: [[".vibe/logs/session", /^[^/]+\/messages\.jsonl$/, 2]],
  copilot: [[".copilot/session-state", /^[^/]+\/events\.jsonl$/, 2]],
  cline: [[".cline/data/tasks", /^[^/]+\/ui_messages\.json$/, 2]],
  qwen: ["projects", "tmp"].map((x) => [
    ".qwen/" + x,
    /^[^/]+\/chats\/(?!agent-)[^/]+\.jsonl$/,
    3,
  ]),
  dsh: [
    [".dsh/sessions", /^[^/]+\/[^/]+\/session\.v\d{1,8}\.jsonl(?:\.zstd)?$/, 3],
  ],
  agy: ["", "-cli", "-ide", "-acp"].map((x) => [
    ".gemini/antigravity" + x + "/brain",
    /^[^/]+\/\.system_generated\/logs\/transcript_full\.jsonl$/,
    4,
  ]),
  grokbuild: ["sessions", "archived_sessions"].map((x) => [
    ".grok/" + x,
    /^[^/]+\/[^/]+\/chat_history\.jsonl$/,
    3,
  ]),
  cowork: appData.flatMap((base) =>
    ["Claude", "Claude-3p"].map((app): Location => [
      base + "/" + app + "/local-agent-mode-sessions",
      /^(?:[^/]+\/){0,2}[\w-]{1,128}\/audit\.jsonl$/,
      4,
    ]),
  ),
};
export async function smallRecord(
  home: string,
  file: string,
  max = 128 * 1024,
) {
  const f = await openSource(home, file);
  try {
    if ((await f.stat()).size > max) throw Error("oversize");
    const b = Buffer.alloc(max + 1);
    const { bytesRead } = await f.read(b, 0, b.length, 0);
    if (bytesRead > max) throw Error("changed");
    return JSON.parse(b.toString("utf8", 0, bytesRead));
  } finally {
    await f.close();
  }
}
// The manifest must name the folder already discovered under the trusted root.
// A guest path is never a source of filesystem authority.
export async function coworkIds(home: string, parent: string) {
  const names = new Map<string, string>();
  await checked(home, parent, true);
  let limit = 3000;
  for await (const item of await opendir(parent)) {
    if (!limit--) break;
    if (!item.isFile() || !/^local_[\w-]{1,122}\.json$/.test(item.name))
      continue;
    try {
      const doc = await smallRecord(home, path.join(parent, item.name));
      if (
        doc?.sessionId !== item.name.slice(0, -5) ||
        typeof doc.processName !== "string" ||
        !/^[\w-]{1,128}$/.test(doc.processName)
      )
        continue;
      names.set(
        doc.processName,
        names.has(doc.processName) ? "" : doc.sessionId,
      );
    } catch {}
  }
  return names;
}
