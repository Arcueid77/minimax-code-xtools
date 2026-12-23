export type Usage = {
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
};
export function count(n: unknown) {
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : undefined;
}
export function usageMetrics(u?: Usage) {
  const input = count(u?.inputTokens),
    output = count(u?.outputTokens),
    read = count(u?.cacheReadTokens),
    write = count(u?.cacheWriteTokens);
  const totalInput =
    input != null && read != null && write != null
      ? input + read + write
      : undefined;
  const tokens =
    totalInput != null && output != null ? totalInput + output : undefined;
  return {
    totalInput,
    tokens,
    hit:
      totalInput && read != null
        ? Math.round((read * 1000) / totalInput) / 10
        : undefined,
  };
}
// Only use durations projected on this exact assistant message.
export function requestMetrics(u: Record<string, unknown>) {
  const decode = count(u.decode_duration_ms),
    request = count(u.request_duration_ms),
    output = count(u.output_tokens);
  const invalid = !!(
    request &&
    decode &&
    (decode > request || (decode < request / 10 && output && output > decode))
  );
  const ttft = count(u.ttft_ms);
  return {
    decode: invalid ? undefined : decode,
    request,
    tps:
      !invalid && decode && output
        ? Math.round((output * 10000) / decode) / 10
        : undefined,
    ttft:
      ttft ??
      (!invalid && request && decode && request >= decode
        ? request - decode
        : undefined),
    estimated: ttft == null && !!(!invalid && request && decode),
  };
}
export type Context = {
  window: number;
  tokens?: number;
  percent?: number;
  breakdown?: readonly { kind: string; tokens: number }[];
};
export type Tool = {
  id: string;
  name: string;
  start: number;
  signature?: string;
  file?: string;
  status?: "ok" | "denied" | "error" | "interrupted";
  ms?: number;
  reason?: string;
};
export type Turn = {
  id: string;
  agent?: string;
  model?: string;
  start: number;
  last: number;
  end?: number;
  status: "running" | "completed" | "error" | "aborted" | "interrupted";
  duration?: number;
  usage?: Usage;
  tools: Tool[];
  repeat: number;
  fail: number;
  previous?: string;
  issues: string[];
  overlaps: string[];
  trimmed?: boolean;
};
export function failures(text?: string) {
  if (!text) return undefined;
  const s = text.slice(0, 2000);
  return /timeout|timed out|超时/i.test(s)
    ? "timeout"
    : /not found|ENOENT|不存在/i.test(s)
      ? "not found"
      : /denied|EACCES|权限/i.test(s)
        ? "permission"
        : s.match(/exit (?:code|status)[: ]+(-?\d+)/i)?.[0].toLowerCase();
}
export function agentTotals(turns: Turn[]) {
  const map = new Map<
    string,
    {
      latest: Turn;
      total?: number;
      partial: boolean;
      failures: number;
      first: number;
    }
  >();
  for (const t of turns) {
    const id = t.agent ?? "",
      prev = map.get(id),
      n = usageMetrics(t.usage).tokens;
    map.set(id, {
      latest: t,
      first: prev?.first ?? t.start,
      total: n == null ? prev?.total : (prev?.total ?? 0) + n,
      partial: !!prev?.partial || n == null,
      failures:
        (prev?.failures ?? 0) +
        t.tools.filter((c) => c.status === "error" || c.status === "denied")
          .length +
        Number(t.status === "error"),
    });
  }
  return [...map.values()].sort((a, b) => (b.total ?? -1) - (a.total ?? -1));
}
export function selectTurns<
  T extends {
    project: string;
    model?: string;
    start: number;
    issues: string[];
  },
>(history: T[], project = "", model = "", since = 0, alerts = false) {
  return history.filter(
    (t) =>
      t.start >= since &&
      t.project.toLowerCase().includes(project.toLowerCase()) &&
      (t.model ?? "").toLowerCase().includes(model.toLowerCase()) &&
      (!alerts || t.issues.length),
  );
}
