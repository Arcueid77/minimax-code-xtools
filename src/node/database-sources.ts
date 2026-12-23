import { randomUUID } from "node:crypto";
import path from "node:path";
import { snapshot } from "./files";
import { clean, type Transcript } from "./formats";
import { bucket, redact, short } from "../core/privacy";
import type { Source } from "../core/sources";
import type { DatabaseSync } from "node:sqlite";
export const databases: Partial<Record<Source, string[]>> = {
  opencode: [".local/share/opencode/opencode.db"],
  zcode: [".zcode/cli/db/db.sqlite"],
  hermes: [".hermes/state.db"],
  goose: [
    ".local/share/goose/sessions/sessions.db",
    "AppData/Roaming/Block/goose/data/sessions/sessions.db",
    "Library/Application Support/Block/goose/sessions/sessions.db",
  ],
};
function fields(db: DatabaseSync, table: string) {
  if (
    !db
      .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?")
      .get(table)
  )
    return new Set<string>();
  return new Set(
    db
      .prepare("PRAGMA table_info(" + table + ")")
      .all()
      .map((x) => String(x.name)),
  );
}
function allowed(db: DatabaseSync, hermes: boolean) {
  const cols = fields(db, "sessions");
  const filters = [hermes ? "source IN ('cli','tui')" : "session_type='user'"];
  if (cols.has("hidden")) filters.push("hidden=0");
  if (cols.has("schedule_id")) filters.push("schedule_id IS NULL");
  return filters.join(" AND ");
}
export async function dbIndex(home: string, source: Source) {
  const rows = [];
  for (const rel of databases[source] ?? []) {
    const file = path.join(home, rel);
    try {
      const list = await snapshot(home, file, (db) => {
        let sql: string;
        if (source === "opencode" || source === "zcode") {
          const table =
            source === "opencode" &&
            fields(db, "session_v2").has("time_updated")
              ? "session_v2"
              : "session";
          const cols = fields(db, table);
          sql =
            "SELECT id,substr(title,1,500) title,substr(directory,1,2000) directory,time_updated FROM " +
            table +
            (cols.has("parent_id") ? " WHERE parent_id IS NULL" : "");
        } else {
          const h = source === "hermes",
            c = fields(db, "sessions");
          const dates = ["last_activity_at", "ended_at", "started_at"].filter(
            (x) => c.has(x),
          );
          const time = dates.length
            ? "1000*coalesce(" + dates.join(",") + ",0)"
            : "0";
          const select = h
            ? (c.has("title") ? "substr(title,1,500)" : "NULL") +
              " title," +
              (c.has("cwd") ? "substr(cwd,1,2000)" : "NULL") +
              " directory," +
              time
            : "substr(name,1,500) title,substr(working_dir,1,2000) directory,1000*unixepoch(updated_at)";
          sql =
            "SELECT id," +
            select +
            " time_updated FROM sessions WHERE " +
            allowed(db, h);
        }
        return db
          .prepare(sql + " ORDER BY time_updated DESC LIMIT 3000")
          .all()
          .map((r) => ({
            source,
            file,
            id: String(r.id),
            handle: randomUUID(),
            project: bucket(String(r.directory ?? "—")),
            title: short(redact(String(r.title || r.id)).text),
            updated: Number(r.time_updated) || 0,
          }));
      });
      rows.push(...list);
    } catch {
      /* missing or unsupported local schema */
    }
  }
  return rows.sort((a, b) => b.updated - a.updated).slice(0, 3000);
}
export async function dbTranscript(
  home: string,
  file: string,
  id: string,
  hermes: boolean,
): Promise<Transcript> {
  return snapshot(home, file, (db) => {
    if (
      !db
        .prepare("SELECT 1 FROM sessions WHERE id=? AND " + allowed(db, hermes))
        .get(id)
    )
      throw Error("not visible");
    const names = fields(db, "messages");
    const col = hermes ? "content" : "content_json";
    const conditions = [
      "session_id=?",
      "role IN ('user','assistant')",
      "length(CAST(" + col + " AS BLOB))<=2000000",
    ];
    if (hermes) {
      if (names.has("active")) conditions.push("active=1");
      if (names.has("_compressed_summary"))
        conditions.push("_compressed_summary=0");
    } else if (names.has("metadata_json"))
      conditions.push(
        "metadata_json IS NULL OR (json_valid(metadata_json) AND coalesce(json_extract(metadata_json,'$.userVisible'),1)=1)",
      );
    const sql =
      "SELECT role," +
      col +
      " body FROM messages WHERE " +
      conditions.map((x) => "(" + x + ")").join(" AND ") +
      " ORDER BY id DESC LIMIT 2501";
    const out: Transcript = { messages: [], skipped: 0 };
    let size = 0;
    for (const row of db.prepare(sql).iterate(id)) {
      let body: unknown = row.body;
      if (typeof body !== "string") continue;
      if (!hermes || body.startsWith("[")) {
        try {
          const arr = JSON.parse(body);
          if (Array.isArray(arr)) body = arr;
          else if (!hermes) continue;
        } catch {
          if (!hermes) continue;
        }
      }
      const m = clean(row.role, body);
      if (!m) continue;
      if ((size += m.text.length) > 1500000 || out.messages.length >= 2500) {
        out.skipped++;
        break;
      }
      out.messages.push(m);
    }
    out.messages.reverse();
    return out;
  });
}
