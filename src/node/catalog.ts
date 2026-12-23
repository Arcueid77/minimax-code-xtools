import { locations, coworkIds } from "./locations";
import { databases, dbIndex, dbTranscript } from "./database-sources";
import { opendir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { checked, openSource, snapshot } from "./files";
import {
  sources,
  type Source,
  parse,
  clean,
  transcript,
  type Transcript,
  type Message,
} from "./formats";
import { bucket, redact, short } from "../core/privacy";
const patterns: Partial<Record<Source, [string, RegExp, number][]>> = {
  ...locations,
  claude: [[".claude/projects", /^[^/]+\/(?!agent-)[^/]+\.jsonl$/, 2]],
  codex: ["sessions", "archived_sessions"].map((p) => [
    ".codex/" + p,
    /^(?:\d{4}\/\d\d\/\d\d\/)?rollout-[^/]+\.jsonl$/,
    4,
  ]),
  kimi: [
    [".kimi/sessions", /^[^/]+\/[^/]+\/context\.jsonl$/, 3],
    [".kimi-code/sessions", /^[^/]+\/[^/]+\/agents\/main\/wire\.jsonl$/, 5],
  ],
  gemini: [[".gemini/tmp", /^[^/]+\/chats\/session-[^/]+\.jsonl?$/, 3]],
  cursor: [
    [
      ".cursor/projects",
      /^[^/]+\/agent-transcripts\/(?:[^/]+\/)?[^/]+\.(?:jsonl|txt)$/,
      4,
    ],
  ],
  opencode: [],
};
type FileRef = {
  size?: number;
  source: Source;
  file: string;
  id?: string;
  project: string;
  title: string;
  updated: number;
  handle: string;
};
async function* scan(
  home: string,
  root: string,
  regex: RegExp,
  depth: number,
  rel = "",
  limit = { n: 0 },
): AsyncGenerator<string> {
  const dir = path.join(root, rel);
  try {
    await checked(home, dir, true);
    for await (const item of await opendir(dir)) {
      if (++limit.n > 30000) return;
      if (item.isSymbolicLink()) continue;
      const next = (rel ? rel + "/" : "") + item.name;
      if (item.isDirectory() && depth > 1)
        yield* scan(home, root, regex, depth - 1, next, limit);
      else if (item.isFile() && regex.test(next)) yield next;
    }
  } catch {
    /* unavailable or not installed */
  }
}
async function openCode(home: string, ref: FileRef) {
  return snapshot(home, ref.file, (db) => {
    const messages: Message[] = [];
    let skipped = 0,
      size = 0;
    for (const [messagesTable, partsTable, role, seq] of [
      ["session_message", "session_part", "type", "seq"],
      [
        "message",
        "part",
        "json_extract(data,'$.role')",
        ref.source === "zcode" ? "sequence" : "time_created",
      ],
    ]) {
      if (
        !db
          .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?")
          .get(messagesTable)
      )
        continue;
      const rows = db
        .prepare(
          "SELECT id," +
            role +
            " AS role,substr(data,1,2000000) AS data FROM " +
            messagesTable +
            " WHERE session_id=? ORDER BY " +
            seq +
            " DESC,id DESC LIMIT 2501",
        )
        .iterate(ref.id!);
      const get = db.prepare(
        "SELECT substr(data,1,500000) AS data FROM " +
          partsTable +
          " WHERE session_id=? AND message_id=? ORDER BY " +
          (ref.source === "zcode"
            ? "sequence, id"
            : messagesTable === "message"
              ? "id"
              : "ordinal") +
          " LIMIT 60",
      );
      for (const r of rows) {
        if (messages.length >= 2500 || size > 1500000) {
          skipped++;
          break;
        }
        const row = parse(String(r.data));
        const value =
          clean(r.role, row.content) ??
          clean(
            r.role,
            get.all(ref.id!, r.id).map((p) => parse(String(p.data))),
          );
        if (value) {
          size += value.text.length;
          messages.push(value);
        }
      }
      if (messages.length) break;
    }
    return { messages: messages.reverse(), skipped };
  });
}
export class Catalog {
  private generation = 0;
  private revisions = new WeakMap<Transcript, string>();
  private files = new Map<Source, FileRef[]>();
  private scans = new Map<Source, Promise<FileRef[]>>();
  private previews = new Map<string, Transcript>();
  constructor(private home: string) {}
  dispose() {
    this.generation++;
    this.files.clear();
    this.previews.clear();
    this.scans.clear();
  }
  async list(
    source: Source,
    q = "",
    project = "",
    offset = 0,
    refresh = false,
  ) {
    if (!sources.includes(source)) throw Error("source");
    const previous = this.files.get(source);
    if (refresh) {
      this.files.delete(source);
      this.previews.clear();
    }
    let entries = this.files.get(source);
    if (!entries) {
      const generation = this.generation;
      const pending = this.scans.get(source) ?? this.index(source, previous);
      this.scans.set(source, pending);
      try {
        entries = await pending;
        if (generation !== this.generation) throw Error("expired");
        this.files.set(source, entries);
      } finally {
        if (this.scans.get(source) === pending) this.scans.delete(source);
      }
    }
    const all = entries.filter(
      (v) =>
        v.project.toLowerCase().includes(project.toLowerCase()) &&
        [v.title, v.project].join(" ").toLowerCase().includes(q.toLowerCase()),
    );
    return {
      total: all.length,
      limited: entries.length === 3000,
      rows: all
        .slice(offset, offset + 20)
        .map(({ handle, title, updated, project }) => ({
          handle,
          title,
          updated,
          project,
        })),
    };
  }
  private async index(source: Source, previous?: FileRef[]) {
    const known = new Map(previous?.map((ref) => [ref.file, ref]));
    const refs: FileRef[] = [];
    if (databases[source]) return dbIndex(this.home, source);
    const manifests = new Map<string, Map<string, string>>();
    for (const [folder, pattern, depth] of patterns[source] ?? []) {
      const root = path.join(this.home, folder);
      for await (const relative of scan(this.home, root, pattern, depth)) {
        const file = path.join(root, relative);
        try {
          const info = await checked(this.home, file);
          let identity = "";
          if (source === "cowork") {
            const folder = path.basename(path.dirname(file)),
              parent = path.dirname(path.dirname(file));
            if (/^local_[\w-]+$/.test(folder)) identity = folder;
            else {
              if (!manifests.has(parent))
                manifests.set(parent, await coworkIds(this.home, parent));
              identity = manifests.get(parent)!.get(folder) ?? "";
              if (!identity) continue;
            }
          }
          const cached = source === "cowork" ? undefined : known.get(file);
          if (
            cached &&
            cached.updated === info.mtimeMs &&
            cached.size === info.size
          ) {
            refs.push({ ...cached, handle: randomUUID() });
            if (refs.length >= 3000) break;
            continue;
          }
          const pieces = relative.split("/");
          let project = pieces[0],
            title = pieces.at(-1)!.replace(/\.(jsonl?|txt)$/, "");
          if (source === "kimi") title = pieces[1];
          if (source === "cowork") {
            project = "Cowork";
            title = identity;
          } else if (
            !file.endsWith(".zstd") &&
            !["kimi", "gemini", "cursor", "cline"].includes(source)
          ) {
            if (
              /^(messages|events|chat_history|transcript_full|session\.v\d+)$/.test(
                title,
              )
            )
              title = source === "agy" ? pieces[0] : pieces.at(-2)!;

            const fh = await openSource(this.home, file);
            try {
              const buf = Buffer.alloc(8192);
              const n = await fh.read(buf, 0, buf.length, 0);
              const head = buf.toString("utf8", 0, n.bytesRead);
              const cwd = /"cwd"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(head);
              if (cwd) project = JSON.parse(cwd[1]);
              else if (source === "codex") project = "—";
            } finally {
              await fh.close();
            }
          }
          refs.push({
            file,
            source,
            handle: randomUUID(),
            project: bucket(project),
            title: short(redact(title).text),
            updated: info.mtimeMs,
            size: info.size,
          });
          if (refs.length >= 3000) break;
        } catch {
          /* skip links and inaccessible sessions */
        }
      }
      if (refs.length >= 3000) break;
    }
    return refs.sort((a, b) => b.updated - a.updated);
  }
  async read(handle: string, signal?: AbortSignal) {
    const ref = [...this.files.values()]
      .flat()
      .find((r) => r.handle === handle);
    if (!ref) throw Error("stale handle");
    let book = this.previews.get(handle);
    if (!book) {
      const generation = this.generation;
      book =
        ref.source === "goose" || ref.source === "hermes"
          ? await dbTranscript(
              this.home,
              ref.file,
              ref.id!,
              ref.source === "hermes",
            )
          : ref.source === "opencode" || ref.source === "zcode"
            ? await openCode(this.home, ref)
            : await transcript(this.home, ref.file, ref.source, signal);
      if (generation !== this.generation || signal?.aborted)
        throw Error("expired");
      this.revisions.set(book, randomUUID());
      delete book.project;
      if (this.previews.size >= 3)
        this.previews.delete(this.previews.keys().next().value!);
      this.previews.set(handle, book);
    }
    return book;
  }
  selection(id: string, revision: string) {
    const book = this.previews.get(id);
    if (!book || !revision || this.revisions.get(book) !== revision)
      throw Error("stale");
    return book;
  }
  async preview(
    handle: string,
    offset: number,
    q: string,
    signal?: AbortSignal,
  ) {
    const book = await this.read(handle, signal);
    const rows = book.messages
      .map((m, id) => ({ ...m, id }))
      .filter((m) => m.text.toLowerCase().includes(q.toLowerCase()));
    return {
      revision: this.revisions.get(book)!,
      total: rows.length,
      skipped: book.skipped,
      rows: rows.slice(offset, offset + 8),
    };
  }
}
