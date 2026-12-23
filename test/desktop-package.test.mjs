import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { unzipSync } from "fflate";
import { createHash } from "node:crypto";
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const file = "dist/minimax-code-xtools-desktop-" + version + ".zip";
test("portable package is self-contained, has no manifests or other client files, and matches the receipt", () => {
  const zip = readFileSync(file);
  const files = unzipSync(zip);
  assert.deepEqual(Object.keys(files).sort(), [
    "LICENSE",
    "Launch.cmd",
    "START.txt",
    "launcher.mjs",
  ]);
  for (const [name, data] of Object.entries(files))
    assert.ok(readFileSync("dist/desktop/" + name).equals(data));
  assert.equal(
    readFileSync(file + ".sha256", "utf8").split(" ")[0],
    createHash("sha256").update(zip).digest("hex"),
  );
  assert.match(readFileSync("dist/desktop/Launch.cmd", "utf8"), /\r\n/);
});
test("bundle is valid and launches without npm modules or privileged operations", () => {
  const p = "dist/desktop/launcher.mjs";
  const code = readFileSync(p, "utf8");
  assert.equal(spawnSync(process.execPath, ["--check", p]).status, 0);
  assert.match(code, /--remote-debugging-port=0/);
  assert.match(code, /Page.createIsolatedWorld/);
  assert.doesNotMatch(
    code,
    /--no-sandbox|--remote-allow-origins|taskkill|--disable-web-security|\.minimax-plugin/,
  );
  assert.match(code, /sidebar-content/);
  assert.ok(code.includes(version));
});
