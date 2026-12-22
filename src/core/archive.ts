import type { Turn } from "./metrics";
import { bucket, fingerprint, redact, short } from "./privacy";
export type Archived = Turn & { project: string; session: string };
// Small per-install history. Store neither prompts, raw file paths nor tool argument digests.
export function archive(
  rows: Archived[],
  t: Turn,
  cwd: string,
  sessionId: string,
) {
  const session = fingerprint(sessionId);
  const next: Archived = {
    project: bucket(cwd),
    session,
    id: fingerprint(sessionId + "|" + t.id + "|" + (t.agent ?? "")),
    agent: t.agent ? fingerprint(t.agent) : undefined,
    model: t.model ? short(redact(t.model).text, 100) : undefined,
    start: t.start,
    last: t.last,
    end: t.end,
    duration: t.duration,
    status: t.status,
    usage: t.usage,
    tools: t.tools
      .slice(-8)
      .map((c, i) => ({
        id: String(i),
        name: short(redact(c.name).text, 50),
        ms: c.ms,
        reason: c.reason,
        start: c.start,
        status: c.status,
      })),
    trimmed: t.trimmed || t.tools.length > 8,
    repeat: t.repeat,
    fail: t.fail,
    issues: t.issues,
    overlaps: [],
  };
  const result = [next, ...rows.filter((r) => r.id !== next.id)].slice(0, 100);
  while (JSON.stringify(result).length > 56000) result.pop();
  return result;
}
export function locate(turns: Turn[], id: string, agent?: string) {
  const pos = turns
    .slice()
    .reverse()
    .findIndex((t) => t.id === id && t.agent === agent);
  if (pos === -1) return;
  return {
    page: "diagnostics",
    offset: Math.floor(pos / 6) * 6,
    selected: id + (agent ?? ""),
  };
}
