import type { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { lstatSync, realpathSync, openSync, closeSync } from "node:fs";
import { usageMetrics } from "../core/metrics";
import { fingerprint } from "../core/privacy";
import type { Transfer } from "../core/journal";

export type Filter = {
  project?: string;
  model?: string;
  since?: number;
  offset?: number;
  q?: string;
  requests?: boolean;
  anomalies?: boolean;
};
export function scope(id: string) {
  return id ? createHash("sha256").update(id).digest("hex") : "import";
}
export const capacity = 10000;
// Use a single connection in the plugin's private dataDir. No user or Host
// path is accepted as a database name. Reject pre-existing linked sidecars.
export class LocalIndex {
  private connection?: DatabaseSync;
  private closed = false;
  constructor(private root: string) {}
  async open() {
    const { DatabaseSync } = await import("node:sqlite");
    if (this.closed) throw Error("disposed");
    if (this.connection) return this;
    const path = join(realpathSync(this.root), "history-v1.sqlite");
    for (const suffix of ["", "-journal", "-wal", "-shm"]) {
      try {
        const stat = lstatSync(path + suffix);
        if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1)
          throw Error("link");
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
        if (!suffix) closeSync(openSync(path, "wx", 0o600));
      }
    }
    const db = new DatabaseSync(path, { allowExtension: false });
    try {
      db.exec(`PRAGMA trusted_schema=OFF;
      PRAGMA secure_delete=ON;
      PRAGMA journal_mode=DELETE;
      PRAGMA max_page_count=32768;
      CREATE TABLE IF NOT EXISTS entries (
        scope TEXT NOT NULL, id TEXT NOT NULL, at INTEGER NOT NULL, project TEXT NOT NULL,
        model TEXT NOT NULL, issue INTEGER NOT NULL, role TEXT NOT NULL,
        data TEXT NOT NULL, PRIMARY KEY(scope,id));
      CREATE INDEX IF NOT EXISTS by_session ON entries(scope,at DESC);
      CREATE INDEX IF NOT EXISTS by_time ON entries(at);
      CREATE INDEX IF NOT EXISTS by_issue ON entries(scope,issue,at DESC);`);
      this.connection = db;
    } catch (e) {
      db.close();
      throw e;
    }
    return this;
  }
  private get db() {
    if (!this.connection) throw Error("offline");
    return this.connection;
  }
  put(id: string, rows: Transfer[]) {
    const db = this.db,
      key = scope(id);
    const insert = db.prepare(
      "INSERT OR IGNORE INTO entries(scope,id,at,project,model,issue,role,data) VALUES(?,?,?,?,?,?,?,?)",
    );
    db.exec("BEGIN IMMEDIATE");
    let added = 0;
    try {
      for (const r of rows) {
        added += Number(
          insert.run(
            key,
            r.id,
            r.at,
            r.project,
            r.model ?? "",
            Number(!!r.issues?.length || r.state === "error" || !!r.failed),
            r.role ?? "",
            JSON.stringify(r),
          ).changes,
        );
      }
      const excess =
        Number(db.prepare("SELECT count(*) AS n FROM entries").get()?.n) -
        capacity;
      if (excess > 0)
        db.prepare(
          "DELETE FROM entries WHERE rowid IN (SELECT rowid FROM entries ORDER BY rowid ASC LIMIT ?)",
        ).run(excess);
      db.exec("COMMIT");
      return { added, evicted: Math.max(0, excess) };
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  page(id: string, f: Filter) {
    const where =
      "scope=? AND at>=? AND instr(lower(project),lower(?))>0 AND instr(lower(model),lower(?))>0 AND issue>=? AND (?=0 OR role='user') AND (?='' OR instr(lower(json_extract(data,'$.text')),lower(?))>0)";
    const params = [
      scope(id),
      f.since ?? 0,
      f.project ?? "",
      f.model ?? "",
      Number(!!f.anomalies),
      Number(!!f.requests),
      f.q ?? "",
      f.q ?? "",
    ];
    const total = Number(
      this.db
        .prepare("SELECT count(*) AS n FROM entries WHERE " + where)
        .get(...params)?.n,
    );
    const rows = this.db
      .prepare(
        "SELECT data FROM entries WHERE " +
          where +
          " ORDER BY at DESC,rowid DESC LIMIT 12 OFFSET ?",
      )
      .all(...params, f.offset ?? 0)
      .map((r) => {
        const item: Transfer = JSON.parse(String(r.data));
        const { tokens, hit } = usageMetrics(item.usage);
        return { ...item, tokens, hit };
      });
    return { rows, total };
  }
  clear(mode: "text" | "usage" | "all") {
    const where =
      mode === "text"
        ? " WHERE role<>''"
        : mode === "usage"
          ? " WHERE role=''"
          : "";
    return Number(this.db.prepare("DELETE FROM entries" + where).run().changes);
  }
  close() {
    this.closed = true;
    this.connection?.close();
    this.connection = undefined;
  }
}
export type Page = ReturnType<LocalIndex["page"]>;
export function diagnosticExport(page: Page) {
  return JSON.stringify(
    {
      schema: 2,
      scope: "turn-page",
      records: page.rows
        .filter((r) => !r.role)
        .map((r) => ({
          at: r.at,
          state: r.state,
          model: r.model ? fingerprint(r.model) : undefined,
          turn: fingerprint(r.id),
          usage: r.usage,
          hit: r.hit,
          tokens: r.tokens,
          duration: r.duration,
          tools: r.tools,
          failed: r.failed,
          issues: r.issues,
          child: r.child,
        })),
    },
    null,
    2,
  );
}
