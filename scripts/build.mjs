import {
  cpSync,
  mkdirSync,
  writeFileSync,
  copyFileSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { resolve } from "node:path";
import { build } from "esbuild";
import { zipSync } from "fflate";
import { digests, inventory } from "./package-files.mjs";
import { icon } from "./icon.mjs";
const id = "minimax-code-xtools",
  root = "dist/" + id;
rmSync(root, { recursive: true, force: true });
mkdirSync(root, { recursive: true });
cpSync("plugin", root, { recursive: true });
for (const part of ["core", "hooks", "client", "node"])
  cpSync("src/" + part, root + "/" + part, { recursive: true });
copyFileSync("LICENSE", root + "/LICENSE");
writeFileSync(root + "/icon.png", icon());
await build({
  absWorkingDir: resolve(root),
  entryPoints: ["node/server.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  outfile: "miniapp/node/server.mjs",
});
await build({
  absWorkingDir: resolve(root),
  entryPoints: ["client/app.ts"],
  bundle: true,
  platform: "browser",
  format: "esm",
  target: "es2022",
  outfile: "miniapp/client/client.js",
});
for (const asset of ["index.html", "style.css"])
  copyFileSync("src/client/" + asset, root + "/miniapp/client/" + asset);
for (const file of Object.keys(tree(root))) {
  if (file.endsWith(".png")) continue;
  const p = root + "/" + file;
  writeFileSync(p, readFileSync(p, "utf8").replaceAll("\r\n", "\n"));
}
writeFileSync(root + "/" + inventory, digests(root));
function tree(dir, prefix = "") {
  const files = {};
  for (const f of readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  )) {
    const name = prefix + f.name,
      path = dir + "/" + f.name;
    if (f.isDirectory()) Object.assign(files, tree(path, name + "/"));
    else files[name] = readFileSync(path);
  }
  return files;
}
writeFileSync(
  root +
    "-" +
    JSON.parse(readFileSync("package.json", "utf8")).version +
    ".zip",
  zipSync(tree(root, id + "/"), { mtime: new Date(2026, 0, 1) }),
);
