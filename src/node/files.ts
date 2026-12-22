import { lstat, open, realpath, stat } from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { DatabaseSync } from "node:sqlite";
export function inside(root: string, file: string) {
  const diff = path.relative(root, file);
  return (
    !!diff &&
    !diff.startsWith(".." + path.sep) &&
    diff !== ".." &&
    !path.isAbsolute(diff)
  );
}
// All callers supply a fixed policy root. No path from a message or browser is resolved here.
export async function checked(home: string, file: string, directory = false) {
  if (!path.isAbsolute(home) || !inside(home, file)) throw Error("scope");
  const pieces = path.relative(home, file).split(path.sep);
  const base = await realpath(home);
  let here = home;
  for (const part of pieces) {
    if (
      !part ||
      part === "." ||
      part === ".." ||
      part.includes(":") ||
      /[\\/]/.test(part)
    )
      throw Error("component");
    here = path.join(here, part);
    const st = await lstat(here);
    if (st.isSymbolicLink()) throw Error("link");
  }
  const st = await lstat(file);
  if (directory ? !st.isDirectory() : !st.isFile() || st.nlink !== 1)
    throw Error("type");
  if (path.relative(path.join(base, ...pieces), await realpath(file)) !== "")
    throw Error("escape");
  return st;
}
export async function openSource(home: string, file: string) {
  const expected = await checked(home, file);
  const fh = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const actual = await fh.stat();
    if (
      !actual.isFile() ||
      actual.dev !== expected.dev ||
      actual.ino !== expected.ino ||
      actual.nlink !== 1
    )
      throw Error("changed");
    await checked(home, file);
    return fh;
  } catch (e) {
    await fh.close();
    throw e;
  }
}
export async function snapshot<T>(
  home: string,
  file: string,
  fn: (db: DatabaseSync) => T,
) {
  const { DatabaseSync } = await import("node:sqlite");
  const fh = await openSource(home, file);
  try {
    const before = await fh.stat();
    // Immutable prevents SQLite from creating sidecars or changing the source lock state.
    // A non-empty WAL is intentionally excluded from this snapshot.
    const db = new DatabaseSync(
      pathToFileURL(file).href + "?immutable=1&mode=ro",
      { readOnly: true, allowExtension: false },
    );
    try {
      db.exec("PRAGMA query_only=ON;PRAGMA trusted_schema=OFF");
      const result = fn(db);
      const after = await stat(file);
      if (after.ino !== before.ino || after.mtimeMs !== before.mtimeMs)
        throw Error("changed");
      return result;
    } finally {
      db.close();
    }
  } finally {
    await fh.close();
  }
}
export async function* lines(home: string, file: string, signal?: AbortSignal) {
  const handle = await openSource(home, file);
  const stream = handle.createReadStream({
    encoding: "utf8",
    autoClose: false,
    signal,
  });
  let line = "",
    skip = false;
  try {
    for await (const part of stream) {
      let start = 0;
      while (start < part.length) {
        const at = part.indexOf("\n", start);
        const end = at < 0 ? part.length : at;
        if (line.length + end - start > 2_000_000) skip = true;
        if (!skip) line += part.slice(start, end);
        if (at < 0) break;
        yield skip ? null : line;
        start = end + 1;
        line = "";
        skip = false;
      }
    }
    if (skip || line) yield skip ? null : line;
  } finally {
    stream.destroy();
    await handle.close();
  }
}
