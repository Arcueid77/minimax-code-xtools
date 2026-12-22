import {
  cpSync,
  mkdirSync,
  writeFileSync,
  copyFileSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { zipSync } from "fflate";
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
