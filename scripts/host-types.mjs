import {
  openSync,
  readSync,
  closeSync,
  existsSync,
  readFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
// Read the one public authoring declaration from a local Desktop ASAR. No execution or extraction of application code.
export function declarationFromArchive(archive) {
  const file = openSync(archive, "r");
  try {
    function bytes(offset, length) {
      if (
        !Number.isSafeInteger(offset) ||
        offset < 0 ||
        !Number.isSafeInteger(length) ||
        length < 1 ||
        length > 32 * 1024 * 1024
      )
        throw Error("Unexpected archive layout");
      const data = Buffer.alloc(length);
      if (readSync(file, data, 0, length, offset) !== length)
        throw Error("Truncated archive");
      return data;
    }
    const header = bytes(0, 16);
    let node = JSON.parse(bytes(16, header.readUInt32LE(12)).toString("utf8"));
    for (const name of "node_modules/@mavis/local-runtime-v2/assets/skills/extension-creator/references/api/mcode-plugin-extension.ts".split(
      "/",
    ))
      node = node?.files?.[name];
    if (!node?.offset || node.size > 2_000_000)
      throw Error("Set XTOOLS_SDK to the extension authoring declarations.");
    const declarations = bytes(
      8 + header.readUInt32LE(4) + Number(node.offset),
      node.size,
    );
    if (!declarations.includes("@minimax/mcode-plugin-extension"))
      throw Error("Unexpected SDK file");
    return declarations;
  } finally {
    closeSync(file);
  }
}
export function hostTypes() {
  if (process.env.XTOOLS_SDK) return readFileSync(process.env.XTOOLS_SDK);
  const asar =
    process.env.LOCALAPPDATA &&
    join(process.env.LOCALAPPDATA, "Programs/MiniMax Code/resources/app.asar");
  if (asar && existsSync(asar)) return declarationFromArchive(asar);
  const seeded = join(
    homedir(),
    ".minimax/.builtin-skills/extension-creator/references/api/mcode-plugin-extension.ts",
  );
  if (existsSync(seeded)) return readFileSync(seeded);
  throw Error("Set XTOOLS_SDK to the host extension declaration file.");
}
