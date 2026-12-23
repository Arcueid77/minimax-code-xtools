import { randomUUID, createHash } from "node:crypto";
import { format, type Transfer } from "../core/journal";
import { rules } from "../core/features";
import { redact } from "../core/privacy";
import { record } from "./formats";
import type { Usage } from "../core/metrics";

function label(value: unknown, limit: number) {
  if (typeof value !== "string" || !value.trim() || value.length > limit)
    throw Error("field");
  return value.trim();
}
function numberField(n: unknown, max = Number.MAX_SAFE_INTEGER) {
  if (n === undefined) return;
  if (!Number.isSafeInteger(n) || Number(n) < 0 || Number(n) > max)
    throw Error("number");
  return Number(n);
}
const statuses = ["aborted", "error", "completed", "interrupted", "message"];
const counters = [
  "inputTokens",
  "outputTokens",
  "cacheReadTokens",
  "cacheWriteTokens",
] as const;
// The preview only contains values rebuilt from this allowlist. Never trust
// caller-supplied primary keys, host identifiers, paths, or observed provenance.
export function prepareImport(
  raw: unknown,
  project: unknown,
  kind: unknown,
  now = Date.now(),
) {
  const body = label(raw, 120000);
  if (!["json", "user", "assistant"].includes(String(kind)))
    throw Error("kind");
  const data =
    kind === "json"
      ? record(JSON.parse(body))
      : { messages: [{ role: kind, text: body }] };
  const native = data.format === format;
  const source = native ? data.items : data.messages;
  if (!Array.isArray(source) || !source.length || source.length > 100)
    throw Error("count");
  const counts: Record<string, number> = {};
  function safe(v: unknown, cap: number) {
    const result = redact(label(v, cap));
    for (const [k, n] of Object.entries(result.counts))
      counts[k] = (counts[k] ?? 0) + n;
    return result.text.slice(0, cap);
  }
  const items: Transfer[] = source.map((item: unknown, i: number) => {
    const row = record(item),
      at = numberField(row.at, 8640000000000000);
    const name = safe(native ? row.project : project, 120);
    const state = native ? label(row.state, 20) : "message";
    if (!statuses.includes(state)) throw Error("state");
    const group = native ? label(row.session, 24) : "manual";
    if (!/^[a-z0-9_-]+$/i.test(group)) throw Error("id");
    const out: Transfer = {
      id: "",
      session: group,
      project: name,
      state,
      at: at ?? now,
    };
    if (state === "message") {
      if (row.role !== "assistant" && row.role !== "user") throw Error("role");
      out.role = row.role;
      out.text = safe(row.text, 32000);
    } else {
      const usage: Usage = {};
      for (const key of counters)
        usage[key] = numberField(record(row.usage)[key]);
      out.usage = usage;
      out.duration = numberField(row.duration);
      out.tools = numberField(row.tools);
      out.failed = numberField(row.failed);
      if (out.failed != null && (out.tools == null || out.failed > out.tools))
        throw Error("tools");
      out.model = row.model === undefined ? undefined : safe(row.model, 120);
      out.child = row.child === true;
      out.issues = rules.filter(
        (k) => Array.isArray(row.issues) && row.issues.includes(k),
      );
    }
    const key = native
      ? [
          name,
          group,
          label(row.id, 32),
          state === "message" ? out.role : "turn",
          at,
        ]
      : [name, i, at, out.role, out.text];
    out.id = createHash("sha256").update(JSON.stringify(key)).digest("hex");
    return out;
  });
  return { items, counts };
}
export class PendingImports {
  private previews = new Map<string, { expires: number; items: Transfer[] }>();
  preview(raw: unknown, project: unknown, kind: unknown) {
    this.prune();
    const { items, counts } = prepareImport(raw, project, kind);
    const token = randomUUID();
    if (this.previews.size >= 4)
      this.previews.delete(this.previews.keys().next().value!);
    this.previews.set(token, { expires: Date.now() + 300000, items });
    return { token, items, counts };
  }
  take(token: string, selected: unknown, allowText: boolean) {
    this.prune();
    const preview = this.previews.get(token);
    if (
      !preview ||
      !Array.isArray(selected) ||
      !selected.length ||
      selected.length > preview.items.length
    )
      throw Error("preview");
    const rows = [...new Set(selected)].map((i) => {
      if (
        !Number.isSafeInteger(i) ||
        !preview.items[i] ||
        (!allowText && preview.items[i].text)
      )
        throw Error("selection");
      return preview.items[i];
    });
    this.previews.delete(token);
    return rows;
  }
  private prune() {
    for (const [id, p] of this.previews)
      if (p.expires <= Date.now()) this.previews.delete(id);
  }
  clear() {
    this.previews.clear();
  }
}
