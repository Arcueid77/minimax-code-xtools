import { join } from "node:path";
import { writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { snapshot } from "../node/files";
import { parse, record, clean } from "../node/formats";
import { short, bucket, redact, fingerprint } from "../core/privacy";
import { count, usageMetrics, requestMetrics } from "../core/metrics";
import type { Settings } from "../core/features";
import { enabled } from "../core/features";
export const local = (home: string) =>
  join(home, ".minimax", "v2", "sqlite", "runtime-state.sqlite");
export function scope(arg: unknown) {
  const a = record(arg);
  if (
    !Array.isArray(a.ids) ||
    !a.ids.length ||
    a.ids.length > 100 ||
    a.ids.some((id) => typeof id !== "string" || !/^[\w.:-]{1,160}$/.test(id))
  )
    throw Error("select visible sessions");
  const ids = [...new Set(a.ids as string[])];
  const text = (v: unknown) =>
    typeof v === "string" ? v.trim().slice(0, 160) : "";
  const offset =
    Number.isSafeInteger(a.offset) && Number(a.offset) > 0
      ? Math.min(Number(a.offset), 100000)
      : 0;
  const since = count(a.since) ?? 0;
  return {
    ids,
    marks: ids.map(() => "?").join(","),
    project: text(a.project),
    model: text(a.model),
    q: text(a.q),
    offset,
    since,
    requests: a.requests === true,
    anomaly: a.anomaly === true,
    turn: text(a.turn),
  };
}
function safe(v: unknown, n = 100) {
  return short(redact(String(v ?? "")).text, n);
}
export function projectSessions(home: string, arg: unknown) {
  const { ids, marks } = scope(arg);
  return snapshot(home, local(home), (db) =>
    db
      .prepare(
        "SELECT session_id,title,workspace_dir,status,updated_at_ms FROM local_runtime_sessions WHERE session_id IN (" +
          marks +
          ") ORDER BY updated_at_ms DESC",
      )
      .all(...ids)
      .map((r) => ({
        id: String(r.session_id),
        project: bucket(String(r.workspace_dir)),
        title: safe(r.title),
        at: Number(r.updated_at_ms),
        status: safe(r.status),
      })),
  );
}
export function trends(home: string, arg: unknown, prefs: Settings) {
  const { ids, marks, since, model, offset, anomaly } = scope(arg);
  return snapshot(home, local(home), (db) => {
    const where =
      " FROM local_runtime_token_usage WHERE session_id IN (" +
      marks +
      ") AND ts>=? AND (?='' OR instr(lower(model),lower(?))>0)";
    const args = [...ids, since, model, model];
    const daily = db
      .prepare(
        "SELECT date(ts/1000,'unixepoch','localtime') AS day,count(*) AS n, sum(input_tokens+output_tokens+cache_read_tokens+cache_write_tokens) AS total,count(input_tokens+output_tokens+cache_read_tokens+cache_write_tokens) AS known" +
          where +
          " GROUP BY day ORDER BY day DESC LIMIT 371",
      )
      .all(...args)
      .map((r) => ({
        day: String(r.day),
        requests: Number(r.n),
        tokens: r.known === r.n ? count(r.total) : undefined,
      }));
    const data = db
      .prepare(
        "SELECT session_id,turn_id,ts,model,input_tokens,output_tokens,cache_read_tokens,cache_write_tokens" +
          where +
          " ORDER BY ts DESC,id DESC LIMIT 1001",
      )
      .all(...args);
    const all = data.slice(0, 1000).map((r) => {
      const usage = {
        inputTokens: count(r.input_tokens),
        outputTokens: count(r.output_tokens),
        cacheReadTokens: count(r.cache_read_tokens),
        cacheWriteTokens: count(r.cache_write_tokens),
      };
      return {
        id: String(r.session_id),
        turn: String(r.turn_id ?? ""),
        model: safe(r.model),
        at: Number(r.ts),
        ...usage,
        ...usageMetrics(usage),
        delta: undefined as number | undefined,
        alert: false,
      };
    });
    const prev = new Map<string, (typeof all)[number]>();
    for (const r of [...all].reverse()) {
      const key = JSON.stringify([r.id, r.model]);
      const before = prev.get(key);
      if (
        before &&
        r.model &&
        r.hit != null &&
        before.hit != null &&
        r.at - before.at <= 300000 &&
        (r.totalInput ?? 0) >= 1000 &&
        (before.totalInput ?? 0) >= 1000
      ) {
        r.delta = Math.round((r.hit - before.hit) * 10) / 10;
        r.alert =
          enabled(prefs, "alerts") &&
          prefs.rules.cache.enabled &&
          -r.delta >= prefs.rules.cache.threshold;
      }
      prev.set(key, r);
    }
    const filtered = all.filter((r) => !anomaly || r.alert);
    return {
      daily,
      requests: filtered.slice(offset, offset + 20),
      limited: data.length > 1000,
      total: filtered.length,
    };
  });
}
export function messages(home: string, arg: unknown) {
  const { ids, marks, q, offset, turn, requests, since } = scope(arg);
  return snapshot(home, local(home), (db) => {
    const rows = db
      .prepare(
        "SELECT session_id,role,turn_id,created_at_ms,CASE WHEN length(data_json)<=1000000 THEN data_json END AS data FROM local_runtime_message_rows WHERE session_id IN (" +
          marks +
          ") AND created_at_ms>=? AND (?='' OR turn_id=?) AND (?=0 OR role='user') AND (?='' OR CASE WHEN length(data_json)<=1000000 AND json_valid(data_json) THEN instr(lower(json_extract(data_json,'$.msg_content')),lower(?))>0 ELSE 0 END) AND (role IN ('user','assistant') OR (?='' AND json_valid(data_json) AND json_extract(data_json,'$.kind') IN ('compaction','compaction_start','compaction_failed','compact_history','context_compaction'))) ORDER BY created_at_ms DESC,id DESC LIMIT 13 OFFSET ?",
      )
      .all(...ids, since, turn, turn, Number(requests), q, q, q, offset);
    const results = rows.slice(0, 12).map((r) => {
      const obj = parse(String(r.data ?? ""));
      const msg = clean(r.role, obj.msg_content);
      const ctx = record(obj.context_usage);
      const kind = String(obj.kind ?? obj.msg_type);
      return {
        id: String(r.session_id),
        turn: safe(r.turn_id, 160),
        role: safe(r.role),
        at: Number(r.created_at_ms),
        text: msg?.text ?? "",
        counts: msg?.counts ?? {},
        clipped: !r.data || !!msg?.clipped,
        context: count(ctx.used_tokens ?? ctx.usedTokens),
        limit: count(ctx.context_window_tokens ?? ctx.contextWindowTokens),
        compression: [
          "compaction",
          "compaction_start",
          "compaction_failed",
          "compact_history",
          "context_compaction",
        ].includes(kind)
          ? kind
          : undefined,
        timing: requestMetrics(record(obj.usage)),
      };
    });
    return { rows: results, more: rows.length > 12 };
  });
}
export type Trends = Awaited<ReturnType<typeof trends>>;
export type Excerpt = Awaited<ReturnType<typeof messages>>["rows"][number];
export function report(data: Trends) {
  return JSON.stringify(
    {
      scope: "request-page",
      limited: data.limited,
      requests: data.requests.map(({ id, model, turn, ...r }) => ({
        ...r,
        session: fingerprint(id),
        model: fingerprint(model),
        turn: fingerprint(turn),
      })),
    },
    null,
    2,
  );
}
export async function markdown(root: string, entries: unknown) {
  if (!Array.isArray(entries) || !entries.length || entries.length > 100)
    throw Error("selection");
  const safeRows = entries.map(record);
  if (
    safeRows.some(
      (r) =>
        typeof r.text !== "string" ||
        !r.text ||
        r.text.length > 32000 ||
        typeof r.at !== "number" ||
        !["user", "assistant"].includes(String(r.role)),
    )
  )
    throw Error("invalid");
  const body = safeRows
    .sort((a, b) => Number(a.at) - Number(b.at))
    .map((r) => {
      const text = redact(String(r.text))
        .text.replaceAll("\r\n", "\n")
        .replaceAll("\r", "\n");
      const fence = "`".repeat(
        Math.max(
          3,
          ...Array.from(text.matchAll(/`+/g), (m) => m[0].length + 1),
        ),
      );
      return (
        "## " +
        String(r.role) +
        " · " +
        new Date(Number(r.at)).toISOString() +
        " · " +
        fingerprint(String(r.id)) +
        "\n\n" +
        fence +
        "text\n" +
        text +
        (r.clipped ? "\n[…]" : "") +
        "\n" +
        fence
      );
    })
    .join("\n\n");
  const file = join(root, "excerpts-" + randomUUID() + ".md");
  await writeFile(file, "# XTools · Local excerpts\n\n" + body + "\n", {
    mode: 0o600,
    flag: "wx",
  });
  return file;
}
