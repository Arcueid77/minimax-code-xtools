import { join } from "node:path";
import { snapshot } from "./files";
import { parse, record, clean } from "./formats";
import {
  count,
  requestMetrics,
  usageMetrics,
  type Usage,
} from "../core/metrics";
import { bucket, fingerprint, short, redact } from "../core/privacy";
export type Session = {
  sessionId: string;
  title?: string;
  updatedAtMs: number;
  workspaceDir: string;
  status: string;
  lastAssistantText?: string;
};
export type SessionApi = {
  list: () => Promise<{ sessions: Session[] }>;
  get: (id: string) => Promise<Session>;
};
export type Filter = {
  project?: string;
  model?: string;
  since?: number;
  offset?: number;
  q?: string;
  requests?: boolean;
  anomalies?: boolean;
};
export function summary(s: Session) {
  return {
    id: s.sessionId,
    title: short(redact(s.title || s.sessionId).text),
    project: bucket(s.workspaceDir),
    at: s.updatedAtMs,
    status: s.status,
  };
}
export async function sessions(api: SessionApi, filters: Filter) {
  const group = (await api.list()).sessions
    .map(summary)
    .filter(
      (s) =>
        s.at >= (filters.since ?? 0) &&
        s.project
          .toLowerCase()
          .includes((filters.project ?? "").toLowerCase()) &&
        s.title.toLowerCase().includes((filters.q ?? "").toLowerCase()),
    );
  return group.slice(0, 50);
}
type Request = {
  at: number;
  model: string;
  turn: string;
  usage: Usage;
  rate?: number;
  tokens?: number;
  alerts: string[];
};
const local = (home: string) =>
  join(home, ".minimax/v2/sqlite/runtime-state.sqlite");
function usage(row: Record<string, unknown>): Usage {
  return {
    inputTokens: count(row.input_tokens),
    outputTokens: count(row.output_tokens),
    cacheReadTokens: count(row.cache_read_tokens ?? row.cache_read),
    cacheWriteTokens: count(row.cache_write_tokens ?? row.cache_write),
  };
}
export async function history(
  home: string,
  api: SessionApi,
  id: string,
  filter: Filter,
) {
  const session = await api.get(id);
  if (!id || session.sessionId !== id) throw Error("inaccessible");
  const info = summary(session);
  const data = await snapshot(home, local(home), (db) => {
    const valid = db
      .prepare(
        "SELECT 1 FROM local_runtime_sessions WHERE session_id=? AND workspace_dir=?",
      )
      .get(id, session.workspaceDir);
    if (!valid) throw Error("projection missing");
    const rows = db
      .prepare(
        "SELECT ts,turn_id,model,input_tokens,output_tokens,cache_read_tokens,cache_write_tokens FROM local_runtime_token_usage WHERE session_id=? AND ts>=? AND instr(lower(model),lower(?))>0 ORDER BY ts DESC,id DESC LIMIT 1001",
      )
      .all(id, filter.since ?? 0, filter.model ?? "");
    const recent = rows.slice(0, 1000).map((r): Request => {
      const u = usage(r),
        { tokens, hit } = usageMetrics(u);
      return {
        at: Number(r.ts),
        turn: String(r.turn_id),
        model: short(redact(String(r.model)).text),
        usage: u,
        tokens,
        rate: hit,
        alerts: [],
      };
    });
    for (let i = 0; i < recent.length; i++) {
      const r = recent[i],
        prev = recent[i + 1];
      if (
        prev &&
        prev.model === r.model &&
        prev.rate != null &&
        r.rate != null &&
        prev.rate - r.rate >= 30 &&
        r.at - prev.at <= 300000 &&
        (usageMetrics(prev.usage).totalInput ?? 0) >= 1000 &&
        (usageMetrics(r.usage).totalInput ?? 0) >= 1000
      )
        r.alerts.push("cache ↓");
    }
    const filtered = recent.filter((r) => !filter.anomalies || r.alerts.length);
    const offset = filter.offset ?? 0;
    const requests = filtered.slice(offset, offset + 20);
    return {
      info,
      requests,
      limited: rows.length > 1000,
      total: filtered.length,
    };
  });
  return data;
}
export async function messages(
  home: string,
  api: SessionApi,
  id: string,
  filter: Filter,
  turn = "",
) {
  const s = await api.get(id);
  if (!id || s.sessionId !== id) throw Error("inaccessible");
  const info = summary(s);
  const rows = await snapshot(home, local(home), (db) => {
    if (
      !db
        .prepare(
          "SELECT 1 FROM local_runtime_sessions WHERE session_id=? AND workspace_dir=?",
        )
        .get(id, s.workspaceDir)
    )
      throw Error("projection missing");
    return db
      .prepare(
        "SELECT role,msg_id,turn_id,created_at_ms,CASE WHEN length(data_json)<=2000000 THEN data_json END AS data FROM local_runtime_message_rows WHERE session_id=? AND (?='' OR turn_id=?) AND (?=0 OR role='user') AND (?='' OR instr(lower(json_extract(data_json,'$.msg_content')),lower(?))>0) ORDER BY created_at_ms DESC,id DESC LIMIT 13 OFFSET ?",
      )
      .all(
        id,
        turn,
        turn,
        Number(!!filter.requests),
        filter.q ?? "",
        filter.q ?? "",
        filter.offset ?? 0,
      );
  });
  return {
    info,
    more: rows.length > 12,
    rows: rows.slice(0, 12).map((r) => {
      const row = parse(String(r.data)),
        msg = clean(r.role, row.msg_content),
        u = record(row.usage);
      const timing = requestMetrics(u),
        ctx = record(row.context_usage);
      const compressionKind = String(row.kind ?? row.msg_type);
      const compressed = [
        "compaction_failed",
        "compaction_start",
        "compaction",
        "compact_history",
        "context_compaction",
      ].includes(String(row.kind ?? row.msg_type));
      return {
        id: String(r.msg_id),
        turn: String(r.turn_id),
        role: String(r.role),
        text: msg?.text ?? "",
        clipped: !r.data || msg?.clipped,
        at: Number(r.created_at_ms),
        usage: usage(u),
        timing,
        compressed,
        compressionKind: compressed ? compressionKind : undefined,
        context: count(ctx.used_tokens ?? ctx.usedTokens),
        limit: count(ctx.context_window_tokens ?? ctx.contextWindowTokens),
      };
    }),
  };
}
export function diagnosticExport(data: Awaited<ReturnType<typeof history>>) {
  return JSON.stringify(
    {
      schema: 1,
      scope: "request-page",
      limited: data.limited,
      records: data.requests.map((r) => ({
        at: r.at,
        model: "model-" + fingerprint(r.model),
        turn: fingerprint(r.turn),
        ...r.usage,
        hit: r.rate,
        tokens: r.tokens,
        alerts: r.alerts,
      })),
    },
    null,
    2,
  );
}
export type History = Awaited<ReturnType<typeof history>>;
export type Messages = Awaited<ReturnType<typeof messages>>;
