import { bucket, fingerprint, redact, short } from "./privacy";
import type { Archived } from "./archive";
import type { Usage } from "./metrics";

// Separate budgets for turn measurements and opt-in prompt text. A write only
// needs the bucket for this session, never a scan of previous conversations.
export const partitions = 12;
export function partition(session: string, text = false) {
  const i = parseInt(fingerprint(session), 36) % partitions;
  return text ? "prompts." + i : i ? "history." + i : "history";
}
export function keys(text: boolean) {
  return Array.from({ length: partitions }, (_, i) =>
    text ? "prompts." + i : i ? "history." + i : "history",
  );
}
export type PromptRow = {
  id: string;
  session: string;
  project: string;
  start: number;
  text: string;
};
export function withPrompt(
  rows: PromptRow[],
  session: string,
  project: string,
  turn: string,
  start: number,
  prompt: string,
) {
  const entry: PromptRow = {
    id: fingerprint(session + "|" + turn + "|"),
    session: fingerprint(session),
    project: bucket(project),
    start,
    text: short(redact(prompt).text.trim(), 4096),
  };
  if (!entry.text) return rows;
  const next = [entry, ...rows.filter((r) => r.id !== entry.id)].slice(0, 100);
  while (JSON.stringify(next).length > 48000) next.pop();
  return next;
}
export type Transfer = {
  id: string;
  at: number;
  project: string;
  session: string;
  state: string;
  model?: string;
  usage?: Usage;
  duration?: number;
  issues?: string[];
  tools?: number;
  failed?: number;
  role?: "user" | "assistant";
  text?: string;
  child?: boolean;
};
export const format = "xtools/1";
export function transfer(rows: (Archived | PromptRow)[]) {
  const items: Transfer[] = rows.map((r) => {
    const common = {
      id: r.id,
      session: r.session,
      project: r.project,
      at: r.start,
    };
    if ("text" in r)
      return { ...common, state: "message", role: "user", text: r.text };
    return {
      ...common,
      state: r.status,
      model: r.model,
      usage: r.usage,
      duration: r.duration,
      issues: r.issues,
      child: !!r.agent,
      tools: r.trimmed ? undefined : r.tools.length,
      failed: r.trimmed
        ? undefined
        : r.tools.filter((c) => c.status === "denied" || c.status === "error")
            .length,
    };
  });
  return JSON.stringify({ format, items });
}
