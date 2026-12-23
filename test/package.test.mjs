import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  existsSync,
  rmSync,
  mkdirSync,
  readdirSync,
  cpSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { unzipSync } from "fflate";
import { manage } from "../scripts/manage.mjs";
import { verify, id, digests, inventory } from "../scripts/package-files.mjs";
const src = join("dist", id);
const version = JSON.parse(readFileSync("package.json", "utf8")).version;
function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), "xtools-pack-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
test("ZIP expands exactly to verified runtime files with no dev tools", (t) => {
  const dest = temp(t),
    zip = unzipSync(readFileSync(src + "-" + version + ".zip"));
  for (const [k, v] of Object.entries(zip)) {
    assert(k.startsWith(id + "/"));
    assert.doesNotMatch(k, /\.\.|node_modules|\.env|\.test\./);
    mkdirSync(join(dest, k, ".."), { recursive: true });
    writeFileSync(join(dest, k), v);
  }
  assert.equal(verify(join(dest, id)), version);
  assert.equal(digests(join(dest, id)), digests(src));
  const manifest = JSON.parse(readFileSync(join(src, "miniapp/miniapp.json")));
  assert.deepEqual(manifest.permissions, { session: ["read"] });
  assert.equal(manifest.agentAccess, undefined);
  assert.equal(manifest.toolAccess, undefined);
  assert.equal(manifest.hostConnectorAccess, undefined);
});
test("install, collision refusal, upgrade, drift refusal, backup uninstall preserve neighbors", (t) => {
  const dir = temp(t),
    target = join(dir, ".minimax/plugins", id);
  const other = join(dir, ".minimax/plugins/other");
  mkdirSync(other, { recursive: true });
  writeFileSync(join(other, "readme"), "neighbor");
  const old = join(dir, "old");
  cpSync(src, old, { recursive: true });
  const file = join(old, ".minimax-plugin/plugin.json");
  const manifest = JSON.parse(readFileSync(file));
  manifest.version = "0.0.9";
  writeFileSync(file, JSON.stringify(manifest));
  writeFileSync(join(old, inventory), digests(old));
  assert.equal(manage("install", dir, old).version, "0.0.9");
  assert.throws(() => manage("install", dir, src));
  assert.equal(manage("upgrade", dir, src).version, version);
  assert.equal(manage("verify", dir, src).version, version);
  const local = join(target, "edited.txt");
  writeFileSync(local, "do not delete");
  assert.throws(() => manage("upgrade", dir, src));
  assert.throws(() => manage("uninstall", dir));
  assert.equal(readFileSync(local, "utf8"), "do not delete");
  rmSync(local);
  manage("uninstall", dir);
  assert(!existsSync(target));
  assert.equal(
    readdirSync(join(dir, ".minimax-code-xtools-backups")).length,
    2,
  );
  assert.equal(readFileSync(join(other, "readme"), "utf8"), "neighbor");
});
test("community directory contains reviewable sources, bilingual metadata and no private host adapters", () => {
  const manifest = JSON.parse(
    readFileSync(join(src, ".minimax-plugin/plugin.json")),
  );
  const catalog = JSON.parse(readFileSync(join(src, "catalog.json")));
  assert.equal(manifest.version, version);
  assert(manifest.exampleQueries.length);
  for (const locale of ["en", "zh-CN"]) {
    const entry = catalog[locale];
    assert(entry.title && entry.description && entry.credit);
    assert(existsSync(join(src, entry.readme)));
  }
  const readme = readFileSync(join(src, "README.md"), "utf8");
  assert.match(readme, /## Data & access/);
  assert.match(readme, /## Tested environment/);
  for (const folder of ["client", "node", "hooks", "core"]) {
    for (const file of readdirSync("src/" + folder)) {
      assert.equal(
        readFileSync(join(src, folder, file), "utf8"),
        readFileSync(join("src", folder, file), "utf8").replaceAll(
          "\r\n",
          "\n",
        ),
      );
    }
  }
  for (const file of Object.keys(JSON.parse(digests(src))).filter((f) =>
    /\.[cm]?[jt]sx?$/.test(f),
  )) {
    assert.doesNotMatch(
      readFileSync(join(src, file), "utf8"),
      /runtime-state\.sqlite|local_runtime_|\bv2[\\/]+(?:sqlite|sessions)\b|\.minimax[\\/]/i,
      file,
    );
  }
});
