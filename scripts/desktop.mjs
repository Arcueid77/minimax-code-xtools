import { build } from "esbuild";
import { strToU8, zipSync } from "fflate";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const read = (p) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const version = JSON.parse(read("package.json")).version;
const css =
  read("src/client/style.css")
    .replace(':root[data-theme="dark"]', ':host([data-theme="dark"])')
    .replaceAll(":root", ":host")
    .replace("body {", ":host {") + read("src/desktop/panel.css");
async function bundle(file, define, platform, format, target) {
  const result = await build({
    entryPoints: ["src/desktop/" + file + ".ts"],
    platform,
    format,
    target,
    define,
    bundle: true,
    write: false,
    charset: "utf8",
    minifyWhitespace: true,
    legalComments: "inline",
  });
  return result.outputFiles[0].text.replace(/\r\n/g, "\n");
}
const renderer = await bundle(
  "renderer",
  { XTOOLS_CSS: JSON.stringify(css) },
  "browser",
  "iife",
  "chrome120",
);
const launcher = await bundle(
  "launcher",
  { XTOOLS_RENDERER: JSON.stringify(renderer) },
  "node",
  "esm",
  "node24",
);
const dir = "dist/desktop";
mkdirSync(dir, { recursive: true });
writeFileSync("dist/renderer.js", renderer);
const files = {
  "Launch.cmd": read("Launch.cmd").replace(/\n/g, "\r\n"),
  "launcher.mjs": launcher,
  LICENSE: read("LICENSE"),
  "START.txt": read("scripts/START.txt"),
};
const entries = {};
for (const [name, value] of Object.entries(files)) {
  writeFileSync(dir + "/" + name, value);
  entries[name] = strToU8(value);
}
const zip = zipSync(entries, { level: 9, mtime: new Date(2026, 0, 1) });
const name = "minimax-code-xtools-desktop-" + version + ".zip";
const receipt =
  createHash("sha256").update(zip).digest("hex") + "  " + name + "\n";
writeFileSync("dist/" + name, zip);
writeFileSync("dist/" + name + ".sha256", receipt);
if (process.argv[2] === "stage") {
  mkdirSync("packages", { recursive: true });
  writeFileSync("packages/" + name, zip);
  writeFileSync("packages/" + name + ".sha256", receipt);
}
if (process.argv[2] === "check") {
  assert(
    readFileSync("packages/" + name).equals(Buffer.from(zip)),
    "Desktop package mismatch",
  );
  assert.equal(read("packages/" + name + ".sha256"), receipt);
}
console.log(receipt.trim());
