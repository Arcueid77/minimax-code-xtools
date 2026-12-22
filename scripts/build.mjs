import {
  cpSync,
  mkdirSync,
  writeFileSync,
  copyFileSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { build } from "esbuild";
import { zipSync } from "fflate";
import { digests, inventory } from "./package-files.mjs";
import { icon } from "./icon.mjs";
const id = "minimax-code-xtools",
  root = "dist/" + id;
rmSync(root, { recursive: true, force: true });
mkdirSync(root, { recursive: true });
cpSync("plugin", root, { recursive: true });
for (const part of ["core", "hooks"])
  cpSync("src/" + part, root + "/" + part, { recursive: true });
copyFileSync("LICENSE", root + "/LICENSE");
writeFileSync(root + "/icon.png", icon());
await build({
  entryPoints: ["src/node/server.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  outfile: root + "/miniapp/node/server.mjs",
});
await build({
  entryPoints: ["src/client/app.ts"],
  bundle: true,
  platform: "browser",
  format: "esm",
  target: "es2022",
  outfile: root + "/miniapp/client/client.js",
});
for (const asset of ["index.html", "style.css"])
  copyFileSync("src/client/" + asset, root + "/miniapp/client/" + asset);
writeFileSync(root + "/" + inventory, digests(root));
function tree(dir, prefix = "") {
  const files = {};
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    const name = prefix + f.name,
      path = dir + "/" + f.name;
    if (f.isDirectory()) Object.assign(files, tree(path, name + "/"));
    else files[name] = readFileSync(path);
  }
  return files;
}
writeFileSync(
  root + "-0.1.0.zip",
  zipSync(tree(root, id + "/"), { mtime: new Date(2026, 0, 1) }),
);
