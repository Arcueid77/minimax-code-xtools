import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import { id, verify } from "./package-files.mjs";

// Accept a trusted snapshot of MiniMax-AI/MiniMax-Code-MiniApps. The checker
// is an authoring dependency only. Never download or run it in Desktop.
const checker = resolve(
  process.argv[2] ?? ".local/miniapps",
  "scripts/validate.mjs",
);
if (!existsSync(checker))
  throw Error("Pass the path to the official MiniApps repository after --");
const folder = resolve("plugins/arcueid77", id);
verify(folder);
const result = spawnSync(process.execPath, [checker, folder], {
  stdio: "inherit",
  windowsHide: true,
});
process.exitCode = result.status ?? 1;
