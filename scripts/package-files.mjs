import { readFileSync, lstatSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
export const id = "minimax-code-xtools",
  inventory = "xtools-files.json";
export function digests(dir) {
  const files = {};
  function visit(root, prefix = "") {
    for (const name of readdirSync(root).sort()) {
      const path = join(root, name),
        rel = prefix + name,
        st = lstatSync(path);
      if (
        st.isSymbolicLink() ||
        (!st.isDirectory() && (!st.isFile() || st.nlink > 1))
      )
        throw Error("Unsupported link or special file");
      if (st.isDirectory()) visit(path, rel + "/");
      else if (rel !== inventory)
        files[rel] = createHash("sha256")
          .update(readFileSync(path))
          .digest("hex");
    }
  }
  visit(dir);
  return JSON.stringify(files, null, 2) + "\n";
}
export function verify(dir) {
  if (lstatSync(dir).isSymbolicLink()) throw Error("Linked directory refused");
  const actual = digests(dir);
  if (readFileSync(join(dir, inventory), "utf8") !== actual)
    throw Error(
      "Package contents changed. Preserve local edits before continuing.",
    );
  const manifest = JSON.parse(
    readFileSync(join(dir, ".minimax-plugin/plugin.json"), "utf8"),
  );
  if (
    manifest.name !== id ||
    manifest.author !== "Arcueid77" ||
    !/^\d+\.\d+\.\d+$/.test(manifest.version)
  )
    throw Error("Unexpected package identity");
  for (const p of [
    "hooks/register.tsx",
    "miniapp/client/client.js",
    "miniapp/node/server.mjs",
  ])
    if (!Object.hasOwn(JSON.parse(actual), p))
      throw Error("Incomplete package");
  return manifest.version;
}
