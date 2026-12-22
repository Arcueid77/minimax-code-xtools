import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { id, verify } from "./package-files.mjs";
const version = verify("dist/" + id);
const name = id + "-" + version + ".zip";
const zip = readFileSync("dist/" + name);
const receipt =
  createHash("sha256").update(zip).digest("hex") + "  " + name + "\n";
if (process.argv[2] === "stage") {
  mkdirSync("packages", { recursive: true });
  writeFileSync("packages/" + name, zip);
  writeFileSync("packages/" + name + ".sha256", receipt);
}
assert(
  zip.equals(readFileSync("packages/" + name)),
  "The checked-in plugin must match the build. Run npm run package:stage after reviewing changes.",
);
assert.equal(readFileSync("packages/" + name + ".sha256", "utf8"), receipt);
console.log(receipt.trim());
