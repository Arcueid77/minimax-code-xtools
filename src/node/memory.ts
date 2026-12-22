import { readFile, rename, writeFile, mkdir, unlink } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { checked } from "./files";
import { record } from "./formats";
import { redact } from "../core/privacy";
export const kinds = [
  "bookmark",
  "requirement",
  "decision",
  "tried",
  "abandoned",
  "open",
  "resolved",
  "superseded",
] as const;
export type Note = {
  id: string;
  kind: (typeof kinds)[number];
  project: string;
  text: string;
  note: string;
  tags: string;
  session: string;
  turn: string;
  updated: number;
};
function value(o: unknown, size: number) {
  if (typeof o !== "string" || o.length > size) throw Error("invalid field");
  return redact(o).text.trim();
}
export class Memory {
  private tail: Promise<unknown> = Promise.resolve();
  private db: string;
  constructor(private root: string) {
    this.db = join(root, "memory-v1.json");
  }
  private async load(): Promise<Note[]> {
    try {
      await checked(this.root, this.db);
      const notes = JSON.parse(await readFile(this.db, "utf8"));
      if (!Array.isArray(notes)) throw Error("invalid database");
      return notes;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw e;
    }
  }
  async list(q = "", project = "", kind = "", offset = 0) {
    await this.tail;
    const rows = (await this.load()).filter(
      (n) =>
        (!kind || kind === n.kind) &&
        n.project.toLowerCase().includes(project.toLowerCase()) &&
        [n.text, n.note, n.tags]
          .join("\n")
          .toLowerCase()
          .includes(q.toLowerCase()),
    );
    return { rows: rows.slice(offset, offset + 10), total: rows.length };
  }
  change(input: unknown, remove = false) {
    const job = this.tail.then(async () => {
      const o = record(input);
      await mkdir(this.root, { recursive: true, mode: 0o700 });
      const notes = await this.load(),
        existing = notes.find((n) => n.id === o.id);
      if ((remove || o.id) && (!existing || existing.updated !== o.updated))
        throw Error("stale edit");
      const result = notes.filter((n) => n !== existing);
      if (!remove) {
        const kind = o.kind as Note["kind"],
          text = value(o.text, 32000),
          project = value(o.project, 160);
        if (!kinds.includes(kind) || !text || !project)
          throw Error("invalid note");
        result.unshift({
          id: existing?.id ?? randomUUID(),
          kind,
          text,
          project,
          note: value(o.note ?? "", 4000),
          tags: value(o.tags ?? "", 300),
          session: value(o.session ?? "", 256),
          turn: value(o.turn ?? "", 256),
          updated: Math.max(Date.now(), (existing?.updated ?? 0) + 1),
        });
      }
      const serialized = JSON.stringify(result);
      if (Buffer.byteLength(serialized) > 8 * 1024 * 1024) throw Error("limit");
      const tmp = join(this.root, randomUUID() + ".tmp");
      await writeFile(tmp, serialized, { mode: 0o600, flag: "wx" });
      try {
        await rename(tmp, this.db);
      } catch (e) {
        await unlink(tmp);
        throw e;
      }
      return true;
    });
    this.tail = job.catch(() => {});
    return job;
  }
}
