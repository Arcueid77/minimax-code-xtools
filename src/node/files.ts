import * as zlib from "node:zlib";
import { Readable } from "node:stream";
import type { FileHandle } from "node:fs/promises";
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
// Node ends the decoder after the first frame. Carry any unconsumed bytes
// into the next decoder, without materializing the whole compressed log.
async function* frames(file: FileHandle, signal?: AbortSignal) {
  const size = (await file.stat()).size;
  if (
    size > 64 * 1024 * 1024 ||
    typeof zlib.createZstdDecompress !== "function"
  )
    throw Error("compressed input");
  let at = 0,
    count = 0,
    bytes = 0;
  while (at < size) {
    signal?.throwIfAborted();
    if (++count > 20000) throw Error("frame limit");
    async function* chunks(offset: number) {
      while (offset < size) {
        signal?.throwIfAborted();
        const buf = Buffer.alloc(Math.min(32768, size - offset));
        const { bytesRead } = await file.read(buf, 0, buf.length, offset);
        if (!bytesRead) throw Error("short frame");
        offset += bytesRead;
        yield buf.subarray(0, bytesRead);
      }
    }
    const input = Readable.from(chunks(at), { objectMode: false, signal });
    const decoder = zlib.createZstdDecompress();
    input.on("error", (err) => decoder.destroy(err)).pipe(decoder);
    try {
      for await (const chunk of decoder) {
        if ((bytes += chunk.length) > 64 * 1024 * 1024)
          throw Error("decompression limit");
        yield chunk;
      }
      if (!decoder.bytesWritten) throw Error("invalid frame");
      at += decoder.bytesWritten;
    } finally {
      input.unpipe(decoder);
      input.destroy();
      decoder.destroy();
    }
  }
}
export async function* lines(home: string, file: string, signal?: AbortSignal) {
  const handle = await openSource(home, file);
  const compressed = file.endsWith(".zstd");
  const stream = compressed
    ? Readable.from(frames(handle, signal), { objectMode: false, signal })
    : handle.createReadStream({ autoClose: false, signal });
  stream.setEncoding("utf8");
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
