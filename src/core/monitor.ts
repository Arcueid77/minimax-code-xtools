import { enabled, rules, type Rule, type Settings } from "./features";
import {
  count,
  failures,
  usageMetrics,
  type Turn,
  type Context,
  type Usage,
} from "./metrics";
import { fingerprint, short } from "./privacy";
export type Signal = {
  rule: Rule;
  value: number;
  time: number;
  turn: string;
  agent?: string;
};
export type Monitor = {
  turns: Turn[];
  alerts: Signal[];
  last: Partial<Record<Rule, number>>;
  muted: Partial<Record<Rule, number>>;
  context?: Context;
  totals?: Usage;
};
export function initial(): Monitor {
  return { turns: [], alerts: [], last: {}, muted: {} };
}
type Key = { turnId: string; agentId?: string };
type Event = (
  | { type: "start"; startedAt: number; model?: string }
  | {
      type: "end";
      status: "completed" | "error" | "aborted";
      durationMs: number;
      usage?: Usage;
    }
  | {
      type: "call";
      startedAt: number;
      toolCallId: string;
      toolName: string;
      input?: unknown;
      server?: string;
    }
  | {
      type: "result";
      toolCallId: string;
      status: "ok" | "error" | "denied";
      durationMs: number;
      output?: { text?: string };
    }
) &
  Key;
type Other =
  | { type: "tick" | "reset" }
  | { type: "measure"; context: Context; totals?: Usage };
function alert(
  m: Monitor,
  s: Settings,
  rule: Rule,
  value: number | undefined,
  now: number,
  t?: Turn,
) {
  const r = s.rules[rule];
  if (
    !enabled(s, "alerts") ||
    !r.enabled ||
    value == null ||
    value < r.threshold ||
    (m.muted[rule] ?? 0) > now
  )
    return;
  if (t && !t.issues.includes(rule)) t.issues.push(rule);
  if (now - (m.last[rule] ?? -Infinity) < r.cooldown * 1000) return;
  m.last[rule] = now;
  m.alerts = [
    { rule, value, time: now, turn: t?.id ?? "", agent: t?.agent },
    ...m.alerts.filter((a) => a.rule !== rule),
  ].slice(0, 8);
}
export function ignore(m: Monitor, rule: Rule, now: number) {
  m.alerts = m.alerts.filter((a) => a.rule !== rule);
  m.muted[rule] = now + 15 * 60_000;
}
function signature(name: string, input: unknown, server = "") {
  if (input == null) return;
  const o = input as Record<string, unknown>;
  const v =
    typeof o.command === "string"
      ? o.command + "\n" + String(o.cwd ?? o.workdir ?? "")
      : JSON.stringify(input);
  if (!v || v.length > 64000) return;
  return fingerprint(server + ":" + name + ":" + v);
}
function written(name: string, input: unknown) {
  if (
    !/write|edit|patch|replace|save/i.test(name) ||
    !input ||
    typeof input !== "object"
  )
    return;
  const v = input as Record<string, unknown>,
    p = v.file_path ?? v.filePath ?? v.path ?? v.filename;
  if (typeof p === "string" && p.trim())
    return fingerprint(
      p
        .replace(/\\/g, "/")
        .replace(/^\.\//, "")
        .replace(/^([A-Z]):/, (_, drive: string) => drive.toLowerCase() + ":"),
    );
}
function interrupt(t: Turn, now: number) {
  t.status = "interrupted";
  t.end = now;
  for (const c of t.tools) if (!c.status) c.status = "interrupted";
}
export function track(m: Monitor, e: Event | Other, s: Settings, now: number) {
  if (
    !["alerts", "diagnostics", "agents"].some((id) =>
      enabled(s, id as "agents"),
    )
  )
    return initial();
  m.alerts = m.alerts.filter(
    (a) =>
      enabled(s, "alerts") &&
      s.rules[a.rule].enabled &&
      now - a.time < 10 * 60_000,
  );
  if (e.type === "reset") {
    m.turns.filter((t) => !t.end).forEach((t) => interrupt(t, now));
    return m;
  }
  if (e.type === "measure") {
    m.context = { ...e.context, breakdown: e.context.breakdown?.slice(0, 20) };
    if (e.totals) m.totals = e.totals;
    alert(
      m,
      s,
      "context",
      count(e.context.percent),
      now,
      [...m.turns].reverse().find((t) => !t.agent),
    );
    return m;
  }
  if (e.type === "tick") {
    for (const t of m.turns.filter((t) => t.status === "running")) {
      const wait = Math.floor((now - t.last) / 1000);
      const active = t.tools.filter((c) => !c.status);
      if (!active.length) alert(m, s, "idle", wait, now, t);
      for (const c of active)
        alert(m, s, "slow", Math.floor((now - c.start) / 1000), now, t);
    }
    return m;
  }
  if (!("turnId" in e)) return m;
  if (
    e.agentId &&
    !enabled(s, "agents") &&
    !enabled(s, "alerts") &&
    !enabled(s, "diagnostics")
  )
    return m;
  let t = m.turns.find((t) => t.id === e.turnId && t.agent === e.agentId);
  if (e.type === "start") {
    if (t) return m;
    for (const p of m.turns)
      if (p.agent === e.agentId && !p.end) interrupt(p, now);
    m.turns.push({
      id: e.turnId,
      agent: e.agentId,
      start: e.startedAt,
      last: e.startedAt,
      model: e.agentId ? undefined : e.model,
      status: "running",
      tools: [],
      repeat: 0,
      fail: 0,
      issues: [],
      overlaps: [],
    });
    while (m.turns.length > 36) {
      const i = m.turns.findIndex((t) => t.end != null);
      m.turns.splice(Math.max(i, 0), 1);
    }
    return m;
  }
  if (!t || t.status !== "running") return m;
  t.last = now;
  if (e.type === "call") {
    if (t.tools.some((c) => c.id === e.toolCallId)) return m;
    const sig = signature(e.toolName, e.input, e.server),
      file = written(e.toolName, e.input);
    t.repeat = sig && t.tools.at(-1)?.signature === sig ? t.repeat + 1 : 1;
    if (sig) alert(m, s, "repeat", t.repeat, now, t);
    if (file)
      for (const other of m.turns) {
        if (
          other.agent !== t.agent &&
          !other.end &&
          other.tools.some((c) => c.file === file && !c.status)
        ) {
          for (const a of [t, other])
            if (!a.overlaps.includes(file)) a.overlaps.push(file);
        }
      }
    if (t.tools.length >= 20) {
      const i = t.tools.findIndex((c) => c.status);
      t.tools.splice(Math.max(i, 0), 1);
      t.trimmed = true;
    }
    t.tools.push({
      id: e.toolCallId,
      name: short(e.toolName, 55),
      start: e.startedAt,
      signature: sig,
      file,
    });
  } else if (e.type === "result") {
    const c = t.tools.find((c) => c.id === e.toolCallId);
    if (!c || c.status) return m;
    c.status = e.status;
    c.ms = count(e.durationMs);
    if (e.status !== "ok")
      c.reason =
        e.status === "denied" ? "permission" : failures(e.output?.text);
    t.fail =
      e.status === "error" && c.signature
        ? t.previous === c.signature
          ? t.fail + 1
          : 1
        : 0;
    t.previous = c.signature;
    alert(m, s, "failed", t.fail, now, t);
    if (c.ms != null) alert(m, s, "slow", Math.floor(c.ms / 1000), now, t);
  } else if (e.type === "end") {
    t.end = now;
    t.duration = count(e.durationMs);
    t.status = e.status;
    t.usage = e.usage;
    for (const c of t.tools) if (!c.status) c.status = "interrupted";
    const u = usageMetrics(t.usage);
    alert(m, s, t.agent ? "agent" : "turn", u.tokens, now, t);
    const previous = [...m.turns]
      .reverse()
      .find(
        (p) => p !== t && p.agent === t.agent && p.end != null && p.end <= now,
      );
    if (
      !t.agent &&
      previous?.end &&
      previous.model === t.model &&
      now - previous.end <= 300000 &&
      previous.status === "completed" &&
      t.status === "completed"
    ) {
      const before = usageMetrics(previous.usage);
      if (
        before.hit != null &&
        u.hit != null &&
        (u.totalInput ?? 0) >= 1000 &&
        (before.totalInput ?? 0) >= 1000
      )
        alert(
          m,
          s,
          "cache",
          Math.round((before.hit - u.hit) * 10) / 10,
          now,
          t,
        );
    }
  }
  return m;
}
export function compact(m: Monitor) {
  while (m.turns.length > 1 && JSON.stringify(m).length > 15000) {
    const old = m.turns.find((t) => t.end && t.tools.length);
    if (old) {
      old.tools = [];
      old.trimmed = true;
    } else {
      const i = m.turns.findIndex((t) => t.end);
      m.turns.splice(Math.max(0, i), 1);
    }
  }
  return m;
}
export function clearRule(m: Monitor, key: Rule) {
  m.alerts = m.alerts.filter((a) => a.rule !== key);
  delete m.last[key];
  delete m.muted[key];
}
export function clearAlerts(m: Monitor) {
  for (const key of rules) clearRule(m, key);
}
