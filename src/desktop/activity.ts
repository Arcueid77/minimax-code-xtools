import path from "node:path";
import { snapshot } from "../node/files";
import { local, scope } from "./history";
import { count, usageMetrics } from "../core/metrics";
import { enabled, type Rule, type Settings } from "../core/features";
import { redact, short, fingerprint } from "../core/privacy";
const safe = (value: unknown) => short(redact(String(value ?? "")).text);
const running = (s: string) =>
  ["running", "in_progress", "executing", "active"].includes(s);
const failed = (s: string) =>
  ["error", "failed", "failure", "denied"].includes(s);
type Alarm = { rule: Rule; value: number; id: string };
function files(workspace: string, json: unknown) {
  if (!workspace || typeof json !== "string" || json.length > 8192) return [];
  try {
    const v = JSON.parse(json);
    if (Array.isArray(v))
      return v
        .slice(0, 16)
        .filter((x): x is string => typeof x === "string" && !!x)
        .map((p) =>
          fingerprint(path.win32.resolve(workspace, p).toLowerCase()),
        );
  } catch {}
  return [];
}
export function activity(
  home: string,
  arg: unknown,
  prefs: Settings,
  watch = false,
  now = Date.now(),
) {
  const { ids, marks } = scope(arg);
  if (watch && ids.length !== 1) throw Error("one session");
  return snapshot(home, local(home), (db) => {
    const agents = db
      .prepare(
        "WITH RECURSIVE tree(id) AS (SELECT session_id FROM local_runtime_sessions WHERE session_id IN (" +
          marks +
          ") UNION SELECT s.session_id FROM local_runtime_sessions s JOIN tree t ON s.parent_session_id=t.id LIMIT 150) SELECT s.session_id,s.parent_session_id,s.agent_name,s.title,s.workspace_dir,s.status,s.created_at_ms,s.updated_at_ms FROM local_runtime_sessions s JOIN tree t ON t.id=s.session_id",
      )
      .all(...ids);
    if (!agents.length) throw Error("not a local session");
    const keys = agents.map((s) => String(s.session_id)),
      set = keys.map(() => "?").join(",");
    const totals = db
      .prepare(
        "SELECT session_id,sum(input_tokens+output_tokens+cache_read_tokens+cache_write_tokens) AS total,count(input_tokens+output_tokens+cache_read_tokens+cache_write_tokens) AS known,count(*) AS n FROM local_runtime_token_usage WHERE session_id IN (" +
          set +
          ") GROUP BY session_id",
      )
      .all(...keys);
    const tools = db
      .prepare(
        "SELECT session_id,turn_id,tool_name,tool_call_id,tool_status,created_at_ms,completed_at_ms,CASE WHEN length(paths_json)<=8192 THEN paths_json END AS paths FROM local_runtime_turn_diff_journal WHERE session_id IN (" +
          set +
          ") AND tool_call_id IS NOT NULL AND tool_name IS NOT NULL ORDER BY created_at_ms DESC LIMIT 301",
      )
      .all(...keys);
    const requests = db
      .prepare(
        "SELECT session_id,model,turn_id,ts,input_tokens,output_tokens,cache_read_tokens,cache_write_tokens FROM local_runtime_token_usage WHERE session_id IN (" +
          set +
          ") ORDER BY ts DESC,id DESC LIMIT 501",
      )
      .all(...keys);
    const turns = db
      .prepare(
        "SELECT session_id,turn_id,status,accepted_at_ms,completed_at_ms FROM local_runtime_turn_ingress WHERE session_id IN (" +
          set +
          ") ORDER BY accepted_at_ms DESC LIMIT 200",
      )
      .all(...keys);
    const alarms: Alarm[] = [];
    function emit(rule: Rule, value: number | undefined, id: string) {
      const p = prefs.rules[rule];
      if (
        enabled(prefs, "alerts") &&
        p.enabled &&
        value != null &&
        value >= p.threshold
      )
        alarms.push({ rule, value, id });
    }
    const windows: { file: string; id: string; start: number; end: number }[] =
      [];
    const conflicts = new Set<string>();
    const members = agents.map((s) => {
      const id = String(s.session_id),
        parent = String(s.parent_session_id ?? ""),
        state = safe(s.status);
      const sum = totals.find((t) => t.session_id === id);
      const tokens = sum && sum.known === sum.n ? count(sum.total) : undefined;
      if (parent && keys.includes(parent)) emit("agent", tokens, id);
      const samples = requests.slice(0, 500).filter((r) => r.session_id === id);
      const last = samples[0];
      const turn = turns.find((t) => t.session_id === id);
      const started = count(turn?.accepted_at_ms),
        ended = count(turn?.completed_at_ms);
      const current = String(turn?.turn_id ?? last?.turn_id ?? "");
      const usage = (r: typeof last) =>
        usageMetrics({
          inputTokens: count(r.input_tokens),
          outputTokens: count(r.output_tokens),
          cacheReadTokens: count(r.cache_read_tokens),
          cacheWriteTokens: count(r.cache_write_tokens),
        });
      if (last && last.model && last.turn_id === current) {
        const before = samples.find((r, i) => i > 0 && r.model === last.model);
        if (before && Number(last.ts) - Number(before.ts) <= 300000) {
          const a = usage(before),
            b = usage(last);
          if (
            (a.totalInput ?? 0) >= 1000 &&
            (b.totalInput ?? 0) >= 1000 &&
            a.hit != null &&
            b.hit != null
          )
            emit("cache", Math.round((a.hit - b.hit) * 10) / 10, id);
        }
      }
      const turnUsage = samples
        .filter((r) => current && r.turn_id === current)
        .map((r) => usage(r).tokens);
      const total =
        turnUsage.length &&
        turnUsage.every((v) => v != null) &&
        requests.length <= 500
          ? turnUsage.reduce((a, b) => a + b, 0)
          : undefined;
      emit("turn", total, id);
      const seen = new Set<string>();
      const calls = tools
        .slice(0, 300)
        .filter(
          (t) =>
            t.session_id === id &&
            !seen.has(String(t.tool_call_id)) &&
            seen.add(String(t.tool_call_id)),
        )
        .map((r) => {
          const start = count(r.created_at_ms),
            end = count(r.completed_at_ms),
            status = safe(r.tool_status);
          const names = files(String(s.workspace_dir ?? ""), r.paths);
          const pending = running(status) && running(state) && !end;
          const until = end ?? (pending ? now : undefined);
          if (
            start != null &&
            until != null &&
            until > start &&
            (pending ||
              ["ok", "success", "completed", "succeeded"].includes(status)) &&
            /write|edit|patch|replace|save/i.test(String(r.tool_name))
          )
            for (const file of names) {
              if (
                windows.some(
                  (w) =>
                    w.id !== id &&
                    w.file === file &&
                    w.start < until &&
                    start < w.end,
                )
              ) {
                conflicts.add(id);
                for (const w of windows)
                  if (
                    w.id !== id &&
                    w.file === file &&
                    w.start < until &&
                    start < w.end
                  )
                    conflicts.add(w.id);
              }
              windows.push({ file, id, start, end: until });
            }
          const ms =
            start != null && until != null && until >= start
              ? until - start
              : undefined;
          if (current && r.turn_id === current && ms != null)
            emit("slow", Math.floor(ms / 1000), id);
          return {
            name: safe(r.tool_name),
            status,
            ms,
            pending,
            at: start,
            failed: failed(status),
            signature:
              names.length && r.turn_id === current && current
                ? [r.tool_name, ...names].join("/")
                : undefined,
          };
        });
      let repeated = 0;
      for (const call of calls) {
        if (!call.signature || call.signature !== calls[0].signature) break;
        repeated++;
      }
      emit("repeat", repeated, id);
      const at = Math.max(
        Number(s.updated_at_ms ?? 0),
        Number(last?.ts ?? 0),
        calls[0]?.at ?? 0,
        started ?? 0,
      );
      if (
        at > 0 &&
        running(state) &&
        running(safe(turn?.status)) &&
        ended == null
      )
        emit("idle", Math.floor((now - at) / 1000), id);
      return {
        id,
        parent,
        name: safe(s.agent_name),
        title: safe(s.title),
        state,
        model: safe(last?.model),
        start: count(s.created_at_ms),
        at: count(s.updated_at_ms),
        tokens,
        total,
        ms:
          started != null && ended != null && ended >= started
            ? ended - started
            : undefined,
        failed: failed(state) || calls.some((c) => c.failed),
        active: running(state),
        calls: calls.slice(0, 8).map(({ signature, ...r }) => r),
      };
    });
    if (watch) {
      const ctx = db
        .prepare(
          "SELECT json_extract(data_json,'$.context_usage.used_tokens') AS used,json_extract(data_json,'$.context_usage.context_window_tokens') AS capacity FROM local_runtime_message_rows WHERE session_id=? AND role='assistant' AND json_valid(data_json) ORDER BY created_at_ms DESC,id DESC LIMIT 1",
        )
        .get(ids[0]);
      const limit = count(ctx?.capacity),
        used = count(ctx?.used);
      if (limit && used != null)
        emit("context", Math.floor((used * 100) / limit), ids[0]);
    }
    const root = members.find((m) => m.id === ids[0]);
    return {
      alarms,
      conflicts: [...conflicts],
      limited:
        agents.length >= 150 || tools.length > 300 || requests.length > 500,
      members: watch
        ? []
        : members.sort((a, b) => (b.tokens ?? -1) - (a.tokens ?? -1)),
      current: root?.total,
    };
  });
}
export type Activity = Awaited<ReturnType<typeof activity>>;
