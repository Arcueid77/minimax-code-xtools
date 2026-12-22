import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostTypes } from "./host-types.mjs";
mkdirSync(".local", { recursive: true });
writeFileSync(".local/host.d.ts", hostTypes());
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
