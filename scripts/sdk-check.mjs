import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, copyFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
const sdk =
  process.env.XTOOLS_SDK ||
  join(
    homedir(),
    ".minimax/.builtin-skills/extension-creator/references/api/mcode-plugin-extension.ts",
  );
if (!existsSync(sdk))
  throw Error("Set XTOOLS_SDK to the host extension declaration file.");
mkdirSync(".local", { recursive: true });
copyFileSync(sdk, ".local/host.d.ts");
writeFileSync(
  ".local/tsconfig.json",
  JSON.stringify({
    extends: "../tsconfig.json",
    include: ["host.d.ts", "../src/hooks", "../src/core"],
    exclude: [],
  }),
);
process.exitCode =
  spawnSync(
    process.execPath,
    ["node_modules/typescript/bin/tsc", "-p", ".local"],
    { stdio: "inherit" },
  ).status ?? 1;
