import { createHash } from "node:crypto";
import { bucket, short, redact } from "../core/privacy";
import type { Transfer } from "../core/journal";
import type { Filter, LocalIndex } from "./index";

export type Session = {
  sessionId: string;
  title?: string;
  updatedAtMs: number;
  workspaceDir: string;
  status: string;
  lastAssistantText?: string;
};
export type Observed = {
  type: string;
  sessionId: string;
  turnId: string;
  model?: { modelId: string };
  text?: string;
  ok?: boolean;
  status?: string;
};
export type SessionApi = {
  list: () => Promise<{ sessions: Session[] }>;
  get: (id: string) => Promise<Session>;
  observe?: (
    target: { sessionId: string },
    options: { signal: AbortSignal; onEvent: (event: Observed) => void },
  ) => Promise<void>;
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
    .slice(0, 50)
    .map(summary)
    .filter(
      (s) =>
        s.at >= (filters.since ?? 0) &&
        s.project
          .toLowerCase()
          .includes((filters.project ?? "").toLowerCase()) &&
        s.title.toLowerCase().includes((filters.q ?? "").toLowerCase()),
    );
  return group;
}
export async function verified(api: SessionApi, id: string) {
  const session = await api.get(id);
  if (!id || session.sessionId !== id) throw Error("scope");
  return session;
}

// Observe a single selected chat for the lifetime of one authenticated request.
// No tool payload, error message, title, raw path or streamed delta is retained.
export async function follow(
  api: SessionApi,
  id: string,
  index: LocalIndex,
  usage: boolean,
  text: boolean,
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  if (!id || (!text && !usage) || !api.observe) throw Error("unavailable");
  const info = summary(await verified(api, id));
  await index.open();
  signal.throwIfAborted();
  let total = 0,
    active = true,
    broken = false;
  const failed = new AbortController();
  const stop = AbortSignal.any([signal, failed.signal]);
  const turns = new Map<
    string,
    { model?: string; tools: number; failed: number; answer?: string }
  >();
  const hash = (s: string) => createHash("sha256").update(s).digest("hex");
  const session = hash(id).slice(0, 16);
  function onEvent(e: Observed) {
    if (!active || stop.aborted || e.sessionId !== id || !e.turnId) return;
    if (e.type === "turn.started") {
      if (turns.size >= 32) turns.delete(turns.keys().next().value!);
      turns.set(e.turnId, {
        model: e.model?.modelId
          ? short(redact(e.model.modelId).text)
          : undefined,
        tools: 0,
        failed: 0,
      });
      return;
    }
    const turn = turns.get(e.turnId);
    if (!turn) return;
    if (e.type === "tool.finished") {
      turn.tools++;
      if (e.ok === false) turn.failed++;
    }
    if (e.type === "message.committed" && text && e.text)
      turn.answer = short(redact(e.text).text, 31999);
    if (e.type !== "turn.finished") return;
    turns.delete(e.turnId);
    const rows: Transfer[] = [];
    const common = { at: Date.now(), session, project: info.project };
    if (usage)
      rows.push({
        ...common,
        id: hash("turn:" + e.turnId),
        model: turn.model,
        state:
          e.status === "finished"
            ? "completed"
            : e.status === "error"
              ? "error"
              : e.status === "aborted"
                ? "aborted"
                : "interrupted",
        tools: turn.tools,
        failed: turn.failed,
      });
    // A committed intermediate message is not necessarily the final answer.
    const answer = text
      ? e.text
        ? short(redact(e.text).text, 31999)
        : e.status === "finished"
          ? turn.answer
          : undefined
      : undefined;
    if (answer)
      rows.push({
        ...common,
        id: hash("reply:" + e.turnId),
        role: "assistant",
        state: "message",
        text: answer,
      });
    if (rows.length) total += index.put(id, rows).added;
    progress(total);
  }
  try {
    progress(0);
    await api.observe(
      { sessionId: id },
      {
        signal: stop,
        onEvent(e) {
          try {
            onEvent(e);
          } catch {
            broken = true;
            failed.abort();
          }
        },
      },
    );
    if (broken) throw Error("storage");
    return total;
  } finally {
    active = false;
    turns.clear();
  }
}
